'use strict';
// Google ID token yoxlaması (Sign in with Google). Xarici paket yoxdur:
// token Google-un açıq açarları (JWKS) ilə RS256 imzası üzrə yoxlanılır.
const crypto = require('node:crypto');
const config = require('./config');
const { HttpError } = require('./http');

const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
let cache = { keys: null, expires: 0 };

async function defaultKeyProvider(forceRefresh) {
  if (!forceRefresh && cache.keys && cache.expires > Date.now()) return cache.keys;
  let res;
  try { res = await fetch(CERTS_URL, { signal: AbortSignal.timeout(5000) }); }
  catch { throw new HttpError(503, 'GOOGLE_UNAVAILABLE', 'Could not reach Google'); }
  if (!res.ok) throw new HttpError(503, 'GOOGLE_UNAVAILABLE', 'Could not load Google keys');
  const data = await res.json();
  const m = /max-age=(\d+)/.exec(res.headers.get('cache-control') || '');
  cache = { keys: data.keys || [], expires: Date.now() + (m ? Number(m[1]) : 3600) * 1000 };
  return cache.keys;
}

let provider = defaultKeyProvider;
const setKeyProvider = fn => { provider = fn || defaultKeyProvider; }; // testlər üçün

const invalid = () => new HttpError(401, 'INVALID_GOOGLE_TOKEN', 'Invalid Google token');

async function verifyIdToken(idToken) {
  if (!config.googleClientIds.length) throw new HttpError(501, 'GOOGLE_NOT_CONFIGURED', 'Google sign-in is not configured');
  if (typeof idToken !== 'string' || idToken.length > 4096) throw invalid();
  const parts = idToken.split('.');
  if (parts.length !== 3) throw invalid();

  let header, p;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    p = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch { throw invalid(); }
  if (!header || header.alg !== 'RS256' || !header.kid || !p || typeof p !== 'object') throw invalid();

  let jwk = (await provider(false)).find(k => k.kid === header.kid);
  if (!jwk) jwk = (await provider(true)).find(k => k.kid === header.kid); // açar dəyişmiş ola bilər
  if (!jwk) throw invalid();

  let ok = false;
  try {
    ok = crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]),
      crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(parts[2], 'base64url'));
  } catch { ok = false; }
  if (!ok) throw invalid();

  const now = Math.floor(Date.now() / 1000);
  if (p.iss !== 'https://accounts.google.com' && p.iss !== 'accounts.google.com') throw invalid();
  if (!config.googleClientIds.includes(p.aud)) throw invalid();
  if (typeof p.exp !== 'number' || p.exp < now - 60) throw invalid();
  if (typeof p.iat === 'number' && p.iat > now + 300) throw invalid();
  if (!p.sub || typeof p.email !== 'string' || !p.email) throw invalid();
  if (p.email_verified !== true && p.email_verified !== 'true') throw invalid();

  return { sub: String(p.sub), email: p.email.trim().toLowerCase(), name: typeof p.name === 'string' ? p.name : '' };
}

module.exports = { verifyIdToken, setKeyProvider };
