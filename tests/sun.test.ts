import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunAt } from '../src/hero/sun.ts';

const at = (day: string, minutes: number) =>
  new Date(Date.parse(`${day}T00:00:00+05:30`) + minutes * 60_000);
const clock = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMinutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));

/** Minute nearest to the sun crossing -0.833° (refraction plus the sun's radius). */
function crossing(day: string, from: number, to: number): number {
  let best = from;
  for (let m = from; m <= to; m++) {
    const miss = (x: number) => Math.abs(sunAt(at(day, x)).altitude + 0.833);
    if (miss(m) < miss(best)) best = m;
  }
  return best;
}

for (const [day, rise, set, noon] of [
  ['2026-06-21', '05:15', '18:50', 89.6],
  ['2026-12-21', '06:38', '17:19', 43.1],
  ['2026-03-20', '06:05', '18:12', 66.3],
] as const) {
  test(`${day}: sunrise, sunset and noon altitude in IST`, () => {
    const up = crossing(day, 240, 480), down = crossing(day, 960, 1200);
    assert.ok(Math.abs(up - toMinutes(rise)) <= 1, `sunrise ${clock(up)}, expected ${rise}`);
    assert.ok(Math.abs(down - toMinutes(set)) <= 1, `sunset ${clock(down)}, expected ${set}`);
    const altitude = sunAt(at(day, 720)).altitude;
    assert.ok(Math.abs(altitude - noon) < 0.1, `noon ${altitude.toFixed(2)}, expected ${noon}`);
  });
}

test('hour angle is negative in the morning and positive in the evening', () => {
  assert.ok(sunAt(at('2026-03-20', 420)).hourAngle < -60);
  assert.ok(sunAt(at('2026-03-20', 1050)).hourAngle > 60);
});
