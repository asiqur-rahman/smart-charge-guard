const { getBattery } = require('./battery');
const ewelink = require('./ewelink');

// Pure rule. Uses "charger connected" rather than "charging" because Windows
// reports "not charging" near full even while the charger is powered.
// Returns 'on', 'off' or null (leave the plug alone).
function decide(battery, cfg) {
  if (!battery.hasBattery || typeof battery.percent !== 'number') return null;
  if (battery.percent <= cfg.onBelow && !battery.acConnected) return 'on';
  if (battery.percent >= cfg.offAbove && battery.acConnected) return 'off';
  return null;
}

class Controller {
  constructor({ loadConfig, saveConfig, log, notify }) {
    this.loadConfig = loadConfig;
    this.saveConfig = saveConfig;
    this.log = log;
    this.notify = notify;
    this.state = { battery: null, lastAction: null, lastError: null, lastCheck: null };
    this.timer = null;
  }

  // Detect DIY vs encrypted once per IP and remember it in config.json.
  async detect() {
    const cfg = this.loadConfig();
    if (!cfg.ip) throw new Error('Device IP is not set');
    const res = await ewelink.probe(cfg.ip, cfg.port);
    if (!res.reachable) throw new Error(`Could not reach a plug at ${cfg.ip}: ${res.error}`);
    cfg.mode = res.mode;
    if (res.deviceId) cfg.deviceId = res.deviceId;
    this.saveConfig(cfg);
    this.log(`Detected plug at ${cfg.ip}: mode=${cfg.mode} deviceId=${cfg.deviceId || '(none)'} via ${res.via}`);
    return cfg;
  }

  async switchPlug(on, reason) {
    let cfg = this.loadConfig();
    if (!cfg.mode) cfg = await this.detect();
    await ewelink.setSwitch(cfg, on);
    this.state.lastAction = { action: on ? 'on' : 'off', at: new Date().toISOString(), reason };
    this.state.lastError = null;
    this.log(`Plug turned ${on ? 'ON' : 'OFF'} (${reason})`);
  }

  // One check. The rule is stateless, so if a command did not take effect
  // (charger state unchanged) it is simply sent again on the next check.
  async tick() {
    const cfg = this.loadConfig();
    const battery = await getBattery();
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
  }

  start() {
    const loop = async () => {
      try {
        await this.tick();
      } catch (e) {
        this.log(`ERROR in check: ${e.message}`);
      }
      this.timer = setTimeout(loop, this.loadConfig().pollSeconds * 1000);
    };
    loop();
  }

  stop() {
    clearTimeout(this.timer);
  }
}

module.exports = { decide, Controller };
