'use strict';

class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message || code);
    this.status = status; this.code = code; this.details = details;
  }
}
const bad = (code, message, details) => new HttpError(400, code, message, details);

class Router {
  constructor() { this.routes = []; }
  add(method, pattern, mw, handler) {
    if (!handler) { handler = mw; mw = []; }
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:([a-zA-Z_]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
    this.routes.push({ method, re, keys, mw, handler });
  }
  get(p, a, b) { this.add('GET', p, a, b); }
  post(p, a, b) { this.add('POST', p, a, b); }
  put(p, a, b) { this.add('PUT', p, a, b); }
  patch(p, a, b) { this.add('PATCH', p, a, b); }
  delete(p, a, b) { this.add('DELETE', p, a, b); }
  match(method, pathname) {
    let pathMatched = false;
    for (const r of this.routes) {
      const m = r.re.exec(pathname);
      if (!m) continue;
      pathMatched = true;
      if (r.method !== method) continue;
      const params = {};
      r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      return { route: r, params };
    }
    return { route: null, pathMatched };
  }
}

// Cavab köməkçiləri: handler bunları qaytarır
const created = data => ({ __status: 201, data });
const noContent = () => ({ __status: 204 });

async function readBody(req, limit = 1024 * 1024) {
  const chunks = []; let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request body too large');
    chunks.push(c);
  }
  if (!size) return {};
  try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8')); return v && typeof v === 'object' ? v : {}; }
  catch { throw bad('INVALID_JSON', 'Request body must be valid JSON'); }
}

// Şəkil yükləmə üçün: JSON deyil, xam bayt (Content-Type: image/*)
async function readRaw(req, limit) {
  const chunks = []; let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, 'PAYLOAD_TOO_LARGE', `File too large (max ${Math.floor(limit / 1048576)} MB)`);
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

function clientIp(req, trustProxy) {
  if (trustProxy) {
    const xf = req.headers['x-forwarded-for'];
    if (xf) return String(xf).split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

// Yaddaşda sadə rate limiter (bir proses üçün; çox serverdə Redis lazımdır)
function rateLimit({ name, windowMs, max }) {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.reset < now) hits.delete(k); }, windowMs).unref();
  return async ctx => {
    const key = name + ':' + ctx.ip;
    const now = Date.now();
    let h = hits.get(key);
    if (!h || h.reset < now) { h = { count: 0, reset: now + windowMs }; hits.set(key, h); }
    if (++h.count > max) {
      ctx.res.setHeader('Retry-After', Math.ceil((h.reset - now) / 1000));
      throw new HttpError(429, 'RATE_LIMITED', 'Too many requests, try again later');
    }
  };
}

module.exports = { HttpError, bad, Router, created, noContent, readBody, readRaw, clientIp, rateLimit };
