'use strict';
// Admin panel API-si: bütün /api/admin/* marşrutları (hamısı admin rolu tələb edir)
module.exports = (r, deps) => {
  for (const m of ['stats', 'users', 'subscriptions', 'places', 'uploads', 'sos', 'support', 'audit']) require(`./${m}`)(r, deps);
};
