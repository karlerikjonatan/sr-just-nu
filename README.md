# sr-just-nu

An automated text archive of **"Just nu:"** breaking-news headlines from
[Sveriges Radio](https://www.sverigesradio.se).

- **Archive:** https://karlerikjonatan.github.io/sr-just-nu/

## How it works

The repository is the database. A cron-job.org dispatch runs the GitHub Actions
workflow every five minutes; there is no GitHub Actions schedule. The workflow
installs dependencies, runs `node index.js`, and commits changes under `docs/`.
Its existing filename, `.github/workflows/screenshot.yml`, is retained because
the external dispatch may refer to it.

The scraper uses Puppeteer to read headings from Sveriges Radio, keeping unseen
exact texts containing the case-sensitive phrase `Just nu:`. It records the
observation time and a nearby article URL when available, and atomically replaces
`docs/archive.json`. No changes means no write. Missing or invalid storage and
other failures cause a non-zero exit; the browser is closed after each run.
Actions serializes runs; do not run multiple local scrapers against the same
archive concurrently.

The static page at `docs/index.html` fetches the archive and displays linked
headlines by observation date, newest first. Headlines without both a date and
an article URL appear as text only, in reverse archive order. The page loads
headlines in batches, with a button as well as automatic loading while scrolling.

## Archive format

`docs/archive.json` is the canonical versioned storage:

```json
{
  "schemaVersion": 2,
  "headlines": [
    {
      "text": "Just nu: Example",
      "capturedAt": "2026-06-18T18:59:34.400Z",
      "articleUrl": "https://sverigesradio.se/example"
    },
    {
      "text": "Just nu: An older headline",
      "capturedAt": null,
      "articleUrl": null
    }
  ]
}
```

Headline texts are unique by exact string and retain their original insertion
order. `capturedAt` is the time the scraper observed the headline, not the
publication time. URLs and observation times can be null. Historical headlines
without a verified connection to an observation retain null values: no dates
or links have been inferred from their positions in the old archive.

## Running locally

Requires Node.js 22.12 or later. The workflow uses Node.js 24.

```bash
npm ci
node index.js
npm test
```

The scraper reads the live site and may modify the tracked archive. Serve `docs/`
with a local static server to view the page, since it fetches `archive.json`.
