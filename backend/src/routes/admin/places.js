'use strict';
const { db, tx } = require('../../db');
const { HttpError, bad, created, noContent } = require('../../http');
const P = require('../../places');
const { admin, paginate, audit } = require('./_util');

module.exports = r => {
  // GET /api/admin/places?category=&city=&q=&active=0|1&featured=1&limit=50&offset=0  (aktiv olmayanlar da görünür)
  r.get('/api/admin/places', admin, ctx => {
    const { category, city, q, active, featured } = ctx.query;
    if (category && !P.CATEGORIES.includes(category)) throw bad('VALIDATION', 'Unknown category');
    if (city && !P.CITIES.includes(city)) throw bad('VALIDATION', 'Unknown city');
    const { limit, offset } = paginate(ctx.query, { def: 50, max: 500 });
    const res = P.listPlaces({
      category, city, q: q && String(q).slice(0, 80), includeInactive: true,
      active: active === undefined ? undefined : (active === '1' || active === 'true'),
      featured: featured === '1' || featured === 'true', limit, offset
    });
    return { ...res, limit, offset };
  });

  r.get('/api/admin/places/:id', admin, ctx => {
    const p = P.getPlace(ctx.params.id, true);
    if (!p) throw new HttpError(404, 'NOT_FOUND', 'Place not found');
    return p;
  });

  r.post('/api/admin/places', admin, ctx => {
    const p = P.createPlace(ctx.body);
    audit(ctx, 'place.create', p.id, { category: p.category, city: p.city });
    return created(p);
  });

  const update = ctx => {
    const p = P.updatePlace(ctx.params.id, ctx.body);
    audit(ctx, 'place.update', p.id, { fields: Object.keys(ctx.body) });
    return p;
  };
  r.put('/api/admin/places/:id', admin, update);
  r.patch('/api/admin/places/:id', admin, update);

  r.delete('/api/admin/places/:id', admin, ctx => {
    P.deletePlace(ctx.params.id);
    audit(ctx, 'place.delete', ctx.params.id);
    return noContent();
  });

  // Eyni kateqoriya və şəhərdəki məkanların sırasını dəyişir (sürüklə-burax üçün).
  // body: { ids: ["id-1","id-2",...] }  yeni sıra; digər məkanların mövqeyi dəyişmir.
  r.post('/api/admin/places/reorder', admin, ctx => {
    const ids = ctx.body.ids;
    if (!Array.isArray(ids) || ids.length < 2 || ids.length > 500 || ids.some(i => typeof i !== 'string') || new Set(ids).size !== ids.length)
      throw bad('VALIDATION', 'ids must be an array of 2-500 unique place ids');
    const rows = ids.map(id => {
      const row = db.prepare('SELECT id, category, city, sort FROM places WHERE id = ?').get(id);
      if (!row) throw new HttpError(404, 'NOT_FOUND', `Place not found: ${id}`);
      return row;
    });
    if (new Set(rows.map(x => x.category + '/' + x.city)).size !== 1) throw bad('VALIDATION', 'All places must be in the same category and city');
    const slots = rows.map(x => x.sort).sort((a, b) => a - b); // mövcud mövqelər yenidən paylanır
    tx(() => ids.forEach((id, i) => db.prepare("UPDATE places SET sort = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(slots[i], id)));
    audit(ctx, 'place.reorder', rows[0].category + '/' + rows[0].city, { count: ids.length });
    return { ok: true };
  });
};
