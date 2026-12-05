'use strict';
const { db } = require('../db');
const { HttpError, bad, created, noContent } = require('../http');
const A = require('../auth');
const { LANGS } = require('../places');
const config = require('../config');
const { verifyIdToken } = require('../google');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const cleanStr = (v, min, max, field) => {
  if (typeof v !== 'string') throw bad('VALIDATION', `${field} is required`, { field });
  const s = v.trim();
  if (s.length < min || s.length > max) throw bad('VALIDATION', `${field} must be ${min}-${max} characters`, { field });
  return s;
};

module.exports = (r, { limits }) => {
  r.post('/api/auth/register', [limits.auth], async ctx => {
    const name = cleanStr(ctx.body.name, 2, 80, 'name');
    const email = cleanStr(ctx.body.email, 3, 254, 'email').toLowerCase();
    if (!EMAIL_RE.test(email)) throw bad('INVALID_EMAIL', 'E-mail address is not valid', { field: 'email' });
    const password = ctx.body.password;
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) throw bad('WEAK_PASSWORD', 'Password must be 6-128 characters', { field: 'password' });
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'EMAIL_TAKEN', 'This e-mail is already registered');
    const lang = LANGS.includes(ctx.body.lang) ? ctx.body.lang : 'AZ';
    const theme = ctx.body.theme === 'dark' ? 'dark' : 'light';
    const info = db.prepare('INSERT INTO users (name, email, password_hash, lang, theme) VALUES (?, ?, ?, ?, ?)')
      .run(name, email, await A.hashPassword(password), lang, theme);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    return created({ token: A.signToken(user), user: A.publicUser(user), subscription: null });
  });

  r.post('/api/auth/login', [limits.auth], async ctx => {
    const email = typeof ctx.body.email === 'string' ? ctx.body.email.trim().toLowerCase() : '';
    const password = typeof ctx.body.password === 'string' ? ctx.body.password : '';
    if (!email || !password) throw bad('VALIDATION', 'email and password are required');
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    const ok = user ? await A.verifyPassword(password, user.password_hash) : (await A.burnTime(password), false);
    if (!ok) throw new HttpError(401, 'INVALID_CREDENTIALS', 'E-mail or password is incorrect');
    if (user.disabled) throw new HttpError(403, 'ACCOUNT_DISABLED', 'This account has been disabled'); // yalnız parol düzgün olduqda bildirilir
    return { token: A.signToken(user), user: A.publicUser(user), subscription: A.activeSubscription(user.id) };
  });

  // Frontend bunu oxuyub Google düyməsini göstərib-göstərməyəcəyini bilir (Client ID gizli deyil)
  r.get('/api/auth/config', () => ({ googleClientId: config.googleClientIds[0] || null }));

  // Google ilə giriş/qeydiyyat. body: { credential: <Google ID token>, lang?, theme? }
  r.post('/api/auth/google', [limits.auth], async ctx => {
    const g = await verifyIdToken(ctx.body.credential);
    let user = db.prepare('SELECT * FROM users WHERE google_sub = ?').get(g.sub);
    let created = false;
    if (!user) {
      const sameEmail = db.prepare('SELECT * FROM users WHERE email = ?').get(g.email);
      if (sameEmail) {
        // Google e-poçtun sahibliyini təsdiqləyib, mövcud hesaba bağlanır
        db.prepare('UPDATE users SET google_sub = ? WHERE id = ?').run(g.sub, sameEmail.id);
      } else {
        const name = (g.name.trim() || g.email.split('@')[0]).slice(0, 80).padEnd(2, ' ');
        const lang = LANGS.includes(ctx.body.lang) ? ctx.body.lang : 'AZ';
        const theme = ctx.body.theme === 'dark' ? 'dark' : 'light';
        // Parolsuz hesab: '!google' scrypt formatında olmadığı üçün parol ilə girişə heç vaxt uyğun gəlmir
        db.prepare("INSERT INTO users (name, email, password_hash, google_sub, lang, theme) VALUES (?, ?, '!google', ?, ?, ?)")
          .run(name, g.email, g.sub, lang, theme);
        created = true;
      }
      user = db.prepare('SELECT * FROM users WHERE google_sub = ?').get(g.sub);
    }
    if (user.disabled) throw new HttpError(403, 'ACCOUNT_DISABLED', 'This account has been disabled');
    return { token: A.signToken(user), user: A.publicUser(user), subscription: A.activeSubscription(user.id), created };
  });

  r.get('/api/auth/me', [A.requireAuth], ctx => ({ user: A.publicUser(ctx.user), subscription: A.activeSubscription(ctx.user.id) }));

  // Dil/tema seçimi hesabda saxlanır (başqa cihazda da eyni olsun)
  r.patch('/api/auth/preferences', [A.requireAuth], ctx => {
    const { lang, theme } = ctx.body;
    if (lang !== undefined && !LANGS.includes(lang)) throw bad('VALIDATION', 'lang must be AZ, ENG or RU');
    if (theme !== undefined && !['light', 'dark'].includes(theme)) throw bad('VALIDATION', 'theme must be light or dark');
    db.prepare('UPDATE users SET lang = COALESCE(?, lang), theme = COALESCE(?, theme) WHERE id = ?').run(lang ?? null, theme ?? null, ctx.user.id);
    return { user: A.publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.user.id)) };
  });

  // Hesabı sil: istifadəçi, abunəliklər, marşrutlar, dəstək yazışması silinir; SOS qeydləri hesabdan ayrılır
  r.delete('/api/auth/me', [A.requireAuth], ctx => {
    if (ctx.user.role === 'admin') throw new HttpError(403, 'FORBIDDEN', 'Admin accounts cannot be self-deleted');
    db.prepare('DELETE FROM support_messages WHERE thread_id = ?').run('u' + ctx.user.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(ctx.user.id);
    return noContent();
  });
};
