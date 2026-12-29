// The launch by its numbers (lib/fly/finish/rocket/): the way up, the column, the way home, the chase, the files. Nothing is drawn here.
import fs from 'node:fs';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
register('../_node-resolve.mjs', import.meta.url);
const at = (f) => import(new URL('../../' + f, import.meta.url).href), R = 'lib/fly/finish/rocket/';
const [{ EVENTS, ascent, power }, { columnAt, COUNT, ROWS }, { trenchAt }, { TOUCH, wayHome }, { unpack }, { loops }, { medalFor }, { SITES, siteNear }, { FlightCore }, { AIRFRAMES }, { FINISH_ROCKET }, { chaseBot }, { Vector3, Vector4 }] = await Promise.all([at(R + 'ascent.js'), at(R + 'column.js'), at(R + 'trench.js'), at(R + 'return.js'), at(R + 'body.js'), at(R + 'sound.js'), at(R + 'chase.js'), at(R + 'sites.js'), at('lib/fly/finish/flight/core.js'), at('lib/fly/finish/flight/airframes.js'), at('lib/fly/fly-constants.js'), import('./_rocket-hand.mjs'), import('three')]);
for (const f of ['eyes', 'label', 'glow', 'flame', 'view', 'billow', 'smoke-glsl']) await at(R + f + '.js'); // a line that does not parse is found here, not in the build
let bad = 0; const ok = (yes, what) => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'FAIL', what); }, FT = 3.28084;

ok(typeof FINISH_ROCKET.enabled === 'boolean', 'the switch is there');
let last = -1, up = true; for (let t = 0; t < 104; t += 0.1) { const y = ascent(t, {}).y; if (y < last) up = false; last = y; }
ok(up, 'it never sinks on its way up'); ok(ascent(8, {}).y < 130, `slow and heavy: ${ascent(8, {}).y.toFixed(0)} m after eight seconds`);
let t25 = 0; while (ascent(t25, {}).y * FT < 25000) t25 += 0.1; ok(t25 > 54 && t25 < 66, `25,000 ft after ${t25.toFixed(1)} s`);
ok(power(-4) === 0 && power(10) > 1.5 && power(90) < 0.6 && power(110) === 0, 'silent before, loudest with the solids, silent after');

const data = new Float32Array(COUNT * ROWS * 4); let whole = true, climbs = true, wide = true;
for (const t of [0.1, 4.5, 9, 30, 72, 104, 160, 240, 400]) { const { y0, y1 } = columnAt(t, 6, -4, data, 105); if (!(y1 > y0)) climbs = false; for (let i = 0; i < COUNT * 12; i++) if (!Number.isFinite(data[i])) whole = false; for (let j = 0; j < COUNT; j++) if (!(data[j * 4 + 2] > 1)) wide = false; }
ok(whole, 'the column has only numbers in it'); ok(climbs && wide, 'every height has its one puff, and it has a width');
const lobes = Array.from({ length: 12 }, () => new Vector4()), box = [new Vector4(), new Vector4()]; let held = true; for (const t of [-60, -2, 1, 5, 9, 40, 120, 200, 228, 240, 262, 300]) { const n = trenchAt(t, 5, 3, lobes, box, { x: 5830, z: 13620 }); for (const o of lobes) { if (![o.x, o.y, o.z, o.w].every(Number.isFinite)) held = false; if (n && o.w > 0.5 && (o.x - o.w < box[0].x - 0.01 || o.y + o.w > box[1].y + 0.01)) held = false; } }
ok(held, 'the puffs lie in the box they are drawn in');
let vast = 0; for (const t of [-60, -10, 175, 200, 300]) if (!trenchAt(t, 5, 3, lobes, box, { x: 5830, z: 13620 })) vast = Math.max(vast, Math.abs(box[1].x - box[0].x)); ok(vast < 1, `and without puffs there is no box: the picture is not walked through for nothing (${vast} m wide)`);

const home = { x: 5830, z: 13620 }, way = wayHome(home); let jump = 0, fast = 0; for (let t = 105; t < TOUCH; t += 0.05) { const a = way.at(t, {}), b = way.at(t + 0.05, {}); jump = Math.max(jump, Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.05); fast = Math.max(fast, Math.hypot(b.vx - a.vx, b.vy - a.vy, b.vz - a.vz) / 0.05); }
const s = ascent(105, {}), h0 = way.at(105, {}), end = way.at(TOUCH, {}); ok(Math.hypot(s.x - h0.x, s.y - h0.y, s.z - h0.z) < 1, 'the way home begins where the way up ends'); ok(jump < 1500 && fast < 100, `no leap on it: at most ${jump.toFixed(0)} m/s and ${(fast / 9.81).toFixed(1)} g`);
ok(Math.hypot(end.x - home.x, end.z - home.z) < 0.1 && end.y < 3 && way.at(TOUCH - 0.02, {}).vy > -2.5, 'it stands on its place, set down softly'); ok(TOUCH <= 240, `home after ${TOUCH} s, less than four minutes`);
let under = false; for (let t = 200; t < TOUCH; t += 0.1) if (way.at(t, {}).y < 1.5) under = true; ok(!under, 'and never under the ground');

for (const [name, join, most] of [['fighter', 29, [23000, 32000]]]) { // the owner of a Vector who flies it well
  const c = new FlightCore(AIRFRAMES[name]), a = ascent(join, {}); c.pos.set(a.x + 500, 250, a.z + 1500); c.set(330, (342 * Math.PI) / 180, 0, 250); c.demand = c.spool = 1; const hand = chaseBot(c, (t) => ascent(t, {}), [-70, -30, 80]), cmd = { turn: 0, pitch: 0, roll: 0, brake: 0, power: 1, preset: 'boost' }; let high = 0;
  for (let t = join; t < 90; t += 1 / 60) { hand(t, cmd); c.step(1 / 60, cmd); const q = ascent(t, {}); if (Math.hypot(q.x - c.pos.x, q.y - c.pos.y, q.z - c.pos.z) < 500) high = c.pos.y * FT; }
  ok(high > most[0] && high < most[1], `a ${name} flown well stays with it to ${Math.round(high)} ft`); ok(medalFor(high) !== null && medalFor(9000) === null, 'and that is worth a medal');
}
{ const { ColumnView } = await at(R + 'view.js'), v = new ColumnView({ noise: null, billows: null }), eye = new Vector3(0, 300, 9000), burns = (t) => { v.update({ t, wx: 3, wz: -1, eye, px: 0.001, end: EVENTS.apart }); return v.flame.mesh.visible; };
  ok(burns(EVENTS.apart - 0.1) && !burns(EVENTS.apart + 0.1) && !burns(EVENTS.second - 0.05) && burns(EVENTS.second + 0.05) && burns(186), 'the engine of the second stage burns from the second it is said to, and on'); }
let bytes = 0; const parts = {}; for (const f of ['vehicle', 'pad', 'home']) { const b = fs.readFileSync(new URL(`../../public/finish/rocket/${f}.bin`, import.meta.url)); bytes += b.length; Object.assign(parts, unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); }
ok(bytes < 12e6, `its files: ${(bytes / 1e6).toFixed(2)} MB of 12`); ok(new Set([0, 1, 2, 3].map((i) => parts['first' + (i || '')].attributes.position.count)).size === 1, 'the four poses of the first stage have the same points');
const make = loops(24000); let r, n = 0; while (!(r = make.next()).done) n++; const peak = Math.max(...Object.values(r.value).map((l) => l[0].reduce((m, v) => Math.max(m, Math.abs(v)), 0))); ok(peak > 0.3 && peak <= 1.2 && n > 40, `the roar is made in ${n} slices and does not clip (${peak.toFixed(2)})`);
ok(siteNear(28.6, -80.6)?.id === SITES[0].id && siteNear(40, -83) === null, 'nothing of it far from its pad');
console.log(bad ? `${bad} FAILED` : 'rocket: all good'); process.exit(bad ? 1 : 0);
