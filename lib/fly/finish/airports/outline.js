/** Outlines of buildings as rings of [x, z] in metres. */
const hyp = Math.hypot;
export const ringArea = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
const next = (r, i) => r[(i + 1) % r.length];

/**
 * The map joins all buildings of one height into one feature. Here each outline is a building of its own again; only
 * the pieces a tile border has cut apart (cut: is this edge such a border?) stay together. -> [{ pieces, area, x, z }]
 */
export function singles(pieces, cut) {
  const of = pieces.map((_, i) => i), root = (i) => (of[i] === i ? i : (of[i] = root(of[i])));
  const seams = pieces.map(([r]) => r.flatMap((p, i) => { const q = next(r, i); if (!cut(...p, ...q)) return []; const up = Math.abs(p[0] - q[0]) < 0.05 ? 0 : 1; return [[up, p[up], Math.min(p[1 - up], q[1 - up]), Math.max(p[1 - up], q[1 - up])]]; }));
  for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
    if (root(i) !== root(j) && seams[i].some(([u, at, a, b]) => seams[j].some(([v, to, c, d]) => u === v && Math.abs(at - to) < 0.5 && Math.min(b, d) - Math.max(a, c) > 1))) of[root(i)] = root(j);
  }
  const groups = new Map();
  pieces.forEach((p, i) => { const k = root(i), g = groups.get(k) ?? { pieces: [], area: 0, x: 0, z: 0 }, a = Math.max(1e-6, p.reduce((s, r, n) => s + Math.abs(ringArea(r)) * (n ? -1 : 1), 0)), [x, z] = middle(p[0]); g.pieces.push(p); g.area += a; g.x += x * a; g.z += z * a; groups.set(k, g); });
  return [...groups.values()].map((g) => ({ ...g, x: g.x / g.area, z: g.z / g.area }));
}
function middle(r) {
  let a = 0, x = 0, z = 0;
  for (let i = 0; i < r.length; i++) { const [px, pz] = r[i], [qx, qz] = next(r, i), c = (px - r[0][0]) * (qz - r[0][1]) - (qx - r[0][0]) * (pz - r[0][1]); a += c; x += (r[0][0] + px + qx) * c; z += (r[0][1] + pz + qz) * c; }
  return Math.abs(a) < 1e-6 ? r[0] : [x / a / 3, z / a / 3];
}

/** The smallest rectangle round a ring: middle, direction of its long side, half sizes and how much of it is filled. */
export function boxOf(r) {
  let best = null;
  for (let i = 0; i < r.length; i++) {
    const q = next(r, i), l = hyp(q[0] - r[i][0], q[1] - r[i][1]);
    if (l < 0.5) continue;
    const ux = (q[0] - r[i][0]) / l, uz = (q[1] - r[i][1]) / l;
    let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
    for (const [x, z] of r) { const s = x * ux + z * uz, t = z * ux - x * uz; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const area = (s1 - s0) * (t1 - t0);
    if (!best || area < best.area) { const s = (s0 + s1) / 2, t = (t0 + t1) / 2; best = { area, x: s * ux - t * uz, z: s * uz + t * ux, ux, uz, long: (s1 - s0) / 2, wide: (t1 - t0) / 2 }; }
  }
  if (!best) return null;
  if (best.wide > best.long) Object.assign(best, { ux: -best.uz, uz: best.ux, long: best.wide, wide: best.long });
  best.fill = Math.abs(ringArea(r)) / best.area;
  return best;
}

/** An outline a hand's width larger, so that it encloses what another layer builds on the same one. */
export function grown(r, by) {
  if (!by) return r;
  const way = ringArea(r) > 0 ? 1 : -1, n = r.length;
  return r.map(([x, z], i) => {
    const a = r[(i + n - 1) % n], b = r[(i + 1) % n], la = hyp(x - a[0], z - a[1]) || 1, lb = hyp(b[0] - x, b[1] - z) || 1, n1 = [((z - a[1]) / la) * way, (-(x - a[0]) / la) * way], n2 = [((b[1] - z) / lb) * way, (-(b[0] - x) / lb) * way], q = 1 + n1[0] * n2[0] + n1[1] * n2[1], s = by / Math.max(0.35, q);
    return [x + (n1[0] + n2[0]) * s, z + (n1[1] + n2[1]) * s];
  });
}
