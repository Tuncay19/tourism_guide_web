'use strict';
const { db } = require('../db');
const { HttpError, created } = require('../http');
const A = require('../auth');
const config = require('../config');
const { buildPlan } = require('../services/routePlanner');

module.exports = (r, { limits }) => {
  r.post('/api/ai/route', [A.optionalAuth, limits.ai], ctx => {
    if (config.requireSubscriptionForAi) {
      if (!ctx.user) throw new HttpError(401, 'UNAUTHORIZED', 'Login required');
      const sub = A.activeSubscription(ctx.user.id);
      if (!sub || !config.plans[sub.plan].features.includes('ai_route')) throw new HttpError(402, 'SUBSCRIPTION_REQUIRED', 'Premium subscription required');
    }
    const result = buildPlan(ctx.body);
    const info = db.prepare('INSERT INTO route_plans (user_id, params, result) VALUES (?,?,?)')
      .run(ctx.user ? ctx.user.id : null, JSON.stringify(result.params), JSON.stringify(result));
    return created({ id: info.lastInsertRowid, ...result });
  });

  r.get('/api/ai/routes', [A.requireAuth], ctx => ({
    items: db.prepare('SELECT id, params, created_at AS createdAt FROM route_plans WHERE user_id = ? ORDER BY id DESC LIMIT 50')
      .all(ctx.user.id).map(x => ({ id: x.id, params: JSON.parse(x.params), createdAt: x.createdAt }))
  }));

  r.get('/api/ai/routes/:id', [A.requireAuth], ctx => {
    const row = db.prepare('SELECT * FROM route_plans WHERE id = ? AND user_id = ?').get(ctx.params.id, ctx.user.id);
    if (!row) throw new HttpError(404, 'NOT_FOUND', 'Route not found');
    return { id: row.id, ...JSON.parse(row.result) };
  });
};
