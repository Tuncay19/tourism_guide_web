'use strict';
const { db } = require('../db');
const { bad, created } = require('../http');
const A = require('../auth');

const AUTO = {
  AZ: 'Təşəkkür edirik! Mesajınız qəbul olundu, tezliklə cavablandıracağıq.',
  ENG: 'Thank you! Your message has been received and will be answered shortly.',
  RU: 'Спасибо! Ваше сообщение получено, мы скоро ответим.'
};
const ANON_RE = /^[a-zA-Z0-9-]{16,64}$/;

// Giriş edibsə yazışma hesaba bağlıdır (u<id>), yoxsa brauzerin yaratdığı təsadüfi threadId (a:<id>) ilə
function threadOf(ctx, given) {
  if (ctx.user) return 'u' + ctx.user.id;
  if (typeof given !== 'string' || !ANON_RE.test(given)) throw bad('VALIDATION', 'threadId (16-64 chars, letters/digits/-) is required when not logged in');
  return 'a:' + given;
}
const out = m => ({ id: m.id, sender: m.sender, text: m.text, createdAt: m.created_at });

module.exports = (r, { limits }) => {
  r.get('/api/support/messages', [A.optionalAuth], ctx => {
    const thread = threadOf(ctx, ctx.query.threadId);
    const after = parseInt(ctx.query.after, 10) || 0;
    return { items: db.prepare('SELECT * FROM support_messages WHERE thread_id = ? AND id > ? ORDER BY id LIMIT 200').all(thread, after).map(out) };
  });

  r.post('/api/support/messages', [A.optionalAuth, limits.support], ctx => {
    const thread = threadOf(ctx, ctx.body.threadId);
    const text = typeof ctx.body.text === 'string' ? ctx.body.text.trim() : '';
    if (!text || text.length > 2000) throw bad('VALIDATION', 'text must be 1-2000 characters');
    const ins = db.prepare('INSERT INTO support_messages (thread_id, sender, text) VALUES (?,?,?)');
    const userMsg = ins.run(thread, 'user', text).lastInsertRowid;
    // Bağlanmış söhbətə yeni mesaj gələndə admin üçün yenidən "açıq" olur
    db.prepare("INSERT INTO support_thread_meta (thread_id, status) VALUES (?, 'open') ON CONFLICT(thread_id) DO UPDATE SET status = 'open', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')").run(thread);
    // İlk mesajdan sonra avtomatik cavab; operator cavabı /api/admin/support vasitəsilə gəlir
    const first = db.prepare("SELECT COUNT(*) n FROM support_messages WHERE thread_id = ? AND sender = 'user'").get(thread).n === 1;
    const items = [db.prepare('SELECT * FROM support_messages WHERE id = ?').get(userMsg)];
    if (first) {
      const botId = ins.run(thread, 'bot', AUTO[ctx.body.lang] || AUTO.AZ).lastInsertRowid;
      items.push(db.prepare('SELECT * FROM support_messages WHERE id = ?').get(botId));
    }
    return created({ items: items.map(out) });
  });
};
