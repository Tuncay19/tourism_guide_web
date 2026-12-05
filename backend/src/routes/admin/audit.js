'use strict';
const { db } = require('../../db');
const { admin, paginate } = require('./_util');

module.exports = r => {
  // Admin əməliyyat jurnalı (kim nəyi dəyişib). GET /api/admin/audit?action=place&adminId=1&limit&offset
  // action: tam ad (place.update) və ya prefiks (place)
  r.get('/api/admin/audit', admin, ctx => {
    const where = []; const params = [];
    if (ctx.query.action) { where.push("(a.action = ? OR a.action LIKE ? ESCAPE '\\')"); params.push(ctx.query.action, ctx.query.action.replace(/[\\%_]/g, m => '\\' + m) + '.%'); }
    if (ctx.query.adminId) { where.push('a.admin_id = ?'); params.push(Number(ctx.query.adminId) || 0); }
    const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
    const { limit, offset } = paginate(ctx.query);
    const total = db.prepare('SELECT COUNT(*) AS n FROM admin_audit a' + w).get(...params).n;
    const items = db.prepare(`SELECT a.id, a.admin_id AS adminId, u.email AS adminEmail, a.action, a.target, a.details, a.created_at AS createdAt
      FROM admin_audit a LEFT JOIN users u ON u.id = a.admin_id${w} ORDER BY a.id DESC LIMIT ? OFFSET ?`).all(...params, limit, offset)
      .map(x => ({ ...x, details: x.details ? JSON.parse(x.details) : null }));
    return { items, total, limit, offset };
  });

  // Sİ marşrut tarixçəsi (yalnız oxumaq üçün): kim nə axtarıb
  r.get('/api/admin/routes', admin, ctx => {
    const { limit, offset } = paginate(ctx.query);
    const total = db.prepare('SELECT COUNT(*) AS n FROM route_plans').get().n;
    const items = db.prepare(`SELECT p.id, p.user_id AS userId, u.email AS userEmail, p.params, p.created_at AS createdAt
      FROM route_plans p LEFT JOIN users u ON u.id = p.user_id ORDER BY p.id DESC LIMIT ? OFFSET ?`).all(limit, offset)
      .map(x => ({ ...x, params: JSON.parse(x.params) }));
    return { items, total, limit, offset };
  });
};
