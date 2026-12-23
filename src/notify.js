const { spawn } = require('child_process');

const SCRIPT = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$n = New-Object System.Windows.Forms.NotifyIcon
$n.Icon = [System.Drawing.SystemIcons]::Warning
$n.Visible = $true
$n.ShowBalloonTip(10000, $env:EWL_TITLE, $env:EWL_BODY, 'Warning')
Start-Sleep -Seconds 10
$n.Dispose()
`;

let lastShown = 0;

// Windows notification, at most once every 10 minutes.
function notify(title, body) {
  if (process.platform !== 'win32') return;
  if (Date.now() - lastShown < 10 * 60 * 1000) return;
  lastShown = Date.now();
  const child = spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', SCRIPT], {
    env: { ...process.env, EWL_TITLE: title, EWL_BODY: body },
    stdio: 'ignore',
    windowsHide: true,
  });
  child.on('error', () => {});
  child.unref();
}

module.exports = { notify };
