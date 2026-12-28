/**
 * Whatever stands in a row becomes a whole house (lib/fly/finish/doorstep/facts.js, sheetOf): the homes of the painted Powell tile of verify-homes.mjs as the game packs
 * them, and invented houses under roofs as a laser tells them, some centimetres and degrees off, with and without somebody who knows them. Each is closed and lies
 * nowhere twice at every level, no window lies over a corner or behind another body, its door is there and can be reached, and it has the mass of what was told.
 *
 *   node scripts/finish/verify-doorstep-tile.mjs [NUMBER | roofs:NUMBER]     one house alone; DOORSTEP_EVERY=1: all homes of the tile (default: every sixteenth)
 */
import fs from 'node:fs';
import { register } from 'node:module';
import { gunzipSync } from 'node:zlib';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

register('../_node-resolve.mjs', import.meta.url);
const { SIDE, buildHomes, packHomes, readSite } = await import('../../lib/fly/finish/homes/build.js'), { hash, place } = await import('../../lib/fly/finish/land/streets.js'), { WORDS } = await import('../../lib/fly/finish/homes/row.js'), { solidsOf } = await import('../../lib/fly/finish/homes/solids.js');
const { lib, trial } = await import('./_doorstep-proof.mjs'), { sheetOf } = await lib('facts.js'), arg = process.argv[2], only = arg === undefined ? null : arg.startsWith('roofs:') ? { roofs: +arg.slice(6) } : { home: +arg }, EVERY = +(process.env.DOORSTEP_EVERY ?? 16), LEVELS = [0, 1, 2];

// ---- a painted suburb over the streets of a real tile, as in verify-homes.mjs
const Y = 6192, m = (40075016.7 / 2 ** 14 / 4096) * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (Y + 0.5)) / 2 ** 14)))), site = readSite(new VectorTile(new PbfReader(gunzipSync(fs.readFileSync(new URL('./fixtures/powell-14-4411-6192.pbf.gz', import.meta.url))))), m), { cell, chains } = site, rgba = new Uint8ClampedArray(SIDE * SIDE * 4), put = (i, r, g, b) => { const n = (hash(i, 1) - 0.5) * 14; rgba.set([r + n, g + n, b + n, 255], i * 4); };
for (let i = 0; i < SIDE * SIDE; i++) if (site.solid[i] === 1) put(i, 150, 146, 140); else put(i, 88, 104, 62);
const fill = (x, y, dx, dy, w, d, rgb) => { for (let v = -d / 2; v < d / 2; v += cell / 2) for (let u = -w / 2; u < w / 2; u += cell / 2) { const i = Math.floor((x + dx * u - dy * v) / cell), j = Math.floor((y + dy * u + dx * v) / cell); if (i >= 0 && j >= 0 && i < SIDE && j < SIDE) put(j * SIDE + i, ...rgb); } };
for (const c of chains) if (c.cls === 'minor' && c.lenM > 60) for (const side of [-1, 1]) for (let s = 22; s < c.lenM - 22; s += 27) { const r = hash(s, side, c.id), w = 11 + 13 * hash(s, 3, c.id), d = 8.6 + 5 * hash(s, 5, c.id), off = c.widthM / 2 + 9 + d / 2, [x, y, dx, dy] = place(c, s, side * off), [kx, ky] = place(c, s + w * 0.3, side * (c.widthM / 2 + 4.6)); if (x < 20 || y < 20 || x > SIDE * cell - 20 || y > SIDE * cell - 20) continue; fill(kx, ky, dx, dy, 5, 9.4, [178, 174, 166]); fill(x, y, dx, dy, w, d, r < 0.3 ? [122, 98, 84] : r < 0.6 ? [104, 102, 104] : [86, 88, 94]); }
const { homes } = buildHomes(site, rgba, { lat: 40.17, lon: -83.07 }), { rows } = packHomes(homes, site.T), all = rows.length / WORDS;

const bad = {}, T = [[], [], []], ms = []; let built = 0, none = 0, openings = 0;
function judge(name, make, like, at) {
  let sheet; try { sheet = make(); } catch (e) { (bad['no sheet, but an error'] ??= []).push(`${name} (${e.message.slice(0, 90)})`); return; } if (!sheet) { none++; return; }
  const r = trial(sheet, { levels: LEVELS, like, at }); built++; openings += r.holes.length; ms.push(r.ms); r.triangles.forEach((n, l) => T[l].push(n)); for (const [what, more] of r.faults) (bad[what] ??= []).push(`${name}${more ? ` (${more})` : ''}`);
}

// ---- the homes of the tile. Their roofs lie as high as those of their rows, asked at some places of each
for (let i = 0; i < all; i += EVERY) {
  if (only && i !== only.home) continue; const o = i * WORDS; if (!(rows[o + 2] & 255)) continue; const main = solidsOf(rows, o).filter((s) => !s.kind && !s.lean && s.top - s.eave > 0.3), STEPS = [-0.8, -0.3, 0.3, 0.8];
  const like = (x, z) => { const y = Math.max(...main.map((q) => { const a = Math.abs(x - q.x), b = Math.abs(z - q.z), [oa, ob] = q.along ? [q.verge, q.over] : [q.over, q.verge]; if (a > q.hw + oa || b > q.hd + ob) return -9; const half = q.along ? q.hd : q.hw, slope = (q.top - q.eave) / half, end = (q.along ? q.hw : q.hd) - (q.along ? a : b); return Math.min(q.top - (q.along ? b : a) * slope, q.hip ? q.eave + end * slope : 99); })); return y < 0 ? null : y; };
  judge(i, () => sheetOf(rows, o, { season: { leaf: (i % 3) / 2, autumn: (i % 5) / 4 } }), like, main.flatMap((s) => STEPS.flatMap((u) => STEPS.map((v) => [s.x + u * s.hw, s.z + v * s.hd]))));
}
const tile = built;

// ---- houses under measured roofs: a body, wings before and behind it, a garage, a lean-to, dormers, all of it a little off
function roofsBy(n) {
  let s = 48271 * (n + 3) % 2147483647; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), off = (v, by = 0.07) => v + (r() - 0.5) * 2 * by, between = (a, b) => a + (b - a) * r(), pitch = between(0.45, 0.95), low = r() < 0.3, eave = low ? between(2.9, 3.4) : between(5.5, 6.3), out = [];
  /** ends: is the roof hipped at from and to; sides: how much lower its gutter lies near and far. */
  const roof = (along, from, to, near, far, y, { ends = [false, false], sides = [0, 0], t = pitch } = {}) => {
    const half = (far - near) / 2, a = off(t, 0.012), b = off(t, 0.012), y0 = off(y - sides[0], 0.05), y1 = off(y - sides[1], 0.05), ridge = (y1 - y0 + b * far + a * near) / (a + b), top = y0 + a * (ridge - near), hip = (on, w) => (on ? Math.min(w, half / 1) : 0), e0 = hip(ends[0], to - from), e1 = hip(ends[1], to - from); if (top < Math.max(y0, y1) + 0.3) return;
    out.push({ along, from: off(from), to: off(to), start: off(from) + e0, end: off(to) - e1, near: off(near, 0.03), far: off(far, 0.03), ridge, top, low: [y0, y1, e0 ? off(y, 0.12) : top, e1 ? off(y, 0.12) : top] });
  };
  const W = between(10, 17), D = between(8, 12), hips = r() < 0.5, side = r() < 0.5 ? 1 : -1; roof(true, -W / 2, W / 2, -D / 2, D / 2, eave, { ends: [hips, hips] });
  { const w = between(6, 9.5), d = between(6, 12), x = side * (W / 2 + between(-w * 0.6, w * 0.45)), z = between(-3, 4), high = r() < 0.4 ? eave : between(2.8, 3.6); if (r() < 0.8) roof(r() < 0.35, ...(out.length && r() < 2 ? [z - d / 2, z + d / 2, x - w / 2, x + w / 2] : []), high, { ends: [r() < 0.4, r() < 0.4] }); }
  for (const u of [-1, 1]) if (r() < 0.6) { const w = between(3.4, 6), x = u * between(1, W / 2 - w / 2), front = D / 2 + between(0.2, 2.6); roof(false, front - between(3.5, D), front, x - w / 2, x + w / 2, r() < 0.7 ? eave : between(2.8, 3.4), { ends: [false, r() < 0.25], sides: r() < 0.2 ? [0, between(0.5, 2)] : [0, 0] }); }
  if (r() < 0.55) { const w = between(3, W - 2), x = between(-1, 1) * (W - w) / 2, d = between(1.5, 2.6); out.push({ along: true, from: x - w / 2, to: x + w / 2, start: x - w / 2, end: x + w / 2, near: D / 2 - 0.1, far: D / 2 + d, ridge: D / 2 - 0.1, top: off(3.5, 0.2), low: [3.5, off(2.75, 0.1), 3.5, 3.5] }); } // a lean-to before the door
  if (r() < 0.5) { const w = between(4, 8), d = between(2, 5); roof(false, -D / 2 - d, -D / 2 + 2, between(-3, 1) - w / 2, between(-1, 3) + w / 2, r() < 0.4 ? eave : 3, { ends: [r() < 0.4, false] }); }
  if (r() < 0.35) for (const u of [-1, 1]) roof(false, 0.5, D / 2 - 0.6, u * W * 0.22 - 0.95, u * W * 0.22 + 0.95, eave + pitch * 1.6 + 0.9);
  const fact = r() < 0.5 ? null : { storeys: low ? 1 : 2, wall: ['brick', 150, 90, 70], ...(r() < 0.5 && { base: ['stone', 120, 110, 100] }), ...(r() < 0.4 && { second: ['stone', 130, 120, 110] }), ...(r() < 0.4 && { gables: ['shakes', 140, 130, 110] }), garage: { side: side > 0 ? 'right' : 'left', doors: 1 + Math.floor(r() * 3), looks: ['side', 'front', 'court'][Math.floor(r() * 3)] }, porch: ['recess', 'along the body', 'small', 'gable', 'portico of two storeys'][Math.floor(r() * 5)], columns: Math.floor(r() * 5), ...(r() < 0.2 && { dormers: 2 }) };
  return { roofs: out, fact };
}
const heightOf = (roofs) => (x, z) => { let best = null; for (const q of roofs) { const [u, v] = q.along ? [x, z] : [z, x]; if (u < q.from || u > q.to || v < q.near || v > q.far) continue; const run = [q.ridge - q.near, q.far - q.ridge], s = v < q.ridge ? 0 : 1; let y = run[s] > 0.35 ? q.top - ((q.top - q.low[s]) / run[s]) * Math.abs(v - q.ridge) : q.top; for (const [d, l, k] of [[q.start - u, q.start - q.from, 2], [u - q.end, q.to - q.end, 3]]) if (d > 0 && l > 0.35) y = Math.min(y, q.top - ((q.top - q.low[k]) / l) * d); if (best === null || y > best) best = y; } return best; };
const GRID = Array.from({ length: 196 }, (_, k) => [-13 + (k % 14) * 2, -13 + Math.floor(k / 14) * 2]), some = [...Array(all).keys()].filter((i) => rows[i * WORDS + 2] & 255);
for (let n = 0; n < Math.round(960 / EVERY); n++) { if (only && n !== only.roofs) continue; const { roofs, fact } = roofsBy(n); judge(`roofs:${n}`, () => sheetOf(rows, some[(n * 7) % some.length] * WORDS, { roofs, fact }), heightOf(roofs), GRID); }

const mid = (l, q) => l.slice().sort((a, b) => a - b)[Math.floor(q * (l.length - 1))] ?? 0; let failed = 0; const check = (name, ok, more) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${more}`); if (!ok) failed++; };
check('homes become houses', only ? built === 1 : tile > 800 / EVERY && built - tile > 900 / EVERY && !none, `${tile} of ${all} by dice, ${built - tile} under measured roofs, ${none} without a sheet, ${openings} windows and doors`);
for (const what of ['no sheet, but an error', 'it cannot be built', 'it is not closed', 'two faces lie in one place', 'a window over a corner', 'a window behind another body', 'two windows in one place', 'it has no door', 'something stands before its door', 'another mass than its row']) check(`no house of which one must say: ${what}`, !bad[what], `${bad[what]?.length ?? 0}${bad[what] ? `: ${bad[what].slice(0, 6).join('; ')}` : ''}`);
if (!only) check('budgets', mid(T[0], 0.5) <= 15000 && mid(T[1], 0.5) <= 6000 && mid(T[2], 0.5) <= 4000, `near ${mid(T[0], 0.5)} triangles in the middle, ${mid(T[0], 1)} at most; middle distance ${mid(T[1], 0.5)}, ${mid(T[1], 1)}; beyond ${mid(T[2], 0.5)}, ${mid(T[2], 1)}; ${mid(ms, 0.5).toFixed(0)} ms a level here`);
console.log(failed ? `${failed} failed` : 'all good'); process.exit(failed ? 1 : 0);
