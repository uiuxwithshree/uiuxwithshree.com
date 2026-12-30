// Section screenshots and layout checks. node scripts/pages.mjs <out-dir> [--base=http://localhost:4322] [--path=/] [--sizes=1440,390] [--ist=13:00] [--only=selector]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [out, ...flags] = process.argv.slice(2);
const flag = (n, d) => flags.find((f) => f.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const base = flag('base', 'http://localhost:4322'), path = flag('path', ''), ist = flag('ist', '13:00'), only = flag('only', '');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(flag('sizes', '1440,390').split(',').map(async (w) => {
  const width = Number(w), page = await browser.newPage({ viewport: { width, height: width < 700 ? 844 : 900 }, deviceScaleFactor: width < 700 ? 2 : 1 });
  page.on('console', (m) => m.type() === 'error' && console.log(width, m.text().slice(0, 200), m.location().url));
  page.on('pageerror', (e) => console.log(width, 'PAGE ERROR', e.message));
  await page.goto(`${base}/${path.replace(/^\//, '')}?ist=${ist}`);
  await page.evaluate(async () => {
    document.querySelector('[data-motion]')?.click();
    for (let y = 0; y < document.body.scrollHeight; y += 350) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 70)); }
    await new Promise((r) => setTimeout(r, 3300));
  });
  const report = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    small: [...document.querySelectorAll('a[href], button')].filter((e) => e.offsetParent && !e.matches('.skip, p a')).map((e) => [e.textContent.trim().slice(0, 24), Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)]).filter(([, a, b]) => a < 44 || b < 44),
    hidden: [...document.querySelectorAll('main *, footer *')].filter((e) => getComputedStyle(e).opacity === '0' && !e.closest('canvas')).length,
    broken: [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src),
  }));
  console.log(width, JSON.stringify(report));
  await page.addStyleTag({ content: '.nav{position:absolute!important}' });
  const parts = only ? only.split('|') : ['.stadium', '.cura', '.ledgr', '.ember', '#ui-designs', '#about', 'footer'];
  for (const s of parts) {
    const box = await page.evaluate((q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return { y: r.top + scrollY, h: r.height }; }, s);
    if (box) await page.screenshot({ path: `${out}/${width}-${s.replace(/\W/g, '') || 'page'}.png`, fullPage: true, clip: { x: 0, y: Math.max(0, box.y - 40), width, height: Math.min(box.h + 80, 4000) } });
  }
  await page.close();
}));
await browser.close();
