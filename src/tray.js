// Windows notification-area (tray) icon: shows that the app is running, with
// the battery level in its tooltip and a menu to open the settings or quit.
// It is a small hidden PowerShell process that removes itself when the app
// stops, so no icon is ever left behind.
const { runHidden } = require('./powershell');

const SCRIPT = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$url = $env:SCG_URL
$parent = [int]$env:SCG_PID

# Draw the icon: a green disc with a white lightning bolt.
$bmp = New-Object System.Drawing.Bitmap 32, 32
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::Transparent)
$green = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(47, 125, 79))
$g.FillEllipse($green, 1, 1, 30, 30)
$bolt = @(
  (New-Object System.Drawing.Point 18, 4), (New-Object System.Drawing.Point 9, 18),
  (New-Object System.Drawing.Point 15, 18), (New-Object System.Drawing.Point 13, 28),
  (New-Object System.Drawing.Point 23, 13), (New-Object System.Drawing.Point 17, 13)
)
$g.FillPolygon([System.Drawing.Brushes]::White, [System.Drawing.Point[]]$bolt)
$g.Dispose()

$n = New-Object System.Windows.Forms.NotifyIcon
$n.Icon = [System.Drawing.Icon]::FromHandle($bmp.GetHicon())
$n.Text = 'Smart Charge Guard'
$n.Visible = $true

function Close-Tray { $n.Visible = $false; $n.Dispose(); [System.Windows.Forms.Application]::Exit() }

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$open = $menu.Items.Add('Open settings')
$open.add_Click({ Start-Process $url })
$quit = $menu.Items.Add('Quit Smart Charge Guard')
$quit.add_Click({ [Console]::Out.WriteLine('quit'); [Console]::Out.Flush(); Close-Tray })
$n.ContextMenuStrip = $menu
$n.add_MouseClick({ param($s, $e) if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) { Start-Process $url } })

$script:ticks = 0
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 2000
$timer.add_Tick({
  # Leave with the app, however it stopped.
  if (-not (Get-Process -Id $parent -ErrorAction SilentlyContinue)) { Close-Tray; return }
  $script:ticks++
  if ($script:ticks % 5 -eq 1) {
    try {
      $s = Invoke-RestMethod -Uri ($url + '/api/status') -TimeoutSec 2
      if ($s.battery -and $s.battery.hasBattery) {
        $power = 'on battery'
        if ($s.battery.acConnected) { $power = 'charger connected' }
        $n.Text = 'Smart Charge Guard: ' + $s.battery.percent + '%, ' + $power
      }
    } catch {}
  }
})
$timer.Start()
[System.Windows.Forms.Application]::Run()
`;

// Returns the child process, or null where a tray icon is not available.
function startTray({ url, onQuit, log }) {
  if (process.platform !== 'win32') return null;
  const child = runHidden(SCRIPT, { SCG_URL: url, SCG_PID: String(process.pid) }, ['ignore', 'pipe', 'pipe']);
  child.stdout.on('data', (d) => {
    if (String(d).includes('quit')) onQuit();
  });
  let err = '';
  child.stderr.on('data', (d) => (err += d));
  child.on('exit', (code) => {
    if (code && err.trim()) log(`Tray icon stopped: ${err.trim().split('\n')[0]}`);
  });
  child.unref();
  return child;
}

module.exports = { startTray };
