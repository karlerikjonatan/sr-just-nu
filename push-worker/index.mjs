const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)+push\.apple\.com$/,
  /^([a-z0-9-]+\.)+notify\.windows\.com$/,
];
const MAX_BODY_LENGTH = 4096;

// The sender calls every stored endpoint, so only real push services are accepted.
function isPushEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) return false;
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
    PUSH_HOSTS.some(host => host.test(url.hostname));
}

// p256dh is a 65-byte uncompressed P-256 point and auth is 16 bytes, both base64url.
function hasValidKeys(keys) {
  return Boolean(keys) &&
    typeof keys.p256dh === 'string' && /^B[\w-]{86}=?$/.test(keys.p256dh) &&
    typeof keys.auth === 'string' && /^[\w-]{22}(==)?$/.test(keys.auth);
}

async function isAuthorized(request, env) {
  if (!env.API_TOKEN) return false;
  const digest = async value =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  const [actual, expected] = await Promise.all([
    digest(request.headers.get('Authorization') || ''),
    digest(`Bearer ${env.API_TOKEN}`),
  ]);
  return actual.reduce((difference, byte, index) => difference | (byte ^ expected[index]), 0) === 0;
}

async function readJson(request) {
  const text = await request.text();
  if (text.length > MAX_BODY_LENGTH) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function handle(request, env) {
  if (new URL(request.url).pathname !== '/subscriptions') return new Response(null, { status: 404 });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });

  const authorized = await isAuthorized(request, env);
  if (request.method === 'GET') {
    if (!authorized) return new Response(null, { status: 401 });
    const { results } = await env.DB.prepare('SELECT endpoint, p256dh, auth FROM subscriptions').all();
    return Response.json({
      subscriptions: results.map(({ endpoint, p256dh, auth }) => ({ endpoint, keys: { p256dh, auth } })),
    }, { headers: { 'Cache-Control': 'no-store' } });
  }
  if (!['POST', 'DELETE'].includes(request.method)) return new Response(null, { status: 405 });

  if (!authorized) {
    if (request.headers.get('Origin') !== env.ALLOWED_ORIGIN) return new Response(null, { status: 403 });
    const { success } = await env.RATE_LIMITER.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
    if (!success) return new Response(null, { status: 429 });
  }

  const body = await readJson(request);
  if (!body || !isPushEndpoint(body.endpoint)) return new Response(null, { status: 400 });

  if (request.method === 'DELETE') {
    // The endpoint is unguessable, so knowing it is enough to remove it.
    await env.DB.prepare('DELETE FROM subscriptions WHERE endpoint = ?').bind(body.endpoint).run();
    return new Response(null, { status: 204 });
  }

  if (!hasValidKeys(body.keys)) return new Response(null, { status: 400 });
  await env.DB.prepare(
    'INSERT INTO subscriptions (endpoint, p256dh, auth) VALUES (?, ?, ?) ' +
    'ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth ' +
    'WHERE p256dh <> excluded.p256dh OR auth <> excluded.auth'
  ).bind(body.endpoint, body.keys.p256dh, body.keys.auth).run();
  return new Response(null, { status: 204 });
}

export default {
  async fetch(request, env) {
    let response;
    try {
      response = await handle(request, env);
    } catch {
      response = new Response(null, { status: 500 });
    }
    response.headers.set('Access-Control-Allow-Origin', env.ALLOWED_ORIGIN);
    response.headers.set('Access-Control-Allow-Methods', 'POST, DELETE');
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type');
    response.headers.set('Vary', 'Origin');
    return response;
  },
};
