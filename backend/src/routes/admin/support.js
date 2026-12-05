'use strict';
const { db } = require('../../db');
const { HttpError, bad, created } = require('../../http');
const { admin, paginate, audit } = require('./_util');

// Avtomatik bot cavabı sayılmır: sonuncu İNSAN mesajı (user/agent) istifadəçidəndirsə söhbət cavab gözləyir
const AWAITING = "((SELECT x.sender FROM support_messages x WHERE x.thread_id = m.thread_id AND x.sender != 'bot' ORDER BY x.id DESC LIMIT 1) = 'user')";

// Söhbət siyahısı: hər thread-in son mesajı, statusu (open/closed) və (giriş edibsə) istifadəçi məlumatı
const THREADS = `FROM support_messages m
  JOIN (SELECT MAX(id) AS last_id, COUNT(*) AS messages FROM support_messages GROUP BY thread_id) g ON g.last_id = m.id
  LEFT JOIN support_thread_meta t ON t.thread_id = m.thread_id
  LEFT JOIN users u ON m.thread_id = 'u' || u.id`;

module.exports = r => {
  // GET /api/admin/support/threads?status=open|closed&unanswered=1&limit&offset
  // unanswered=1: açıq və cavab gözləyən söhbətlər (operator hələ cavab yazmayıb)
  r.get('/api/admin/support/threads', admin, ctx => {
    const { status, unanswered } = ctx.query;
    const where = [];
    if (status) {
      if (!['open', 'closed'].includes(status)) throw bad('VALIDATION', 'status must be open or closed');
      where.push(`COALESCE(t.status, 'open') = '${status}'`);
    }
    if (unanswered === '1' || unanswered === 'true') where.push(`COALESCE(t.status, 'open') = 'open' AND ${AWAITING}`);
    const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
    const { limit, offset } = paginate(ctx.query);
    const total = db.prepare(`SELECT COUNT(*) AS n ${THREADS}${w}`).get().n;
    const items = db.prepare(`SELECT m.thread_id AS threadId, g.messages, m.id AS lastId, m.text AS lastText, m.sender AS lastSender,
        m.created_at AS lastAt, COALESCE(t.status, 'open') AS status, ${AWAITING} AS awaitingReply,
        u.id AS userId, u.name AS userName, u.email AS userEmail
      ${THREADS}${w} ORDER BY m.id DESC LIMIT ? OFFSET ?`).all(limit, offset).map(x => ({ ...x, awaitingReply: !!x.awaitingReply }));
    return { items, total, limit, offset };
  });

  r.get('/api/admin/support/threads/:id', admin, ctx => {
    const id = ctx.params.id;
    const messages = db.prepare('SELECT id, sender, text, created_at AS createdAt FROM support_messages WHERE thread_id = ? ORDER BY id').all(id);
    if (!messages.length) throw new HttpError(404, 'NOT_FOUND', 'Thread not found');
    const meta = db.prepare('SELECT status FROM support_thread_meta WHERE thread_id = ?').get(id);
    const user = /^u\d+$/.test(id) ? db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(Number(id.slice(1))) : null;
    return { threadId: id, status: meta ? meta.status : 'open', user: user || null, items: messages };
  });

  r.post('/api/admin/support/threads/:id/reply', admin, ctx => {
    const text = typeof ctx.body.text === 'string' ? ctx.body.text.trim() : '';
    if (!text || text.length > 2000) throw bad('VALIDATION', 'text must be 1-2000 characters');
    if (!db.prepare('SELECT 1 FROM support_messages WHERE thread_id = ? LIMIT 1').get(ctx.params.id)) throw new HttpError(404, 'NOT_FOUND', 'Thread not found');
    const id = db.prepare("INSERT INTO support_messages (thread_id, sender, text) VALUES (?, 'agent', ?)").run(ctx.params.id, text).lastInsertRowid;
    audit(ctx, 'support.reply', ctx.params.id);
    return created({ id });
  });

  // Söhbəti bağla / yenidən aç. body: { status: "closed" | "open" }
  r.patch('/api/admin/support/threads/:id', admin, ctx => {
    const { status } = ctx.body;
    if (!['open', 'closed'].includes(status)) throw bad('VALIDATION', 'status must be open or closed');
    if (!db.prepare('SELECT 1 FROM support_messages WHERE thread_id = ? LIMIT 1').get(ctx.params.id)) throw new HttpError(404, 'NOT_FOUND', 'Thread not found');
    db.prepare("INSERT INTO support_thread_meta (thread_id, status) VALUES (?, ?) ON CONFLICT(thread_id) DO UPDATE SET status = excluded.status, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')")
      .run(ctx.params.id, status);
    audit(ctx, 'support.status', ctx.params.id, { status });
    return { threadId: ctx.params.id, status };
  });
};
