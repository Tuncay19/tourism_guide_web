'use strict';
const config = require('../../config');
const { db } = require('../../db');
const { bad } = require('../../http');
const { admin, paginate } = require('./_util');

module.exports = r => {
  // GET /api/admin/subscriptions?state=active|expired|cancelled|replaced&plan=premium&limit&offset
  // active = hazırda qüvvədə olan; expired = müddəti bitmiş (status hələ "active" qalıb)
  r.get('/api/admin/subscriptions', admin, ctx => {
    const { state, plan } = ctx.query;
    const where = []; const params = [];
    const now = new Date().toISOString();
    if (state) {
      if (state === 'active') { where.push("s.status = 'active' AND s.expires_at > ?"); params.push(now); }
      else if (state === 'expired') { where.push("s.status = 'active' AND s.expires_at <= ?"); params.push(now); }
      else if (['cancelled', 'replaced'].includes(state)) { where.push('s.status = ?'); params.push(state); }
      else throw bad('VALIDATION', 'state must be active, expired, cancelled or replaced');
    }
    if (plan) { if (!config.plans[plan]) throw bad('VALIDATION', 'Unknown plan'); where.push('s.plan = ?'); params.push(plan); }
    const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
    const { limit, offset } = paginate(ctx.query);
    const total = db.prepare('SELECT COUNT(*) AS n FROM subscriptions s' + w).get(...params).n;
    const items = db.prepare(`SELECT s.id, s.user_id AS userId, u.name AS userName, u.email AS userEmail, s.plan, s.status,
        s.price_azn AS priceAzn, s.payment_ref AS paymentRef, s.started_at AS startedAt, s.expires_at AS expiresAt
      FROM subscriptions s LEFT JOIN users u ON u.id = s.user_id${w} ORDER BY s.id DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
    return { items, total, limit, offset };
  });
};
