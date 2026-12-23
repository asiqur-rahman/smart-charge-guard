const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

// Settings and logs live in the user's home folder so they survive package
// updates and work when installed globally.
const DIR = process.env.SMART_CHARGE_GUARD_HOME || path.join(os.homedir(), '.smart-charge-guard');
const FILE = path.join(DIR, 'config.json');

const DEFAULTS = {
  ip: '',
  port: 8081,
  onBelow: 15,
  offAbove: 95,
  pollSeconds: 30,
  deviceId: '',
  deviceKey: '',
  mode: '', // '' = not detected yet, 'diy' = plain JSON, 'encrypted' = needs deviceKey
  uiPort: 4517,
};

function load() {
  try {
    return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) };
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    return { ...DEFAULTS };
  }
}

function isInt(n, min, max) {
  return Number.isInteger(n) && n >= min && n <= max;
}

function validate(cfg) {
  if (cfg.ip !== '' && !net.isIPv4(cfg.ip)) throw new Error('Plug IP must be an address like 192.168.1.50');
  if (!isInt(cfg.onBelow, 1, 100)) throw new Error('"Turn on at" must be a whole number from 1 to 100');
  if (!isInt(cfg.offAbove, 1, 100)) throw new Error('"Turn off at" must be a whole number from 1 to 100');
  if (cfg.onBelow >= cfg.offAbove) throw new Error('"Turn on at" must be lower than "Turn off at"');
  if (!isInt(cfg.pollSeconds, 5, 3600)) throw new Error('Check interval must be 5 to 3600 seconds');
  if (!['', 'diy', 'encrypted'].includes(cfg.mode)) throw new Error('Unknown mode');
  return cfg;
}

function save(cfg) {
  validate(cfg);
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(cfg, null, 2) + '\n');
  return cfg;
}

module.exports = { load, save, validate, DEFAULTS, FILE, DIR };
