// Whole-site checks. node scripts/check-site.mjs <base> <out-dir>
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
const [base = 'http://127.0.0.1:4323', out = '.'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const paths = ['/', '/work/stadium/', '/explorations/irctc/', '/explorations/district/', '/404.html'];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const scroll = (page) => page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 60)); } });
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const faint = () => [...document.querySelectorAll('main *, footer *')].filter((e) => getComputedStyle(e).opacity === '0' && e.tagName !== 'CANVAS').map((e) => e.className || e.tagName);

const links = async () => {
  const page = await browser.newPage(), ids = {}, wanted = [], heads = [];
  for (const p of paths) {
    await page.goto(base + p);
    const d = await page.evaluate(() => ({ ids: [...document.querySelectorAll('[id]')].map((e) => e.id), links: [...document.querySelectorAll('a')].map((a) => a.getAttribute('href')), h1: document.querySelectorAll('h1').length, levels: [...document.querySelectorAll('h1,h2,h3')].map((h) => +h.tagName[1]), title: document.title, description: document.querySelector('meta[name=description]').content.length, og: document.querySelector('meta[property="og:image"]').content, noAlt: [...document.images].filter((i) => !i.hasAttribute('alt')).length, gaps: document.querySelectorAll('.gap').length, landmarks: ['header', 'main', 'footer'].every((t) => document.querySelector(t)) }));
    ids[p] = d.ids; wanted.push(...d.links.map((l) => [p, l]));
    heads.push(`  ${p} h1:${d.h1} skips:${d.levels.some((l, i) => i && l - d.levels[i - 1] > 1)} noAlt:${d.noAlt} gaps:${d.gaps} landmarks:${d.landmarks} "${d.title}" (${d.description})`);
    const og = await page.request.get(base + new URL(d.og).pathname); if (!og.ok()) heads.push('  MISSING ' + d.og);
  }
  const bad = [];
  for (const [p, l] of wanted) {
    if (!l) { bad.push(`${p}: link without address`); continue; }
    if (/^(mailto|https?):/.test(l)) continue;
    const u = new URL(l, base + p), at = u.pathname.endsWith('/') || u.pathname.includes('.') ? u.pathname : u.pathname + '/';
    if (/\.pdf$/.test(at)) { const r = await fetch(base + at); if (!r.ok || !r.headers.get('content-type')?.includes('pdf')) bad.push(`${p}: ${l} is not a PDF`); }
    else if (!ids[at]) bad.push(`${p}: ${l} not a page`); else if (u.hash && !ids[at].includes(decodeURIComponent(u.hash.slice(1)))) bad.push(`${p}: ${l} has no target`);
  }
  await page.close();
  return `LINKS ${wanted.length} checked, ${bad.length} bad ${bad.join('; ')}\n${heads.join('\n')}`;
};
const plain = async () => (await Promise.all([['no JavaScript', { javaScriptEnabled: false }], ['reduced motion', { reducedMotion: 'reduce' }]].map(async ([name, o]) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o }), page = await ctx.newPage(), rows = [];
  for (const p of paths) {
    await page.goto(base + p); await page.waitForTimeout(700);
    const n = o.javaScriptEnabled === false ? await page.locator('main *, footer *').evaluateAll((els) => els.filter((e) => getComputedStyle(e).opacity === '0' && e.tagName !== 'CANVAS').length) : (await page.evaluate(faint)).length;
    rows.push(`${p} ${n}`);
    if (p === '/') await page.screenshot({ path: `${out}/${name.replace(' ', '-')}.png`, fullPage: true });
  }
  await ctx.close(); return `${name.toUpperCase()} invisible elements: ${rows.join(', ')}`;
}))).join('\n');
const shift = async () => (await Promise.all([[1440, 900], [390, 844]].map(async ([width, height]) => {
  const rows = [];
  for (const p of paths.slice(0, 4)) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.addInitScript(() => { window.cls = 0; window.lcp = 0; new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.cls += e.value; })).observe({ type: 'layout-shift', buffered: true }); new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.lcp = e.startTime))).observe({ type: 'largest-contentful-paint', buffered: true }); });
    await page.goto(base + p); await page.waitForTimeout(1200); await scroll(page); await page.waitForTimeout(300);
    rows.push(`${p} ${(await page.evaluate(() => window.cls)).toFixed(4)}`); await page.close();
  }
  return `CLS ${width}: ${rows.join(', ')}`;
}))).join('\n');
const footer = async (ist, width) => {
  const page = await browser.newPage({ viewport: { width, height: width < 700 ? 844 : 900 }, reducedMotion: 'reduce' });
  await page.goto(`${base}/?ist=${ist}`); await scroll(page);
  await page.waitForFunction(() => { const i = document.querySelector('.meadow'); return i.complete && i.naturalWidth; }); await page.waitForTimeout(300);
  const info = await page.evaluate(() => {
    const words = document.querySelector('footer .words'); document.querySelector('.nav').style.display = 'none';
    const boxes = [...words.querySelectorAll('h2, p')].flatMap((e) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].map((b) => [b.x, b.y + scrollY, b.width, b.height]); });
    const ink = getComputedStyle(words).color.match(/\d+/g).map(Number); words.style.visibility = 'hidden'; return { boxes, ink };
  });
  const { data, info: im } = await sharp(await page.screenshot({ fullPage: true })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const t = lum(...info.ink), c = [];
  for (const [x, y, w, h] of info.boxes) for (let j = y | 0; j < y + h; j += 2) for (let i = x | 0; i < x + w; i += 2) { const k = (j * im.width + i) * 3, l = lum(data[k], data[k + 1], data[k + 2]); c.push((Math.max(l, t) + .05) / (Math.min(l, t) + .05)); }
  c.sort((a, b) => a - b); await page.close();
  return `FOOTER ${ist} ${width}: worst 1% ${c[Math.floor(c.length * .01)].toFixed(1)}:1`;
};
const keys = async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await page.goto(base + '/'); await page.waitForTimeout(900);
  const seen = [], faults = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab'); await page.waitForTimeout(i > 6 ? 1100 : 60);
    const f = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const s = getComputedStyle(e), r = e.getBoundingClientRect(); return { t: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 26), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2, on: r.bottom > 0 && r.top < innerHeight }; });
    if (!f) break; seen.push(f.t); if (!f.ring || !f.on) faults.push(JSON.stringify(f));
  }
  await page.close(); return `KEYBOARD ${seen.join(' > ')}\n  without ring or off-screen: ${faults.join(' ') || 'none'}`;
};
const behave = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await ctx.newPage(); let js = 0, all = 0; const parts = [];
  page.on('response', async (r) => { const n = Number(r.headers()['content-length'] ?? 0) || (await r.request().sizes().catch(() => ({ responseBodySize: 0 }))).responseBodySize; all += n; if (/\.js/.test(r.url())) { js += n; parts.push(n); } });
  await page.goto(base + '/'); await page.waitForTimeout(2500);
  const first = [js, all];
  const nav = () => page.evaluate(() => { const n = document.querySelector('.nav'); return `${n.hasAttribute('data-solid') ? 'solid' : 'clear'}/${n.hasAttribute('data-hidden') ? 'hidden' : 'shown'}`; });
  const steps = [await nav()]; for (const y of [2000, 2400, 2200]) { await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(150); steps.push(await nav()); }
  await page.addInitScript(() => addEventListener('pagereveal', (e) => (window.morph = !!e.viewTransition)));
  await page.evaluate(() => document.querySelector('a[href="/work/stadium"]').click()); await page.waitForURL('**/work/stadium**'); await page.waitForTimeout(500);
  const morph = await page.evaluate(() => window.morph);
  await page.evaluate(() => scrollTo({ top: document.getElementById(document.querySelectorAll('.index a')[4].hash.slice(1)).offsetTop + 300, behavior: 'instant' })); await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/index.png` });
  const current = await page.evaluate(() => document.querySelector('.index [aria-current]')?.textContent);
  await ctx.close();
  return `WEIGHT first view: JS ${(first[0] / 1024).toFixed(1)} KB gzipped, everything ${(first[1] / 1024).toFixed(0)} KB\nNAV top, down, down, up: ${steps.join(' ')}\nPAGE CHANGE view transition: ${morph}; section index marks "${current}"`;
};
const jobs = [links(), plain(), shift(), keys(), behave(), ...['07:00', '13:00', '17:30', '22:00'].flatMap((t) => [1440, 390].map((w) => footer(t, w)))];
for (const r of await Promise.allSettled(jobs)) console.log(r.status === 'fulfilled' ? r.value : 'FAILED ' + r.reason);
await browser.close();
