import type { Random } from './random.ts';
import type { Wind } from './wind.ts';

/** A flower to land on. x and y move with it. */
export interface Flower { x: number; y: number; r: number; turn: number; nudge(amount: number): void }
export interface Box { x0: number; y0: number; x1: number; y1: number }
type Mode = 'fly' | 'approach' | 'rest';

/** All positions are picture px; y grows downwards. */
export class Butterfly {
  x = 0; y = 0; vx = 0; vy = 0;
  size = 1;
  mode: Mode = 'fly';
  flower: Flower | null = null;
  /** Wing angle from closed over the back (0) through flat (PI/2). */
  near = 1; far = 1;
  yaw = 0; pitch = 0.35; roll = 0;
  private until = 0;
  private wander: number;
  private phase: number;
  private burst = 0; private flapping = true; private power = 1;
  private bob = 0;
  private readonly random: Random;

  constructor(random: Random) {
    this.random = random;
    this.wander = random() * 6.28;
    this.phase = random() * 6.28;
    this.yaw = random() < 0.5 ? 0.5 : Math.PI - 0.5;
  }

  settle(flower: Flower, time: number) {
    this.mode = 'rest'; this.flower = flower;
    this.x = flower.x; this.y = flower.y; this.vx = this.vy = 0;
    this.until = time + 1.5 + this.random() * 6;
  }

  release(x: number, y: number, time: number) {
    this.mode = 'fly'; this.flower = null; this.x = x; this.y = y;
    this.vx = this.random() < 0.5 ? 50 : -50; this.until = time + 4 + this.random() * 7;
  }

  takeOff(time: number, awayX = 0) {
    this.flower?.nudge(-0.9);
    this.mode = 'fly'; this.flower = null;
    this.vy = -95 - this.random() * 40;
    this.vx = (awayX || (this.random() < 0.5 ? -1 : 1)) * (45 + this.random() * 40);
    this.wander = Math.atan2(this.vy, this.vx);
    this.flapping = true; this.burst = 0.9; this.power = 1.15;
    this.until = time + 6 + this.random() * 7;
  }

  update(dt: number, time: number, env: { wind: Wind; flowers: Flower[]; taken: Set<Flower>; avoid: Box | null; bounds: Box; night: boolean; others: Butterfly[] }) {
    const { wind, random } = { wind: env.wind, random: this.random };
    if (this.mode === 'rest' && this.flower) {
      const f = this.flower;
      this.x = f.x; this.y = f.y;
      const breathe = 0.5 - 0.5 * Math.cos(time * (env.night ? 0.35 : 1.5) + this.phase);
      const open = env.night ? 0.10 + breathe * 0.06 : 0.14 + breathe * breathe * 1.05;
      this.near += (open - this.near) * Math.min(1, dt * 7);
      this.far += (open * 0.94 + 0.03 - this.far) * Math.min(1, dt * 7);
      this.pitch += (0.42 - this.pitch) * Math.min(1, dt * 5);
      this.roll += (f.turn * 0.8 - this.roll) * Math.min(1, dt * 12);
      if (!env.night && time > this.until) this.takeOff(time);
      return;
    }

    // Short bursts of wing beats, then a brief glide on open wings.
    this.burst -= dt;
    if (this.burst <= 0) {
      this.flapping = !this.flapping;
      this.burst = this.flapping ? 0.45 + random() * 1.0 : 0.16 + random() * 0.42;
      this.power = 0.8 + random() * 0.4;
    }
    let lift = 0;
    if (this.flapping) {
      this.phase += dt * 2 * Math.PI * (7.2 + this.power * 1.6);
      this.near = 1.02 + 0.92 * Math.cos(this.phase);
      this.far = 1.02 + 0.92 * Math.cos(this.phase - 0.42);
      lift = Math.sin(this.phase) * 520 * this.power;        // each downstroke kicks the body up
    } else {
      const glide = 1.16 + Math.sin(time * 3 + this.phase) * 0.07;
      this.near += (glide - this.near) * Math.min(1, dt * 14);
      this.far += (glide - 0.06 - this.far) * Math.min(1, dt * 14);
    }

    // Steering.
    this.wander += (random() - 0.5) * dt * 13 + Math.sin(time * 1.7 + this.phase * 0.05) * dt * 1.1;
    let ax = Math.cos(this.wander) * 150, ay = Math.sin(this.wander) * 105;
    let calm = 1;
    if (this.mode === 'fly' && (time > this.until || env.night)) {
      const free = env.flowers.filter((f) => !env.taken.has(f));
      const pick = free.map((f) => ({ f, d: Math.hypot(f.x - this.x, f.y - this.y) + random() * 320 })).sort((a, b) => a.d - b.d)[0];
      if (pick) { this.flower = pick.f; this.mode = 'approach'; this.until = time + 14; env.taken.add(pick.f); }
    }
    if (this.mode === 'approach' && this.flower) {
      const f = this.flower;
      const dx = f.x - this.x, far = Math.abs(dx) > 26;
      const dy = f.y - (far ? 46 : 0) - this.y, d = Math.hypot(dx, dy);
      const want = Math.min(88, 16 + d * 0.95);
      calm = Math.min(1, d / 120);
      ax = ax * calm + ((dx / (d + 1)) * want - this.vx) * 3.4;
      ay = ay * calm + ((dy / (d + 1)) * want - this.vy) * 3.4;
      if (d < 3.2) { f.nudge(1.1); this.mode = 'rest'; this.until = time + 3 + random() * 5; this.vx = this.vy = 0; return; }
      if (time > this.until) { this.mode = 'fly'; this.flower = null; this.until = time + 5; }
    }
    ax += (wind.at(this.x) - 0.3) * 62 * calm;
    ay += -this.bob * 5.5;
    const b = env.bounds;
    ax += Math.max(0, b.x0 + 90 - this.x) * 5 - Math.max(0, this.x - b.x1 + 90) * 5;
    ay += Math.max(0, b.y0 + 60 - this.y) * 6 - Math.max(0, this.y - b.y1 + 40) * 6 * calm;
    for (const o of env.others) if (o !== this && o.mode !== 'rest') {
      const dx = this.x - o.x, dy = this.y - o.y, d = Math.hypot(dx, dy);
      if (d < 90 && d > 0.1) { ax += (dx / d) * (90 - d) * 4; ay += (dy / d) * (90 - d) * 4; }
    }
    // The headline and button are off limits: turn away early, and never enter.
    const a = env.avoid;
    if (a) {
      const nx = Math.max(a.x0, Math.min(this.x, a.x1)), ny = Math.max(a.y0, Math.min(this.y, a.y1));
      const dx = this.x - nx, dy = this.y - ny, d = Math.hypot(dx, dy);
      if (d < 80) { const k = (80 - d) * 14; ax += (d ? dx / d : 0) * k; ay += (d ? dy / d : 1) * k; }
    }
    this.vx += ax * dt; this.vy += (ay + lift * calm) * dt;
    const drag = Math.exp(-dt * 0.9); this.vx *= drag; this.vy *= drag;
    const v = Math.hypot(this.vx, this.vy), top = 118;
    if (v > top) { this.vx *= top / v; this.vy *= top / v; }
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.bob += (this.vy - this.bob) * Math.min(1, dt * 3);
    if (a && this.x > a.x0 && this.x < a.x1 && this.y > a.y0 && this.y < a.y1) {
      const exits = [this.x - a.x0, a.x1 - this.x, a.y1 - this.y];        // left, right or below; never over the top
      const least = Math.min(...exits);
      if (least === exits[0]) { this.x = a.x0; this.vx = -Math.abs(this.vx); }
      else if (least === exits[1]) { this.x = a.x1; this.vx = Math.abs(this.vx); }
      else { this.y = a.y1; this.vy = Math.abs(this.vy); }
    }

    // Turn to face the way it is going, banking into the turn.
    const face = this.vx >= 0 ? 0.42 : Math.PI - 0.42;
    const turn = (face - this.yaw) * Math.min(1, dt * 3.6);
    this.yaw += turn;
    const bank = Math.max(-0.7, Math.min(0.7, (turn / Math.max(dt, 1e-3)) * 0.22 + ax * 0.0009));
    this.roll += (bank - this.roll) * Math.min(1, dt * 6);
    const climb = Math.max(-0.35, Math.min(0.75, 0.3 - this.vy * 0.0042));
    this.pitch += (climb - this.pitch) * Math.min(1, dt * 5);
  }
}

type V3 = [number, number, number];
const TILT = 0.36, CT = Math.cos(TILT), ST = Math.sin(TILT);   // the viewer looks slightly down

/**
 * Write one butterfly as three quads (far wing, body, near wing), 7 floats per vertex.
 * The wing texture spans 72 x 72 units with the hinge along its bottom edge.
 */
export function project(b: Butterfly, view: { x: number; y: number; unit: number }, out: Float32Array, at: number) {
  const cy = Math.cos(b.yaw), sy = Math.sin(b.yaw), cp = Math.cos(b.pitch), sp = Math.sin(b.pitch);
  const f: V3 = [cy * cp, sp, sy * cp], up0: V3 = [-cy * sp, cp, -sy * sp];
  const r0: V3 = [f[1] * up0[2] - f[2] * up0[1], f[2] * up0[0] - f[0] * up0[2], f[0] * up0[1] - f[1] * up0[0]];
  const cr = Math.cos(b.roll), sr = Math.sin(b.roll);
  const up = up0.map((v, i) => v * cr + r0[i] * sr) as V3, r = r0.map((v, i) => v * cr - up0[i] * sr) as V3;
  const scale = view.unit * b.size;
  const put = (p: V3, u: number, v: number, kind: number, shade: number, i: number) => {
    const persp = 1 + p[2] * 0.0016;
    out[i] = view.x + p[0] * scale * persp;
    out[i + 1] = view.y - (p[1] * CT - p[2] * ST) * scale * persp;
    out[i + 2] = u; out[i + 3] = v; out[i + 4] = kind; out[i + 5] = shade; out[i + 6] = 0;
  };
  const wing = (angle: number, side: number) => {
    const c = Math.cos(angle), s = Math.sin(angle) * side;
    const o = up.map((v, i) => v * c + r[i] * s) as V3;               // out along the wing
    const n: V3 = [f[1] * o[2] - f[2] * o[1], f[2] * o[0] - f[0] * o[2], f[0] * o[1] - f[1] * o[0]];
    const facing = Math.abs(n[1] * 0.75 + n[2] * 0.35 + n[0] * 0.2);
    return { o, z: o[2] * CT + o[1] * ST, shade: 0.74 + 0.3 * facing };
  };
  const a = wing(b.near, 1), c = wing(b.far, -1);
  const [back, front] = a.z < c.z ? [a, c] : [c, a];
  const quad = (w: typeof a, dim: number) => {
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const along = 30 - u * 72 + 0, reach = (1 - v) * 72;            // head is towards +f
      put(f.map((k, i) => k * along + w.o[i] * reach) as V3, u, v, 0, w.shade * dim, at); at += 7;
    }
  };
  quad(back, 0.84);
  const lift: V3 = up;
  for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    const along = (0.5 - u) * 64 + 6, high = (0.5 - v) * 32;
    // Face the body towards the viewer so it never turns edge-on.
    const side: V3 = [-(f[1] * CT - f[2] * ST), f[0] * CT, -f[0] * ST];
    const s = Math.sign(side[0] * lift[0] + side[1] * lift[1] + side[2] * lift[2]) || 1;
    const len = Math.hypot(...side) || 1;
    put(f.map((k, i) => k * along + (side[i] / len) * s * high) as V3, u, v, 1, 1, at); at += 7;
  }
  quad(front, 1);
  return at;
}
