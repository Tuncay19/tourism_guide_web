'use strict';
const { db } = require('../db');
const { bad, created } = require('../http');
const A = require('../auth');
const config = require('../config');

const num = (v, min, max, f) => {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw bad('VALIDATION', `${f} is out of range`, { field: f });
  return n;
};

// DİQQƏT: Bu endpoint təcili xidmətlərə zəng ETMİR. Yalnız hadisəni (yer məlumatı ilə) qeydə alır
// və təcili nömrələri qaytarır; real zəngi telefon edir (frontend tel:103 açır).
module.exports = (r, { limits }) => {
  r.post('/api/sos', [A.optionalAuth, limits.sos], ctx => {
    const lat = num(ctx.body.lat, -90, 90, 'lat');
    const lng = num(ctx.body.lng, -180, 180, 'lng');
    const accuracy = num(ctx.body.accuracy, 0, 1e6, 'accuracy');
    const note = typeof ctx.body.note === 'string' ? ctx.body.note.slice(0, 500) : null;
    const info = db.prepare('INSERT INTO sos_events (user_id, lat, lng, accuracy, note, ip) VALUES (?,?,?,?,?,?)')
      .run(ctx.user ? ctx.user.id : null, lat, lng, accuracy, note, ctx.ip);
    return created({ id: info.lastInsertRowid, emergency: config.emergency, dispatched: false });
  });

  r.get('/api/sos/numbers', () => ({ emergency: config.emergency }));
};
