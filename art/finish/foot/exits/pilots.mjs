/**
 * What goes out of one's own cockpit with whoever gets up in it: node art/finish/foot/exits/pilots.mjs -> public/finish/foot/exits/pilots.json, for every aircraft one leaves out of its cockpit.
 *   his    the pilot: what is made of glove, suit or skin, and every piece that lies on that or on such a piece: belts, buckles, kneeboard, hose, seams
 *   print  the same of what is written and drawn on things
 *   gap    what stands in the boxes of the type (lib/fly/finish/foot/exit/looks.js): the door of the Cessna, walls that lie under the skin of a hull
 * As triangles of the file, [first, how many, first, how many, ...], solid and print counted for themselves. Again after every bake of a cockpit.
 */
import { writeFileSync } from 'node:fs';
import { cabinOf } from '../../../../scripts/finish/_foot-cabin.mjs';
import { imp } from '../../../../scripts/finish/_physics-world.mjs';

const { TABLE } = await imp('finish/foot/exit/table.js'), { lookOf } = await imp('finish/foot/exit/looks.js'), { MODELLED } = await imp('finish/cockpit/seats.js');
const BODY = new Set([15, 16, 30]), BONES = /^([lr]-|sway$)/, HELD = /^(stick|throttle|wheel|reach)/, SEAM = 25, SOFT = new Set([8, 9, 10, 5, 21, 22, 28, 29]), CELL = 0.035, out = {}; // by number in art/finish/cockpit/kit.py: glove, suit, skin; the thread of a sleeve; cloth, webbing and the like
/** Places on him, asked by how far they are, m. */
const cloud = () => { const grid = new Map(), key = (x, y, z) => (Math.floor(x / CELL) + 64) * 16384 + (Math.floor(y / CELL) + 64) * 128 + Math.floor(z / CELL) + 64; return {
  add([x, y, z]) { const k = key(x, y, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([x, y, z]); },
  near([x, y, z], r) { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const p of grid.get(key(x + i * CELL, y + j * CELL, z + k * CELL)) ?? []) if ((p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2 < r * r) return true; return false; },
}; };
/** Pieces of a range that hang together by place: { list of triangles, corners, middle, stuff, name of the part }. */
function piecesOf({ cabin: P, stuff, part, index, names }, [from, count]) {
  const n = count / 3, root = new Int32Array(n).map((_, i) => i), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, first = new Map(), at = (v) => [P[3 * v], P[3 * v + 1], P[3 * v + 2]], all = new Map();
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const v = index[from + 3 * t + k], key = `${at(v).map((x) => Math.round(x * 2e4))},${stuff[v]},${part[v]}`, o = first.get(key); if (o === undefined) first.set(key, t); else root[find(t)] = find(o); }
  for (let t = 0; t < n; t++) { const r = find(t), v = index[from + 3 * t]; if (!all.has(r)) all.set(r, { list: [], corners: [], stuff: stuff[v], name: names[part[v]] ?? '' }); const p = all.get(r); p.list.push(t); for (let k = 0; k < 3; k++) p.corners.push(at(index[from + 3 * t + k])); }
  for (const p of all.values()) p.middle = [0, 1, 2].map((a) => p.corners.reduce((s, c) => s + c[a], 0) / p.corners.length); return [...all.values()];
}
/** What lies on his chest, belly and thighs; beside them stand the consoles, with a sleeve on their switches. */
const inLap = ({ middle: [x, y, z] }) => Math.abs(x) < 0.235 && y > -0.56 && y < -0.10 && z > -0.45 && z < 0.12;
const share = (p, on, r) => { let n = 0, m = 0; for (let i = 0; i < p.corners.length; i += Math.ceil(p.corners.length / 180)) { m++; n += on.near(p.corners[i], r); } return n / m; };
const runs = (is) => { const r = []; is.forEach((on, t) => { if (!on) return; if (r.length && r.at(-2) + r.at(-1) === t) r[r.length - 1]++; else r.push(t, 1); }); return r; };

for (const id of Object.keys(TABLE).filter((id) => lookOf(id).cab || TABLE[id].seat)) {
  const room = await cabinOf(id), { cabin: P, index, ranges: { solid, labels } } = room, his = new Uint8Array(solid[1] / 3), print = new Uint8Array(labels[1] / 3), gap = new Uint8Array(solid[1] / 3), on = cloud(), left = new Set(piecesOf(room, solid));
  const takes = (p) => { for (const t of p.list) his[t] = 1; for (const c of p.corners) on.add(c); left.delete(p); }; for (const p of [...left]) if (BODY.has(p.stuff) || BONES.test(p.name)) takes(p);
  for (const [lies, lap] of [[0.75, 0.4], [2, 0.5], [2, 0.5]]) for (const p of [...left].map((p) => ({ p, is: share(p, on, 0.035) })).filter(({ p, is }) => {
    const held = HELD.test(p.name), soft = SOFT.has(p.stuff) || (held && p.stuff === SEAM), at = inLap(p); return is > (at ? lap : lies) && (at || soft) && (soft || !held);
  })) takes(p.p);
  for (const p of piecesOf(room, labels)) if (BONES.test(p.name) || ((inLap(p) || HELD.test(p.name)) && share(p, on, 0.03) > 0.5)) for (const t of p.list) print[t] = 1;
  for (const [a, b] of lookOf(id).gap ?? []) for (let t = 0; t < gap.length; t++) if ([0, 1, 2].every((k) => [0, 1, 2].every((c) => { const p = P[3 * index[solid[0] + 3 * t + k] + c]; return p > a[c] && p < b[c]; }))) gap[t] = 1;
  const file = (out[MODELLED[id]] = { his: runs(his), print: runs(print), gap: runs(gap) }); console.log(id, MODELLED[id], ['his', 'print', 'gap'].map((n) => `${n} ${file[n].reduce((s, v, i) => s + (i % 2 ? v : 0), 0)} in ${file[n].length / 2}`).join(', '));
}
writeFileSync(new URL('../../../../public/finish/foot/exits/pilots.json', import.meta.url), JSON.stringify(out)); process.exit();
