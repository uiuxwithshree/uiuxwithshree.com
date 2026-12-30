// node scripts/shots.mjs <out-dir> [--size=1440x900] [--times=07:00,13:00] [--full]   needs `npm run preview` on :4321
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [out, ...flags] = process.argv.slice(2);
const flag = (n, d) => flags.find((f) => f.startsWith(`--${n}=`))?.split('=')[1] ?? d;
const sizes = flag('size', '1440x900').split(','), times = flag('times', '07:00,13:00,17:30,22:00').split(',');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(sizes.flatMap((size) => times.map(async (ist) => {
  const [width, height] = size.split('x').map(Number);
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width < 800 ? 2 : 1 });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(ist, size, m.text().slice(0, 900)));
  page.on('pageerror', (e) => console.log(ist, size, 'PAGE ERROR', e.message));
  await page.goto(`http://localhost:4321/?ist=${ist}`);
  await page.waitForSelector('canvas[data-ready]', { timeout: 20000 }).catch(() => console.log(ist, 'canvas never became ready'));
  await page.evaluate(() => { document.querySelector('[data-motion]')?.click(); });
  await page.waitForTimeout(1300);
  const s = await page.evaluate(() => { const s = document.querySelector('canvas').scene?.state; return s && { ...s, wind: undefined }; });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (ist === times[0]) console.log(size, JSON.stringify(s), 'overflow', wide);
  await page.screenshot({ path: `${out}/${size}-${ist.replace(':', '')}.png`, ...(flags.includes('--full') ? { clip: { x: 0, y: 0, width, height: Math.round(height * 1.14) }, fullPage: true } : {}) });
  await page.close();
})));
await browser.close();
