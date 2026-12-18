const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ARCHIVE_PATH = path.join(__dirname, 'docs', 'archive.json');

function validateArchive(archive) {
  const fail = message => { throw new Error(`Invalid archive: ${message}`); };
  if (!archive || archive.schemaVersion !== 2 || !Array.isArray(archive.headlines)) {
    fail('expected schemaVersion 2 with a headlines array');
  }
  const texts = new Set();
  for (const headline of archive.headlines) {
    if (!headline || typeof headline.text !== 'string' || !headline.text.trim()) {
      fail('headline must have nonempty text');
    }
    if (texts.has(headline.text)) fail('duplicate headline');
    texts.add(headline.text);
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
  const temporaryFile = path.join(path.dirname(file), `.archive-${crypto.randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temporaryFile, `${JSON.stringify(data, null, 2)}\n`, { flag: 'wx' });
    fs.renameSync(temporaryFile, file);
  } finally {
    if (fs.existsSync(temporaryFile)) fs.unlinkSync(temporaryFile);
  }
}

function orderHeadlines(headlines) {
  const dated = headlines
    .filter(item => item.capturedAt && item.articleUrl)
    .sort((a, b) => new Date(b.capturedAt) - new Date(a.capturedAt));
  const textOnly = headlines
    .filter(item => !item.capturedAt || !item.articleUrl)
    .reverse();
  return dated.concat(textOnly);
}

function saveArchive(archive, file = ARCHIVE_PATH) {
  validateArchive(archive);
  writeJson(archive, file);
}

function saveRecentArchive(archive, file) {
  validateArchive(archive);
  const recent = {
    schemaVersion: 2,
    total: archive.headlines.length,
    headlines: orderHeadlines(archive.headlines).slice(0, 100),
  };
  const content = `${JSON.stringify(recent, null, 2)}\n`;
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== content) writeJson(recent, file);
}

module.exports = { ARCHIVE_PATH, validateArchive, loadArchive, saveArchive, saveRecentArchive, orderHeadlines };
