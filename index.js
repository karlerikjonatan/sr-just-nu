const fs = require('node:fs');
const { ARCHIVE_PATH, loadArchive, addHeadlines, saveArchive } = require('./archive');

const URL = 'https://www.sverigesradio.se';
const HEADING_SELECTOR = 'h1, h2, h3, h4, h5, h6';
const HEADLINE_TERM = 'Just nu:';

async function getHeadlines(page) {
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

  return info
    .filter(({ text }) => text.includes(HEADLINE_TERM))
    .map(({ text, href }) => ({ text, articleUrl: href }));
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
    browser = await launchBrowser({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    const page = await browser.newPage();
    await page.goto(URL, { waitUntil: 'networkidle2' });
    const found = await findHeadlines(page);
    const { archive: updatedArchive, added } = addHeadlines(archive, found, new Date().toISOString());
    saveArchive(updatedArchive, archivePath);
    if (added.length === 0) {
      console.log('No new matching headlines found');
      return;
    }
    if (newHeadlinesPath) fs.writeFileSync(newHeadlinesPath, JSON.stringify(added));
    console.log(`Saved ${added.length} new headline(s)`);
  } catch (err) {
    console.error('Error:', err);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
  }
}

if (require.main === module) main();

module.exports = { getHeadlines, main };
