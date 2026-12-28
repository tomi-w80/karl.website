// Vorschau von dist/ mit denselben Adressen wie auf dem Server (/impressum statt /impressum.html).
//   node build.mjs && node tools/serve.mjs   →  http://localhost:8080
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'dist');
const PORT = Number(process.env.PORT) || 8080;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };

http
  .createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const candidates = url === '/' ? ['index.html'] : [url, `${url}.html`];
    const file = candidates.map((c) => path.join(DIST, path.normalize(c))).find((f) => f.startsWith(DIST) && fs.existsSync(f) && fs.statSync(f).isFile());
    const target = file || path.join(DIST, '404.html');
    res.writeHead(file ? 200 : 404, { 'Content-Type': TYPES[path.extname(target)] || 'application/octet-stream' });
    fs.createReadStream(target).pipe(res);
  })
  .listen(PORT, () => console.log(`Vorschau: http://localhost:${PORT}`));
