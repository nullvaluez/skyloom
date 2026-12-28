/**
 * Whoever stands at the open door sees the land through it and nothing else. The model of his aircraft has no hole there: its skin runs on over the opening, and is drawn from outside only. At the edge his eyes are within a
 * hand's breadth of that skin, so every tremble of the wind put them on its other side, and a pale plank lay under his boots in one picture and was gone in the next. Found by the owner on 28 December.
 * Rays from his eyes, through the opening of every type, against the triangles of its model. --old: without the hole in the skin (exit/cut.js), to see it fail.
 */
import { Vector3 } from 'three';
import { TYPES, check, imp } from './_physics-world.mjs';
import { hullOf } from './_foot-hull.mjs';

const { actOf } = await imp('finish/foot/exit/acts.js'), { lookOf } = await imp('finish/foot/exit/looks.js'), { isCut } = await imp('finish/foot/exit/cut.js'), only = process.argv.slice(2).filter((a) => !a.startsWith('--')), old = process.argv.includes('--old');
/** What of a type really hangs into the upper edge of its door while one climbs out, as a share of the opening: the root of the light aircraft's high wing. At the edge nothing may. */
const ROOT = { prop: 0.035 };
const N = 12, rows = []; // rays from the middle of the opening to its edge
/** Where the wind puts his head, m. */
const TREMBLES = [[0, 0, 0], [0.03, 0, 0], [-0.03, 0, 0], [0, 0.02, 0.02], [-0.015, -0.02, 0], [0.015, 0, -0.03], [-0.045, 0.01, 0.01], [0.045, -0.01, 0]];

for (const id of TYPES) {
  if (only.length && !only.includes(id)) continue; const l = lookOf(id), act = actOf(id); if (!l.set || !l.hole || !act) continue;
  const all = hullOf(id, 0, 'skin') ?? hullOf(id), c = new Vector3().fromArray(l.hole.at).add(new Vector3().fromArray(l.at)), out = new Vector3().fromArray(l.hole.out), up = new Vector3().fromArray(l.hole.up), wide = new Vector3().crossVectors(up, out), [hw, hh] = l.hole.half, reach = Math.hypot(hw, hh) + 1.5, tris = [];
  for (let i = 0; i < all.length; i += 9) { // whose box comes near the opening
    let d = 0; for (const [j, v] of [c.x, c.y, c.z].entries()) { const a = Math.min(all[i + j], all[i + 3 + j], all[i + 6 + j]), b = Math.max(all[i + j], all[i + 3 + j], all[i + 6 + j]); d += Math.max(a - v, 0, v - b) ** 2; } if (d > reach * reach) continue;
    const p = new Vector3(all[i], all[i + 1], all[i + 2]), a = new Vector3(all[i + 3], all[i + 4], all[i + 5]).sub(p), b = new Vector3(all[i + 6], all[i + 7], all[i + 8]).sub(p), n = new Vector3().crossVectors(a, b); if (n.lengthSq() < 1e-14) continue; tris.push({ p, a, b, n, aa: a.dot(a), ab: a.dot(b), bb: b.dot(b) });
  }
  const e = new Vector3(), d = new Vector3(), h = new Vector3(), w = new Vector3(), eye = [], frames = [];
  for (const share of [0, 0.25, 0.5, 0.75, 1]) for (const s of share === 1 ? TREMBLES : TREMBLES.slice(0, 1)) {
    act.eye(act.door[1] + 0.05 + share * (act.sec - act.door[1] - 0.05), eye); e.set(act.base[0] + eye[0] + s[0], act.base[1] + eye[1] + s[1], act.base[2] + eye[2] + s[2]);
    const fronts = tris.filter((t) => t.n.dot(w.copy(e).sub(t.p)) > 0), hits = new Uint8Array((2 * N + 1) ** 2); let k = 0; // 1: in the opening, 2: beyond it, as a wing is
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++, k++) { // through every place of the opening
      d.copy(c).addScaledVector(wide, (i / (N + 0.5)) * hw).addScaledVector(up, (j / (N + 0.5)) * hh).sub(e).normalize(); if (d.dot(out) <= 0.02) continue;
      for (const t of fronts) { const m = t.n.dot(d); if (m >= 0) continue; const far = -t.n.dot(w.copy(e).sub(t.p)) / m; if (far < 0.02 || far > 6) continue; h.copy(e).addScaledVector(d, far); w.copy(h).sub(t.p); const pa = w.dot(t.a), pb = w.dot(t.b), f = 1 / (t.aa * t.bb - t.ab * t.ab), u = (t.bb * pa - t.ab * pb) * f, v = (t.aa * pb - t.ab * pa) * f; if (u < 0 || v < 0 || u + v > 1 || (!old && isCut(l, h))) continue; w.copy(h).sub(c); hits[k] = Math.abs(w.dot(out)) < 1 && Math.abs(w.dot(wide)) < hw && Math.abs(w.dot(up)) < hh ? 1 : 2; if (hits[k] === 1) break; }
    }
    frames.push({ edge: share === 1, hits });
  }
  const share = (f) => f.hits.reduce((x, y) => x + (y === 1), 0) / f.hits.length, edge = frames.filter((f) => f.edge), flips = Math.max(...edge.map((f) => f.hits.reduce((x, y, i) => x + (y !== edge[0].hits[i]), 0) / f.hits.length));
  rows.push({ id, skin: Math.max(...frames.map(share)), flips, way: frames.slice(0, 4).map((f) => Math.round(100 * share(f))), by: edge.map((f) => Math.round(100 * share(f))) });
}
const pc = (x) => `${(100 * x).toFixed(1)} %`, told = (f, say) => { const bad = rows.filter(f); return (bad.length ? bad : rows.slice(0, 5)).map(say).join('  '); }, open = (r) => r.skin > (ROOT[r.id] ?? 0.01) || Math.max(...r.by) > 1, comes = (r) => r.flips > 0.004;
check(`no skin of his own aircraft lies in the open door (${rows.length} types)`, rows.length > 0 && !rows.some(open), told(open, (r) => `${r.id} ${pc(r.skin)} (on the way ${r.way.join(' ')}, at the edge ${r.by.join(' ')})`));
check('and nothing in it comes and goes while the wind shakes him at the edge', rows.length > 0 && !rows.some(comes), told(comes, (r) => `${r.id} ${pc(r.flips)} (${r.by.join(' ')})`));
