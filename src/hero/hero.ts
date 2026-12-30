import cuttings from './flowers.json';
import { Bloom, FLOATS, INDICES, VERTS, bloomIndex, type Cutting } from './blooms.ts';
import { Butterfly, project, type Box, type Flower } from './butterflies.ts';
import { lightAt, sceneDate, css, type Light, type RGB } from './light.ts';
import { seeded } from './random.ts';
import { BLADE_FRAG, BLADE_VERT, BLOOM_FRAG, BLOOM_VERT, FLY_FRAG, FLY_VERT, FULL_VERT, SCENE_FRAG, SPARK_FRAG, SPARK_VERT } from './shaders.ts';
import { COLUMNS, Wind } from './wind.ts';

const TOP = 488, PLATE_W = 1244, PLATE_H = 360, HORIZON = 570;
const MAX_DPR = 1.75, AMP = 12.1;               // 14 CSS px of tip travel at 1440 wide, in picture px
/** Atlas slots (x, y, w, h of 1024 x 512), and where each cloud starts: x, y (of the sky), width in px at 1440, drift in px/s. */
const SLOTS = [[0, 0, 440, 512], [448, 0, 300, 210], [448, 224, 280, 136], [736, 224, 280, 136], [448, 368, 568, 140]];
const CLOUDS = [
  [0, -0.03, 0.0, 330, 5.2], [1, 0.07, 0.72, 150, 3.4], [2, 0.38, 0.86, 230, 2.6], [3, 0.55, 0.84, 190, 2.0],
  [4, 0.73, 0.50, 340, 3.0], [3, 0.88, 0.80, 210, 2.2], [4, 0.22, 0.88, 230, 1.8],
];

type Uniforms = Record<string, WebGLUniformLocation | null>;
interface Program { id: WebGLProgram; u: Uniforms }

export interface HeroOptions {
  canvas: HTMLCanvasElement;
  /** Text the butterflies must keep clear of. */
  keepClear: HTMLElement[];
  onLight(light: Light): void;
}

async function bitmap(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

/** Let the browser paint and answer input between setup steps. */
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

export async function createHero({ canvas, keepClear, onLight }: HeroOptions) {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!context) return null;
  const gl: WebGL2RenderingContext = context;
  const [plate, depthMap, wing, clouds, heads] = await Promise.all(['plate', 'depth', 'wing', 'clouds', 'flowers'].map((n) => bitmap(`/hero/${n}.webp`)));

  const compile = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source); gl.compileShader(s);
    return s;
  };
  // Start every program first and ask for results later, so drivers can compile off the main thread.
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const begin = (vert: string, frag: string) => {
    const id = gl.createProgram()!;
    const v = compile(gl.VERTEX_SHADER, vert), f = compile(gl.FRAGMENT_SHADER, frag);
    gl.attachShader(id, v); gl.attachShader(id, f); gl.linkProgram(id);
    return { id, v, f };
  };
  const finish = async ({ id, v, f }: ReturnType<typeof begin>): Promise<Program> => {
    while (parallel && !gl.getProgramParameter(id, parallel.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 12));
    await breathe();
    if (!gl.getProgramParameter(id, gl.LINK_STATUS))
      throw new Error([gl.getShaderInfoLog(v), gl.getShaderInfoLog(f), gl.getProgramInfoLog(id)].join('\n'));
    const u: Uniforms = {};
    for (let i = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const name = gl.getActiveUniform(id, i)!.name;
      u[name.replace('[0]', '')] = gl.getUniformLocation(id, name);
    }
    return { id, u };
  };
  const atlas: [number, number] = [heads.width, heads.height];
  const started = [];
  for (const [v, f] of [[FULL_VERT, SCENE_FRAG], [BLADE_VERT, BLADE_FRAG], [FLY_VERT, FLY_FRAG], [SPARK_VERT, SPARK_FRAG], [BLOOM_VERT, BLOOM_FRAG]]) { started.push(begin(v, f)); await breathe(); }
  const [scene, blade, fly, spark, bloom] = [await finish(started[0]), await finish(started[1]), await finish(started[2]), await finish(started[3]), await finish(started[4])];

  const texture = (unit: number, source: ImageBitmap | null, mips = false) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (source) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
      if (mips) gl.generateMipmap(gl.TEXTURE_2D);
      source.close();
    }
  };
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  for (const [unit, source, mips] of [[0, null, false], [1, plate, true], [2, depthMap, false], [3, clouds, true], [4, wing, true], [5, heads, true]] as const) { texture(unit, source, mips); await breathe(); }

  // ------------------------------------------------------------------ things that live in the field
  const random = seeded(20260320);
  const wind = new Wind(random);
  const depthAt = (y: number) => Math.min(1, Math.max(0, (y - HORIZON) / (848 - HORIZON)));
  /** Every flower, far to near. */
  const blooms = (cuttings as Cutting[])
    .map((c) => new Bloom(c, Math.max(depthAt(c.y), depthAt(Math.min(848, c.stem[0][1])) * 0.85), random))
    .sort((a, b) => a.root - b.root);
  /** Flowers big enough to land on. */
  const perches = blooms.filter((b) => b.r >= 20);

  const roots: number[] = [];
  const small = matchMedia('(max-width: 767px)').matches;
  for (let tries = 0, want = small ? 2600 : 5200; tries < want; tries++) {
    const x = random() * PLATE_W, d = random() ** 0.8, y = HORIZON + 22 + d * (848 - HORIZON + 6);
    const depth = depthAt(y), long = (12 + 62 * depth) * (0.6 + random() * 0.7), lean = (random() - 0.5) * 0.5;
    if (tries % 1200 === 1199) await breathe();
    roots.push(x, y, long, 1.5 + 3.1 * depth * (0.6 + random() * 0.8), lean, random());
  }
  const blades = new Float32Array(roots), bladeCount = blades.length / 6;
  { // far to near
    const order = Array.from({ length: bladeCount }, (_, i) => i).sort((a, b) => roots[a * 6 + 1] - roots[b * 6 + 1]);
    order.forEach((from, to) => { for (let k = 0; k < 6; k++) blades[to * 6 + k] = roots[from * 6 + k]; });
  }

  const vao = (setup: () => void) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); setup(); return v; };
  const attribute = (at: number, size: number, stride: number, offset: number, each = 0) => {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, offset * 4);
    if (each) gl.vertexAttribDivisor(at, each);
  };
  const empty = gl.createVertexArray();
  /** Blades and flowers are drawn in rows from far to near, so grass stands in front of the stems behind it. */
  const ROWS = 14, bladeBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bladeBuffer); gl.bufferData(gl.ARRAY_BUFFER, blades, gl.STATIC_DRAW);
  let placed = 0;
  const rows = Array.from({ length: ROWS }, (_, i) => {
    const from = Math.round((i / ROWS) * bladeCount), to = Math.round(((i + 1) / ROWS) * bladeCount);
    const nearest = i === ROWS - 1 ? Infinity : blades[(to - 1) * 6 + 1], first = placed;
    while (placed < blooms.length && blooms[placed].root <= nearest) placed++;
    const field = vao(() => { gl.bindBuffer(gl.ARRAY_BUFFER, bladeBuffer); attribute(0, 4, 6, from * 6, 1); attribute(1, 2, 6, from * 6 + 4, 1); });
    return { field, blades: to - from, first, flowers: placed - first };
  });
  const bloomData = new Float32Array(blooms.length * VERTS * FLOATS), bloomBuffer = gl.createBuffer();
  const bloomVao = vao(() => {
    gl.bindBuffer(gl.ARRAY_BUFFER, bloomBuffer); gl.bufferData(gl.ARRAY_BUFFER, bloomData.byteLength, gl.DYNAMIC_DRAW);
    attribute(0, 4, FLOATS, 0); attribute(1, 2, FLOATS, 4); attribute(2, 4, FLOATS, 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bloomIndex(blooms.length), gl.STATIC_DRAW);
  });

  const count = small ? 3 : 6;
  const flies = Array.from({ length: count }, () => new Butterfly(random));
  const flyData = new Float32Array(count * 12 * 7), flyBuffer = gl.createBuffer();
  const flyVao = vao(() => {
    gl.bindBuffer(gl.ARRAY_BUFFER, flyBuffer); gl.bufferData(gl.ARRAY_BUFFER, flyData.byteLength, gl.DYNAMIC_DRAW);
    attribute(0, 4, 7, 0); attribute(1, 3, 7, 4);
    const index = new Uint16Array(count * 18);
    for (let q = 0; q < count * 3; q++) index.set([0, 1, 2, 2, 1, 3].map((v) => v + q * 4), q * 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  });
  const glows = Array.from({ length: small ? 7 : 16 }, () => [random(), random(), random() * 6.28, 0.5 + random()]);
  const glowData = new Float32Array(glows.length * 3), glowBuffer = gl.createBuffer();
  const glowVao = vao(() => {
    gl.bindBuffer(gl.ARRAY_BUFFER, glowBuffer); gl.bufferData(gl.ARRAY_BUFFER, glowData.byteLength, gl.DYNAMIC_DRAW);
    attribute(0, 3, 3, 0);
  });

  // ------------------------------------------------------------------ layout
  let W = 1, H = 1, horizon = 1, left = 0, top = 0, unit = 1, scale = 1, quality = 1;
  let textBox: Box = { x0: 0, y0: 0, x1: 0, y1: 0 }, avoid: Box | null = null;
  let bounds: Box = { x0: 0, y0: 0, x1: 1, y1: 1 };
  let visible: Flower[] = perches;

  function resize() {
    const frame = canvas.getBoundingClientRect();
    W = Math.max(1, frame.width); H = Math.max(1, frame.height);
    // The canvas runs 20% past the fold, so the first screen is all meadow and the fade comes on scrolling.
    const fold = H / 1.2;
    unit = Math.max((W * 1.02) / PLATE_W, (fold * 0.44) / PLATE_H);
    top = fold * Math.max(0.735, 0.79 - (0.05 * W) / 1440) - (HORIZON - TOP) * unit;
    const spare = PLATE_W * unit - W;
    left = W < 900 ? -Math.min(spare, Math.max(0, 545 * unit - W / 2)) : -spare / 2;
    horizon = top + (HORIZON - TOP) * unit;
    scale = Math.min(devicePixelRatio || 1, MAX_DPR) * quality;
    const cw = Math.round(W * scale), ch = Math.round(H * scale);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const boxes = keepClear.map((el) => el.getBoundingClientRect());
    textBox = {
      x0: Math.min(...boxes.map((b) => b.left)) - frame.left, x1: Math.max(...boxes.map((b) => b.right)) - frame.left,
      y0: Math.min(...boxes.map((b) => b.top)) - frame.top, y1: Math.max(...boxes.map((b) => b.bottom)) - frame.top,
    };
    const toX = (v: number) => (v - left) / unit, toY = (v: number) => (v - top) / unit + TOP, margin = 58;
    avoid = { x0: toX(textBox.x0) - margin, x1: toX(textBox.x1) + margin, y0: toY(0) - 400, y1: toY(textBox.y1) + margin };
    bounds = { x0: toX(0), x1: toX(W), y0: Math.max(toY(H * 0.12), 300), y1: Math.min(toY(H * 0.8), 790) };
    visible = perches.filter((f) => f.restX > bounds.x0 + 40 && f.restX < bounds.x1 - 40 && f.restY < bounds.y1 && f.restY > avoid!.y1 - 20);
  }

  // ------------------------------------------------------------------ light
  let light!: Light, sunAt: [number, number] = [0, 0], moonAt: [number, number] = [0, 0];
  function refreshLight() {
    light = lightAt(sceneDate(location.search));
    wind.strength = light.wind;
    onLight(light);
  }
  function placeSun() {
    const { altitude, hourAngle } = light;
    // Steep near the ground and flat at the top, so the path runs beside the text and then above it.
    const arc = (a: number) => horizon - (horizon - H * (W < 700 ? 0.052 : 0.088)) * (1 - (1 - Math.min(1, Math.max(0, a / 40))) ** 2) - Math.min(0, a) * 13;
    const across = (h: number) => W * Math.min(0.955, Math.max(0.045, 0.5 + h / 180));
    sunAt = [across(hourAngle), arc(altitude)];
    const opposite = hourAngle > 0 ? hourAngle - 180 : hourAngle + 180;
    // On a phone the nav and text fill the upper sky, so the moon hangs in the clear sky below them.
    const height = arc(-altitude * 0.9);
    moonAt = [W * (0.5 + opposite / 190), W < 700 ? Math.max(height, textBox.y1 + 62) : height];
  }

  // ------------------------------------------------------------------ pointer
  const push = { x: 0, y: -999, dx: 0, dy: 0, tx: 0, ty: 0 };
  let lastPointer: { x: number; y: number; t: number } | null = null;
  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const frame = canvas.getBoundingClientRect();
    const x = (e.clientX - frame.left - left) / unit, y = (e.clientY - frame.top - top) / unit + TOP;
    const dt = lastPointer ? Math.max(8, e.timeStamp - lastPointer.t) / 1000 : 1;
    const speedX = lastPointer ? (x - lastPointer.x) / dt : 0, speedY = lastPointer ? (y - lastPointer.y) / dt : 0;
    const cap = (v: number, m: number) => Math.max(-m, Math.min(m, v));
    push.x = x; push.y = y; push.tx = cap(speedX * 0.012, 5); push.ty = cap(speedY * 0.004, 1.5);
    lastPointer = { x, y, t: e.timeStamp };
    for (const b of flies) if (b.mode === 'rest' && Math.hypot(b.x - x, b.y - 24 - y) < 46) { b.takeOff(time, Math.sign(b.x - x)); break; }
  };
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (fine) canvas.parentElement!.addEventListener('pointermove', onPointer, { passive: true });

  // ------------------------------------------------------------------ frame
  let time = 0;
  function advance(dt: number) {
    time += dt;
    wind.advance(dt);
    const parts = Math.max(1, Math.ceil(dt * 90));                          // small steps keep the springs steady
    for (const b of blooms) {
      const away = (b.x - push.x) ** 2 + (b.y - push.y) ** 2, nudge = push.dx * 0.09 * Math.exp(-away / 5200);
      for (let i = 1; i <= parts; i++) b.step(dt / parts, time - dt + (dt * i) / parts, wind, nudge);
      b.pose();
    }
    const ease = Math.min(1, dt * 6);
    push.dx += (push.tx - push.dx) * ease; push.dy += (push.ty - push.dy) * ease;
    push.tx *= Math.exp(-dt * 5); push.ty *= Math.exp(-dt * 5);
    const taken = new Set(flies.map((b) => b.flower).filter((f): f is Flower => !!f));
    const env = { wind, flowers: visible, taken, avoid, bounds, night: light.night > 0.5, others: flies };
    for (const b of flies) b.update(dt, time, env);
  }

  const v3 = (u: WebGLUniformLocation | null, c: RGB) => gl.uniform3f(u, c[0], c[1], c[2]);
  const PAGE: RGB = [253 / 255, 253 / 255, 250 / 255];
  function use(p: Program) {
    const { u } = p;
    gl.useProgram(p.id);
    gl.uniform2f(u.uView, W, H); gl.uniform3f(u.uPlate, left, top, unit);
    gl.uniform1f(u.uTime, time % 3600); gl.uniform1f(u.uAmp, AMP); gl.uniform4f(u.uPush, push.x, push.y, push.dx, push.dy);
    v3(u.uSun, light.sun); v3(u.uAmbient, light.ambient); v3(u.uPage, PAGE);
    v3(u.uMistColor, light.sky[3].map((v, i) => v * 0.72 + light.sky[2][i] * 0.28) as RGB);
    gl.uniform1f(u.uSat, light.sat); gl.uniform1f(u.uLow, light.low); gl.uniform1f(u.uRim, light.rim);
    gl.uniform1f(u.uMist, light.mist); gl.uniform1f(u.uDew, light.dew); gl.uniform1f(u.uNight, light.night);
    gl.uniform1f(u.uSunX, light.night > 0.5 ? moonAt[0] : sunAt[0]); gl.uniform1f(u.uFade, H * 0.81);
    gl.uniform1i(u.uWind, 0); gl.uniform1i(u.uPlateTex, 1); gl.uniform1i(u.uDepth, 2); gl.uniform1i(u.uClouds, 3); gl.uniform1i(u.uWing, 4); gl.uniform1i(u.uFlowers, 5);
    gl.uniform1f(u.uScale, scale);
    return u;
  }

  function draw() {
    placeSun();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, COLUMNS, 1, 0, gl.RED, gl.FLOAT, wind.field);

    gl.disable(gl.BLEND);
    const u = use(scene);
    gl.uniform1f(u.uHorizon, horizon); gl.uniform1f(u.uCloud, light.cloud); gl.uniform1f(u.uSunAlt, light.altitude);
    gl.uniform2f(u.uSunPos, ...sunAt); gl.uniform2f(u.uMoonPos, ...moonAt);
    gl.uniform3fv(u.uSky, light.sky.flat());
    v3(u.uCloudLit, light.cloudLit); v3(u.uCloudShade, light.cloudShade);
    const zoom = Math.max(0.62, Math.min(1.25, W / 1440));
    const box: number[] = [], slot: number[] = [];
    for (const [s, x, y, w, speed] of CLOUDS) {
      const [ax, ay, aw, ah] = SLOTS[s], cw = w * zoom, ch = (cw * ah) / aw, span = W + cw * 1.2;
      const along = (x * W + time * speed * (0.6 + light.wind * 0.4) + cw * 1.1) % span;
      box.push(along - cw * 1.1, y * horizon - (y > 0.6 ? ch * 0.5 : 0), cw, ch);
      slot.push(ax / 1024, ay / 512, aw / 1024, ah / 512);
    }
    gl.uniform4fv(u.uCloudBox, box); gl.uniform4fv(u.uCloudSlot, slot);
    gl.uniform4f(u.uTextBox, textBox.x0, textBox.y0, textBox.x1, textBox.y1); gl.uniform1f(u.uTextLight, light.lightText ? 1 : 0);
    gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
    let at = 0;
    for (const b of blooms) at = b.write(bloomData, at, atlas);
    gl.bindBuffer(gl.ARRAY_BUFFER, bloomBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, bloomData);
    use(blade); use(bloom);
    for (const row of rows) {
      gl.useProgram(blade.id); gl.bindVertexArray(row.field); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 14, row.blades);
      if (!row.flowers) continue;
      gl.useProgram(bloom.id); gl.bindVertexArray(bloomVao); gl.drawElements(gl.TRIANGLES, row.flowers * INDICES, gl.UNSIGNED_SHORT, row.first * INDICES * 2);
    }

    at = 0;
    for (const b of [...flies].sort((a, c) => a.size - c.size))
      at = project(b, { x: left + b.x * unit, y: top + (b.y - TOP) * unit, unit }, flyData, at);
    use(fly);
    gl.bindVertexArray(flyVao); gl.bindBuffer(gl.ARRAY_BUFFER, flyBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, flyData);
    gl.drawElements(gl.TRIANGLES, count * 18, gl.UNSIGNED_SHORT, 0);

    if (light.night > 0.4) {
      glows.forEach(([x, y, phase, speed], i) => {
        const t = time * speed * 0.32 + phase, low = horizon + (H * 0.8 - horizon) * (0.12 + y * 0.8);
        const pulse = Math.max(0, Math.sin(time * (0.7 + speed * 0.5) + phase * 3) + 0.25);
        glowData.set([(x + Math.sin(t) * 0.035 + Math.sin(t * 0.43 + 2) * 0.05) * W, low + Math.sin(t * 1.7) * 16 + Math.cos(t * 0.6) * 18,
          (0.08 + 0.92 * pulse) * (light.night - 0.4) / 0.6], i * 3);
      });
      gl.blendFunc(gl.ONE, gl.ONE);
      use(spark);
      gl.bindVertexArray(glowVao); gl.bindBuffer(gl.ARRAY_BUFFER, glowBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, glowData);
      gl.drawArrays(gl.POINTS, 0, glows.length);
    }
  }

  // ------------------------------------------------------------------ start
  refreshLight(); resize();
  const starts = [...visible].sort(() => random() - 0.5);
  flies.forEach((b, i) => {
    b.size = [0.92, 0.8, 1, 0.72, 0.86, 0.78][i];
    const resting = light.night > 0.5 || i % 2 === 0;
    const spot = resting ? starts.find((f) => flies.every((o) => !o.flower || Math.hypot(o.flower.x - f.x, o.flower.y - f.y) > 110)) : undefined;
    if (spot) b.settle(spot, 0);
    else b.release(bounds.x0 + (bounds.x1 - bounds.x0) * (i % 4 === 1 ? 0.14 : 0.86), Math.max(avoid!.y1, 470) + 40 + random() * 60, 0);
  });
  for (let i = 0; i < 150; i++) advance(1 / 60);        // let the wind settle before anyone sees it

  let running = false, raf = 0, last = 0, slow = 0, frames = 0;
  function tick(now: number) {
    raf = requestAnimationFrame(tick);
    const gap = now - last; last = now;
    advance(Math.min(gap, 50) / 1000);
    draw();
    // Drop resolution before dropping frames.
    if (gap < 200) { slow += gap; frames++; }
    if (frames === 50) {
      if (slow / frames > 19.5 && quality > 0.55) { quality *= 0.85; resize(); }
      slow = frames = 0;
    }
  }
  const api = {
    advance, draw, refreshLight,
    resize() { resize(); if (!running) draw(); },
    play() { if (running) return; running = true; last = performance.now(); slow = frames = 0; raf = requestAnimationFrame(tick); },
    pause() { running = false; cancelAnimationFrame(raf); },
    get state() { return { quality, scale, blades: bladeCount, flies: flies.map((b) => ({ x: left + b.x * unit, y: top + (b.y - TOP) * unit, mode: b.mode })), textBox, sunAt, horizon, wind: [...wind.field], blooms: blooms.map((b) => ({ x: left + b.x * unit, y: top + (b.y - TOP) * unit, turn: b.turn, stretch: b.drawnLength / b.length })), light: { text: light.text, altitude: light.altitude } }; },
  };
  draw();
  return api;
}

export type Hero = NonNullable<Awaited<ReturnType<typeof createHero>>>;
export { css };
