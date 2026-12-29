/** FINISH_ENCOUNTERS.lights: the jet made of lights (lib/fly/finish/encounters/lights-show.js). Drones that could fly it: no two ever come near one another, none is faster or turns harder than one can, and nothing jumps; with every aircraft of the hangar at the end of it, and without.
 *      node scripts/finish/verify-encounters-lights.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const { COUNT, LEGS, MID, PART, ROOM, ROW, ROWS, SHORT, WAY_GLSL, madeWay, placeOf, readTable, stateAt } = await import('../../lib/fly/finish/encounters/lights-show.js'), { SHOWS } = await import('../../lib/fly/finish/encounters/events.js'), { default: FACTS } = await import('../../lib/fly/finish/aircraft/facts.js'), { glsl } = await import('./_glsl-run.mjs');
let bad = 0; const check = (name, test) => { try { const say = test(); console.log(`PASS  ${name}${say ? `: ${say}` : ''}`); } catch (e) { bad++; console.log(`FAIL  ${name}: ${e.message.split('\n')[0]}`); } };
const open = (name) => { const file = fs.readFileSync(new URL(`../../public/finish/encounters/${name}.bin`, import.meta.url)); return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength); }, base = open('lights');
const all = (rows, legs, t) => { const s = stateAt(t, legs); return Array.from({ length: COUNT }, (_, i) => placeOf(rows, i, s, [0, 0, 0])); };
/** The nearest two of a moment, by cells of 6 m. */
const nearest = (list) => { const cells = new Map(), key = (a, b, c) => a * 73856093 ^ b * 19349663 ^ c * 83492791, C = 6; let best = Infinity; list.forEach((p, i) => { const [a, b, c] = p.map((v) => Math.floor(v / C)); for (let x = a - 1; x <= a + 1; x++) for (let y = b - 1; y <= b + 1; y++) for (let z = c - 1; z <= c + 1; z++) for (const j of cells.get(key(x, y, z)) ?? []) { const q = list[j], d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d < best) best = d; } const k = key(a, b, c); (cells.get(k) ?? cells.set(k, []).get(k)).push(i); }); return best; };
const order = (l) => [l.rise, l.fan, l.jet, l.own, l.burst, l.back, l.sink].filter(Boolean), DT = 0.1;
/** Flies a show from one second to another and says the worst of it. */
function flown(rows, legs, from, to) {
  const steps = [], worst = { near: [Infinity, 0], fast: [0, 0], hard: [0, 0], far: 0, low: Infinity, high: 0 }; for (let n = 0; from + n * DT <= to + 1e-9; n++) steps.push(all(rows, legs, from + n * DT));
  steps.forEach((list, n) => {
    const t = from + n * DT; if (n % 3 === 0) { const d = nearest(list); if (d < worst.near[0]) worst.near = [d, t]; } for (const p of list) { worst.far = Math.max(worst.far, Math.hypot(p[0], p[2])); worst.low = Math.min(worst.low, p[1]); worst.high = Math.max(worst.high, p[1]); }
    if (n && n < steps.length - 1) for (let i = 0; i < COUNT; i++) { const p = steps[n - 1][i], q = list[i], r = steps[n + 1][i], v = Math.hypot(r[0] - p[0], r[1] - p[1], r[2] - p[2]) / (2 * DT), a = Math.hypot(r[0] - 2 * q[0] + p[0], r[1] - 2 * q[1] + p[1], r[2] - 2 * q[2] + p[2]) / DT ** 2; if (v > worst.fast[0]) worst.fast = [v, t]; if (a > worst.hard[0]) worst.hard = [a, t]; }
  }); return worst;
}
const jumps = (rows, legs) => { let most = [0, 0]; for (const l of order(legs)) for (const t of [l.at, l.at + l.for]) { const a = all(rows, legs, t - 1e-4), b = all(rows, legs, t + 1e-4); for (let i = 0; i < COUNT; i++) { const d = Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1], a[i][2] - b[i][2]); if (d > most[0]) most = [d, t]; } } return most; };
/** What a show must keep, in words. */
const kept = (w, hop) => { const at = ([v, t], unit) => `${v.toFixed(2)} ${unit} at second ${t.toFixed(1)}`; assert.ok(w.near[0] > 3.4, `two come as near as ${at(w.near, 'm')}`); assert.ok(w.fast[0] < 19, `one flies ${at(w.fast, 'm/s')}`); assert.ok(w.hard[0] < 10, `one pulls ${at(w.hard, 'm/s2')}`); assert.ok(hop[0] < 0.05, `one jumps ${at(hop, 'm')}`); assert.ok(w.far < 380 && w.low > 0.4 && w.high < 360, `${w.far.toFixed(0)} m out, ${w.low.toFixed(1)} to ${w.high.toFixed(0)} m high`); return `nearest two ${at(w.near, 'm')}, fastest ${at(w.fast, 'm/s')}, hardest ${at(w.hard, 'm/s2')}, ${w.far.toFixed(0)} m from the middle at most, up to ${w.high.toFixed(0)} m high`; };

const short = readTable(base);
check('the table holds every light of every figure', () => { assert.equal(short.length, ROWS * COUNT * 4); assert.ok(short.every(Number.isFinite)); const parts = new Set(); for (let i = 0; i < COUNT; i++) parts.add(short[(ROW.jet * COUNT + i) * 4 + 3] >> 8); for (const k of ['hull', 'window', 'wing', 'edge', 'port', 'starboard', 'strobe', 'beacon', 'tail', 'trail', 'lip', 'engine']) assert.ok(parts.has(PART[k]), k); });
check('its legs follow one another, and it ends', () => { for (const legs of [LEGS, SHORT]) { order(legs).forEach((l, i, o) => { if (i) assert.ok(l.at >= o[i - 1].at + o[i - 1].for, `leg ${i} begins too soon`); }); assert.ok(legs.lasts > legs.sink.at + legs.sink.for && legs.lasts <= SHOWS.lights.lasts); } });
check('without his own aircraft it can be flown', () => kept(flown(short, SHORT, 0, SHORT.lasts), jumps(short, SHORT)));

check('they make way for whoever flies through: nobody is hit, nobody leaps, and all are back when he is gone', () => {
  const s = stateAt(100, SHORT), rows = short, list = Array.from({ length: COUNT }, (_, i) => placeOf(rows, i, s, [0, 0, 0]).map((v) => v / 1.4)), way = [0.96, -0.1, 0.26], l = Math.hypot(...way), u = way.map((v) => v / l), V = 180, dt = 1 / 240, from = [-260, 175, -70]; let last = null, hit = Infinity, fast = 0, far = 0;
  for (let t = 0; t < 3; t += dt) { const guest = { at: from.map((v, i) => v + u[i] * V * t), way: u, much: 1 }, now = list.map((p) => madeWay(p, guest)); now.forEach((p, i) => { hit = Math.min(hit, Math.hypot(p[0] - guest.at[0], p[1] - guest.at[1], p[2] - guest.at[2])); if (last) fast = Math.max(fast, Math.hypot(p[0] - last[i][0], p[1] - last[i][1], p[2] - last[i][2]) / dt); }); last = now; }
  const gone = { at: [900, 160, 0], way: u, much: 1 }; for (const p of list) { const q = madeWay(p, gone); far = Math.max(far, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])); } assert.ok(hit > 0.9 * ROOM, `one is ${hit.toFixed(0)} m from him`); assert.ok(fast < 0.6 * V, `one leaps at ${fast.toFixed(0)} m/s`); assert.ok(far < 0.1, `${far.toFixed(2)} m`); return `${hit.toFixed(0)} m of room, the quickest at ${(fast / V).toFixed(2)} of his speed`; });
check('the card makes way as this side does', () => { const card = glsl(`${WAY_GLSL}\nvec3 asked(vec3 p) { float c; return madeWay(p, c); }`); let most = 0; for (const [p, at, w] of [[[3, 160, 9], [0, 158, 0], [1, 0, 0]], [[40, 120, -30], [60, 130, 10], [0, 0.6, 0.8]], [[-90, 170, 5], [30, 160, 0], [1, 0, 0]]]) { card.set({ uGuest: [...at, 0.8], uFlies: w }); const a = card.call('asked', p), b = madeWay(p, { at, way: w, much: 0.8 }); most = Math.max(most, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); } assert.ok(most < 1e-3, `${most} m`); });

const slugs = Object.keys(FACTS), only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
check('every aircraft of the hangar has its lights', () => { const without = slugs.filter((s) => !fs.existsSync(new URL(`../../public/finish/encounters/lights/${s}.bin`, import.meta.url))); assert.ok(slugs.length > 20 && !without.length, `none for ${without}`); return `${slugs.length}`; });
for (const slug of only ?? slugs) check(`${slug}: takes off, bursts and comes home`, () => {
  const rows = readTable(base, open(`lights/${slug}`)), part = (i) => rows[(ROW.own * COUNT + i) * 4 + 3] >> 8, sum = {}; for (let i = 0; i < COUNT; i++) sum[part(i)] = (sum[part(i)] ?? 0) + 1;
  for (const k of ['port', 'starboard', 'strobe', 'edge', 'trail', 'side', 'middle', 'ends']) assert.ok(sum[PART[k]], `no ${k}`); const lamp = (k) => { for (let i = 0; i < COUNT; i++) if (part(i) === PART[k]) return rows[(ROW.own * COUNT + i) * 4 + 2]; return 0; }; assert.ok(lamp('starboard') > 20 && lamp('port') < -20, 'its red and green lamps stand on the wrong sides');
  let hull = 0, low = Infinity; for (let i = 0; i < COUNT; i++) if (part(i) < PART.side && part(i) !== PART.trail) { hull++; low = Math.min(low, rows[(ROW.own * COUNT + i) * 4 + 1]); } assert.ok(hull > 230, `only ${hull} lights are the aircraft`); const ground = rows[(ROW.own * COUNT + Array.from({ length: COUNT }, (_, i) => i).find((i) => part(i) === PART.side)) * 4 + 1]; assert.ok(low - ground > 7 && ground > 80, `its runway lies ${(low - ground).toFixed(0)} m under it, ${ground.toFixed(0)} m over the water`);
  return `${hull} lights, ${kept(flown(rows, LEGS, LEGS.own.at - 1, slug === 'vector' ? LEGS.lasts : LEGS.sink.at + 1), jumps(rows, LEGS))}`;
});
process.exitCode = bad ? 1 : 0;
