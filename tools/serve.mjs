// Vorschau von dist/ mit denselben Adressen wie auf dem Server (/impressum statt /impressum.html).
//   node build.mjs && node tools/serve.mjs   →  http://localhost:8080
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'dist');
const PORT = Number(process.env.PORT) || 8080;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain',
  '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
// wie in deploy/nginx.conf: nur das Notenatelier darf eigene Skripte ausführen
const CSP = "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self'; font-src 'self'; script-src 'self'; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'";

http
  .createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const candidates = url === '/' ? ['index.html'] : [url, `${url}.html`, `${url}/index.html`];
    const file = candidates.map((c) => path.join(DIST, path.normalize(c))).find((f) => f.startsWith(DIST) && fs.existsSync(f) && fs.statSync(f).isFile());
    const target = file || path.join(DIST, '404.html');
    res.writeHead(file ? 200 : 404, { 'Content-Type': TYPES[path.extname(target)] || 'application/octet-stream', ...(url.startsWith('/notenatelier/') ? { 'Content-Security-Policy': CSP } : {}) });
    fs.createReadStream(target).pipe(res);
  })
  .listen(PORT, () => console.log(`Vorschau: http://localhost:${PORT}`));
