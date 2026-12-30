const fs = require('node:fs');
const path = require('node:path');
const { ARCHIVE_PATH, loadArchive, saveArchive, saveRecentArchive } = require('./archive');

const URL = 'https://www.sverigesradio.se';
const HEADING_SELECTOR = 'h1, h2, h3, h4, h5, h6';
const HEADLINE_TERM = 'Just nu:';

async function getHeadlines(page, seenTexts) {
  const info = await page.$$eval(HEADING_SELECTOR, elements => elements.map(element => {
    const toAbsoluteUrl = rawHref => {
      if (!rawHref) return null;
      try {
        const url = new URL(rawHref, window.location.href);
        return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
      } catch {
        return null;
      }
    };

    const ownAnchor = element.closest('a[href]');
    const container = element.closest('article,section,li,div');
    const anchor = ownAnchor || (container && container.querySelector('a[href]'));
    return {
      text: (element.textContent || '').trim(),
      href: toAbsoluteUrl(anchor && anchor.getAttribute('href')),
    };
  }));

  const headlines = [];
  for (const { text, href } of info) {
    if (!seenTexts.has(text) && text.includes(HEADLINE_TERM)) {
      seenTexts.add(text);
      headlines.push({ text, articleUrl: href });
    }
  }
  return headlines;
}

async function main({
  launchBrowser = options => require('puppeteer').launch(options),
  findHeadlines = getHeadlines,
  archivePath = ARCHIVE_PATH,
  newHeadlinesPath = process.env.NEW_HEADLINES_FILE,
} = {}) {
  let browser;
  try {
    const archive = loadArchive(archivePath);
    const seenTexts = new Set(archive.headlines.map(headline => headline.text));
    browser = await launchBrowser({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    const page = await browser.newPage();
    await page.goto(URL, { waitUntil: 'networkidle2' });
    const headlines = await findHeadlines(page, seenTexts);
    if (headlines.length === 0) {
      saveRecentArchive(archive, path.join(path.dirname(archivePath), 'recent.json'));
      console.log('No new matching headlines found');
      return;
    }

    const capturedAt = new Date().toISOString();
    const newHeadlines = headlines.map(headline => ({ ...headline, capturedAt }));
    const updatedArchive = {
      schemaVersion: 2,
      headlines: [...archive.headlines, ...newHeadlines],
    };
    saveArchive(updatedArchive, archivePath);
    saveRecentArchive(updatedArchive, path.join(path.dirname(archivePath), 'recent.json'));
    if (newHeadlinesPath) fs.writeFileSync(newHeadlinesPath, JSON.stringify(newHeadlines));
    console.log(`Saved ${headlines.length} new headline(s)`);
  } catch (err) {
    console.error('Error:', err);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
  }
}

if (require.main === module) main();

module.exports = { getHeadlines, main };
