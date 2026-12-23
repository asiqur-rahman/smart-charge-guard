const path = require('path');
const { spawn } = require('child_process');
const config = require('./config');
const battery = require('./battery');
const { Controller } = require('./controller');
const { log } = require('./logger');
const { notify } = require('./notify');
const { startServer } = require('./server');
const { startTray } = require('./tray');

const CLI = path.join(__dirname, '..', 'bin', 'cli.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function pageUrl() {
  return `http://127.0.0.1:${config.load().uiPort}`;
}

function openBrowser(url) {
  const [cmd, args] =
    process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true })
    .on('error', () => {})
    .unref();
}

async function getStatus() {
  try {
    const res = await fetch(pageUrl() + '/api/status', { signal: AbortSignal.timeout(1500) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function isRunning() {
  return (await getStatus()) !== null;
}

// Run the app in this process until it is stopped.
async function runForeground({ open = true } = {}) {
  const cfg = config.load();
  const url = pageUrl();

  const controller = new Controller({ loadConfig: config.load, saveConfig: config.save, log, notify });
  let stopping = false;
  let server;
  const shutdown = (reason) => {
    if (stopping) return;
    stopping = true;
    log(`Stopping (${reason})`);
    controller.stop();
    if (server) server.close();
    setTimeout(() => process.exit(0), 250); // the tray icon removes itself when this process ends
  };

  server = startServer(controller, log, cfg.uiPort, { onQuit: () => shutdown('requested') });
  await new Promise((resolve, reject) => {
    server.once('error', (e) => reject(new Error(`Could not open port ${cfg.uiPort}: ${e.message}`)));
    server.once('listening', resolve);
  });

  process.on('SIGINT', () => shutdown('interrupted'));
  process.on('SIGTERM', () => shutdown('terminated'));
  // A background app should survive an unexpected error: record it and carry on.
  process.on('uncaughtException', (e) => log(`ERROR (unexpected): ${e.stack || e.message}`));
  process.on('unhandledRejection', (e) => log(`ERROR (unexpected): ${(e && (e.stack || e.message)) || e}`));

  log(`Started. Settings page: ${url}`);
  log(`Plug ${cfg.ip || '(not set yet)'}: ON at <=${cfg.onBelow}%, OFF at >=${cfg.offAbove}%, checking every ${cfg.pollSeconds}s`);
  // The helper reports the battery within a few seconds; starting the checks
  // just after it avoids one slow fallback reading at startup.
  const tray = startTray({ url, log, onQuit: () => shutdown('quit from tray icon'), onBattery: battery.setLive });
  setTimeout(() => controller.start(), tray ? 4000 : 0);
  if (open) openBrowser(url);
}

// Start the app as a background process that keeps running after the
// terminal is closed. Resolves true once it answers.
async function startBackground() {
  spawn(process.execPath, [CLI, '--foreground', '--no-open'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    if (await isRunning()) return true;
  }
  return false;
}

async function stop() {
  if (!(await isRunning())) return false;
  await fetch(pageUrl() + '/api/quit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {});
  for (let i = 0; i < 20; i++) {
    await sleep(250);
    if (!(await isRunning())) return true;
  }
  throw new Error('The app did not stop');
}

module.exports = { runForeground, startBackground, stop, isRunning, getStatus, openBrowser, pageUrl };
