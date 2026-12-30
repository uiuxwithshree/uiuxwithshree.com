// Contrast from real pixels, plus every fallback. Needs `npm run preview` on :4321. node scripts/check-hero.mjs <out-dir> [base]
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
const out = process.argv[2], base = process.argv[3] ?? 'http://localhost:4321'; mkdirSync(out, { recursive: true });
const args = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ channel: 'chrome', args });
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
async function contrast(ist, size) {
  const [width, height] = size.split('x').map(Number);
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
  await page.goto(`${base}/?ist=${ist}`);
  await page.waitForSelector('canvas[data-ready]');
  const info = await page.evaluate(() => {
    const range = (e) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].map((b) => [b.x, b.y, b.width, b.height]); };
    const ink = getComputedStyle(document.querySelector('.words p')).color.match(/\d+/g).map(Number);
    const boxes = { headline: range(document.querySelector('h1')), paragraph: range(document.querySelector('.words p')), nav: [...document.querySelectorAll('.nav a')].flatMap(range) };
    for (const e of document.querySelectorAll('.words, .nav, [data-motion]')) e.style.visibility = 'hidden';
    return { ink, boxes };
  });
  const text = lum(...info.ink), worst = {};
  for (let minute = 0; minute < 6; minute++) {                       // let the clouds drift
    const { data, info: im } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const [name, list] of Object.entries(info.boxes)) for (const [x, y, w, h] of list) {
      const c = [];
      for (let j = Math.max(0, y | 0); j < Math.min(im.height, y + h); j += 2) for (let i = Math.max(0, x | 0); i < Math.min(im.width, x + w); i += 2) {
        const k = (j * im.width + i) * 3, l = lum(data[k], data[k + 1], data[k + 2]);
        c.push((Math.max(l, text) + 0.05) / (Math.min(l, text) + 0.05));
      }
      c.sort((a, b) => a - b);
      worst[name] = Math.min(worst[name] ?? 99, c[Math.floor(c.length * 0.01)]);   // stars are single pixels: ignore the worst 1%
    }
    await page.evaluate(() => { const s = document.querySelector('canvas').scene; for (let i = 0; i < 400; i++) s.advance(0.05); s.draw(); });
  }
  await page.close();
  return `${ist} ${size}  ` + Object.entries(worst).map(([k, v]) => `${k} ${v.toFixed(1)}`).join('  ');
}
const jobs = ['07:00', '13:00', '17:30', '22:00'].flatMap((t) => ['1440x900', '390x844'].map((s) => contrast(t, s)));
async function fallback(name, options, init) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  const page = await ctx.newPage();
  if (init) await page.addInitScript(init);
  await page.goto(`${base}/?ist=17:30`);
  await page.waitForTimeout(1800);
  let state = 'no script';
  if (options.javaScriptEnabled !== false) state = await page.evaluate(async () => {
    const c = document.querySelector('canvas'), b = document.querySelector('[data-motion]');
    const a = c.scene?.state.wind.join(); await new Promise((r) => setTimeout(r, 400));
    return JSON.stringify({ ready: 'ready' in c.dataset, moving: !!c.scene && a !== c.scene.state.wind.join(), button: b.hidden ? 'hidden' : b.textContent.trim(), background: document.querySelector('[data-hero]').style.background.slice(0, 40), overflow: document.documentElement.scrollWidth - innerWidth });
  });
  await page.screenshot({ path: `${out}/${name}.png` });
  await ctx.close();
  return `${name}: ${state}`;
}
jobs.push(
  fallback('normal', {}), fallback('reduced-motion', { reducedMotion: 'reduce' }), fallback('no-javascript', { javaScriptEnabled: false }),
  fallback('no-webgl2', {}, () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t === 'webgl2' ? null : g.call(this, t, ...a); }; }),
  fallback('tokyo-visitor', { timezoneId: 'Asia/Tokyo' }),
);
for (const line of await Promise.all(jobs)) console.log(line);
await browser.close();
