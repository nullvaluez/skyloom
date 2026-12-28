/** The world round whoever has come down into it (lib/fly/finish/foot/world/): the one number everything of it goes by, and what the eye makes of the hour. */
import { check, imp } from './_physics-world.mjs';
import { outing } from './_foot-outing.mjs';

const { DOWN, downWanted, stepDown } = await imp('finish/foot/world/down.js'), { seenBelow } = await imp('finish/foot/world/sees.js'), { displayAt } = await imp('finish/image/display.js'), num = (v) => v.toFixed(3);

// ---- runtime.foot.down through a whole outing: the jump, the walk, the quick way up ----
const seen = { most: 0, seat: 0, high: 0, back: 0 }, o = outing({ place: { x: -9249000, z: -4891500 }, land: () => 280, at: { agl: 600 }, sec: 200, script(q) {
  const { foot } = q, down = foot.down ?? 0, dt = q.t - (q.was ?? q.t);
  if (q.t > 0.5 && !q.jed) { q.jed = true; q.service.begin(); }
  if (foot.mode === 'sill' && foot.since > 1.5 && !q.gone) { q.gone = true; q.press('j'); }
  if (dt > 0) seen.most = Math.max(seen.most, Math.abs(down - q.last) / dt);
  if (!q.gone) seen.seat = Math.max(seen.seat, down); else if (foot.on && foot.agl > DOWN.from) seen.high = Math.max(seen.high, down);
  if (foot.mode === 'canopy') { if (down < q.last - 1e-9) seen.back++; if (foot.agl < 60 && seen.at60 === undefined) seen.at60 = down; }
  if (foot.mode === 'touch' && seen.touch === undefined) seen.touch = down;
  if (foot.mode === 'walk') { seen.walk = down; if (foot.since > 2 && !q.up) { q.up = true; q.press('escape'); } }
  if (q.up && !foot.on) { q.sat ??= q.t; if (q.t > q.sat + 3) { seen.after = down; q.over = true; } }
  q.last = down; q.was = q.t;
} });
check('nothing of it in the seat, on the edge and over 150 m', seen.seat === 0 && seen.high === 0, JSON.stringify(seen, (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));
check('it comes with the height that is left, never back, half way at some 60 m', seen.back === 0 && seen.at60 > 0.4 && seen.at60 < 0.9, num(seen.at60 ?? -1));
check('all there when the feet touch, and while he walks', seen.touch > 0.98 && seen.walk === 1, num(seen.touch ?? -1));
check('gone in the seat', seen.after === 0);
check('never more than 1.15 a second: nobody sees it come', seen.most <= 1.15 && DOWN.most <= 1.15, num(seen.most));
o.service.dispose();

// ---- places one gets to by other ways ----
check('a high roof is ground like any other', downWanted({ on: true, mode: 'walk', agl: 0 }) === 1 && downWanted({ on: true, mode: 'canopy', agl: 4 }) === 1 && downWanted({ on: true, mode: 'canopy', agl: 200 }) === 0);
check('over the edge of it one is in the air again, without a step', (() => { let v = 1, most = 0; for (let i = 0; i < 90; i++) { const next = stepDown(v, { on: true, mode: 'fall', agl: 220 }, 1 / 30); most = Math.max(most, v - next); v = next; } return v === 0 && most <= DOWN.most / 30 + 1e-9; })());
check('who leans over the edge of an aircraft that flies low is still in the air', downWanted({ on: true, mode: 'sill', agl: 40 }) === 0 && downWanted({ on: false, mode: 'walk', agl: 0 }) === 0);
check('climbing out of a parked aircraft and back into it', downWanted({ on: true, mode: 'out', since: 0 }) === 0 && downWanted({ on: true, mode: 'out', since: 4 }) === 1 && downWanted({ on: true, mode: 'in', since: 0 }) === 1 && downWanted({ on: true, mode: 'in', since: 2 }) === 0);
check('on the hook it goes with the height, on the quick way with the time', downWanted({ on: true, mode: 'rise', phase: 'line', agl: 0 }) === 1 && downWanted({ on: true, mode: 'rise', phase: 'line', agl: 160 }) === 0 && downWanted({ on: true, mode: 'rise', phase: 'flies', agl: 0, since: 2 }) === 0);

// ---- the numbers of the last pass ----
const same = (a, b) => Object.keys(a).every((k) => a[k] === b[k]);
check('in the air the hour keeps every number', [-12, 0, 7, 25, 60].every((deg) => same(displayAt(deg), seenBelow(displayAt(deg), 0, 0))));
// On photographs from eye height a lawn in the shade reads L 14 to 31 and a trunk 1 to 9, by night an unlit lawn 0 to 7. In the game, 28 December 2026 on the card, they read 35 to 42, 38 and 22: the last pass lifts what is dark,
// as it must for a wood under a bright sky seen from the air. In stops, for a shaded lawn two under middle grey, and for one by night three under it:
const lifted = (o, dark) => Math.min(o.lift * 0.5 * Math.log(1 + Math.exp((o.liftAt - dark) / 0.5)), 2.2), by = (deg, dark, night) => [lifted(displayAt(deg), dark), lifted(seenBelow(displayAt(deg), 1, night), dark)];
{ const rows = [5, 8, 12, 30, 60].map((deg) => by(deg, -2, 0)); check('by day a shade stays a shade for one who stands beside it, and is no black hole', rows.every(([air, here]) => here < 0.62 * air && here > 0.5 && here < 0.8), rows.map(([air, here]) => `${num(here)} for ${num(air)}`).join(', ')); }
{ const rows = [-9, -12, -30].map((deg) => by(deg, -3, 1)); check('by night what no lamp lights is dark', rows.every(([air, here]) => here < 0.16 && here < 0.25 * air), rows.map(([air, here]) => `${num(here)} for ${num(air)}`).join(', ')); }
check('and the glare of the lens is less, by day', [5, 12, 30].every((deg) => seenBelow(displayAt(deg), 1, 0).glare < displayAt(deg).glare));
{ // ---- the lamps at the doors
  const { LAMPS, burns, nearLamps } = await imp('finish/foot/world/lamps.js'), fs = await import('node:fs'), glass = fs.readFileSync(new URL('../../lib/fly/finish/doorstep/doorstep-glsl.js', import.meta.url), 'utf8');
  const row = Array.from({ length: 24 }, (_, i) => ({ x: i * 9 * 1.31, y: 2, z: (i % 2 ? 7 : -7) * 1.31, waits: i % 5 < 2, there: 1 })), out = [], sum = () => out.reduce((s, o) => s + o[3], 0); let most = 0, was = null, one = 0, before = new Map();
  for (let i = 0; i <= 4000; i++) { nearLamps(row, { x: (i / 4000) * 180 * 1.31, z: 0 }, 1.31, out); const now = new Map(out.map((o) => [o[0], o[3]])); for (const key of new Set([...now.keys(), ...before.keys()])) if (i) one = Math.max(one, Math.abs((now.get(key) ?? 0) - (before.get(key) ?? 0))); before = now; const s = sum(); if (was !== null) most = Math.max(most, Math.abs(s - was)); was = s; }
  check('lamps at the doors come and go by and by while he walks past them', out.length === LAMPS && one < 0.09, `${one.toFixed(3)} of one lamp in a step of 4.5 cm at most`);
  check('the glass of a lamp and its light go on together', /fract\(vWho\.y \* 57\.\) < \.4 \? smoothstep\(13\., 11\.6,/.test(glass) && burns({ waits: true }, 14) === 0 && burns({ waits: true }, 11) === 1 && burns({ waits: false }, 40) === 1);
}
{ // ---- tall grass round him has the colours of plants, whatever lay there when the photograph was taken: the very lines of nature/turf.js
  const { glsl } = await import('./_glsl-run.mjs'), fs = await import('node:fs'), turf = fs.readFileSync(new URL('../../lib/fly/finish/nature/turf.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n'), from = turf.indexOf('    // Dead blades among the living'), lines = turf.slice(from, turf.indexOf('light = mix(.52, 1.22, t)', from)).replace(/\$\{FOOT_GROUND_ON \? `([\s\S]*?)` : ''\}/g, '$1').replace(/\$\{[^}]*LIFT[^}]*\}/g, '.05');
  const g = glsl(`const vec3 Y = vec3(.2126, .7152, .0722); uniform vec3 uIn; uniform float uGreen, uStraw, uRest, uPatch, uRaise; vec3 c; float wfRaise(float d) { return uRaise; } float turfOwn(float d) { return smoothstep(0., .07, wfRaise(d)); }
void blade(vec4 q) { float green = uGreen, straw = uStraw, rest = uRest, patches = uPatch, flatD = 3.; c = uIn; ${lines} }`);
  const of = (rgb, { raise = 0.1, green = 0, straw = 0, x = 0.9 } = {}) => { g.set({ uIn: rgb.map((v) => (v / 255) ** 2.2), uGreen: green, uStraw: straw, uRest: 0.6, uPatch: 0.5, uRaise: raise }); g.call('blade', [x, 0.5, 0.5, 0.5]); return g.get('c'); }, lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const odd = { 'a blue tarpaulin': [40, 95, 190], 'a blue car': [60, 80, 130], 'a pool': [90, 190, 215], 'a red roof': [165, 60, 50], 'a violet awning': [120, 60, 150], 'the blue shade of a tree': [52, 62, 78] }, plants = { 'a green lawn': [92, 110, 60], 'winter straw': [168, 150, 112], 'grey December grass': [118, 114, 100], 'dead leaves': [140, 110, 80] };
  const plant = (c) => c[2] < 0.72 * Math.max(c[0], c[1]) && c[0] < 1.9 * c[1], wrong = []; for (const [n, rgb] of Object.entries(odd)) for (const straw of [0, 1]) for (const x of [0.02, 0.9]) { const c = of(rgb, { straw, x }); if (!plant(c)) wrong.push(`${n} ${c.map(num).join(' ')}`); }
  check('blades of tall grass are never blue, red or violet', wrong.length === 0, wrong.length ? `${wrong.length} of 24: ${wrong.slice(0, 3).join('; ')}` : 'six things under them, four blades each');
  const kept = Object.values(odd).map((rgb) => lum(of(rgb)) / Math.max(1e-6, lum(rgb.map((v) => (v / 255) ** 2.2)))); check('and as light or dark as what lay there', kept.every((k) => k > 0.75 && k < 1.2), kept.map((v) => v.toFixed(2)).join(' '));
  const moved = Math.max(...Object.values(plants).flatMap((rgb) => { const a = of(rgb), b = of(rgb, { raise: 0 }); return a.map((v, i) => Math.abs(v / b[i] - 1)); })); check('what looks like grass already stays what it was, and so does all grass seen from an aircraft', moved < 1e-6 && Object.values(odd).every((rgb) => { const a = of(rgb, { raise: 0 }), old = rgb.map((v) => (v / 255) ** 2.2), y = lum(old), tint = [1.18, 1.03, 0.55], w = 0.45 * 0.3; return a.every((v, i) => Math.abs(v - (old[i] + (y * tint[i] - old[i]) * w)) < 1e-6); }), `${moved.toExponential(1)}`);
}
{ // ---- his own breath is a wisp under his nose: it may never lie over the picture like a mist (it did: the lower half of a wood was fog)
  const { glsl } = await import('./_glsl-run.mjs'), { BREATH, createAir } = await imp('finish/foot/world/air.js'), air = createAir(), { vertexShader, defines } = air.meshes.find((m) => m.name === 'foot-breath').material, geo = air.meshes.find((m) => m.name === 'foot-breath').geometry, ones = geo.attributes.aOne.array, n = geo.instanceCount;
  const g = glsl(`uniform mat4 projectionMatrix, viewMatrix; uniform vec3 position, cameraPosition; vec4 gl_Position; ${vertexShader.replace(/precision[^;]*;/g, '').replace(/attribute/g, 'uniform')}`, { defines: Object.fromEntries(Object.entries(defines).map(([k, v]) => [k, String(v)])) });
  const F = 1 / Math.tan((50 * Math.PI) / 360), W = 32 / 9; g.set({ projectionMatrix: { cols: [[F / W, 0, 0, 0], [0, F, 0, 0], [0, 0, -1, -1], [0, 0, -0.02, 0]] }, viewMatrix: { cols: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]] }, cameraPosition: [0, 0, 0], uAhead: [0, -0.12, -0.99], uAir: [0.2, 0, 0.1, 1] });
  let most = 0, over = 0; for (let age = 0.05; age < 3.4; age += 0.05) { const px = []; for (let i = 0; i < n; i++) { g.set({ aOne: [...ones.slice(i * 4, i * 4 + 4)], uMouth: [0, -0.104, -0.158, age] }); const at = [[-1, -1], [1, 1]].map(([x, y]) => { g.set({ position: [x, y, 0] }); g.call('main'); const q = g.get('gl_Position'); return [q[0] / q[3], q[1] / q[3]]; }), a = g.get('vA'); if (a > 0) px.push([(at[0][0] + at[1][0]) / 2, (at[0][1] + at[1][1]) / 2, Math.abs(at[1][0] - at[0][0]) / 2, Math.abs(at[1][1] - at[0][1]) / 2, a * (BREATH.thick ?? 0.085)]); }
    let sum = 0, high = 0; for (let y = -0.975; y < 1; y += 0.05) for (let x = -0.975; x < 1; x += 0.05) { let left = 1; for (const [cx, cy, rx, ry, a] of px) { const r = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; if (r < 1) left *= 1 - a * Math.exp(-3.2 * r); } sum += 1 - left; if (y > -0.25) high = Math.max(high, 1 - left); } most = Math.max(most, sum / 1600); over = Math.max(over, high); }
  check('his breath hides next to nothing of the picture, and nothing of its upper half', most < 0.006 && over < 0.03, `${(most * 100).toFixed(2)} % of the picture's light at most, ${(over * 100).toFixed(1)} % at one place of the upper two thirds`); air.dispose();
}
