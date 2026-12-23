// "Start with Windows": a tiny VBScript in the user's Startup folder that runs
// the app with no console window.
const fs = require('fs');
const path = require('path');

const supported = process.platform === 'win32' && !!process.env.APPDATA;
const launcher = supported
  ? path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'smart-charge-guard.vbs')
  : '';

function isEnabled() {
  return supported && fs.existsSync(launcher);
}

function setEnabled(on) {
  if (!supported) throw new Error('Start at sign-in is only available on Windows');
  if (!on) {
    fs.rmSync(launcher, { force: true });
    return;
  }
  const cli = path.join(__dirname, '..', 'bin', 'cli.js');
  const vbs = [
    'Set sh = CreateObject("WScript.Shell")',
    `sh.Run """${process.execPath}"" ""${cli}"" --foreground --no-open", 0, False`,
    '',
  ].join('\r\n');
  fs.writeFileSync(launcher, vbs, 'ascii');
}

module.exports = { supported, isEnabled, setEnabled };
