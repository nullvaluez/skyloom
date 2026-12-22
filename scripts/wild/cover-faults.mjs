/** WILD_COVER: /api/land-cover on the production server while its source misbehaves.
 *
 *   node scripts/wild/cover-faults.mjs [--port=3455] [--dist=.next]
 *
 * Starts `next start` once per fault with a preload that answers for the S3 bucket, and reports what the route said
 * and how long it took. The rate limit at the end is the route's own.
 */
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const args = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const self = fileURLToPath(import.meta.url), root = path.resolve(self, '../../..'), port = Number(args.port || 3455), base = `http://127.0.0.1:${port}`;

if (process.env.COVER_FAULT) {
  const real = globalThis.fetch, fault = process.env.COVER_FAULT, wait = (ms, signal) => new Promise((ok, no) => { const t = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, { once: true }); });
  globalThis.fetch = async (url, options = {}) => {
    if (!String(url).includes('esa-worldcover')) return real(url, options);
    if (fault === 'blocked') throw new TypeError('fetch failed');
    if (fault === 'slow') { await wait(30000, options.signal); return real(url, options); }
    if (fault === 'limited') return new Response('SlowDown', { status: 503 });
    if (fault === 'whole file') return new Response(new Uint8Array(1000), { status: 200 });
    if (fault === 'rubbish') { const [, a, b] = /bytes=(\d+)-(\d+)/.exec(options.headers.Range); return new Response(crypto.getRandomValues(new Uint8Array(Math.min(65536, b - a + 1))), { status: 206, headers: { 'content-range': `bytes ${a}-${b}/99999999` } }); }
    return real(url, options);
  };
} else {
  const q = (x, y) => `${base}/api/land-cover?v=1&z=14&x=${x}&y=${y}`, ask = async (url) => { const t = performance.now(), r = await fetch(url), size = (await r.arrayBuffer()).byteLength; return { status: r.status, ms: Math.round(performance.now() - t), size, cache: r.headers.get('cache-control'), retry: r.headers.get('retry-after') }; };
  let bad = 0; const line = (name, ok, note) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}  ${note}`); };
  for (const fault of ['none', 'blocked', 'slow', 'limited', 'rubbish', 'whole file']) {
    const server = spawn(process.execPath, ['--import', pathToFileURL(self).href, path.join(root, 'node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(port)], { cwd: root, stdio: 'ignore', env: { ...process.env, COVER_FAULT: fault, ...(args.dist ? { FLY_BUILD_DIR: args.dist } : {}) } });
    try {
      for (let i = 0; i < 80; i++) { try { await fetch(base + '/robots.txt'); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
      const one = await ask(q(1102, 1547)), again = await ask(q(1102, 1547)), note = (r) => `${r.status} in ${r.ms} ms, ${r.size} bytes, ${r.cache}`;
      if (fault === 'none') {
        line('healthy', one.status === 200 && one.cache.includes('immutable') && again.ms < 100, `${note(one)}; again ${again.ms} ms`);
        const many = await Promise.all(Array.from({ length: 30 }, (_, i) => ask(q(1100 + i % 6, 1540 + (i / 6 | 0))))); line('thirty at once', many.every((r) => r.status === 200 || r.status === 429 && r.cache === 'no-store'), `${many.filter((r) => r.status === 200).length} answered, slowest ${Math.max(...many.map((r) => r.ms))} ms, ${many.filter((r) => r.status === 429).length} turned away`);
        const flood = []; for (let i = 0; i < 260; i++) flood.push(ask(q(1102, 1547))); const f = await Promise.all(flood), no = f.filter((r) => r.status === 429); line('one client, 290 in a minute', no.length > 0 && no.every((r) => r.retry && r.cache === 'no-store'), `${no.length} refused, retry after ${no[0]?.retry} s`);
      } else line(`source ${fault}`, one.status === 503 && one.cache === 'no-store' && one.ms < 10000, `${note(one)}; again ${again.status} in ${again.ms} ms`);
    } finally { server.kill(); await new Promise((r) => server.once('exit', r)); }
  }
  process.exit(bad ? 1 : 0);
}
