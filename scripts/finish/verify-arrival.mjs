// The fall to Earth (FINISH_ARRIVAL): what can be held without a browser. node --no-warnings scripts/finish/verify-arrival.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { START, firstEarth, limb } from '../../lib/fly/finish/arrival/first-earth.js';
import { streets } from '../../lib/fly/finish/arrival/fall-streets.js';
import { workerText } from '../../lib/fly/finish/arrival/worker-text.js';
import { hollow } from './_hollow-fall.mjs';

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
ok('the first picture is small and needs no script', () => { const t = firstEarth(); assert.ok(t.startsWith('<svg') && t.length < 2200 && !/script|NaN|undefined/.test(t)); });
ok('the worker is one function that uses nothing from outside itself', () => {
  const t = read('lib/fly/finish/arrival/fall.js'); assert.ok(!/^import /m.test(t)); assert.equal((t.match(/^(export |const |let |function |async function )/gm) ?? []).length, 1);
  const text = workerText(); assert.ok(!text.includes('</script')); new Function('self', `return ${text.replace(/\(self,\{[\s\S]*$/, '')}`); assert.ok(text.length < 70000, `${text.length} letters in every page`); // 68000 until 26 December: the time plan (entrance, glide, plunge) is 3800 of them, 1.5 KB on the line
});
ok('every aircraft of the player has its small one', () => {
  const slugs = [...read('lib/fly/finish/arrival/first-fall.js').match(/SLUGS = \{([^}]*)\}/)[1].matchAll(/: '([\w-]+)'/g)].map((m) => m[1]); const all = [...read('lib/fly/finish/aircraft/models.js').match(/MODELS = \{([^}]*)\}/)[1].matchAll(/: '([\w-]+)'/g)].map((m) => m[1]); assert.deepEqual([...slugs].sort(), all.sort(), 'an aircraft of the player falls as another one');
  for (const s of slugs) { const b = fs.readFileSync(new URL(`../../public/finish/arrival/${s}.bin`, import.meta.url)), v = b.readUInt32LE(0), i = b.readUInt32LE(4); assert.equal(b.length, 20 + v * 20 + i * 2, s); assert.ok(b.length < 165e3 /* 160e3 until the Shrike, 6028 corners: 162 KB */ && b.readFloatLE(12) > 5, s); for (let k = 0; k < i; k += 97) assert.ok(b.readUInt16LE(20 + v * 20 + k * 2) < v); assert.ok(fs.existsSync(new URL(`../../public/finish/arrival/${s}.webp`, import.meta.url))); }
});
ok('it can be switched off by address, by pin and by its block', () => { const p = read('lib/fly/finish/screens/first-paint.js'); for (const w of ['-FINISH_ARRIVAL', '__flyFinishArrivalOverride', 'FINISH_ARRIVAL.enabled']) assert.ok(p.includes(w), w); assert.ok(read('scripts/_boot.js').includes('__flyFinishArrivalOverride')); });
ok('the streets of a tile are read, tunnels and other layers left out', () => {
  const v = (x) => { const out = []; do { out.push((x & 127) | (x > 127 ? 128 : 0)); x >>>= 7; } while (x); return out; }, tag = (f, k) => v(f * 8 + k), bytes = (f, b) => [...tag(f, 2), ...v(b.length), ...b], word = (f, s) => bytes(f, [...Buffer.from(s)]), z = (x) => v(x < 0 ? -2 * x - 1 : 2 * x);
  const line = [...v(9), ...z(1024), ...z(2048), ...v(18), ...z(1024), ...z(0), ...z(0), ...z(-2048)], road = (tags) => bytes(2, [...bytes(2, tags), ...tag(3, 0), 2, ...bytes(4, line)]);
  const layer = (name) => bytes(3, [...word(1, name), ...road([0, 0]), ...road([0, 0, 1, 1]), ...word(3, 'class'), ...word(3, 'brunnel'), ...bytes(4, word(1, 'motorway')), ...bytes(4, word(1, 'tunnel')), ...tag(5, 0), ...v(4096)]);
  assert.deepEqual([...streets(new Uint8Array([...layer('water'), ...layer('transportation')]))], [0.25, 0.5, 0.5, 0.5, 1, 0.5, 0.5, 0.5, 0, 1]); assert.equal(streets(new Uint8Array(0)).length, 0);
});
const DAY = { place: { id: 'newyork', lat: 40.71, lon: -74.01, heading: 30 }, ms: Date.UTC(2026, 11, 26, 18) }, NIGHT = { place: { lat: 39.96, lon: -83, heading: 90 }, ms: Date.UTC(2026, 11, 26, 23, 30) };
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
  const { fallReady, waiting, comingDown, falling, drawnBy } = await import('../../lib/fly/finish/arrival/client.js'), hear = (detail) => ears.forEach((run) => run({ detail }));
  let clock = 5000, linked = false; const own = performance.now; performance.now = () => clock; const go = (ms) => { for (const end = clock + ms; clock < end && turns.length;) { clock += 17; runtime.framesRendered++; turns.shift()(); } };
  assert.ok(waiting() && comingDown() === 1); drawnBy({ info: { programs: [{ isReady: () => linked }] } }); fallReady(runtime); for (let i = 0; i < 40; i++) turns.shift()(); assert.equal(sent.length, 0, 'it has not drawn yet');
  go(3000); assert.equal(sent.length, 0, 'programs are still being linked for later'); linked = true; go(400); assert.equal(sent.length, 0); go(300); assert.deepEqual(sent, [{ ready: true }]); assert.ok(f.ready && runtime.lastPictureUntil === Infinity, 'it rests');
  const at = performance.timeOrigin + clock; hear({ dive: at, cloud: at + 1750 }); assert.ok(Math.abs(runtime.lastPictureUntil - clock - 1750) < 1, 'it draws again from the white on');
  delete f.asked; delete f.ready; sent.length = turns.length = 0; linked = false; fallReady(runtime); go(8900); assert.equal(sent.length, 0); go(300); assert.equal(sent.length, 1, 'it does not wait for ever'); drawnBy(null); performance.now = own;
  f.white = performance.timeOrigin + performance.now(); assert.ok(!waiting() && falling() && comingDown() > 0.98); hear({ over: 1 }); assert.ok(f.gone && runtime.lastPictureUntil === 0 && !falling()); for (const k of ['window', 'requestAnimationFrame']) delete globalThis[k];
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
await runs('the game is ready when it has drawn itself three times in a row without a hang', async () => {
  const { Calm } = await import('../../lib/fly/finish/arrival/calm.js'), after = (gaps) => { const calm = new Calm(); let t = 100; calm.picture(t); return gaps.findIndex((g) => calm.picture(t += g)); };
  assert.equal(after([17, 17, 17, 17, 17]), 3); assert.equal(after([17, 900, 17, 17, 17]), 4); assert.equal(after([1500, 17, 16, 400, 17, 16, 17, 17]), 6); assert.equal(after([60, 70, 200, 60, 65, 60]), 5); assert.equal(after([17, 900]), -1);
});
console.log(`verify-arrival: ${n} green${red ? `, ${red} RED` : ''}`); process.exit(red ? 1 : 0);
