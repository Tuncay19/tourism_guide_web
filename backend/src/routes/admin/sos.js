'use strict';
const { db } = require('../../db');
const { HttpError, bad } = require('../../http');
const { admin, paginate, audit, idParam } = require('./_util');

const SELECT = `SELECT e.id, e.user_id AS userId, u.name AS userName, u.email AS userEmail, e.lat, e.lng, e.accuracy, e.note, e.ip,
  e.status, e.created_at AS createdAt FROM sos_events e LEFT JOIN users u ON u.id = e.user_id`;
const shape = e => ({ ...e, mapUrl: e.lat != null && e.lng != null ? `https://www.google.com/maps?q=${e.lat},${e.lng}` : null });

module.exports = r => {
  // GET /api/admin/sos?status=new|handled&limit&offset
  r.get('/api/admin/sos', admin, ctx => {
    const { status } = ctx.query;
    if (status && !['new', 'handled'].includes(status)) throw bad('VALIDATION', 'status must be new or handled');
    const { limit, offset } = paginate(ctx.query);
    const w = status ? ' WHERE e.status = ?' : ''; const p = status ? [status] : [];
    const total = db.prepare('SELECT COUNT(*) AS n FROM sos_events e' + w).get(...p).n;
    const items = db.prepare(`${SELECT}${w} ORDER BY e.id DESC LIMIT ? OFFSET ?`).all(...p, limit, offset).map(shape);
    return { items, total, limit, offset };
  });

  r.get('/api/admin/sos/:id', admin, ctx => {
    const e = db.prepare(SELECT + ' WHERE e.id = ?').get(idParam(ctx.params.id));
    if (!e) throw new HttpError(404, 'NOT_FOUND', 'Not found');
    return shape(e);
  });

  r.patch('/api/admin/sos/:id', admin, ctx => {
    const id = idParam(ctx.params.id);
    if (!['new', 'handled'].includes(ctx.body.status)) throw bad('VALIDATION', 'status must be new or handled');
    if (!db.prepare('UPDATE sos_events SET status = ? WHERE id = ?').run(ctx.body.status, id).changes) throw new HttpError(404, 'NOT_FOUND', 'Not found');
    audit(ctx, 'sos.status', id, { status: ctx.body.status });
    return shape(db.prepare(SELECT + ' WHERE e.id = ?').get(id));
  });
};
