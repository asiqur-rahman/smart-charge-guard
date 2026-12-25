# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [1.3.1] - 2026-12-25

### Added

- Short command name `scg`. The full name `smart-charge-guard` still works.

## [1.3.0] - 2026-12-23

### Changed

- Redesigned settings page: battery ring with the on and off levels marked, a plain-language status headline, and refreshed cards, buttons and toggles in dark and light themes.
- Much lower resource use on Windows. The battery level is now read by the tray helper instead of starting a new process every check, the helper returns unused memory to Windows (about 20 MB instead of about 180 MB), and libraries are loaded only when needed.
- The settings page stops polling while its browser tab is in the background.

## [1.2.0] - 2026-12-23

### Added

- Support for CozyLife plugs and switches: detection by IP address, network discovery and on/off control. No device key is needed.
- "Find plugs" lists eWeLink and CozyLife devices together.

## [1.1.0] - 2026-12-23

### Added

- The app now runs in the background and keeps working after the terminal is closed.
- Tray icon on Windows showing the battery level, with a menu to open the settings page or quit.
- `status`, `stop`, `--foreground` and `--version` commands.
- The app follows the plug automatically when its IP address changes.
- "Stop the app" link on the settings page.
- Contributing guide, security policy, issue templates and automated tests on Windows, Linux and macOS.

### Changed

- Redesigned settings page with a battery gauge and clearer status.
- Settings are written atomically, and a damaged settings file no longer prevents the app from starting.
- The log file is rotated at about 1 MB.
- Unexpected errors are logged instead of stopping the app.
- Stricter response headers on the settings page.

## [1.0.0] - 2026-12-23

### Added

- `smart-charge-guard` command that starts the app and opens a local settings page.
- Automatic switching of a smart plug between a low and a high battery level.
- Discovery of eWeLink / Sonoff plugs on the local network.
- Support for plugs paired with the eWeLink app (encrypted LAN mode) and Sonoff DIY mode.
- Device key retrieval through eWeLink sign-in.
- Low-battery notification and start at sign-in on Windows.

[1.3.1]: https://github.com/asiqur-rahman/smart-charge-guard/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/asiqur-rahman/smart-charge-guard/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/asiqur-rahman/smart-charge-guard/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/asiqur-rahman/smart-charge-guard/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/asiqur-rahman/smart-charge-guard/releases/tag/v1.0.0
