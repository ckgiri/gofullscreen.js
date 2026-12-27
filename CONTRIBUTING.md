# Contributing to gofullscreen.js

`npm install`, then `npm run check` for lint, formatting, types, tests and package checks.

`npm run test:browser` tests three browsers. Run `npx playwright-core install chromium firefox webkit` once before.

- `src/native.ts` calls the browser, `src/window.ts` covers the window, and `src/index.ts` chooses between them.
- `src/screenfull.ts` is the replacement for `screenfull`.
- `npm run demo` serves an example page.

A release needs a new version in `package.json`, a section in `CHANGELOG.md`, and a tag such as `v1.0.1`. The release workflow publishes to npm.
