import { paintsOf } from '../character.js';
import { FAMILIES, FAMILY, KIND, ROOFS, ROOF_SETS } from '../families.js';
import { dressFolded } from './dress.js';
import { GABLE, drawFolded, foldedRoof } from './folded.js';

/**
 * The look of a great city (atlas/city-look.js) on the mapped footprints. near.js
 * hands every plan to foldCity() with the look of its block (looks.js); what has no
 * folded roof is built as everywhere else.
 */
const frac = (x) => x - Math.floor(x);
const FOLDED = new Set(['haussmann', 'tenement', 'med_render', 'london_stock', 'house_us', 'ny_masonry', 'rowhouse_ny', 'slab_brick', 'postwar']);
const COVER = { zinc: 'roof_metal', sheet: 'roof_metal', slate: 'roof_shingle', clay: 'roof_tile' };
/** Which set of ROOF_SETS is of this cover throughout. */
const setOf = Object.fromEntries(Object.entries(COVER).map(([k, name]) => [k, ROOF_SETS.findIndex((s) => s.every((v) => v === ROOFS.indexOf(name)))]));

/** What a wall is that looks over a lower neighbour's roof: brick nobody plastered, where the look says so. */
export const bareOf = (look, seed) => { if (!look?.bare) return null; const list = paintsOf(look.brick); return { family: FAMILY[look.bare], rgb: list[(seed * 7 + 3) % list.length] }; };

/**
 * Builds a house with a folded roof, walls and all. b: rings, axis, H, area, narrow, seed, family, kind, base, tint, roofCol, storeyM, bayM;
 * d: what near.js draws with: put, body, deck, heightAt, stand (a piece on the roof). False: this house has another roof.
 */
export function foldCity(tile, facts, b, d) {
  const look = facts?.roof, { rings, axis, H, seed } = b, name = FAMILIES[b.family].name, { m, mesh } = tile;
  if (!look || !FOLDED.has(name) || H < 5 || H > look.tall || b.area > 5200 || frac(seed * 0.4142136 + b.area * 0.0137) > look.share) return false;
  const roof = foldedRoof(rings, { m, H, look, heightAt: d.heightAt }); if (!roof) return false;
  const { ux, uy, o } = axis, set = 32 + setOf[look.cover];
  const top = (p, h, tier) => { const x = (p.x - o.x) * m, y = (p.y - o.y) * m; return d.put(p.x, p.y, h, b.roofCol, (x * ux + y * uy) / 32, (y * ux - x * uy) / 32, b.kind, 0, tier, KIND.slope, 32, set); };
  const n = Math.max(1, Math.round(roof.eave / b.storeyM)), st = roof.eave / n, byte = (v) => Math.max(1, Math.min(255, Math.round(v * 32)));
  const wall = (p, h, along) => d.put(p.x, p.y, h, b.tint, along / b.bayM / 4, h / st / 4, b.family, 9, Math.min(255, n + 2), GABLE, byte(b.bayM), byte(st));
  d.body(rings, roof.eave, b.base, {});
  if (roof.smoothed) d.deck(rings, roof.eave - 0.06, b.roofCol, axis); // closes what the smoothed plan leaves open
  drawFolded(roof, { m, idx: mesh.idx, top, wall });
  const r = (k) => { const x = Math.sin((seed + b.area * 0.37) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  // A long front is several houses: where one ends the material draws a wall across the roof (its `lot`), and the chimneys stand there.
  const wide = 13 + 5 * d.cityHash(seed, 9), first = 90 * d.cityHash(seed, 5), lots = ([x, y], vx, vy, l) => {
    const s = vx * ux + vy * uy, t = vy * ux - vx * uy, way = s + 0.137 * t < 0 ? -1 : 1, from = way * ((x * ux + y * uy) * s + (y * ux - x * uy) * t), out = [];
    for (let a = 0; a < 40; a++) { const at = (way > 0 ? Math.ceil((from + first) / wide) + a : Math.floor((from + first) / wide) - a) * wide - first, q = (at - from) * way; if (q > l - 3.5) break; if (q > 3.5) out.push(q); }
    return out;
  };
  dressFolded(roof, look, { put: (kind, x, y, h, yaw, scale, rgb) => d.stand(kind, roof.o.x + x / m, roof.o.y + y / m, h, yaw, scale, rgb), r, lots, tint: b.tint });
  return true;
}
