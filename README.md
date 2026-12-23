# Smart Charge Guard

[![npm version](https://img.shields.io/npm/v/smart-charge-guard.svg)](https://www.npmjs.com/package/smart-charge-guard)
[![node](https://img.shields.io/node/v/smart-charge-guard.svg)](https://nodejs.org)
[![license](https://img.shields.io/npm/l/smart-charge-guard.svg)](LICENSE)

Keep your laptop battery between two charge levels, automatically.

Smart Charge Guard watches the laptop's battery and switches a smart plug on the charger: **on** when the battery falls to a low level (default 15%), **off** when it reaches a high level (default 95%). It talks to the plug directly over your local network, so switching needs no cloud service and keeps working without internet.

## Contents

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Device key](#device-key)
- [How it works](#how-it-works)
- [Supported plugs](#supported-plugs)
- [Configuration](#configuration)
- [Troubleshooting](#troubleshooting)
- [Security and privacy](#security-and-privacy)
- [Development](#development)
- [License](#license)

## Features

- **One command.** Install globally, run `smart-charge-guard`, and do everything else in the browser.
- **Local control.** Commands go straight to the plug over Wi-Fi.
- **Plug discovery.** Finds compatible plugs on your network; no need to look up the IP address.
- **Low-battery alert.** If the plug cannot be reached while the battery is low, a desktop notification warns you (Windows).
- **Start at sign-in.** One checkbox makes it run in the background after every restart (Windows).
- **Small footprint.** A single Node.js process with two dependencies and no desktop framework.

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

The app starts and opens its settings page at `http://127.0.0.1:4517`.

1. Press **Find plugs** and pick your plug, or type its IP address.
2. Set **Turn ON at** and **Turn OFF at**, then press **Save**.
3. If the page reports that a device key is needed, complete the [device key](#device-key) step.
4. Press **Test ON** and **Test OFF** to confirm the plug responds.
5. Tick **Start automatically when I sign in to Windows** to keep it running after a restart.

Running `smart-charge-guard` again while it is already running simply reopens the settings page. Use `smart-charge-guard --no-open` to start without opening the browser.

## Device key

Plugs that are paired with the eWeLink mobile app encrypt local commands. To control such a plug, Smart Charge Guard needs the plug's device key. This is a one-time step; plugs in Sonoff DIY mode skip it entirely, and the settings page tells you which kind you have.

1. Sign in at [dev.ewelink.cc](https://dev.ewelink.cc) and create an app. The free personal plan is sufficient.
2. Set the app's redirect URL to:

   ```
   http://127.0.0.1:4517/callback
   ```

3. On the settings page, open **Get it from my eWeLink account**, enter the App ID and App Secret, and press **Sign in with eWeLink**.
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
| Multi-channel eWeLink devices | Not yet supported |
| Other brands | Planned |

The project is structured so that further plug types can be added. Contributions are welcome.

## Configuration

Settings and the activity log are stored in `.smart-charge-guard` in your home folder.

| File | Contents |
| --- | --- |
| `config.json` | Plug address, battery levels and the device key |
| `app.log` | Every switch action and error, with timestamps |

Most settings are edited on the settings page. Two advanced options can be changed in `config.json` while the app is stopped:

| Key | Default | Meaning |
| --- | --- | --- |
| `pollSeconds` | `30` | How often the battery is checked (5 to 3600) |
| `uiPort` | `4517` | Port of the settings page. If you change it, update the redirect URL of your eWeLink app to match |

## Troubleshooting

**Find plugs shows nothing.** Check that the laptop and the plug are on the same Wi-Fi network and not separated by a guest network or client isolation. Firewalls that block mDNS (UDP port 5353) also prevent discovery; typing the IP address still works if the plug has been detected before.

**"Plug rejected the command (wrong device key?)".** The saved key does not belong to this plug. Repeat the [device key](#device-key) step. A plug that was removed from the eWeLink app and paired again gets a new key.

**Sign-in reports error 407.** The redirect URL registered at dev.ewelink.cc does not exactly match `http://127.0.0.1:4517/callback`.

**The plug's IP address changed.** Reserve a fixed address for the plug in your router's DHCP settings, or use **Find plugs** again.

**The plug turns on but the battery does not charge.** Confirm the charger is plugged into the smart plug and that no vendor charge limit is holding the battery below your "turn off" level. If the limit is lower than that level, the plug never switches off.

## Security and privacy

- The settings page listens on `127.0.0.1` only and rejects requests that do not come from the local page.
- eWeLink sign-in happens on eWeLink's own page. The app never receives your password, does not store the App Secret, and discards the login token after reading the key.
- The device key is stored in plain text in `config.json` in your home folder. Anyone with that key and access to your network can switch the plug, so keep the file private.
- The app contacts the internet only during the device key step. Everything else stays on your local network.

## Platform support

Developed and tested on Windows 11. Battery reading and plug control use cross-platform libraries and are expected to work on macOS and Linux, but have not been tested there. Desktop notifications and start at sign-in are currently Windows only.

## Development

```sh
git clone https://github.com/asiqur-rahman/smart-charge-guard.git
cd smart-charge-guard
npm install
node bin/cli.js
```

Run the tests:

```sh
npm test
```

To exercise the switching rule without waiting for the battery, set `FAKE_BATTERY` to a percentage before starting, and `FAKE_AC=1` to simulate a connected charger. `SMART_CHARGE_GUARD_HOME` points the app at a different settings folder.

Project layout:

| Path | Purpose |
| --- | --- |
| `bin/cli.js` | The `smart-charge-guard` command |
| `src/controller.js` | Switching rule and check loop |
| `src/ewelink.js`, `src/discover.js` | Plug control and network discovery |
| `src/oauth.js` | Device key retrieval |
| `src/server.js`, `public/index.html` | Settings page and its local API |
| `src/startup.js`, `src/notify.js` | Windows start at sign-in and notifications |

## License

[MIT](LICENSE)
