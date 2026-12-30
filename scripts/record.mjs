// Render the hero frame by frame. node scripts/record.mjs <frames-dir> <ist> <seconds> [workers]   then scripts/encode-video.py
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [dir, ist, seconds, workers = 3] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const FPS = 30, total = Number(seconds) * FPS, share = Math.ceil(total / workers);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(Array.from({ length: Number(workers) }, async (_, w) => {
  // Reduced motion keeps the scene still until it is stepped by hand, so every worker replays the same run.
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await page.goto(`http://localhost:4321/?ist=${ist}`);
  await page.waitForSelector('canvas[data-ready]');
  await page.evaluate((n) => { document.querySelector('[data-motion]').style.visibility = 'hidden'; const s = document.querySelector('canvas').scene; for (let i = 0; i < n * 2; i++) s.advance(1 / 60); }, w * share);
  for (let f = w * share; f < Math.min(total, (w + 1) * share); f++) {
    await page.evaluate(() => new Promise((r) => { const s = document.querySelector('canvas').scene; s.advance(1 / 60); s.advance(1 / 60); s.draw(); requestAnimationFrame(r); }));
    await page.screenshot({ path: `${dir}/${String(f).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
  }
}));
await browser.close();
