/**
 * SEA: the depth read from a photograph, the swell over a bottom, which swell an ocean has, foam's numbers. Node only, two seconds.
 *   node scripts/finish/verify-sea.mjs
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const { bedOf, FADE, paintWater, photoDepth, SAND_SEEN } = await import('../../lib/fly/finish/sea/bed.js');
const { packBed, solveSwell, speeds } = await import('../../lib/fly/finish/sea/swell.js');
const { seasOf } = await import('../../lib/fly/finish/sea/swells.js');

// A bottom of any tone under so much clear water, photographed: what comes back is the depth, and the tone.
const srgb = (v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
const shot = (d, tone, veil = 0) => [0, 1, 2].map((i) => srgb(SAND_SEEN[i] * tone * Math.exp(-FADE[i] * d) + veil));
const read = (...cells) => photoDepth(Uint8ClampedArray.from(cells.flatMap((c) => [...c, 255])), cells.length);
for (const d of [0.6, 1.5, 3, 5, 8, 12, 16]) for (const tone of [1, 0.6, 0.35]) {
  const r = read(shot(d, tone)); assert.ok(Math.abs(r.depth[0] - d) < 0.35 + 0.16 * d, `${d} m of water over tone ${tone} read as ${r.depth[0].toFixed(2)} m`);
  if (d < 9) assert.ok(Math.abs(r.tone[0] - tone) < 0.14, `tone ${tone} under ${d} m read as ${r.tone[0].toFixed(2)}`);
}
{ const r = read(shot(9, 0.5, 0.06)); assert.ok(r.depth[0] > 5, `haze over nine metres reads as ${r.depth[0].toFixed(1)} m, not as a flat`); }
{ const r = read([223, 228, 224], [122, 126, 125], [2, 6, 9]); assert.ok(r.trust.every((t) => t < 0.05), 'cloud, glitter and black say nothing'); }

// Water on the map: a hole stays land, a second feature fills its own.
{ const w = paintWater([{ box: [0, 0, 32, 32], rings: [Float32Array.from([0, 0, 32, 0, 32, 32, 0, 32]), Float32Array.from([8, 8, 16, 8, 16, 16, 8, 16])] }], 32, 32); assert.equal(w[4 * 32 + 4], 1); assert.equal(w[12 * 32 + 12], 0); assert.equal(w.reduce((a, b) => a + b), 32 * 32 - 64); }

// The speed of a wave of ten seconds: 15.6 m/s over the deep, the root of g d on a beach.
{ const { c } = speeds(10); assert.ok(Math.abs(c[799] - 15.6) < 0.1); assert.ok(Math.abs(c[4] - Math.sqrt(9.81)) < 0.15); }

// A straight beach, the swell comes in at 45 degrees: over the shallows its crests lie nearly along the beach (Snell), it grows, it breaks at three quarters of the depth.
const W = 256, cell = 9, periodS = 11, beach = new Float32Array(W * W); for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) beach[z * W + x] = z > 236 ? 0 : (236.5 - z) * cell * 0.03;
const slant = solveSwell({ depth: beach, w: W, h: W, cell, toward: [Math.SQRT1_2, Math.SQRT1_2], periodS, height: 2 });
{
  const { c } = speeds(periodS), way = (x, z) => { const i = z * W + x, gx = Math.SQRT1_2 / slant.c0 + (slant.late[i + 1] - slant.late[i - 1]) / (2 * cell), gz = Math.SQRT1_2 / slant.c0 + (slant.late[i + W] - slant.late[i - W]) / (2 * cell); return (Math.atan2(gx, gz) * 180) / Math.PI; };
  assert.ok(Math.abs(way(60, 30) - 45) < 6, `out at sea it runs as it came: ${way(60, 30).toFixed(0)} degrees`);
  const d = beach[224 * W + 150] + 0.75, want = (Math.asin((Math.SQRT1_2 * c[Math.round(d * 4)]) / slant.c0) * 180) / Math.PI; assert.ok(Math.abs(way(150, 224) - want) < 7, `over ${d.toFixed(1)} m it runs at ${way(150, 224).toFixed(0)} degrees, Snell says ${want.toFixed(0)}`);
  const col = (z) => z * W + 150; assert.ok(slant.tall[col(228)] > 1.15 * slant.tall[col(150)], 'it grows as it comes in');
  let first = 0; for (let z = 100; z < 236 && !first; z++) if (slant.tall[col(z)] > 0.78 * slant.least[col(z)]) first = beach[col(z)]; assert.ok(first > 1.2 && first < 3.2, `a swell of two metres breaks in ${first.toFixed(1)} m of water`);
  assert.ok(slant.froth[col(234)] > 0.3 && slant.froth[col(150)] === 0, 'white water on the beach, none out at sea');
  const data = packBed({ depth: beach, tone: new Float32Array(W * W).fill(0.7), sure: new Float32Array(W * W), shore: new Float32Array(W * W) }, slant, W, W, cell); assert.equal(data.length, W * W * 8);
}
// An island: the swell goes round it, late, and is weak in its lee; a bay behind land gets nothing of it.
{
  const sea = new Float32Array(W * W).fill(60); for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) if (Math.hypot(x - 128, z - 110) < 26) sea[z * W + x] = 0;
  const s = solveSwell({ depth: sea, w: W, h: W, cell, toward: [0, 1], periodS, height: 2 }), at = (x, z) => z * W + x; assert.ok(s.known[at(128, 145)], 'it reaches the lee'); assert.ok(s.tall[at(128, 145)] < 0.35 * s.tall[at(128, 60)] && s.late[at(128, 145)] > 1, 'late and low');
}
// A lagoon: white water on the reef, calm behind it.
{
  const reef = new Float32Array(W * W); for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) reef[z * W + x] = z < 120 ? Math.min(120, 1 + (120 - z) * 2.5) : z < 136 ? 0.4 : 6;
  const s = solveSwell({ depth: reef, w: W, h: W, cell, toward: [0, 1], periodS: 13, height: 2.5 }), H = (z) => Math.min(s.tall[z * W + 128], 0.78 * s.least[z * W + 128]); assert.ok(s.froth[124 * W + 128] > 0.4); assert.ok(H(118) > 1.5 && H(200) < 0.12, `${H(118).toFixed(1)} m before the reef, ${H(200).toFixed(2)} m in the lagoon`);
}
// bedOf: Dean's beach where the water is murky.
{ const n = 64, water = new Uint8Array(n * n), rgba = new Uint8ClampedArray(n * n * 4).fill(40); for (let z = 0; z < 40; z++) water.fill(1, z * n, z * n + n); const b = bedOf({ rgba, water, w: n, h: n, cell: 9, clear: 0.1 }); assert.ok(b.depth[39 * n + 30] < 2 && b.depth[20 * n + 30] > 2.5 && b.depth[2 * n + 30] > b.depth[20 * n + 30]); }

// The oceans.
const near = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
{ const north = seasOf(21.67, -158.05, 10, 6, 70), south = seasOf(21.27, -157.83, 190, 6, 70); assert.ok(near(north.from, 320) < 25 && north.height > 2.3 && north.periodS > 13); assert.ok(near(south.from, 185) < 25 && south.periodS > 13); }
{ const lake = seasOf(41.9, -87, 200, 8, 330); assert.ok(lake.local && near(lake.from, 330) < 1 && lake.periodS < 8); }
for (const [lat, lon] of [[39.6, -9.08], [-16.5, -151.7], [-33.9, 151.28], [36.3, -121.9], [4.2, 73.5], [-22.98, -43.2]]) { const s = seasOf(lat, lon, 0, 5, 90); assert.ok(!s.local && s.height > 0.8 && s.periodS > 8, `${lat} ${lon}`); }

// ---- the lagoon's keeper: a swell to each window, a worker that fails, a card that has forgotten everything ----
{
  const check = (what, ok, more = '') => assert.ok(ok, what + '  ' + more);
  const sent = [], hired = []; globalThis.Worker = class { constructor() { hired.push(this); } postMessage(m) { sent.push(m); } terminate() { this.gone = true; } };
  const { BedMap, BED_UNIFORMS } = await import('../../lib/fly/finish/sea/bed-map.js'), made = [], none = () => {};
  const renderer = { initRenderTarget: () => made.push(1), getContext: () => ({ texSubImage3D: none }), properties: { get: () => ({ __webglTexture: {} }) }, state: { activeTexture: none, bindTexture: none, pixelStorei: none } };
  const bed = new BedMap(() => 'https://x/{z}/{y}/{x}'), K = 1.33, eye = { x: -9.68e6, z: -5.30e6 }; let now = 1; bed.start(renderer); // the southern shore of Lake Michigan
  const go = (sec, more = {}) => { for (const end = now + sec; now < end; now += 0.05) bed.update({ renderer, now, time: now, dt: 0.05, eye, look: { x: 0, y: -0.1, z: -1 }, high: 300, k: K, lat: 41.7, lon: -87, day: 359, wind: 12, windFrom: 350, clear: 0.6, anchor: { x: eye.x, z: eye.z }, held: false, wet: true, ...more }); };
  const answer = (o = {}) => { for (const m of sent.splice(0)) bed._land({ id: m.id, data: new Uint16Array(2 * (256 * m.n) ** 2 * 4), surf: null, ms: 9, seen: 1, short: false, ...o }); };
  bed.reset(); go(1.2, { known: false, wind: 3, windFrom: 180 }); const early = sent.length; go(0.3); const first = sent[0]?.swell;
  check('after a jump the lagoon waits for the wind of the new place, not long', early === 0 && first && Math.abs(first.toward[1] - Math.cos((10 * Math.PI) / 180)) < 0.02, JSON.stringify(first?.toward.map((v) => +v.toFixed(2))));
  answer(); go(4); answer(); go(4); answer(); go(3); const live = () => bed.slots.filter((s) => s.state === 'live'), old = bed.swell, stood = live().length;
  check('it stands, and nothing more is asked for', bed.settled && stood === 2 && sent.length === 0, `${stood} windows`);
  let least = 9, worst = 0; const step = (sec, more) => { for (const end = now + sec; now < end;) { go(0.05, more); if (sent.length) answer(); least = Math.min(least, live().length); const w = BED_UNIFORMS.uSeaBedAt.value.map((v) => v.w); worst = Math.max(worst, 1 - Math.max(...w)); } };
  step(12, { windFrom: 80, wind: 11 }); check('the wind turns: new windows stand over the old ones before those go', bed.swell !== old && live().every((s) => s.swell === bed.swell) && least >= 2 && worst === 0, `least ${least}`);
  const far = bed.swell; step(8, { windFrom: 84, wind: 11.3, eye: { x: eye.x + 9e5, z: eye.z } }); check('nine hundred kilometres on over the same sea nothing is thrown away', bed.swell === far);
  bed.reset(); go(0.3); hired.at(-1).onerror({ message: 'no script' }); go(1); const waits = bed.settled; go(3); hired.at(-1).onerror({ message: 'no script' }); go(0.1);
  check('a worker that does not come: hired once more, then the curtain waits no longer', !waits && hired.length === 2 && bed.settled, `${hired.length} hired`);
  go(31); check('and it is tried again after a rest', hired.length === 3 && sent.length > 0); sent.length = 0;
  const n = made.length; bed.restore(renderer); go(0.3); check('a card that has forgotten everything gets its texture anew, and the bed is asked for again', made.length === n + 1 && sent.length === 1);
  // A jump on a busy PC: the worker is slow, not dead, and the photographs of the first window are late. Hired anew after 14 s all its work was lost, and until then a window without a photograph lay there: a dark blue lagoon.
  const slow = (work, sec) => { const jobs = []; let free = now, blue = 0, stood_ = null; const from = now;
    for (const end = now + sec; now < end;) { go(0.05, { lat: -16.6, lon: -151.8, clear: 1 }); for (const m of sent.splice(0)) { free = Math.max(free, now) + work * (m.n === 2 ? 0.25 : 1); jobs.push({ m, t: free, by: hired.at(-1) }); }
      for (const j of jobs) if (NEWS && !j.told && !j.by.gone && now >= j.t - work * 0.5) { j.told = true; j.by.onmessage({ data: { id: j.m.id, busy: true } }); }
      while (jobs[0]?.t <= now) { const { m, by } = jobs.shift(); if (!by.gone) by.onmessage({ data: m.n === 2 ? { id: m.id, bare: true, data: new Uint16Array(2 * 512 ** 2 * 4), surf: null, short: 4, seen: 0 } : { id: m.id, data: new Uint16Array(2 * 1024 ** 2 * 4), surf: null, short: 0, seen: 0.05 } }); }
      if (live().some((s) => s.n === 2)) blue += 0.05; if (stood_ === null && live().some((s) => s.z === 14 && s.fade >= 1)) stood_ = now - from; }
    return { blue: +blue.toFixed(1), stood: stood_ && +stood_.toFixed(1), hired: hired.length }; };
  const NEWS = /busy: true/.test((await import('node:fs')).readFileSync(new URL('../../lib/fly/finish/sea/bed.worker.js', import.meta.url), 'utf8'));
  bed.reset(); const men = hired.length, busy = slow(9, 45); check('a slow worker is not a dead one: the lagoon stands after its own time, never without its photograph', busy.blue === 0 && busy.hired === men && busy.stood < 16, JSON.stringify({ ...busy, men }));
  // A slow line: for twelve seconds no photograph at all. Both windows say so in the same moment; that is no broken worker, and they are asked for again at once.
  bed.reset(); { const from = now, jobs = []; let stood_ = null; while (now < from + 30 && stood_ === null) { go(0.05, { lat: -16.6, lon: -151.8, clear: 1 }); for (const m of sent.splice(0)) { const late = now + (m.n === 2 ? 4.5 : 8), here = from + 12; jobs.push({ m, bare: late < here, t: late < here ? late : Math.max(now, here) + 0.8 }); }
      for (const j of jobs.filter((q) => q.t <= now)) { jobs.splice(jobs.indexOf(j), 1); bed._land(j.bare ? { id: j.m.id, bare: true } : { id: j.m.id, data: new Uint16Array(2 * (256 * j.m.n) ** 2 * 4), surf: null, short: 0, ms: 1 }); } if (live().some((s) => s.fade >= 1)) stood_ = now - from; }
    check('photographs that come after twelve seconds: the lagoon stands soon after them', stood_ && stood_ < 20, `${stood_?.toFixed(1) ?? 'more than 30'} s`); }
  // A window that stands with a coarse photograph is asked for again; if that fails, once more, and not for ever.
  bed.reset(); { let near = 0; const back = (more) => { for (const m of sent.splice(0)) { const again = m.z === 14 && near++ > 0; bed._land({ id: m.id, ...(again ? { error: 'photo' } : { data: new Uint16Array(2 * (256 * m.n) ** 2 * 4), surf: null, short: m.z === 14 ? 1 : 0, ms: 1 }), ...more }); } };
    for (let i = 0; i < 300; i++) { go(0.2); back(); } check('a repeat that fails is repeated', near > 2 && near <= 4, `${near} times asked in a minute`); go(60); back(); check('and in the end the coarse picture stays', near <= 4 && live().some((s) => s.z === 14), `${near}`); }
  bed.reset(); go(1, { known: false }); hired.at(-1).onerror({ message: 'gone' }); bed.reset(); sent.length = 0; go(0.3); const asked = sent.length; go(3); check('a jump while a new worker is on its way: he comes at once, and what he was asked is not thrown away', asked === 1 && hired.length === men + 1, `${asked} asked, ${hired.length - men} hired`);
}
// ---- which water program a tile gets: by its lowest ground, on the terrain's own geometry with its skirt; flat land is two triangles without a vertex inside ----
{
  const T = await import('three'), { lowestGround } = await import('../../lib/fly/finish/land/tile-hook.js'), tiles = await import('../../lib/fly/vendor/three-tile/index.js'), Tile = Object.values(tiles).find((c) => typeof c === 'function' && c.prototype?.setAttributes);
  const lowOf = (n, height, z = 14) => {
    const P = [], U = [], N = [], I = []; for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) { P.push(x / n - 0.5, 0.5 - y / n, height(x / n, y / n)); U.push(x / n, 1 - y / n); N.push(0, 0, 1); }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = y * (n + 1) + x; I.push(a, a + n + 1, a + 1, a + n + 1, a + n + 2, a + 1); }
    const geometry = new Tile().setAttributes({ attributes: { position: { value: new Float32Array(P), size: 3 }, texcoord: { value: new Float32Array(U), size: 2 }, normal: { value: new Float32Array(N), size: 3 } }, indices: new Uint32Array(I) }, z);
    const m = new T.Object3D(); m.rotation.x = -Math.PI / 2; m.scale.set(2400, 2400, 1); m.updateMatrixWorld(); let deep = Infinity; for (let i = 0; i < geometry.attributes.position.count; i++) deep = Math.min(deep, geometry.attributes.position.getZ(i)); return [lowestGround({ geometry, matrixWorld: m.matrixWorld }), deep];
  };
  const [flat, skirt] = lowOf(1, () => 231), [sea_] = lowOf(1, () => 0), [valley] = lowOf(8, (x) => 40 + 200 * Math.abs(x - 0.5)), [mouth] = lowOf(8, (x) => 300 * x);
  assert.ok(skirt < 0 && Math.abs(flat - 231) < 0.01 && Math.abs(sea_) < 0.01 && Math.abs(valley - 40) < 0.01 && Math.abs(mouth) < 0.01, JSON.stringify({ flat, skirt, sea_, valley, mouth }));
}
console.log('PASS  sea: depth from a photograph, haze, a beach, an island, a lagoon, the swells of six coasts, windows with a swell of their own, a worker that fails, the water program of a tile');
