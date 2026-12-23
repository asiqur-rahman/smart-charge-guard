const crypto = require('crypto');
const http = require('http');
const { findByIp } = require('./discover');

// --- encryption used by devices paired with the eWeLink app -----------------
// AES-128-CBC, key = MD5(deviceKey), random IV, everything base64.

function encrypt(data, deviceKey) {
  const key = crypto.createHash('md5').update(deviceKey).digest();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-128-cbc', key, iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return { iv: iv.toString('base64'), data: enc.toString('base64') };
}

function decrypt(dataB64, ivB64, deviceKey) {
  const key = crypto.createHash('md5').update(deviceKey).digest();
  const decipher = crypto.createDecipheriv('aes-128-cbc', key, Buffer.from(ivB64, 'base64'));
  const dec = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]);
  return JSON.parse(dec.toString('utf8'));
}

function buildPayload(cfg, data) {
  const base = { sequence: String(Date.now()), deviceid: cfg.deviceId || '' };
  if (cfg.mode === 'encrypted') {
    if (!cfg.deviceKey) throw new Error('This plug uses encrypted LAN mode: a device key is required (get it in the "Device key" section of the settings page)');
    if (!cfg.deviceId) throw new Error('Device ID is missing: run detection again');
    return { ...base, selfApikey: '123', encrypt: true, ...encrypt(data, cfg.deviceKey) };
  }
  return { ...base, data };
}

// --- HTTP -------------------------------------------------------------------

function postJson(ip, port, path, body, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const text = JSON.stringify(body);
    const req = http.request(
      {
        host: ip,
        port,
        path,
        method: 'POST',
        agent: false, // these devices do not like keep-alive
        timeout: timeoutMs,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text), Connection: 'close' },
      },
      (res) => {
        let buf = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (buf += c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(buf));
          } catch {
            reject(new Error(`Unexpected reply from ${ip}: ${buf.slice(0, 100)}`));
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error(`No reply from ${ip}:${port} (timeout)`)));
    req.on('error', reject);
    req.end(text);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function send(cfg, path, data, retries = 3) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    let payload;
    try {
      payload = buildPayload(cfg, data);
    } catch (e) {
      throw Object.assign(e, { fatal: true }); // incomplete settings: retrying cannot help
    }
    try {
      const reply = await postJson(cfg.ip, cfg.port || 8081, path, payload);
      if (reply.error !== 0) {
        const hint = cfg.mode === 'encrypted' ? ' (wrong device key?)' : '';
        throw Object.assign(new Error(`Plug rejected the command, error ${reply.error}${hint}`), { fatal: true });
      }
      return reply;
    } catch (e) {
      lastErr = e;
      if (e.fatal) break;
      await sleep(500 * (i + 1));
    }
  }
  throw lastErr;
}

function setSwitch(cfg, on) {
  if (!cfg.ip) throw new Error('Device IP is not set');
  return send(cfg, '/zeroconf/switch', { switch: on ? 'on' : 'off' });
}

// Work out how to talk to the device at `ip`:
// 1. mDNS record tells us device id and whether it encrypts.
// 2. If mDNS shows nothing, ask the device directly with a plain request:
//    a DIY device answers error 0, an encrypted one answers with an error.
async function probe(ip, port = 8081) {
  const dev = await findByIp(ip).catch(() => null);
  if (dev) return { reachable: true, deviceId: dev.deviceId, mode: dev.encrypted ? 'encrypted' : 'diy', via: 'mdns' };
  try {
    const reply = await postJson(ip, port, '/zeroconf/info', { sequence: String(Date.now()), deviceid: '', data: {} });
    return { reachable: true, deviceId: '', mode: reply.error === 0 ? 'diy' : 'encrypted', via: 'http' };
  } catch (e) {
    return { reachable: false, deviceId: '', mode: '', error: e.message };
  }
}

module.exports = { encrypt, decrypt, buildPayload, setSwitch, probe, postJson };
