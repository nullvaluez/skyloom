import earcut from 'earcut';
import { isShopEdge } from '../city/shop-edge.js';
import { CELLS, DECK, GROUND, KIND, LAMP, POLY, SHARE, SHORE, SHORE_REACH, STRIP, UNIT, WALL, packCells } from './kit-format.js';
import { KIND_OF, LAMP as STREET_LAMP, LONG, trafficOf } from './traffic-lanes.js';
import { beachRows, pavementRows } from './crowd.js';
import { portLand, portQuays, portRows, portsAt, portYards } from './ports.js';
import { addTrains } from './rails.js';
import { clearRuns, corridors, crossingHalf, features, fillRings, TALL_M, findCrossings, hash, onDeck, place, polygons, railChains, rnd16, roadChains, twiceArea } from './streets.js';

const MASK = 2048;
const LAWN = new Set(['park', 'grass', 'recreation_ground', 'golf_course', 'village_green', 'meadow', 'allotments']);
const COVER = (p) => (p.class === 'wood' ? GROUND.wood : p.subclass === 'beach' ? GROUND.sand : LAWN.has(p.subclass) ? GROUND.lawn : p.subclass === 'garden' || p.subclass === 'flowerbed' || p.subclass === 'scrub' ? GROUND.garden : 0);
const USE = { pitch: GROUND.pitch, track: GROUND.track, playground: GROUND.court, cemetery: GROUND.lawn };
const SHOPS = new Set(['commercial', 'retail']);
/** Metres between lamps on one side of the street, by rank, and their strength: an avenue is lit better than a side street. */
const LAMPS = [null, [34, 0.8], [32, 1.05], [30, 1.3], [30, 1.45], [34, 1.5], [42, 1.4]];

const areaOf = (ring) => Math.abs(twiceArea(ring)) / 2;

/**
 * Footprints, water, the small streets as the share homes would have there (the map often knows a suburb's streets and none
 * of its homes) and tall houses of a tile, each as its share of the ground on a SHARE x SHARE grid; last its streets in km a square km.
 */
export function shareGrid(vt, m) {
  const n = 512, step = n / SHARE, homes = new Float32Array(SHARE * SHARE), side = (4096 * m) / SHARE, tileKm = (4096 * m) / 1000; let km = 0;
  for (const c of roadChains(vt, m)) {
    if (c.cls !== 'service') km += c.lenM / 1000;
    if (c.cls === 'minor') for (let s = 5; s < c.lenM; s += 10) { const [x, y] = place(c, s), i = Math.floor(x / side), j = Math.floor(y / side); if (i >= 0 && j >= 0 && i < SHARE && j < SHARE) homes[j * SHARE + i] += (10 / side ** 2) * 7.5; }
  }
  const houses = features(vt, 'building', m), towers = houses.filter((f) => Number(f.props.render_height) > TALL_M);
  const [built, water, tall] = [houses, features(vt, 'water', m), towers].map((list) => {
    const mask = new Uint8Array(n * n), out = new Float32Array(SHARE * SHARE);
    for (const f of list) if (f.type === 3) fillRings(mask, n, (4096 * m) / n, f.rings, 1);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[Math.floor(y / step) * SHARE + Math.floor(x / step)] += mask[y * n + x] / (step * step);
    return out;
  });
  return [built, water, homes, tall, km / (tileKm * tileKm)];
}

/** How busy the area round a place is: by its net of streets, for the map leaves out most houses of a suburb. The same from both sides of a tile's edge. */
const metroOf = (grids, tileM) => (x, y) => {
  const at = (i, j) => grids[(j + 1) * 3 + i + 1]?.[4] ?? grids[4]?.[4] ?? 6, fx = x / tileM - 0.5, fy = y / tileM - 0.5, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  return Math.min(1, Math.max(0, (at(i, j) * (1 - u) * (1 - v) + at(i + 1, j) * u * (1 - v) + at(i, j + 1) * (1 - u) * v + at(i + 1, j + 1) * u * v - 2) / 6));
};

/** Dams whose foot the map does not know: lat, lon, metres round it. */
const WEIRS = [[40.0161, -83.0938, 130], [40.1541, -83.1255, 190]]; // Griggs and O'Shaughnessy on the Scioto

/** Stretches of a shore too short to be true take the kind of the one before them. */
function settle(kinds, long, least = 34) {
  for (let i = 0; i < kinds.length;) {
    let j = i, m = 0;
    while (j < kinds.length && kinds[j] === kinds[i]) m += long[j++];
    const k = kinds[i - 1] ?? kinds[j];
    if (m < least && k !== undefined && k !== null && kinds[i] !== null && k !== SHORE.joint && kinds[i] !== SHORE.joint && kinds[i] !== SHORE.weir) for (let q = i; q < j; q++) kinds[q] = k;
    i = j;
  }
}

/** A long pier that nothing branches off is no marina: it carries a runway's approach lights, a pipe or anglers. e: { x0, y0, x1, y1, l } of its edge, all: the edges of every dock. */
function lonely(e, all) {
  const tx = (e.x1 - e.x0) / e.l, ty = (e.y1 - e.y0) / e.l; let long = 0;
  for (const o of all) {
    const mx = (o.x0 + o.x1) / 2 - e.x0, my = (o.y0 + o.y1) / 2 - e.y0, along = mx * tx + my * ty, off = Math.abs(my * tx - mx * ty), same = Math.abs(((o.x1 - o.x0) * tx + (o.y1 - o.y0) * ty) / o.l) > 0.985;
    if (same) { if (off < 9) long += o.l / 2; } else if (along > -45 && along < e.l + 45 && off < 45) return false; // both sides of it count, so half of each
  }
  return long > 90;
}

/** The piers of a tile, { rings, deck (DECK) }: mapped areas, and docks the map knows as lines. */
function pierShapes(vt, m) {
  const out = [], sand = features(vt, 'landcover', m).filter((f) => f.type === 3 && f.props.class === 'sand');
  const onBeach = (p) => sand.some((f) => f.rings[0].some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 60));
  for (const f of features(vt, 'transportation', m)) if (f.props.class === 'pier') {
    if (f.type === 3) out.push({ rings: f.rings, deck: f.rings[0].some(onBeach) ? DECK.stilts : areaOf(f.rings[0]) < 260 ? DECK.dock : DECK.pier });
    else if (f.type === 2) for (const line of f.rings) {
      let long = 0; for (let i = 1; i < line.length; i++) long += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      const high = long > 60 && line.some(onBeach), half = high ? 2.4 : 1.15;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.6) continue;
        const dx = ((b[0] - a[0]) / l) * half, dy = ((b[1] - a[1]) / l) * half, e = i > 1 ? 1 : 0; // the next piece covers the corner
        out.push({ rings: [[[a[0] - dx * e + dy, a[1] - dy * e - dx], [b[0] + dy, b[1] - dx], [b[0] - dy, b[1] + dx], [a[0] - dx * e - dy, a[1] - dy * e + dx], [a[0] - dx * e + dy, a[1] - dy * e - dx]]], deck: high ? DECK.stilts : DECK.dock });
      }
    }
  }
  return out;
}

/** Reeds and salt marsh stand out of the water the map puts them in. */
const marshes = (vt, m) => features(vt, 'landcover', m).filter((f) => f.type === 3 && f.props.class === 'wetland');

/**
 * A tile's own shores, [x0, y0, x1, y1, kind (SHORE), DECK] in metres, the water on
 * the side of (-dy, dx): where its water ends, but not where the map cuts it
 * off. What stands there is read from the land cover beside it, and where that
 * is silent from how built the place is. at(lat, lon) puts a place of the world into the tile. coral: a warm clear sea, whose
 * shores are sand wherever nobody has built a wall.
 */
export function shoreLines(vt, m, [built, flood], at = null, coral = false) {
  const tileM = 4096 * m, n = 512, cell = tileM / n, out = [], cover = new Uint8Array(n * n), COVERS = { wood: 1, grass: 1, farmland: 1, rock: 2, wetland: 3, sand: 4 };
  const lands = features(vt, 'landcover', m).filter((f) => f.type === 3 && COVERS[f.props.class]).sort((a, b) => COVERS[a.props.class] - COVERS[b.props.class]);
  for (const f of lands) fillRings(cover, n, cell, f.rings, COVERS[f.props.class]);
  for (const f of features(vt, 'landuse', m)) if (f.type === 3 && f.props.class === 'dam') fillRings(cover, n, cell, f.rings, 5);
  const fine = tileM / MASK, wet = new Uint8Array(MASK * MASK), isWet = (x, y) => { const c = Math.floor(x / fine), r = Math.floor(y / fine); return c >= 0 && r >= 0 && c < MASK && r < MASK && wet[r * MASK + c]; };
  const near = (x, y, reach, kind) => { let sum = 0, k = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const c = Math.floor((x + (i * reach) / 2) / cell), r = Math.floor((y + (j * reach) / 2) / cell); if (c >= 0 && r >= 0 && c < n && r < n) { sum += cover[r * n + c] === kind; k++; } } return sum / (k || 1); };
  // How built the dry ground is within a square round a place.
  const dense = (x, y, reach) => { const c = (v) => Math.min(SHARE - 1, Math.max(0, Math.floor((v / tileM) * SHARE))); let sum = 0, dry = 1; for (let r = c(y - reach); r <= c(y + reach); r++) for (let q = c(x - reach); q <= c(x + reach); q++) { sum += built[r * SHARE + q]; dry += 1 - flood[r * SHARE + q]; } return sum / dry; };
  const rim = (a, b) => [0, 1].some((k) => (a[k] <= 0 && b[k] <= 0) || (a[k] >= tileM && b[k] >= tileM));
  const piers = pierShapes(vt, m), water = features(vt, 'water', m).filter((f) => f.type === 3 && f.props.class !== 'swimming_pool'), reeds = marshes(vt, m);
  const sea = water.some((f) => f.props.class === 'ocean'), port = at ? portLand(vt, m, portsAt(at)) : null, weirs = at ? WEIRS.map(([lat, lon, r]) => [...at(lat, lon), r]) : [];
  for (const f of water) for (const q of polygons(f)) fillRings(wet, MASK, fine, [q.outer, ...q.holes], 1); // one lake at a time: a row is only searched for its own edges
  for (const f of [...reeds, ...piers]) fillRings(wet, MASK, fine, f.rings, 0);
  // Two points 3 m to the sides of a piece of ring: inside its polygon and outside.
  const sides = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, nx = ((a[1] - b[1]) / l) * 3, ny = ((b[0] - a[0]) / l) * 3; return [x, y, isWet(x + nx, y + ny), isWet(x - nx, y - ny)]; };
  for (const [list, kind] of [[piers, SHORE.quay], [reeds, SHORE.marsh]]) for (const f of list) for (const ring of f.rings) for (let i = ring.length - 1; i > 0; i--) { const a = ring[i - 1], b = ring[i]; if (!rim(a, b) && sides(a, b)[3]) out.push([...b, ...a, kind, f.deck ?? 0]); }
  const kindOf = (f, a, b) => {
    const [x, y, inside, outside] = sides(a, b); if (rim(a, b) || !inside) return null;
    const dam = near(x, y, 36, 5) > 0.1, small = f.props.class === 'river' || Math.abs(twiceArea(f.rings[0])) < 1e5;
    if (outside) return f.props.class === 'river' && (dam || weirs.some(([wx, wy, r]) => Math.hypot(x - wx, y - wy) < r)) ? SHORE.weir : SHORE.joint;
    if (dam && small) return SHORE.weir;
    if (near(x, y, 30, 4) > 0.1) return SHORE.beach;
    if (near(x, y, 40, 3) > 0.14) return SHORE.marsh;
    if (near(x, y, 24, 2) > 0.14) return SHORE.rock;
    if (port && [[34, 0], [-34, 0], [0, 34], [0, -34]].some(([p, q]) => port.has(x + p, y + q))) return SHORE.quay;
    if (sea && coral && dense(x, y, 260) < 0.16) return SHORE.beach;
    if (dense(x, y, 1300) < 0.012) return sea ? SHORE.rock : SHORE.bank;
    return !sea && (near(x, y, 24, 1) > 0.2 || dense(x, y, 260) < 0.18) ? SHORE.bank : SHORE.quay;
  };
  for (const f of water) for (const ring of f.rings) {
    const kinds = [], long = [];
    for (let i = 1; i < ring.length; i++) { kinds.push(kindOf(f, ring[i - 1], ring[i])); long.push(Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1])); }
    settle(kinds, long);
    kinds.forEach((k, i) => { if (k !== null) out.push([...ring[i], ...ring[i + 1], k, DECK.wall]); });
  }
  return out;
}

/** The middle tile of a 3 x 3 mosaic of one grid, twice box-blurred by r cells: the same on both sides of a tile edge. */
function blurred(grids, r) {
  const n = SHARE * 3;
  let a = new Float32Array(n * n), b = new Float32Array(n * n);
  grids.forEach((g, i) => { if (g) for (let y = 0; y < SHARE; y++) a.set(g.subarray(y * SHARE, (y + 1) * SHARE), (Math.floor(i / 3) * SHARE + y) * n + (i % 3) * SHARE); });
  for (let pass = 0; pass < 4; pass++) { // rows, turned, four times: two blurs each way
    for (let y = 0; y < n; y++) {
      let sum = 0;
      for (let x = -r; x < n; x++) {
        if (x + r < n) sum += a[y * n + x + r];
        if (x - r - 1 >= 0) sum -= a[y * n + x - r - 1];
        if (x >= 0) b[x * n + y] = sum / (2 * r + 1);
      }
    }
    [a, b] = [b, a];
  }
  const out = new Float32Array(SHARE * SHARE);
  for (let y = 0; y < SHARE; y++) out.set(a.subarray((SHARE + y) * n + SHARE, (SHARE + y) * n + 2 * SHARE), y * SHARE);
  return out;
}

/** How far the water of the middle tile lies from land, looking into the tiles round it (steps of 8 m, 0 = land). */
function roomGrid(grids, tileM) {
  const n = SHARE * 3, cell = tileM / SHARE / 8, d = new Float32Array(n * n), out = new Uint8Array(SHARE * SHARE);
  grids.forEach((g, i) => { for (let y = 0; y < SHARE; y++) for (let x = 0; x < SHARE; x++) d[(Math.floor(i / 3) * SHARE + y) * n + (i % 3) * SHARE + x] = g && g[1][y * SHARE + x] > 0.96 ? 1e6 : 0; });
  const step = (i, x, y, dx, dy, w) => { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < n && Y < n) d[i] = Math.min(d[i], d[Y * n + X] + w); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; step(i, x, y, -1, 0, 1); step(i, x, y, 0, -1, 1); step(i, x, y, -1, -1, 1.41); step(i, x, y, 1, -1, 1.41); }
  for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) { const i = y * n + x; step(i, x, y, 1, 0, 1); step(i, x, y, 0, 1, 1); step(i, x, y, 1, 1, 1.41); step(i, x, y, -1, 1, 1.41); }
  for (let y = 0; y < SHARE; y++) for (let x = 0; x < SHARE; x++) out[y * SHARE + x] = Math.min(255, d[(SHARE + y) * n + SHARE + x] * cell);
  return out;
}

/**
 * One z14 tile as page geometry. grids: the share grids of the 3 x 3 tiles round
 * it. A full kit has inferred street widths, markings, walls and lamps; a lite
 * one, for the far pages, has roads of their class's width and a band of light.
 * shores: the shoreLines of the same 3 x 3 tiles. origin: the tile's corner in
 * metres on a plane its neighbours share, tile: its number (traffic-lanes.js), at(lat, lon): a place of the world in the tile's metres.
 */
export function buildKit(vt, { m, full, region, grids, shores = [], origin = [0, 0], tile = [0, 0], at = null }) {
  const u = UNIT / m, tileM = 4096 * m, around = (which, r) => { const [built, water] = [which, 1].map((i) => blurred(grids.map((g) => g?.[i]), r)); return built.map((b, i) => b / Math.max(0.12, 1 - water[i])); }; // share of the dry ground
  const shares = [around(0, 2), around(0, 14), around(3, 2), around(3, 14)], wide = shares[1], homes = blurred(grids.map((g) => g?.[2]), 9);
  const districtAt = (x, y) => { const c = (v) => Math.min(SHARE - 1, Math.max(0, Math.floor((v / tileM) * SHARE))); const i = c(y) * SHARE + c(x); return Math.max(wide[i], Math.min(0.10, homes[i])); };
  // Streets of homes the map does not know: HOMES finds them and sets their lamps, so ours show no heads there.
  const guests = new Set(), unmapped = (x, y) => { const c = (v) => Math.min(SHARE - 1, Math.max(0, Math.floor((v / tileM) * SHARE))), i = c(y) * SHARE + c(x); return homes[i] > 0.03 && homes[i] > wide[i]; };
  const share = new Uint8Array(SHARE * SHARE * 4);
  shares.forEach((s, j) => { for (let i = 0; i < SHARE * SHARE; i++) share[i * 4 + j] = Math.min(255, s[i] * 255); });

  const buildings = features(vt, 'building', m).filter((f) => f.type === 3 && !(Number(f.props.render_min_height) > 2));
  const water = features(vt, 'water', m).filter((f) => f.type === 3);
  const chains = roadChains(vt, m), mask = full ? new Uint8Array(MASK * MASK) : null; // 1 house, 2 water, 3 tall house, 4 pier
  if (full) {
    const cell = tileM / MASK;
    for (const f of buildings) fillRings(mask, MASK, cell, f.rings, Number(f.props.render_height) > TALL_M ? 3 : 1);
    for (const f of water) if (f.props.class !== 'swimming_pool') fillRings(mask, MASK, cell, f.rings, 2);
    findCrossings(chains);
    corridors(chains, (x, y) => { const i = Math.floor(x / cell), j = Math.floor(y / cell); return i < 0 || j < 0 || i >= MASK || j >= MASK ? 0 : mask[j * MASK + i]; }, region.verge);
  } else { findCrossings(chains); corridors(chains, null); }

  // ---- strips -----------------------------------------------------------------
  const strips = [], glow = [], lamps = [], cars = [];
  const strip = (into, kind, a, b, width, along, seed, aux = 0, caps = 0) => into.push([a[0] * u, a[1] * u, b[0] * u, b[1] * u, width * 100, along * 10, kind, seed, aux, caps]);
  /** A chain's line between s0 and s1 at an offset, one strip a segment, round where it bends. */
  const exits = chains.filter((c) => c.ramp).flatMap((c) => [c.pts[0], c.pts.at(-1)]), nearExit = (p) => exits.some((e) => Math.hypot(e[0] - p[0], e[1] - p[1]) < 240);
  const run = (into, c, s0, s1, off, kind, width, seed, aux = 0, ends = 0) => {
    let a = place(c, s0, off), at = s0;
    for (let i = 1; i < c.s.length && at < s1; i++) {
      const s = Math.min(s1, c.s[i]);
      if (s <= at + 0.05) continue;
      const b = place(c, s, off);
      strip(into, kind, a, b, width, at, seed, aux, (at === s0 ? ends & 1 : 1) | (s === s1 ? ends & 2 : 2));
      a = b;
      at = s;
    }
  };
  /** All of a street that lies on the ground. */
  const lay = (into, c, off, kind, width, seed, aux = 0, ends = 0) => { for (const [a, b] of c.ground) run(into, c, a, b, off, kind, width, seed, aux, (a === 0 ? ends & 1 : 0) | (b === c.lenM ? ends & 2 : 0)); };
  // Which chain ends run on into another road: those are rounded, a dead end is cut square.
  const nodes = new Map(), nodeAt = (p) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
  for (const c of chains) for (const p of [c.pts[0], c.pts.at(-1)]) if (c.cls !== 'service') nodes.set(nodeAt(p), (nodes.get(nodeAt(p)) ?? 0) + 1);
  const meets = (p) => nodes.get(nodeAt(p)) === 2;

  for (const c of chains) {
    const seed = Math.floor(hash(c.pts[0][0] * 4, c.pts[0][1] * 4, c.lenM) * 32767), [mx, my] = place(c, c.lenM / 2), district = districtAt(mx, my);
    const ends = (meets(c.pts[0]) ? 1 : 0) | (meets(c.pts.at(-1)) ? 2 : 0), aux = c.lanes | (c.park << 4) | (c.oneway ? 64 : 0) | (c.rank << 7), town = district > 0.05;
    c.seed = seed;
    c.lit = c.cls === 'service' ? 0 : Math.min(1, Math.max(0, (district - 0.03) / 0.09));
    if (c.cls === 'service') { if (full) lay(strips, c, 0, KIND.service, c.widthM, seed, town ? 1 : 0); continue; }
    const walkL = full ? (c.urban ? c.walkLeftM : 0) : district > 0.12 && c.rank < 5 ? 3 : 0, walkR = full ? (c.urban ? c.walkRightM : 0) : walkL;
    if (walkL + walkR) lay(strips, c, (walkR - walkL) / 2, KIND.walk, c.widthM + walkL + walkR, seed, 0, ends);
    if (full && c.pathM) for (const side of [-1, 1]) thinPath(c, side, seed);
    if (full && town) lay(strips, c, 0, KIND.kerb, c.widthM + (c.core ? 0.55 : 0.34), seed, c.core ? 0 : 1, ends);
    lay(strips, c, 0, KIND.road, c.widthM, seed, aux, ends);
    if (full) markRoad(c);
    else if (c.lit > 0) lay(glow, c, 0, KIND.road, c.widthM + 9, seed, Math.round(c.lit * (LAMPS[c.rank]?.[1] ?? 1) * 100), ends);
  }

  /** The path along a street of houses: narrow, and lost here and there under trees and drives. */
  function thinPath(c, side, seed) {
    const off = side * (c.widthM / 2 + c.vergeM + c.pathM / 2 + 0.15);
    if (c.row) { lay(strips, c, off - side * 0.15, KIND.walk, c.pathM, seed, 1); return; }
    for (const [a, b] of c.ground) for (let s = a + 6 * hash(seed, side, 1), i = 0; s < b - 4; i++) { const e = Math.min(b, s + 16 + 34 * hash(seed, i, side + 5)); run(strips, c, s, e, off, KIND.walk, c.pathM, seed, 1); s = e + 3 + 9 * hash(seed, i, side + 9); }
  }

  function markRoad(c) {
    const yellow = region.yellow ? 1 : 0, half = c.widthM / 2, hand = region.left ? -1 : 1, kerbside = c.park === 2 ? [1, 1] : c.park ? (hand > 0 ? [0, 1] : [1, 0]) : [0, 0];
    const left = -half + kerbside[0] * 2.1, right = half - kerbside[1] * 2.1, lane = (right - left) / c.lanes;
    const open = clearRuns(chains, c, (o) => (o.cls === 'service' ? 0.5 : c.urban ? 5.6 : 2));
    if (c.rank >= 2 || c.core) for (const [a, b] of open) {
      for (let i = 1; i < c.lanes; i++) {
        const middle = !c.oneway && i === c.lanes / 2;
        if (middle && (yellow || c.rank >= 3)) run(strips, c, a, b, left + lane * i, KIND.double, 0.42, c.seed, yellow);
        else run(strips, c, a, b, left + lane * i, KIND.dash, 0.13, c.seed);
      }
      if (c.rank >= 5 || (c.rank >= 3 && !c.urban)) for (const side of [-1, 1]) run(strips, c, a, b, side * (half - 0.3), KIND.line, 0.14, c.seed, side < 0 && c.oneway ? yellow : 0);
      for (const side of [0, 1]) if (kerbside[side]) run(strips, c, a, b, (side ? 1 : -1) * (half - 2.1), KIND.line, 0.1, c.seed);
    }
    // Crossings: bars from kerb to kerb, and a stop line before them.
    if (c.urban && c.cls !== 'motorway' && !c.ramp) for (const q of c.cross) {
      const o = chains[q.other];
      if (o.cls === 'service' || o.cls === 'motorway' || o.ramp || !(c.core || (Math.max(c.rank, o.rank) > 2 && Math.min(c.rank, o.rank) > 1))) continue;
      const reach = crossingHalf(chains, c, q, 0);
      for (const way of [-1, 1]) {
        const s = q.s + way * (reach + 2.4), stop = q.s + way * (reach + 5);
        if (s < 1.5 || s > c.lenM - 1.5 || c.cross.some((k) => k !== q && Math.abs(k.s - s) < crossingHalf(chains, c, k, 1.6))) continue;
        strip(strips, KIND.zebra, place(c, s, -half + 0.35), place(c, s, half - 0.35), 3, 0, c.seed);
        const from = c.oneway || way * hand > 0 ? -half + 0.3 : 0.15, to = c.oneway || way * hand < 0 ? half - 0.3 : -0.15;
        if ((!c.oneway || way < 0) && stop > 1 && stop < c.lenM - 1) strip(strips, KIND.stop, place(c, stop, from), place(c, stop, to), 0.4, 0, c.seed);
      }
    }
    if (c.park) for (const [a, b] of clearRuns(chains, c, (o) => (o.cls === 'service' ? 1.5 : 8))) for (const side of [0, 1]) if (kerbside[side]) {
      for (let s = a + 3; s < b - 2.6; s += 6) {
        const r = hash(c.seed, s * 8, side);
        if (r > (c.core ? 0.8 : 0.42)) continue;
        const long = 4.2 + r * 0.9, off = (side ? 1 : -1) * (half - 1.02 - 0.12 * hash(c.seed, s * 8, side + 7)), p = place(c, s, off), turn = side === (hand > 0 ? 1 : 0) || c.oneway ? 1 : -1;
        cars.push({ x: p[0], y: p[1], dx: p[2] * turn, dy: p[3] * turn, long, seed: Math.floor(hash(c.seed, s * 8, side + 3) * 32767) });
      }
    }
    if (c.lit > 0 && LAMPS[c.rank]) {
      const theirs = unmapped(...place(c, c.lenM / 2));
      const [gap, power] = LAMPS[c.rank], both = c.widthM > 9 && c.urban, step = (c.urban ? gap : gap * 1.4) * (both ? 1 : 0.72);
      for (const side of both ? [-1, 1] : [1]) for (let s = side > 0 ? 6 : 6 + step / 2; s < c.lenM - 4; s += step) {
        if (onDeck(c, s)) continue;
        const p = place(c, s, side * (half + 0.7));
        if (c.rank > 5 && !c.ramp && !nearExit(p)) continue; // between its exits a motorway is lit by its cars
        if (theirs) guests.add(lamps.length); lamps.push([p[0] * u, p[1] * u, 300, 100 * power * c.lit * (0.9 + 0.2 * hash(c.seed, s, side))]);
      }
    }
  }
  // The same cars as things that stand on the road (traffic.js), in the colour the page paints them.
  const parked = cars.map((c) => [c.x * u, c.y * u, c.dx, c.dy, (c.long > 4.72 ? 1 : 0) + Math.min(0.999, rnd16(c.seed, 1, 7)), 0, 0, 0]);
  for (const c of cars) strip(strips, KIND.car, [c.x - (c.dx * c.long) / 2, c.y - (c.dy * c.long) / 2], [c.x + (c.dx * c.long) / 2, c.y + (c.dy * c.long) / 2], 1.86, 0, c.seed);

  // ---- paths, rails -----------------------------------------------------------
  const areas = [], top = pierShapes(vt, m).map((p) => [{ rings: p.rings }, p.deck === DECK.pier ? GROUND.plaza : GROUND.timber, 0, p.deck]);
  for (const f of features(vt, 'transportation', m)) {
    const p = f.props;
    if (p.brunnel === 'tunnel' || p.brunnel === 'bridge') continue;
    if (f.type === 3) {
      if (p.class === 'path') areas.push([f, p.subclass === 'cycleway' ? GROUND.asphalt : GROUND.plaza, 1]);
      continue;
    }
    const path = p.class === 'path', rail = p.class === 'rail';
    if (f.type !== 2 || !full || (!path && !rail)) continue;
    for (const line of f.rings) {
      const mid = line[line.length >> 1], town = districtAt(mid[0], mid[1]) > 0.06;
      // A trail through a wood is not paved: outside a town only the paths the map calls paved.
      if (path && !town && p.surface !== 'paved') continue;
      const width = rail ? 3.4 : p.subclass === 'pedestrian' ? 5 : p.subclass === 'cycleway' ? 2.8 : 2.3, seed = Math.floor(hash(line[0][0] * 4, line[0][1] * 4) * 32767);
      let along = 0;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 0.05) continue;
        strip(strips, rail ? KIND.rail : KIND.path, a, b, width, along, seed, p.subclass === 'cycleway' ? 1 : 0, 3);
        // Park paths have their own, lower lamps.
        if (path && town) for (let s = 26 - (along % 26); s < l; s += 26) lamps.push([(a[0] + ((b[0] - a[0]) * s) / l) * u, (a[1] + ((b[1] - a[1]) * s) / l) * u, 200, 42]);
        along += l;
      }
    }
  }

  // Container ports: their land is paved, whatever the photo shows, full of boxes and lit from high masts; near and far alike, for they are seen for miles.
  const ports = at ? portsAt(at) : [], land = portLand(vt, m, ports); let berths = [];
  if (land) {
    const quays = portQuays(shores, ports, tileM);
    if (!land.polys.length) { land.polys.push(...portYards(quays)); for (const f of land.polys) fillRings(land.mask, 512, tileM / 512, f.rings, 1); }
    for (const f of land.polys) areas.push([f, GROUND.asphalt, -1, DECK.dock]);
    const share_ = (v) => Math.min(SHARE - 1, Math.max(0, Math.floor((v / tileM) * SHARE))), port = portRows(quays, land, [...buildings, ...water].map((f) => f.rings), [...chains, ...railChains(vt, m)], u, tileM, origin, (x, y) => (grids[4]?.[1][share_(y) * SHARE + share_(x)] ?? 0) > 0.5), { rows, masts } = port;
    if (!full) berths = port.berths; parked.push(...rows); for (const [x, y] of masts) lamps.push([x * u, y * u, 720, 170]);
  }

  // ---- polygons ---------------------------------------------------------------
  const cover = features(vt, 'landcover', m).filter((f) => f.type === 3).map((f) => [f, COVER(f.props), 0, f.props.subclass === 'beach' ? DECK.pier : 0]).filter((a) => a[1]); // a beach is sand wherever it lies, also between towers, where a bare lot is paved
  const use = features(vt, 'landuse', m).filter((f) => f.type === 3 && USE[f.props.class]).map((f) => [f, USE[f.props.class], f.props.class === 'cemetery' ? 0 : 2]);
  const verts = [];
  const paint = (list) => {
    const polys = [];
    for (const [f, id, order, deck = 0] of list) for (const p of polygons(f)) polys.push({ p, id, order, deck, area: areaOf(p.outer) });
    polys.sort((a, b) => a.order - b.order || b.area - a.area); // a flower bed lies on its lawn
    for (const { p, id, deck, area } of polys) {
      if (area < 2) continue;
      const flat = [], holes = [], tag = id | (Math.floor(hash(p.outer[0][0] * 4, p.outer[0][1] * 4) * 1023) << 5);
      for (const r of [p.outer, ...p.holes]) { if (flat.length) holes.push(flat.length / 2); for (const q of r) flat.push(q[0], q[1]); }
      for (const i of earcut(flat, holes.length ? holes : undefined)) verts.push(flat[i * 2] * u, flat[i * 2 + 1] * u, tag, deck);
      if (full && id === GROUND.pitch && area > 150) for (let i = 1; i < p.outer.length; i++) strip(strips, KIND.line, p.outer[i - 1], p.outer[i], 0.12, 0, 0, 0, 3);
    }
    return verts.length / POLY;
  };
  const ground = paint([...cover, ...areas, ...use]), piers = paint(top), dry = paint(marshes(vt, m).map((f) => [f, GROUND.wood, 0])); paint(water.map((f) => [f, GROUND.sand, 0]));
  // Where a river and a bay meet, the map can leave a hair between the two.
  for (const [x0, y0, x1, y1, kind] of shores[4] ?? []) if (kind === SHORE.joint) { const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = ((y1 - y0) / l) * 2, ny = ((x0 - x1) / l) * 2; for (const [x, y] of [[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 + nx, y0 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]) verts.push(x * u, y * u, GROUND.sand, 0); }
  const end = verts.length / POLY;

  // A quay's stone edge, wide in a town.
  if (full) for (const [x0, y0, x1, y1, kind] of shores[4] ?? []) if (kind === SHORE.quay) strip(strips, KIND.kerb, [x0, y0], [x1, y1], districtAt((x0 + x1) / 2, (y0 + y1) / 2) > 0.12 ? 3 : 1.4, 0, 0, 0, 3);

  const quays = full ? quayRows((shores[4] ?? []).filter((r) => r[4] === SHORE.quay), u) : [];
  // Boats at the docks, bow in or stern in, where there is water for their whole length.
  if (full) {
    const docks = pierShapes(vt, m); for (const d of docks) fillRings(mask, MASK, tileM / MASK, d.rings, 4);
    const floats = (x, y) => { const i = Math.floor((x / tileM) * MASK), j = Math.floor((y / tileM) * MASK); return i >= 0 && j >= 0 && i < MASK && j < MASK && mask[j * MASK + i] === 2; };
    const edges = (shores[4] ?? []).filter((r) => r[4] === SHORE.quay && r[5] === DECK.dock).map(([x0, y0, x1, y1]) => ({ x0, y0, x1, y1, l: Math.hypot(x1 - x0, y1 - y0) })).filter((e) => e.l >= 7);
    for (const { x0, y0, x1, y1, l } of edges) {
      if (lonely({ x0, y0, x1, y1, l }, edges)) continue;
      const tx = (x1 - x0) / l, ty = (y1 - y0) / l, big = hash(x0, y0, 3) < 0.25;
      for (let s = big ? 4 : 2.6, i = 0; s < l - 2; s += big ? 6.6 : 4.8, i++) {
        const r = hash(x0 * 4 + i, y0 * 4, 11), which = big ? (r < 0.45 ? KIND_OF.cruiser : KIND_OF.sloop) : r < 0.5 ? KIND_OF.launch : KIND_OF.sloop, long = LONG[which], q = long / 2 + 0.7; if (hash(x0 * 4 + i, y0 * 4, 12) > 0.74) continue;
        const bx = x0 + tx * s - ty * q, by = y0 + ty * s + tx * q, turn = hash(x0 * 4 + i, y0 * 4, 13) < 0.7 ? 1 : -1;
        if (![0.15, 0.5, 1, 1.12].every((k) => [-1.3, 1.3].every((e) => floats(x0 + tx * (s + e) - ty * (0.7 + long * k), y0 + ty * (s + e) + tx * (0.7 + long * k))))) continue;
        parked.push([bx * u, by * u, ty * turn, -tx * turn, which + Math.min(0.999, r), 0, 0, 0]);
      }
    }
    parked.push(...pavementRows(chains, districtAt, u));
    if ((shores[4] ?? []).some((r) => r[4] === SHORE.beach)) {
      const sand = new Uint8Array(512 * 512); for (const f of features(vt, 'landcover', m)) if (f.type === 3 && f.props.class === 'sand') fillRings(sand, 512, tileM / 512, f.rings, 1);
      parked.push(...beachRows(shores[4], (x, y) => { const c = Math.floor((x / tileM) * 512), r = Math.floor((y / tileM) * 512), i = Math.floor((x / tileM) * MASK), j = Math.floor((y / tileM) * MASK); return c >= 0 && r >= 0 && c < 512 && r < 512 && sand[r * 512 + c] === 1 && mask[j * MASK + i] === 0; }, u));
    }
  }

  // ---- walls ------------------------------------------------------------------
  const walls = [];
  if (full) {
    const shops = features(vt, 'landuse', m).filter((f) => f.type === 3 && SHOPS.has(f.props.class)).flatMap(polygons), roadNear = nearestRoad(chains);
    for (const f of buildings) for (const p of polygons(f)) {
      const hM = Number(f.props.render_height) || 5, areaM2 = areaOf(p.outer), landuse = shops.some((s) => inside(s.outer, p.outer[0])) ? 'commercial' : '';
      for (const ring of [p.outer, ...p.holes]) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[j], b = ring[i], lenM = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (lenM < 0.4) continue;
        const road = lenM >= 5 && hM >= 4 ? roadNear((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) : null;
        const shop = road && isShopEdge({ hM, areaM2, cls: f.props.class, landuse }, { lenM, roadClass: road.cls, roadM: road.d });
        walls.push([a[0] * u, a[1] * u, b[0] * u, b[1] * u, shop ? 60 + Math.round(60 * hash(a[0] * 4, a[1] * 4, 5)) : 0, Math.floor(hash(a[0] * 4, a[1] * 4, 6) * 4000)]);
      }
    }
  }

  // Lamps the water can mirror: along lit streets within some 50 m of it.
  const quay = [];
  if (!full && water.length) {
    const n1 = 512, wet = new Uint8Array(n1 * n1), cell = tileM / n1, isWet = (x, y) => { const c = Math.floor(x / cell), r = Math.floor(y / cell); return c >= 0 && r >= 0 && c < n1 && r < n1 && wet[r * n1 + c]; };
    for (const f of water) if (f.props.class !== 'swimming_pool') fillRings(wet, n1, cell, f.rings, 1);
    for (const c of chains) if (c.lit > 0 && LAMPS[c.rank]) for (let s = 8; s < c.lenM && quay.length < 4500; s += LAMPS[c.rank][0]) {
      if (onDeck(c, s)) continue;
      const [x, y] = place(c, s, c.widthM / 2); let near = false;
      for (let q = 0; q < 16 && !near; q++) { const r = q < 8 ? 26 : 52; near = isWet(x + Math.cos((q * Math.PI) / 4) * r, y + Math.sin((q * Math.PI) / 4) * r); }
      if (near && !isWet(x, y)) quay.push(x * u, y * u, 100 * LAMPS[c.rank][1] * c.lit * (0.7 + 0.6 * hash(c.seed, s)));
    }
  }

  // The lines of the ferries, [points, x z, ...] one after the other.
  const ferries = full ? [] : features(vt, 'transportation', m).filter((f) => f.type === 2 && f.props.class === 'ferry').flatMap((f) => f.rings.filter((l) => l.length > 1).flatMap((l) => [l.length, ...l.flatMap((p) => [p[0] * u, p[1] * u])]));

  const still = (signals, masts) => new Float32Array([...signals, ...masts, ...lamps.flatMap((l, i) => (guests.has(i) ? [] : [[l[0], l[1], 1, 0, STREET_LAMP + ((i * 0.618) % 1) * 0.99, l[3] / 100, 0, 0]])), ...parked].flat());
  const grown = (pad) => (r) => { const g = pad(r); return [Math.min(r[0], r[2]) - g, Math.min(r[1], r[3]) - g, Math.max(r[0], r[2]) + g, Math.max(r[1], r[3]) + g]; };
  const wide1 = grown((r) => (r[4] / 200 + 1.5) * u);
  const n = full ? CELLS : 1, banks = [];
  shores.forEach((lines, i) => { const dx = ((i % 3) - 1) * tileM, dy = (Math.floor(i / 3) - 1) * tileM, inside_ = (a, b) => Math.max(a, b) > -SHORE_REACH && Math.min(a, b) < tileM + SHORE_REACH;
    for (const [x0, y0, x1, y1, kind] of lines ?? []) if (kind !== SHORE.joint && inside_(x0 + dx, x1 + dx) && inside_(y0 + dy, y1 + dy)) { const c = (v) => Math.min(32000, Math.max(-3300, v * u)); banks.push([c(x0 + dx), c(y0 + dy), c(x1 + dx), c(y1 + dy), kind, 0]); } });
  return {
    full, port: land !== null && land.polys.length > 0, fresh: water.length > 0 && water.every((f) => ['lake', 'pond', 'swimming_pool'].includes(f.props.class)), strips: packCells(n, strips, STRIP, wide1, (r) => r[6]), glow: packCells(n, glow, STRIP, wide1),
    walls: packCells(n, walls, WALL, grown(() => 9 * u)), shores: packCells(n, banks, WALL, grown(() => SHORE_REACH * u)), lamps: packCells(n, lamps, LAMP, (r) => { const g = (r[2] / 10) * u; return [r[0] - g, r[1] - g, r[0] + g, r[1] + g]; }),
    polys: { data: Int16Array.from(verts), ground, piers, dry, end }, share, room: roomGrid(grids, tileM), quay: Int16Array.from(quay), quays: Int16Array.from(quays.flat()), ferries: Int16Array.from(ferries), berths: Int16Array.from(berths.flat()),
    /** The cars take as long as all the rest: asked for when the kit is on its way. */
    traffic: () => {
      const cell = (v) => Math.min(SHARE - 1, Math.max(0, Math.floor((v / tileM) * SHARE))), at = { origin, tile, tileM, metroAt: metroOf(grids, tileM), wetAt: (x, y) => (grids[4]?.[1][cell(y) * SHARE + cell(x)] ?? 0) > 0.5 };
      const { signals, masts = [], ...t } = addTrains(vt, m, u, region, trafficOf(chains, u, region, districtAt, at), at); return { ...t, still: still(signals, masts) };
    },
    stats: { chains: chains.length, strips: strips.length, walls: walls.length, lamps: lamps.length, cars: cars.length },
  };
}

/** Walls along a quay, piece by piece, with what makes neighbours meet at a corner. */
function quayRows(lines, u) {
  const out = [], way = ([x0, y0, x1, y1]) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1; return [(y0 - y1) / l, (x1 - x0) / l]; }, key = (x, y) => `${Math.round(x * 4)},${Math.round(y * 4)}`;
  const from = new Map(lines.map((r) => [key(r[0], r[1]), r])), to = new Map(lines.map((r) => [key(r[2], r[3]), r]));
  const corner = (n, other) => { if (!other) return n; const o = way(other), x = n[0] + o[0], y = n[1] + o[1], l = x * n[0] + y * n[1]; return l < 0.35 ? n : [x / l, y / l]; };
  let along = 0;
  for (const r of lines) {
    const long = Math.hypot(r[2] - r[0], r[3] - r[1]); if (long < 0.3) continue;
    const n = way(r), a = corner(n, to.get(key(r[0], r[1]))), b = corner(n, from.get(key(r[2], r[3])));
    out.push([r[0] * u, r[1] * u, r[2] * u, r[3] * u, a[0] * 4096, a[1] * 4096, b[0] * 4096, b[1] * 4096, (along % 3000) * 10, r[5] ?? 0, Math.floor(hash(r[0], r[1]) * 32767), 0]);
    along += long;
  }
  return out;
}

function inside(ring, p) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    if (b[1] > p[1] !== a[1] > p[1] && p[0] < ((a[0] - b[0]) * (p[1] - b[1])) / (a[1] - b[1]) + b[0]) hit = !hit;
  }
  return hit;
}

/** The nearest street to a point, within 26 m: { cls, d }. */
function nearestRoad(chains) {
  const G = 32, grid = new Map(), key = (x, y) => (x + 64) * 4096 + y + 64;
  for (const c of chains) if (c.cls !== 'service') for (let i = 1; i < c.pts.length; i++) {
    const a = c.pts[i - 1], b = c.pts[i], cell = (v, o) => Math.floor((v + o) / G);
    for (let x = cell(Math.min(a[0], b[0]), -26); x <= cell(Math.max(a[0], b[0]), 26); x++) for (let y = cell(Math.min(a[1], b[1]), -26); y <= cell(Math.max(a[1], b[1]), 26); y++) (grid.get(key(x, y)) ?? grid.set(key(x, y), []).get(key(x, y))).push([c.cls, a, b]);
  }
  return (x, y) => {
    let best = null;
    for (const [cls, a, b] of grid.get(key(Math.floor(x / G), Math.floor(y / G))) ?? []) {
      const ex = b[0] - a[0], ey = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey))), d = Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y);
      if (d <= 26 && (!best || d < best.d)) best = { cls, d };
    }
    return best;
  };
}
