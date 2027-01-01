# Agent guide

Archive of `Just nu:` headlines from Sveriges Radio. A Node.js scraper runs in GitHub Actions and commits JSON to `docs/`, which GitHub Pages serves as a static PWA. No build step or framework, and no server except the push subscription Worker.

## Commands

- `npm ci`: install. Set `PUPPETEER_SKIP_DOWNLOAD=1` to skip the browser download; tests do not need it.
- `npm test`: full suite; fast and offline. Run it after every change. There is no linter.
- `npm run check` in `push-worker/`: builds the Worker and checks its configuration without deploying. Needs `npm ci` there first. Do not run `cf deploy` or remote `cf d1` commands unless deployment is requested.
- `node index.js`: scrapes the live site and rewrites `docs/*.json`. Do not run it unless live scraping is requested.

CI uses the Node.js version in `package.json` and runs the tests on pull requests, not on direct pushes to `main`.

## Files

- `index.js`: scraper. `main()` accepts injected browser, headline finder, and archive path for tests.
- `archive.js`: loads, adds to, and saves the archive. Owns validation, uniqueness, ordering, `recent.json`, and atomic writes.
- `notify.js`: sends new headlines as push notifications after the archive has been pushed. Its logs are public: never print endpoints.
- `push-worker/`: Cloudflare Worker storing push subscriptions, with its own `package.json`. Configured in `cloudflare.config.ts` and deployed by hand with the `cf` CLI. See its `README.md`.
- `docs/index.html`: the whole website, with inline CSS and JavaScript.
- `docs/service-worker.js`: offline caching, push notifications and the app badge.
- `docs/archive.json`: complete archive, in insertion order. Source of truth.
- `docs/recent.json`: derived from the archive for initial page loading.
- `docs/llms.txt`: data guide for outside AI tools, in Swedish.
- `docs/site.webmanifest`: name, icons, and colors for the installed app.
- `docs/sitemap.xml`: lists the homepage for search engines.
- `test/index.test.js`: tests for the scraper, archive, and website.
- `test/push.test.js`: tests for the push sender, Worker, and service worker events.
- `.github/workflows/archive.yml`: collector, triggered every five minutes by cron-job.org through `workflow_dispatch`. The schedule is configured there, not in this repository.
- `.github/workflows/test.yml`: runs `npm test` on pull requests.
- `PRODUCT.md`, `DESIGN.md`: product and visual rules, in Swedish. Read before changing the UI; update when a change alters them.

## Working with the data

- `docs/archive.json` is over 1.7 MB. Never read it whole; use `head`, `tail`, or a Node.js one-liner. Exclude `docs/*.json` and `.worktrees/` from searches.
- Do not edit or reformat the JSON files by hand. For data fixes, use `loadArchive` and `saveArchive` from `archive.js`; saving also updates `recent.json`.
- The collector runs every five minutes and pushes an `Update archive` commit to `main` when it finds new headlines. Keep data files out of code commits, and pull with rebase before pushing. To see code history: `git log --invert-grep --grep='Update archive'`.

## Data invariants

- Archive JSON uses `schemaVersion: 2` and a `headlines` array.
- Each headline has exact `text`, nullable ISO 8601 `capturedAt` (as produced by `toISOString()`), and nullable absolute HTTP(S) `articleUrl`.
- The pair of `text` and `articleUrl` is unique; comparison is exact and case-sensitive. `addHeadlines` is stricter: a repeated text is added only with a link that differs from every archived one, and not when a dated headline with that text has no link.
- Dated entries display newest first; undated entries follow in reverse insertion order.
- `recent.json` holds the first 100 items in display order plus `total`, the full archive count.
- A missing or invalid archive must fail, never start over empty.

Preserve validation, URL scheme checks, and atomic writes when changing storage behavior.

## Changes that span files

- Validation, ordering and `headlineKey` exist in both `archive.js` and `docs/index.html`, and removal of the `Just nu:` prefix in both `notify.js` and `docs/index.html`. The copies are deliberate, so the page depends on no extra script. Change them together; tests run the same examples through both. Only the collector rejects duplicates.
- In `docs/index.html`, `createFeed` owns paging, archive loading and day grouping, and never touches the DOM. Test that behavior through `openFeed`; use `renderPage` for markup, links and connection messages.
- Every online visit refreshes the offline copy, so `CACHE_NAME` in `docs/service-worker.js` stays fixed. Add any new file the page needs to run to `OFFLINE_FILES`.
- The `X-SR-Just-Nu-Cache` header links the service worker to the offline notice in `docs/index.html`.
- The short Swedish description is repeated in `README.md`, `PRODUCT.md`, `docs/index.html`, `docs/site.webmanifest` and `docs/llms.txt`; a test keeps them identical. The GitHub repository description uses it too, and is updated by hand with `gh repo edit`.
- The data format is also described in `docs/llms.txt` and in the JSON-LD `Dataset` in `docs/index.html`. Update both when fields, files, or URLs change.
- Tests run the first plain `<script>` in `docs/index.html` against a minimal fake DOM, and match some CSS and metadata by regex. New DOM APIs may need stubs in `renderPage`.
- The Worker URL and public VAPID key in `docs/index.html` must match the `PUSH_WORKER_URL` and `VAPID_PUBLIC_KEY` Actions variables.
- The service worker saves the badge timestamp under a cache name and URL that `docs/index.html` repeats. Change them together. The name lacks the `sr-just-nu-` prefix, since those caches are removed on updates.
- The push message built in `notify.js` is read by the `push` handler in `docs/service-worker.js`. Installed clients may run an older handler.

## Conventions

- User-facing text and `README.md` are in Swedish; code, tests, and this file are in English.
- Use relative URLs for site assets; the site is served from `/sr-just-nu/`.
- Do not add `docs/robots.txt`: crawlers only read it at the domain root, which this repository does not control.
- Add or update focused tests for behavior changes.

## Agent skills

### Issue tracker

Issues and specs are tracked in GitHub Issues, using the `gh` CLI. See `agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `adr/` at the repo root. Never use `docs/adr/`, because `docs/` is the published website. See `agents/domain.md`.
