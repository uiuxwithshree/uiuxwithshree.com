import { sunAt } from './sun.ts';
import { EVENING, MORNING, css, lightAt } from './light.ts';

/**
 * A tiny inline script paints the right sky before anything loads. It picks the nearest of a few
 * ready-made gradients for the sun's current height; the canvas then fades in over it.
 */
const day = Date.parse('2026-03-20T00:00:00+05:30');
const looks = [-14, -9, -6, -4, -2, 0, 1.5, 3, 8, 16, 25, 40].flatMap((altitude) => ([-1, 1] as const).map((half) => {
  // Find a moment on a spring day when the sun stands at this height, before or after noon.
  let best = day, miss = 99;
  for (let m = 0; m < 1440; m += 2) {
    const at = day + m * 60_000, s = sunAt(new Date(at));
    if (Math.sign(s.hourAngle) !== half) continue;
    const d = Math.abs(s.altitude - altitude);
    if (d < miss) { miss = d; best = at; }
  }
  const l = lightAt(new Date(best));
  const grass = (k: number) => `rgb(${[86, 128, 54].map((v, i) => Math.round(v * Math.min(1, Math.sqrt(l.ambient[i] * .42 + l.sun[i] * .58)) * k)).join(' ')})`;
  const [a, b, c, d] = l.sky.map(css);
  return [altitude * half, half, altitude, `linear-gradient(${a},${b} 24%,${c} 47%,${d} 61%,${grass(1.1)} 62.5%,${grass(.8)} 81%,#FDFDFA)`, l.text] as const;
}));
if (!MORNING.length || !EVENING.length) throw new Error('light keys missing');

function boot(sun: typeof sunAt, table: [number, string, string][][]) {
  const m = /[?&]ist=([01]?\d|2[0-3])(?::|%3A)([0-5]\d)(?:&|$)/i.exec(location.search);
  let now = new Date();
  if (m) now = new Date(new Date(now.getTime() + 198e5).toISOString().slice(0, 10) + 'T' + m[1].padStart(2, '0') + ':' + m[2] + ':00+05:30');
  const s = sun(now), rows = table[s.hourAngle < 0 ? 0 : 1];
  let r = rows[0];
  for (const x of rows) if (Math.abs(x[0] - s.altitude) < Math.abs(r[0] - s.altitude)) r = x;
  const st = document.documentElement.style;
  st.setProperty('--sky', r[1]); st.setProperty('--hero-ink', r[2]);
}

const table = [-1, 1].map((half) => looks.filter((l) => l[1] === half).map((l) => [l[2], l[3], l[4]]));
export const firstPaint = `var __name=f=>f;(${boot.toString()})(${sunAt.toString()},${JSON.stringify(table)})`.replace(/\s+/g, ' ');
