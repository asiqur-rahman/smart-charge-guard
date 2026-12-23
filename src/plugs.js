// One entry point for every supported plug brand. The saved `mode` says which
// protocol a plug speaks: 'diy' and 'encrypted' are eWeLink, 'cozylife' is
// CozyLife.
const cozylife = require('./cozylife');
const ewelink = require('./ewelink');
const ewelinkDiscover = require('./discover');

const EWELINK_PORT = 8081;

function setSwitch(cfg, on) {
  return cfg.mode === 'cozylife' ? cozylife.setSwitch(cfg, on) : ewelink.setSwitch(cfg, on);
}

// Work out what kind of plug is at `ip`. CozyLife is asked first because it
// answers (or refuses) at once, while eWeLink detection waits on mDNS.
async function probe(ip) {
  const cozy = await cozylife.probe(ip);
  if (cozy.reachable) return cozy;
  const ewe = await ewelink.probe(ip, EWELINK_PORT);
  if (ewe.reachable) return { ...ewe, port: EWELINK_PORT };
  return { reachable: false, error: ewe.error || cozy.error };
}

// Every supported plug on the network:
// [{ brand, ip, deviceId, type, needsKey }]
async function discover(timeoutMs = 6000) {
  const [ewe, cozy] = await Promise.all([
    ewelinkDiscover.discover(timeoutMs).catch(() => []),
    cozylife.discover(Math.min(timeoutMs, 2500)).catch(() => []),
  ]);
  return [
    ...ewe.map((d) => ({ brand: 'eWeLink', ip: d.ip, deviceId: d.deviceId, type: d.type || 'device', needsKey: d.encrypted })),
    ...cozy.map((d) => ({ brand: 'CozyLife', ip: d.ip, deviceId: d.deviceId, type: d.type, needsKey: false })),
  ];
}

module.exports = { setSwitch, probe, discover };
