/** Rings of the map, in units of a tile: what several of its readers ask of them. Pure. */
export const boxOf = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const p of r) { a = Math.min(a, p.x); b = Math.min(b, p.y); c = Math.max(c, p.x); d = Math.max(d, p.y); } return [a, b, c, d]; };
/** A footprint's name: the box of its ring, cut at the tile's edge. */
export const nameOf = (ring) => boxOf(ring).map((v) => Math.round(v * 4)).join();
export const areaOf = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j].x * r[i].y - r[i].x * r[j].y; return a / 2; };
export function holds(ring, x, y) { let inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside; } return inside; }

/** The smallest rectangle round a ring that lies along one of its walls: { x, y, w, d, turn }, w along `turn`. */
export function rectangle(r) {
  let best = null;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const ex = r[i].x - r[j].x, ey = r[i].y - r[j].y, l = Math.hypot(ex, ey); if (l < 1e-6) continue;
    const c = ex / l, s = ey / l; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of r) { const u = p.x * c + p.y * s, v = p.y * c - p.x * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const w = u1 - u0, d = v1 - v0, cost = w * d - l * 0.02; // of two alike the one along the longer wall
    if (!best || cost < best.cost) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; best = { cost, x: u * c - v * s, y: u * s + v * c, w, d, turn: Math.atan2(s, c) }; }
  }
  return best;
}
