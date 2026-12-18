# Agent guide

## Project

This repository collects and displays archived `Just nu:` headlines from Sveriges Radio. The collector runs in GitHub Actions; the website is a static PWA in `docs/`.

## Key files

- `index.js`: scraper entry point; fetches headlines from Sveriges Radio.
- `archive.js`: archive validation, ordering, and atomic JSON writes.
- `docs/index.html`: static website and client-side archive loading.
- `docs/recent.json`: newest 100 headlines for initial page loading.
- `docs/archive.json`: complete headline archive.
- `docs/service-worker.js`: offline caching.
- `test/index.test.js`: Node.js test suite.

## Local development

- Install dependencies with `npm ci`.
- Run tests with `npm test`.
- `node index.js` launches Puppeteer and accesses the live Sveriges Radio site; do not run it unless live scraping is needed.

## Data invariants

- Archive JSON uses `schemaVersion: 2` and a `headlines` array.
- Each headline has exact `text`, nullable ISO 8601 `capturedAt`, and nullable absolute HTTP(S) `articleUrl`.
- Headline text is unique. Dated entries display newest first; undated entries follow in reverse insertion order.
- Keep `recent.json` consistent with the first 100 items in display order and the full archive total.

Preserve archive validation, URL scheme checks, and atomic writes when changing storage behavior. Add or update focused tests for behavior changes.
