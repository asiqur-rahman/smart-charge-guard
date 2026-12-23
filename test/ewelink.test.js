const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { encrypt, decrypt, buildPayload, setSwitch } = require('../src/ewelink');

const KEY = '4a1b2c3d-0000-4444-8888-abcdefabcdef';

test('encrypt/decrypt round trip', () => {
  const { iv, data } = encrypt({ switch: 'on' }, KEY);
  assert.deepStrictEqual(decrypt(data, iv, KEY), { switch: 'on' });
});

test('DIY payload is plain JSON', () => {
  const p = buildPayload({ mode: 'diy', deviceId: '' }, { switch: 'off' });
  assert.deepStrictEqual(p.data, { switch: 'off' });
  assert.strictEqual(p.encrypt, undefined);
});

test('encrypted payload hides the data and needs a key', () => {
  const p = buildPayload({ mode: 'encrypted', deviceId: '1000abcdef', deviceKey: KEY }, { switch: 'on' });
  assert.strictEqual(p.encrypt, true);
  assert.strictEqual(p.deviceid, '1000abcdef');
  assert.deepStrictEqual(decrypt(p.data, p.iv, KEY), { switch: 'on' });
  assert.throws(() => buildPayload({ mode: 'encrypted', deviceId: '1000abcdef', deviceKey: '' }, {}), /device key/);
});

// Fake plug: checks the request the app really sends over HTTP.
function fakePlug(handler) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let buf = '';
      req.on('data', (c) => (buf += c));
      req.on('end', () => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(handler(req.url, JSON.parse(buf))));
      });
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

test('setSwitch posts to /zeroconf/switch (DIY)', async () => {
  let seen;
  const server = await fakePlug((url, body) => {
    seen = { url, body };
    return { seq: 1, error: 0 };
  });
  await setSwitch({ ip: '127.0.0.1', port: server.address().port, mode: 'diy', deviceId: '' }, true);
  server.close();
  assert.strictEqual(seen.url, '/zeroconf/switch');
  assert.deepStrictEqual(seen.body.data, { switch: 'on' });
});

test('setSwitch sends decryptable data (encrypted) and reports rejections', async () => {
  let seen;
  const server = await fakePlug((url, body) => {
    seen = body;
    return { seq: 1, error: 0 };
  });
  const cfg = { ip: '127.0.0.1', port: server.address().port, mode: 'encrypted', deviceId: '1000abcdef', deviceKey: KEY };
  await setSwitch(cfg, false);
  server.close();
  assert.deepStrictEqual(decrypt(seen.data, seen.iv, KEY), { switch: 'off' });

  const bad = await fakePlug(() => ({ seq: 1, error: 400 }));
  await assert.rejects(setSwitch({ ...cfg, port: bad.address().port }, true), /error 400/);
  bad.close();
});
