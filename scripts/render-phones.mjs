// Put each app screen inside a 3D iPhone and save it with a transparent background.
// node scripts/render-phones.mjs   reads src/assets/work/*-{home,scrolled}.png, writes src/assets/work/phone-*.png
// Prints where points of each screen land in the picture (0-1), for aiming the arrows in Work.astro.
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

const OUT = 1200, SS = 2;                                    // width of the saved picture, and supersampling per axis (times 4 in the shader)
const PHONES = [
  { from: 'cura-home', to: 'phone-cura-home', points: { bookings: [0.862, 0.965] } },
  { from: 'cura-scrolled', to: 'phone-cura-scrolled', points: { robot: [0.95, 0.74] } },
  { from: 'ledgr-home', to: 'phone-ledgr', points: { balance: [0.70, 0.262], savings: [0.965, 0.505], cards: [0.32, 0.575] } },
];
// Millimetres. The phone stands up along y and faces +z; turn shows its right side, lean tips the top away, roll tilts the whole phone.
const POSE = { turn: -17, lean: 9, roll: 5, distance: 620 };
const HALF = [35.7, 73.6, 4.1], FIT = [41.2, 75.8];            // half size of the body, half size of the view at the phone

const deg = Math.PI / 180, mul = (a, b) => a.map((r) => b[0].map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0)));
const [ct, st, cl, sl, cr, sr] = ['turn', 'lean', 'roll'].flatMap((k) => [Math.cos(POSE[k] * deg), Math.sin(POSE[k] * deg)]);
const R = mul([[cr, sr, 0], [-sr, cr, 0], [0, 0, 1]], mul([[1, 0, 0], [0, cl, sl], [0, -sl, cl]], [[ct, 0, st], [0, 1, 0], [-st, 0, ct]]));   // phone to world
const project = ([x, y, z]) => {
  const w = R.map((r) => r[0] * x + r[1] * y + r[2] * z), k = POSE.distance / (POSE.distance - w[2]);
  return [0.5 + (w[0] * k) / (2 * FIT[0]), 0.5 - (w[1] * k) / (2 * FIT[1])];
};
const SCREEN = [32.75, 70.65];

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform mat3 uR; uniform float uDist; uniform vec2 uFit; uniform sampler2D uTex;
out vec4 color;
const vec3 B = vec3(${HALF.map((v) => v.toFixed(2)).join(',')});
const vec2 S = vec2(${SCREEN.map((v) => v.toFixed(2)).join(',')});
float box2(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
// Apple corners are flatter than a circle: a higher-power norm gets close.
float squircle(vec2 p, vec2 b, float r) { vec2 q = max(abs(p) - b + r, 0.); vec2 a = abs(p) - b + r; return pow(pow(q.x, 2.5) + pow(q.y, 2.5), 1. / 2.5) + min(max(a.x, a.y), 0.) - r; }
float slab(vec3 p, float d, float h, float r) { vec2 q = vec2(d + r, abs(p.z) - h + r); return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float button(vec3 p, float x, float y, float l) { vec3 q = abs(p - vec3(x, y, 0.)) - vec3(.62, l, 1.35) + .55; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - .55; }
float map(vec3 p) {
  float d = slab(p, squircle(p.xy, B.xy, 12.6), B.z, 1.9);
  d = min(d, button(p, B.x + .12, 21., 8.6));
  d = min(d, min(button(p, -B.x - .12, 38., 3.2), min(button(p, -B.x - .12, 25., 5.4), button(p, -B.x - .12, 11., 5.4))));
  return d;
}
vec3 normal(vec3 p) { vec2 e = vec2(.02, 0.); return normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx))); }
// A photo studio: big soft light upper left, strip light on the right, pale floor.
float studio(vec3 r) {
  float v = .20 + .20 * smoothstep(-.6, .9, r.y);
  v += .95 * smoothstep(.55, .98, dot(r, normalize(vec3(-.55, .5, .65))));
  v += .62 * smoothstep(.16, .02, abs(r.z - .30)) * smoothstep(.2, .8, r.x);
  v += .40 * smoothstep(.10, .0, abs(r.z + .28)) * smoothstep(.2, .8, r.x);
  v += .30 * smoothstep(.5, 1., -r.y);
  v += (.62 + .30 * sin(r.y * 9. + 1.2)) * smoothstep(-.7, -.9, r.z);               // the wall behind, seen in the flat sides
  return v;
}
vec4 shade(vec2 px) {
  vec2 v = (px / uSize * 2. - 1.) * uFit;
  vec3 ro = transpose(uR) * vec3(0., 0., uDist), rd = transpose(uR) * normalize(vec3(v, -uDist));
  float t = uDist - 95., d = 0.; bool hit = false;
  for (int i = 0; i < 110; i++) { d = map(ro + rd * t); if (d < .003) { hit = true; break; } t += d * .9; if (t > uDist + 95.) break; }
  if (!hit) return vec4(0.);
  vec3 p = ro + rd * t, n = normal(p), r = reflect(rd, n);
  float rim = squircle(p.xy, B.xy, 12.6);
  vec3 c;
  if (p.z > B.z - .5 && rim < -1.25 && n.z > .6) {
    float e = squircle(p.xy, S, 10.0), aa = .05;
    c = vec3(.0045) + .03 * smoothstep(-1.75, -1.25, rim);                       // black glass border, brighter where it meets the metal
    vec2 uv = vec2(p.x, -p.y) / S * .5 + .5;
    vec3 ui = texture(uTex, uv).rgb;
    c = mix(pow(ui, vec3(2.2)), c, smoothstep(-aa, aa, e));
    vec2 q = p.xy - vec2(0., S.y - 4.95);
    float island = box2(q, vec2(10.4, 3.05), 3.05);
    vec3 dark = vec3(.0015);
    float lens = length(q - vec2(7.3, 0.));
    dark += vec3(.010, .014, .030) * smoothstep(1.5, 1.3, lens) + vec3(.02, .03, .075) * smoothstep(.95, .3, length(q - vec2(7.1, .25)));
    c = mix(dark, c, smoothstep(-aa, aa, island));
  } else {
    vec3 k = vec3(0.); float w = 0.;                                             // blasted titanium: average a small cone of reflections
    for (int i = 0; i < 9; i++) { vec3 o = vec3(float(i % 3) - 1., float(i / 3) - 1., float((i * 2) % 3) - 1.) * .11; k += studio(normalize(r + o)); w += 1.; }
    float fres = pow(1. - max(dot(-rd, n), 0.), 4.);
    c = k / w * mix(vec3(.60, .585, .56), vec3(.95), fres * .6);
    float side = smoothstep(.75, .98, abs(n.x));
    float band = smoothstep(.62, .5, abs(abs(p.y) - 58.)) * side;                // antenna lines
    c *= 1. - .28 * band;
    c *= mix(1., .55, smoothstep(-1.0, -1.25, rim) * step(.3, n.z));             // fine shadow where metal meets glass
    float gap = min(abs(button(p, B.x + .12, 21., 8.6)), min(abs(button(p, -B.x - .12, 38., 3.2)), min(abs(button(p, -B.x - .12, 25., 5.4)), abs(button(p, -B.x - .12, 11., 5.4)))));
    float body = slab(p, rim, B.z, 1.9);
    c *= mix(.45, 1., smoothstep(.0, .35, max(gap, body)));                      // seam round the buttons
  }
  return vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
}
void main() {
  vec4 s = vec4(0.);
  for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1) * .5 + .25, float(i >> 1) * .5 + .25); vec4 a = shade(floor(gl_FragCoord.xy) + o); s += vec4(a.rgb * a.a, a.a); }
  color = s.a > 0. ? vec4(s.rgb / s.a, s.a / 4.) : vec4(0.);
}`;

const width = OUT * SS, height = Math.round((width * FIT[1]) / FIT[0]);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
for (const { from, to, points } of PHONES) {
  const screen = `data:image/png;base64,${readFileSync(`src/assets/work/${from}.png`).toString('base64')}`;
  const png = await page.evaluate(async ({ FRAG, screen, width, height, R, dist, fit }) => {
    const c = Object.assign(document.createElement('canvas'), { width, height });
    const gl = c.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
    const id = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(p,0.,1.);}'], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(id, s);
    }
    gl.linkProgram(id); gl.useProgram(id);
    const img = new Image(); img.src = screen; await img.decode();
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    const u = (n) => gl.getUniformLocation(id, n);
    gl.uniform2f(u('uSize'), width, height); gl.uniformMatrix3fv(u('uR'), true, R.flat()); gl.uniform1f(u('uDist'), dist); gl.uniform2f(u('uFit'), ...fit);
    gl.viewport(0, 0, width, height); gl.enable(gl.SCISSOR_TEST);
    for (let y = 0; y < height; y += 128) { gl.scissor(0, y, width, 128); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); }   // in strips, so the GPU is never held for long
    return c.toDataURL('image/png').split(',')[1];
  }, { FRAG, screen, width, height, R, dist: POSE.distance, fit: FIT });
  const info = await sharp(Buffer.from(png, 'base64')).resize(OUT, null, { kernel: 'lanczos3' }).png({ compressionLevel: 9 }).toFile(`src/assets/work/${to}.png`);
  const at = Object.entries(points).map(([k, [x, y]]) => `${k} ${project([(x * 2 - 1) * SCREEN[0], (1 - y * 2) * SCREEN[1], HALF[2]]).map((v) => v.toFixed(3)).join(', ')}`);
  console.log(to, info.width, info.height, Math.round(info.size / 1024), 'KB ', at.join('  '));
}
await browser.close();
