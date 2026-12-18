const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const { validateArchive, loadArchive, saveArchive, saveRecentArchive, orderHeadlines } = require('../archive');
const { getHeadlines, main } = require('../index');

const emptyArchive = () => ({ schemaVersion: 2, headlines: [] });
const headline = (text, capturedAt = null, articleUrl = null) => ({ text, capturedAt, articleUrl });

function fixture(t, archive = emptyArchive()) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sr-just-nu-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const archivePath = path.join(directory, 'archive.json');
  saveArchive(archive, archivePath);
  return { directory, archivePath };
}

function quietMain(t) {
  const exitCode = process.exitCode;
  const log = console.log;
  const error = console.error;
  const messages = [];
  console.log = console.error = (...args) => messages.push(args.join(' '));
  t.after(() => {
    process.exitCode = exitCode;
    console.log = log;
    console.error = error;
  });
  return messages;
}

function browser() {
  return { newPage: async () => ({ goto: async () => {} }), close: async () => {} };
}

test('archive validates exact unique texts, nullable metadata and supported URLs', () => {
  const archive = {
    schemaVersion: 2,
    headlines: [headline('Just nu: A'), headline('Just nu: a', '2026-06-18T18:59:34.400Z', 'https://example.com')],
  };
  assert.equal(validateArchive(archive), archive);
  for (const invalid of [
    null,
    { ...archive, schemaVersion: 1 },
    { ...archive, headlines: [...archive.headlines, archive.headlines[0]] },
    { ...archive, headlines: [headline('  ')] },
    { ...archive, headlines: [headline('Just nu: A', 'not a date')] },
    { ...archive, headlines: [headline('Just nu: A', undefined, 'javascript:alert(1)')] },
    { ...archive, headlines: [{ text: 'Just nu: A' }] },
  ]) assert.throws(() => validateArchive(invalid));
});

test('missing or malformed archives fail rather than starting over', t => {
  const { directory, archivePath } = fixture(t);
  assert.throws(() => loadArchive(path.join(directory, 'missing.json')), /ENOENT/);
  fs.writeFileSync(archivePath, '{');
  assert.throws(() => loadArchive(archivePath), SyntaxError);
});

test('failed archive replacement preserves previous data and removes the temporary file', t => {
  const { directory, archivePath } = fixture(t);
  const before = fs.readFileSync(archivePath, 'utf8');
  const rename = fs.renameSync;
  fs.renameSync = () => { throw new Error('disk write failure'); };
  try {
    assert.throws(() => saveArchive({
      schemaVersion: 2, headlines: [headline('Just nu: New')],
    }, archivePath), /disk write failure/);
  } finally {
    fs.renameSync = rename;
  }
  assert.equal(fs.readFileSync(archivePath, 'utf8'), before);
  assert.deepEqual(fs.readdirSync(directory), ['archive.json']);
});

test('recent archive contains the first 100 items in display order', t => {
  const { directory } = fixture(t);
  const recentPath = path.join(directory, 'recent.json');
  const items = Array.from({ length: 102 }, (_, i) => headline(`Just nu: ${i}`));
  items.push(headline('Just nu: Dated', '2026-06-19T10:00:00.000Z', 'https://example.com/'));
  assert.equal(orderHeadlines(items)[0].text, 'Just nu: Dated');
  assert.equal(orderHeadlines(items)[1].text, 'Just nu: 101');
  saveRecentArchive({ schemaVersion: 2, headlines: items }, recentPath);
  const recent = JSON.parse(fs.readFileSync(recentPath, 'utf8'));
  assert.equal(recent.total, 103);
  assert.equal(recent.headlines.length, 100);
  assert.equal(recent.headlines[0].text, 'Just nu: Dated');
  assert.equal(recent.headlines[1].text, 'Just nu: 101');
  assert.equal(recent.headlines.at(-1).text, 'Just nu: 3');
});

test('scraper deduplicates exact text and preserves homepage order', async () => {
  const info = [
    { text: 'Just nu: New', href: 'https://example.com/new' },
    { text: 'Just nu: Seen', href: null },
    { text: 'Just nu: New', href: null },
    { text: 'just nu: ignored', href: null },
    { text: 'Just nu: new', href: null },
  ];
  const result = await getHeadlines({ $$eval: async () => info }, new Set(['Just nu: Seen']));
  assert.deepEqual(result, [
    { text: 'Just nu: New', articleUrl: 'https://example.com/new' },
    { text: 'Just nu: new', articleUrl: null },
  ]);
});

test('scraper resolves relative and HTTP(S) article links and rejects other URLs', async () => {
  const anchor = href => ({ getAttribute: name => name === 'href' ? href : null });
  const heading = (text, ownHref, relatedHref) => ({
    textContent: text,
    closest(selector) {
      if (selector === 'a[href]') return ownHref === null ? null : anchor(ownHref);
      return relatedHref === null ? null : { querySelector: () => anchor(relatedHref) };
    },
  });
  const elements = [
    heading('Just nu: Relative', '/article', 'https://other.example/ignored'),
    heading('Just nu: HTTPS', null, 'https://example.com/secure'),
    heading('Just nu: HTTP', 'http://example.com/story', null),
    heading('Just nu: Script', 'javascript:alert(1)', null),
    heading('Just nu: Mail', 'mailto:test@example.com', null),
    heading('Just nu: Invalid', 'http://[', null),
    heading('Just nu: Missing', null, null),
  ];
  const page = {
    $$eval: async (selector, callback) => {
      assert.equal(selector, 'h1, h2, h3, h4, h5, h6');
      return vm.runInNewContext(`(${callback.toString()})(elements)`, {
        elements, URL, window: { location: { href: 'https://www.sverigesradio.se/' } },
      });
    },
  };
  const result = await getHeadlines(page, new Set());
  assert.deepEqual(result.map(item => item.articleUrl), [
    'https://www.sverigesradio.se/article',
    'https://example.com/secure',
    'http://example.com/story',
    null, null, null, null,
  ]);
});

test('main writes new text and metadata once, then skips writes when unchanged', async t => {
  quietMain(t);
  const { archivePath } = fixture(t, { schemaVersion: 2, headlines: [headline('Just nu: Old')] });
  const options = {
    archivePath,
    launchBrowser: async () => browser(),
    findHeadlines: async (_page, seen) => seen.has('Just nu: New') ? [] : [
      { text: 'Just nu: New', articleUrl: 'https://example.com/new' },
      { text: 'Just nu: Other', articleUrl: null },
    ],
  };
  await main(options);
  const archive = loadArchive(archivePath);
  assert.equal(JSON.parse(fs.readFileSync(path.join(path.dirname(archivePath), 'recent.json'))).total, 3);
  assert.deepEqual(archive.headlines.map(item => item.text), ['Just nu: Old', 'Just nu: New', 'Just nu: Other']);
  assert.equal(archive.headlines[1].articleUrl, 'https://example.com/new');
  assert.ok(archive.headlines[1].capturedAt);
  assert.equal(archive.headlines[1].capturedAt, archive.headlines[2].capturedAt);
  const before = fs.readFileSync(archivePath, 'utf8');
  await main(options);
  assert.equal(fs.readFileSync(archivePath, 'utf8'), before);
});

test('main reports save failures, closes browser and leaves archive unchanged', async t => {
  const messages = quietMain(t);
  const { archivePath } = fixture(t);
  const before = fs.readFileSync(archivePath, 'utf8');
  let closed = false;
  await main({
    archivePath,
    launchBrowser: async () => ({ ...browser(), close: async () => { closed = true; } }),
    findHeadlines: async () => [{ text: 'Just nu: Invalid', articleUrl: 'javascript:alert(1)' }],
  });
  assert.equal(process.exitCode, 1);
  assert.ok(closed);
  assert.ok(messages.some(message => message.includes('article URL')));
  assert.equal(fs.readFileSync(archivePath, 'utf8'), before);
});

test('main rejects invalid storage before opening the browser', async t => {
  quietMain(t);
  const { archivePath } = fixture(t);
  fs.writeFileSync(archivePath, 'invalid');
  await main({ archivePath, launchBrowser: async () => assert.fail('unexpected browser launch') });
  assert.equal(process.exitCode, 1);
});

test('main repairs a missing recent archive even when there are no new headlines', async t => {
  quietMain(t);
  const { directory, archivePath } = fixture(t, { schemaVersion: 2, headlines: [headline('Just nu: Old')] });
  await main({ archivePath, launchBrowser: async () => browser(), findHeadlines: async () => [] });
  const recent = JSON.parse(fs.readFileSync(path.join(directory, 'recent.json'), 'utf8'));
  assert.equal(recent.total, 1);
  assert.equal(recent.headlines[0].text, 'Just nu: Old');
});

function element(tag) {
  return {
    tag, children: [], attributes: {}, listeners: {}, hidden: false,
    value: '',
    textContent: tag === 'button' ? 'Visa fler' : '',
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(name, callback) { this.listeners[name] = callback; },
  };
}

async function renderPage(archive, options = {}) {
  const sentinel = element('div');
  sentinel.style = {};
  const nodes = new Map([
    ['flow', element('flow')],
    ['pagination-sentinel', sentinel],
    ['main', element('main')],
    ['last-updated', element('p')],
    ['connection-status', element('p')],
    ['archive-search', element('input')],
    ['filter-status', element('p')],
  ]);
  const listeners = {};
  const navigator = { onLine: options.online !== false };
  const dated = archive.headlines.filter(item => item.capturedAt);
  dated.sort((a, b) => new Date(b.capturedAt) - new Date(a.capturedAt));
  const textOnly = archive.headlines.filter(item => !item.capturedAt).reverse();
  const recent = { schemaVersion: 2, total: archive.headlines.length, headlines: dated.concat(textOnly).slice(0, 100) };
  const requests = [];
  let intersection;
  const IntersectionObserver = class {
    constructor(callback) { intersection = callback; }
    observe() {}
    disconnect() {}
  };
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/i)[1];
  vm.runInNewContext(script, {
    document: {
      getElementById: id => nodes.get(id),
      createElement: element,
    },
    window: {
      navigator,
      addEventListener(name, callback) { listeners[name] = callback; },
      IntersectionObserver,
    },
    IntersectionObserver,
    console: { error() {} },
    Intl,
    URL,
    fetch: async url => {
      requests.push(url);
      if (url === 'archive.json' && options.failOlder && options.failOlder()) return { ok: false };
      if (url === 'archive.json' && options.waitForArchive) await options.waitForArchive;
      return {
        ok: true,
        headers: new Headers(url === 'recent.json' && options.cached ? { 'X-SR-Just-Nu-Cache': 'fallback' } : {}),
        json: async () => url === 'recent.json' ? recent : archive,
      };
    },
  });
  await new Promise(resolve => setImmediate(resolve));
  return { nodes, requests, listeners, navigator, intersect: () => intersection([{ isIntersecting: true }]) };
}

function renderedHeadlines(nodes) {
  return nodes.get('flow').children.flatMap(group => {
    const section = group.children.find(child => child.tag === 'section');
    return section.children[0].children.map(item =>
      item.children[0].children[0].children.map(span => span.textContent).join(''));
  });
}

test('search loads the archive on demand and includes case-insensitive undated matches', async () => {
  const items = Array.from({ length: 101 }, (_, i) => headline(`Just nu: ${i}`));
  items.unshift(headline('Just nu: Äldre NYHET'));
  const { nodes, requests } = await renderPage({ schemaVersion: 2, headlines: items });
  assert.deepEqual(requests, ['recent.json']);
  const search = nodes.get('archive-search');
  search.value = 'äldre nyhet';
  await search.listeners.input();
  assert.deepEqual(requests, ['recent.json', 'archive.json']);
  assert.deepEqual(renderedHeadlines(nodes), ['Just nu: Äldre NYHET']);
  search.value = 'saknas';
  await search.listeners.input();
  assert.deepEqual(renderedHeadlines(nodes), []);
  assert.equal(nodes.get('filter-status').textContent, '0 rubriker hittades.');
  search.value = '';
  await search.listeners.input();
  assert.equal(renderedHeadlines(nodes).length, 100);
  assert.equal(nodes.get('filter-status').hidden, true);
});

test('search retains date headings without offering date filters', async () => {
  const { nodes } = await renderPage({ schemaVersion: 2, headlines: [
    headline('Just nu: Sökträff', '2026-06-19T10:00:00.000Z', 'https://example.com/'),
  ] });
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /type="date"/);
  nodes.get('archive-search').value = 'sökträff';
  await nodes.get('archive-search').listeners.input();
  assert.equal(nodes.get('flow').children[0].children[0].tag, 'h2');
  assert.match(nodes.get('flow').children[0].children[0].textContent, /juni 2026/);
});

test('search retries after reconnection and renders results incrementally', async () => {
  const items = Array.from({ length: 205 }, (_, i) => headline(`Just nu: Träff ${i}`));
  let fail = true;
  const { nodes, requests, intersect, listeners, navigator } = await renderPage({ schemaVersion: 2, headlines: items }, {
    failOlder: () => fail, online: false,
  });
  const search = nodes.get('archive-search');
  search.value = 'träff';
  await search.listeners.input();
  assert.match(nodes.get('filter-status').textContent, /Kunde inte ladda arkivet/);
  fail = false;
  navigator.onLine = true;
  listeners.online();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(renderedHeadlines(nodes).length, 100);
  assert.equal(nodes.get('filter-status').textContent, '205 rubriker hittades.');
  intersect();
  assert.equal(renderedHeadlines(nodes).length, 200);
  intersect();
  assert.equal(renderedHeadlines(nodes).length, 205);
  assert.deepEqual(requests, ['recent.json', 'archive.json', 'archive.json']);
});

test('older headlines retry after reconnection', async () => {
  const items = Array.from({ length: 101 }, (_, i) => headline(`Just nu: ${i}`));
  let fail = true;
  const { nodes, requests, intersect, listeners, navigator } = await renderPage(
    { schemaVersion: 2, headlines: items }, { failOlder: () => fail, online: false }
  );
  intersect();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(nodes.get('filter-status').textContent, /Kunde inte ladda äldre rubriker/);
  fail = false;
  navigator.onLine = true;
  listeners.online();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(renderedHeadlines(nodes).length, 101);
  assert.equal(nodes.get('filter-status').hidden, true);
  assert.deepEqual(requests, ['recent.json', 'archive.json', 'archive.json']);
});

test('clearing the search while the archive loads restores the complete feed', async () => {
  const items = Array.from({ length: 205 }, (_, i) => headline(`Just nu: ${i}`));
  let release;
  const waitForArchive = new Promise(resolve => { release = resolve; });
  const { nodes, requests, intersect } = await renderPage({ schemaVersion: 2, headlines: items }, { waitForArchive });
  const search = nodes.get('archive-search');
  search.value = '204';
  const filtering = search.listeners.input();
  search.value = '';
  search.listeners.input();
  release();
  await filtering;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(renderedHeadlines(nodes).length, 100);
  intersect();
  assert.equal(renderedHeadlines(nodes).length, 200);
  assert.deepEqual(requests, ['recent.json', 'archive.json']);
});

test('page reports cached recent data even when the browser says it is online', async () => {
  const { nodes, listeners, navigator } = await renderPage(emptyArchive(), { cached: true });
  const status = nodes.get('connection-status');
  assert.equal(status.hidden, false);
  assert.match(status.textContent, /Kunde inte uppdatera flödet/);
  navigator.onLine = false;
  listeners.offline();
  assert.match(status.textContent, /Ingen internetanslutning/);
  navigator.onLine = true;
  listeners.online();
  assert.match(status.textContent, /Kunde inte uppdatera flödet/);
});

test('page reflects connection changes without calling network data cached', async () => {
  const { nodes, listeners, navigator } = await renderPage(emptyArchive());
  const status = nodes.get('connection-status');
  assert.equal(status.hidden, true);
  navigator.onLine = false;
  listeners.offline();
  assert.match(status.textContent, /Ingen internetanslutning/);
  navigator.onLine = true;
  listeners.online();
  assert.equal(status.hidden, true);
});

test('service worker marks only cached recent responses as fallback', async () => {
  const handlers = {};
  const cached = () => new Response('cached', { headers: { 'Content-Type': 'application/json' } });
  let network = async () => new Response('network');
  let stored;
  const cache = { put: async (_request, response) => { stored = await response.text(); } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'docs', 'service-worker.js'), 'utf8'), {
    self: {
      registration: { scope: 'https://example.com/app/' },
      addEventListener(name, handler) { handlers[name] = handler; },
    },
    URL, Headers, Response,
    fetch: (...args) => network(...args),
    caches: { open: async () => cache, match: async () => cached() },
  });
  async function requestRecent() {
    let result;
    handlers.fetch({
      request: { method: 'GET', url: 'https://example.com/app/recent.json' },
      respondWith(promise) { result = promise; },
    });
    return result;
  }
  const live = await requestRecent();
  assert.equal(await live.text(), 'network');
  assert.equal(live.headers.get('X-SR-Just-Nu-Cache'), null);
  assert.equal(stored, 'network');
  for (const fail of [
    async () => { throw new Error('offline'); },
    async () => new Response('unavailable', { status: 503 }),
  ]) {
    network = fail;
    const response = await requestRecent();
    assert.equal(await response.text(), 'cached');
    assert.equal(response.headers.get('X-SR-Just-Nu-Cache'), 'fallback');
    assert.equal(response.headers.get('Content-Type'), 'application/json');
  }
});

test('page displays dated entries under dates and entries without dates or links as text only', async () => {
  const items = [
    headline('Just nu: Old'),
    headline('Just nu: Missing link', '2026-06-19T10:00:00.000Z'),
    headline('Just nu: Missing date', null, 'https://example.com/missing'),
    headline('Just nu: Earlier', '2026-06-18T10:00:00.000Z', 'https://example.com/earlier'),
    headline('Just nu: Latest', '2026-06-19T10:00:00.000Z', 'https://example.com/latest'),
  ];
  const { nodes } = await renderPage({ schemaVersion: 2, headlines: items });
  assert.equal(nodes.get('last-updated').hidden, false);
  assert.match(nodes.get('last-updated').textContent, /^Senast uppdaterad 19 juni 2026 kl\. \d{2}:\d{2}$/);
  const groups = nodes.get('flow').children;
  assert.equal(groups.length, 3);
  assert.equal(groups[0].children[0].tag, 'h2');
  assert.equal(groups[0].children[0].textContent, '19 juni 2026 · 2 rubriker');
  assert.equal(groups[0].children[1].tag, 'section');
  assert.equal(groups[0].children[1].attributes['aria-labelledby'], groups[0].children[0].id);
  assert.deepEqual(groups[0].children[1].children[0].children.map(item => item.children[0].tag), ['div', 'a']);
  assert.equal(groups[0].children[1].children[0].children[0].children[0].children[0].children[1].textContent, 'Missing link');
  assert.equal(groups[0].children[1].children[0].children[1].children[0].href, 'https://example.com/latest');
  assert.equal(groups[1].children[0].textContent, '18 juni 2026 · 1 rubrik');
  assert.equal(groups[1].children[1].children[0].children[0].children[0].href, 'https://example.com/earlier');
  assert.equal(groups[2].children[0].textContent, 'Datum saknas · 2 rubriker');
  assert.equal(groups[2].children[1].attributes['aria-labelledby'], groups[2].children[0].id);
  const textOnly = groups[2].children[1].children[0];
  assert.equal(textOnly.tag, 'ol');
  assert.equal(textOnly.attributes['aria-label'], 'Datum saknas · 2 rubriker');
  assert.deepEqual(textOnly.children.map(item => item.children[0].tag), ['div', 'div']);
  assert.deepEqual(textOnly.children.map(item => item.children[0].children[0].children[1].textContent),
    ['Missing date', 'Old']);
});

test('page renders the first batch and keeps an invisible pagination sentinel', async () => {
  const items = Array.from({ length: 205 }, (_, i) => headline(`Just nu: ${i}`));
  const { nodes } = await renderPage({ schemaVersion: 2, headlines: items });
  const flow = nodes.get('flow');
  assert.equal(flow.children.length, 1);
  assert.equal(flow.children[0].children[1].children[0].children.length, 100);
  assert.equal(nodes.has('pagination-sentinel'), true);
});

test('page preserves text when Just nu is not a prefix', async () => {
  const { nodes } = await renderPage({ schemaVersion: 2, headlines: [headline('Extra: Just nu: Nyhet')] });
  const spans = nodes.get('flow').children[0].children[1].children[0].children[0].children[0].children[0].children;
  assert.equal(spans[0].textContent + spans[1].textContent, 'Extra: Just nu: Nyhet');
});

test('page keeps date headings sticky above their day sections', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  assert.match(html, /\.date-heading\s*\{[^}]*position:\s*sticky;[^}]*top:\s*8px;[^}]*z-index:\s*1;/s);
});

test('last-updated status is displayed on its own line below the brand', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  assert.match(html, /\.top-bar\s*\{[^}]*display:\s*block;/s);
  assert.match(html, /\.last-updated\s*\{[^}]*margin:\s*0 24px 16px;/s);
});

test('headline hover styling applies only to links', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  assert.match(html, /a\.flow-link:hover \.headline\s*\{[^}]*text-decoration:\s*underline/s);
  assert.doesNotMatch(html, /(^|[\s,}])\.flow-link:hover \.headline\s*\{/m);
});

test('page retains recent headlines when older archive loading is unavailable', async () => {
  const items = Array.from({ length: 101 }, (_, i) => headline(`Just nu: ${i}`));
  const { nodes, requests } = await renderPage({ schemaVersion: 2, headlines: items }, {
    failOlder: () => true,
  });
  assert.equal(nodes.get('flow').children[0].children[1].children[0].children.length, 100);
  assert.deepEqual(requests, ['recent.json']);
});

test('page provides installable home-screen metadata and correctly sized icons', () => {
  const root = path.join(__dirname, '..', 'docs');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'site.webmanifest'), 'utf8'));
  const favicon = fs.readFileSync(path.join(root, 'favicon.svg'), 'utf8');

  assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/);
  assert.match(html, /name="apple-mobile-web-app-title" content="Just nu: SR"/);
  assert.match(html, /rel="apple-touch-icon" sizes="180x180" href="\.\/apple-touch-icon\.png"/);
  assert.match(html, /rel="manifest" href="\.\/site\.webmanifest"/);
  assert.match(html, /serviceWorker\.register\("\.\/service-worker\.js"\)/);
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.short_name, 'Just nu: SR');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.match(favicon, /<rect width="512" height="512" fill="#e32444"\/>/);
  assert.match(favicon, /fill="#fff"/);
  assert.match(favicon, /d="M18 11v2h4v-2/);

  const icons = [
    { path: 'apple-touch-icon.png', size: 180 },
    ...manifest.icons.map(icon => ({
      path: icon.src.replace(/^\.\//, ''),
      size: Number.parseInt(icon.sizes, 10),
    })),
  ];
  for (const icon of icons) {
    const png = fs.readFileSync(path.join(root, icon.path));
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), icon.size);
    assert.equal(png.readUInt32BE(20), icon.size);
  }
});
