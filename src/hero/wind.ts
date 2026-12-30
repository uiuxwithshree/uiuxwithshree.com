import type { Random } from './random.ts';

/** Columns of the wind field, spread over picture x from -100 to 1344. */
export const COLUMNS = 64;
const LEFT = -100, SPAN = 1444, STEP = 1 / 60;
const SPEED = 430;                     // how fast a gust crosses the field, picture px/s
const STIFFNESS = (2 * Math.PI * 0.95) ** 2, DAMPING = 2 * 0.52 * Math.sqrt(STIFFNESS);

interface Gust { born: number; strength: number; width: number }

/** One wind for everything: a steady lean, slow noise, and gusts that travel left to right. */
export class Wind {
  /** How far the grass leans. About 0.4 in a breeze and 1 in a gust. */
  readonly field = new Float32Array(COLUMNS).fill(0.4);
  strength = 1;
  private speed = new Float32Array(COLUMNS);
  private time = 0;
  private carry = 0;
  private gusts: Gust[] = [];
  private nextGust = 1.2;
  private readonly random: Random;

  constructor(random: Random) { this.random = random; }

  /** Push of the air itself at picture x, before anything responds. */
  air(x: number, t = this.time) {
    const slow = Math.sin(x * 0.0042 - t * 0.62) * 0.5 + Math.sin(x * 0.0091 - t * 1.13 + 1.7) * 0.32 + Math.sin(x * 0.0017 - t * 0.29 + 4) * 0.4;
    let f = 0.36 + slow * 0.12;
    for (const g of this.gusts) {
      const behind = (t - g.born) * SPEED - (x - LEFT) - g.width * 0.4;   // distance since the front passed
      f += g.strength * (behind < 0 ? Math.exp(-((behind / (g.width * 0.32)) ** 2)) : Math.exp(-((behind / g.width) ** 2)));
    }
    return f * this.strength;
  }

  advance(dt: number) {
    this.carry = Math.min(this.carry + dt, 0.1);
    while (this.carry >= STEP) {
      this.carry -= STEP;
      this.time += STEP;
      if (this.time >= this.nextGust) {
        this.gusts.push({ born: this.time, strength: 0.42 + this.random() * 0.3, width: 230 + this.random() * 190 });
        this.nextGust = this.time + 6 + this.random() * 5;
      }
      this.gusts = this.gusts.filter((g) => this.time - g.born < 9);
      for (let i = 0; i < COLUMNS; i++) {
        const x = LEFT + (i / (COLUMNS - 1)) * SPAN;
        this.speed[i] += (STIFFNESS * (this.air(x) - this.field[i]) - DAMPING * this.speed[i]) * STEP;
        this.field[i] += this.speed[i] * STEP;
      }
    }
  }

  /** Lean of the grass at picture x. */
  at(x: number) {
    const f = Math.min(COLUMNS - 1.001, Math.max(0, ((x - LEFT) / SPAN) * (COLUMNS - 1)));
    const i = Math.floor(f);
    return this.field[i] + (this.field[i + 1] - this.field[i]) * (f - i);
  }
}
