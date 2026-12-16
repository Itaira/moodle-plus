// Local server: `npm start`, then open http://localhost:4545
// (The hosted version runs the same API through api/index.js on Vercel. See docs/deploy.md.)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApi, syncDueUsers } from './lib/app.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
// PUBLIC_DIR lets design variations (variants/<x>/public) run against the same API.
const PUBLIC = path.resolve(process.env.PUBLIC_DIR || path.join(ROOT, 'public'));
const PORT = Number(process.env.PORT || 4545);
const HOST = process.env.HOST || '127.0.0.1';
const ALLOWED_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`, `[::1]:${PORT}`]);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.mjs': 'text/javascript; charset=utf-8', '.pfb': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

function serveStatic(res, pathname, range) {
  // A folder's own page (/welcome/ → /welcome/index.html), as Vercel serves it.
  const rel = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
  const file = path.normalize(path.join(PUBLIC, rel));
  if (file.startsWith(PUBLIC) && fs.existsSync(file) && fs.statSync(file).isDirectory() && fs.existsSync(path.join(file, 'index.html'))) {
    res.writeHead(301, { location: `${pathname}/` }); return res.end();
  }
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return serveStatic(res, '/');
  const type = MIME[path.extname(file)] || 'application/octet-stream';
  const size = fs.statSync(file).size;
  // Byte ranges: Safari plays a video only from a server that answers them (the landing page's hero loop).
  const m = /^bytes=(\d*)-(\d*)$/.exec(range || '');
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start > end || start >= size) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { 'content-type': type, 'cache-control': 'no-cache', 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache', 'accept-ranges': 'bytes', 'content-length': size });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname.startsWith('/api/')) return handleApi(req, res, { allowedHosts: HOST === '127.0.0.1' ? ALLOWED_HOSTS : null });
  return serveStatic(res, pathname, req.headers.range);
});

server.listen(PORT, HOST, () => {
  console.log(`\n  Moodle+ is running →  http://localhost:${PORT}\n`);
  setTimeout(autoSync, 1500);
  setInterval(autoSync, 15 * 60_000).unref();
});

// Everyone whose data is older than their own "auto sync every N hours" (see syncDueUsers in lib/app.js).
async function autoSync() {
  try {
    const out = await syncDueUsers();
    if (out.synced.length) console.log(`Auto-sync finished (${out.synced.length})`);
    if (out.failed.length) console.log(`Auto-sync failed for ${out.failed.length}`);
  } catch (e) {
    console.log(`Auto-sync failed: ${e.message}`);
  }
}
