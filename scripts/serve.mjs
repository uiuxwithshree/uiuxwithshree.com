// Static server with gzip and long-lived caching for hashed files. node scripts/serve.mjs <dir> <port>
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
const root = resolve(process.argv[2] ?? 'dist'), port = Number(process.argv[3] ?? 4322);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.pdf': 'application/pdf', '.avif': 'image/avif', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };
createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const wanted = normalize(join(root, url));
  if (!wanted.startsWith(root)) return res.writeHead(403).end();
  let status = 200, file = extname(wanted) ? wanted : join(wanted, 'index.html');
  let body = await readFile(file).catch(() => null);
  if (!body) { status = 404; file = join(root, '404.html'); body = await readFile(file).catch(() => Buffer.from('Not found')); }
  const type = types[extname(file)] ?? 'application/octet-stream', head = { 'content-type': type, 'cache-control': url.startsWith('/_astro/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600' };
  if (/text|xml|svg/.test(type) && /gzip/.test(req.headers['accept-encoding'] ?? '')) { body = gzipSync(body); head['content-encoding'] = 'gzip'; }
  res.writeHead(status, head).end(body);
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
