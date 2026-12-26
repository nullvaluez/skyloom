// Per-instance protection, complementary to CDN cache hits and edge limits.
// Each player has an allowance of his own, by the address the host itself writes
// on a request: Vercel x-real-ip, Netlify x-nf-client-connection-ip (of its own
// variables only URL, SITE_NAME and SITE_ID are there at runtime). Anywhere else,
// and without the header, all share one, as local runs do.
const MINUTE = 60000;
const MAX_CLIENTS = 4096;

function clientOf(request) {
  const header = process.env.VERCEL === '1' ? 'x-real-ip' : process.env.SITE_ID && process.env.SITE_NAME ? 'x-nf-client-connection-ip' : null;
  return (header && request.headers.get(header)) || 'local';
}

export function providerGuard(limit) {
  const clients = new Map();
  const pending = new Map();

  return async function serve(request, key, load) {
    const client = clientOf(request);
    const now = Date.now();
    let entry = clients.get(client);
    if (!entry || now >= entry.until) {
      clients.delete(client);
      if (clients.size >= MAX_CLIENTS) clients.delete(clients.keys().next().value);
      entry = { until: now + MINUTE, count: 0 };
      clients.set(client, entry);
    }
    if (++entry.count > limit) {
      return Response.json({ error: 'rate_limited', availability: 'unavailable' }, {
        status: 429,
        headers: { 'Cache-Control': 'no-store', 'Retry-After': String(Math.ceil((entry.until - now) / 1000)) },
      });
    }

    const existing = pending.get(key);
    if (existing) return (await existing).clone();

    const result = load();
    pending.set(key, result);
    try {
      return await result;
    } finally {
      pending.delete(key);
    }
  };
}
