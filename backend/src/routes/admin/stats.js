'use strict';
const { db } = require('../../db');
const { bad } = require('../../http');
const { admin } = require('./_util');

const ago = days => new Date(Date.now() - days * 86400000).toISOString();

module.exports = r => {
  // Dashboard üçün ümumi göstəricilər
  r.get('/api/admin/stats', admin, () => {
    const n = (sql, ...p) => db.prepare(sql).get(...p).n;
    const nowIso = new Date().toISOString();

    const byCity = {}; let active = 0, inactive = 0;
    for (const row of db.prepare('SELECT city, category, active, COUNT(*) AS n FROM places GROUP BY city, category, active').all()) {
      if (row.active) { active += row.n; (byCity[row.city] = byCity[row.city] || {})[row.category] = row.n; } else inactive += row.n;
    }

    const planRows = db.prepare("SELECT plan, COUNT(*) AS n FROM subscriptions WHERE status = 'active' AND expires_at > ? GROUP BY plan").all(nowIso);
    const byPlan = Object.fromEntries(planRows.map(x => [x.plan, x.n]));

    // Dəstək söhbətləri: açıq olanlar və cavab gözləyənlər (son mesaj istifadəçidəndir)
    // (bot-un avtomatik cavabı sayılmır: sonuncu insan mesajı istifadəçidəndirsə cavab gözləyir)
    const threads = db.prepare(`SELECT COALESCE(t.status, 'open') AS status,
        ((SELECT x.sender FROM support_messages x WHERE x.thread_id = g.thread_id AND x.sender != 'bot' ORDER BY x.id DESC LIMIT 1) = 'user') AS awaiting
      FROM (SELECT thread_id FROM support_messages GROUP BY thread_id) g
      LEFT JOIN support_thread_meta t ON t.thread_id = g.thread_id`).all();

    return {
      users: {
        total: n('SELECT COUNT(*) n FROM users'),
        admins: n("SELECT COUNT(*) n FROM users WHERE role = 'admin'"),
        disabled: n('SELECT COUNT(*) n FROM users WHERE disabled = 1'),
        google: n('SELECT COUNT(*) n FROM users WHERE google_sub IS NOT NULL'),
        last7d: n('SELECT COUNT(*) n FROM users WHERE created_at >= ?', ago(7)),
        last30d: n('SELECT COUNT(*) n FROM users WHERE created_at >= ?', ago(30))
      },
      places: { total: active + inactive, active, inactive, byCity },
      subscriptions: { active: planRows.reduce((a, x) => a + x.n, 0), byPlan },
      sos: {
        new: n("SELECT COUNT(*) n FROM sos_events WHERE status = 'new'"),
        handled: n("SELECT COUNT(*) n FROM sos_events WHERE status = 'handled'"),
        last24h: n('SELECT COUNT(*) n FROM sos_events WHERE created_at >= ?', ago(1))
      },
      support: {
        threads: threads.length,
        open: threads.filter(t => t.status === 'open').length,
        unanswered: threads.filter(t => t.status === 'open' && t.awaiting).length
      },
      routes: { total: n('SELECT COUNT(*) n FROM route_plans'), last7d: n('SELECT COUNT(*) n FROM route_plans WHERE created_at >= ?', ago(7)) }
    };
  });

  // Qrafiklər üçün gündəlik say (UTC günləri): qeydiyyat, SOS, Sİ marşrut
  r.get('/api/admin/stats/timeseries', admin, ctx => {
    const days = ctx.query.days === undefined ? 30 : Number(ctx.query.days);
    if (!Number.isInteger(days) || days < 1 || days > 90) throw bad('VALIDATION', 'days must be an integer between 1 and 90');
    const labels = Array.from({ length: days }, (_, i) => new Date(Date.now() - (days - 1 - i) * 86400000).toISOString().slice(0, 10));
    const series = table => {
      const map = Object.fromEntries(db.prepare(`SELECT substr(created_at, 1, 10) AS d, COUNT(*) AS n FROM ${table} WHERE created_at >= ? GROUP BY d`).all(labels[0]).map(x => [x.d, x.n]));
      return labels.map(d => map[d] || 0);
    };
    return { days: labels, users: series('users'), sos: series('sos_events'), routes: series('route_plans') };
  });
};
