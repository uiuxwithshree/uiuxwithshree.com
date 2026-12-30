// node scripts/encode-video.mjs <frames-dir> <out.mp4>   Plays the frames once in Chrome and records them as H.264.
import { chromium } from 'playwright-core';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const [dir, out] = process.argv.slice(2);
const names = readdirSync(dir).filter((f) => f.endsWith('.jpg')).sort();
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] });
const page = await browser.newPage();
await page.route('http://frames.local/**', (r) => {
  const f = new URL(r.request().url()).pathname.slice(1);
  return f ? r.fulfill({ body: readFileSync(`${dir}/${f}`), contentType: 'image/jpeg' }) : r.fulfill({ body: '<!doctype html>', contentType: 'text/html' });
});
await page.goto('http://frames.local/');
const { data, type, late } = await page.evaluate(async (names) => {
  const blobs = await Promise.all(names.map((n) => fetch('/' + n).then((r) => r.blob())));
  const first = await createImageBitmap(blobs[0]);
  const canvas = Object.assign(document.createElement('canvas'), { width: first.width, height: first.height });
  const g = canvas.getContext('2d'); g.drawImage(first, 0, 0);
  const type = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp8'].find((t) => MediaRecorder.isTypeSupported(t));
  const stream = canvas.captureStream(30), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 9e6 }), parts = [];
  rec.ondataavailable = (e) => parts.push(e.data);
  const stopped = new Promise((r) => (rec.onstop = r));
  const ahead = new Map(); let late = 0;
  const ready = (i) => { if (i < blobs.length && !ahead.has(i)) ahead.set(i, createImageBitmap(blobs[i])); return ahead.get(i); };
  for (let i = 0; i < 12; i++) await ready(i);
  rec.start(); const start = performance.now();
  for (let i = 0; i < blobs.length; i++) {
    ready(i + 12); const im = await ready(i);
    const wait = start + (i * 1000) / 30 - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait)); else if (wait < -34) late++;
    g.drawImage(im, 0, 0); im.close(); ahead.delete(i);
  }
  await new Promise((r) => setTimeout(r, 60)); rec.stop(); await stopped;
  const bytes = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { data: btoa(s), type, late };
}, names);
writeFileSync(out, Buffer.from(data, 'base64'));
console.log(type, names.length, 'frames,', late, 'late,', (data.length * 0.75 / 1e6).toFixed(1), 'MB');
await browser.close();
