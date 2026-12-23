const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const config = require('./config');
const { Controller } = require('./controller');
const { notify } = require('./notify');
const { startServer } = require('./server');

function log(msg) {
  const line = `${new Date().toISOString()} ${msg}`;
  console.log(line);
  fs.mkdirSync(config.DIR, { recursive: true });
  fs.appendFile(path.join(config.DIR, 'app.log'), line + '\n', () => {});
}

function openBrowser(url) {
  const [cmd, args] =
    process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true })
    .on('error', () => {})
    .unref();
}

async function alreadyRunning(url) {
  try {
    const res = await fetch(url + '/api/status', { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

async function run({ open = true } = {}) {
  const cfg = config.load();
  const url = `http://127.0.0.1:${cfg.uiPort}`;

  if (await alreadyRunning(url)) {
    console.log(`Already running. Settings page: ${url}`);
    if (open) openBrowser(url);
    return;
  }

  const controller = new Controller({ loadConfig: config.load, saveConfig: config.save, log, notify });
  const server = startServer(controller, log, cfg.uiPort);
  await new Promise((resolve, reject) => {
    server.once('error', (e) => reject(new Error(`Could not open port ${cfg.uiPort}: ${e.message}`)));
    server.once('listening', resolve);
  });

  log(`Started. Settings page: ${url}`);
  log(`Plug ${cfg.ip || '(not set yet)'}: ON at <=${cfg.onBelow}%, OFF at >=${cfg.offAbove}%, checking every ${cfg.pollSeconds}s`);
  controller.start();
  if (open) openBrowser(url);
}

module.exports = { run };
