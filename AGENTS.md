# Agent guide

## Purpose

`sr-just-nu` archives `Just nu:` headlines from Sveriges Radio. The GitHub Actions workflow collects new headlines, validates them, and publishes static JSON and the PWA in `docs/`.

## Start here

- `index.js`: scraper entry point and browser automation.
- `archive.js`: archive validation, ordering, and atomic JSON writes.
- `docs/index.html`: static PWA and browser UI.
- `docs/recent.json`: 100 newest headlines for fast loading.
- `docs/archive.json`: complete archive.
- `test/index.test.js`: Node test suite.

## Commands

- `npm ci`
- `npm test`
- `node index.js`

`node index.js` requires Puppeteer/Chromium and accesses Sveriges Radio. Use `npm test` for local verification.

## Data contract

Every archive is JSON with `schemaVersion: 2` and a `headlines` array. Each item requires exact `text`, nullable ISO `capturedAt`, and nullable HTTP(S) `articleUrl`.

Do not remove validation or weaken URL handling. Preserve exact duplicate prevention and the display ordering: dated headlines newest first, followed by undated headlines in reverse insertion order.
