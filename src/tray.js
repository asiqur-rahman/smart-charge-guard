// Windows helper: one small hidden PowerShell process that
//   - shows the notification-area (tray) icon, with the battery level in its
//     tooltip and a menu to open the settings or quit, and
//   - reports the battery level to the app, read in-process from Windows.
// Because the helper stays running, the app never has to start a new process
// to read the battery. It removes its icon and exits when the app stops.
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

# Hand memory that is not in use back to Windows. PowerShell needs a lot to
# start but very little to idle.
function Trim-Memory {
  try {
    [System.GC]::Collect()
    $me = [System.Diagnostics.Process]::GetCurrentProcess()
    $me.MaxWorkingSet = [IntPtr](8MB)
  } catch {}
}

$script:last = ''
$script:ticks = 0
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 5000
$tick = {
  # Leave with the app, however it stopped.
  try { $null = [System.Diagnostics.Process]::GetProcessById($parent) } catch { Close-Tray; return }
  $p = [System.Windows.Forms.SystemInformation]::PowerStatus
  $has = 1
  if ($p.BatteryChargeStatus -band [System.Windows.Forms.BatteryChargeStatus]::NoSystemBattery) { $has = 0 }
  $pct = [int][math]::Round($p.BatteryLifePercent * 100)
  if ($pct -lt 0 -or $pct -gt 100) { $has = 0; $pct = 0 }
  $ac = 0
  if ($p.PowerLineStatus -eq [System.Windows.Forms.PowerLineStatus]::Online) { $ac = 1 }
  $line = 'battery ' + $has + ' ' + $pct + ' ' + $ac
  $script:ticks++
  # Once after start-up has settled, then every five minutes.
  if ($script:ticks -eq 6 -or $script:ticks % 60 -eq 0) { Trim-Memory }
  # Report on change, and every 15 s so the app knows the reading is fresh.
  if ($line -ne $script:last -or $script:ticks % 3 -eq 0) {
    [Console]::Out.WriteLine($line); [Console]::Out.Flush()
  }
  if ($line -ne $script:last) {
    $script:last = $line
    if ($has -eq 1) {
      $power = 'on battery'
      if ($ac -eq 1) { $power = 'charger connected' }
      $n.Text = 'Smart Charge Guard: ' + $pct + '%, ' + $power
    }
  }
}
$timer.add_Tick($tick)
$timer.Start()
& $tick  # first reading at once
[System.Windows.Forms.Application]::Run()
`;

// Returns the child process, or null where the helper is not available.
function startTray({ url, onQuit, onBattery, log }) {
  if (process.platform !== 'win32') return null;
  const child = runHidden(SCRIPT, { SCG_URL: url, SCG_PID: String(process.pid) }, ['ignore', 'pipe', 'pipe']);
  let buf = '';
  child.stdout.on('data', (d) => {
    buf += d;
    const lines = buf.split(/\r?\n/);
    buf = lines.pop();
    for (const line of lines) {
      if (line === 'quit') onQuit();
      const m = /^battery (\d) (\d+) (\d)$/.exec(line);
      if (m && onBattery) onBattery({ hasBattery: m[1] === '1', percent: Number(m[2]), acConnected: m[3] === '1' });
    }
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
