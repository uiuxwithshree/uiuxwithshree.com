// Frame rate, gust travel and butterfly behaviour in a real browser. node scripts/measure.mjs [size] [dpr]
import { chromium } from 'playwright-core';
const [w, h] = (process.argv[2] ?? '1440x900').split('x').map(Number), dpr = Number(process.argv[3] ?? 2);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
await page.goto('http://localhost:4321/?ist=13:00');
await page.waitForSelector('canvas[data-ready]');
console.log(await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; }));
const fps = await page.evaluate(() => new Promise((done) => {
  const t = []; const start = performance.now();
  const f = (n) => { t.push(n); n - start < 12000 ? requestAnimationFrame(f) : done(t); }; requestAnimationFrame(f);
}));
const gaps = fps.slice(1).map((v, i) => v - fps[i]), late = gaps.slice(Math.floor(gaps.length / 2)).sort((a, b) => a - b);
const s = await page.evaluate(() => document.querySelector('canvas').scene.state);
console.log(`fps overall ${(1000 / (gaps.reduce((a, b) => a + b) / gaps.length)).toFixed(1)}, second half median ${late[late.length >> 1].toFixed(1)} ms, p95 ${late[Math.floor(late.length * .95)].toFixed(1)} ms, quality ${s.quality.toFixed(2)}, scale ${s.scale.toFixed(2)}`);
// Simulated: 10 minutes of behaviour at 60 steps a second, stepped without drawing.
console.log(await page.evaluate(() => {
  const c = document.querySelector('canvas'), scene = c.scene; scene.pause();
  const words = [...document.querySelectorAll('[data-clear]')].map((e) => e.getBoundingClientRect());
  let inText = 0, landings = 0, rests = [], since = {}, offscreen = 0, moving = 0, peak = 0, low = 9, first = {}, travel = [];
  const W = innerWidth; let prev = scene.state.flies.map((b) => b.mode);
  for (let i = 0; i < 36000; i++) {
    scene.advance(1 / 60);
    if (i % 3) continue;
    const s = scene.state;
    s.flies.forEach((b, k) => {
      if (words.some((r) => b.x > r.left && b.x < r.right && b.y > r.top && b.y < r.bottom)) inText++;
      if (b.mode === 'rest' && prev[k] !== 'rest') { landings++; since[k] = i; }
      if (b.mode !== 'rest' && prev[k] === 'rest' && since[k] !== undefined) rests.push((i - since[k]) / 60);
      if (b.x < -60 || b.x > W + 60) offscreen++;
      if (b.mode !== 'rest') moving++;
      prev[k] = b.mode;
    });
    const l = s.wind[8], r = s.wind[40]; peak = Math.max(peak, ...s.wind); low = Math.min(low, ...s.wind);
    if (l > .72 && !first.l) first.l = i; if (first.l && r > .72 && i > first.l) { travel.push((i - first.l) / 60); first = {}; }
    if (first.l && i - first.l > 300) first = {};
  }
  rests.sort((a, b) => a - b);
  return JSON.stringify({ samplesInText: inText, landings, restMin: rests[0], restMax: rests.at(-1), shareFlying: +(moving / 72000).toFixed(2), offscreenShare: +(offscreen / 72000).toFixed(3), windLow: +low.toFixed(2), windPeak: +peak.toFixed(2), gustTravelSeconds: travel.slice(0, 5) });
}));
await browser.close();
