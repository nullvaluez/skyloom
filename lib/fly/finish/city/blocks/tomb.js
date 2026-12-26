import { KIND, ROOFS, ROOF_SETS } from '../families.js';

/**
 * The tombs that stand beside the mosques of Istanbul, Bursa, Cairo or Samarkand:
 * a small round or eight-sided house right next to one that the map names is a
 * tomb under a dome of lead, not a block of flats. Where the map draws the dome as
 * a round part on top of the house, that part becomes the dome.
 */
const NEAR_M = 95, STONE = [0.5, 0.46, 0.39], LEAD = [0.21, 0.222, 0.228], ZINC = 32 + ROOF_SETS.findIndex((s) => s.every((v) => v === ROOFS.indexOf('roof_metal'))), STEPS = 7;
/** The mosques of a tile, from its points of interest. */
export function mosquesOf(poi) {
  const out = []; if (!poi) return out;
  for (let i = 0; i < poi.length; i++) { const f = poi.feature(i), p = f.properties; if (p.class === 'place_of_worship' && p.subclass === 'muslim') { const q = f.loadGeometry()[0]?.[0]; if (q) out.push(q); } }
  return out;
}
/** b: rings, axis, H, area, kind, tint, base (metres over the ground), raised (a part on top of another); d: put, body, deck. True when this house is such a tomb, and drawn. */
export function tomb(tile, { rings, axis, H, area, tint, base, kind, raised }, { put, body, deck }) {
  const { mosques, m, mesh } = tile, [r] = rings; if (!mosques?.length || rings.length > 1 || r.length < 7 || area < 28 || area > 760 || H > (raised ? 48 : 14)) return false; // minarets and great domes that the map draws from the ground up are none
  let cx = 0, cy = 0, round = 0; for (const p of r) { cx += p.x / r.length; cy += p.y / r.length; } const reach = r.map((p) => Math.hypot(p.x - cx, p.y - cy) * m), R = reach.reduce((a, b) => a + b, 0) / r.length; for (const q of reach) round = Math.max(round, Math.abs(q / R - 1));
  if (round > (raised ? 0.06 : 0.3) || !mosques.some((q) => Math.hypot(q.x - cx, q.y - cy) * m < NEAR_M)) return false;
  const plain = { look: false, kind: KIND.wall | KIND.blank, rgb: tint.map((c, i) => c * 0.35 + STONE[i] * 0.65) };
  if (round > 0.14 && area > 200) return false;
  if (round > 0.14) { body(rings, H, base, plain); deck(rings, H, LEAD, axis); return true; } // it has a porch: the map draws the dome itself
  const eave = raised ? base : Math.min(Math.max(H - R * 0.72, R * 0.95, 3.4), 11), drum = eave + R * 0.22, at = (k, h, tier) => r.map((p) => put(cx + (p.x - cx) * k, cy + (p.y - cy) * k, h, LEAD, ((p.x - cx) * m * k) / 32, ((p.y - cy) * m * k) / 32, kind, 0, tier, KIND.slope, 32, ZINC));
  if (!raised) body(rings, eave, base, plain);
  const turn = r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p.x * q.y - q.x * p.y; }, 0) > 0, rows = [at(1, eave, 0), at(0.93, drum, 1)];
  for (let i = 1; i <= STEPS; i++) { const a = (i / STEPS) * 1.5; rows.push(at(0.93 * Math.cos(a), drum + R * 0.86 * Math.sin(a), 1)); }
  for (let k = 1; k < rows.length; k++) for (let i = 0; i < r.length; i++) { const j = (i + 1) % r.length, [lo, hi] = [rows[k - 1], rows[k]], q = turn ? [lo[j], lo[i], hi[i], hi[j]] : [lo[i], lo[j], hi[j], hi[i]]; mesh.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  return true;
}
