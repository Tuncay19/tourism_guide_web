'use strict';
process.env.DB_PATH = ':memory:';
process.env.JWT_SECRET = 'test-secret';
process.env.ADMIN_EMAIL = 'admin@test.az';
process.env.ADMIN_PASSWORD = 'adminpass123';
process.env.PAYMENT_MODE = 'demo';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

let server, base;
before(async () => {
  server = await createApp();
  await new Promise(r => server.listen(0, r));
  base = 'http://127.0.0.1:' + server.address().port;
});
after(() => server.close());

async function call(method, path, { body, token } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = null; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

let userToken;

test('places: home, list, detail, search (diakritiksiz)', async () => {
  const home = await call('GET', '/api/home');
  assert.equal(home.status, 200);
  assert.equal(home.data.stats.cities, 2);
  assert.equal(home.data.featured.xankendi.length, 4);
  assert.equal(home.data.featured.susa.length, 4);

  const list = await call('GET', '/api/places?category=hotels&city=susa');
  assert.equal(list.status, 200);
  assert.ok(list.data.total > 0);
  assert.ok(list.data.items[0].name.AZ);

  const one = await call('GET', '/api/places/susa-susa-qalasi?lang=ENG');
  assert.equal(one.status, 200);
  assert.equal(typeof one.data.name, 'string');

  assert.equal((await call('GET', '/api/places/yoxdur')).status, 404);
  assert.equal((await call('GET', '/api/places?category=bad')).status, 400);

  const s1 = await call('GET', '/api/places?q=susa qalasi');
  assert.ok(s1.data.items.some(p => p.id === 'susa-susa-qalasi'));
  const s2 = await call('GET', '/api/places?q=Şuşa');
  assert.ok(s2.data.total > 0);
  // gizli (aktiv olmayan) məkan görünməməlidir
  assert.equal((await call('GET', '/api/places/podyumpark-xankendi')).status, 404);
});

test('auth: register, duplicate, login, me, wrong password, bad token', async () => {
  const bad = await call('POST', '/api/auth/register', { body: { name: 'A', email: 'x', password: '1' } });
  assert.equal(bad.status, 400);

  const reg = await call('POST', '/api/auth/register', { body: { name: 'Test User', email: 'Test@Example.com', password: 'secret12', lang: 'ENG' } });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.email, 'test@example.com');
  assert.equal(reg.data.user.lang, 'ENG');
  assert.ok(!('password_hash' in reg.data.user));
  userToken = reg.data.token;

  assert.equal((await call('POST', '/api/auth/register', { body: { name: 'Dup', email: 'test@example.com', password: 'secret12' } })).data.error.code, 'EMAIL_TAKEN');

  const login = await call('POST', '/api/auth/login', { body: { email: 'test@example.com', password: 'secret12' } });
  assert.equal(login.status, 200);
  const wrong = await call('POST', '/api/auth/login', { body: { email: 'test@example.com', password: 'nope' } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.data.error.code, 'INVALID_CREDENTIALS');
  const ghost = await call('POST', '/api/auth/login', { body: { email: 'ghost@example.com', password: 'secret12' } });
  assert.equal(ghost.data.error.code, 'INVALID_CREDENTIALS'); // hesabın olub-olmadığı bilinmir

  const me = await call('GET', '/api/auth/me', { token: userToken });
  assert.equal(me.data.user.name, 'Test User');
  assert.equal((await call('GET', '/api/auth/me')).status, 401);
  assert.equal((await call('GET', '/api/auth/me', { token: userToken + 'x' })).data.error.code, 'INVALID_TOKEN');

  const pref = await call('PATCH', '/api/auth/preferences', { token: userToken, body: { lang: 'RU', theme: 'dark' } });
  assert.equal(pref.data.user.lang, 'RU');
  assert.equal(pref.data.user.theme, 'dark');
  assert.equal((await call('PATCH', '/api/auth/preferences', { token: userToken, body: { lang: 'XX' } })).status, 400);
});

test('sos: anonymous and logged-in; validation', async () => {
  const a = await call('POST', '/api/sos', { body: { lat: 39.82, lng: 46.76, accuracy: 20 } });
  assert.equal(a.status, 201);
  assert.equal(a.data.emergency.ambulance, '103');
  assert.equal(a.data.dispatched, false);
  assert.equal((await call('POST', '/api/sos', { body: {}, token: userToken })).status, 201); // yersiz də qəbul olunur
  assert.equal((await call('POST', '/api/sos', { body: { lat: 999 } })).status, 400);
});

test('subscription: plans, auth required, subscribe, status', async () => {
  assert.equal((await call('GET', '/api/plans')).data.plans.length, 2);
  assert.equal((await call('POST', '/api/subscription', { body: { plan: 'premium' } })).status, 401);
  assert.equal((await call('POST', '/api/subscription', { token: userToken, body: { plan: 'gold' } })).status, 400);
  const s = await call('POST', '/api/subscription', { token: userToken, body: { plan: 'premium' } });
  assert.equal(s.status, 201);
  assert.equal(s.data.subscription.plan, 'premium');
  const me = await call('GET', '/api/auth/me', { token: userToken });
  assert.equal(me.data.subscription.plan, 'premium');
});

test('ai route: plan structure, budget, validation, history', async () => {
  const r = await call('POST', '/api/ai/route', { token: userToken, body: { from: 'Bakı', to: 'Xankəndi', days: 3, people: 2, type: 'cultural', budget: '300 AZN' } });
  assert.equal(r.status, 201);
  assert.equal(r.data.days.length, 3);
  assert.ok(r.data.days.every(d => d.city === 'xankendi' && d.schedule.length >= 3));
  assert.equal(r.data.days[2].stay, null); // son gündə gecələmə yoxdur
  assert.equal(r.data.budget.perPersonPerDay, 50);
  assert.equal(r.data.budget.isEstimate, true);
  // bir marşrutda eyni məkan təkrarlanmır (məkan sayı kifayətdirsə)
  const attractions = r.data.days.flatMap(d => d.schedule.filter(s => s.kind === 'attraction').map(s => s.place.id));
  assert.equal(new Set(attractions).size, attractions.length);

  const both = await call('POST', '/api/ai/route', { body: { to: 'Şuşa və Xankəndi', days: 4, people: 1, type: 'nature' } });
  assert.deepEqual(both.data.cities, ['xankendi', 'susa']);
  assert.equal(both.data.budget, null);

  const arch = await call('POST', '/api/ai/route', { body: { to: 'Şuşa', days: 1, people: 1, type: 'archaeological' } });
  assert.ok(arch.data.notes.includes('ARCHAEOLOGICAL_LIMITED_DATA'));

  assert.equal((await call('POST', '/api/ai/route', { body: { to: 'Şuşa', days: 0, people: 2 } })).status, 400);
  assert.equal((await call('POST', '/api/ai/route', { body: { to: 'Şuşa', days: 3, people: 2, budget: 'abc' } })).status, 400);

  const hist = await call('GET', '/api/ai/routes', { token: userToken });
  assert.equal(hist.data.items.length, 1);
  const detail = await call('GET', '/api/ai/routes/' + hist.data.items[0].id, { token: userToken });
  assert.equal(detail.data.days.length, 3);
});

test('support chat: anonymous thread, auto-reply, agent reply, logged-in thread', async () => {
  const tid = 'abcdef1234567890abcdef';
  assert.equal((await call('GET', '/api/support/messages')).status, 400);
  const m1 = await call('POST', '/api/support/messages', { body: { threadId: tid, text: 'Salam', lang: 'ENG' } });
  assert.equal(m1.status, 201);
  assert.deepEqual(m1.data.items.map(x => x.sender), ['user', 'bot']);
  const m2 = await call('POST', '/api/support/messages', { body: { threadId: tid, text: 'Yenə mən' } });
  assert.deepEqual(m2.data.items.map(x => x.sender), ['user']); // avtomatik cavab yalnız ilk mesaja
  assert.equal((await call('POST', '/api/support/messages', { body: { threadId: tid, text: '   ' } })).status, 400);

  const admin = (await call('POST', '/api/auth/login', { body: { email: 'admin@test.az', password: 'adminpass123' } })).data;
  assert.equal(admin.user.role, 'admin');
  const threads = await call('GET', '/api/admin/support/threads', { token: admin.token });
  assert.ok(threads.data.items.some(t => t.threadId === 'a:' + tid));
  assert.equal((await call('POST', '/api/admin/support/threads/a:' + tid + '/reply', { token: admin.token, body: { text: 'Kömək edək' } })).status, 201);

  const hist = await call('GET', '/api/support/messages?threadId=' + tid);
  assert.equal(hist.data.items.at(-1).sender, 'agent');
  const after = await call('GET', `/api/support/messages?threadId=${tid}&after=${hist.data.items.at(-1).id}`);
  assert.equal(after.data.items.length, 0);

  const u = await call('POST', '/api/support/messages', { token: userToken, body: { text: 'Hesab mesajı' } });
  assert.equal(u.status, 201);
  // istifadəçi başqasının anonim yazışmasını görə bilməz (token olduqda yalnız öz thread-i)
  const own = await call('GET', '/api/support/messages?threadId=' + tid, { token: userToken });
  assert.equal(own.data.items.length, 2);
});

test('admin: authorization and places CRUD', async () => {
  assert.equal((await call('GET', '/api/admin/stats')).status, 401);
  assert.equal((await call('GET', '/api/admin/stats', { token: userToken })).status, 403);

  const admin = (await call('POST', '/api/auth/login', { body: { email: 'admin@test.az', password: 'adminpass123' } })).data;
  const T = admin.token;
  const stats = await call('GET', '/api/admin/stats', { token: T });
  assert.ok(stats.data.places.active >= 170);

  const body = { id: 'test-kafe', category: 'restaurants', city: 'susa', name: { AZ: 'Test Kafe', ENG: 'Test Cafe' }, desc: { AZ: 'Sınaq' }, phones: ['+994 50 000 00 00'], instagram: 'test_kafe' };
  const c = await call('POST', '/api/admin/places', { token: T, body });
  assert.equal(c.status, 201);
  assert.equal(c.data.short.AZ, 'Sınaq'); // short verilməyibsə desc-dən götürülür
  assert.equal((await call('POST', '/api/admin/places', { token: T, body })).status, 409);
  assert.equal((await call('POST', '/api/admin/places', { token: T, body: { ...body, id: 'Bad Id' } })).status, 400);
  assert.equal((await call('POST', '/api/admin/places', { token: T, body: { ...body, id: 'x-y', img: '../../etc/passwd' } })).status, 400);

  assert.ok((await call('GET', '/api/places?q=test kafe')).data.items.some(p => p.id === 'test-kafe'));
  const u = await call('PATCH', '/api/admin/places/test-kafe', { token: T, body: { name: { AZ: 'Yeni Ad' }, lat: 39.8, lng: 46.7 } });
  assert.equal(u.data.name.AZ, 'Yeni Ad');
  assert.equal(u.data.lat, 39.8);
  assert.equal(u.data.phones[0], '+994 50 000 00 00'); // toxunulmayan sahələr qalır
  assert.ok((await call('GET', '/api/places?q=yeni ad')).data.items.some(p => p.id === 'test-kafe')); // axtarış indeksi yenilənib

  await call('PATCH', '/api/admin/places/test-kafe', { token: T, body: { active: false } });
  assert.equal((await call('GET', '/api/places/test-kafe')).status, 404);
  assert.equal((await call('DELETE', '/api/admin/places/test-kafe', { token: T })).status, 204);
  assert.equal((await call('DELETE', '/api/admin/places/test-kafe', { token: T })).status, 404);

  assert.ok((await call('GET', '/api/admin/sos', { token: T })).data.items.length >= 2);
});

test('account deletion removes user data; token stops working', async () => {
  assert.equal((await call('DELETE', '/api/auth/me', { token: userToken })).status, 204);
  assert.equal((await call('GET', '/api/auth/me', { token: userToken })).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { body: { email: 'test@example.com', password: 'secret12' } })).status, 401);
  const admin = (await call('POST', '/api/auth/login', { body: { email: 'admin@test.az', password: 'adminpass123' } })).data;
  assert.equal((await call('DELETE', '/api/auth/me', { token: admin.token })).status, 403);
});

test('static: index, images with spaces, traversal blocked, CORS preflight', async () => {
  const idx = await fetch(base + '/');
  assert.equal(idx.status, 200);
  assert.match(await idx.text(), /AzTurizm/);
  assert.equal((await fetch(base + '/js/app.js')).status, 200);
  assert.match(await (await fetch(base + '/js/config.js')).text(), /AZTURIZM_API_BASE = ''/);
  assert.equal((await fetch(base + '/images/placeholder.svg')).status, 200);
  assert.equal((await fetch(base + '/images/zefer-parki%20copy.jpg')).status, 200);
  assert.equal((await fetch(base + '/..%2f..%2fsrc/config.js')).status >= 400, true);
  assert.equal((await fetch(base + '/api/nope')).status, 404);
  assert.equal((await fetch(base + '/api/home', { method: 'POST' })).status, 405);
  const pre = await fetch(base + '/api/auth/login', { method: 'OPTIONS', headers: { Origin: 'http://app.example' } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), '*');
});
