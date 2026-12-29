# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `2.x` | Yes |
| `< 2.0` | No |

## Architecture Note

Radium runs a local HTTP server bound to `127.0.0.1:47821` with origin checks, path boundary validation, symlink chain checks, and `scrypt` password hashing for locked accounts.

## Reporting a Vulnerability

Do not open public issues for security vulnerabilities.

Report privately via one of:

- GitHub Security Advisories: https://github.com/ferrofy/Radium/security/advisories/new
- Email: `team.ferrofy@gmail.com`

Include steps to reproduce, affected version, and impact. Expect an initial response within 7 days.
