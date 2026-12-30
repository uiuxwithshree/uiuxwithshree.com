// Social images and PNG icons. node scripts/social.mjs
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const url = (f, t) => `data:${t};base64,${readFileSync(f).toString('base64')}`;
const font = url('src/assets/fonts/jomhuria-latin-400-normal.woff2', 'font/woff2'), text = url('src/assets/fonts/hanken-grotesk-latin-wght-normal.woff2', 'font/woff2');
const cards = [['home', 'afternoon', 'Hey, I’m Shree!', 'Shree Chaurasia, Product Designer'], ['stadium', 'night', 'Stadium', 'Bringing match operations, ticket management and device monitoring together in one place.'], ['irctc', 'morning', 'IRCTC Redesign', 'A familiar IRCTC, just a little easier to use.'], ['district', 'evening', 'District on iPhone Fold', 'An interface I love, on a screen I wanted to explore.']];
const browser = await chromium.launch({ channel: 'chrome' });
await Promise.all(cards.map(async ([name, still, title, line]) => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const ink = /night|evening/.test(still) ? '#FFF9EC' : '#14211B';
  await page.setContent(`<style>@font-face{font-family:J;src:url(${font})}@font-face{font-family:H;src:url(${text});font-weight:100 900}
    body{margin:0;height:630px;background:url(${url(`public/hero/still-${still}.webp`, 'image/webp')}) 100% 58%/1370px auto;color:${ink};text-align:center}
    h1{margin:0;padding-top:120px;font:400 ${title.length > 18 ? 150 : 200}px/.66 J}p{margin:34px auto 0;max-width:24em;text-wrap:balance;font:600 30px/1.3 H}</style><h1>${title}</h1><p>${line}</p>`);
  await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(200);
  await page.screenshot({ path: `public/social/${name}.jpg`, type: 'jpeg', quality: 86 });
  await page.close();
}));
for (const [file, size, pad] of [['favicon.png', 48, 0], ['apple-touch-icon.png', 180, 0]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:${pad};background:${size > 100 ? '#EDCE08' : 'transparent'}"><img src="${url('public/favicon.svg', 'image/svg+xml')}" width="${size}" height="${size}" style="display:block">`);
  await page.waitForTimeout(100);
  await page.screenshot({ path: `public/${file}`, omitBackground: true });
  await page.close();
}
await browser.close();
