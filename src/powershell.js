const { spawn } = require('child_process');

// Run a PowerShell script with no window. The script is passed base64-encoded
// so quoting cannot break it; values go in through environment variables.
function runHidden(script, env = {}, stdio = 'ignore') {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded], {
    env: { ...process.env, ...env },
    stdio,
    windowsHide: true,
  });
  child.on('error', () => {});
  return child;
}

module.exports = { runHidden };
