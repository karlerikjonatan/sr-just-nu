const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const vm = require('node:vm');
const test = require('node:test');

const { saveArchive } = require('../archive');
const { main } = require('../index');
const { createMessage, notify } = require('../notify');

const ORIGIN = 'https://karlerikjonatan.github.io';
const TOKEN = 'test-token';
const env = {
  PUSH_WORKER_URL: 'https://push.example',
  PUSH_API_TOKEN: TOKEN,
  VAPID_PUBLIC_KEY: 'public',
  VAPID_PRIVATE_KEY: 'private',
};
const headline = (text, articleUrl = null) => ({ text, articleUrl, capturedAt: '2026-12-30T08:07:36.022Z' });

function subscription(id = 'one') {
  const ecdh = crypto.createECDH('prime256v1');
  return {
    endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
    keys: {
      p256dh: ecdh.generateKeys('base64url'),
      auth: crypto.randomBytes(16).toString('base64url'),
    },
  };
}

function temporaryDirectory(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sr-just-nu-push-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function headlinesFile(t, headlines) {
  const file = path.join(temporaryDirectory(t), 'new.json');
  fs.writeFileSync(file, JSON.stringify(headlines));
  return file;
}

function captureLog(t) {
  const messages = [];
  t.mock.method(console, 'log', (...args) => messages.push(args.join(' ')));
  return messages;
}

async function createWorker({ allowed = true, token = TOKEN } = {}) {
  const { default: worker } = await import('../push-worker/index.mjs');
  const database = new DatabaseSync(':memory:');
  database.exec(fs.readFileSync(path.join(__dirname, '..', 'push-worker', 'migrations', '0001_create_subscriptions.sql'), 'utf8'));
  const prepare = (sql, values = []) => ({
    bind: (...bound) => prepare(sql, bound),
    run: async () => database.prepare(sql).run(...values),
    all: async () => ({ results: database.prepare(sql).all(...values) }),
  });
  const workerEnv = {
    ALLOWED_ORIGIN: ORIGIN,
    API_TOKEN: token,
    DB: { prepare },
    RATE_LIMITER: { limit: async () => ({ success: allowed }) },
  };
  const request = (url, options) => worker.fetch(new Request(url, options), workerEnv);
  const call = (method, body, headers = { Origin: ORIGIN }) => request('https://push.example/subscriptions', {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const list = async () => (await (await call('GET', undefined, { Authorization: `Bearer ${TOKEN}` })).json()).subscriptions;
  return { request, call, list };
}

test('main writes only newly saved headlines for the push sender', async t => {
  captureLog(t);
  const directory = temporaryDirectory(t);
  const archivePath = path.join(directory, 'archive.json');
  const newHeadlinesPath = path.join(directory, 'new.json');
  saveArchive({ schemaVersion: 2, headlines: [headline('Just nu: Old')] }, archivePath);
  const run = headlines => main({
    archivePath,
    newHeadlinesPath,
    launchBrowser: async () => ({ newPage: async () => ({ goto: async () => {} }), close: async () => {} }),
    findHeadlines: async () => headlines,
  });
  await run([]);
  assert.equal(fs.existsSync(newHeadlinesPath), false);
  await run([{ text: 'Just nu: New', articleUrl: null }]);
  const saved = JSON.parse(fs.readFileSync(newHeadlinesPath, 'utf8'));
  assert.deepEqual(saved.map(item => item.text), ['Just nu: New']);
  assert.ok(saved[0].capturedAt);
});

test('push messages drop the prefix and share a tag per article', () => {
  const first = createMessage(headline('Just nu: First', 'https://example.com/story'));
  const reworded = createMessage(headline('Just nu: Reworded', 'https://example.com/story'));
  assert.equal(first.title, 'First');
  assert.equal('body' in first, false);
  assert.equal(first.url, 'https://example.com/story');
  assert.equal(first.tag, reworded.tag);
  assert.match(first.tag, /^[\w-]{32}$/);
  assert.notEqual(createMessage(headline('Just nu: A')).tag, createMessage(headline('Just nu: B')).tag);
  assert.equal(createMessage(headline('Extra: Just nu: C')).title, 'Extra: Just nu: C');
});

test('sender does nothing when unconfigured or without new headlines', async t => {
  captureLog(t);
  const request = async () => assert.fail('unexpected request');
  await notify({ env: {}, headlinesPath: headlinesFile(t, [headline('Just nu: A')]), request });
  await notify({ env, headlinesPath: path.join(temporaryDirectory(t), 'missing.json'), request });
});

test('sender fails when partly configured', async t => {
  const headlinesPath = headlinesFile(t, [headline('Just nu: A')]);
  await assert.rejects(notify({ env: { ...env, VAPID_PRIVATE_KEY: '' }, headlinesPath }), /VAPID_PRIVATE_KEY/);
});

test('sender pushes every headline, prunes expired subscriptions and logs no endpoints', async t => {
  const messages = captureLog(t);
  const { call, list, request } = await createWorker();
  for (const id of ['working', 'gone', 'broken']) assert.equal((await call('POST', subscription(id))).status, 204);
  const sent = [];
  await notify({
    env,
    request,
    headlinesPath: headlinesFile(t, [headline('Just nu: A'), headline('Just nu: B')]),
    sendNotification: async ({ endpoint }, payload, options) => {
      const id = endpoint.split('/').pop();
      sent.push(`${id} ${JSON.parse(payload).title}`);
      assert.equal(options.topic, JSON.parse(payload).tag);
      if (id !== 'working') throw Object.assign(new Error(endpoint), { statusCode: id === 'gone' ? 410 : 500 });
    },
  });
  assert.deepEqual(sent.sort(), ['broken A', 'broken B', 'gone A', 'working A', 'working B']);
  assert.deepEqual((await list()).map(item => item.endpoint.split('/').pop()).sort(), ['broken', 'working']);
  assert.deepEqual(messages, ['Sent 2, failed 2, removed 1 of 1 expired']);
});

test('sender fails when the store is unavailable or every push fails', async t => {
  captureLog(t);
  const headlinesPath = headlinesFile(t, [headline('Just nu: A')]);
  await assert.rejects(notify({ env, headlinesPath, request: async () => new Response(null, { status: 503 }) }), /503/);
  await assert.rejects(notify({
    env,
    headlinesPath,
    request: async () => Response.json({ subscriptions: [subscription()] }),
    sendNotification: async () => { throw new Error('rejected'); },
  }), /Every push notification failed/);
});

test('web-push accepts the subscription, payload and options the sender uses', async t => {
  const webPush = await import('web-push');
  const keys = webPush.generateVAPIDKeys();
  let details;
  captureLog(t);
  await notify({
    env: { ...env, VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey },
    headlinesPath: headlinesFile(t, [headline('Just nu: Åska', 'https://example.com/story')]),
    request: async () => Response.json({ subscriptions: [subscription()] }),
    sendNotification: async (...args) => { details = webPush.generateRequestDetails(...args); },
  });
  assert.equal(typeof webPush.sendNotification, 'function');
  assert.equal(details.headers.TTL, 3600);
  assert.equal(details.headers.Topic.length, 32);
  assert.match(details.headers.Authorization, /^vapid /);
});

test('worker stores a subscription once and removes it', async () => {
  const { call, list } = await createWorker();
  const item = subscription();
  await call('POST', item);
  const updated = { ...item, keys: subscription().keys };
  const response = await call('POST', updated);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.deepEqual(await list(), [updated]);
  assert.equal((await call('DELETE', { endpoint: item.endpoint })).status, 204);
  assert.deepEqual(await list(), []);
});

test('worker accepts known push services and rejects everything else', async () => {
  const { call } = await createWorker();
  const { keys } = subscription();
  for (const endpoint of [
    'https://updates.push.services.mozilla.com/wpush/v2/a',
    'https://web.push.apple.com/a',
    'https://db5p.notify.windows.com/w/?token=a',
  ]) assert.equal((await call('POST', { endpoint, keys })).status, 204, endpoint);
  for (const body of [
    null,
    { endpoint: 'https://example.com/a', keys },
    { endpoint: 'http://fcm.googleapis.com/a', keys },
    { endpoint: 'https://fcm.googleapis.com:8443/a', keys },
    { endpoint: 'https://fcm.googleapis.com.example.com/a', keys },
    { endpoint: 'https://evilpush.apple.com/a', keys },
    { endpoint: `https://fcm.googleapis.com/${'a'.repeat(5000)}`, keys },
    { endpoint: subscription().endpoint },
    { endpoint: subscription().endpoint, keys: { ...keys, auth: 'short' } },
  ]) assert.equal((await call('POST', body)).status, 400, JSON.stringify(body));
});

test('worker protects listing, origin and request rate', async () => {
  const { call, request } = await createWorker();
  assert.equal((await call('GET')).status, 401);
  assert.equal((await call('GET', undefined, { Authorization: 'Bearer wrong' })).status, 401);
  assert.equal((await call('POST', subscription(), {})).status, 403);
  assert.equal((await call('POST', subscription(), { Origin: 'https://example.com' })).status, 403);
  assert.equal((await call('OPTIONS')).status, 204);
  assert.equal((await call('PUT', {})).status, 405);
  assert.equal((await request('https://push.example/other')).status, 404);
  const limited = await createWorker({ allowed: false });
  assert.equal((await limited.call('POST', subscription())).status, 429);
  const unconfigured = await createWorker({ token: '' });
  assert.equal((await unconfigured.call('GET', undefined, { Authorization: 'Bearer ' })).status, 401);
});

function serviceWorker(globals = {}) {
  const handlers = {};
  const shown = [];
  const opened = [];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'docs', 'service-worker.js'), 'utf8'), {
    self: {
      navigator: globals.navigator,
      registration: {
        scope: 'https://example.com/app/',
        showNotification: async (title, options) => { shown.push({ title, ...options }); },
      },
      clients: { openWindow: async url => { opened.push(url); } },
      addEventListener(name, handler) { handlers[name] = handler; },
    },
    URL,
    Response,
    console: { error() {} },
    caches: globals.caches,
  });
  return { handlers, shown, opened };
}

test('service worker shows the sent message, or a generic one when it is unreadable', () => {
  const { handlers, shown } = serviceWorker();
  const message = createMessage(headline('Just nu: A', 'https://example.com/story'));
  handlers.push({ data: { json: () => message }, waitUntil() {} });
  handlers.push({ data: null, waitUntil() {} });
  assert.equal(shown[0].title, 'A');
  assert.equal(shown[0].body, undefined);
  assert.equal(shown[0].tag, message.tag);
  assert.equal(shown[0].data.url, 'https://example.com/story');
  assert.equal(shown[0].icon, 'https://example.com/app/icon-192.png');
  assert.equal(shown[1].title, 'Just nu: Sveriges Radio');
  assert.ok(shown[1].body);
});

test('notification clicks open the article, or the archive without a safe link', () => {
  const { handlers, opened } = serviceWorker();
  let closed = 0;
  for (const url of ['https://example.com/story', null, 'javascript:alert(1)']) {
    handlers.notificationclick({ notification: { data: { url }, close: () => closed++ }, waitUntil() {} });
  }
  assert.equal(closed, 3);
  assert.deepEqual(opened, ['https://example.com/story', 'https://example.com/app/', 'https://example.com/app/']);
});

test('notifications are shown, and the badge set, whatever fails or is unsupported', async () => {
  const failing = async () => { throw new Error('failed'); };
  let badges = 0;
  const working = { setAppBadge: async () => { badges++; } };
  for (const [globals, expected] of [
    [{}, 0],
    [{ navigator: {} }, 0],
    [{ navigator: { setAppBadge: failing } }, 0],
    [{ navigator: { setAppBadge() { throw new Error('failed'); } } }, 0],
    [{ navigator: working }, 1],
    [{ navigator: working, caches: { open: failing } }, 1],
  ]) {
    badges = 0;
    const { handlers, shown } = serviceWorker(globals);
    const pending = [];
    handlers.push({ data: { json: () => createMessage(headline('Just nu: A')) }, waitUntil: promise => pending.push(promise) });
    assert.equal(shown.length, 1);
    await Promise.all(pending);
    assert.equal(badges, expected);
  }
});

test('notification clicks and dismissals leave the badge alone', () => {
  const navigator = {
    setAppBadge: () => assert.fail('unexpected badge'),
    clearAppBadge: () => assert.fail('unexpected badge'),
  };
  const { handlers } = serviceWorker({ navigator });
  const event = { notification: { data: { url: null }, close() {} }, waitUntil() {} };
  handlers.notificationclick(event);
  if (handlers.notificationclose) handlers.notificationclose(event);
});
