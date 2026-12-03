'use strict';
const crypto = require('node:crypto');
const { db } = require('../db');
const { HttpError, bad, created, noContent } = require('../http');
const A = require('../auth');
const config = require('../config');

module.exports = r => {
  r.get('/api/plans', () => ({ plans: Object.values(config.plans), paymentMode: config.paymentMode }));

  r.get('/api/subscription', [A.requireAuth], ctx => ({ subscription: A.activeSubscription(ctx.user.id) }));

  // Ödəniş şlüzü hələ qoşulmayıb: PAYMENT_MODE=demo olduqda abunəlik ödənişsiz aktivləşir (YALNIZ test üçün).
  r.post('/api/subscription', [A.requireAuth], ctx => {
    const plan = config.plans[ctx.body.plan];
    if (!plan) throw bad('VALIDATION', 'plan must be one of: ' + Object.keys(config.plans).join(', '));
    if (config.paymentMode !== 'demo') throw new HttpError(501, 'PAYMENT_NOT_CONFIGURED', 'Payment gateway is not configured');
    const now = new Date();
    const cur = A.activeSubscription(ctx.user.id);
    // Hazırkı abunəlik bitməyibsə, yeni müddət onun üstünə gəlinir
    const start = cur ? new Date(cur.expiresAt) : now;
    const expires = new Date(start.getTime() + plan.days * 86400000);
    db.prepare("UPDATE subscriptions SET status = 'replaced' WHERE user_id = ? AND status = 'active'").run(ctx.user.id);
    db.prepare('INSERT INTO subscriptions (user_id, plan, status, price_azn, payment_ref, started_at, expires_at) VALUES (?,?,?,?,?,?,?)')
      .run(ctx.user.id, plan.code, 'active', plan.priceAzn, 'demo-' + crypto.randomBytes(6).toString('hex'), now.toISOString(), expires.toISOString());
    return created({ subscription: A.activeSubscription(ctx.user.id) });
  });

  r.delete('/api/subscription', [A.requireAuth], ctx => {
    db.prepare("UPDATE subscriptions SET status = 'cancelled' WHERE user_id = ? AND status = 'active'").run(ctx.user.id);
    return noContent();
  });
};
