/** Live traffic from the feeds to the sky, in node: no answer is older than it says, and the sky flies on while nobody answers. */
import { register, registerHooks } from 'node:module';

register('../_node-resolve.mjs', import.meta.url);
register('../_alias-loader.mjs', import.meta.url);
registerHooks({ resolve: (name, context, next) => next(name === 'next/server' ? 'next/server.js' : name, context) });
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };

// ---- the route -------------------------------------------------------------------
const realNow = Date.now, warn = console.warn; let now = Date.UTC(2026, 11, 25, 17); Date.now = () => now; console.warn = () => {};
const asked = []; let answer = {};
globalThis.fetch = async (url, options) => { const name = /adsb\.lol/.test(url) ? 'adsb.lol' : /adsb\.fi/.test(url) ? 'adsb.fi' : 'airplanes.live'; asked.push({ name, options }); const a = answer[name] ?? {}; return new Response(a.status ? null : JSON.stringify({ now: now - (a.lag ?? 0) * 1000, ac: [{ hex: a.hex ?? 'abc123' }] }), { status: a.status ?? 200, headers: { 'content-type': 'application/json' } }); };
const { GET } = await import('../../app/api/aircraft/route.js');
const ask = async (lat = 40) => { const r = await GET(new Request(`http://localhost/api/aircraft?lat=${lat}&lon=-74&dist=100`)); return { ...(await r.json()), cache: r.headers.get('cache-control') }; };
await ask(); now += 392000; const again = await ask();
check('a place visited again after six minutes gets a new answer, not the old one', asked.length === 2 && now - again.now < 1000 && again.retrievedAt === now);
check('nothing between the feed and the player may keep an answer and hand it out first', asked.every((a) => a.options.cache === 'no-store' && !a.options.next) && again.cache === 'no-cache', again.cache);
now += 1000; await ask(); check('players in the same place share an answer for a moment', asked.length === 2);
now += 200000; answer = { 'adsb.lol': { lag: 90, hex: 'aaaaaa' }, 'adsb.fi': { hex: 'bbbbbb' } }; const other = await ask();
check('a feed that is a minute and a half behind gives way to one that is not', other.ac[0].hex === 'bbbbbb' && other.availability === 'live');
now += 200000; answer = { 'adsb.lol': { lag: 90, hex: 'aaaaaa' }, 'adsb.fi': { status: 500 }, 'airplanes.live': { status: 403 } }; const late = await ask();
check('and is taken, as delayed, when no other answers', late.ac[0].hex === 'aaaaaa' && late.availability === 'delayed');
now += 60000; asked.length = 0; await ask(); check('a feed that wants a key is left alone', !asked.some((a) => a.name === 'airplanes.live'));
{
  // Two aircraft over thinly flown land go; one feed wants a key, one counts its day.
  const left = { n: 500 }, lol = []; let there = true;
  globalThis.fetch = async (url) => { const who = /adsb\.lol/.test(url) ? 'lol' : /adsb\.fi/.test(url) ? 'fi' : 'live'; if (who === 'live') return new Response(null, { status: 403 }); if (who === 'lol') { left.n--; lol.push(now); }
    return new Response(JSON.stringify({ now, ac: there ? [{ hex: 'abc123' }] : [] }), { headers: { 'content-type': 'application/json', ...(who === 'lol' ? { 'x-ratelimit-remaining': String(left.n), 'x-ratelimit-reset': '60000' } : {}) } }); };
  now += 700000; const seen = await ask(61); there = false; let gone = null, last;
  for (let s = 0; s < 1500; s += 3) { now += 3000; last = await ask(61); if (gone == null && !last.ac.length) gone = s + 3; }
  check('who has left is gone when the feeds that can speak say so', seen.ac.length === 1 && gone != null && gone <= 30, `after ${gone} s`);
  check('and an empty sky costs the counted feed little', lol.length <= 7 && last.availability === 'live', `${lol.length} questions in 25 minutes`);
}
Date.now = realNow; console.warn = warn;

// ---- the sky ---------------------------------------------------------------------
const { TrafficEngine } = await import('../../lib/fly/traffic-engine.js');
const K = 1 / Math.cos((40 * Math.PI) / 180), Z = -6378137 * Math.log(Math.tan(Math.PI / 4 + (20 * Math.PI) / 180));
/** One airliner flying east at 230 m/s since second 0, seen by a feed whose answer is `lag` seconds late. */
const row = (at, { hex = 'abc123', north = 0, up = 0, seen = 1 } = {}) => ({ hex, seen, x: 230 * (at - seen) * K, z: Z - north * K, y: 9000, up });
const batch = (at, rows, lagSec) => { const b = new Float32Array(rows.length * 9); rows.forEach((r, i) => b.set([r.x, r.y, r.z, 230, r.up, 0, r.seen, 0, 0], i * 9)); return { buffer: b.buffer, count: rows.length, hexes: rows.map((r) => r.hex), meta: rows.map((r) => ({ hex: r.hex })), serverNow: at, ...(lagSec == null ? {} : { lagSec }) }; };
const sky = () => { const e = new TrafficEngine(); e.setOrigin(0, 0); return e; };
const off = (t, at) => Math.abs(t.rx / K - 230 * at);
{
  const e = sky(); let worst = 0;
  for (let s = 0; s < 60; s += 0.1) {
    if (Math.abs(s % 3) < 0.05 || Math.abs((s % 3) - 3) < 0.05) { const lag = Math.floor(s / 9) % 2 ? 40 : 0; e.ingest(batch(1000 + s - lag, [row(1000 + s - lag)], lag), 5 + s); }
    e.update(5 + s, null); if (s > 1) worst = Math.max(worst, off(e.items[0], 1000 + s));
  }
  check('two feeds in turn, one of them 40 s late: the airliner flies on in one line', worst < 60, `${worst.toFixed(0)} m off at most`);
}
{
  const e = sky(); for (let s = 0; s <= 30; s += 3) e.ingest(batch(1000 + s, [row(1000 + s), row(1000 + s, { hex: 'gone01', north: 5000 })], 0), 5 + s);
  let worst = 0, dim = 0; for (let s = 30; s < 200; s += 0.5) { e.update(5 + s, null); const t = e.tracks.get('abc123'); worst = Math.max(worst, off(t, 1000 + s)); if (t.stale || t.opacity < 1) dim++; }
  check('nobody answers for three minutes: all fly on, in full view', e.items.length === 2 && worst < 5 && dim === 0, `${e.items.length} there, ${worst.toFixed(1)} m off`);
  e.ingest(batch(1200, [row(1200)], 0), 205); e.update(205.1, null);
  check('the feed comes back: the one it knows is where it was drawn', off(e.tracks.get('abc123'), 1200.1) < 5 && e.tracks.get('gone01')?.stale === 0);
  for (let s = 203; s < 290; s += 3) e.ingest(batch(1000 + s, [row(1000 + s)], 0), 5 + s); e.update(295, null);
  check('and the one it no longer knows leaves in its own time', !e.tracks.has('gone01') && e.tracks.has('abc123'));
}
{
  // After a jump every feed rests: the first answer is one our server has kept for 200 s.
  const e = sky(); e.ingest({ ...batch(1000, [row(1000)], 0), keptSec: 200 }, 5); e.update(5.1, null);
  check('an answer kept for 200 s shows its aircraft, where they are by now', e.items.length === 1 && off(e.items[0], 1200.1) < 30 && e.items[0].opacity === 1, e.items.length ? `${off(e.items[0], 1200.1).toFixed(0)} m off` : 'nobody there');
  e.ingest(batch(1203, [row(1203)], 0), 8); e.update(8.1, null);
  check('and the next fresh one moves nobody', off(e.items[0], 1203.1) < 30, `${off(e.items[0], 1203.1).toFixed(0)} m off`);
}
{
  const e = sky(), b = batch(1000, [row(1000)], 0), a = new Float32Array(b.buffer); a[3] = 8; a[8] = 1; e.ingest(b, 5); // on the ground, 8 m/s
  let way = 0; for (let s = 0; s <= 120; s += 0.5) { e.update(5 + s, null); way = (e.items[0].rx - a[0]) / K; }
  check('who taxies waits when nobody hears him, and does not roll over the grass', way > 100 && way < 130, `${way.toFixed(0)} m in two minutes`);
}
{
  const e = sky(); e.ingest(batch(1000, [row(1000, { up: 10 })], 0), 5); let last = null, jump = 0;
  for (let s = 0; s < 40; s += 0.1) { e.update(5 + s, null); const y = e.items[0].ry; if (last != null) jump = Math.max(jump, Math.abs(y - last)); last = y; }
  check('a climb that is no longer heard of ends without a step', jump < 2 && last > 9100, `${jump.toFixed(1)} m, ends at ${last.toFixed(0)}`);
}
