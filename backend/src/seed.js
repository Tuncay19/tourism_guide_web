'use strict';
// İlkin məlumatı seed/data.js və seed/data-susa.js-dən bazaya yükləyir.
//   node src/seed.js            -> yalnız baza boşdursa
//   node src/seed.js --reset    -> məkanlar cədvəlini silib yenidən yükləyir (admin dəyişiklikləri itir!)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const config = require('./config');
const { db, tx } = require('./db');
const { insertPlace, CATEGORIES, CITIES } = require('./places');

// Əvvəlki frontend-də "Ana səhifə"də göstərilən məkanlar
const FEATURED = {
  xankendi: ['xankendi-zefer-parki', 'xankendi-medeniyyet-merkezi', 'xankendi-konqres-merkezi', 'qarabag-universiteti'],
  susa: ['susa-susa-qalasi', 'susa-cidir-duzu', 'susa-yuxari-govher-aga-mescidi', 'susa-bulbulun-evi']
};
// Əvvəlki frontend bunu gizlədirdi (silinmədi, sadəcə aktiv deyil; admin yenidən aktivləşdirə bilər)
const INACTIVE = new Set(['podyumpark-xankendi']);
// Verilənlərdə şəkli boş olan, amma faylı mövcud olan məkanlar
const IMAGE_FIXES = { 'xankendi-zefer-parki': ['images/zefer-parki.jpg'] };

function loadLegacyData() {
  const ctx = {}; vm.createContext(ctx);
  for (const f of ['data.js', 'data-susa.js']) {
    let code = fs.readFileSync(path.join(config.seedDir, f), 'utf8');
    code = code.replace(/^const categoryData/m, 'var categoryData');
    vm.runInContext(code, ctx);
  }
  return ctx.categoryData;
}

function seed({ reset = false } = {}) {
  const count = db.prepare('SELECT COUNT(*) AS n FROM places').get().n;
  if (count && !reset) return { skipped: true, count };

  const data = loadLegacyData();
  const missing = new Set();
  // Frontend qovluğu yoxdursa (yalnız API yerləşdirilibsə) şəkil yoxlaması edilmir
  const hasFrontend = fs.existsSync(config.frontendDir);
  const exists = p => p && (!hasFrontend || fs.existsSync(path.join(config.frontendDir, p)));
  let sort = 0, inserted = 0;

  tx(() => {
    if (reset) db.exec('DELETE FROM places');
    for (const [key, list] of Object.entries(data)) {
      const [category, city] = key.split('_');
      if (!CATEGORIES.includes(category) || !CITIES.includes(city)) throw new Error('Naməlum kateqoriya açarı: ' + key);
      for (const it of list) {
        // Faylı olmayan şəkillər bazaya yazılmır (sayt qırıq şəkil göstərməsin); siyahı hesabata düşür
        const rawGallery = (it.gallery && it.gallery.length ? it.gallery : IMAGE_FIXES[it.id]) || [];
        const gallery = rawGallery.filter(g => exists(g) || (missing.add(g), false));
        let img = it.img && (exists(it.img) ? it.img : (missing.add(it.img), null));
        if (!img && gallery.length) img = gallery[0];
        const fIdx = FEATURED[city].indexOf(it.id);
        insertPlace({
          id: it.id, category, city, name: it.name, short: it.short || it.desc, desc: it.desc || it.short,
          img, gallery, phones: it.phones || [], instagram: it.instagram || null, tiktok: it.tiktok || null,
          featured: fIdx >= 0, featured_order: fIdx >= 0 ? fIdx : 0, active: !INACTIVE.has(it.id), sort: ++sort
        });
        inserted++;
      }
    }
  });

  const report = [...missing].sort();
  fs.mkdirSync(path.join(config.ROOT, 'data'), { recursive: true });
  fs.writeFileSync(path.join(config.ROOT, 'data', 'missing-images.txt'), report.join('\n') + '\n');
  return { inserted, missingImages: report.length };
}

module.exports = { seed };

if (require.main === module) {
  const r = seed({ reset: process.argv.includes('--reset') });
  console.log(r.skipped ? `Seed ötürüldü (bazada ${r.count} məkan var). Yenidən yükləmək üçün --reset.`
    : `${r.inserted} məkan yükləndi. Faylı tapılmayan şəkil: ${r.missingImages} (data/missing-images.txt).`);
}
