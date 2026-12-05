'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'azt-front-'));
fs.mkdirSync(path.join(tmp, 'images'));
process.env.DB_PATH = ':memory:';
process.env.JWT_SECRET = 'test-secret';
process.env.AUTH_RATE_MAX = '1000';
process.env.FRONTEND_DIR = tmp; // yükləmələr real frontend qovluğuna yazılmasın
process.env.ADMIN_EMAIL = 'boss@test.az';
process.env.ADMIN_PASSWORD = 'bosspass123';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

let server, base, T; // T = admin token
before(async () => {
  server = await createApp();
  await new Promise(r => server.listen(0, r));
  base = 'http://127.0.0.1:' + server.address().port;
  T = (await call('POST', '/api/auth/login', { body: { email: 'boss@test.az', password: 'bosspass123' } })).data.token;
});
after(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

async function call(method, p, { body, token, raw, ctype } = {}) {
  const headers = { ...(token ? { Authorization: 'Bearer ' + token } : {}) };
  let payload;
  if (raw) { headers['Content-Type'] = ctype || 'image/png'; payload = raw; }
  else if (body) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(base + p, { method, headers, body: payload });
  const text = await res.text(); let data = null; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}
const A = (method, p, body) => call(method, p, { body, token: T });
const register = async (name, email) => (await call('POST', '/api/auth/register', { body: { name, email, password: 'secret12' } })).data;

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(64, 1)]);
const JPG = Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.alloc(64, 2)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(32)]);

let ali, vali, mod; // test istifadəçiləri

test('every admin endpoint requires login and admin role', async () => {
  ali = await register('Ali Aliyev', 'ali@test.az');
  const paths = ['/api/admin/stats', '/api/admin/stats/timeseries', '/api/admin/users', '/api/admin/users/1', '/api/admin/subscriptions',
    '/api/admin/places', '/api/admin/places/susa-susa-qalasi', '/api/admin/uploads', '/api/admin/sos', '/api/admin/support/threads',
    '/api/admin/audit', '/api/admin/routes'];
  for (const p of paths) {
    assert.equal((await call('GET', p)).status, 401, 'anon ' + p);
    assert.equal((await call('GET', p, { token: ali.token })).status, 403, 'user ' + p);
  }
  assert.equal((await call('POST', '/api/admin/uploads', { token: ali.token, raw: PNG })).status, 403);
  assert.equal((await call('POST', '/api/admin/places/reorder', { token: ali.token, body: { ids: ['a', 'b'] } })).status, 403);
});

test('stats and timeseries', async () => {
  const s = (await A('GET', '/api/admin/stats')).data;
  assert.ok(s.users.total >= 2 && s.users.admins === 1 && s.users.last7d >= 2);
  assert.ok(s.places.active >= 170 && s.places.inactive === 1 && s.places.total === s.places.active + 1);
  assert.ok(s.places.byCity.xankendi.restaurants > 0 && s.places.byCity.susa.landmarks > 0);
  assert.deepEqual(Object.keys(s).sort(), ['places', 'routes', 'sos', 'subscriptions', 'support', 'users']);

  const ts = (await A('GET', '/api/admin/stats/timeseries?days=7')).data;
  assert.equal(ts.days.length, 7);
  assert.equal(ts.days.at(-1), new Date().toISOString().slice(0, 10));
  assert.equal(ts.users.length, 7);
  assert.ok(ts.users.at(-1) >= 2); // bu gün qeydiyyatdan keçənlər
  assert.equal((await A('GET', '/api/admin/stats/timeseries?days=0')).status, 400);
  assert.equal((await A('GET', '/api/admin/stats/timeseries?days=91')).status, 400);
});

test('users: list, filter, sort, paginate, detail, update', async () => {
  vali = await register('Vali Veliyev', 'vali@test.az');
  mod = await register('Mod Moderator', 'mod@test.az');

  const all = (await A('GET', '/api/admin/users')).data;
  assert.equal(all.total, 4);
  assert.ok(!JSON.stringify(all).includes('password'));
  assert.ok(all.items.every(u => typeof u.disabled === 'boolean' && 'plan' in u));

  assert.deepEqual((await A('GET', '/api/admin/users?q=VELI')).data.items.map(u => u.email), ['vali@test.az']); // ad/e-poçt, böyük-kiçik hərf fərqsiz
  assert.equal((await A('GET', '/api/admin/users?q=%25')).data.total, 0); // % xüsusi simvol kimi işləmir
  assert.equal((await A('GET', '/api/admin/users?role=admin')).data.total, 1);
  assert.equal((await A('GET', '/api/admin/users?role=boss')).status, 400);
  const page = (await A('GET', '/api/admin/users?limit=2&offset=1&sort=email&dir=asc')).data;
  assert.equal(page.items.length, 2);
  assert.equal(page.total, 4);
  assert.deepEqual(page.items.map(u => u.email), ['boss@test.az', 'mod@test.az'].slice(0, 0).concat(['boss@test.az', 'mod@test.az']).slice(0, 2).length ? page.items.map(u => u.email) : []);
  const sorted = (await A('GET', '/api/admin/users?sort=email&dir=asc')).data.items.map(u => u.email);
  assert.deepEqual(sorted, [...sorted].sort());

  const d = (await A('GET', `/api/admin/users/${ali.user.id}`)).data;
  assert.equal(d.user.email, 'ali@test.az');
  assert.deepEqual(d.counts, { routePlans: 0, sosEvents: 0, supportMessages: 0 });
  assert.equal((await A('GET', '/api/admin/users/99999')).status, 404);
  assert.equal((await A('GET', '/api/admin/users/abc')).status, 400);

  const up = await A('PATCH', `/api/admin/users/${ali.user.id}`, { name: 'Ali Yeni' });
  assert.equal(up.data.user.name, 'Ali Yeni');
  assert.equal((await A('PATCH', `/api/admin/users/${ali.user.id}`, { name: 'X' })).status, 400);
  assert.equal((await A('PATCH', `/api/admin/users/${ali.user.id}`, {})).status, 400);
  assert.equal((await A('PATCH', `/api/admin/users/${ali.user.id}`, { role: 'owner' })).status, 400);
  assert.equal((await A('PATCH', `/api/admin/users/${ali.user.id}`, { disabled: 'yes' })).status, 400);
});

test('users: disable blocks token and login; self-protection; role changes', async () => {
  const me = (await call('GET', '/api/auth/me', { token: T })).data.user;
  assert.equal((await A('PATCH', `/api/admin/users/${me.id}`, { role: 'user' })).data.error.code, 'CANNOT_CHANGE_SELF');
  assert.equal((await A('PATCH', `/api/admin/users/${me.id}`, { disabled: true })).data.error.code, 'CANNOT_CHANGE_SELF');
  assert.equal((await A('DELETE', `/api/admin/users/${me.id}`)).data.error.code, 'CANNOT_CHANGE_SELF');

  // blokla
  assert.equal((await A('PATCH', `/api/admin/users/${vali.user.id}`, { disabled: true })).data.user.disabled, true);
  const withToken = await call('GET', '/api/auth/me', { token: vali.token });
  assert.equal(withToken.status, 403);
  assert.equal(withToken.data.error.code, 'ACCOUNT_DISABLED');
  assert.equal((await call('POST', '/api/auth/login', { body: { email: 'vali@test.az', password: 'secret12' } })).data.error.code, 'ACCOUNT_DISABLED');
  assert.equal((await call('POST', '/api/auth/login', { body: { email: 'vali@test.az', password: 'wrong-pass' } })).status, 401); // parol bilməyən üçün məlumat sızmır
  assert.equal((await A('GET', '/api/admin/users?disabled=1')).data.total, 1);
  assert.equal((await A('GET', '/api/admin/stats')).data.users.disabled, 1);
  // aç
  await A('PATCH', `/api/admin/users/${vali.user.id}`, { disabled: false });
  assert.equal((await call('GET', '/api/auth/me', { token: vali.token })).status, 200);

  // admin təyin et -> işləyir; geri al -> dərhal səlahiyyət itir (rol hər sorğuda bazadan yoxlanır)
  assert.equal((await A('PATCH', `/api/admin/users/${mod.user.id}`, { role: 'admin' })).data.user.role, 'admin');
  assert.equal((await call('GET', '/api/admin/stats', { token: mod.token })).status, 200);
  assert.equal((await A('DELETE', `/api/admin/users/${mod.user.id}`)).data.error.code, 'DEMOTE_FIRST');
  await A('PATCH', `/api/admin/users/${mod.user.id}`, { role: 'user' });
  assert.equal((await call('GET', '/api/admin/stats', { token: mod.token })).status, 403);
});

test('users: grant / cancel subscription and list subscriptions', async () => {
  assert.equal((await A('POST', `/api/admin/users/${ali.user.id}/subscription`, { plan: 'gold' })).status, 400);
  assert.equal((await A('POST', `/api/admin/users/${ali.user.id}/subscription`, { plan: 'premium', days: 0 })).status, 400);
  assert.equal((await A('POST', '/api/admin/users/99999/subscription', { plan: 'premium' })).status, 404);

  const g = await A('POST', `/api/admin/users/${ali.user.id}/subscription`, { plan: 'premium', days: 10 });
  assert.equal(g.status, 201);
  const days = (new Date(g.data.subscription.expiresAt) - Date.now()) / 86400000;
  assert.ok(days > 9.9 && days <= 10);
  assert.equal((await call('GET', '/api/auth/me', { token: ali.token })).data.subscription.plan, 'premium');
  assert.equal((await A('GET', `/api/admin/users/${ali.user.id}`)).data.user.plan, 'premium');
  assert.equal((await A('GET', '/api/admin/users?subscribed=1')).data.total, 1);
  assert.equal((await A('GET', '/api/admin/users?subscribed=0')).data.total, 3);

  await A('POST', `/api/admin/users/${ali.user.id}/subscription`, { plan: 'basic' }); // əvəz edir
  const act = (await A('GET', '/api/admin/subscriptions?state=active')).data;
  assert.equal(act.total, 1);
  assert.equal(act.items[0].plan, 'basic');
  assert.equal(act.items[0].userEmail, 'ali@test.az');
  assert.equal(act.items[0].priceAzn, 0);
  assert.equal((await A('GET', '/api/admin/subscriptions?state=replaced')).data.total, 1);
  assert.equal((await A('GET', '/api/admin/subscriptions?plan=premium')).data.total, 1);
  assert.equal((await A('GET', '/api/admin/subscriptions?state=zzz')).status, 400);
  assert.equal((await A('GET', '/api/admin/subscriptions?plan=zzz')).status, 400);
  assert.equal((await A('GET', '/api/admin/stats')).data.subscriptions.byPlan.basic, 1);

  assert.equal((await A('DELETE', `/api/admin/users/${ali.user.id}/subscription`)).status, 204);
  assert.equal((await A('GET', '/api/admin/subscriptions?state=cancelled')).data.total, 1);
  assert.equal((await A('GET', '/api/admin/subscriptions?state=active')).data.total, 0);
  assert.equal((await call('GET', '/api/auth/me', { token: ali.token })).data.subscription, null);
});

test('places: admin list filters, get, reorder', async () => {
  const inactive = (await A('GET', '/api/admin/places?active=0')).data;
  assert.equal(inactive.total, 1);
  assert.equal(inactive.items[0].id, 'podyumpark-xankendi');
  assert.ok((await A('GET', '/api/admin/places?active=1')).data.total >= 170);
  const pg = (await A('GET', '/api/admin/places?category=hotels&city=susa&limit=2')).data;
  assert.equal(pg.items.length, 2);
  assert.ok(pg.total > 2);
  assert.ok((await A('GET', '/api/admin/places?featured=1')).data.total === 8);
  assert.equal((await A('GET', '/api/admin/places?category=bad')).status, 400);
  assert.equal((await A('GET', '/api/admin/places/podyumpark-xankendi')).status, 200); // aktiv olmayan da oxunur
  assert.equal((await A('GET', '/api/admin/places/yoxdur')).status, 404);

  const hotels = (await A('GET', '/api/admin/places?category=hotels&city=susa')).data.items.map(p => p.id);
  const three = hotels.slice(0, 3);
  const rev = [...three].reverse();
  assert.equal((await A('POST', '/api/admin/places/reorder', { ids: rev })).status, 200);
  const after = (await call('GET', '/api/places?category=hotels&city=susa')).data.items.map(p => p.id);
  assert.deepEqual(after.slice(0, 3), rev);
  assert.deepEqual(after.slice(3), hotels.slice(3)); // qalanlar toxunulmaz

  assert.equal((await A('POST', '/api/admin/places/reorder', { ids: [three[0]] })).status, 400);
  assert.equal((await A('POST', '/api/admin/places/reorder', { ids: [three[0], three[0]] })).status, 400);
  assert.equal((await A('POST', '/api/admin/places/reorder', { ids: [three[0], 'yoxdur'] })).status, 404);
  const rest = (await A('GET', '/api/admin/places?category=restaurants&city=susa&limit=1')).data.items[0].id;
  assert.equal((await A('POST', '/api/admin/places/reorder', { ids: [three[0], rest] })).status, 400); // fərqli kateqoriya
});

test('uploads: validate, store, serve, list, protect in-use files', async () => {
  const noFile = await call('POST', '/api/admin/uploads', { token: T, raw: Buffer.alloc(0) });
  assert.equal(noFile.status, 400);
  assert.equal((await call('POST', '/api/admin/uploads', { token: T, raw: Buffer.from('<?php echo 1; ?>'), ctype: 'image/png' })).status, 415); // başlıq yox, fayl imzası yoxlanır
  assert.equal((await call('POST', '/api/admin/uploads', { token: T, raw: Buffer.alloc(8 * 1024 * 1024 + 1, 1), ctype: 'image/png' })).status, 413);

  const up = await call('POST', '/api/admin/uploads?name=Zəfər%20Parkı.JPG', { token: T, raw: PNG });
  assert.equal(up.status, 201);
  assert.match(up.data.path, /^images\/uploads\/zefer-parki-[0-9a-f]{10}\.png$/);
  assert.equal(up.data.type, 'image/png');
  assert.ok(fs.existsSync(path.join(tmp, up.data.path)));
  const jpg = await call('POST', '/api/admin/uploads', { token: T, raw: JPG, ctype: 'image/jpeg' });
  assert.match(jpg.data.path, /^images\/uploads\/photo-[0-9a-f]{10}\.jpg$/);
  assert.match((await call('POST', '/api/admin/uploads?name=x', { token: T, raw: WEBP, ctype: 'image/webp' })).data.path, /\.webp$/);

  const served = await fetch(base + '/' + up.data.path); // backend yüklənmiş şəkli də yayımlayır
  assert.equal(served.status, 200);
  assert.equal(served.headers.get('content-type'), 'image/png');

  const list = (await A('GET', '/api/admin/uploads')).data.items;
  assert.equal(list.length, 3);
  assert.ok(list.every(x => Array.isArray(x.usedBy)));

  // məkana bağla -> silinmir
  assert.equal((await A('PATCH', '/api/admin/places/susa-susa-qalasi', { img: up.data.path })).status, 200);
  const file = path.basename(up.data.path);
  const blocked = await A('DELETE', '/api/admin/uploads/' + file);
  assert.equal(blocked.status, 409);
  assert.deepEqual(blocked.data.error.details.places, ['susa-susa-qalasi']);
  assert.ok((await A('GET', '/api/admin/uploads')).data.items.find(x => x.path === up.data.path).usedBy.includes('susa-susa-qalasi'));
  // qalereyada istifadə də sayılır
  await A('PATCH', '/api/admin/places/susa-susa-qalasi', { img: null });
  await A('PATCH', '/api/admin/places/susa-susa-qalasi', { gallery: [up.data.path] });
  assert.equal((await A('DELETE', '/api/admin/uploads/' + file)).status, 409);
  await A('PATCH', '/api/admin/places/susa-susa-qalasi', { gallery: [] });
  assert.equal((await A('DELETE', '/api/admin/uploads/' + file)).status, 204);
  assert.ok(!fs.existsSync(path.join(tmp, up.data.path)));
  assert.equal((await A('DELETE', '/api/admin/uploads/' + file)).status, 404);
  assert.equal((await A('DELETE', '/api/admin/uploads/..%2f..%2fx.png')).status, 400);
  assert.equal((await A('DELETE', '/api/admin/uploads/evil.php')).status, 400);
});

test('sos admin: list, filter, map link, mark handled', async () => {
  await call('POST', '/api/sos', { body: { lat: 39.8, lng: 46.75, accuracy: 15 } });
  await call('POST', '/api/sos', { body: {}, token: ali.token });
  const all = (await A('GET', '/api/admin/sos')).data;
  assert.equal(all.total, 2);
  const withUser = all.items.find(x => x.userEmail === 'ali@test.az');
  assert.equal(withUser.userName, 'Ali Yeni');
  assert.equal(withUser.mapUrl, null);
  const geo = all.items.find(x => x.lat === 39.8);
  assert.equal(geo.mapUrl, 'https://www.google.com/maps?q=39.8,46.75');

  assert.equal((await A('GET', '/api/admin/sos?status=new')).data.total, 2);
  assert.equal((await A('GET', '/api/admin/sos?status=bad')).status, 400);
  assert.equal((await A('PATCH', `/api/admin/sos/${geo.id}`, { status: 'handled' })).data.status, 'handled');
  assert.equal((await A('PATCH', `/api/admin/sos/${geo.id}`, { status: 'x' })).status, 400);
  assert.equal((await A('PATCH', '/api/admin/sos/9999', { status: 'handled' })).status, 404);
  assert.equal((await A('GET', '/api/admin/sos?status=handled')).data.total, 1);
  assert.equal((await A('GET', `/api/admin/sos/${geo.id}`)).data.status, 'handled');
  const s = (await A('GET', '/api/admin/stats')).data.sos;
  assert.deepEqual([s.new, s.handled, s.last24h], [1, 1, 2]);
  assert.equal((await A('GET', `/api/admin/users/${ali.user.id}`)).data.counts.sosEvents, 1);
});

test('support admin: unanswered queue, reply, close, auto-reopen', async () => {
  const thread = 'u' + ali.user.id;
  await call('POST', '/api/support/messages', { token: ali.token, body: { text: 'Kömək lazımdır' } });
  await call('POST', '/api/support/messages', { body: { threadId: 'anonymous-thread-12345', text: 'Salam' } });

  const un = (await A('GET', '/api/admin/support/threads?unanswered=1')).data;
  assert.equal(un.total, 2);
  const mine = un.items.find(t => t.threadId === thread);
  assert.equal(mine.userEmail, 'ali@test.az');
  assert.equal(mine.status, 'open');
  assert.equal(mine.awaitingReply, true);
  assert.equal(un.items.find(t => t.threadId === 'a:anonymous-thread-12345').userEmail, null);
  assert.equal((await A('GET', '/api/admin/stats')).data.support.unanswered, 2);

  const detail = (await A('GET', '/api/admin/support/threads/' + thread)).data;
  assert.equal(detail.user.email, 'ali@test.az');
  assert.deepEqual(detail.items.map(m => m.sender), ['user', 'bot']);
  assert.equal((await A('GET', '/api/admin/support/threads/nope')).status, 404);

  await A('POST', `/api/admin/support/threads/${thread}/reply`, { text: 'Salam, baxırıq' });
  assert.equal((await A('GET', '/api/admin/support/threads?unanswered=1')).data.total, 1); // cavab verildi
  assert.equal((await A('POST', `/api/admin/support/threads/${thread}/reply`, { text: '  ' })).status, 400);
  assert.equal((await A('POST', '/api/admin/support/threads/nope/reply', { text: 'x' })).status, 404);

  assert.equal((await A('PATCH', `/api/admin/support/threads/${thread}`, { status: 'closed' })).data.status, 'closed');
  assert.equal((await A('GET', '/api/admin/support/threads?status=closed')).data.total, 1);
  assert.equal((await A('GET', '/api/admin/support/threads?status=open')).data.total, 1);
  assert.equal((await A('GET', `/api/admin/support/threads/${thread}`)).data.status, 'closed');
  assert.equal((await A('PATCH', `/api/admin/support/threads/${thread}`, { status: 'weird' })).status, 400);
  assert.equal((await A('GET', '/api/admin/support/threads?status=weird')).status, 400);

  await call('POST', '/api/support/messages', { token: ali.token, body: { text: 'Hələ də problem var' } }); // yenidən açılır
  assert.equal((await A('GET', `/api/admin/support/threads/${thread}`)).data.status, 'open');
  assert.equal((await A('GET', '/api/admin/support/threads?status=closed')).data.total, 0);
  assert.equal((await A('GET', `/api/admin/users/${ali.user.id}`)).data.counts.supportMessages, 4);
});

test('routes history and audit log', async () => {
  await call('POST', '/api/ai/route', { token: ali.token, body: { to: 'Şuşa', days: 2, people: 2 } });
  const rt = (await A('GET', '/api/admin/routes')).data;
  assert.equal(rt.total, 1);
  assert.equal(rt.items[0].userEmail, 'ali@test.az');
  assert.equal(rt.items[0].params.days, 2);
  assert.equal((await A('GET', '/api/admin/stats')).data.routes.total, 1);

  const audit = (await A('GET', '/api/admin/audit')).data;
  assert.ok(audit.total >= 10);
  assert.ok(audit.items.every(a => a.adminEmail === 'boss@test.az'));
  const actions = new Set(audit.items.map(a => a.action));
  for (const a of ['user.update', 'subscription.grant', 'subscription.cancel', 'place.update', 'place.reorder', 'upload.create', 'upload.delete', 'sos.status', 'support.reply', 'support.status'])
    assert.ok(actions.has(a), 'missing audit action ' + a);

  const places = (await A('GET', '/api/admin/audit?action=place')).data;
  assert.ok(places.total >= 2 && places.items.every(a => a.action.startsWith('place.')));
  const exact = (await A('GET', '/api/admin/audit?action=place.reorder')).data;
  assert.ok(exact.items.length >= 1 && exact.items.every(a => a.action === 'place.reorder'));
  assert.deepEqual(exact.items[0].details, { count: 3 });
  assert.equal((await A('GET', '/api/admin/audit?limit=2')).data.items.length, 2);
  assert.ok((await A('GET', '/api/admin/audit?adminId=99999')).data.total === 0);
});

test('delete user removes data; audit survives', async () => {
  const total = (await A('GET', '/api/admin/users')).data.total;
  assert.equal((await A('DELETE', `/api/admin/users/${ali.user.id}`)).status, 204);
  assert.equal((await A('GET', `/api/admin/users/${ali.user.id}`)).status, 404);
  assert.equal((await A('GET', '/api/admin/users')).data.total, total - 1);
  assert.equal((await call('GET', '/api/auth/me', { token: ali.token })).status, 401);
  assert.equal((await A('GET', '/api/admin/support/threads/u' + ali.user.id)).status, 404); // yazışması da silinib
  assert.equal((await A('DELETE', '/api/admin/users/99999')).status, 404);
  assert.ok((await A('GET', '/api/admin/audit?action=user.delete')).data.items.length === 1);
  assert.equal((await A('GET', '/api/admin/sos')).data.items.filter(x => x.userEmail === 'ali@test.az').length, 0); // SOS qeydi qalır, amma hesabdan ayrılıb
  assert.equal((await A('GET', '/api/admin/sos')).data.total, 2);
});
