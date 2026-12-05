'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');
const { HttpError, Router, readBody, readRaw, clientIp, rateLimit } = require('./http');
const { ensureAdmin } = require('./auth');
const { seed } = require('./seed');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json'
};

function buildRouter() {
  const r = new Router();
  const limits = {
    auth: rateLimit({ name: 'auth', windowMs: 60_000, max: config.authRateMax }),
    sos: rateLimit({ name: 'sos', windowMs: 60_000, max: 10 }),
    ai: rateLimit({ name: 'ai', windowMs: 60_000, max: 20 }),
    support: rateLimit({ name: 'support', windowMs: 60_000, max: 20 })
  };
  for (const m of ['places', 'auth', 'sos', 'subscriptions', 'ai', 'support', 'admin/index']) require(`./routes/${m}`)(r, { limits });
  r.get('/api/health', () => ({ status: 'ok', time: new Date().toISOString() }));
  return r;
}

function setHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  const origin = req.headers.origin;
  if (origin) {
    if (config.corsOrigins.includes('*')) res.setHeader('Access-Control-Allow-Origin', '*');
    else if (config.corsOrigins.includes(origin)) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age', '600');
  }
}

function sendJson(res, status, data) {
  const body = data === undefined ? '' : JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return sendJson(res, 400, { error: { code: 'BAD_PATH', message: 'Bad path' } }); }
  if (rel === '/' || rel === '') rel = '/index.html';
  // Backend frontend-i özü yayımlayanda API ünvanı həmişə eyni serverdir
  if (rel === '/js/config.js') {
    const body = "window.AZTURIZM_API_BASE = '';\n";
    res.writeHead(200, { 'Content-Type': MIME['.js'], 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-cache' });
    return res.end(req.method === 'HEAD' ? undefined : body);
  }
  const file = path.normalize(path.join(config.frontendDir, rel));
  if (!file.startsWith(config.frontendDir + path.sep)) return sendJson(res, 403, { error: { code: 'FORBIDDEN', message: 'Forbidden' } });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'Not found' } });
    const ext = path.extname(file).toLowerCase();
    const isImg = rel.startsWith('/images/');
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size,
      'Cache-Control': isImg ? 'public, max-age=604800' : 'no-cache'
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

async function createApp() {
  await ensureAdmin();
  const s = seed();
  if (!s.skipped) console.log(`İlkin məlumat yükləndi: ${s.inserted} məkan (şəkli olmayan: ${s.missingImages}, bax data/missing-images.txt)`);
  const router = buildRouter();

  return http.createServer(async (req, res) => {
    try {
      setHeaders(req, res);
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
      const url = new URL(req.url, 'http://localhost');
      if (!url.pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: { code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed' } });
        return serveStatic(req, res, url.pathname);
      }
      const { route, params, pathMatched } = router.match(req.method, url.pathname);
      if (!route) throw pathMatched ? new HttpError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed') : new HttpError(404, 'NOT_FOUND', 'Endpoint not found');
      const ctx = { req, res, params, query: Object.fromEntries(url.searchParams), body: {}, user: null, ip: clientIp(req, config.trustProxy) };
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        if (String(req.headers['content-type'] || '').startsWith('image/')) ctx.raw = await readRaw(req, config.maxUploadBytes);
        else ctx.body = await readBody(req);
      }
      for (const mw of route.mw) await mw(ctx);
      const result = await route.handler(ctx);
      if (result === undefined) return sendJson(res, 204);
      if (result && result.__status) return sendJson(res, result.__status, result.data);
      return sendJson(res, 200, result);
    } catch (e) {
      if (e instanceof HttpError) return sendJson(res, e.status, { error: { code: e.code, message: e.message, details: e.details } });
      console.error(e);
      sendJson(res, 500, { error: { code: 'INTERNAL', message: 'Internal server error' } });
    }
  });
}

module.exports = { createApp };
