const { getBattery } = require('./battery');
const ewelink = require('./ewelink');
const { discover: lanDiscover } = require('./discover');

// Pure rule. Uses "charger connected" rather than "charging" because Windows
// reports "not charging" near full even while the charger is powered.
// Returns 'on', 'off' or null (leave the plug alone).
function decide(battery, cfg) {
  if (!battery || !battery.hasBattery || !Number.isFinite(battery.percent)) return null;
  if (battery.percent <= cfg.onBelow && !battery.acConnected) return 'on';
  if (battery.percent >= cfg.offAbove && battery.acConnected) return 'off';
  return null;
}

class Controller {
  constructor({ loadConfig, saveConfig, log, notify, discover = lanDiscover, readBattery = getBattery }) {
    this.loadConfig = loadConfig;
    this.saveConfig = saveConfig;
    this.log = log;
    this.notify = notify;
    this.discover = discover;
    this.readBattery = readBattery;
    this.state = { battery: null, lastAction: null, lastError: null, lastCheck: null };
    this.timer = null;
    this.stopped = false;
    this.busy = false;
  }

  // Detect DIY vs encrypted once per IP and remember it in the settings.
  async detect() {
    const cfg = this.loadConfig();
    if (!cfg.ip) throw new Error('Plug IP is not set');
    const res = await ewelink.probe(cfg.ip, cfg.port);
    if (!res.reachable) throw new Error(`Could not reach a plug at ${cfg.ip}: ${res.error}`);
    cfg.mode = res.mode;
    if (res.deviceId) cfg.deviceId = res.deviceId;
    this.saveConfig(cfg);
    this.log(`Detected plug at ${cfg.ip}: mode=${cfg.mode} deviceId=${cfg.deviceId || '(none)'} via ${res.via}`);
    return cfg;
  }

  // Routers hand out new addresses now and then. If the plug stopped
  // answering, look for the same device on the network and follow it.
  async relocate(cfg) {
    if (!cfg.deviceId) return null;
    const list = await this.discover(6000).catch(() => []);
    const dev = list.find((d) => d.deviceId === cfg.deviceId && d.ip && d.ip !== cfg.ip);
    if (!dev) return null;
    this.log(`Plug ${cfg.deviceId} moved from ${cfg.ip} to ${dev.ip}; settings updated`);
    const next = { ...this.loadConfig(), ip: dev.ip };
    this.saveConfig(next);
    return next;
  }

  async switchPlug(on, reason) {
    let cfg = this.loadConfig();
    if (!cfg.mode) cfg = await this.detect();
    try {
      await ewelink.setSwitch(cfg, on);
    } catch (e) {
      if (e.fatal) throw e; // the plug answered, or settings are incomplete: moving on will not help
      const moved = await this.relocate(cfg);
      if (!moved) throw e;
      await ewelink.setSwitch(moved, on);
    }
    this.state.lastAction = { action: on ? 'on' : 'off', at: new Date().toISOString(), reason };
    this.state.lastError = null;
    this.log(`Plug turned ${on ? 'ON' : 'OFF'} (${reason})`);
  }

  // One check. The rule is stateless, so if a command did not take effect
  // (charger state unchanged) it is simply sent again on the next check.
  async tick() {
    if (this.busy) return; // a slow check must not overlap the next one
    this.busy = true;
    try {
      const cfg = this.loadConfig();
      const battery = await this.readBattery();
      this.state.battery = battery;
      this.state.lastCheck = new Date().toISOString();
      if (!cfg.ip) return;
      const action = decide(battery, cfg);
      if (!action) return;
      try {
        await this.switchPlug(action === 'on', `battery ${battery.percent}%`);
      } catch (e) {
        this.state.lastError = { message: e.message, at: new Date().toISOString() };
        this.log(`ERROR turning plug ${action}: ${e.message}`);
        if (action === 'on') this.notify('Battery low and smart plug not responding', `Battery is at ${battery.percent}%. ${e.message}`);
      }
    } finally {
      this.busy = false;
    }
  }

  start() {
    this.stopped = false;
    const loop = async () => {
      try {
        await this.tick();
      } catch (e) {
        this.log(`ERROR in check: ${e.message}`);
      }
      if (this.stopped) return;
      let seconds = 30;
      try {
        seconds = this.loadConfig().pollSeconds;
      } catch {}
      this.timer = setTimeout(loop, seconds * 1000);
    };
    loop();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
  }
}

module.exports = { decide, Controller };
