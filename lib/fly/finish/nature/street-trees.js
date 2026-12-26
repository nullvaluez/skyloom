/**
 * NATURE, in the vector worker: trees along streets, in the pavement that
 * LAND's street kit leaves (../land/streets.js measures it between the walls).
 * A street has its trees on both sides, of one kind and one age, or it has none.
 */
import { TALL_M, clearRuns, corridors, findCrossings, place, roadChains } from '../land/streets.js';
import { F, MAPLE, OAK, PLANE, POPLAR } from './species.js';
import { hash2, hashU } from '../../toy-world/worker/ground-canopy.js';

/** Every city's streets have their trees once this is true. Until somebody has looked: only where a look names its avenues. */
const EVERYWHERE = false;
const LINED = { primary: 0.62, secondary: 0.6, tertiary: 0.55, minor: 0.5 }, EXTENT = 4096;

/** Whether a house over TALL_M stands at a point, by a raster of four metres. */
function tallHouses(vt, span) {
  const n = 640, k = n / EXTENT, grid = new Uint8Array(n * n), layer = vt.layers.building, xs = []; if (!layer) return () => false;
  for (let q = 0; q < layer.length; q++) {
    const f = layer.feature(q); if (f.type !== 3 || !(Number(f.properties.render_height) > TALL_M)) continue;
    const rings = f.loadGeometry(); let y0 = n, y1 = 0; for (const r of rings) for (const p of r) { if (p.y * k < y0) y0 = p.y * k; if (p.y * k > y1) y1 = p.y * k; }
    for (let j = Math.max(0, Math.floor(y0)); j <= Math.min(n - 1, Math.floor(y1)); j++) {
      const y = (j + 0.5) / k; xs.length = 0;
      for (const r of rings) for (let i = 0, p = r.length - 1; i < r.length; p = i++) if (r[p].y > y !== r[i].y > y) xs.push((r[p].x + ((y - r[p].y) / (r[i].y - r[p].y)) * (r[i].x - r[p].x)) * k);
      xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) grid.fill(1, j * n + Math.max(0, Math.floor(xs[i])), j * n + Math.min(n, Math.ceil(xs[i + 1])));
    }
  }
  return (x, y) => grid[Math.min(n - 1, Math.max(0, Math.floor((y / span) * n))) * n + Math.min(n - 1, Math.max(0, Math.floor((x / span) * n)))] === 1;
}

/**
 * wallAt(x, y): metres to the nearest wall, for true metres from the tile's north-west corner.
 * garden: what people plant there (gardenOf in guests.js). lined: [metres between the walls, share of the
 * streets as wide as that which have trees], where a city is known for its avenues (atlas/city-look.js); false: none between tall houses. Returns [{ u, v, form, r, h, s }], u and v over the tile, s a number of the tree's own.
 */
export function streetTrees({ vt, x: tx, y: ty }, trueSpan, wallAt, garden = null, lined = null) {
  if (!vt.layers.transportation) return [];
  const chains = roadChains(vt, trueSpan / EXTENT), out = [];
  const tall = lined || (EVERYWHERE && lined !== false) ? tallHouses(vt, trueSpan) : () => false; // only between tall houses is there a pavement wide enough to measure
  findCrossings(chains); corridors(chains, (x, y) => (wallAt(x, y) <= 0.4 ? (tall(x, y) ? 3 : 1) : 0));
  for (const c of chains) {
    const avenue = lined && c.wallLeftM + c.wallRightM >= lined[0], share = avenue ? lined[1] : LINED[c.cls]; if (!share || c.ramp || c.widthM < 5) continue;
    // Its number comes from its middle, so that both tiles of a street that crosses a border mostly agree.
    const mid = c.pts[c.pts.length >> 1], id = hashU(Math.round(mid[0] / 40) + tx * 977, Math.round(mid[1] / 40) + ty * 1291); if (hash2(id, 1) > share) continue;
    const kind = hash2(id, 2), theirs = garden?.(kind), form = theirs ? F[theirs.name] : kind < 0.45 ? PLANE : kind < 0.72 ? MAPLE : kind < 0.92 ? OAK : POPLAR, gap = (avenue ? 8 + 1.5 * hash2(id, 3) : 8.5 + 4.5 * hash2(id, 3)) * (c.urban ? 1 : 1.5), age = (avenue ? 0.78 : 0.55) + (avenue ? 0.22 : 0.45) * hash2(id, 4);
    for (const side of [-1, 1]) {
      const walk = side < 0 ? c.walkLeftM : c.walkRightM, wall = side < 0 ? c.wallLeftM : c.wallRightM; if (c.urban ? walk < 2 : walk < 1) continue;
      const off = c.widthM / 2 + (c.urban ? Math.min(1.4, walk * 0.4) : 3), room = Math.min(5, wall - off + 0.6);
      if (room < 1.6) continue;
      let k = 0;
      for (const [a, b] of clearRuns(chains, c, () => 5, 12)) for (let s = a + gap * 0.5; s < b; s += gap) {
        const own = hashU(id, ++k * 2 + (side > 0 ? 1 : 0)); if (hash2(own, 1) < (c.urban ? 0.14 : 0.28)) continue; // one is missing now and then
        const [px, py] = place(c, s + (hash2(own, 2) - 0.5) * 1.2, side * off), w = wallAt(px, py);
        if (px < 0 || py < 0 || px >= trueSpan || py >= trueSpan || w < 1.1) continue;
        const size = age * (0.85 + 0.3 * hash2(own, 3)), r = Math.min(room, w + 0.4, (theirs?.r ?? 4.7) * size);
        out.push({ u: px / trueSpan, v: py / trueSpan, form, r, h: (theirs ? theirs.h * size : Math.min(17, 5 + r * 2.3)) * (0.92 + 0.16 * hash2(own, 4)), s: own });
      }
    }
  }
  return out;
}
