'use strict';
process.env.DB_PATH = ':memory:';
process.env.JWT_SECRET = 'test-secret';
process.env.AUTH_RATE_MAX = '1000';
process.env.GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const config = require('../src/config');
const google = require('../src/google');
const { createApp } = require('../src/app');

const CLIENT = process.env.GOOGLE_CLIENT_ID;
const good = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const evil = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
google.setKeyProvider(async () => [{ ...good.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' }]);

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function makeToken(over = {}, { key = good.privateKey, kid = 'k1', alg = 'RS256' } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg, kid, typ: 'JWT' });
  const body = b64({ iss: 'https://accounts.google.com', aud: CLIENT, sub: 'g-123', email: 'gul@gmail.com', email_verified: true,
    name: 'Gül Test', iat: now, exp: now + 3600, ...over });
  const sig = crypto.sign('RSA-SHA256', Buffer.from(head + '.' + body), key).toString('base64url');
  return `${head}.${body}.${sig}`;
}

let server, base;
before(async () => { server = await createApp(); await new Promise(r => server.listen(0, r)); base = 'http://127.0.0.1:' + server.address().port; });
after(() => server.close());

async function call(method, path, body, token) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await res.text(); let data = null; try { data = JSON.parse(t); } catch { data = t; }
  return { status: res.status, data };
}
const google_ = (credential, extra = {}) => call('POST', '/api/auth/google', { credential, ...extra });

test('config endpoint exposes the client id (not a secret)', async () => {
  assert.equal((await call('GET', '/api/auth/config')).data.googleClientId, CLIENT);
});

test('new Google user is created, token works, second login reuses account', async () => {
  const a = await google_(makeToken(), { lang: 'RU', theme: 'dark' });
  assert.equal(a.status, 200);
  assert.equal(a.data.created, true);
  assert.equal(a.data.user.email, 'gul@gmail.com');
  assert.equal(a.data.user.name, 'Gül Test');
  assert.equal(a.data.user.lang, 'RU');
  const me = await call('GET', '/api/auth/me', null, a.data.token);
  assert.equal(me.data.user.id, a.data.user.id);

  const b = await google_(makeToken());
  assert.equal(b.data.created, false);
  assert.equal(b.data.user.id, a.data.user.id);
  assert.equal(b.data.user.lang, 'RU'); // mövcud hesabın seçimləri qalır
});

test('Google account cannot be entered with a password', async () => {
  for (const pw of ['!google', 'anything', '']) {
    assert.equal((await call('POST', '/api/auth/login', { email: 'gul@gmail.com', password: pw })).status, pw ? 401 : 400);
  }
});

test('existing password account with same verified email is linked, not duplicated', async () => {
  const reg = await call('POST', '/api/auth/register', { name: 'Eli', email: 'eli@gmail.com', password: 'secret12' });
  const g = await google_(makeToken({ sub: 'g-eli', email: 'ELI@gmail.com', name: 'Eli G' }));
  assert.equal(g.data.created, false);
  assert.equal(g.data.user.id, reg.data.user.id);
  assert.equal(g.data.user.name, 'Eli'); // mövcud ad dəyişmir
  // parol ilə giriş də işləməyə davam edir
  assert.equal((await call('POST', '/api/auth/login', { email: 'eli@gmail.com', password: 'secret12' })).status, 200);
});

test('invalid tokens are rejected', async () => {
  const bad = {
    'wrong audience': makeToken({ aud: 'other-client' }),
    'expired': makeToken({ exp: Math.floor(Date.now() / 1000) - 3600 }),
    'wrong issuer': makeToken({ iss: 'https://evil.example' }),
    'unverified email': makeToken({ email_verified: false }),
    'no email': makeToken({ email: undefined }),
    'signed with another key': makeToken({}, { key: evil.privateKey }),
    'unknown kid': makeToken({}, { kid: 'zzz' }),
    'alg none': makeToken({}, { alg: 'none' }),
    'garbage': 'abc.def.ghi',
    'not a jwt': 'hello'
  };
  for (const [name, tok] of Object.entries(bad)) {
    const r = await google_(tok);
    assert.equal(r.status, 401, name);
    assert.equal(r.data.error.code, 'INVALID_GOOGLE_TOKEN', name);
  }
  assert.equal((await google_(undefined)).status, 401);
  assert.equal((await google_(12345)).status, 401);
});

test('tampered payload fails signature check', async () => {
  const [h, , s] = makeToken().split('.');
  const forged = b64({ iss: 'accounts.google.com', aud: CLIENT, sub: 'g-evil', email: 'admin@gmail.com', email_verified: true, exp: Math.floor(Date.now() / 1000) + 3600 });
  assert.equal((await google_(`${h}.${forged}.${s}`)).status, 401);
});

test('not configured -> 501 and no client id exposed', async () => {
  const saved = config.googleClientIds;
  config.googleClientIds = [];
  try {
    assert.equal((await google_(makeToken())).status, 501);
    assert.equal((await call('GET', '/api/auth/config')).data.googleClientId, null);
  } finally { config.googleClientIds = saved; }
});
