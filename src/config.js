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
  mode: '', // '' = not detected yet; eWeLink: 'diy' or 'encrypted' (needs deviceKey); 'cozylife'
  uiPort: 4517,
};

// A damaged settings file must not stop the app: it is set aside and the
// defaults are used, so the settings page can be used to set things up again.
function load() {
  let text;
  try {
    text = fs.readFileSync(FILE, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return { ...DEFAULTS };
    throw e;
  }
  try {
    return validate({ ...DEFAULTS, ...JSON.parse(text) });
  } catch {
    try {
      fs.renameSync(FILE, path.join(DIR, `config.damaged-${Date.now()}.json`));
    } catch {}
    return { ...DEFAULTS };
  }
}

function isInt(n, min, max) {
  return Number.isInteger(n) && n >= min && n <= max;
}

function validate(cfg) {
  if (typeof cfg.ip !== 'string' || (cfg.ip !== '' && !net.isIPv4(cfg.ip))) throw new Error('Plug IP must be an address like 192.168.1.50');
  if (!isInt(cfg.port, 1, 65535)) throw new Error('Plug port must be 1 to 65535');
  if (!isInt(cfg.uiPort, 1024, 65535)) throw new Error('Settings page port must be 1024 to 65535');
  if (!isInt(cfg.onBelow, 1, 100)) throw new Error('"Turn on at" must be a whole number from 1 to 100');
  if (!isInt(cfg.offAbove, 1, 100)) throw new Error('"Turn off at" must be a whole number from 1 to 100');
  if (cfg.onBelow >= cfg.offAbove) throw new Error('"Turn on at" must be lower than "Turn off at"');
  if (!isInt(cfg.pollSeconds, 5, 3600)) throw new Error('Check interval must be 5 to 3600 seconds');
  if (!['', 'diy', 'encrypted', 'cozylife'].includes(cfg.mode)) throw new Error('Unknown mode');
  if (typeof cfg.deviceId !== 'string' || typeof cfg.deviceKey !== 'string') throw new Error('Device ID and key must be text');
  return cfg;
}

// Write to a temporary file and rename it, so a crash or power loss while
// saving can never leave a half-written settings file.
function save(cfg) {
  validate(cfg);
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, FILE);
  return cfg;
}

module.exports = { load, save, validate, DEFAULTS, FILE, DIR };
