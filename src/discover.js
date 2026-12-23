
// Browse the LAN for eWeLink devices (mDNS service type _ewelink._tcp).
// Plugs do not answer every query, so the question is repeated every second.
// Resolves with [{ deviceId, ip, port, encrypted, type, txt }]; stops early
// once the device at `untilIp` has been seen.
function discover(timeoutMs = 8000, untilIp = null) {
  const { Bonjour } = require('bonjour-service'); // loaded on first search only
  return new Promise((resolve) => {
    const bonjour = new Bonjour();
    const found = new Map();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearInterval(again);
      clearTimeout(timer);
      browser.stop();
      bonjour.destroy();
      resolve([...found.values()]);
    };
    const browser = bonjour.find({ type: 'ewelink' }, (svc) => {
      const txt = svc.txt || {};
      const ip = (svc.addresses || []).find((a) => /^\d+\.\d+\.\d+\.\d+$/.test(a)) || svc.referer?.address || '';
      const deviceId = txt.id || String(svc.name || '').replace(/^eWeLink_/i, '');
      found.set(deviceId, {
        deviceId,
        ip,
        port: svc.port || 8081,
        encrypted: txt.encrypt === true || txt.encrypt === 'true',
        type: txt.type || '',
        txt,
      });
      if (untilIp && ip === untilIp) finish();
    });
    const again = setInterval(() => browser.update(), 1000);
    const timer = setTimeout(finish, timeoutMs);
  });
}

async function findByIp(ip, timeoutMs) {
  const list = await discover(timeoutMs, ip);
  return list.find((d) => d.ip === ip) || null;
}

module.exports = { discover, findByIp };
