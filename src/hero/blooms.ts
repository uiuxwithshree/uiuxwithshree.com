import type { Random } from './random.ts';
import type { Wind } from './wind.ts';

/** One row of flowers.json. All positions are picture px; the stem runs from the root up to the head. */
export interface Cutting { x: number; y: number; r: number; stem: number[][]; uv: number[]; at: number[]; tone: number[] }

const JOINTS = 9;
export const FLOATS = 10;
const VERTS = (JOINTS + 1) * 2 + 4, INDICES = JOINTS * 6 + 6;

/** A smooth curve through the drawn points, cut into equal pieces. */
function curve(points: number[][]) {
  const at = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))], fine: number[][] = [];
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < 16; k++) {
    const t = k / 16, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    fine.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
  }
  fine.push(at(points.length - 1));
  const run = [0];
  for (let i = 1; i < fine.length; i++) run.push(run[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const length = run[run.length - 1];
  const joints = Array.from({ length: JOINTS + 1 }, (_, n) => {
    const want = (n / JOINTS) * length;
    let i = 1; while (i < run.length - 1 && run[i] < want) i++;
    const k = (want - run[i - 1]) / (run[i] - run[i - 1] || 1);
    return [fine[i - 1][0] + (fine[i][0] - fine[i - 1][0]) * k, fine[i - 1][1] + (fine[i][1] - fine[i - 1][1]) * k];
  });
  return { joints, length };
}

/**
 * A flower on its own stem. The stem is a springy rod fixed at the root: it curves and swings back but never stretches.
 * The head keeps its shape. It rides on the tip and nods a little late, because it is heavy.
 */
export class Bloom {
  /** Where a butterfly's feet go, right now. */
  x = 0; y = 0;
  /** The same spot in still air. */
  readonly restX: number; readonly restY: number;
  readonly r: number; readonly root: number; readonly depth: number; readonly length: number;
  /** Radians the tip leans, and the head turns on top of that. */
  bend = 0; nod = 0;
  /** Swing towards (+) and away from (-) the viewer. */
  sway = 0;
  private bendV = 0; private nodV = 0; private swayV = 0;
  private readonly steps: number[][];
  private readonly give: number; private readonly spring: number; private readonly crossSpring: number; private readonly nodSpring: number;
  private readonly phase: number[];
  private readonly cut: Cutting;
  private readonly joints = new Float32Array((JOINTS + 1) * 2);

  constructor(cut: Cutting, depth: number, random: Random) {
    const { joints, length } = curve(cut.stem);
    this.cut = cut; this.r = cut.r; this.root = joints[0][1]; this.depth = depth; this.length = length;
    this.steps = joints.slice(1).map((p, i) => [p[0] - joints[i][0], p[1] - joints[i][1]]);
    this.restX = cut.x; this.restY = cut.y - cut.r * 0.28;
    // Long stems swing slowly and wide, short ones quickly and little. No two are alike.
    const own = 0.87 + random() * 0.26, hz = (0.62 + 1.05 * Math.exp(-length / 75)) * own;
    this.spring = (2 * Math.PI * hz) ** 2;
    this.crossSpring = (2 * Math.PI * hz * (0.78 + random() * 0.1)) ** 2;
    this.nodSpring = (2 * Math.PI * (1.7 + 9 / (cut.r + 6)) * own) ** 2;
    this.give = 0.33 * Math.min(1.1, (85 / (length + 12)) ** 0.42) * (0.85 + random() * 0.3);
    this.phase = Array.from({ length: 5 }, () => random() * 6.283);
    this.pose();
  }

  step(dt: number, time: number, wind: Wind, pushX: number) {
    const air = wind.air(this.cut.x, time), p = this.phase;
    // Eddies: each flower feels its own small changes in the wind, stronger when it blows harder.
    const eddy = Math.sin(time * 1.9 + p[0]) * 0.5 + Math.sin(time * 3.1 + p[1]) * 0.3 + Math.sin(time * 0.83 + p[2]) * 0.45;
    const across = Math.sin(time * 1.27 + p[3]) * 0.6 + Math.sin(time * 2.3 + p[4]) * 0.4;
    const felt = air * (1 + 0.42 * eddy);                                     // a stem gives less the further it leans
    const pull = this.spring * (this.give * (felt / (1 + 0.28 * Math.abs(felt)) + pushX) - this.bend) - 0.34 * Math.sqrt(this.spring) * this.bendV;
    this.bendV += pull * dt; this.bend += this.bendV * dt;
    this.swayV += (this.crossSpring * (this.give * air * 0.62 * across - this.sway) - 0.30 * Math.sqrt(this.crossSpring) * this.swayV) * dt;
    this.sway += this.swayV * dt;
    this.nodV += (-this.nodSpring * this.nod - 0.42 * Math.sqrt(this.nodSpring) * this.nodV - pull * 0.55) * dt;
    this.nod += this.nodV * dt;
  }

  /** Something light just landed or left. */
  nudge(amount: number) { const k = Math.min(1, 26 / this.r); this.swayV += amount * k; this.nodV += amount * k * 0.6; }

  /** Work out where the stem and head are. */
  pose() {
    const j = this.joints, tilt = this.sway * 0.55;
    [j[0], j[1]] = this.cut.stem[0];
    for (let i = 0; i < JOINTS; i++) {
      const a = this.bend * ((i + 0.6) / JOINTS) ** 1.25, c = Math.cos(a), s = Math.sin(a), [dx, dy] = this.steps[i];
      const lean = 1 - tilt * tilt * 0.5 - tilt * 0.16 * (i / JOINTS);         // leaning our way shortens the stem a touch
      j[i * 2 + 2] = j[i * 2] + dx * c - dy * s;
      j[i * 2 + 3] = j[i * 2 + 1] + (dx * s + dy * c) * lean;
    }
    const [x, y] = this.place(this.restX, this.restY);
    this.x = x; this.y = y;
  }

  /** Radians the whole head has turned. */
  get turn() { return this.bend * 0.92 + this.nod; }

  /** Move a point of the head from the photo to where it is now. */
  private place(px: number, py: number): [number, number] {
    const [tx, ty] = this.cut.stem[this.cut.stem.length - 1], c = Math.cos(this.turn), s = Math.sin(this.turn);
    const dx = px - tx, dy = (py - ty) * (1 - this.sway * 0.34);               // the face tips up and down
    return [this.joints[JOINTS * 2] + dx * c - dy * s, this.joints[JOINTS * 2 + 1] + dx * s + dy * c];
  }

  /** x, y, u, v, kind (0 stem, 1 head), depth, tone r g b, half width in px. */
  write(out: Float32Array, at: number, atlas: [number, number]) {
    const j = this.joints, { tone, uv, at: box } = this.cut, half = 0.45 + this.r * 0.032;
    for (let i = 0; i <= JOINTS; i++) {
      const a = Math.max(0, i - 1) * 2, b = Math.min(JOINTS, i + 1) * 2;
      const dx = j[b] - j[a], dy = j[b + 1] - j[a + 1], l = Math.hypot(dx, dy) || 1, w = half * (1.18 - 0.3 * (i / JOINTS)) + 0.35;
      for (const side of [-1, 1]) {
        out[at++] = j[i * 2] - (dy / l) * w * side; out[at++] = j[i * 2 + 1] + (dx / l) * w * side;
        out[at++] = side; out[at++] = i / JOINTS; out[at++] = 0; out[at++] = this.depth;
        out[at++] = tone[0]; out[at++] = tone[1]; out[at++] = tone[2]; out[at++] = w;
      }
    }
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const [x, y] = this.place(box[0] + u * box[2], box[1] + v * box[3]);
      out[at++] = x; out[at++] = y; out[at++] = (uv[0] + u * uv[2]) / atlas[0]; out[at++] = (uv[1] + v * uv[3]) / atlas[1];
      out[at++] = 1; out[at++] = this.depth; out[at++] = tone[0]; out[at++] = tone[1]; out[at++] = tone[2]; out[at++] = 0;
    }
    return at;
  }

  /** Length of the stem as drawn, for tests. */
  get drawnLength() {
    let l = 0; const j = this.joints;
    for (let i = 0; i < JOINTS; i++) l += Math.hypot(j[i * 2 + 2] - j[i * 2], j[i * 2 + 3] - j[i * 2 + 1]);
    return l;
  }
}

/** Triangle list for `count` flowers, stem before head. */
export function bloomIndex(count: number) {
  const index = new Uint16Array(count * INDICES);
  for (let f = 0, n = 0; f < count; f++) {
    const base = f * VERTS;
    for (let i = 0; i < JOINTS; i++) for (const k of [0, 1, 2, 2, 1, 3]) index[n++] = base + i * 2 + k;
    for (const k of [0, 1, 2, 2, 1, 3]) index[n++] = base + (JOINTS + 1) * 2 + k;
  }
  return index;
}
export { VERTS, INDICES };
