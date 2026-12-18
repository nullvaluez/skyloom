// Per-instance protection, complementary to CDN cache hits and edge limits.
// Vercel supplies x-real-ip. Direct local runs share a loopback allowance.
const MINUTE = 60000;
const MAX_CLIENTS = 4096;

export function providerGuard(limit) {
  const clients = new Map();
  const pending = new Map();

  return async function serve(request, key, load) {
    const client = (process.env.VERCEL === '1' && request.headers.get('x-real-ip')) || 'local';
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
