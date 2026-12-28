import { PORCH } from '../homes/row.js';
import { edgeAt, heightAt, wallAt, within } from './masses.js';
import { DROP, Walls, foremost, lowest, mid, r2 } from './walls.js';

/**
 * Where one drives in and where one walks in: which body of a house holds the cars, where its front door is, and what is before it. As the row of the home has it
 * where nobody knows better; under measured roofs a low one that stands before the front is a porch on posts, and what somebody knows of a house (numbers/known.js)
 * goes before both. Leaves in H (facts.js):
 *
 *   cars   { m: the body, doors, side: -1 left, 1 right, looks: 'front' | 'side' | 'court', gate: where the row has its doors in that wall, or null }
 *   at     { x, z, m }: the front door in the front wall of body m
 *   porch  { x0, x1, z: its front edge, y: how high its ceiling is, null: it has no roof, left, right: does its beam go into a wall there }
 *   roof   the roof of the porch as a body of its own; none where the roof of the house reaches out over it
 *   niche  { w, h, deep, arch, high: with a window over the door }: the door stands back in the wall
 *
 * Pure.
 */
/** What somebody calls a porch. */
const PORCHES = { 'along the body': 'along', recess: 'recess', gable: 'gable', 'portico of two storeys': 'portal', small: 'small' };
const WALK = 1; // m over the floor: how high one looks for a wall in the way

/** The doors of the cars are where the row has them, for there the drive leads. Where it has none and somebody knows of them they look to the street, or to the side as in most houses built since the nineties whose lot is wide enough. */
export function carsOf(H) {
  const { R, known, masses } = H, G = R.garage, own = G.doors && masses.find((q) => q.id === G.id); if (own) { H.cars = { m: own, doors: G.doors, side: G.side, looks: G.looks, gate: G }; return; }
  const side = known?.side ?? G.side, doors = known?.doors || G.doors, looks = known?.looks ?? 'front', out = side > 0 ? 'r' : 'l'; if (!doors) return;
  let m = masses.find((q) => q.id === 'garage'); if (!m) {
    const like = masses.filter((q) => q.x1 - q.x0 > 3.4 && q.z1 - q.z0 > 5), far = Math.max(...like.map((q) => side * wallAt(q, out))); // of those that lie farthest out the one that stands foremost, or the longest one to the side
    [m] = like.filter((q) => side * wallAt(q, out) > far - (looks === 'front' ? 1.5 : 4)).sort((p, q) => (looks === 'front' ? q.z1 - p.z1 : side * (wallAt(q, out) - wallAt(p, out)) || q.z1 - q.z0 - p.z1 + p.z0));
  }
  if (m) H.cars = { m, doors, side, looks };
}
/** May a front door be at x? Not among the garage doors, and where they are known to look to the side not on that side of the house. */
function walksIn(H, x) {
  const { cars, masses, known } = H; if (!cars) return true; const x0 = Math.min(...masses.map((m) => m.x0)), x1 = Math.max(...masses.map((m) => m.x1)); if (cars.m !== H.main && x > cars.m.x0 - 0.1 && x < cars.m.x1 + 0.1 && cars.m.z1 > (foremost(masses.filter((m) => m !== cars.m), x, H.F + WALK)?.[0] ?? -99)) return false;
  return !known?.side || cars.looks === 'front' || cars.side * (x - (x0 + x1) / 2) < 0.24 * (x1 - x0);
}

// ---- bodies cut where a porch goes in under them
/** A body whose side s is drawn in to `at`; its roofs stay in their planes. */
function clipped(m, s, at) { const e = m[s], by = Math.abs(edgeAt(m, s) - at), k = { f: 'z1', b: 'z0', r: 'x1', l: 'x0' }[s]; return { ...m, [k]: at, [s]: { ...e, y: e.y + e.t * by, over: 0 } }; }
/** What stands over a porch from x0 to x1: its upper storey stays, below it the house begins at z, and what of it lies beside the porch goes down to the ground as before. roofAt(z): how high the roof of the porch lies there. */
function lifted(m, x0, x1, z, roofAt) {
  const over = { ...m, foot: roofAt(m.z1) - 0.15 }; const out = [over, clipped(m, 'f', z)]; if (m.x0 < x0 - 0.4) out.push(clipped(m, 'r', x0)); if (m.x1 > x1 + 0.4) out.push(clipped(m, 'l', x1)); return out;
}

/** Does a body stand before a wall at z with all of itself, or `share` of it, and none of it beside the house? */
function stands(masses, m, z, share) {
  let n = 0, all = 0; for (const u of [0.05, 0.35, 0.65, 0.95]) for (const v of [0.05, 0.4, 0.75]) { const x = m.x0 + (m.x1 - m.x0) * u, y = m.z0 + (z - 0.3 - m.z0) * v; if (y < m.z0) continue; all++; if (masses.some((q) => q !== m && within(q, x, y))) n++; }
  return n >= share * all;
}
/** Does what of a body lies behind z lie in higher roofs? Then nobody misses it. */
const sunk = (masses, m, z) => { let n = 0, all = 0; for (const u of [0.08, 0.36, 0.64, 0.92]) for (const v of [0.05, 0.35, 0.65, 0.95]) { const x = m.x0 + (m.x1 - m.x0) * u, y = m.z0 + (z - m.z0) * v; all++; if (z < m.z0 + 0.3 || masses.some((q) => q !== m && heightAt(q, x, y) > heightAt(m, x, y) - 0.25)) n++; } return n > 0.85 * all; };
/**
 * A low roof somebody has measured before the front stands on posts where a door fits behind it. want: where the door is thought to be; sure: somebody knows of a
 * porch along the house, so what stands over it stands back. -> has the house got its porch?
 */
function underRoof(H, want, sure) {
  const { F, masses, main } = H, low = F + WALK, like = masses.filter((m) => { const y = lowest(m); return m !== main && m !== H.cars?.m && y > F + 2.35 && y < F + (sure ? 3.95 : 3.5) && m.x1 - m.x0 > 1.6 && m.x1 - m.x0 < 16 && foremost(masses, mid(m), low)?.[1] === m; });
  for (const m of like.sort((p, q) => Math.abs(mid(p) - want) - Math.abs(mid(q) - want))) {
    if (!sure && Math.abs(mid(m) - want) > 4) return false; let rest = masses.filter((q) => q !== m);
    // The wall behind it: that of another body, or where somebody knows of a porch two metres behind its edge.
    const lines = rest.filter((q) => mid(m) > q.x0 && mid(m) < q.x1 && heightAt(q, mid(m), q.z1 - 0.02) > low).map((q) => q.z1).filter((z) => m.z1 - z > (sure ? 1.2 : 0.9) && m.z1 - z < 3.6).sort((a, b) => b - a), z = lines[0] ?? (sure ? m.z1 - 2 : null); if (z === null || !stands(masses, m, z, sure ? 0.6 : 1) || !sunk(masses, m, z)) continue;
    const roofAt = (v) => heightAt(m, mid(m), v), over = rest.filter((q) => q !== H.cars?.m && q.x1 > m.x0 + 0.4 && q.x0 < m.x1 - 0.4 && q.z1 > z + 0.05 && q.z1 < m.z1 + 0.35 && lowest(q) > roofAt(q.z1) - 0.4); if (over.length && !sure) continue;
    if (over.length) rest = rest.flatMap((q) => (over.includes(q) ? lifted(q, m.x0, m.x1, z, roofAt) : [q]));
    const [a, b] = walkway(rest, m, m.z1 + 0.1); if (b - a < 1.7) continue;
    const at = foremost(rest, (a + b) / 2, low), roof = { ...m, id: 'porch', open: true, z0: Math.min(z, at?.[0] ?? z) - 0.4, b: { ...m.b, t: 0, over: 0 } }; if (!at) continue;
    const W = new Walls([...rest, roof]), w = W.of(at[1], 'f'), half = Math.max(0, (b - a) / 2 - 0.7); let x = null; for (let d = 0; d <= half && x === null; d += 0.2) for (const v of [(a + b) / 2 - d, (a + b) / 2 + d]) if (x === null && walksIn(H, v)) x = W.near(w, v, 0.66, F + 0.1, F + 2.15, 0); if (x === null) continue;
    Object.assign(H, { masses: rest, roof, main: rest.includes(main) ? main : rest.find((q) => q.x0 === main.x0 && q.z1 !== main.z1) ?? rest[0], at: { x: r2(x), z: at[0], m: at[1] }, porch: { x0: a, x1: b, z: m.z1 - 0.12, y: lowest(m) - DROP } }); return true;
  }
  return false;
}
/** From where to where one can walk under a roof whose edge lies at z: where a wall stands close behind the edge it is a roof over windows. */
function walkway(masses, m, z) { let [a, b] = [m.x0 + 0.08, m.x1 - 0.08]; const deep = (x) => { const w = foremost(masses, x, m.f.y - 2.2); return !!w && z - w[0] > 0.95; }; while (a < mid(m) && !deep(a + 0.1)) a += 0.1; while (b > mid(m) && !deep(b - 0.1)) b -= 0.1; return [a, b]; }
/** The roof of the house itself reaches out over the porch: a low part of the front that stands before what is beside it. */
function reaches(H) {
  const { F, masses } = H, low = F + WALK; for (const m of masses) {
    const y = m.f.y, all = foremost(masses, mid(m), low); if (!m.f.t || y < F + 2.5 || y > F + 3.8 || all?.[1] !== m || !walksIn(H, mid(m)) || m.x1 - m.x0 < 4) continue; const rest = masses.filter((q) => q !== m), [, by] = [m.x0 - 0.6, mid(m), m.x1 + 0.6].map((x) => foremost(rest, x, low)?.[0] ?? -99).sort((p, q) => p - q), /* the wall that two of three have beside it or behind it */ d = m.z1 - by; if (d < 1.1 || d > 3.4) continue;
    const edge = edgeAt(m, 'f'); m.z1 = by; m.f = { ...m.f, over: edge - by }; const [a, b] = walkway(H.masses, m, edge); H.at = { x: r2((a + b) / 2), z: by, m }; H.porch = { x0: a, x1: b, z: edge - 0.42, y: y - DROP }; return true;
  }
  return false;
}
/** The front as one walks along it: [{ a, b, z, m }], stretch by stretch. */
function front(H) {
  const x0 = Math.min(...H.masses.map((m) => m.x0)), x1 = Math.max(...H.masses.map((m) => m.x1)), out = [];
  for (let x = x0 + 0.05; x < x1; x += 0.1) { const f = foremost(H.masses, x, H.F + WALK), r = out[out.length - 1]; if (!f) continue; if (r && r.m === f[1]) r.b = x; else out.push({ a: x, b: x, z: f[0], m: f[1] }); } return out;
}
/** The deepest corner of the front: beside a part of the house that stands forward. */
function recess(H) {
  const runs = front(H), deep = (r, i) => Math.max(...(H.cars && H.known?.side ? [runs[i + H.cars.side], runs[i - H.cars.side]] : [runs[i - 1], runs[i + 1]]).map((q) => (q ? q.z - r.z : -9)));
  const [r] = runs.map((q, i) => ({ ...q, deep: deep(q, i) })).filter((q) => q.b - q.a > 1.5 && q.deep > 0.5 && walksIn(H, (q.a + q.b) / 2)).sort((p, q) => Math.min(2, q.deep) - Math.min(2, p.deep) || p.b - p.a - q.b + q.a); if (!r) return false;
  const i = runs.findIndex((q) => q.a === r.a), right = (runs[i + 1]?.z ?? -99) > (runs[i - 1]?.z ?? -99), w = Math.min(r.b - r.a, 3.2), x = right ? r.b - w / 2 : r.a + w / 2; H.at = { x: r2(x), z: r.z, m: r.m }; H.porch = { x0: x - w / 2, x1: x + w / 2, z: r.z + Math.min(1.5, Math.max(1.1, r.deep)), y: null }; return true;
}
/** The door stands back in the wall, under a flat bow; high: under a round one two storeys high, in a gable that stands forward. */
function niche(H, want, high) {
  const { F } = H, runs = front(H).filter((r) => r.b - r.a > 3 && walksIn(H, (r.a + r.b) / 2) && r.m.z1 - r.m.z0 > 3 && (!high || (!r.m.f.t && r.b - r.a < 7.5 && lowest(r.m) > F + 4.4))).sort((p, q) => (high ? q.z - p.z : 0) || Math.abs((p.a + p.b) / 2 - want) - Math.abs((q.a + q.b) / 2 - want)); const [r] = runs; if (!r) return false;
  const w = Math.min(high ? 2.7 : 2.3, r.b - r.a - 1.1), x = r.b - r.a < 7.5 ? (r.a + r.b) / 2 : Math.min(r.b - w / 2 - 0.6, Math.max(r.a + w / 2 + 0.6, want)), top = Math.min(lowest(r.m) - DROP - F - 0.75, 5.0); H.at = { x: r2(x), z: r.z, m: r.m }; H.niche = high ? { w: r2(w), h: r2(top), deep: 1.25, arch: 'round', high: true } : { w: r2(w), h: 2.6, deep: 1.15, arch: 0.3 };
  H.porch = { x0: x - w / 2 - 0.35, x1: x + w / 2 + 0.35, z: r.z + 1.0, y: null }; return true;
}

/** A porch of its own, as the row has it, or as large as somebody's words for it are. */
function ownPorch(H, kind) {
  const { R, F, masses, main } = H, low = F + WALK; let P = R.porch; const here = P && foremost(masses, (P.x0 + P.x1) / 2, low);
  if (kind && (!here || !walksIn(H, (P.x0 + P.x1) / 2) || kind === 'gable')) { // somebody knows of one, and the row has none, or none where a door can be
    const runs = front(H).filter((r) => r.b - r.a > 2.2 && walksIn(H, (r.a + r.b) / 2)).sort((p, q) => q.b - q.a - p.b + p.a), [r] = runs; if (r) { const w = Math.min(r.b - r.a - 0.2, { along: 9, gable: 5, small: 2.6 }[kind] ?? 2.8), x = (r.a + r.b) / 2; P = { x0: x - w / 2, x1: x + w / 2, deep: kind === 'small' ? 1.4 : 2, kind: kind === 'along' ? PORCH.shed : PORCH.portico }; }
  }
  const x = P ? (P.x0 + P.x1) / 2 : 0, at = foremost(masses, x, low) ?? [main.z1, main]; H.at = { x: r2(x), z: at[0], m: at[1] }; if (!P) return;
  // As wide as the wall behind it goes on in one line.
  let a = P.x0, b = P.x1; for (const s of [-1, 1]) for (let u = x; s < 0 ? u >= P.x0 : u <= P.x1; u += s * 0.05) { const q = foremost(masses, u, low); if (!q || Math.abs(q[0] - at[0]) > 0.12) { if (s < 0) a = Math.max(a, u + 0.1); else b = Math.min(b, u - 0.1); break; } }
  if (b - a < 1.7) return; const z = at[0] + P.deep, beside = (u, by) => { const q = foremost(masses, u, low); return !!q && q[0] > by; }, left = beside(a - 0.3, at[0] + 0.35), right = beside(b + 0.3, at[0] + 0.35); H.porch = { x0: a, x1: b, z, y: null, left: beside(a - 0.3, z), right: beside(b + 0.3, z) };
  if (P.kind === PORCH.portico) { // a gable to the street
    const wide = b - a > 3.4, t = wide ? Math.min(0.75, R.pitch) : 0.62, y = F + 2.64, side = { y, t, over: 0.2 }, end = { y, t: 0, over: 0.16 }; H.roof = { id: 'porch', open: true, small: !wide, x0: a + 0.08, x1: b - 0.08, z0: at[0] - (wide ? 2.2 : 0.4), z1: z, l: side, r: { ...side }, f: end, b: { ...end, over: 0 } };
  } else if (P.kind !== PORCH.stoop) { // the low roof of the homes in the rows, but nobody has to stoop under its edge
    const high = Math.min(R.H + 0.16, 3.1), edge = Math.max(2.62, high - (R.H < 3.6 ? (P.deep * R.pitch) / 2 : 0.16 * P.deep + 0.06)), end = { y: F + edge, t: 0, over: 0 };
    H.roof = { id: 'porch', open: true, x0: left ? a - 0.35 : a - 0.02, x1: right ? b + 0.35 : b + 0.02, z0: at[0] - 0.05, z1: z, f: { y: F + edge, t: Math.max(0.1, (high - edge) / (P.deep + 0.32)), over: 0.32 }, b: end, l: { ...end, over: left ? 0 : 0.2 }, r: { ...end, over: right ? 0 : 0.2 } };
  }
  if (H.roof) H.porch.y = H.roof.f.y - DROP;
}

export function entrance(H) {
  const { R, known, exact } = H, P = R.porch, kind = PORCHES[known?.porch] ?? null, want = P ? (P.x0 + P.x1) / 2 : 0;
  if (exact) {
    if (kind === 'portal' && (niche(H, want, true) || niche(H, want, false))) return; if (kind === 'recess' && (underRoof(H, want, false) || recess(H) || niche(H, want, false))) return;
    if (kind === 'along' && (underRoof(H, want, true) || reaches(H))) return; if (!kind && P && underRoof(H, want, false)) return;
  }
  ownPorch(H, kind);
}
