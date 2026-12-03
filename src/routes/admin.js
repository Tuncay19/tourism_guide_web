'use strict';
const { db } = require('../db');
const { HttpError, bad, created, noContent } = require('../http');
const A = require('../auth');
const P = require('../places');

module.exports = r => {
  const admin = [A.requireAdmin];

  r.get('/api/admin/stats', admin, () => {
    const n = sql => db.prepare(sql).get().n;
    return {
      users: n("SELECT COUNT(*) n FROM users WHERE role = 'user'"),
      places: n('SELECT COUNT(*) n FROM places WHERE active = 1'),
      activeSubscriptions: n(`SELECT COUNT(*) n FROM subscriptions WHERE status='active' AND expires_at > '${new Date().toISOString()}'`),
      sosNew: n("SELECT COUNT(*) n FROM sos_events WHERE status = 'new'"),
      supportThreads: n('SELECT COUNT(DISTINCT thread_id) n FROM support_messages')
    };
  });

  // ---- Məkanlar (CRUD) ----
  r.get('/api/admin/places', admin, ctx => {
    const { category, city, q } = ctx.query;
    return P.listPlaces({ category, city, q, includeInactive: true, limit: 500 });
  });
  r.post('/api/admin/places', admin, ctx => created(P.createPlace(ctx.body)));
  r.put('/api/admin/places/:id', admin, ctx => P.updatePlace(ctx.params.id, ctx.body));
  r.patch('/api/admin/places/:id', admin, ctx => P.updatePlace(ctx.params.id, ctx.body));
  r.delete('/api/admin/places/:id', admin, ctx => { P.deletePlace(ctx.params.id); return noContent(); });

  // ---- SOS qeydləri ----
  r.get('/api/admin/sos', admin, ctx => {
    const status = ctx.query.status;
    const rows = status
      ? db.prepare('SELECT * FROM sos_events WHERE status = ? ORDER BY id DESC LIMIT 200').all(status)
      : db.prepare('SELECT * FROM sos_events ORDER BY id DESC LIMIT 200').all();
    return { items: rows };
  });
  r.patch('/api/admin/sos/:id', admin, ctx => {
    if (!['new', 'handled'].includes(ctx.body.status)) throw bad('VALIDATION', 'status must be new or handled');
    if (!db.prepare('UPDATE sos_events SET status = ? WHERE id = ?').run(ctx.body.status, ctx.params.id).changes) throw new HttpError(404, 'NOT_FOUND', 'Not found');
    return db.prepare('SELECT * FROM sos_events WHERE id = ?').get(ctx.params.id);
  });

  // ---- Dəstək yazışmaları ----
  r.get('/api/admin/support/threads', admin, () => ({
    items: db.prepare(`SELECT m.thread_id AS threadId, g.messages, m.id AS lastId, m.text AS lastText, m.sender AS lastSender
      FROM support_messages m
      JOIN (SELECT MAX(id) AS last_id, COUNT(*) AS messages FROM support_messages GROUP BY thread_id) g ON g.last_id = m.id
      ORDER BY m.id DESC LIMIT 200`).all()
  }));
  r.get('/api/admin/support/threads/:id', admin, ctx => ({
    items: db.prepare('SELECT id, sender, text, created_at AS createdAt FROM support_messages WHERE thread_id = ? ORDER BY id').all(ctx.params.id)
  }));
  r.post('/api/admin/support/threads/:id/reply', admin, ctx => {
    const text = typeof ctx.body.text === 'string' ? ctx.body.text.trim() : '';
    if (!text || text.length > 2000) throw bad('VALIDATION', 'text must be 1-2000 characters');
    if (!db.prepare('SELECT 1 FROM support_messages WHERE thread_id = ? LIMIT 1').get(ctx.params.id)) throw new HttpError(404, 'NOT_FOUND', 'Thread not found');
    const id = db.prepare("INSERT INTO support_messages (thread_id, sender, text) VALUES (?, 'agent', ?)").run(ctx.params.id, text).lastInsertRowid;
    return created({ id });
  });
};
