const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Must be set before the module is loaded.
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'scg-config-'));
process.env.SMART_CHARGE_GUARD_HOME = home;
const config = require('../src/config');

test.after(() => fs.rmSync(home, { recursive: true, force: true }));

test('defaults are returned when nothing is saved yet', () => {
  assert.deepStrictEqual(config.load(), config.DEFAULTS);
});

test('saved settings are read back and no temporary file is left', () => {
  config.save({ ...config.DEFAULTS, ip: '192.168.1.50', onBelow: 20, offAbove: 80 });
  const cfg = config.load();
  assert.strictEqual(cfg.ip, '192.168.1.50');
  assert.strictEqual(cfg.onBelow, 20);
  assert.deepStrictEqual(fs.readdirSync(home), ['config.json']);
});

test('invalid settings are refused and the saved file is untouched', () => {
  assert.throws(() => config.save({ ...config.DEFAULTS, onBelow: 90, offAbove: 10 }));
  assert.strictEqual(config.load().onBelow, 20);
});

test('a damaged settings file is set aside instead of crashing', () => {
  fs.writeFileSync(config.FILE, '{ "ip": "192.168.1.50", "onBel');
  assert.deepStrictEqual(config.load(), config.DEFAULTS);
  assert.ok(fs.readdirSync(home).some((f) => f.startsWith('config.damaged-')));
});

test('a settings file with impossible values is also set aside', () => {
  fs.writeFileSync(config.FILE, JSON.stringify({ onBelow: 'abc', pollSeconds: 0 }));
  assert.deepStrictEqual(config.load(), config.DEFAULTS);
});
