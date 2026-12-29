# Contributing to Radium

Thanks for contributing. Keep changes focused, minimal, and easy to verify.

## Setup

- Node.js `>= 22.19.0`
- Install dependencies with `npm install`

## Checks

Before opening a pull request, run:

```powershell
npm run gui:build
npm test
```

## Workflow

1. Fork or branch from `main`.
2. Make targeted changes matching existing conventions.
3. Verify the build and tests pass.
4. Open a pull request describing what changed and why.

## Guidelines

- Keep `Accounts/`, `Data/`, `videos/`, and local binaries out of commits.
- Never include absolute personal paths in generated docs or code.
- Keep UI copy minimal and clean.
- Avoid unnecessary code comments; prefer clear naming and structure.

## Issues & Conduct

- Report bugs and feature requests through the GitHub issue forms.
- Follow the [Code of Conduct](CODE_OF_CONDUCT.md).
- Report security issues privately per [SECURITY.md](SECURITY.md).
