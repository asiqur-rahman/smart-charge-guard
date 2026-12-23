# Security policy

## Supported versions

Security fixes are released for the latest published version.

## Reporting a vulnerability

Please do not open a public issue for security problems.

Report privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Include what you found, how to reproduce it, and the affected version.

You can expect an acknowledgement within a week. Once a fix is released, the report is credited in the changelog unless you prefer otherwise.

## Scope notes

- The settings page listens on `127.0.0.1` only and is intended for the local user.
- The device key is stored unencrypted in `config.json` in the user's home folder; protecting that file relies on the operating system's user account permissions.
