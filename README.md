# Smart Charge Guard

[![npm version](https://img.shields.io/npm/v/smart-charge-guard.svg)](https://www.npmjs.com/package/smart-charge-guard)
[![CI](https://github.com/asiqur-rahman/smart-charge-guard/actions/workflows/ci.yml/badge.svg)](https://github.com/asiqur-rahman/smart-charge-guard/actions/workflows/ci.yml)
[![node](https://img.shields.io/node/v/smart-charge-guard.svg)](https://nodejs.org)
[![license](https://img.shields.io/npm/l/smart-charge-guard.svg)](LICENSE)

Keep your laptop battery between two charge levels, automatically.

Smart Charge Guard watches the laptop's battery and switches a smart plug on the charger: **on** when the battery falls to a low level (default 15%), **off** when it reaches a high level (default 95%). It talks to the plug directly over your local network, so switching needs no cloud service and keeps working without internet.

## Contents

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Commands](#commands)
- [Device key](#device-key)
- [How it works](#how-it-works)
- [Supported plugs](#supported-plugs)
- [Configuration](#configuration)
- [Troubleshooting](#troubleshooting)
- [Security and privacy](#security-and-privacy)
- [Platform support](#platform-support)
- [Contributing](#contributing)
- [License](#license)

## Features

- **One command.** Install globally, run `smart-charge-guard`, and do everything else in the browser.
- **Runs in the background.** The app keeps working after you close the terminal.
- **Tray icon.** On Windows, an icon in the notification area shows the battery level; click it to open the settings page, or right-click to quit.
- **Local control.** Commands go straight to the plug over Wi-Fi.
- **Plug discovery.** Finds compatible plugs on your network, and follows the plug automatically if your router gives it a new address.
- **Low-battery alert.** If the plug cannot be reached while the battery is low, a desktop notification warns you (Windows).
- **Start at sign-in.** One checkbox makes it start with Windows.
- **Small footprint.** No desktop framework and two dependencies. On Windows it idles at roughly 70 MB of memory in total and a fraction of one percent of CPU.

## Requirements

- [Node.js](https://nodejs.org) 20 or newer
- A [supported smart plug](#supported-plugs) on the same Wi-Fi network as the laptop
- The laptop's charger plugged into that smart plug

## Installation

```sh
npm install -g smart-charge-guard
```

## Quick start

```sh
smart-charge-guard
```

The app starts in the background, shows its icon in the notification area (Windows), and opens the settings page at `http://127.0.0.1:4517`.

1. Press **Find plugs** and choose your plug, or type its IP address.
2. Set the two battery levels and press **Save settings**.
3. If the page reports that a device key is needed, complete the [device key](#device-key) step.
4. Press **Test ON** and **Test OFF** to confirm the plug responds.
5. Tick **Start automatically when I sign in to Windows** to keep it running after a restart.

To get back to the settings page later, click the tray icon or run `smart-charge-guard` again.

## Commands

| Command | What it does |
| --- | --- |
| `smart-charge-guard` | Start in the background and open the settings page. If already running, just open the page |
| `smart-charge-guard --no-open` | Start in the background without opening the browser |
| `smart-charge-guard --foreground` | Run in the current terminal and print the log; stop with Ctrl+C |
| `smart-charge-guard status` | Show whether it is running, the battery level and the last action |
| `smart-charge-guard stop` | Stop the background app |
| `smart-charge-guard --version` | Print the installed version |

## Device key

Only eWeLink plugs that are paired with the eWeLink mobile app need this step. They encrypt local commands, so Smart Charge Guard needs the plug's device key once. CozyLife plugs and Sonoff plugs in DIY mode skip it entirely, and the settings page tells you which kind you have.

1. Sign in at [dev.ewelink.cc](https://dev.ewelink.cc) and create an app. The free personal plan is sufficient.
2. Set the app's redirect URL to:

   ```
   http://127.0.0.1:4517/callback
   ```

3. On the settings page, open **Get the key from my eWeLink account**, enter the App ID and App Secret, and press **Sign in with eWeLink**.
4. Sign in on the eWeLink page that opens. You are returned to the settings page and the key is saved.

If you already know the device key, paste it under **I already have the key** instead.

## How it works

Every 30 seconds the app reads the battery level and whether the charger is supplying power, then applies one rule:

| Battery | Charger | Action |
| --- | --- | --- |
| At or below the low level | Not connected | Turn the plug **on** |
| At or above the high level | Connected | Turn the plug **off** |
| Anything else | Any | Do nothing |

The rule is stateless: if a command does not take effect, it is sent again at the next check. The gap between the two levels prevents the plug from toggling repeatedly.

## Supported plugs

| Plug type | Status |
| --- | --- |
| eWeLink / Sonoff single-channel plugs and switches, paired with the eWeLink app (encrypted LAN mode) | Supported, needs a device key |
| Sonoff devices in DIY mode | Supported, no key needed |
| CozyLife plugs and switches (local control on TCP port 5555) | Supported, no key needed |
| Multi-channel eWeLink devices | Not yet supported |
| Multi-gang CozyLife switches | All channels are switched together |
| Other brands | Planned |

The brand and protocol are detected automatically from the plug's address. Plug control is implemented from eWeLink's published LAN protocol and CozyLife's official Home Assistant integration, and covered by automated tests against simulated plugs. If your plug model behaves differently, please [open an issue](https://github.com/asiqur-rahman/smart-charge-guard/issues) with the model name.

## Configuration

Settings and the activity log are stored in `.smart-charge-guard` in your home folder.

| File | Contents |
| --- | --- |
| `config.json` | Plug address, battery levels and the device key |
| `app.log` | Every switch action and error, with timestamps. Rotated to `app.log.1` at about 1 MB |

Most settings are edited on the settings page. Two advanced options can be changed in `config.json` while the app is stopped:

| Key | Default | Meaning |
| --- | --- | --- |
| `pollSeconds` | `30` | How often the battery is checked (5 to 3600) |
| `uiPort` | `4517` | Port of the settings page. If you change it, update the redirect URL of your eWeLink app to match |

If `config.json` becomes unreadable, the app sets it aside as `config.damaged-<timestamp>.json` and starts with default settings.

## Troubleshooting

**The tray icon is not visible.** Windows hides new icons in the overflow area: click the `^` arrow next to the clock, then drag the green lightning icon onto the taskbar to keep it visible. Alternatively open Settings > Personalization > Taskbar > Other system tray icons and switch on the entry named "Windows PowerShell" (the icon is drawn by a small PowerShell helper, so Windows lists it under that name). `smart-charge-guard status` confirms whether the app is running.

**Find plugs shows nothing.** Check that the laptop and the plug are on the same Wi-Fi network and not separated by a guest network or client isolation. Firewalls that block mDNS (UDP port 5353, eWeLink) or UDP broadcasts (port 6095, CozyLife) also prevent discovery; typing the IP address still works.

**A CozyLife plug is not detected even by IP address.** The plug must accept local connections on TCP port 5555. Some CozyLife firmware versions do not offer local control; those plugs cannot be used.

**"Plug rejected the command (wrong device key?)".** The saved key does not belong to this plug. Repeat the [device key](#device-key) step. A plug that was removed from the eWeLink app and paired again gets a new key.

**Sign-in reports error 407.** The redirect URL registered at dev.ewelink.cc does not exactly match `http://127.0.0.1:4517/callback`.

**The plug's IP address changed.** The app looks for the plug on the network and updates the address by itself. If discovery is blocked on your network, reserve a fixed address for the plug in your router's DHCP settings.

**The plug turns on but the battery does not charge.** Confirm the charger is plugged into the smart plug. If your laptop has its own charge limit set below your "turn off" level, the battery never reaches that level and the plug stays on.

**Something else.** Run `smart-charge-guard --foreground` to watch the log live, or read `app.log`.

## Security and privacy

- The settings page listens on `127.0.0.1` only and rejects requests that do not come from the local page.
- eWeLink sign-in happens on eWeLink's own page. The app never receives your password, does not store the App Secret, and discards the login token after reading the key.
- The device key is stored unencrypted in `config.json` in your home folder and is never sent to the browser. Anyone with that key and access to your network can switch the plug, so keep the file private.
- The app contacts the internet only during the device key step. Everything else stays on your local network.
- Installing the package runs no install scripts.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Platform support

| | Windows | macOS | Linux |
| --- | --- | --- | --- |
| Battery monitoring and plug control | Yes | Expected to work, not yet verified | Expected to work, not yet verified |
| Tray icon, notifications, start at sign-in | Yes | No | No |

Developed on Windows 11. The automated tests run on Windows, macOS and Linux.

## Contributing

Bug reports, plug compatibility reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the development setup and [CHANGELOG.md](CHANGELOG.md) for release history.

## License

[MIT](LICENSE)
