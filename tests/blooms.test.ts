import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Bloom, type Cutting } from '../src/hero/blooms.ts';
import { seeded } from '../src/hero/random.ts';
import { Wind } from '../src/hero/wind.ts';

const cuttings: Cutting[] = JSON.parse(readFileSync(new URL('../src/hero/flowers.json', import.meta.url), 'utf8'));

/** Two minutes of wind, sampled every step. */
function run(seconds = 120, strength = 1) {
  const random = seeded(20260320), wind = new Wind(random), blooms = cuttings.map((c) => new Bloom(c, 0.5, random));
  wind.strength = strength;
  const track = blooms.map(() => ({ x: [] as number[], y: [] as number[], turn: [] as number[], stretch: [] as number[] }));
  for (let i = 0; i < seconds * 60; i++) {
    wind.advance(1 / 60);
    blooms.forEach((b, k) => {
      b.step(1 / 120, i / 60, wind, 0); b.step(1 / 120, i / 60 + 1 / 120, wind, 0); b.pose();
      track[k].x.push(b.x); track[k].y.push(b.y); track[k].turn.push(b.turn); track[k].stretch.push(b.drawnLength / b.length);
    });
  }
  return { blooms, track };
}
const { blooms, track } = run();
const spread = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length * 0.98)] - s[Math.floor(s.length * 0.02)]; };

test('stems bend but never stretch', () => {
  for (const t of track) for (const s of t.stretch) assert.ok(s > 0.95 && s < 1.02, `stretch ${s.toFixed(3)}`);
});

test('every flower keeps moving, and none is thrown about', (t) => {
  const travel = track.map((k) => spread(k.x));
  t.diagnostic(`sideways travel ${Math.min(...travel).toFixed(1)} to ${Math.max(...travel).toFixed(1)} picture px`);
  travel.forEach((v, i) => assert.ok(v > 0.8 && v < 34, `flower ${i} (${cuttings[i].x}, ${cuttings[i].y}) travels ${v.toFixed(1)}`));
  const most = track.map((k) => k.turn.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
  t.diagnostic(`largest head turn ${((Math.max(...most) * 180) / Math.PI).toFixed(0)} degrees`);
  assert.ok(Math.max(...most) < 0.6);
});

test('neighbours do not move in step', (t) => {
  const link = (a: number[], b: number[]) => {
    const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length, ma = mean(a), mb = mean(b);
    let ab = 0, aa = 0, bb = 0;
    a.forEach((x, i) => { ab += (x - ma) * (b[i] - mb); aa += (x - ma) ** 2; bb += (b[i] - mb) ** 2; });
    return ab / Math.sqrt(aa * bb);
  };
  const links: number[] = [];
  blooms.forEach((a, i) => blooms.forEach((b, j) => {
    if (j > i && Math.hypot(a.restX - b.restX, a.restY - b.restY) < 110) links.push(link(track[i].turn, track[j].turn));
  }));
  const average = links.reduce((s, v) => s + v, 0) / links.length;
  t.diagnostic(`${links.length} neighbouring pairs, average link ${average.toFixed(2)}, highest ${Math.max(...links).toFixed(2)}`);
  assert.ok(average > 0.1 && average < 0.85, 'same breeze, different flowers');
  assert.ok(Math.max(...links) < 0.97);
});

test('flowers come to rest at the photo when the wind stops', () => {
  const still = run(25, 0);
  still.blooms.forEach((b) => assert.ok(Math.hypot(b.x - b.restX, b.y - b.restY) < 0.5));
});
