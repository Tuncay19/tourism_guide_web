'use strict';
const { db } = require('./db');
const { bad, HttpError } = require('./http');

const CATEGORIES = ['restaurants', 'hotels', 'parks', 'beauty', 'landmarks', 'shops'];
const CITIES = ['xankendi', 'susa'];
const LANGS = ['AZ', 'ENG', 'RU'];

// "Şuşa" -> "susa", "Xankəndi" -> "xankendi": diakritiksiz axtarış üçün
function normalize(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[əƏ]/g, 'e').replace(/ı/g, 'i').toLowerCase();
}

function searchTextFor(p) {
  return normalize([p.id, ...Object.values(p.name || {})].join(' '));
}

function toApi(r) {
  return {
    id: r.id,
    category: r.category,
    city: r.city,
    name: JSON.parse(r.name),
    short: JSON.parse(r.short),
    desc: JSON.parse(r.description),
    img: r.img || null,
    gallery: JSON.parse(r.gallery),
    phones: JSON.parse(r.phones),
    instagram: r.instagram || null,
    tiktok: r.tiktok || null,
    lat: r.lat, lng: r.lng,
    featured: !!r.featured,
    active: !!r.active
  };
}

// ?lang=ENG verilərsə name/short/desc tək mətnə çevrilir (mobil tətbiq üçün rahat)
function localize(p, lang) {
  if (!lang || !LANGS.includes(lang)) return p;
  const pick = o => (o && (o[lang] || o.AZ)) || '';
  return { ...p, name: pick(p.name), short: pick(p.short), desc: pick(p.desc) };
}

function listPlaces({ category, city, q, featured, active, includeInactive = false, limit = 200, offset = 0 } = {}) {
  const where = []; const params = [];
  if (!includeInactive) where.push('active = 1');
  else if (active !== undefined) { where.push('active = ?'); params.push(active ? 1 : 0); }
  if (category) { where.push('category = ?'); params.push(category); }
  if (city) { where.push('city = ?'); params.push(city); }
  if (featured) where.push('featured = 1');
  if (q) {
    for (const tok of normalize(q).split(/\s+/).filter(Boolean).slice(0, 5)) {
      where.push("search_text LIKE ? ESCAPE '\\'");
      params.push('%' + tok.replace(/[\\%_]/g, m => '\\' + m) + '%');
    }
  }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) AS n FROM places ${w}`).get(...params).n;
  const rows = db.prepare(`SELECT * FROM places ${w} ORDER BY ${featured ? 'featured_order,' : ''} sort, rowid LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);
  return { items: rows.map(toApi), total };
}

function getPlace(id, includeInactive = false) {
  const r = db.prepare('SELECT * FROM places WHERE id = ?').get(id);
  if (!r || (!r.active && !includeInactive)) return null;
  return toApi(r);
}

// ---- Validasiya (admin üçün) ----
function cleanI18n(v, field, required) {
  if (v == null) { if (required) throw bad('VALIDATION', `${field}.AZ is required`); return null; }
  if (typeof v !== 'object' || Array.isArray(v)) throw bad('VALIDATION', `${field} must be an object like {AZ, ENG, RU}`);
  const out = {};
  for (const l of LANGS) {
    if (v[l] == null) continue;
    if (typeof v[l] !== 'string' || v[l].length > 8000) throw bad('VALIDATION', `${field}.${l} must be a string (max 8000 chars)`);
    out[l] = v[l].trim();
  }
  if (required && !out.AZ) throw bad('VALIDATION', `${field}.AZ is required`);
  return out;
}
function cleanImgPath(p, field) {
  if (typeof p !== 'string' || p.length > 300 || p.includes('..') || !(/^images\/[^\\]+$/.test(p) || /^https:\/\//.test(p)))
    throw bad('VALIDATION', `${field}: must be "images/<file>" or an https URL`);
  return p;
}

function cleanPlace(input, { partial = false } = {}) {
  const o = {};
  const has = k => input[k] !== undefined;
  if (!partial || has('id')) {
    if (typeof input.id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,100}$/.test(input.id)) throw bad('VALIDATION', 'id must be a lowercase slug (a-z, 0-9, -)');
    o.id = input.id;
  }
  if (!partial || has('category')) {
    if (!CATEGORIES.includes(input.category)) throw bad('VALIDATION', `category must be one of: ${CATEGORIES.join(', ')}`);
    o.category = input.category;
  }
  if (!partial || has('city')) {
    if (!CITIES.includes(input.city)) throw bad('VALIDATION', `city must be one of: ${CITIES.join(', ')}`);
    o.city = input.city;
  }
  if (!partial || has('name')) o.name = cleanI18n(input.name, 'name', true);
  if (!partial || has('short')) o.short = cleanI18n(input.short ?? input.desc ?? input.name, 'short', true);
  if (!partial || has('desc')) o.desc = cleanI18n(input.desc ?? input.short ?? input.name, 'desc', true);
  if (has('img')) o.img = input.img ? cleanImgPath(input.img, 'img') : null;
  if (has('gallery')) {
    if (!Array.isArray(input.gallery) || input.gallery.length > 30) throw bad('VALIDATION', 'gallery must be an array (max 30)');
    o.gallery = input.gallery.map((g, i) => cleanImgPath(g, `gallery[${i}]`));
  }
  if (has('phones')) {
    if (!Array.isArray(input.phones) || input.phones.length > 10 || input.phones.some(p => typeof p !== 'string' || !/^[+0-9 ()-]{5,30}$/.test(p)))
      throw bad('VALIDATION', 'phones must be an array of phone strings');
    o.phones = input.phones;
  }
  for (const k of ['instagram', 'tiktok']) {
    if (has(k)) {
      if (input[k] && (typeof input[k] !== 'string' || !/^[A-Za-z0-9._]{1,60}$/.test(input[k]))) throw bad('VALIDATION', `${k} must be a handle without @ or URL`);
      o[k] = input[k] || null;
    }
  }
  for (const [k, lim] of [['lat', 90], ['lng', 180]]) {
    if (has(k)) {
      if (input[k] !== null && (typeof input[k] !== 'number' || Math.abs(input[k]) > lim)) throw bad('VALIDATION', `${k} must be a number in range`);
      o[k] = input[k];
    }
  }
  for (const k of ['featured', 'active']) if (has(k)) o[k] = input[k] ? 1 : 0;
  if (has('featured_order')) o.featured_order = Number.isInteger(input.featured_order) ? input.featured_order : 0;
  if (has('sort')) o.sort = Number.isInteger(input.sort) ? input.sort : 0;
  return o;
}

function insertPlace(p) {
  db.prepare(`INSERT INTO places (id, category, city, name, short, description, img, gallery, phones, instagram, tiktok, lat, lng,
      featured, featured_order, active, sort, search_text)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    p.id, p.category, p.city, JSON.stringify(p.name), JSON.stringify(p.short), JSON.stringify(p.desc),
    p.img || null, JSON.stringify(p.gallery || []), JSON.stringify(p.phones || []), p.instagram || null, p.tiktok || null,
    p.lat ?? null, p.lng ?? null, p.featured ? 1 : 0, p.featured_order || 0, p.active === 0 || p.active === false ? 0 : 1,
    p.sort || 0, searchTextFor(p));
}

function createPlace(input) {
  const p = cleanPlace(input);
  if (db.prepare('SELECT 1 FROM places WHERE id = ?').get(p.id)) throw new HttpError(409, 'ID_TAKEN', 'A place with this id already exists');
  const maxSort = db.prepare('SELECT COALESCE(MAX(sort),0) AS m FROM places').get().m;
  insertPlace({ ...p, sort: p.sort ?? maxSort + 1 });
  return getPlace(p.id, true);
}

function updatePlace(id, input) {
  const cur = getPlace(id, true);
  if (!cur) throw new HttpError(404, 'NOT_FOUND', 'Place not found');
  if (input.id !== undefined && input.id !== id) throw bad('VALIDATION', 'id cannot be changed');
  const patch = cleanPlace(input, { partial: true });
  const m = { ...cur, ...patch };
  db.prepare(`UPDATE places SET category=?, city=?, name=?, short=?, description=?, img=?, gallery=?, phones=?, instagram=?, tiktok=?,
      lat=?, lng=?, featured=?, featured_order=?, active=?, sort=?, search_text=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`)
    .run(m.category, m.city, JSON.stringify(m.name), JSON.stringify(m.short), JSON.stringify(m.desc), m.img || null,
      JSON.stringify(m.gallery || []), JSON.stringify(m.phones || []), m.instagram || null, m.tiktok || null, m.lat ?? null, m.lng ?? null,
      m.featured ? 1 : 0, m.featured_order ?? (db.prepare('SELECT featured_order f FROM places WHERE id=?').get(id).f),
      m.active ? 1 : 0, patch.sort ?? db.prepare('SELECT sort s FROM places WHERE id=?').get(id).s, searchTextFor(m), id);
  return getPlace(id, true);
}

function deletePlace(id) {
  if (!db.prepare('DELETE FROM places WHERE id = ?').run(id).changes) throw new HttpError(404, 'NOT_FOUND', 'Place not found');
}

module.exports = { CATEGORIES, CITIES, LANGS, normalize, listPlaces, getPlace, localize, createPlace, updatePlace, deletePlace, insertPlace, searchTextFor };
