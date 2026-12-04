'use strict';
// Frontend üçün sadə statik server (asılılıq yoxdur). Yalnız development üçündür;
// production-da frontend/ qovluğunu istənilən statik hostinqə (nginx, Netlify, GitHub Pages...) yükləyə bilərsiniz.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
(function loadDotEnv() {
  const f = path.join(ROOT, '.env');
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    if (!(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
})();

const PORT = Number(process.env.PORT) || 5173;
// API_URL təyin olunmayıbsa backend-in standart ünvanı; boş buraxılsa "eyni server" deməkdir
const API_URL = (process.env.API_URL !== undefined ? process.env.API_URL : 'http://localhost:3000').replace(/\/+$/, '');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon'
};

http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
  if (rel === '/') rel = '/index.html';

  // js/config.js .env-dəki API_URL ilə dinamik yaradılır
  if (rel === '/js/config.js') {
    const body = `window.AZTURIZM_API_BASE = ${JSON.stringify(API_URL)};\n`;
    res.writeHead(200, { 'Content-Type': MIME['.js'], 'Cache-Control': 'no-cache' });
    return res.end(req.method === 'HEAD' ? undefined : body);
  }

  const file = path.normalize(path.join(ROOT, rel));
  const blocked = /(^|[\\/])(\.|node_modules|serve\.js|package\.json)/.test(path.relative(ROOT, file));
  if (!file.startsWith(ROOT + path.sep) || blocked) { res.writeHead(403); return res.end('Forbidden'); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': rel.startsWith('/images/') ? 'public, max-age=604800' : 'no-cache'
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}).listen(PORT, () => {
  console.log(`Frontend işləyir: http://localhost:${PORT}   (API: ${API_URL || 'eyni server'})`);
});
