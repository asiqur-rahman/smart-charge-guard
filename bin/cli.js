#!/usr/bin/env node
const app = require('../src/index');
const { version } = require('../package.json');
const logFile = require('../src/logger').FILE;

const HELP = `smart-charge-guard ${version}
Keep your laptop battery between two charge levels with a smart plug.

Usage:
  smart-charge-guard               start in the background and open the settings page
  smart-charge-guard --no-open     start in the background without opening the browser
  smart-charge-guard --foreground  run in this terminal (Ctrl+C to stop)
  smart-charge-guard status        show whether it is running and the battery level
  smart-charge-guard stop          stop the background app
  smart-charge-guard --version

Plug address, battery levels, device key and start at sign-in are all set on
the settings page.`;

async function main() {
  const args = process.argv.slice(2);
  const has = (...names) => names.some((n) => args.includes(n));
  const open = !has('--no-open');

  if (has('--help', '-h')) return console.log(HELP);
  if (has('--version', '-v')) return console.log(version);

  if (args[0] === 'stop') {
    return console.log((await app.stop()) ? 'Stopped.' : 'Smart Charge Guard is not running.');
  }

  if (args[0] === 'status') {
    const s = await app.getStatus();
    if (!s) return console.log('Smart Charge Guard is not running.');
    const b = s.battery;
    console.log(`Running. Settings page: ${app.pageUrl()}`);
    if (b && b.hasBattery) console.log(`Battery: ${b.percent}%, ${b.acConnected ? 'charger connected' : 'on battery'}`);
    console.log(`Plug: ${s.config.ip || 'not set'}  (on at ${s.config.onBelow}%, off at ${s.config.offAbove}%)`);
    if (s.lastAction) console.log(`Last action: turned ${s.lastAction.action} at ${new Date(s.lastAction.at).toLocaleString()}`);
    if (s.lastError) console.log(`Last error: ${s.lastError.message}`);
    return;
  }

  if (args[0] && !args[0].startsWith('-')) {
    console.error(`Unknown command "${args[0]}".\n\n${HELP}`);
    process.exitCode = 1;
    return;
  }

  if (await app.isRunning()) {
    console.log(`Smart Charge Guard is already running. Settings page: ${app.pageUrl()}`);
    if (open) app.openBrowser(app.pageUrl());
    return;
  }

  if (has('--foreground')) return app.runForeground({ open });

  if (!(await app.startBackground())) {
    throw new Error(`The app did not start. See ${logFile}, or run "smart-charge-guard --foreground" to see the error.`);
  }
  console.log(`Smart Charge Guard is running in the background. Settings page: ${app.pageUrl()}`);
  if (process.platform === 'win32') console.log('Look for its icon in the notification area (system tray).');
  console.log('Stop it with: smart-charge-guard stop');
  if (open) app.openBrowser(app.pageUrl());
}

main().catch((e) => {
  console.error('Error:', e.message);
  process.exit(1);
});
