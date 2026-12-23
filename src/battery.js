const si = require('systeminformation');

// For testing without waiting for a real discharge:
//   FAKE_BATTERY=14            -> 14%, charger not connected
//   FAKE_BATTERY=96 FAKE_AC=1  -> 96%, charger connected
async function getBattery() {
  if (process.env.FAKE_BATTERY) {
    return {
      hasBattery: true,
      percent: Number(process.env.FAKE_BATTERY),
      acConnected: process.env.FAKE_AC === '1',
      fake: true,
    };
  }
  const b = await si.battery();
  return {
    hasBattery: !!b.hasBattery,
    percent: b.percent,
    acConnected: !!b.acConnected,
  };
}

module.exports = { getBattery };
