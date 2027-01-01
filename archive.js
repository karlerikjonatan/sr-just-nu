const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ARCHIVE_PATH = path.join(__dirname, 'docs', 'archive.json');

// The same text may be archived again for another article.
const headlineKey = ({ text, articleUrl }) => JSON.stringify([text, articleUrl]);

function validateArchive(archive) {
  const fail = message => { throw new Error(`Invalid archive: ${message}`); };
  if (!archive || archive.schemaVersion !== 2 || !Array.isArray(archive.headlines)) {
    fail('expected schemaVersion 2 with a headlines array');
  }
  const keys = new Set();
  for (const headline of archive.headlines) {
    if (!headline || typeof headline.text !== 'string' || !headline.text.trim()) {
      fail('headline must have nonempty text');
    }
    const key = headlineKey(headline);
    if (keys.has(key)) fail('duplicate headline');
    keys.add(key);
    if (headline.capturedAt !== null) {
      if (typeof headline.capturedAt !== 'string') fail('invalid observation time');
      const date = new Date(headline.capturedAt);
      if (Number.isNaN(date.getTime()) || date.toISOString() !== headline.capturedAt) {
        fail('invalid observation time');
      }
    }
    if (headline.articleUrl !== null) {
      if (typeof headline.articleUrl !== 'string') fail('articleUrl must be a URL or null');
      let url;
      try {
        url = new URL(headline.articleUrl);
      } catch {
        fail('invalid article URL');
      }
      if (!['http:', 'https:'].includes(url.protocol)) fail('article URL must use HTTP(S)');
    }
  }
  return archive;
}

function loadArchive(file = ARCHIVE_PATH) {
  return validateArchive(JSON.parse(fs.readFileSync(file, 'utf8')));
}

function writeJson(data, file) {
  const content = `${JSON.stringify(data, null, 2)}\n`;
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return;
  const temporaryFile = path.join(path.dirname(file), `.archive-${crypto.randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temporaryFile, content, { flag: 'wx' });
    fs.renameSync(temporaryFile, file);
  } finally {
    if (fs.existsSync(temporaryFile)) fs.unlinkSync(temporaryFile);
  }
}

function orderHeadlines(headlines) {
  const dated = headlines
    .filter(item => item.capturedAt)
    .sort((a, b) => new Date(b.capturedAt) - new Date(a.capturedAt));
  const textOnly = headlines
    .filter(item => !item.capturedAt)
    .reverse();
  return dated.concat(textOnly);
}

// Whether a found headline is the same as an archived one with the same text. A missing link is not
// a different article, so only a link can tell them apart. Undated headlines are from before links
// and times were saved, and are assumed to be about something else when the text returns with a link.
function isSameHeadline(archived, articleUrl) {
  if (!articleUrl || archived.articleUrl === articleUrl) return true;
  return !archived.articleUrl && archived.capturedAt !== null;
}

// Each headline is archived once, the first time it is seen. Returns a new archive and what was added to it.
function addHeadlines(archive, found, capturedAt) {
  const added = [];
  for (const { text, articleUrl } of found) {
    const isKnown = [...archive.headlines, ...added]
      .some(headline => headline.text === text && isSameHeadline(headline, articleUrl));
    if (!isKnown) added.push({ text, articleUrl, capturedAt });
  }
  return { archive: { ...archive, headlines: [...archive.headlines, ...added] }, added };
}

// Also updates recent.json beside the archive. The archive goes first, as the source of truth:
// if recent.json cannot be written, the next save repairs it.
function saveArchive(archive, file = ARCHIVE_PATH) {
  validateArchive(archive);
  writeJson(archive, file);
  writeJson({
    schemaVersion: 2,
    total: archive.headlines.length,
    headlines: orderHeadlines(archive.headlines).slice(0, 100),
  }, path.join(path.dirname(file), 'recent.json'));
}

module.exports = { ARCHIVE_PATH, loadArchive, addHeadlines, saveArchive, orderHeadlines };
