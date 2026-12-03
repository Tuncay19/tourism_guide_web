'use strict';
const { db } = require('../db');
const { HttpError, bad } = require('../http');
const P = require('../places');

module.exports = r => {
  // GET /api/places?category=restaurants&city=xankendi&q=susa&lang=ENG&limit=50&offset=0
  r.get('/api/places', ctx => {
    const { category, city, q, lang } = ctx.query;
    if (category && !P.CATEGORIES.includes(category)) throw bad('VALIDATION', 'Unknown category');
    if (city && !P.CITIES.includes(city)) throw bad('VALIDATION', 'Unknown city');
    const limit = Math.min(Math.max(parseInt(ctx.query.limit, 10) || 200, 1), 500);
    const offset = Math.max(parseInt(ctx.query.offset, 10) || 0, 0);
    const { items, total } = P.listPlaces({ category, city, q: q && String(q).slice(0, 80), limit, offset });
    return { items: items.map(p => P.localize(p, lang)), total, limit, offset };
  });

  r.get('/api/places/:id', ctx => {
    const p = P.getPlace(ctx.params.id);
    if (!p) throw new HttpError(404, 'NOT_FOUND', 'Place not found');
    return P.localize(p, ctx.query.lang);
  });

  // Kateqoriyalar və hər şəhərdə say
  r.get('/api/categories', () => {
    const rows = db.prepare('SELECT category, city, COUNT(*) AS n FROM places WHERE active = 1 GROUP BY category, city').all();
    return { categories: P.CATEGORIES.filter(c => rows.some(x => x.category === c)).map(c => ({
      key: c, cities: Object.fromEntries(P.CITIES.map(ct => [ct, (rows.find(x => x.category === c && x.city === ct) || { n: 0 }).n]))
    })) };
  });

  // Ana səhifə: statistika + şəhər sayları + seçilmiş məkanlar
  r.get('/api/home', ctx => {
    const rows = db.prepare('SELECT category, city, COUNT(*) AS n FROM places WHERE active = 1 GROUP BY category, city').all();
    const cities = {};
    for (const c of P.CITIES) {
      const n = cat => (rows.find(x => x.category === cat && x.city === c) || { n: 0 }).n;
      cities[c] = { restaurants: n('restaurants'), hotels: n('hotels'), landmarks: n('landmarks') + n('parks') };
    }
    const sum = k => P.CITIES.reduce((a, c) => a + cities[c][k], 0);
    const featured = {};
    for (const c of P.CITIES) featured[c] = P.listPlaces({ city: c, featured: true, limit: 12 }).items.map(p => P.localize(p, ctx.query.lang));
    return {
      stats: { restaurants: sum('restaurants'), hotels: sum('hotels'), landmarks: sum('landmarks'), cities: P.CITIES.length },
      cities, featured
    };
  });
};
