'use strict';
// Şəkil yükləmə: admin paneli yeni məkan şəklini buradan yükləyir, qaytarılan "path" məkanın img/gallery sahəsinə yazılır.
// Fayllar <frontend>/images/uploads/ qovluğuna düşür (frontend ayrı hostinqdədirsə həmin qovluğu da yerləşdirməlisiniz).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const config = require('../../config');
const { db } = require('../../db');
const { HttpError, bad, created, noContent } = require('../../http');
const { admin, audit } = require('./_util');

const SIGNATURES = [
  { ext: 'jpg', type: 'image/jpeg', test: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', type: 'image/png', test: b => b.length > 8 && b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) },
  { ext: 'webp', type: 'image/webp', test: b => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' }
];
const FILE_RE = /^[a-z0-9-]+\.(jpg|png|webp)$/;
const dir = () => path.join(config.frontendDir, 'images', 'uploads');

const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[əƏ]/g, 'e').replace(/ı/g, 'i')
  .toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

const usedBy = rel => db.prepare('SELECT id FROM places WHERE img = ? OR gallery LIKE ?').all(rel, `%"${rel}"%`).map(x => x.id);

module.exports = r => {
  // POST /api/admin/uploads?name=zefer-parki   Content-Type: image/jpeg | image/png | image/webp   body: xam fayl baytları
  r.post('/api/admin/uploads', admin, ctx => {
    if (!fs.existsSync(config.frontendDir)) throw new HttpError(501, 'UPLOADS_NOT_AVAILABLE', 'Frontend folder not found next to the backend');
    if (!ctx.raw || !ctx.raw.length) throw bad('VALIDATION', 'Send the image bytes as the request body with Content-Type image/jpeg, image/png or image/webp');
    const sig = SIGNATURES.find(s => s.test(ctx.raw)); // tip faylın içindəki imzadan təyin olunur, başlıqdan yox
    if (!sig) throw new HttpError(415, 'UNSUPPORTED_MEDIA', 'Only JPEG, PNG or WebP images are allowed');
    const file = `${slug(ctx.query.name) || 'photo'}-${crypto.randomBytes(5).toString('hex')}.${sig.ext}`;
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(path.join(dir(), file), ctx.raw, { flag: 'wx' });
    const rel = `images/uploads/${file}`;
    audit(ctx, 'upload.create', rel, { size: ctx.raw.length });
    return created({ path: rel, size: ctx.raw.length, type: sig.type });
  });

  r.get('/api/admin/uploads', admin, () => {
    if (!fs.existsSync(dir())) return { items: [] };
    const items = fs.readdirSync(dir()).filter(f => FILE_RE.test(f)).map(f => {
      const st = fs.statSync(path.join(dir(), f));
      const rel = `images/uploads/${f}`;
      return { path: rel, size: st.size, uploadedAt: st.mtime.toISOString(), usedBy: usedBy(rel) };
    }).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    return { items };
  });

  // Məkanda istifadə olunan şəkil silinmir (409), əvvəlcə məkandan çıxarılmalıdır
  r.delete('/api/admin/uploads/:file', admin, ctx => {
    const f = ctx.params.file;
    if (!FILE_RE.test(f)) throw bad('VALIDATION', 'Invalid file name');
    const full = path.join(dir(), f);
    if (!fs.existsSync(full)) throw new HttpError(404, 'NOT_FOUND', 'File not found');
    const rel = `images/uploads/${f}`;
    const users = usedBy(rel);
    if (users.length) throw new HttpError(409, 'IN_USE', 'Image is used by places', { places: users });
    fs.unlinkSync(full);
    audit(ctx, 'upload.delete', rel);
    return noContent();
  });
};
