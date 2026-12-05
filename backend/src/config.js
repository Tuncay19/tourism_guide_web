'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');

// Sadə .env oxuyucu (asılılıq yoxdur)
(function loadDotEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!(m[1] in process.env)) process.env[m[1]] = v;
  }
})();

const env = process.env;
const isProd = env.NODE_ENV === 'production';

function resolveSecret() {
  if (env.JWT_SECRET) return env.JWT_SECRET;
  if (isProd) throw new Error('JWT_SECRET təyin olunmalıdır (NODE_ENV=production).');
  // Development: təsadüfi açar yaradılıb fayla yazılır ki, restartda sessiyalar itməsin
  const dir = path.join(ROOT, 'data');
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, '.dev-secret');
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
  const s = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(f, s, { mode: 0o600 });
  return s;
}

const dbPath = env.DB_PATH || path.join('data', 'azturizm.db');
if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(ROOT, dbPath)), { recursive: true });

module.exports = {
  ROOT,
  isProd,
  port: Number(env.PORT) || 3000,
  host: env.HOST || '0.0.0.0',
  jwtSecret: resolveSecret(),
  tokenTtlSec: 7 * 24 * 3600,
  dbPath: dbPath === ':memory:' ? dbPath : path.resolve(ROOT, dbPath),
  // Frontend qovluğu (backend onu da yayımlaya bilər, tək serverlə işləmək üçün). Yoxdursa yalnız API işləyir.
  frontendDir: path.resolve(ROOT, env.FRONTEND_DIR || path.join('..', 'frontend')),
  seedDir: path.join(ROOT, 'seed'),
  corsOrigins: (env.CORS_ORIGINS || '*').split(',').map(s => s.trim()).filter(Boolean),
  trustProxy: env.TRUST_PROXY === 'true',
  // Google ilə giriş: bir və ya bir neçə OAuth Client ID (vergüllə). Boşdursa Google düyməsi görünmür.
  googleClientIds: (env.GOOGLE_CLIENT_ID || '').split(',').map(s => s.trim()).filter(Boolean),
  maxUploadBytes: 8 * 1024 * 1024, // admin şəkil yükləmə limiti
  authRateMax: Number(env.AUTH_RATE_MAX) || 20, // giriş/qeydiyyat: dəqiqədə IP başına icazə verilən sorğu
  adminEmail: (env.ADMIN_EMAIL || '').trim().toLowerCase(),
  adminPassword: env.ADMIN_PASSWORD || '',
  paymentMode: env.PAYMENT_MODE || 'demo',
  requireSubscriptionForAi: env.REQUIRE_SUBSCRIPTION_FOR_AI === 'true',
  plans: {
    basic: { code: 'basic', priceAzn: 2.99, days: 30, features: ['explore'] },
    premium: { code: 'premium', priceAzn: 6.99, days: 30, features: ['explore', 'ai_route'] }
  },
  emergency: { fire: '101', police: '102', ambulance: '103', gas: '104', unified: '112' }
};
