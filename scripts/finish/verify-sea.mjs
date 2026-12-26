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
console.log('PASS  sea: depth from a photograph, haze, a beach, an island, a lagoon, the swells of six coasts');
