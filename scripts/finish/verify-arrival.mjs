// The fall to Earth (FINISH_ARRIVAL): what can be held without a browser. node --no-warnings scripts/finish/verify-arrival.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { START, STILL_KEY, firstPicture, limb } from '../../lib/fly/finish/arrival/first-earth.js';
import { FIRST_PICTURE_OF } from '../../lib/fly/finish/arrival/first-picture.js';
import { streets } from '../../lib/fly/finish/arrival/fall-streets.js';
import { THROUGH, workerText } from '../../lib/fly/finish/arrival/worker-text.js';
import { EARTH } from '../../lib/fly/finish/arrival/fall-earth.js';
import { hollow } from './_hollow-fall.mjs';

// One hollow jump: chosen at one second, asked for at two, the world stands at `ready`.
const jumped = async (m, { ready = 11, seconds = 20, chosen = true } = {}) => { let told = 0; return hollow({ place: { lat: 0, lon: 0 }, ms: Date.parse('2026-12-26T21:00:00Z'), jump: true, seconds, script: (t, say) => {
  if (told === 0 && t >= 1) { told = 1; if (chosen) say({ prepare: { from: m.from, to: m.to, ms: Date.parse('2026-12-26T21:00:00Z') } }); } if (told === 1 && t >= 2) { told = 2; say({ jump: { ft: 2400, ms: Date.parse('2026-12-26T21:00:00Z'), names: [], ...m } }); }
  if (told === 2 && t >= ready) { told = 3; say({ land: { heading: 40, az: 0, el: 19, nx: 0, ny: -0.2, bank: 0, fill: 0.2, fov: 60, ft: 2300, light: { sun: [5, 4, 3], sky: [1, 1, 1], ground: [1, 1, 1] } } }); say({ ready: true }); } } }); };
let n = 0, red = 0; const fails = (name, error) => { red++; console.log(`RED ${name}: ${error.message.split('\n')[0].slice(0, 260)}`); };
const ok = (name, run) => { try { run(); n++; console.log('ok', name); } catch (error) { fails(name, error); } }, runs = async (name, run) => { try { await run(); n++; console.log('ok', name); } catch (error) { fails(name, error); } };
const RAD = Math.PI / 180, read = (f) => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

ok('the drawn limb is the limb the lens of the worker sees', () => {
  const { x, y, rx, ry, r, e } = limb(), h = Math.tan((START.FOV * RAD) / 2), d = START.D0, eye = [0, -d * Math.cos(e * RAD), d * Math.sin(e * RAD) + 1];
  assert.ok(Math.abs(Math.hypot(...eye) - r) < 1e-9);
  for (let a = -0.5; a <= 0.5; a += 0.05) { // points of the ellipse near its crown, as rays of the lens
    const px = x + rx * Math.sin(a), py = y - ry * Math.cos(a), q = [(px - START.NX) * h, (-py - START.NY) * h, -1], c = Math.cos(e * RAD), s = Math.sin(e * RAD);
    const ray = [q[0], q[1] * s - q[2] * c, q[1] * c + q[2] * s], l = Math.hypot(...ray), b = (eye[0] * ray[0] + eye[1] * ray[1] + eye[2] * ray[2]) / l;
    assert.ok(Math.abs(Math.sqrt(r * r - b * b) - 1) < 2e-4, `at ${a.toFixed(2)} the ray passes ${Math.sqrt(r * r - b * b)}`);
  }
  assert.ok(-(y - ry) > 0.35 && -(y - ry) < 0.7, 'the crown stands in the upper third');
});
ok('the first picture is small, needs no script and no program of its own, and is that of the lens the worker begins with', () => { const t = firstPicture(); assert.ok(/^<img [^>]*src="data:image\/avif;base64,/.test(t) && t.length < 12000 && !/script|NaN|undefined/.test(t), `${t.length} letters`); assert.equal(FIRST_PICTURE_OF, STILL_KEY, 'START has changed: node scripts/finish/arrival-still.cjs'); });
ok('the worker is one function that uses nothing from outside itself', () => {
  const t = read('lib/fly/finish/arrival/fall.js'); assert.ok(!/^import /m.test(t)); assert.equal((t.match(/^(export |const |let |function |async function )/gm) ?? []).length, 1);
  const text = workerText(); assert.ok(!text.includes('</script')); new Function('self', `return ${text.replace(/\(self,\{[\s\S]*$/, '')}`); assert.ok(text.length < 72000, `${text.length} letters in every page`); // 70000 until the worker waited with the card for the page's first picture and had two Earths to compile (1,400, of them .3 KB on the line); 68000 until 26 December: the time plan (entrance, glide, plunge) is 3800 of them, 1.5 KB on the line
});
ok('the cloud of a jump keeps its depth, and a page without a jump carries nothing of it', () => { assert.ok(THROUGH.includes('(2.2+uVeil.w)')); const t = workerText(); for (const w of ['vec3 aurora(', 'vec2 field(', '(2.2+uVeil.w)']) assert.ok(!t.includes(w), w); });
ok('it can be switched off by address, by pin and by its block', () => { const p = read('lib/fly/finish/screens/first-paint.js'); for (const w of ['-FINISH_ARRIVAL', '__flyFinishArrivalOverride', 'FINISH_ARRIVAL.enabled']) assert.ok(p.includes(w), w); assert.ok(read('scripts/_boot.js').includes('__flyFinishArrivalOverride')); });
ok('the streets of a tile are read, tunnels and other layers left out', () => {
  const v = (x) => { const out = []; do { out.push((x & 127) | (x > 127 ? 128 : 0)); x >>>= 7; } while (x); return out; }, tag = (f, k) => v(f * 8 + k), bytes = (f, b) => [...tag(f, 2), ...v(b.length), ...b], word = (f, s) => bytes(f, [...Buffer.from(s)]), z = (x) => v(x < 0 ? -2 * x - 1 : 2 * x);
  const line = [...v(9), ...z(1024), ...z(2048), ...v(18), ...z(1024), ...z(0), ...z(0), ...z(-2048)], road = (tags) => bytes(2, [...bytes(2, tags), ...tag(3, 0), 2, ...bytes(4, line)]);
  const layer = (name) => bytes(3, [...word(1, name), ...road([0, 0]), ...road([0, 0, 1, 1]), ...word(3, 'class'), ...word(3, 'brunnel'), ...bytes(4, word(1, 'motorway')), ...bytes(4, word(1, 'tunnel')), ...tag(5, 0), ...v(4096)]);
  assert.deepEqual([...streets(new Uint8Array([...layer('water'), ...layer('transportation')]))], [0.25, 0.5, 0.5, 0.5, 1, 0.5, 0.5, 0.5, 0, 1]); assert.equal(streets(new Uint8Array(0)).length, 0);
});
const small = (t) => t.replace(/[ \t]*\/\/[^\n]*/g, '').replace(/\s+/g, ' ');
const DAY = { place: { id: 'newyork', lat: 40.71, lon: -74.01, heading: 30 }, ms: Date.UTC(2026, 11, 26, 18) }, NIGHT = { place: { lat: 39.96, lon: -83, heading: 90 }, ms: Date.UTC(2026, 11, 26, 23, 30) };
await runs('the worker fetches at once and touches the card only when the first picture is on the glass, the smallest program first', async () => {
  const r = await hollow({ ...DAY, late: true, seconds: 14, script: (t, say) => { if (t === 1) say({ card: true }); } }), open = r.said.filter((m) => m.opened != null); assert.deepEqual(r.faults, []);
  assert.equal(open.length, 1); assert.ok(open[0].at >= 1 && open[0].opened > 20, `opened at ${open[0].at} s, ${open[0].opened} files on their way`); assert.ok(r.said.find((m) => m.alive).at >= 1); assert.ok(r.said.some((m) => m.over));
  const first = small(EARTH.replace(/#ifdef WHOLE[\s\S]*?#endif/g, '')); assert.ok(!/texture\w*\(u(Land|Sky|Lit|Street)/.test(first) && first.length < 0.62 * small(EARTH).length, `${first.length} of ${small(EARTH).length} letters`);
});
for (const [name, at] of [['by day', DAY], ['by night', NIGHT]]) await runs(`the worker falls from space to the game on a hollow card, ${name}`, async () => {
  const r = await hollow({ ...at, script: (t, say) => { if (t === 3) say({ land: { heading: 20, az: -20, el: 8, nx: 0.6, ny: -0.3, bank: 0, ft: 1800 } }); } }); assert.deepEqual(r.faults, []); assert.deepEqual(r.said.filter((m) => m.error || m.warn), []);
  const alive = r.said.find((m) => m.alive), white = r.said.find((m) => m.white), over = r.said.find((m) => m.over); assert.ok(alive.at < 0.1 && white && over && over.at - white.at > 1 && over.at < 11, `alive ${alive?.at}, white ${white?.at}, over ${over?.at}`);
  const way = r.said.filter((m) => m.s != null); for (let i = 1; i < way.length; i++) assert.ok(way[i].s >= way[i - 1].s - 1e-9, 'it never rises'); assert.ok(way.some((m) => m.s > 0.2 && m.s < 0.6));
  const end = way.filter((m) => m.s < 1).at(-1).high / 1000; if (at === DAY) assert.ok(end < 5, `${end} km`); else assert.ok(end > 11 && end < 20, `by night it goes into the cloud at ${end} km`);
  const hosts = (p) => r.asked.filter((u) => u.includes(p)).length; assert.ok(hosts('VIIRS_NOAA20') > 20); assert.equal(hosts('Black_Marble') > 0, at === NIGHT); assert.equal(hosts('tiles.openfreemap.org') > 40, at === NIGHT); assert.ok(r.asked.length < 420, `${r.asked.length} pictures`);
});
await runs('without a line it still falls, and another place can be chosen on the way', async () => {
  const far = await hollow({ ...DAY, tiles: false }); assert.deepEqual(far.faults, []); assert.ok(far.said.some((m) => m.over));
  const other = await hollow({ ...DAY, seconds: 15, ready: 9, script: (t, say) => { if (t === 3) say({ go: { id: 'tokyo', lat: 35.68, lon: 139.76, heading: 0 } }); } }); assert.deepEqual(other.faults, []); assert.ok(other.said.some((m) => m.over)); assert.deepEqual(other.said.filter((m) => m.error), []);
});
await runs('while one plunges the game rests, and it draws again before the cloud tears', async () => {
  const sent = [], turns = [], ears = [], f = { alive: 1, place: {}, post: (m) => sent.push(m) }, runtime = { framesRendered: 1 };
  Object.assign(globalThis, { window: { __flyFall: f, location: { search: '', href: 'http://game/' }, addEventListener: (_, run) => ears.push(run), removeEventListener() {}, dispatchEvent() {} }, document: { documentElement: { removeAttribute() {}, setAttribute() {}, style: { setProperty() {} } }, querySelector: () => null }, requestAnimationFrame: (run) => turns.push(run) });
  const { fallReady, waiting, comingDown, falling, drawnBy, quiet } = await import('../../lib/fly/finish/arrival/client.js'), hear = (detail) => ears.forEach((run) => run({ detail }));
  let clock = 5000, linked = false; const own = performance.now; performance.now = () => clock; const go = (ms) => { for (const end = clock + ms; clock < end && turns.length;) { clock += 17; runtime.framesRendered++; turns.shift()(); } };
  assert.ok(waiting() && comingDown() === 1); drawnBy({ info: { programs: [{ name: 'another type in the traffic', isReady: () => false }] }, __flyMainDraw: { preflight: { required: true, get heldSeen() { return linked ? 0 : 1; } } } }); fallReady(runtime); for (let i = 0; i < 40; i++) turns.shift()(); assert.equal(sent.length, 0, 'it has not drawn yet');
  go(3000); assert.equal(sent.length, 0, 'something one sees is still being linked'); linked = true; go(200); assert.equal(sent.length, 0); go(100); assert.deepEqual(sent, [{ ready: true }], 'whom nobody sees holds nobody back'); assert.ok(quiet(), 'nothing is asked for that is not to be seen'); assert.ok(f.ready && runtime.lastPictureUntil === Infinity, 'it rests');
  const at = performance.timeOrigin + clock; hear({ dive: at, cloud: at + 1750 }); assert.ok(Math.abs(runtime.lastPictureUntil - clock - 1750) < 1, 'it draws again from the white on');
  delete f.asked; delete f.ready; sent.length = turns.length = 0; linked = false; fallReady(runtime); go(3900); assert.equal(sent.length, 0); go(300); assert.equal(sent.length, 1, 'it does not wait for ever'); drawnBy(null); performance.now = own;
  f.white = performance.timeOrigin + performance.now(); assert.ok(!waiting() && falling() && comingDown() > 0.98); hear({ over: 1 }); assert.ok(f.gone && runtime.lastPictureUntil === 0 && !falling()); assert.ok(quiet()); f.white -= 3100; assert.ok(!quiet(), 'three seconds after the white the rest is asked for'); for (const k of ['window', 'requestAnimationFrame']) delete globalThis[k];
});
await runs('a worker finds its files in one piece, in the order and under the names of the bundler', async () => {
  const { inOne, told, begins } = await import('../../lib/fly/finish/arrival/workers.js'), list = ['/r.js', '/a.js', '/b.js'], url = `http://game/_next/static/chunks/turbopack-worker-0ab-_~9.js#params=${encodeURIComponent(JSON.stringify([list, '', '/_next/']))}`;
  assert.deepEqual(told(url).list, list); assert.equal(told('blob:http://game/1'), null); assert.equal(told('http://game/x.js#params=1'), null); assert.equal(begins('blob:http://game/1'), 'blob:http://game/1');
  const self = { ran: [] }; new Function('self', 'TURBOPACK_NEXT_CHUNK_URLS', 'file', inOne(list, (u) => (u === '/r.js' ? "self.ran.push('runtime')//# end" : `self.ran.push(['${u}', self.TURBOPACK_NEXT_CHUNK_URLS.pop()])`)))(self); assert.deepEqual(self.ran, [['/a.js', '/a.js'], ['/b.js', '/b.js'], 'runtime']);
  const kinds = [...read('lib/fly/finish/arrival/workers.js').matchAll(/new URL\('([^']+)'/g)].map((m) => m[1]); assert.ok(kinds.length > 9); for (const k of kinds) assert.ok(fs.existsSync(new URL(k, new URL('../../lib/fly/finish/arrival/', import.meta.url))), k);
});
// The time plan: an entrance, a glide in space for as long as the game needs, a plunge that always takes the same time.
const LAND = { heading: 20, az: -20, el: 8, nx: 0.6, ny: -0.3, bank: 15, fill: 0.2, fov: 34, ft: 1800 }, FT = 3.28084, loads = [];
for (const ready of [0.5, 4, 20, 45]) loads.push({ ready, r: await hollow({ ...DAY, ready, fps: 30, seconds: Math.max(ready, 3) + 6, script: (t, say) => { if (t === 0.3) say({ land: LAND }); } }) });
loads.push({ ready: 6, r: await hollow({ ...DAY, ready: 6, fps: 8, seconds: 13, script: (t, say) => { if (t === 0.375) say({ land: LAND }); } }), slow: true }); // eight pictures a second, beside somebody's game
const each = (run) => { for (const { ready, r, slow } of loads) if (!slow || run.length > 3) run(ready, r, r.said.find((m) => m.dive), r.said.find((m) => m.white), r.said.find((m) => m.over)); };
ok('while the game is not ready one glides in space: never under 350,000 feet, no cloud over the place', () => each((ready, r) => {
  const lowest = Math.min(...r.said.filter((m) => m.s != null && m.at < ready).map((m) => m.high * FT)); assert.ok(lowest > 349000, `after ${ready} s it hangs at ${Math.round(lowest)} feet`);
  assert.ok(!r.seen.some((f) => f.t < ready && f.values.uBalls && f.values.uSeason[3] > 0), 'the shadows of clouds lie on the town'); assert.ok(r.veiled.every((d) => d.at >= ready || d.alpha === 0), 'cotton balls stand over the town');
}));
ok('it never stands still, and the edge of the Earth stays in the picture', () => each((ready, r) => {
  const at = (t) => r.seen[Math.round(t * 30)].values, way = ({ uCam: [, m], uEye: [e] }) => ({ r: [m[0], m[1], m[2]], d: Math.hypot(...e) });
  for (let t = 2; t + 1 < ready; t++) { const a = way(at(t)), b = way(at(t + 1)), turn = Math.acos(Math.min(1, a.r[0] * b.r[0] + a.r[1] * b.r[1] + a.r[2] * b.r[2])), moved = turn + Math.abs(Math.log(b.d / a.d)); assert.ok(moved > 0.012, `at ${t} of ${ready} s it moves by ${moved.toFixed(4)} a second`); }
  for (let t = 1; t < ready; t++) { const { uCam: [, m], uEye: [e], uLens: [l] } = at(t), q = [l[2] * l[0], (1 + l[3]) * l[1], -1], v = [0, 1, 2].map((i) => m[i] * q[0] + m[i + 3] * q[1] + m[i + 6] * q[2]), c = [e[0], e[1], e[2] + 1], k = Math.hypot(...v), b = (c[0] * v[0] + c[1] * v[1] + c[2] * v[2]) / k; assert.ok(b > 0 || c[0] ** 2 + c[1] ** 2 + c[2] ** 2 - b * b > 1.0002, `at ${t} of ${ready} s the edge has left the picture`); }
}));
ok('every load plays the entrance, and the plunge always takes 3.2 seconds', () => each((ready, r, dive, white, over) => {
  assert.ok(dive && over, 'it never says that it dives'); assert.ok(dive.at > 2.95 && dive.at < Math.max(ready, 3) + 0.6, `ready at ${ready} s, it dives at ${dive.at} s`); assert.ok(Math.abs(over.at - dive.at - 3.2) < (ready === 6 ? 0.3 : 0.12), `ready at ${ready} s, the plunge takes ${(over.at - dive.at).toFixed(2)} s`);
  assert.ok(Math.abs(white.at - dive.at - 1.75) < (ready === 6 ? 0.2 : 0.1) && Math.abs(dive.cloud - dive.dive - 1750) < 1, `white after ${white.at - dive.at} s`); assert.ok(r.said.every((m) => m.s == null || m.s <= 1), 'it falls through the floor');
  const down = r.said.filter((m) => m.high && m.at > dive.at - 0.2 && m.at < white.at).map((m) => m.high); for (let i = 1; i < down.length; i++) assert.ok(down[i] <= down[i - 1] * 1.0005, `in the plunge it climbs from ${Math.round(down[i - 1] * FT)} to ${Math.round(down[i] * FT)} feet`);
  const whole = r.seen.filter((f) => f.t >= dive.at && f.values.uVeil?.[0] > 0.995).length / (ready === 6 ? 8 : 30); assert.ok(whole > 0.24 && whole < 0.52, `white for ${whole.toFixed(2)} s`);
}));
ok('at the cloud the aircraft stands where the one of the game stands', () => each((ready, r, dive, white) => {
  const { uCrop: q, uLens: [l], uPlace: [x, y, z] } = r.seen.filter((f) => f.t < white.at).at(-1).values; assert.ok(Math.abs(q[0] / l[1] - (l[2] * 5120) / 1440 - LAND.nx) < 0.02 && Math.abs(q[1] / l[1] - l[3] - LAND.ny) < 0.02, `${q[0] / l[1] - (l[2] * 5120) / 1440}, ${q[1] / l[1] - l[3]}`);
  const b = fs.readFileSync(new URL('../../public/finish/arrival/vector.bin', import.meta.url)), span = Math.max(b.readFloatLE(12), 0.72 * b.readFloatLE(16)), fill = span / (-2 * z * l[1]); assert.ok(Math.abs(fill - LAND.fill) < 0.01 && Number.isFinite(x + y), `it is ${fill.toFixed(3)} of the picture`);
}));
const NYC = { lat: 40.7, lon: -74, heading: 40 }, TOKYO = { lat: 35.66, lon: 139.7, heading: 40 }, MAP = { lat: 35.66, lon: 139.7, high: 3.2e6, tilt: 0.2, nx: 0.3, fov: 38 };
for (const [name, m, o] of [['from the map to the other side of the Earth', { from: NYC, to: TOKYO, view: MAP, names: [{ name: 'Alaska', x: 0.5, lat: 64.5, lon: -152 }] }], ['out of the flight, through a cloud', { from: NYC, to: { lat: 51.5, lon: -0.1, heading: 90 } }], ['a world that stands at once', { from: NYC, to: TOKYO, view: MAP }, { ready: 2.1 }], ['a world that takes a minute', { from: NYC, to: TOKYO, view: MAP }, { ready: 62, seconds: 70 }], ['round the corner', { from: NYC, to: { ...NYC, lat: 40.8 }, hop: true }, { ready: 4 }]]) await runs(`a jump runs from the key to the game: ${name}`, async () => {
  const r = await jumped(m, o), white = r.said.find((x) => x.white), over = r.said.find((x) => x.over), ready = o?.ready ?? 11, bad = r.said.find((x) => x.error); assert.ok(!bad, bad?.error); assert.deepEqual(r.faults, []); assert.ok(white && over, 'it arrives');
  assert.ok(white.at - ready < (m.hop ? 1 : 7.5), `white ${(white.at - ready).toFixed(1)} s after the world stood`); if (m.hop) return; const row = r.seen.filter((x) => x.t > 2.2 && x.t < white.at && x.high); let jump = 0; for (let i = 1; i < row.length; i++) jump = Math.max(jump, Math.abs(Math.log(row[i].high / row[i - 1].high))); assert.ok(jump < 0.9, `the height leaps by ${jump.toFixed(2)}`);
});
await runs('the game is ready when it has drawn itself three times in a row without a hang', async () => {
  const { Calm } = await import('../../lib/fly/finish/arrival/calm.js'), after = (gaps) => { const calm = new Calm(); let t = 100; calm.picture(t); return gaps.findIndex((g) => calm.picture(t += g)); };
  assert.equal(after([17, 17, 17, 17, 17]), 3); assert.equal(after([17, 900, 17, 17, 17]), 4); assert.equal(after([1500, 17, 16, 400, 17, 16, 17, 17]), 6); assert.equal(after([60, 70, 200, 60, 65, 60]), 5); assert.equal(after([17, 900]), -1);
});
// Last: these modules read the switches when they are loaded, and the test above gives them a window first.
await runs('every aircraft of the player has its small one', async () => {
  const { FIRST_FALL } = await import('../../lib/fly/finish/arrival/first-fall.js'), { ADVENTURE_AIRCRAFT_IDS } = await import('../../lib/fly/adventure-geometry.mjs'), { heroSlug } = await import('../../lib/fly/finish/aircraft/models.js');
  const falls = JSON.parse(FIRST_FALL.match(/,S=(\{[^}]*\})/)[1]), slugs = [...new Set(Object.values(falls))]; for (const id of ADVENTURE_AIRCRAFT_IDS) assert.equal(falls[id], heroSlug(id), `${id} falls as another aircraft`);
  for (const s of slugs) { const b = fs.readFileSync(new URL(`../../public/finish/arrival/${s}.bin`, import.meta.url)), v = b.readUInt32LE(0), i = b.readUInt32LE(4); assert.equal(b.length, 20 + v * 20 + i * 2, s); assert.ok(b.length < 165e3 /* 160e3 until the Shrike, 6028 corners: 162 KB */ && b.readFloatLE(12) > 5, s); for (let k = 0; k < i; k += 97) assert.ok(b.readUInt16LE(20 + v * 20 + k * 2) < v); assert.ok(fs.existsSync(new URL(`../../public/finish/arrival/${s}.webp`, import.meta.url))); }
});
console.log(`verify-arrival: ${n} green${red ? `, ${red} RED` : ''}`); process.exit(red ? 1 : 0);
