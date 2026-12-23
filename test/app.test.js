// End-to-end tests of the controller and the settings API against a fake plug.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'scg-app-'));
process.env.SMART_CHARGE_GUARD_HOME = home;
const config = require('../src/config');
const { Controller } = require('../src/controller');
const { decrypt } = require('../src/ewelink');
const { startServer } = require('../src/server');

const KEY = 'test-device-key';

test.after(() => fs.rmSync(home, { recursive: true, force: true }));

function fakePlug() {
  return new Promise((resolve) => {
    const plug = { commands: [] };
    plug.server = http.createServer((req, res) => {
      let buf = '';
      req.on('data', (c) => (buf += c));
      req.on('end', () => {
        const body = JSON.parse(buf);
        plug.commands.push(body.encrypt ? decrypt(body.data, body.iv, KEY).switch : body.data.switch);
        res.end(JSON.stringify({ seq: 1, error: 0 }));
      });
    });
    plug.server.listen(0, '127.0.0.1', () => {
      plug.port = plug.server.address().port;
      resolve(plug);
    });
  });
}

function makeController(battery, extra = {}) {
  const notices = [];
  const controller = new Controller({
    loadConfig: config.load,
    saveConfig: config.save,
    log: () => {},
    notify: (title) => notices.push(title),
    discover: async () => [],
    readBattery: async () => battery,
    ...extra,
  });
  return { controller, notices };
}

test('low battery turns the plug on, full battery turns it off', async () => {
  const plug = await fakePlug();
  config.save({ ...config.DEFAULTS, ip: '127.0.0.1', port: plug.port, mode: 'encrypted', deviceId: '1000abcdef', deviceKey: KEY });

  const low = makeController({ hasBattery: true, percent: 12, acConnected: false });
  await low.controller.tick();
  assert.deepStrictEqual(plug.commands, ['on']);
  assert.strictEqual(low.controller.state.lastAction.action, 'on');

  const mid = makeController({ hasBattery: true, percent: 60, acConnected: true });
  await mid.controller.tick();
  assert.deepStrictEqual(plug.commands, ['on']);

  const full = makeController({ hasBattery: true, percent: 96, acConnected: true });
  await full.controller.tick();
  assert.deepStrictEqual(plug.commands, ['on', 'off']);
  plug.server.close();
});

test('an unreachable plug at low battery raises a notification and records the error', async () => {
  const plug = await fakePlug();
  const deadPort = plug.port;
  await new Promise((r) => plug.server.close(r)); // nothing listens here any more
  config.save({ ...config.DEFAULTS, ip: '127.0.0.1', port: deadPort, mode: 'diy' });

  const { controller, notices } = makeController({ hasBattery: true, percent: 10, acConnected: false });
  await controller.tick();
  assert.strictEqual(notices.length, 1);
  assert.ok(controller.state.lastError.message);
  assert.strictEqual(controller.state.lastAction, null);
});

test('a plug that changed address is found again by its device ID', async () => {
  const plug = await fakePlug();
  // Saved address is wrong (nothing answers on 127.0.0.2); discovery reports the real one.
  config.save({ ...config.DEFAULTS, ip: '127.0.0.2', port: plug.port, mode: 'diy', deviceId: '1000abcdef' });
  const { controller } = makeController(
    { hasBattery: true, percent: 10, acConnected: false },
    { discover: async () => [{ deviceId: '1000abcdef', ip: '127.0.0.1' }] }
  );
  await controller.tick();
  assert.deepStrictEqual(plug.commands, ['on']);
  assert.strictEqual(config.load().ip, '127.0.0.1');
  plug.server.close();
});

test('settings API: validation, privacy of the key, and local-only access', async () => {
  config.save({ ...config.DEFAULTS, ip: '127.0.0.1', mode: 'encrypted', deviceId: '1000abcdef', deviceKey: KEY });
  const { controller } = makeController({ hasBattery: true, percent: 50, acConnected: true });
  let quit = 0;
  const server = startServer(controller, () => {}, 0, { onQuit: () => quit++ });
  await new Promise((r) => server.once('listening', r));
  const port = server.address().port;
  server.close();

  // Listen again on the now-known port so the Host check matches.
  const real = startServer(controller, () => {}, port, { onQuit: () => quit++ });
  await new Promise((r) => real.once('listening', r));
  const base = `http://127.0.0.1:${port}`;
  const post = (p, body, headers = { 'Content-Type': 'application/json' }) => fetch(base + p, { method: 'POST', headers, body: JSON.stringify(body) });

  const status = await fetch(base + '/api/status').then((r) => r.json());
  assert.strictEqual(status.config.hasDeviceKey, true);
  assert.ok(!JSON.stringify(status).includes(KEY), 'device key must never be sent to the page');

  const page = await fetch(base + '/');
  assert.strictEqual(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);

  assert.strictEqual((await post('/api/config', { onBelow: 90, offAbove: 10 })).status, 400);
  assert.strictEqual((await post('/api/config', { ip: 'not-an-ip' })).status, 400);
  assert.strictEqual(config.load().onBelow, 15);

  const ok = await post('/api/config', { onBelow: 25, offAbove: 85 });
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(config.load().onBelow, 25);
  assert.strictEqual(config.load().deviceKey, KEY, 'saving levels must keep the key');

  // Requests a web page on another site could forge are refused.
  assert.strictEqual((await post('/api/config', {}, { 'Content-Type': 'text/plain' })).status, 415);
  const foreign = await new Promise((resolve) => {
    http.get({ host: '127.0.0.1', port, path: '/api/status', headers: { Host: 'evil.example' } }, (res) => resolve(res.statusCode));
  });
  assert.strictEqual(foreign, 403);

  assert.strictEqual((await fetch(base + '/nope')).status, 404);
  assert.strictEqual((await post('/api/quit', {})).status, 200);
  await new Promise((r) => setTimeout(r, 50));
  assert.strictEqual(quit, 1);
  await new Promise((r) => real.close(r));
});
