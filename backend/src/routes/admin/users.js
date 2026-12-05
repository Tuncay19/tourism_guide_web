'use strict';
const config = require('../../config');
const { db } = require('../../db');
const { HttpError, bad, created, noContent } = require('../../http');
const A = require('../../auth');
const { admin, paginate, likeParam, audit, idParam } = require('./_util');

const SORTS = { createdAt: 'u.created_at', name: 'u.name COLLATE NOCASE', email: 'u.email' };

const baseSelect = `SELECT u.id, u.name, u.email, u.role, u.lang, u.theme, u.disabled, u.created_at AS createdAt,
  (u.google_sub IS NOT NULL) AS google, (u.password_hash != '!google') AS hasPassword,
  (SELECT plan FROM subscriptions s WHERE s.user_id = u.id AND s.status = 'active' AND s.expires_at > ? ORDER BY s.expires_at DESC LIMIT 1) AS plan,
  (SELECT expires_at FROM subscriptions s WHERE s.user_id = u.id AND s.status = 'active' AND s.expires_at > ? ORDER BY s.expires_at DESC LIMIT 1) AS planExpiresAt
  FROM users u`;

const shape = u => ({ ...u, disabled: !!u.disabled, google: !!u.google, hasPassword: !!u.hasPassword });

function getUser(id) {
  const now = new Date().toISOString();
  const u = db.prepare(baseSelect + ' WHERE u.id = ?').get(now, now, id);
  if (!u) throw new HttpError(404, 'NOT_FOUND', 'User not found');
  return shape(u);
}

function grantSubscription(userId, planCode, days, ref) {
  const plan = config.plans[planCode];
  const now = new Date();
  db.prepare("UPDATE subscriptions SET status = 'replaced' WHERE user_id = ? AND status = 'active'").run(userId);
  db.prepare('INSERT INTO subscriptions (user_id, plan, status, price_azn, payment_ref, started_at, expires_at) VALUES (?,?,?,?,?,?,?)')
    .run(userId, plan.code, 'active', 0, ref, now.toISOString(), new Date(now.getTime() + days * 86400000).toISOString());
}

module.exports = r => {
  // GET /api/admin/users?q=ali&role=user&disabled=1&subscribed=1&sort=createdAt&dir=desc&limit=50&offset=0
  r.get('/api/admin/users', admin, ctx => {
    const { q, role, disabled, subscribed, sort, dir } = ctx.query;
    const where = []; const params = [];
    const now = new Date().toISOString();
    if (q) { where.push("(LOWER(u.name) LIKE ? ESCAPE '\\' OR LOWER(u.email) LIKE ? ESCAPE '\\')"); params.push(likeParam(q), likeParam(q)); }
    if (role) { if (!['user', 'admin'].includes(role)) throw bad('VALIDATION', 'role must be user or admin'); where.push('u.role = ?'); params.push(role); }
    if (disabled !== undefined) { where.push('u.disabled = ?'); params.push(disabled === '1' || disabled === 'true' ? 1 : 0); }
    if (subscribed !== undefined) {
      where.push(`${subscribed === '1' || subscribed === 'true' ? '' : 'NOT '}EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id AND s.status = 'active' AND s.expires_at > ?)`);
      params.push(now);
    }
    const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
    const { limit, offset } = paginate(ctx.query);
    const order = (SORTS[sort] || SORTS.createdAt) + (dir === 'asc' ? ' ASC' : ' DESC');
    const total = db.prepare('SELECT COUNT(*) AS n FROM users u' + w).get(...params).n;
    const items = db.prepare(`${baseSelect}${w} ORDER BY ${order}, u.id DESC LIMIT ? OFFSET ?`).all(now, now, ...params, limit, offset).map(shape);
    return { items, total, limit, offset };
  });

  r.get('/api/admin/users/:id', admin, ctx => {
    const id = idParam(ctx.params.id);
    const user = getUser(id);
    const count = (t) => db.prepare(`SELECT COUNT(*) n FROM ${t} WHERE user_id = ?`).get(id).n;
    return {
      user,
      subscriptions: db.prepare('SELECT id, plan, status, price_azn AS priceAzn, payment_ref AS paymentRef, started_at AS startedAt, expires_at AS expiresAt FROM subscriptions WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(id),
      counts: { routePlans: count('route_plans'), sosEvents: count('sos_events'), supportMessages: db.prepare("SELECT COUNT(*) n FROM support_messages WHERE thread_id = ?").get('u' + id).n }
    };
  });

  // Dəyişdirilə bilən: name, role, disabled (hesabı blokla/aç)
  r.patch('/api/admin/users/:id', admin, ctx => {
    const id = idParam(ctx.params.id);
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!target) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    const { name, role, disabled } = ctx.body;
    const self = id === ctx.user.id;
    const changes = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) throw bad('VALIDATION', 'name must be 2-80 characters');
      changes.name = name.trim();
    }
    if (role !== undefined) {
      if (!['user', 'admin'].includes(role)) throw bad('VALIDATION', 'role must be user or admin');
      if (self && role !== target.role) throw bad('CANNOT_CHANGE_SELF', 'You cannot change your own role');
      changes.role = role;
    }
    if (disabled !== undefined) {
      if (typeof disabled !== 'boolean') throw bad('VALIDATION', 'disabled must be true or false');
      if (self && disabled) throw bad('CANNOT_CHANGE_SELF', 'You cannot disable your own account');
      changes.disabled = disabled ? 1 : 0;
    }
    if (!Object.keys(changes).length) throw bad('VALIDATION', 'Nothing to update (name, role or disabled)');

    const sets = Object.keys(changes).map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE users SET ${sets} WHERE id = ?`).run(...Object.values(changes), id);
    audit(ctx, 'user.update', id, { email: target.email, ...changes });
    return { user: getUser(id) };
  });

  // Hesabı sil (istifadəçinin öz silməsi ilə eyni nəticə). Admin hesabı əvvəlcə "user" rolu edilməlidir.
  r.delete('/api/admin/users/:id', admin, ctx => {
    const id = idParam(ctx.params.id);
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!target) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    if (id === ctx.user.id) throw bad('CANNOT_CHANGE_SELF', 'You cannot delete your own account here');
    if (target.role === 'admin') throw new HttpError(409, 'DEMOTE_FIRST', 'Change the role to "user" before deleting an admin');
    db.prepare('DELETE FROM support_messages WHERE thread_id = ?').run('u' + id);
    db.prepare('DELETE FROM support_thread_meta WHERE thread_id = ?').run('u' + id);
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    audit(ctx, 'user.delete', id, { email: target.email });
    return noContent();
  });

  // Abunəliyi əl ilə ver (məs. hədiyyə/kompensasiya). body: { plan, days? }
  r.post('/api/admin/users/:id/subscription', admin, ctx => {
    const id = idParam(ctx.params.id);
    if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(id)) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    const plan = config.plans[ctx.body.plan];
    if (!plan) throw bad('VALIDATION', 'plan must be one of: ' + Object.keys(config.plans).join(', '));
    const days = ctx.body.days === undefined ? plan.days : Number(ctx.body.days);
    if (!Number.isInteger(days) || days < 1 || days > 3650) throw bad('VALIDATION', 'days must be an integer between 1 and 3650');
    grantSubscription(id, plan.code, days, 'admin-grant-' + ctx.user.id);
    audit(ctx, 'subscription.grant', id, { plan: plan.code, days });
    return created({ subscription: A.activeSubscription(id) });
  });

  r.delete('/api/admin/users/:id/subscription', admin, ctx => {
    const id = idParam(ctx.params.id);
    if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(id)) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    const n = db.prepare("UPDATE subscriptions SET status = 'cancelled' WHERE user_id = ? AND status = 'active'").run(id).changes;
    audit(ctx, 'subscription.cancel', id, { cancelled: n });
    return noContent();
  });
};
