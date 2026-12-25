import { features, hash, polygons } from '../land/streets.js';
import { FREE, OTHER, PARK } from './site.js';

/**
 * A zoo at Christmas winds lights into every tree along its paths, hangs them
 * over the walks and round its ponds, and sets out its animals in light; most
 * zoos of North America do, and the one in Powell, Columbus' own, is famous
 * for it. The map knows its ground, its paths and its water. Worker side, pure.
 */
const REACH = 9.5, MOST = 760, SHADES = [0, 5, 9, 8, 10, 4, 12, 11, 0, 5], ANIMALS = ['giraffe', 'elephant', 'bear', 'flamingo', 'butterfly', 'dolphin', 'swan', 'penguin'];
const inside = (r, x, y) => { let a = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) a = !a; return a; };

/** vt: the joined tile, site: readSite, edge: metres the site reaches past the tile, world: the site's corner on the map in metres; tree, wind, hang and folk as in square.js. */
export function lightZoo(vt, site, edge, world, { tree, wind, hang, walk }) {
  const { m, n, cell, solid, T } = site, grounds = features(vt, 'landuse', m).filter((f) => f.type === 3 && f.props.class === 'zoo').flatMap((f) => polygons(f).map((p) => p.outer)); if (!grounds.length) return 0;
  const ours = (x, y) => x >= edge && y >= edge && x < T - edge && y < T - edge && grounds.some((r) => inside(r, x, y)), at = (x, y) => solid[Math.floor(y / cell) * n + Math.floor(x / cell)], open = (x, y) => { const q = at(x, y); return q === FREE || q === OTHER || q === PARK; };
  const dice = (x, y, k) => hash(Math.round((x + world[0]) * 2), Math.round((y + world[1]) * 2), k), taken = new Map(), key = (x, y) => Math.floor(x / 6) * 4096 + Math.floor(y / 6);
  const room = (x, y) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of taken.get(key(x + i * 6, y + j * 6)) ?? []) if (Math.hypot(q[0] - x, q[1] - y) < 5.5) return false; const k = key(x, y); (taken.get(k) ?? taken.set(k, []).get(k)).push([x, y]); return true; };
  let trees = 0;
  for (const f of features(vt, 'transportation', m)) {
    if (f.type !== 2 || f.props.class !== 'path') continue; const mall = f.props.subclass === 'pedestrian', half = mall ? 3.4 : 2; let run = 4;
    for (const l of f.rings) for (let i = 1; i < l.length; i++) {
      const [ax, ay] = l[i - 1], [bx, by] = l[i], long = Math.hypot(bx - ax, by - ay); if (long < 0.5) continue; const dx = (bx - ax) / long, dy = (by - ay) / long;
      for (; run < long; run += REACH) {
        const x = ax + dx * run, y = ay + dy * run; if (!ours(x, y)) continue; const side = dice(x, y, 1) < 0.5 ? 1 : -1, px = x - dy * side * (half + 1.8), py = y + dx * side * (half + 1.8), r = dice(x, y, 2);
        if (trees < MOST && open(px, py) && room(px, py)) { // one hue or two in a corner of the zoo, another in the next
          const cx = Math.floor((px + world[0]) / 60), cy = Math.floor((py + world[1]) / 60), hue = SHADES[Math.floor(hash(cx, cy, 3 + (dice(x, y, 3) < 0.35 ? 1 : 0)) * SHADES.length)], tall = 5 + 5 * dice(x, y, 4), form = r < 0.5 ? 'maple' : r < 0.7 ? 'oak' : r < 0.8 ? 'birch' : 'spruce';
          wind(tree(px - edge, py - edge, form, tall * (form === 'spruce' ? 0.24 : 0.36), tall, Math.floor(dice(x, y, 5) * 65536)), hue, dice(x, y, 6), 2); trees++;
        }
        if (mall && dice(x, y, 7) < 0.8) hang.string(x - edge, y - edge, [-dy * half * side, 3.7, dx * half * side], [dy * half * side + dx * REACH, 3.7, -dx * half * side + dy * REACH], 0, dice(x, y, 8), { sag: 0.5 }); // to and fro over the walk
        if (dice(x, y, 9) < 0.055) { const far = half + 5.5, gx = x + dy * side * far, gy = y - dx * side * far; if (open(gx, gy)) hang.figure(gx - edge, gy - edge, [0, -0.1, 0], ANIMALS[Math.floor(dice(x, y, 10) * ANIMALS.length)], dice(x, y, 11)); }
        if (dice(x, y, 12) < (mall ? 0.55 : 0.25)) walk(x - edge + dy * 1.2, y - edge - dx * 1.2, Math.atan2(dy, dx) + (dice(x, y, 13) < 0.5 ? Math.PI : 0), 7 + 8 * dice(x, y, 14), 0.5 + 0.5 * dice(x, y, 15), dice(x, y, 16));
      }
      run -= long;
    }
  }
  // Round the ponds, close over the water's edge: every light is seen twice.
  for (const f of features(vt, 'water', m)) if (f.type === 3) for (const { outer } of polygons(f)) {
    if (outer.length < 5 || outer.length > 160) continue; let a = outer[0];
    for (let i = 1; i <= outer.length; i++) { const b = outer[i % outer.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 7 && i < outer.length) continue; const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; if (ours(x, y) && Math.hypot(b[0] - a[0], b[1] - a[1]) < 60) hang.string(x - edge, y - edge, [a[0] - x, 0.5, a[1] - y], [b[0] - x, 0.5, b[1] - y], dice(x, y, 21) < 0.7 ? 5 : 4, dice(x, y, 22)); a = b; }
  }
  return trees;
}
