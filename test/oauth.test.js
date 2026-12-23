const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const { buildAuthUrl } = require('../src/oauth');

test('sign-in address carries the documented parameters and signature', () => {
  const url = new URL(buildAuthUrl({ appId: 'APP', appSecret: 'SECRET', redirect: 'http://127.0.0.1:4517/callback', state: 'abc', seq: '1700000000000' }));
  const p = url.searchParams;
  assert.strictEqual(url.origin + url.pathname, 'https://c2ccdn.coolkit.cc/oauth/index.html');
  assert.strictEqual(p.get('clientId'), 'APP');
  assert.strictEqual(p.get('redirectUrl'), 'http://127.0.0.1:4517/callback');
  assert.strictEqual(p.get('grantType'), 'authorization_code');
  assert.strictEqual(p.get('state'), 'abc');
  assert.match(p.get('nonce'), /^[0-9a-z]{8}$/);
  assert.strictEqual(p.get('authorization'), crypto.createHmac('sha256', 'SECRET').update('APP_1700000000000').digest('base64'));
  assert.ok(!url.href.includes('SECRET'));
});
