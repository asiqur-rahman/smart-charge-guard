// CozyLife plugs and switches: plain JSON lines over TCP port 5555 on the
// local network. No key or pairing is needed.
//   {"cmd":0,...}  device info      {"cmd":2,...}  read state
//   {"cmd":3,...}  set state        {"cmd":10,...} unsolicited state report
const dgram = require('dgram');
const net = require('net');
const os = require('os');

const TCP_PORT = 5555;
const UDP_PORT = 6095;
const CMD_INFO = 0;
const CMD_SET = 3;
const SWITCH_ATTR = '1'; // bitmask of channels: 0 = all off, 255 = all on

let counter = 0;
const nextSn = () => String(Date.now() * 10 + (counter++ % 10));

// Send one request and resolve with the reply that carries the same serial
// number, skipping any state reports the device pushes in between.
function request(ip, port, cmd, msg, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const sn = nextSn();
    const socket = net.connect({ host: ip, port });
    let buf = '';
    let settled = false;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      err ? reject(err) : resolve(value);
    };
    socket.setTimeout(timeoutMs, () => finish(new Error(`No reply from ${ip}:${port} (timeout)`)));
    socket.on('error', (e) => finish(e));
    socket.on('close', () => finish(new Error(`${ip}:${port} closed the connection`)));
    socket.on('connect', () => socket.write(JSON.stringify({ cmd, pv: 0, sn, msg }) + '\r\n'));
    socket.on('data', (chunk) => {
      buf += chunk;
      if (buf.length > 65536) return finish(new Error(`Unexpected reply from ${ip}`));
      const lines = buf.split('\r\n');
      buf = lines.pop();
      for (const line of lines) {
        let reply;
        try {
          reply = JSON.parse(line);
        } catch {
          continue;
        }
        if (reply.sn === sn && reply.cmd === cmd) return finish(null, reply);
      }
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function setSwitch(cfg, on, retries = 3) {
  if (!cfg.ip) throw Object.assign(new Error('Plug IP is not set'), { fatal: true });
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      const reply = await request(cfg.ip, cfg.port || TCP_PORT, CMD_SET, { attr: [Number(SWITCH_ATTR)], data: { [SWITCH_ATTR]: on ? 255 : 0 } });
      if (reply.res !== 0) throw Object.assign(new Error(`Plug rejected the command, result ${reply.res}`), { fatal: true });
      return reply;
    } catch (e) {
      lastErr = e;
      if (e.fatal) break;
      await sleep(500 * (i + 1));
    }
  }
  throw lastErr;
}

// Is there a CozyLife device at this address?
async function probe(ip, port = TCP_PORT, timeoutMs = 2000) {
  try {
    const reply = await request(ip, port, CMD_INFO, {}, timeoutMs);
    const msg = reply.msg || {};
    if (!msg.did) return { reachable: false, error: 'not a CozyLife device' };
    return { reachable: true, deviceId: msg.did, mode: 'cozylife', port, via: 'tcp' };
  } catch (e) {
    return { reachable: false, error: e.message };
  }
}

function broadcastAddresses() {
  const out = new Set(['255.255.255.255']);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      const ip = i.address.split('.').map(Number);
      const mask = i.netmask.split('.').map(Number);
      out.add(ip.map((b, n) => (b | (~mask[n] & 255))).join('.'));
    }
  }
  return [...out].map((address) => [address, UDP_PORT]);
}

// Ask every CozyLife device on the LAN to identify itself (UDP broadcast,
// repeated because single datagrams are easily lost).
// Resolves with [{ deviceId, ip, type }].
function discover(timeoutMs = 2500, targets = broadcastAddresses()) {
  return new Promise((resolve) => {
    const found = new Map();
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const timers = [];
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      try {
        socket.close();
      } catch {}
      resolve([...found.values()]);
    };
    socket.on('error', finish);
    socket.on('message', (data, from) => {
      try {
        const reply = JSON.parse(String(data));
        const msg = reply.msg || {};
        if (reply.cmd !== CMD_INFO || !msg.did) return;
        found.set(msg.did, { deviceId: msg.did, ip: from.address, type: msg.dtp === '01' ? 'light' : 'switch', model: msg.pid || '' });
      } catch {}
    });
    socket.bind(0, () => {
      try {
        socket.setBroadcast(true);
      } catch {}
      const ask = () => {
        const payload = Buffer.from(JSON.stringify({ cmd: CMD_INFO, pv: 0, sn: nextSn(), msg: {} }));
        for (const [address, port] of targets) socket.send(payload, port, address, () => {});
      };
      for (const delay of [0, 300, 700, 1400]) timers.push(setTimeout(ask, delay));
      timers.push(setTimeout(finish, timeoutMs));
    });
  });
}

module.exports = { setSwitch, probe, discover, request, TCP_PORT, UDP_PORT };
