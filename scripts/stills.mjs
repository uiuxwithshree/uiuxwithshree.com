// Pre-render the four stills shown when WebGL2 is missing. Needs `npm run preview` on :4321.
import { chromium } from 'playwright-core';
import sharp from 'sharp';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all([['morning', '07:00'], ['afternoon', '13:00'], ['evening', '17:30'], ['night', '22:00']].map(async ([name, ist]) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, reducedMotion: 'reduce' });
  await page.goto(`http://localhost:4321/?ist=${ist}`);
  await page.waitForSelector('canvas[data-ready]');
  const png = await page.evaluate(() => { const c = document.querySelector('canvas'); c.scene.draw(); return c.toDataURL('image/png').split(',')[1]; });
  const out = await sharp(Buffer.from(png, 'base64')).webp({ quality: 78, effort: 6 }).toFile(`public/hero/still-${name}.webp`);
  console.log(name, out.width, out.height, Math.round(out.size / 1024), 'KB');
}));
await browser.close();
