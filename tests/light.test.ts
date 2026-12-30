import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightAt, sceneDate, textFor } from '../src/hero/light.ts';

const at = (day: string, m: number) => new Date(Date.parse(`${day}T00:00:00+05:30`) + m * 60_000);
const days = ['2026-03-20', '2026-06-21', '2026-09-22', '2026-12-21', '2026-12-26'];

test('light never jumps from one minute to the next', () => {
  let worst = 0;
  for (const day of days) for (let m = 1; m < 1440; m++) {
    const a = lightAt(at(day, m - 1)), b = lightAt(at(day, m));
    a.sky.forEach((c, i) => c.forEach((v, j) => (worst = Math.max(worst, Math.abs(v - b.sky[i][j])))));
  }
  assert.ok(worst < 0.09, `largest step ${worst.toFixed(3)}`);
});

test('text contrast against the sky gradient, every minute of five days', (t) => {
  let low = 99, below = 0;
  for (const day of days) for (let m = 0; m < 1440; m++) {
    const c = textFor(lightAt(at(day, m)).sky).contrast;
    if (c < 4.5) below++;
    low = Math.min(low, c);
  }
  t.diagnostic(`lowest ${low.toFixed(2)}:1; ${(below / days.length).toFixed(1)} minutes a day under 4.5:1`);
  assert.ok(low >= 3, `lowest ${low.toFixed(2)}`);
  assert.ok(below / days.length <= 10, `${below / days.length} minutes a day under 4.5`);
});

test('?ist= previews a time in India and ignores nonsense', () => {
  const now = new Date('2026-12-26T20:00:00Z'); // already 27 December in India
  assert.equal(sceneDate('?ist=18:30', now).toISOString(), '2026-12-27T13:00:00.000Z');
  assert.equal(sceneDate('?ist=99:99', now), now);
  assert.equal(sceneDate('', now), now);
});
