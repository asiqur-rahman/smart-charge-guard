// Battery reading.
// On Windows the tray helper pushes readings to setLive(), which costs
// nothing per check. Everywhere else, or if the helper is not running, the
// `systeminformation` library is used; it is loaded only when first needed.
const LIVE_MAX_AGE_MS = 60 * 1000;

let live = null; // { reading, at }

function setLive(reading) {
  live = { reading, at: Date.now() };
}

// For testing without waiting for a real discharge:
//   FAKE_BATTERY=14            -> 14%, charger not connected
//   FAKE_BATTERY=96 FAKE_AC=1  -> 96%, charger connected
async function getBattery() {
  if (process.env.FAKE_BATTERY) {
    return { hasBattery: true, percent: Number(process.env.FAKE_BATTERY), acConnected: process.env.FAKE_AC === '1', fake: true };
  }
  if (live && Date.now() - live.at < LIVE_MAX_AGE_MS) return live.reading;
  const b = await require('systeminformation').battery();
  return { hasBattery: !!b.hasBattery, percent: b.percent, acConnected: !!b.acConnected };
}

module.exports = { getBattery, setLive };
