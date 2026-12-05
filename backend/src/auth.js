'use strict';
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const config = require('./config');
const { db } = require('./db');
const { HttpError } = require('./http');

const scrypt = promisify(crypto.scrypt);
const b64u = b => Buffer.from(b).toString('base64url');

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
async function verifyPassword(pw, stored) {
  const [alg, saltHex, hashHex] = String(stored).split('$');
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(pw, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}
// İstifadəçi tapılmayanda da eyni vaxt sərf olunsun deyə
let dummyHash = null;
async function burnTime(pw) {
  dummyHash = dummyHash || await hashPassword('dummy-password');
  await verifyPassword(pw, dummyHash);
}

function signToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify({ sub: user.id, role: user.role, iat: now, exp: now + config.tokenTtlSec }));
  const sig = crypto.createHmac('sha256', config.jwtSecret).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}
function verifyToken(token) {
  const parts = String(token).split('.');
  if (parts.length !== 3) return null;
  const expected = crypto.createHmac('sha256', config.jwtSecret).update(`${parts[0]}.${parts[1]}`).digest();
  let given; try { given = Buffer.from(parts[2], 'base64url'); } catch { return null; }
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const p = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return p.exp > Math.floor(Date.now() / 1000) ? p : null;
  } catch { return null; }
}

const publicUser = u => ({ id: u.id, name: u.name, email: u.email, role: u.role, lang: u.lang, theme: u.theme });

// Middleware-lər
async function optionalAuth(ctx) {
  const h = ctx.req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return;
  const p = verifyToken(h.slice(7));
  if (!p) throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired token');
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(p.sub);
  if (!user) throw new HttpError(401, 'INVALID_TOKEN', 'Account no longer exists');
  if (user.disabled) throw new HttpError(403, 'ACCOUNT_DISABLED', 'This account has been disabled');
  ctx.user = user;
}
async function requireAuth(ctx) {
  await optionalAuth(ctx);
  if (!ctx.user) throw new HttpError(401, 'UNAUTHORIZED', 'Login required');
}
async function requireAdmin(ctx) {
  await requireAuth(ctx);
  if (ctx.user.role !== 'admin') throw new HttpError(403, 'FORBIDDEN', 'Admin only');
}

function activeSubscription(userId) {
  return db.prepare(`SELECT id, plan, status, price_azn AS priceAzn, started_at AS startedAt, expires_at AS expiresAt
    FROM subscriptions WHERE user_id = ? AND status = 'active' AND expires_at > ? ORDER BY expires_at DESC LIMIT 1`)
    .get(userId, new Date().toISOString()) || null;
}

async function ensureAdmin() {
  if (!config.adminEmail || !config.adminPassword) return;
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(config.adminEmail);
  if (exists) return;
  db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')")
    .run('Admin', config.adminEmail, await hashPassword(config.adminPassword));
  console.log(`Admin hesabı yaradıldı: ${config.adminEmail}`);
}

module.exports = { hashPassword, verifyPassword, burnTime, signToken, verifyToken, publicUser,
  optionalAuth, requireAuth, requireAdmin, activeSubscription, ensureAdmin };
