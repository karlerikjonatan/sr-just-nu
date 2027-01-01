const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const { loadArchive, addHeadlines, saveArchive, orderHeadlines } = require('../archive');
const { getHeadlines, main } = require('../index');
const { createMessage } = require('../notify');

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

// The collector and the page validate separately, so both are tested with these.
const validArchive = {
  schemaVersion: 2,
  headlines: [headline('Just nu: A'), headline('Just nu: A', '2026-06-18T18:59:34.400Z', 'https://example.com')],
};
const withHeadline = item => ({ schemaVersion: 2, headlines: [item] });
const invalidArchives = {
  'no archive': null,
  'old schema version': { ...validArchive, schemaVersion: 1 },
  'no headlines array': { schemaVersion: 2, headlines: {} },
  'empty item': withHeadline(null),
  'blank text': withHeadline(headline('  ')),
  'text of another type': withHeadline(headline(1)),
  'invalid time': withHeadline(headline('Just nu: A', 'not a date')),
  'time in another format': withHeadline(headline('Just nu: A', '2026-06-18')),
  'time of another type': withHeadline(headline('Just nu: A', 1)),
  'missing time': withHeadline({ text: 'Just nu: A', articleUrl: null }),
  'unsafe link': withHeadline(headline('Just nu: A', null, 'javascript:alert(1)')),
  'relative link': withHeadline(headline('Just nu: A', null, '/article')),
  'link of another type': withHeadline(headline('Just nu: A', null, 1)),
  'missing link': withHeadline({ text: 'Just nu: A', capturedAt: null }),
};
const duplicateArchive = { schemaVersion: 2, headlines: [headline('Just nu: A'), headline('Just nu: A')] };

test('archive saves and loads only valid data without duplicates', t => {
  const { directory, archivePath } = fixture(t);
  saveArchive(validArchive, archivePath);
  assert.deepEqual(loadArchive(archivePath), validArchive);
  const invalidPath = path.join(directory, 'invalid.json');
  const linked = headline('Just nu: A', null, 'https://example.com');
  const duplicates = {
    duplicate: duplicateArchive,
    'duplicate with a link': { schemaVersion: 2, headlines: [linked, { ...linked, capturedAt: '2026-06-18T18:59:34.400Z' }] },
  };
  for (const [name, invalid] of Object.entries({ ...invalidArchives, ...duplicates })) {
    assert.throws(() => saveArchive(invalid, archivePath), /Invalid archive/, name);
    assert.deepEqual(loadArchive(archivePath), validArchive, name);
    fs.writeFileSync(invalidPath, JSON.stringify(invalid));
    assert.throws(() => loadArchive(invalidPath), /Invalid archive/, name);
  }
});

test('missing or malformed archives fail rather than starting over', t => {
  const { directory, archivePath } = fixture(t);
  assert.throws(() => loadArchive(path.join(directory, 'missing.json')), /ENOENT/);
  fs.writeFileSync(archivePath, '{');
  assert.throws(() => loadArchive(archivePath), SyntaxError);
});

test('failed archive replacement preserves previous data and removes the temporary file', t => {
  const { directory, archivePath } = fixture(t);
  const read = () => ['archive.json', 'recent.json'].map(file => fs.readFileSync(path.join(directory, file), 'utf8'));
  const before = read();
  t.mock.method(fs, 'renameSync', () => { throw new Error('disk write failure'); });
  assert.throws(() => saveArchive({
    schemaVersion: 2, headlines: [headline('Just nu: New')],
  }, archivePath), /disk write failure/);
  assert.deepEqual(read(), before);
  assert.deepEqual(fs.readdirSync(directory).sort(), ['archive.json', 'recent.json']);
});

test('saving writes only changed files and repairs recent headlines', t => {
  const archive = { schemaVersion: 2, headlines: [headline('Just nu: A')] };
  const { directory, archivePath } = fixture(t, archive);
  const recentPath = path.join(directory, 'recent.json');
  const before = fs.readFileSync(recentPath, 'utf8');
  const rename = t.mock.method(fs, 'renameSync');
  saveArchive(archive, archivePath);
  assert.equal(rename.mock.callCount(), 0);
  for (const damage of [() => fs.unlinkSync(recentPath), () => fs.writeFileSync(recentPath, '{')]) {
    damage();
    rename.mock.resetCalls();
    saveArchive(archive, archivePath);
    assert.deepEqual(rename.mock.calls.map(call => call.arguments[1]), [recentPath]);
    assert.equal(fs.readFileSync(recentPath, 'utf8'), before);
  }
});

test('archive adds each headline once, last and in the order found', () => {
  const capturedAt = '2026-06-19T10:00:00.000Z';
  const old = headline('Just nu: Old', null, 'https://example.com/old');
  const archive = { schemaVersion: 2, headlines: [old] };
  const found = [
    { text: 'Just nu: New', articleUrl: 'https://example.com/new' },
    { text: 'Just nu: Old', articleUrl: 'https://example.com/old' },
    { text: 'Just nu: New', articleUrl: null },
    { text: 'Just nu: new', articleUrl: null },
  ];
  const result = addHeadlines(archive, found, capturedAt);
  const added = [headline('Just nu: New', capturedAt, 'https://example.com/new'), headline('Just nu: new', capturedAt)];
  assert.deepEqual(result, { archive: { schemaVersion: 2, headlines: [old, ...added] }, added });
  assert.deepEqual(archive.headlines, [old]);
  assert.deepEqual(addHeadlines(result.archive, found, capturedAt), { archive: result.archive, added: [] });
});

test('archive adds a repeated text only when it links to another article', () => {
  const time = '2026-06-18T10:00:00.000Z';
  const [a, b, c] = ['a', 'b', 'c'].map(name => `https://example.com/${name}`);
  const undated = headline('Just nu: A');
  const unlinked = headline('Just nu: A', time);
  const linked = url => headline('Just nu: A', time, url);
  const cases = [
    ['same link', [linked(a)], a, false],
    ['same link as an earlier repeat', [linked(a), linked(b)], a, false],
    ['another link', [linked(a), linked(b)], c, true],
    ['link after an undated headline', [undated], a, true],
    ['another link after an undated headline and a repeat', [undated, linked(a)], b, true],
    ['link added to a dated headline', [unlinked], a, false],
    ['another link, but a dated headline lacks one', [unlinked, linked(a)], b, false],
    ['no link after a link', [linked(a)], null, false],
    ['no link after an undated headline', [undated], null, false],
    ['no link again', [unlinked], null, false],
  ];
  for (const [name, headlines, articleUrl, isNew] of cases) {
    const { added } = addHeadlines({ schemaVersion: 2, headlines }, [{ text: 'Just nu: A', articleUrl }], time);
    assert.equal(added.length, isNew ? 1 : 0, name);
  }
  const found = [a, b, a].map(articleUrl => ({ text: 'Just nu: A', articleUrl }));
  assert.deepEqual(addHeadlines(emptyArchive(), found, time).added, [linked(a), linked(b)]);
});

test('recent archive contains the first 100 items in display order', t => {
  const { directory, archivePath } = fixture(t);
  const recentPath = path.join(directory, 'recent.json');
  const items = Array.from({ length: 102 }, (_, i) => headline(`Just nu: ${i}`));
  items.push(headline('Just nu: Dated', '2026-06-19T10:00:00.000Z', 'https://example.com/'));
  assert.equal(orderHeadlines(items)[0].text, 'Just nu: Dated');
  assert.equal(orderHeadlines(items)[1].text, 'Just nu: 101');
  saveArchive({ schemaVersion: 2, headlines: items }, archivePath);
  const recent = JSON.parse(fs.readFileSync(recentPath, 'utf8'));
  assert.equal(recent.total, 103);
  assert.equal(recent.headlines.length, 100);
  assert.equal(recent.headlines[0].text, 'Just nu: Dated');
  assert.equal(recent.headlines[1].text, 'Just nu: 101');
  assert.equal(recent.headlines.at(-1).text, 'Just nu: 3');
});

test('scraper returns every matching headline in homepage order', async () => {
  const info = [
    { text: 'Just nu: New', href: 'https://example.com/new' },
    { text: 'just nu: ignored', href: null },
    { text: 'Extra: Just nu: Inside', href: null },
    { text: 'Just nu: New', href: null },
  ];
  assert.deepEqual(await getHeadlines({ $$eval: async () => info }), [
    { text: 'Just nu: New', articleUrl: 'https://example.com/new' },
    { text: 'Extra: Just nu: Inside', articleUrl: null },
    { text: 'Just nu: New', articleUrl: null },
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
  const result = await getHeadlines(page);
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
    findHeadlines: async () => [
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
  fs.unlinkSync(path.join(directory, 'recent.json'));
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

function recentArchive(headlines) {
  return { schemaVersion: 2, total: headlines.length, headlines: orderHeadlines(headlines).slice(0, 100) };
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
    ['push-toggle', { ...element('button'), hidden: true }],
  ]);
  const listeners = {};
  const navigator = { onLine: options.online !== false, ...options.navigator };
  // What the site answers with. Tests change it to let something happen while the page is open.
  const site = {
    recent: 'recent' in options ? options.recent : recentArchive(archive.headlines),
    cached: Boolean(options.cached),
    offline: false,
    wait: null,
  };
  const page = { visibilityState: options.visibilityState || 'visible', reloads: 0 };
  const requests = [];
  let intersection;
  const IntersectionObserver = class {
    constructor(callback) { intersection = callback; }
    observe() {}
    disconnect() {}
  };
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/i)[1];
  const context = vm.createContext({
    document: {
      getElementById: id => nodes.get(id),
      createElement: element,
      get visibilityState() { return page.visibilityState; },
      addEventListener(name, callback) { listeners[name] = callback; },
    },
    window: {
      navigator,
      location: { reload() { page.reloads++; } },
      addEventListener(name, callback) { listeners[name] = callback; },
      IntersectionObserver,
      ...(options.caches && { caches: options.caches }),
      ...options.window,
    },
    IntersectionObserver,
    console: { error() {} },
    Intl,
    URL,
    fetch: async (url, request) => {
      if (url.startsWith('https:')) return options.callWorker(url, request);
      requests.push(url);
      if (url === 'archive.json' && options.failOlder && options.failOlder()) return { ok: false };
      if (url === 'archive.json' && options.waitForArchive) await options.waitForArchive;
      if (site.wait) await site.wait;
      if (site.offline) throw new TypeError('Failed to fetch');
      return {
        ok: true,
        headers: new Headers(url === 'recent.json' && site.cached ? { 'X-SR-Just-Nu-Cache': 'fallback' } : {}),
        json: async () => url === 'recent.json' ? site.recent : archive,
      };
    },
  });
  vm.runInContext(script, context);
  const settle = () => new Promise(resolve => setImmediate(resolve));
  await settle();
  const setVisibility = async state => {
    page.visibilityState = state;
    listeners.visibilitychange();
    await settle();
  };
  return {
    createFeed: context.createFeed, nodes, requests, listeners, navigator, site, page, settle,
    intersect: () => intersection([{ isIntersecting: true }]),
    hide: () => setVisibility('hidden'),
    show: () => setVisibility('visible'),
  };
}

function renderedHeadlines(nodes) {
  return nodes.get('flow').children.flatMap(group => {
    const section = group.children.find(child => child.tag === 'section');
    return section.children[0].children.map(item =>
      item.children[0].children[0].children.map(span => span.textContent).join(''));
  });
}

// The files may differ, because the archive can change after the page was opened.
async function openFeed(recentHeadlines, archiveHeadlines = recentHeadlines) {
  const { createFeed } = await renderPage(emptyArchive());
  const files = {
    'recent.json': recentArchive(recentHeadlines),
    'archive.json': { schemaVersion: 2, headlines: archiveHeadlines },
  };
  const requests = [];
  const settings = { fail: false };
  const feed = createFeed(async file => {
    requests.push(file);
    if (settings.fail) throw new Error('unavailable');
    return files[file];
  });
  // Copies the result, since objects from another vm context never compare as equal.
  const copy = view => JSON.parse(JSON.stringify(view));
  return {
    requests,
    settings,
    first: copy(await feed.open()),
    showMore: async () => copy(await feed.showMore()),
  };
}

const numbered = (count, capturedAt = null) =>
  Array.from({ length: count }, (_, i) => headline(`Just nu: ${capturedAt || 'undated'} ${i}`, capturedAt));
const shownTexts = view => view.days.flatMap(day => day.headlines.map(item => item.text));

test('feed groups headlines by day, newest first and undated last', async () => {
  const items = [
    headline('Just nu: Old'),
    headline('Just nu: Earlier', '2026-06-18T10:00:00.000Z'),
    headline('Just nu: Latest', '2026-06-19T10:00:00.000Z'),
    headline('Just nu: Also latest', '2026-06-19T10:00:00.000Z'),
  ];
  const { first } = await openFeed(items);
  assert.deepEqual(first, {
    days: [
      { date: '2026-06-19', headlines: [items[2], items[3]], count: 2 },
      { date: '2026-06-18', headlines: [items[1]], count: 1 },
      { date: null, headlines: [items[0]], count: 1 },
    ],
    hasMore: false,
  });
});

test('feed shows 100 headlines at a time and loads the archive once, when needed', async () => {
  const items = numbered(205);
  const { first, showMore, requests } = await openFeed(items);
  assert.equal(shownTexts(first).length, 100);
  assert.equal(first.hasMore, true);
  assert.deepEqual(requests, ['recent.json']);
  const second = await showMore();
  assert.equal(shownTexts(second).length, 200);
  assert.equal(second.hasMore, true);
  const last = await showMore();
  assert.deepEqual(shownTexts(last), orderHeadlines(items).map(item => item.text));
  assert.equal(last.hasMore, false);
  assert.deepEqual(requests, ['recent.json', 'archive.json']);
});

test('feed keeps its place when the archive is unavailable and can be retried', async () => {
  const { showMore, settings, requests } = await openFeed(numbered(150));
  settings.fail = true;
  await assert.rejects(showMore(), /unavailable/);
  settings.fail = false;
  assert.equal(shownTexts(await showMore()).length, 150);
  assert.deepEqual(requests, ['recent.json', 'archive.json', 'archive.json']);
});

test('feed answers overlapping requests for more with one batch', async () => {
  const { showMore, requests } = await openFeed(numbered(305));
  const views = await Promise.all([showMore(), showMore()]);
  assert.deepEqual(views.map(view => shownTexts(view).length), [200, 200]);
  assert.deepEqual(requests, ['recent.json', 'archive.json']);
});

test('feed leaves the count of a cut-off day unknown until the archive has loaded', async () => {
  const items = [
    ...numbered(30, '2026-06-18T10:00:00.000Z'),
    ...numbered(90, '2026-06-19T10:00:00.000Z'),
  ];
  const counts = view => view.days.map(day => [day.date, day.count]);
  const { first, showMore, settings } = await openFeed(items);
  assert.deepEqual(counts(first), [['2026-06-19', 90], ['2026-06-18', null]]);
  settings.fail = true;
  await assert.rejects(showMore());
  settings.fail = false;
  assert.deepEqual(counts(await showMore()), [['2026-06-19', 90], ['2026-06-18', 30]]);

  const undated = await openFeed(numbered(101));
  assert.deepEqual(counts(undated.first), [[null, null]]);
  assert.deepEqual(counts(await undated.showMore()), [[null, 101]]);
});

test('feed leaves out headlines archived after the page was opened', async () => {
  const known = numbered(150, '2026-06-19T10:00:00.000Z');
  const { showMore } = await openFeed(known, [...known, headline('Just nu: New', '2026-06-19T11:00:00.000Z')]);
  const view = await showMore();
  assert.deepEqual(shownTexts(view), known.map(item => item.text));
  assert.deepEqual(view.days.map(day => day.count), [150]);
});

test('feed shows a repeated text for every article', async () => {
  const repeat = (time, name) => headline('Just nu: Repeat', time, `https://example.com/${name}`);
  const latest = repeat('2026-06-20T10:00:00.000Z', 'latest');
  const late = repeat('2026-06-21T10:00:00.000Z', 'late');
  const known = [repeat('2026-06-01T10:00:00.000Z', 'old'), ...numbered(120, '2026-06-19T10:00:00.000Z'), latest];
  // The late one was archived after the page was opened, so it waits until the page is reloaded.
  const { showMore } = await openFeed(known, [...known, late]);
  const shown = (await showMore()).days.flatMap(day => day.headlines);
  assert.deepEqual(shown, orderHeadlines(known));
});

test('page adds the count to a cut-off day without redrawing it', async () => {
  const { nodes, intersect } = await renderPage({
    schemaVersion: 2, headlines: numbered(101, '2026-06-19T10:00:00.000Z'),
  });
  const [group] = nodes.get('flow').children;
  const [heading, section] = group.children;
  const [list] = section.children;
  const firstItem = list.children[0];
  assert.equal(heading.textContent, '19 juni 2026');
  assert.equal(list.attributes['aria-label'], '19 juni 2026');
  intersect();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(nodes.get('flow').children.length, 1);
  assert.equal(heading.textContent, '19 juni 2026 · 101 rubriker');
  assert.equal(list.attributes['aria-label'], heading.textContent);
  assert.equal(list.children[0], firstItem);
  assert.equal(list.children.length, 101);
});

test('page accepts and rejects the same data as the collector, except duplicates', async () => {
  const load = async archive => {
    const recent = archive && { ...archive, total: 2 };
    const { nodes } = await renderPage(emptyArchive(), { recent });
    return { shown: renderedHeadlines(nodes).length, failed: nodes.get('main').children.some(node => node.className === 'error') };
  };
  assert.deepEqual(await load(validArchive), { shown: 2, failed: false });
  for (const [name, invalid] of Object.entries(invalidArchives)) {
    assert.deepEqual(await load(invalid), { shown: 0, failed: true }, name);
  }
  // The collector never saves duplicates. One repeated headline should not hide the whole feed.
  assert.deepEqual(await load(duplicateArchive), { shown: 2, failed: false });
});

test('page orders older headlines like the collector orders recent ones', async () => {
  // Shuffled times, several headlines per time, and undated headlines in between.
  const items = Array.from({ length: 240 }, (_, i) => headline(
    `Just nu: ${i}`, i % 3 ? new Date(Date.UTC(2026, 5, 1, (i * 37) % 50)).toISOString() : null
  ));
  const { showMore } = await openFeed(items);
  let view;
  do view = await showMore(); while (view.hasMore);
  assert.deepEqual(shownTexts(view), orderHeadlines(items).map(item => item.text));
});

test('page and notifications remove the same prefix', async () => {
  for (const [text, rest] of [
    ['Just nu: Nyhet', 'Nyhet'],
    ['just nu:Nyhet', 'Nyhet'],
    ['Just nu:  Nyhet', 'Nyhet'],
    ['Extra: Just nu: Nyhet', 'Extra: Just nu: Nyhet'],
    ['Just nu Nyhet', 'Just nu Nyhet'],
  ]) {
    const { nodes } = await renderPage(withHeadline(headline(text)));
    const [, shown] = nodes.get('flow').children[0].children[1].children[0].children[0].children[0].children[0].children;
    assert.equal(shown.textContent, rest);
    assert.equal(createMessage(headline(text)).title, rest);
  }
});

test('page does not expose search controls', async () => {
  await renderPage({ schemaVersion: 2, headlines: [
    headline('Just nu: Exempel', '2026-06-19T10:00:00.000Z', 'https://example.com/'),
  ] });
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /archive-search|archive-filters|role="search"|type="search"/);
});

test('older headlines retry after reconnection', async () => {
  const items = Array.from({ length: 101 }, (_, i) => headline(`Just nu: ${i}`));
  let fail = true;
  const { nodes, requests, intersect, listeners, navigator } = await renderPage(
    { schemaVersion: 2, headlines: items }, { failOlder: () => fail, online: false }
  );
  intersect();
  await new Promise(resolve => setImmediate(resolve));
  fail = false;
  navigator.onLine = true;
  listeners.online();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(renderedHeadlines(nodes).length, 101);
  assert.deepEqual(requests, ['recent.json', 'archive.json', 'archive.json']);
});

test('page reports cached recent data even when the browser says it is online', async () => {
  const { nodes, listeners, navigator } = await renderPage(emptyArchive(), { cached: true });
  const status = nodes.get('connection-status');
  assert.equal(status.hidden, false);
  navigator.onLine = false;
  listeners.offline();
  navigator.onLine = true;
  listeners.online();
});

test('page reflects connection changes without calling network data cached', async () => {
  const { nodes, listeners, navigator } = await renderPage(emptyArchive());
  const status = nodes.get('connection-status');
  assert.equal(status.hidden, true);
  navigator.onLine = false;
  listeners.offline();
  navigator.onLine = true;
  listeners.online();
  assert.equal(status.hidden, true);
});

const earlier = headline('Just nu: Earlier', '2026-12-30T08:00:00.000Z');
const later = headline('Just nu: Later', '2026-12-30T09:00:00.000Z');

test('returning to the page reloads it once when there are new headlines', async () => {
  const { site, page, requests, hide, show } = await renderPage(withHeadline(earlier));
  site.recent = recentArchive([earlier, later]);
  await hide();
  assert.deepEqual(requests, ['recent.json']);
  assert.equal(page.reloads, 0);
  await show();
  await hide();
  await show();
  assert.equal(page.reloads, 1);
});

test('returning to the page reloads it when a text is repeated for another article', async () => {
  const first = { ...earlier, articleUrl: 'https://example.com/first' };
  const repeat = { ...first, capturedAt: later.capturedAt, articleUrl: 'https://example.com/second' };
  const { site, page, hide, show } = await renderPage(withHeadline(first));
  site.recent = recentArchive([first, repeat]);
  await hide();
  await show();
  assert.equal(page.reloads, 1);
});

test('returning to the page changes nothing without new headlines', async () => {
  const { nodes, page, requests, hide, show } = await renderPage(withHeadline(earlier));
  const before = [...nodes.get('flow').children];
  await hide();
  await show();
  assert.deepEqual(requests, ['recent.json', 'recent.json']);
  assert.equal(page.reloads, 0);
  assert.deepEqual(nodes.get('flow').children, before);
});

test('returning to the page changes nothing when current headlines are unavailable', async () => {
  for (const answer of [
    { offline: true },
    { cached: true },
    { recent: null },
    { recent: { ...recentArchive([earlier, later]), total: 0 } },
  ]) {
    const { nodes, site, page, hide, show } = await renderPage(withHeadline(earlier));
    Object.assign(site, { recent: recentArchive([earlier, later]) }, answer);
    await hide();
    await show();
    assert.equal(page.reloads, 0);
    assert.deepEqual(nodes.get('main').children, []);
    assert.equal(nodes.get('connection-status').hidden, true);
    // The next return tries again.
    Object.assign(site, { offline: false, cached: false, recent: recentArchive([earlier, later]) });
    await hide();
    await show();
    assert.equal(page.reloads, 1);
  }
});

test('returns during a check lead to one more check afterwards, never an overlapping one', async () => {
  const { site, page, requests, settle, hide, show } = await renderPage(withHeadline(earlier));
  let fail;
  site.wait = new Promise((resolve, reject) => { fail = reject; });
  await show();
  for (let i = 0; i < 3; i++) {
    await hide();
    await show();
  }
  assert.equal(requests.length, 2);
  // An app suspended during a check may come back much later, when the old request fails.
  site.wait = null;
  site.recent = recentArchive([earlier, later]);
  fail(new TypeError('Failed to fetch'));
  await settle();
  assert.equal(requests.length, 3);
  assert.equal(page.reloads, 1);
});

test('returning to the page ignores a response older than the feed', async () => {
  const items = Array.from({ length: 101 }, (_, i) =>
    headline(`Just nu: ${i}`, new Date(Date.UTC(2026, 11, 30, 8, i)).toISOString()));
  const { site, page, hide, show } = await renderPage({ schemaVersion: 2, headlines: items });
  site.recent = recentArchive(items.slice(0, 100));
  await hide();
  await show();
  assert.equal(page.reloads, 0);
});

test('returning to the page removes the offline message once the feed is known to be current', async () => {
  const { nodes, site, page, hide, show } = await renderPage(withHeadline(earlier), { cached: true });
  const status = nodes.get('connection-status');
  await hide();
  await show();
  assert.equal(status.hidden, false);
  site.cached = false;
  await hide();
  await show();
  assert.equal(status.hidden, true);
  assert.equal(page.reloads, 0);
});

test('returning to a page that could not load its headlines reloads it when they are available', async () => {
  const { site, page, hide, show } = await renderPage(emptyArchive(), { recent: null });
  site.recent = recentArchive([earlier]);
  await hide();
  await show();
  assert.equal(page.reloads, 1);
});

// The badge on the app icon, shared by the service worker and the page like in a browser.
function createBadge() {
  const badge = {
    set: false,
    navigator: {
      setAppBadge: async (...args) => {
        // iOS draws nothing without a number, and the number must never count headlines.
        assert.deepEqual(args, [1]);
        badge.set = true;
      },
      clearAppBadge: async () => { badge.set = false; },
    },
  };
  return badge;
}

function offlineWorker(badge = createBadge()) {
  const scope = 'https://example.com/app/';
  const handlers = {};
  const stores = new Map();
  const worker = { stores, network: null, storageFull: false };
  const open = async name => {
    const key = url => new URL(url, scope).href;
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      addAll: async urls => {
        for (const url of urls) store.set(key(url), await worker.network(url));
      },
      put: async (url, response) => {
        if (worker.storageFull) throw new Error('QuotaExceededError');
        store.set(key(url), response);
      },
      match: async url => store.get(key(url))?.clone(),
    };
  };
  const caches = { open, keys: async () => [...stores.keys()], delete: async name => stores.delete(name) };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'docs', 'service-worker.js'), 'utf8'), {
    self: {
      navigator: badge.navigator,
      registration: { scope, showNotification: async () => {} },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
      addEventListener(name, handler) { handlers[name] = handler; },
    },
    URL, Headers, Response,
    console: { error() {} },
    fetch: request => worker.network(request.url),
    caches,
  });
  const dispatch = async (name, event = {}) => {
    const pending = [];
    let response;
    handlers[name]({ ...event, waitUntil: promise => pending.push(promise), respondWith: promise => { response = promise; } });
    const result = await response;
    await Promise.all(pending);
    return result;
  };
  const request = (file, mode = 'navigate', method = 'GET') =>
    dispatch('fetch', { request: { method, mode, url: new URL(file, scope).href } });
  // Reads a response as [body, whether it came from the offline copy].
  const read = async (...args) => {
    const response = await request(...args);
    return [await response.text(), response.headers.get('X-SR-Just-Nu-Cache') === 'fallback'];
  };
  // Without a headline, the message is unreadable.
  const push = item => dispatch('push', { data: item ? { json: () => createMessage(item) } : null });
  return Object.assign(worker, { caches, dispatch, request, read, push });
}

const respondWith = (body, status = 200) => async () => new Response(body, { status });
const offline = async () => { throw new Error('offline'); };

test('service worker refreshes the offline copy on every online visit', async () => {
  const worker = offlineWorker();
  for (const version of ['first', 'second']) {
    worker.network = async url => new Response(`${version} ${url}`);
    assert.deepEqual(await worker.read('./'), [`${version} https://example.com/app/`, false]);
    assert.deepEqual(await worker.read('./recent.json', 'cors'), [`${version} https://example.com/app/recent.json`, false]);
  }
  worker.network = offline;
  for (const address of ['./', './index.html', './?source=home', './other']) {
    assert.deepEqual(await worker.read(address), ['second https://example.com/app/', true], address);
  }
  assert.deepEqual(await worker.read('./recent.json', 'cors'), ['second https://example.com/app/recent.json', true]);
});

test('service worker serves the offline copy on server errors but shows a missing page as missing', async () => {
  const worker = offlineWorker();
  worker.network = respondWith('saved');
  await worker.request('./');
  await worker.request('./recent.json', 'cors');
  worker.network = respondWith('unavailable', 503);
  assert.deepEqual(await worker.read('./'), ['saved', true]);
  assert.deepEqual(await worker.read('./recent.json', 'cors'), ['saved', true]);
  assert.deepEqual(await worker.read('./llms.txt'), ['unavailable', false]);
  worker.network = respondWith('missing', 404);
  assert.deepEqual(await worker.read('./'), ['missing', false]);
  assert.deepEqual(await worker.read('./recent.json', 'cors'), ['saved', true]);
  worker.network = offline;
  assert.deepEqual(await worker.read('./'), ['saved', true]);
});

test('service worker never saves another address as the page', async () => {
  const worker = offlineWorker();
  worker.network = respondWith('page');
  await worker.request('./');
  worker.network = respondWith('other');
  await worker.request('./archive.json');
  worker.network = offline;
  assert.deepEqual(await worker.read('./'), ['page', true]);
});

test('service worker returns live headlines when they cannot be saved', async () => {
  const worker = offlineWorker();
  worker.network = respondWith('old');
  await worker.request('./recent.json', 'cors');
  worker.storageFull = true;
  worker.network = respondWith('new');
  assert.deepEqual(await worker.read('./recent.json', 'cors'), ['new', false]);
});

test('service worker leaves other requests alone and fails without an offline copy', async () => {
  const worker = offlineWorker();
  worker.network = async () => assert.fail('unexpected request');
  assert.equal(await worker.request('./archive.json', 'cors'), undefined);
  assert.equal(await worker.request('./', 'navigate', 'POST'), undefined);
  assert.equal(await worker.request('https://other.example/'), undefined);
  worker.network = offline;
  await assert.rejects(worker.request('./'), /offline/);
});

test('service worker saves the offline copy on install and removes older versions', async () => {
  const worker = offlineWorker();
  worker.network = respondWith('installed');
  worker.stores.set('sr-just-nu-v13', new Map());
  worker.stores.set('unrelated', new Map());
  await worker.dispatch('install');
  await worker.dispatch('activate');
  assert.deepEqual([...worker.stores.keys()].sort(), ['sr-just-nu-offline', 'unrelated']);
  worker.network = offline;
  assert.deepEqual(await worker.read('./'), ['installed', true]);
  assert.deepEqual(await worker.read('./recent.json', 'cors'), ['installed', true]);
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
  assert.match(html, /\.last-updated\s*\{[^}]*margin:\s*0 var\(--inset\) 16px;/s);
});

test('headline hover styling applies only to links', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  assert.match(html, /a\.flow-link:hover \.headline\s*\{[^}]*text-decoration:\s*underline/s);
  assert.doesNotMatch(html, /(^|[\s,}])\.flow-link:hover \.headline\s*\{/m);
});

test('page includes complete search and social metadata', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  const canonical = 'https://karlerikjonatan.github.io/sr-just-nu/';

  assert.doesNotMatch(html, /<meta name="author"\b/i);
  assert.match(html, /<meta name="robots" content="index, follow">/);
  assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`));
  assert.match(html, /<meta property="og:type" content="website">/);
  assert.match(html, /<meta property="og:locale" content="sv_SE">/);
  assert.match(html, /<meta property="og:title" content="Just nu: Sveriges Radio">/);
  assert.match(html, /<meta property="og:image"[^>]+icon-512\.png">/);
  assert.match(html, /<meta name="twitter:card" content="summary">/);
  assert.match(html, /<meta name="twitter:image"[^>]+icon-512\.png">/);
  assert.match(html, /"@type": "WebSite"/);
  assert.match(html, /"inLanguage": "sv"/);
});

test('page exposes its data to crawlers and tools that do not run JavaScript', () => {
  const root = path.join(__dirname, '..', 'docs');
  const canonical = 'https://karlerikjonatan.github.io/sr-just-nu/';
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const llms = fs.readFileSync(path.join(root, 'llms.txt'), 'utf8');
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');

  const jsonLd = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const dataset = jsonLd['@graph'].find(item => item['@type'] === 'Dataset');
  const dataUrls = [`${canonical}recent.json`, `${canonical}archive.json`];
  assert.deepEqual(dataset.distribution.map(item => item.contentUrl), dataUrls);

  assert.match(html, /<link rel="alternate" type="application\/json" href="\.\/recent\.json"/);
  assert.match(html, /<link rel="alternate" type="text\/plain" href="\.\/llms\.txt"/);
  assert.match(html, /<noscript>[\s\S]*recent\.json[\s\S]*archive\.json[\s\S]*<\/noscript>/);

  assert.match(llms, /^# .+\n\n> /);
  for (const url of dataUrls) assert.ok(llms.includes(`(${url})`));
  for (const field of ['schemaVersion', 'total', 'headlines', 'text', 'capturedAt', 'articleUrl']) {
    assert.ok(llms.includes(`\`${field}\``));
  }
  assert.ok(sitemap.includes(`<loc>${canonical}</loc>`));
});

test('page counts views with a deferred analytics beacon', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  const beacon = html.match(/<script defer src="https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js" data-cf-beacon='([^']+)'><\/script>/);
  assert.ok(beacon);
  assert.match(JSON.parse(beacon[1]).token, /^[0-9a-f]{32}$/);
});

test('headline panel follows the sizes and breakpoints on sverigesradio.se', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  const widths = [...html.matchAll(/@media \((?:min|max)-width: \d+px\)/g)].map(match => match[0]);

  assert.deepEqual(widths, ['@media (min-width: 640px)', '@media (min-width: 1280px)']);
  assert.match(html, /--gutter: 0px;\s*--inset: 16px;\s*--headline-size: 16px;/);
  assert.match(html, /min-width: 640px\)\s*\{\s*:root\s*\{\s*--gutter: 16px;\s*--inset: 24px;\s*--headline-size: 17px;/);
  assert.match(html, /min-width: 1280px\)\s*\{\s*:root\s*\{\s*--headline-size: 18px;/);
  assert.match(html, /main\s*\{[^}]*max-width: 763px;\s*margin: 0 auto;/);
  assert.match(html, /\.headline-heading\s*\{[^}]*font-weight: 600;\s*line-height: 24px;/);
  assert.match(html, /\.divider\s*\{[^}]*margin: 12px 0;/);
});

test('wrapped headline rows align with the text after the prefix', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');

  assert.match(html, /\.headline-heading\s*\{[^}]*display: flex;/);
  // The prefix keeps its trailing space, which flex layout would otherwise drop.
  assert.match(html, /\.live\s*\{[^}]*flex: none;[^}]*white-space: pre;/);
  assert.match(html, /\.headline-heading \.headline\s*\{[^}]*min-width: 0;\s*overflow-wrap: break-word;/);
});

test('browser bar color matches the page background in both themes', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'index.html'), 'utf8');
  const backgrounds = [...html.matchAll(/--page: (#[0-9a-f]{6});/g)].map(match => match[1]);
  const bars = [...html.matchAll(/<meta name="theme-color" content="(#[0-9a-f]{6})"/g)].map(match => match[1]);

  assert.equal(backgrounds.length, 2);
  assert.deepEqual(bars, backgrounds);

  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'site.webmanifest'), 'utf8'));
  assert.equal(manifest.theme_color, backgrounds[0]);
});

test('page provides installable home-screen metadata and correctly sized icons', () => {
  const root = path.join(__dirname, '..', 'docs');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'site.webmanifest'), 'utf8'));
  const favicon = fs.readFileSync(path.join(root, 'favicon.svg'), 'utf8');

  assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/);
  assert.match(html, /name="apple-mobile-web-app-title" content="Just nu: Sveriges Radio"/);
  assert.match(html, /rel="apple-touch-icon" sizes="180x180" href="\.\/apple-touch-icon\.png"/);
  assert.match(html, /rel="manifest" href="\.\/site\.webmanifest"/);
  assert.match(html, /serviceWorker\.register\("\.\/service-worker\.js"\)/);
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.short_name, 'Just nu: Sveriges Radio');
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

test('states that the archive is unofficial on the site, in the README, and in llms.txt', () => {
  const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const disclaimer = 'Ett inofficiellt arkiv som inte drivs av Sveriges Radio. Rubrikerna kommer från sverigesradio.se, och eventuella rättigheter till dem tillhör Sveriges Radio.';

  const linkedDisclaimer = disclaimer
    .replace('inofficiellt arkiv', '<a href="https://github.com/karlerikjonatan/sr-just-nu">inofficiellt arkiv</a>')
    .replace('sverigesradio.se', '<a href="https://www.sverigesradio.se/">sverigesradio.se</a>');
  const html = read('docs/index.html');
  assert.ok(html.includes(`<p class="disclaimer">${linkedDisclaimer}</p>`));
  assert.match(html, /\.disclaimer a\s*\{[^}]*text-decoration:\s*underline/s);
  assert.doesNotMatch(html, /\.disclaimer a:hover/);
  const markdownDisclaimer = disclaimer.replace('sverigesradio.se', '[sverigesradio.se](https://www.sverigesradio.se/)');
  assert.ok(read('README.md').includes(markdownDisclaimer));
  assert.ok(read('docs/llms.txt').includes(disclaimer));
});

test('uses the same short description everywhere', () => {
  const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const description = 'Ett inofficiellt arkiv över Just nu-rubriker från Sveriges Radios webbplats, sverigesradio.se.';

  const html = read('docs/index.html');
  for (const attribute of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
    assert.ok(html.includes(`<meta ${attribute} content="${description}">`), attribute);
  }
  const jsonLd = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const described = jsonLd['@graph'].filter(item => item.description);
  assert.equal(described.length, 2);
  for (const item of described) assert.ok(item.description.startsWith(description), item['@type']);

  assert.equal(JSON.parse(read('docs/site.webmanifest')).description, description);
  assert.ok(read('docs/llms.txt').includes(`\n> ${description} `));
  assert.ok(read('README.md').includes(`\n${description}\n`));
  assert.ok(read('PRODUCT.md').includes(`\n${description}\n`));
});

function pushBrowser({ permission = 'default', subscribed = false, workerOk = () => true, onSubscribe = () => {} } = {}) {
  const calls = [];
  const Notification = { permission };
  const state = { subscription: null, options: null };
  const createSubscription = () => ({
    endpoint: 'https://fcm.googleapis.com/fcm/send/one',
    unsubscribe: async () => { state.subscription = null; return true; },
  });
  if (subscribed) state.subscription = createSubscription();
  const registration = {
    pushManager: {
      getSubscription: async () => state.subscription,
      subscribe: async options => {
        onSubscribe(Notification);
        state.options = options;
        Notification.permission = 'granted';
        return (state.subscription = createSubscription());
      },
    },
  };
  return {
    calls,
    state,
    options: {
      navigator: { serviceWorker: { register: async () => registration, ready: Promise.resolve(registration) } },
      window: { PushManager: {}, Notification },
      callWorker: async (url, { method, body }) => {
        calls.push([method, JSON.parse(body).endpoint]);
        assert.match(url, /^https:\/\/[^/]+\/subscriptions$/);
        return { ok: workerOk() };
      },
    },
  };
}

async function renderPush(settings) {
  const browser = pushBrowser(settings);
  const { nodes } = await renderPage(emptyArchive(), browser.options);
  const toggle = nodes.get('push-toggle');
  return { ...browser, toggle, pressed: () => toggle.attributes['aria-pressed'], click: () => toggle.listeners.click() };
}

test('push button subscribes on click only and then unsubscribes', async () => {
  const { calls, state, toggle, pressed, click } = await renderPush();
  assert.equal(toggle.hidden, false);
  assert.equal(pressed(), 'false');
  assert.equal(toggle.title, 'Få notiser');
  assert.deepEqual(calls, []);
  assert.equal(state.options, null);
  await click();
  assert.equal(state.options.userVisibleOnly, true);
  assert.match(state.options.applicationServerKey, /^B[\w-]{86}$/);
  assert.equal(pressed(), 'true');
  assert.equal(toggle.title, 'Stäng av notiser');
  await click();
  assert.equal(state.subscription, null);
  assert.equal(pressed(), 'false');
  assert.deepEqual(calls.map(call => call[0]), ['POST', 'DELETE']);
});

test('push button rolls back when the subscription cannot be stored', async () => {
  const { state, pressed, click } = await renderPush({ workerOk: () => false });
  await click();
  assert.equal(state.subscription, null);
  assert.equal(pressed(), 'false');
});

test('push button turns off notifications even when the store is unavailable', async () => {
  const { state, pressed, click } = await renderPush({ permission: 'granted', subscribed: true, workerOk: () => false });
  await click();
  assert.equal(state.subscription, null);
  assert.equal(pressed(), 'false');
});

test('push button stays off when permission is dismissed or blocked', async () => {
  for (const permission of ['default', 'denied']) {
    const { calls, toggle, pressed, click } = await renderPush({
      onSubscribe: Notification => {
        Notification.permission = permission;
        throw new Error('NotAllowedError');
      },
    });
    await click();
    assert.equal(toggle.hidden, false);
    assert.equal(pressed(), 'false');
    assert.deepEqual(calls, []);
  }
});

test('existing push subscriptions are stored again on page load', async () => {
  const { calls, pressed } = await renderPush({ permission: 'granted', subscribed: true });
  assert.equal(pressed(), 'true');
  assert.deepEqual(calls, [['POST', 'https://fcm.googleapis.com/fcm/send/one']]);
});

test('push button stays hidden without support', async () => {
  const { nodes } = await renderPage(emptyArchive());
  assert.equal(nodes.get('push-toggle').hidden, true);
});

// The real service worker and the real page, sharing one badge and the same saved data.
function installedApp() {
  const badge = createBadge();
  const worker = offlineWorker(badge);
  worker.network = respondWith('page');
  const open = (headlines, options = {}) => renderPage({ schemaVersion: 2, headlines }, {
    caches: worker.caches, ...options, navigator: { ...badge.navigator, ...options.navigator },
  });
  return { badge, worker, open };
}

test('page clears the badge once it shows the headline that the service worker set it for', async () => {
  const { badge, worker, open } = installedApp();
  await worker.push(later);
  assert.equal(badge.set, true);
  // Notifications are sent before the headline has been published.
  await open([earlier]);
  assert.equal(badge.set, true);
  await open([]);
  assert.equal(badge.set, true);
  await open([earlier, later]);
  assert.equal(badge.set, false);
});

test('page needs the newest pushed headline to clear the badge, whatever order they arrive in', async () => {
  const { badge, worker, open } = installedApp();
  await Promise.all([worker.push(later), worker.push(earlier)]);
  await open([earlier]);
  assert.equal(badge.set, true);
  await open([earlier, later]);
  assert.equal(badge.set, false);
});

test('page clears the badge after an unreadable message', async () => {
  const { badge, worker, open } = installedApp();
  await worker.push();
  assert.equal(badge.set, true);
  await open([earlier]);
  assert.equal(badge.set, false);
});

test('badge outlives service worker updates and the offline copy', async () => {
  const { badge, worker, open } = installedApp();
  await worker.push(later);
  await worker.dispatch('install');
  await worker.dispatch('activate');
  await open([earlier]);
  assert.equal(badge.set, true);
  await open([earlier, later], { cached: true });
  assert.equal(badge.set, true);
});

test('returning to the page clears the badge only when its headline is shown', async () => {
  const { badge, worker, open } = installedApp();
  const { site, page, hide, show } = await open([earlier, later]);
  await hide();
  await worker.push(later);
  site.cached = true;
  await show();
  assert.equal(badge.set, true);
  site.cached = false;
  await hide();
  await show();
  assert.equal(badge.set, false);
  assert.equal(page.reloads, 0);

  const latest = headline('Just nu: Latest', '2026-12-30T10:00:00.000Z');
  await hide();
  await worker.push(latest);
  await show();
  assert.equal(badge.set, true);
  site.recent = recentArchive([earlier, later, latest]);
  await hide();
  await show();
  // The reloaded page clears it, since this one does not show the headline.
  assert.equal(page.reloads, 1);
  assert.equal(badge.set, true);
});

test('page opened in the background keeps the badge until the visitor looks', async () => {
  const { badge, worker, open } = installedApp();
  await worker.push(later);
  const { show } = await open([later], { visibilityState: 'hidden' });
  assert.equal(badge.set, true);
  await show();
  assert.equal(badge.set, false);
});

test('turning notifications off clears the badge', async () => {
  const { badge, worker, open } = installedApp();
  const { options } = pushBrowser({ permission: 'granted', subscribed: true, workerOk: () => false });
  const { nodes } = await open([earlier], options);
  await worker.push(later);
  assert.equal(badge.set, true);
  await nodes.get('push-toggle').listeners.click();
  assert.equal(badge.set, false);
});

test('page works when the badge cannot be cleared', async () => {
  const navigator = { clearAppBadge: async () => { throw new Error('NotAllowedError'); } };
  const { nodes } = await renderPage(withHeadline(earlier), { navigator, caches: offlineWorker().caches });
  assert.equal(renderedHeadlines(nodes).length, 1);
  assert.deepEqual(nodes.get('main').children, []);
});
