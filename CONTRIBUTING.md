# Contributing

Thanks for your interest in improving Smart Charge Guard. Bug reports, plug compatibility reports and pull requests are all welcome.

## Reporting a problem

Open an [issue](https://github.com/asiqur-rahman/smart-charge-guard/issues) and include your operating system, Node.js version, plug model and the relevant lines of `app.log`. Never post `config.json`; it contains your device key.

To report a security problem, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Development setup

```sh
git clone https://github.com/asiqur-rahman/smart-charge-guard.git
cd smart-charge-guard
pnpm install
node bin/cli.js
```

npm works as well (`npm install`); the repository's lockfile is for pnpm.

Useful environment variables:

| Variable | Effect |
| --- | --- |
| `FAKE_BATTERY=14` | Pretend the battery is at 14% |
| `FAKE_AC=1` | Pretend the charger is connected |
| `SMART_CHARGE_GUARD_HOME=<folder>` | Use a separate settings folder, so your real settings are untouched |

## Tests

```sh
pnpm test
```

Tests use Node's built-in test runner and need no plug: plug requests are checked against a small fake HTTP server. Add or update tests for any change to the switching rule, the plug protocol or the sign-in flow.

## Pull requests

- Keep each pull request to one change.
- Match the existing style: plain CommonJS, no build step, and no new dependency unless it is clearly needed.
- Describe what you tested, including the plug model if the change touches plug control.

## Adding another plug brand

Each brand has its own module (`src/ewelink.js` with `src/discover.js`, and `src/cozylife.js`), and `src/plugs.js` chooses between them. A new brand needs the same three operations, registered in `src/plugs.js`: detect the plug at an address, switch it on or off, and optionally discover it on the network. `src/cozylife.js` is the simplest example to follow. Open an issue first to agree on the approach.
