import { corridors, features, fillRings, findCrossings, place, polygons, roadChains, twiceArea } from '../land/streets.js';
import { SIDE, distances } from './roofs.js';

/**
 * What the vector map says about one z14 tile, as masks and a street finder:
 * where no home can stand, and which street a home would face. Pure. Plain
 * coordinates are true metres from the tile's north-west corner, x east, y south.
 */
export const FREE = 0, STREET = 1, WATER = 2, HOUSE = 3, OTHER = 4, AIRPORT = 5, LOT = 6, PARK = 7;
/** Ground that carries something else than homes. */
const USE = new Set(['pitch', 'track', 'playground', 'school', 'kindergarten', 'university', 'college', 'hospital', 'cemetery', 'stadium', 'industrial', 'commercial', 'retail', 'military', 'railway', 'quarry', 'garages', 'dam', 'zoo', 'theme_park']);
const COVER = new Set(['golf_course']);
/** Classes of street people live on. A service road counts when it is not a car park's aisle: condominiums hang on them. */
const LIVED = { minor: 1, tertiary: 1, secondary: 1, unclassified: 1, service: 1 };
const CELL = 32;

/** A band of `half` metres either side of a line, into the mask. */
function band(mask, n, cell, a, b, half, value) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / l) * half, ny = ((b[0] - a[0]) / l) * half;
  fillRings(mask, n, cell, [[[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]], value);
}
function disc(mask, n, cell, p, r, value) {
  const R = Math.ceil(r / cell), X = Math.floor(p[0] / cell), Y = Math.floor(p[1] / cell), r2 = (r / cell) ** 2;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= r2 && X + i >= 0 && Y + j >= 0 && X + i < n && Y + j < n) mask[(Y + j) * n + X + i] = value;
}

/** Metres beside a track: a yard lies as wide as its last rail, with sheds and wagons between. */
const TRACKS = { yard: 28, siding: 14, spur: 12 };
const FLYING = new Set(['aerodrome', 'heliport', 'runway', 'taxiway', 'apron']);
/** Nobody lives inside an airport's fence, and its parked aircraft, sheds and slabs look like roofs: all of it is closed, by its outline, or by its runways where the map has none. True where there is one. */
function fences(vt, m, solid, n, cell) {
  const all = features(vt, 'aeroway', m);
  for (const f of all) if (f.type === 3 && FLYING.has(f.props.class)) { fillRings(solid, n, cell, f.rings, AIRPORT); for (const r of f.rings) for (let i = 1; i < r.length; i++) band(solid, n, cell, r[i - 1], r[i], 9, AIRPORT); }
  const inside = (p) => { const x = Math.floor(p[0] / cell), y = Math.floor(p[1] / cell); return x < 0 || y < 0 || x >= n || y >= n || solid[y * n + x] === AIRPORT; };
  for (const f of all) if (f.type === 2) for (const l of f.rings) for (let i = 1; i < l.length; i++) if (!inside(l[i - 1]) || !inside(l[i])) band(solid, n, cell, l[i - 1], l[i], f.props.class === 'runway' ? 130 : 40, AIRPORT);
  return all.length > 0;
}

/** What the map says of a square of n x n cells, streets and all: where no home can stand, and which streets people live on. */
export function readLand(vt, m, n, cell) {
  const T = n * cell, solid = new Uint8Array(n * n), chains = roadChains(vt, m).filter((c) => c.pts.some((p) => p[0] > -70 && p[1] > -70 && p[0] < T + 70 && p[1] < T + 70));
  corridors(chains, null); findCrossings(chains);
  for (const f of features(vt, 'landcover', m)) if (f.type === 3 && f.props.subclass === 'park' && f.rings.reduce((s, r) => s + twiceArea(r), 0) ** 2 > 3.6e9) fillRings(solid, n, cell, f.rings, PARK); // three hectares: what looks like a roof there is a terrace or a playground
  for (const f of features(vt, 'landuse', m)) if (f.type === 3 && USE.has(f.props.class)) fillRings(solid, n, cell, f.rings, OTHER);
  for (const f of features(vt, 'landcover', m)) if (f.type === 3 && COVER.has(f.props.subclass)) fillRings(solid, n, cell, f.rings, OTHER);
  for (const f of features(vt, 'ruins', m)) fillRings(solid, n, cell, f.rings, PARK); // ruins and the ground they lie in (ruins/find.js)
  for (const f of features(vt, 'water', m)) if (f.type === 3 && f.props.class !== 'swimming_pool') fillRings(solid, n, cell, f.rings, WATER);
  for (const f of features(vt, 'landcover', m)) if (f.type === 3 && f.props.subclass === 'beach') fillRings(solid, n, cell, f.rings, WATER); // pale and even as it is, a beach before hotels was read as their car park
  const mapped = features(vt, 'building', m).flatMap((f) => (f.type === 3 ? polygons(f).map((p) => ({ ...p, props: f.props, area: Math.abs(twiceArea(p.outer)) / 2 })) : []));
  for (const p of mapped) fillRings(solid, n, cell, [p.outer], HOUSE);
  for (const f of features(vt, 'transportation', m)) if (f.type === 2 && (f.props.class === 'rail' || f.props.class === 'transit')) for (const l of f.rings) for (let i = 1; i < l.length; i++) band(solid, n, cell, l[i - 1], l[i], TRACKS[f.props.service] ?? 9, OTHER);
  const field = fences(vt, m, solid, n, cell) && solid.slice(), inField = (x, y) => { const i = Math.floor(x / cell), j = Math.floor(y / cell); return !!field && i >= 0 && j >= 0 && i < n && j < n && field[j * n + i] === AIRPORT; };
  chains.forEach((c, id) => {
    c.id = id; c.fenced = inField(...place(c, c.lenM / 2));
    const aisle = c.cls === 'service' && (c.service === 'parking_aisle' || c.service === 'drive-through' || c.service === 'alley');
    c.lived = LIVED[c.cls] === 1 && !c.ramp && !aisle && !c.fenced; if (c.fenced) return;
    // An aisle has cars on both sides of it; other streets have a kerb and a pavement.
    const half = c.widthM / 2 + (aisle ? 6 : c.cls === 'service' ? 0.6 : c.cls === 'motorway' || c.cls === 'trunk' ? 15 : 1.6); // beside a motorway lie banks and walls
    for (let i = 1; i < c.pts.length; i++) band(solid, n, cell, c.pts[i - 1], c.pts[i], half, aisle ? LOT : STREET);
    for (const p of c.pts) disc(solid, n, cell, p, half, aisle ? LOT : STREET);
  });
  return { T, solid, chains, mapped, inField };
}

/** The nearest street a home may face, asked as street(x, y, named: the streets the home's own number names, or null): { d, turn, chain, s, side } with side +1 on the right of the chain's direction. */
export function streetsNear(chains) {
  const grid = new Map(), id = (x, y) => (x + 64) * 4096 + y + 64, at = (v) => Math.floor(v / CELL);
  for (const c of chains) if (c.lived) for (let i = 1; i < c.pts.length; i++) {
    const a = c.pts[i - 1], b = c.pts[i];
    for (let x = at(Math.min(a[0], b[0]) - 72); x <= at(Math.max(a[0], b[0]) + 72); x++) for (let y = at(Math.min(a[1], b[1]) - 72); y <= at(Math.max(a[1], b[1]) + 72); y++) (grid.get(id(x, y)) ?? grid.set(id(x, y), []).get(id(x, y))).push(c, i);
  }
  return (x, y, named = null) => {
    const list = grid.get(id(at(x), at(y)));
    let best = null;
    for (let q = 0; q < (list?.length ?? 0); q += 2) {
      const c = list[q], i = list[q + 1], a = c.pts[i - 1], b = c.pts[i], ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey, t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (y - a[1]) * ey) / l2));
      const px = a[0] + ex * t, py = a[1] + ey * t, d = Math.hypot(px - x, py - y), cost = d + (c.cls === 'service' ? 9 : c.cls === 'minor' ? 0 : 5) - (named?.has(c) ? 60 : 0);
      if (d < 72 && (!best || cost < best.cost)) best = { cost, d, chain: c, s: c.s[i - 1] + t * Math.sqrt(l2), turn: Math.atan2(ey, ex), side: ex * (y - py) - ey * (x - px) > 0 ? 1 : -1, x: px, y: py };
    }
    return best;
  };
}

/** pad: pixels the square reaches beyond the tile on each side; vt is then a tile with its neighbours (build.js, joinTiles) and coordinates count from the square's corner. */
export function readSite(vt, m, pad = 0) {
  const cell = (4096 * m) / SIDE, n = SIDE + 2 * pad, { T, solid, chains, mapped, inField } = readLand(vt, m, n, cell);

  // Ends of streets that meet nothing: many of them widen into a turning circle.
  const meets = (c, s) => c.cross.some((q) => Math.abs(q.s - s) < 4 && chains[q.other].cls !== 'service');
  const ends = new Map(), key = (p) => `${Math.round(p[0])},${Math.round(p[1])}`;
  for (const c of chains) for (const p of [c.pts[0], c.pts.at(-1)]) ends.set(key(p), (ends.get(key(p)) ?? 0) + 1);
  const heads = [], rim = (p) => p[0] < 2 || p[1] < 2 || p[0] > T - 2 || p[1] > T - 2;
  const lived = new Uint8Array(n * n);
  for (const c of chains) if (!c.fenced) {
    if (c.lived) for (let i = 1; i < c.pts.length; i++) band(lived, n, cell, c.pts[i - 1], c.pts[i], 1, c.cls === 'service' ? 1 : 2);
    if (c.cls === 'minor') for (const p of [c.pts[0], c.pts.at(-1)]) if (ends.get(key(p)) === 1 && !rim(p) && !meets(c, p === c.pts[0] ? 0 : c.lenM)) heads.push({ chain: c, p, first: p === c.pts[0] });
  }
  const reach = distances((i) => lived[i] > 0, n, 'reach'); // in metres from here on
  for (let i = 0; i < reach.length; i++) reach[i] = reach[i] === 255 ? 255 : (reach[i] * cell) / 3;

  const street = streetsNear(chains);
  // Where a service road may have homes on it: in a residential area, or not far from a street people live on; never on a stadium's car parks.
  const wood = new Uint8Array((n >> 3) ** 2); for (const f of features(vt, 'landcover', m)) if (f.type === 3 && f.props.class === 'wood') fillRings(wood, n >> 3, cell * 8, f.rings, 1); // in squares of 7 m
  const homely = new Uint8Array(n * n), W = n >> 2, near = new Uint8Array(W * W); for (let y = 0; y < W * 4; y++) for (let x = 0, i = y * n; x < W * 4; x++, i++) if (lived[i] === 2) near[(y >> 2) * W + (x >> 2)] = 1; const town = distances((i) => near[i] === 1, W, 'town');
  for (const f of features(vt, 'landuse', m)) if (f.type === 3 && f.props.class === 'residential') fillRings(homely, n, cell, f.rings, 1);
  const crowds = features(vt, 'poi', m).filter((f) => f.type === 1 && f.props.class === 'stadium').flatMap((f) => f.rings.flat());
  const condos = (x, y) => { const i = Math.floor(y / cell) * n + Math.floor(x / cell); return !crowds.some((p) => Math.hypot(p[0] - x, p[1] - y) < 340) && (homely[i] === 1 || town[Math.min(W - 1, Math.floor(y / cell / 4)) * W + Math.min(W - 1, Math.floor(x / cell / 4))] < 64); };
  return { m, T, cell, n, chains, solid, reach, mapped, heads, street, condos, inField, wood };
}

/** Turning circles the photograph confirms join the street. made: readGround's evidence. */
export function turningCircles(site, made) {
  const { heads, solid, n, cell } = site;
  const share = (x, y, r) => {
    let sum = 0, all = 0;
    for (let a = 0; a < 24; a++) for (const q of [0.55, 0.8, 0.97]) {
      const i = Math.floor((x + Math.cos((a * Math.PI) / 12) * r * q) / cell), j = Math.floor((y + Math.sin((a * Math.PI) / 12) * r * q) / cell);
      if (i >= 0 && j >= 0 && i < n && j < n) { sum += made[j * n + i] > 20 ? 1 : 0; all++; }
    }
    return sum / Math.max(1, all);
  };
  for (const h of heads) {
    const [x, y] = h.p; let best = 0;
    for (const r of [8, 10, 12.5, 15]) if (share(x, y, r) > 0.72) best = r;
    if (best) { disc(solid, n, cell, h.p, best + 1.5, STREET); h.r = best; }
  }
}
export { place };
