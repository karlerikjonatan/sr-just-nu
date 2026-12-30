const crypto = require('node:crypto');
const fs = require('node:fs');

const SITE_URL = 'https://karlerikjonatan.github.io/sr-just-nu/';
const TTL_SECONDS = 60 * 60;
const TIMEOUT_MS = 10_000;
const CONCURRENCY = 20;

// Reworded headlines for one article share a tag, so the newest replaces the previous one.
function createMessage({ text, capturedAt, articleUrl }) {
  return {
    title: 'Just nu – inofficiellt arkiv',
    body: text.replace(/^Just nu:\s*/i, '') || text,
    url: articleUrl,
    tag: crypto.createHash('sha256').update(articleUrl || text).digest('base64url').slice(0, 32),
    timestamp: Date.parse(capturedAt),
  };
}

async function forEachConcurrently(items, callback) {
  const queue = items.values();
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    for (const item of queue) await callback(item);
  }));
}

async function notify({
  headlinesPath = process.env.NEW_HEADLINES_FILE,
  env = process.env,
  request = fetch,
  sendNotification,
} = {}) {
  if (!env.PUSH_WORKER_URL) {
    console.log('Push notifications are not configured');
    return;
  }
  if (!headlinesPath) throw new Error('Missing NEW_HEADLINES_FILE');
  if (!fs.existsSync(headlinesPath)) {
    console.log('No new headlines to send');
    return;
  }
  for (const name of ['PUSH_API_TOKEN', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY']) {
    if (!env[name]) throw new Error(`Missing ${name}`);
  }

  const send = sendNotification || (await import('web-push')).sendNotification;
  const headlines = JSON.parse(fs.readFileSync(headlinesPath, 'utf8'));
  const callWorker = async options => {
    const response = await request(`${env.PUSH_WORKER_URL}/subscriptions`, {
      ...options,
      headers: { Authorization: `Bearer ${env.PUSH_API_TOKEN}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Subscription store responded with ${response.status}`);
    return response;
  };

  const { subscriptions } = await (await callWorker({ method: 'GET' })).json();
  const expired = new Set();
  let sent = 0;
  let failed = 0;
  for (const headline of headlines) {
    const message = createMessage(headline);
    await forEachConcurrently(subscriptions, async subscription => {
      if (expired.has(subscription.endpoint)) return;
      try {
        await send(subscription, JSON.stringify(message), {
          TTL: TTL_SECONDS,
          topic: message.tag,
          timeout: TIMEOUT_MS,
          vapidDetails: {
            subject: SITE_URL,
            publicKey: env.VAPID_PUBLIC_KEY,
            privateKey: env.VAPID_PRIVATE_KEY,
          },
        });
        sent++;
      } catch (error) {
        if ([404, 410].includes(error.statusCode)) expired.add(subscription.endpoint);
        else failed++;
      }
    });
  }

  let removed = 0;
  await forEachConcurrently([...expired], async endpoint => {
    try {
      await callWorker({ method: 'DELETE', body: JSON.stringify({ endpoint }) });
      removed++;
    } catch {
      // The next run finds the expired subscription again.
    }
  });

  // Workflow logs are public: print counts only, never endpoints or push errors.
  console.log(`Sent ${sent}, failed ${failed}, removed ${removed} of ${expired.size} expired`);
  if (failed > 0 && sent === 0) throw new Error('Every push notification failed');
}

if (require.main === module) {
  notify().catch(error => {
    console.error('Error:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { createMessage, notify };
