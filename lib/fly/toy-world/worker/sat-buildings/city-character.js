import { buildingHash } from '../../../building-profiles.js';

// Roof shapes are inference, never a replacement for mapped building parts.
// A convex plate can be contracted about any interior pivot without leaving
// the footprint. A clipped plate cannot: its neighbour owns the other half.
export function cityLevels(item, style, extent, metresPerUnit) {
  const h = item.h, family = style.family;
  if (item.elevated || item.polys.length !== 1 || h < 19 || h > 300 ||
      family < 1 || family > 4 || item.truthFragment) return null;
  const { outer, holes } = item.polys[0];
  if (holes.length || outer.length < 4 || outer.length > 25) return null;
  const n = outer.length - Number(outer[0].x === outer.at(-1).x && outer[0].y === outer.at(-1).y);
  if (n < 4) return null;
  let sign = 0, area = 0, perimeter = 0;
  for (let i = 0; i < n; i++) {
    const a = outer[i], b = outer[(i+1)%n], c = outer[(i+2)%n];
    if (a.x <= 0 || a.y <= 0 || a.x >= extent || a.y >= extent) return null;
    const dx = b.x-a.x, dy = b.y-a.y;
    const cross = dx*(c.y-b.y)-dy*(c.x-b.x);
    if (cross && sign && Math.sign(cross) !== sign) return null;
    if (cross) sign = Math.sign(cross);
    area += a.x*b.y-b.x*a.y;
    perimeter += Math.hypot(dx,dy);
  }
  const width = 2*Math.abs(area)*metresPerUnit/perimeter;
  if (!sign || !(width >= 10)) return null;
  const hash = buildingHash(item.sid ?? item.id);
  const pick = (hash & 255)/256, pivot = (hash >>> 16)%n;
  const floor = style.floor, floors = Math.floor(h/floor);
  const levels = [];
  const ledge = (below, scale) => levels.push({ top: h-below*floor, scale, pivot });
  // Flat lids on narrow tenements and clean curtain-wall slabs. For others,
  // take the last measured storeys for a service core or stone crown.
  if (pick < (family === 4 ? .48 : .21) || floors < 5) return null;
  if (floors < 12 || width < 18 || pick < .51) {
    ledge(floors > 10 ? 2 : 1, 1);
    ledge(0, .39 + ((hash >>> 9)&7)*.044);
  } else if (pick < .76 && width > 24) {
    // A broad podium rising to an off-centre shaft, even on a low block.
    ledge(Math.floor(floors*(.55 + ((hash >>> 12)&3)*.07)), 1);
    ledge(0, .68 + ((hash >>> 8)&3)*.048);
  } else {
    // Successive setbacks follow whole floors. Shallow on modern buildings.
    const stone = family === 2;
    ledge(Math.ceil(floors*(stone ? .35 : .21)), 1);
    ledge(1 + ((hash >>> 10)&1), stone ? .79 : .89);
    ledge(0, stone ? .53 : .65);
  }
  return levels;
}
