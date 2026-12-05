'use strict';
const { db } = require('../../db');
const { bad } = require('../../http');
const A = require('../../auth');

// Bütün admin marşrutları üçün middleware: giriş + admin rolu (rol hər sorğuda bazadan yoxlanır)
const admin = [A.requireAdmin];

function paginate(query, { def = 50, max = 200 } = {}) {
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || def, 1), max);
  const offset = Math.max(parseInt(query.offset, 10) || 0, 0);
  return { limit, offset };
}

// LIKE üçün xüsusi simvolları qaçır: ... LIKE ? ESCAPE '\'
const likeParam = s => '%' + String(s).trim().toLowerCase().replace(/[\\%_]/g, m => '\\' + m) + '%';

// Admin əməliyyat jurnalı: kim, nə vaxt, nəyi dəyişdi
function audit(ctx, action, target, details) {
  db.prepare('INSERT INTO admin_audit (admin_id, action, target, details) VALUES (?,?,?,?)')
    .run(ctx.user.id, action, target == null ? null : String(target), details ? JSON.stringify(details) : null);
}

function idParam(v, field = 'id') {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw bad('VALIDATION', `${field} must be a positive integer`);
  return n;
}

module.exports = { admin, paginate, likeParam, audit, idParam };
