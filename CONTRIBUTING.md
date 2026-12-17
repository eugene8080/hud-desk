# Contributing to HUD Desk

Thanks for helping. Issues and pull requests are both welcome.

## Issues

Use the issue forms (bug report or feature request). For a bug, say which phone, which HUD Desk version (Settings
shows it) and whether the PC bridge is connected.

## Pull requests

1. Fork the repository and make a branch from `main`.
2. Keep one change per pull request. Say what it changes and how you checked it.
3. Run the checks before you open it:
   - `npm ci` and `npm ci --prefix app`
   - `npx --prefix app tsc -p app --noEmit`
   - `node --test tests/*.test.mjs`
   - `npm --prefix app run build`
4. Add or update tests for what you change. The CI runs the same checks on every pull request.

The maintainer reviews every pull request before it is merged. Changes to `bridge/` (it runs on the user's PC with
access to their mail and chats), to `package.json` dependencies or scripts, and to `.github/workflows/` get the most
careful review; explain why they are needed.

## Rules for this public repository

- No personal data in tracked files: no PC or network names, IP addresses, mail addresses, local user paths, keys,
  tokens or pairing codes. Tests and fixtures use invented people and `example.com` / `example.org` addresses.
- Sign-up and partner links (for example `FMP_SIGNUP_URL` in `app/src/markets-fmp.ts`) are set by the maintainer.
  A pull request should not change them.
- Some premium HUD styles are not part of this repository. HUD Desk builds and passes its tests without them; you do
  not need them to contribute.

## Licence

HUD Desk is under the MIT licence (`LICENSE`). By opening a pull request you agree that your contribution is
licensed under the same MIT terms. You are free to fork HUD Desk and keep a private version with your own changes.
