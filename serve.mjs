// Local preview: node serve.mjs, then open http://localhost:5182. Not needed on a web host.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = import.meta.dirname, port = 5182;
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (/^\/(long-reach|fx3-side-grip|stats)$/.test(p)) { res.writeHead(301, { location: p + '/' }); return res.end(); }
  const f = path.join(root, p.replace(/\/$/, '/index.html'));
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'content-length': fs.statSync(f).size, 'cache-control': 'no-cache' });
  if (req.method === 'HEAD') return res.end(); fs.createReadStream(f).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`Landing page: http://localhost:${port}`));
