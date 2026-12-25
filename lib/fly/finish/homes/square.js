import { hash, place } from '../land/streets.js';
import { LAMP_KIND } from './lamps.js';
import { distances } from './roofs.js';
import { FREE, PARK } from './site.js';
import { THING } from './thing-kinds.js';

/**
 * The tree a town puts up in December. The map says where a town's middle is
 * (its label), its hall, its green and its church; the photograph and the
 * streets where there is open ground beside them. There stands a tall spruce
 * wound with lights, a ring of wound maples, huts, lanterns and people.
 * Worker side, pure.
 */
const TOWNS = { town: 1, village: 1, suburb: 1 }, MAIN = new Set(['primary', 'secondary', 'tertiary']), FAR = 650, GREEN = /green|square|plaza|common|village|town|platz|markt|place|piazza/i;
/** How well a place on the map would do, metres d from the town's label. */
const suits = (p, d) => (p.class === 'town_hall' ? 3 : p.class === 'park' ? (GREEN.test(p['name:latin'] ?? p.name ?? '') ? 3.2 : 1.4) : p.class === 'place_of_worship' ? 1.3 : 0) - d / 250;

/** Points of a layer in the tile and the eight round it, metres from the site's corner. */
function points(round, name, m, edge) {
  const out = [], seen = new Set();
  round.forEach((vt, k) => { const l = vt?.layers[name], ox = ((k % 3) - 1) * 4096, oy = (Math.floor(k / 3) - 1) * 4096; for (let i = 0; i < (l?.length ?? 0); i++) { const f = l.feature(i); if (f.type !== 1) continue; const p = f.loadGeometry()[0][0], x = (p.x + ox) * m + edge, y = (p.y + oy) * m + edge, id = `${f.properties.class} ${Math.round(x / 9)} ${Math.round(y / 9)}`; if (!seen.has(id)) { seen.add(id); out.push({ ...f.properties, x, y }); } } });
  return out;
}

/** round: the nine tiles, homes: in the site's metres. Squares of this tile: { x, y, r, seed, town }, r metres of open ground, town: where its label stands. */
export function findSquares(round, site, homes, edge) {
  const { m, n, cell, solid, T } = site, mine = (q) => q.x >= edge && q.y >= edge && q.x < T - edge && q.y < T - edge, towns = points(round, 'place', m, edge).filter((p) => TOWNS[p.class]); if (!towns.length) return [];
  const spots = points(round, 'poi', m, edge).filter((p) => suits(p, 0) > 0), out = []; let D = null;
  for (const town of towns) {
    let best = { p: town, s: 0.6 }; for (const p of spots) { const d = Math.hypot(p.x - town.x, p.y - town.y), s = suits(p, d); if (d < FAR && s > best.s) best = { p, s }; }
    const a = best.p; if (!mine(a)) continue;
    D ??= distances((i) => solid[i] !== FREE && solid[i] !== PARK, n, 'square'); let spot = null, most = 0;
    for (let dy = -120; dy <= 120; dy += 3) for (let dx = -120; dx <= 120; dx += 3) {
      const x = a.x + dx, y = a.y + dy; if (!mine({ x, y })) continue; const clear = (D[Math.floor(y / cell) * n + Math.floor(x / cell)] * cell) / 3, v = Math.min(clear, 17) - 0.055 * Math.hypot(dx, dy);
      if (clear > 7.5 && v > most && !homes.some((h) => Math.abs(h.x - x) < 24 && Math.abs(h.y - y) < 24)) { most = v; spot = { x, y, r: Math.min(clear - 1, 17) }; }
    }
    if (spot && !out.some((o) => Math.hypot(o.x - spot.x, o.y - spot.y) < 150)) out.push({ ...spot, name: town['name:latin'] ?? town.name, town: { x: town.x, y: town.y }, seed: Math.floor(hash(spot.x * 4, spot.y * 4, 71) * 65536) });
  }
  return out;
}

/** Garlands across the streets round a town's middle, one every thirty-odd metres, a flake in the midst of each; wreaths on the lamp posts further out. site: metres of the site, edge: metres it reaches past the tile; lamps: lampsOf; hang: garlandsInto. */
export function dressStreets({ town, seed }, site, lamps, edge, hang) {
  const near = (x, y) => Math.hypot(x - town.x, y - town.y), inside = (x, y) => x >= edge && y >= edge && x < site.T - edge && y < site.T - edge;
  for (const c of site.chains) {
    if (!MAIN.has(c.cls) || c.ramp || c.fenced) continue; const half = c.widthM / 2 + 1.8;
    for (let s = 17; s < c.lenM - 12; s += 34) {
      const [x, y, dx, dy] = place(c, s); if (near(x, y) > 270 || !inside(x, y) || c.cross.some((q) => Math.abs(q.s - s) < 12)) continue; const d = hash(c.id, s, seed & 255);
      hang.string(x - edge, y - edge, [-dy * half, 6.6, dx * half], [dy * half, 6.6, -dx * half], 0, d, { sag: 1.1 });
      hang.figure(x - edge, y - edge, [0, 4.15, 0], d < 0.5 ? 'flake' : 'star', d, { look: [dx, dy], size: 1.5 });
    }
  }
  for (const q of lamps) if (q.kind < LAMP_KIND.lot && near(q.x, q.y) < 520 && inside(q.x, q.y)) { const tall = q.kind === LAMP_KIND.arm; hang.figure(q.x - edge, q.y - edge, [q.dx * 0.5, tall ? 4.6 : 2.1, q.dy * 0.5], 'wreath', q.seed / 256, { size: tall ? 1.35 : 0.8 }); }
}

/** Forbids the forest on the square (openGround in build.js: 256 x 256 over the tile), or its trees would stand in the huts. */
export function clearSquare(mask, { x, y, r }, edge, T) {
  const c = T / 256, R = r + 5; for (let j = Math.max(0, Math.floor((y - edge - R) / c)); j < Math.min(256, (y - edge + R) / c); j++) for (let i = Math.max(0, Math.floor((x - edge - R) / c)); i < Math.min(256, (x - edge + R) / c); i++) if (Math.hypot((i + 0.5) * c - x + edge, (j + 0.5) * c - y + edge) < R) mask[j * 256 + i] = 255;
}

/** What stands on a square, by props.js: thing(kind, x, y, look x, look y), tree(x, y, form, r, h, seed), wind(tree, colours, dice), hang: garlandsInto, walk(x, y, way, metres before he turns a corner, m/s, dice): somebody on foot. x, y: metres in the tile. */
export function dressSquare({ x, y, r, seed }, free, { thing, tree, wind, hang, walk }) {
  const R = (k) => hash(seed, k * 7919 + 5), tall = Math.min(17, 10.5 + 3 * R(1) + r * 0.25), start = R(2) * 6.283, at = (a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d];
  wind(tree(x, y, 'spruce', tall * 0.235, tall, seed), 0, R(4), 3);
  const huts = r < 9 ? 0 : r < 12 ? 4 : 7; // in a bow round the tree, open towards it
  for (let i = 0; i < huts; i++) { const a = start + (i - (huts - 1) / 2) * (4.1 / (r * 0.78)), [hx, hy] = at(a, r * 0.78); if (free(hx, hy, 2.4)) thing(THING.hut, hx, hy, x - hx, y - hy, 0, 0, Math.floor(R(10 + i) * 31)); }
  for (let i = 0; i < 9; i++) { const a = start + Math.PI + (i - 4) * 0.42, d = r + 2.5, [tx, ty] = at(a, d); if (free(tx, ty, 3)) wind(tree(tx, ty, 'maple', 2 + 0.7 * R(30 + i), 5.8 + 1.8 * R(40 + i), seed + i), 0, R(50 + i)); }
  // From the tree to the lanterns round it (build.js).
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + seed, d = r + 0.5; hang.string(x, y, [0, tall * 0.62, 0], [Math.cos(a) * d, 4.3, Math.sin(a) * d], 0, R(80 + i), { sag: 1.6 }); }
  // Some stroll across, some stand in twos and threes before the huts and the tree.
  for (let i = 0; i < 46; i++) { const a = R(100 + i) * 6.283, d = r * (0.45 + 0.6 * R(160 + i)), way = a + (R(220 + i) < 0.5 ? 1.75 : -1.75), [px, py] = at(a, d); walk(px, py, way, 9 + 9 * R(280 + i), 0.45 + 0.6 * R(340 + i), R(400 + i)); }
  for (let i = 0; i < 22; i++) { const a = start + (R(500 + i) - 0.5) * 2.6, d = r * (0.42 + 0.24 * R(560 + i)), [px, py] = at(a, d); for (let j = 0; j < 1 + Math.floor(R(620 + i) * 3); j++) walk(px + j * 0.75, py + 0.4 * (j & 1), a, 3.4, 0.05, R(700 + i * 4 + j)); }
}
