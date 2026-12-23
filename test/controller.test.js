const test = require('node:test');
const assert = require('node:assert');
const { decide } = require('../src/controller');
const { validate, DEFAULTS } = require('../src/config');

const cfg = { onBelow: 15, offAbove: 95 };
const bat = (percent, acConnected) => ({ hasBattery: true, percent, acConnected });

test('turns on at or below the low level when charger is off', () => {
  assert.strictEqual(decide(bat(14, false), cfg), 'on');
  assert.strictEqual(decide(bat(15, false), cfg), 'on');
  assert.strictEqual(decide(bat(16, false), cfg), null);
});

test('does not resend on while already powered', () => {
  assert.strictEqual(decide(bat(10, true), cfg), null);
});

test('turns off at or above the high level when charger is on', () => {
  assert.strictEqual(decide(bat(95, true), cfg), 'off');
  assert.strictEqual(decide(bat(100, true), cfg), 'off');
  assert.strictEqual(decide(bat(94, true), cfg), null);
});

test('does not resend off while already unpowered', () => {
  assert.strictEqual(decide(bat(97, false), cfg), null);
});

test('leaves the plug alone in between', () => {
  assert.strictEqual(decide(bat(50, true), cfg), null);
  assert.strictEqual(decide(bat(50, false), cfg), null);
});

test('does nothing on a machine without a battery', () => {
  assert.strictEqual(decide({ hasBattery: false, percent: 0, acConnected: true }, cfg), null);
});

test('config validation', () => {
  assert.ok(validate({ ...DEFAULTS, ip: '192.168.1.50' }));
  assert.throws(() => validate({ ...DEFAULTS, ip: 'not-an-ip' }));
  assert.throws(() => validate({ ...DEFAULTS, onBelow: 95, offAbove: 15 }));
  assert.throws(() => validate({ ...DEFAULTS, onBelow: 0 }));
  assert.throws(() => validate({ ...DEFAULTS, offAbove: 101 }));
});
