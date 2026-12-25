/**
 * A street level out of one OpenMapTiles z14 tile. The map knows centre lines,
 * classes and footprints; widths, lanes, pavements, crossings and lamps are
 * read from the space the buildings leave. Pure: no DOM, no flags.
 *
 * Plain coordinates are true metres from the tile's north-west corner, x east, y south.
 * An offset from a centre line is positive on the right of its direction.
 */
const ROADS = {
  //           lane, lanes, shoulder, pavement, rank, widest carriageway where walls set it: in a city's core, among houses
  motorway: { lane: 3.6, lanes: 3, shoulder: 2.4, walk: 0, rank: 6, most: 26, open: 26 },
  trunk: { lane: 3.5, lanes: 3, shoulder: 0.7, walk: 3, rank: 5, most: 21, open: 16 },
  primary: { lane: 3.3, lanes: 3, shoulder: 0.3, walk: 4, rank: 4, most: 21, open: 14 },
  secondary: { lane: 3.3, lanes: 2, shoulder: 0.3, walk: 3.6, rank: 3, most: 21, open: 11.6 },
  tertiary: { lane: 3.2, lanes: 2, shoulder: 0.2, walk: 3.2, rank: 2, most: 13, open: 9.2 },
  minor: { lane: 3.1, lanes: 2, shoulder: 0.1, walk: 2.6, rank: 1, most: 10.7, open: 8.6 },
  service: { lane: 3.4, lanes: 1, shoulder: 0, walk: 0, rank: 0, most: 5.5, open: 5.5 },
};
const PARK_M = 2.1, REACH_M = 26, GRID_M = 40;

export function hash(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77) ^ Math.imul(c | 0, 0xc2b2ae3d);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** The same dice as rnd() in canvas-shaders.js, 16 bits of it. */
export const rnd16 = (a, b, c) => ((hash(a, b, c) * 4294967296) & 65535) / 65535;

/** The features of a layer as { type, props, rings }, in metres. */
export function features(vt, name, m) {
  const layer = vt.layers[name], out = [];
  for (let i = 0; i < (layer?.length ?? 0); i++) {
    const f = layer.feature(i);
    out.push({ type: f.type, props: f.properties, rings: f.loadGeometry().map((r) => r.map((p) => [p.x * m, p.y * m])) });
  }
  return out;
}

const cutsOf = []; // of each row, where edges cross its middle; kept between calls

/** Even-odd fill of rings (metres) into an n x n mask of `cell` metre cells. One feature of the map may hold every house of a quarter, so each edge goes to its own rows and no row looks through all edges. */
export function fillRings(mask, n, cell, rings, value) {
  let first = n, last = -1;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[j], b = r[i], down = a[1] < b[1], to = Math.min(n - 1, Math.ceil((down ? b[1] : a[1]) / cell));
    for (let y = Math.max(0, Math.floor((down ? a[1] : b[1]) / cell) - 1); y <= to; y++) {
      const py = (y + 0.5) * cell; if (a[1] > py === b[1] > py) continue;
      (cutsOf[y] ??= []).push(a[0] + ((py - a[1]) * (b[0] - a[0])) / (b[1] - a[1])); if (y < first) first = y; if (y > last) last = y;
    }
  }
  for (let y = first; y <= last; y++) {
    const cuts = cutsOf[y]; if (!cuts?.length) continue;
    if (cuts.length > 2) cuts.sort((a, b) => a - b); else if (cuts[0] > cuts[1]) cuts.reverse();
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const s = Math.max(0, Math.ceil(cuts[i] / cell - 0.5)), e = Math.min(n, Math.ceil(cuts[i + 1] / cell - 0.5));
      if (e > s) mask.fill(value, y * n + s, y * n + e);
    }
    cuts.length = 0;
  }
}

const same = (a, b) => a.cls === b.cls && a.oneway === b.oneway && a.ramp === b.ramp && a.service === b.service;
const nodeKey = (p) => Math.round(p[0] * 2) * 1048576 + Math.round(p[1] * 2);

/** Joins pieces of one road that go straight on at a shared end, so width and lanes hold through a tile. */
function joinPieces(pieces) {
  const nodes = new Map(), links = pieces.map(() => [null, null]);
  pieces.forEach((p, i) => [0, 1].forEach((end) => {
    const at = end ? p.pts.at(-1) : p.pts[0], next = end ? p.pts.at(-2) : p.pts[1], d = Math.hypot(next[0] - at[0], next[1] - at[1]);
    const key = nodeKey(at), list = nodes.get(key) ?? nodes.set(key, []).get(key);
    list.push({ i, end, dx: (next[0] - at[0]) / d, dy: (next[1] - at[1]) / d });
  }));
  for (const list of nodes.values()) {
    const pairs = [];
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const A = list[a], B = list[b], turn = A.dx * B.dx + A.dy * B.dy;
      if (A.i !== B.i && turn < -0.87 && same(pieces[A.i], pieces[B.i]) && !(pieces[A.i].oneway && A.end === B.end)) pairs.push([turn, A, B]);
    }
    pairs.sort((a, b) => a[0] - b[0]);
    for (const [, A, B] of pairs) if (!links[A.i][A.end] && !links[B.i][B.end]) { links[A.i][A.end] = B; links[B.i][B.end] = A; }
  }
  const done = new Set(), out = [];
  const walk = (i, from) => {
    const pts = [], over = []; // over: is the segment that ends in this point on a bridge
    for (let at = { i, end: from }; at && !done.has(at.i);) {
      done.add(at.i);
      const p = pieces[at.i].pts, run = at.end ? [...p].reverse() : p, first = !pts.length;
      pts.push(...(first ? run : run.slice(1)));
      while (over.length < pts.length) over.push(over.length || !first ? pieces[at.i].deck : false);
      at = links[at.i][at.end ? 0 : 1];
    }
    out.push({ ...pieces[i], pts, over });
  };
  pieces.forEach((p, i) => { if (!done.has(i) && !links[i][0]) walk(i, 0); });
  pieces.forEach((p, i) => { if (!done.has(i) && !links[i][1] && !p.oneway) walk(i, 1); });
  pieces.forEach((p, i) => { if (!done.has(i)) walk(i, 0); });
  return out;
}

/** Measures a polyline: lengths, and at each corner the vector that keeps an offset line at its distance. */
function measure(c) {
  const { pts } = c, n = pts.length, s = new Float64Array(n), mitre = [];
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const normal = (i) => { const l = s[i] - s[i - 1]; return [-(pts[i][1] - pts[i - 1][1]) / l, (pts[i][0] - pts[i - 1][0]) / l]; };
  for (let i = 0; i < n; i++) {
    const a = normal(Math.max(1, i)), b = normal(Math.min(n - 1, i + 1)), x = a[0] + b[0], y = a[1] + b[1], l2 = x * x + y * y;
    const k = Math.min(1.6 / Math.max(1e-6, Math.sqrt(l2)), 2 / Math.max(1e-6, l2));
    mitre.push([x * k, y * k]);
  }
  // Bridges as stretches of the way, and the ground between them.
  const decks = [], ground = [];
  for (let i = 1; i < n; i++) if (c.over[i]) { if (decks.length && s[i - 1] - decks.at(-1)[1] < 12) decks.at(-1)[1] = s[i]; else decks.push(Object.assign([s[i - 1], s[i]], { layer: +c.over[i] })); }
  let at = 0;
  for (const [a, b] of decks) { if (a - at > 0.5) ground.push([at, a]); at = b; }
  if (s[n - 1] - at > 0.5) ground.push([at, s[n - 1]]);
  return Object.assign(c, { s, mitre, decks, ground, lenM: s[n - 1], cross: [] });
}
export const onDeck = (c, s) => c.decks.some(([a, b]) => s > a && s < b);

/** Point at s along a chain, `off` metres to its right: [x, y, dx, dy]. */
export function place(c, s, off = 0) {
  let lo = 1, hi = c.s.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (c.s[mid] < s) lo = mid + 1; else hi = mid; }
  const a = c.pts[lo - 1], b = c.pts[lo], l = c.s[lo] - c.s[lo - 1], t = (s - c.s[lo - 1]) / l, m = c.mitre[lo - 1], q = c.mitre[lo];
  return [
    a[0] + (b[0] - a[0]) * t + (m[0] + (q[0] - m[0]) * t) * off,
    a[1] + (b[1] - a[1]) * t + (m[1] + (q[1] - m[1]) * t) * off,
    (b[0] - a[0]) / l, (b[1] - a[1]) / l,
  ];
}

/** Drivable centre lines (tunnels left out), joined and measured. Bridges belong to their road: c.decks. m = true metres a tile unit. */
export function roadChains(vt, m) {
  const pieces = [];
  for (const f of features(vt, 'transportation', m)) {
    const p = f.props;
    if (f.type !== 2 || !ROADS[p.class] || p.brunnel === 'tunnel') continue;
    for (const line of f.rings) {
      const pts = line.filter((q, i) => !i || Math.hypot(q[0] - line[i - 1][0], q[1] - line[i - 1][1]) > 0.4);
      if (pts.length < 2) continue;
      if (p.oneway === -1) pts.reverse();
      pieces.push({ cls: p.class, oneway: !!p.oneway, ramp: !!p.ramp, service: p.service ?? '', deck: p.brunnel === 'bridge' && 1 + (+p.layer || 0), pts });
    }
  }
  return lowerDecks(joinPieces(pieces).map(measure));
}

/** Marks the lower road of every bridge with two decks: another bridge way of a higher layer lies over it all along. */
function lowerDecks(chains) {
  const decks = chains.flatMap((c) => c.decks.map((deck) => [c, deck]));
  const over = (c, [a, b], [x, y]) => { for (let i = 1; i < c.pts.length; i++) if (c.s[i] > a && c.s[i - 1] < b) { const p = c.pts[i - 1], dx = c.pts[i][0] - p[0], dy = c.pts[i][1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy))); if (Math.hypot(x - p[0] - t * dx, y - p[1] - t * dy) < 9) return true; } return false; };
  for (const [c, d] of decks) d.low = d[1] - d[0] > 60 && [0.25, 0.5, 0.75].every((t) => { const p = place(c, d[0] + (d[1] - d[0]) * t); return decks.some(([o, e]) => o !== c && e.layer > d.layer && over(o, e, p)); });
  return chains;
}

/** The main tracks above ground, joined and measured like streets: railways, and what of the underground runs in the open. */
export function railChains(vt, m) {
  const pieces = [];
  for (const f of features(vt, 'transportation', m)) {
    const p = f.props;
    if (f.type !== 2 || p.service || p.brunnel === 'tunnel' || !(p.class === 'rail' ? p.subclass === 'rail' : p.class === 'transit' && (p.subclass === 'subway' || p.subclass === 'light_rail'))) continue;
    for (const line of f.rings) { const pts = line.filter((q, i) => !i || Math.hypot(q[0] - line[i - 1][0], q[1] - line[i - 1][1]) > 0.4); if (pts.length > 1) pieces.push({ cls: p.class, oneway: false, ramp: false, service: '', deck: p.brunnel === 'bridge', pts }); }
  }
  return joinPieces(pieces).map(measure);
}

/** Every pair of segments that share a grid square, once. */
function segmentGrid(chains, skipService) {
  const grid = new Map();
  chains.forEach((c, ci) => {
    if (skipService && c.cls === 'service') return;
    for (let i = 1; i < c.pts.length; i++) {
      const a = c.pts[i - 1], b = c.pts[i], cell = (v) => Math.floor(v / GRID_M);
      for (let x = cell(Math.min(a[0], b[0])); x <= cell(Math.max(a[0], b[0])); x++) for (let y = cell(Math.min(a[1], b[1])); y <= cell(Math.max(a[1], b[1])); y++) {
        const key = (x + 64) * 4096 + y + 64, list = grid.get(key) ?? grid.set(key, []).get(key);
        list.push(ci, i);
      }
    }
  });
  return grid;
}
const near = (grid, x, y) => grid.get((Math.floor(x / GRID_M) + 64) * 4096 + Math.floor(y / GRID_M) + 64) ?? [];

/** Where chains cross or meet: c.cross = [{ s, other, sin }]. */
export function findCrossings(chains) {
  const seen = new Set();
  for (const list of segmentGrid(chains, false).values()) for (let a = 0; a < list.length; a += 2) for (let b = a + 2; b < list.length; b += 2) {
    const ca = list[a], i = list[a + 1], cb = list[b], j = list[b + 1];
    if (ca === cb) continue;
    const id = ca < cb ? `${ca},${i},${cb},${j}` : `${cb},${j},${ca},${i}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const A = chains[ca], B = chains[cb], p = A.pts[i - 1], q = A.pts[i], u = B.pts[j - 1], v = B.pts[j];
    const ax = q[0] - p[0], ay = q[1] - p[1], bx = v[0] - u[0], by = v[1] - u[1], den = ax * by - ay * bx, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by), sin = Math.abs(den) / (la * lb);
    if (sin < 0.18) continue;
    const s = ((u[0] - p[0]) * by - (u[1] - p[1]) * bx) / den, t = ((u[0] - p[0]) * ay - (u[1] - p[1]) * ax) / den;
    if (s < -1.2 / la || s > 1 + 1.2 / la || t < -1.2 / lb || t > 1 + 1.2 / lb || A.over[i] || B.over[j]) continue; // over or under one another
    const add = (c, at, other) => { if (!c.cross.some((k) => k.other === other && Math.abs(k.s - at) < 2)) c.cross.push({ s: at, other, sin }); };
    add(A, A.s[i - 1] + s * la, cb);
    add(B, B.s[j - 1] + t * lb, ca);
  }
}

const share = (list, p) => { list.sort((a, b) => a - b); return list[Math.floor((list.length - 1) * p)]; };

/** The lanes and parking that fill `free` metres best: whole lanes, so a street keeps one width across tile edges. */
function fit(c, r, free) {
  let best = null;
  for (let park = 0; park <= 2; park++) for (let lanes = 1; lanes <= [1, 2, 3, 6, 6, 6][r.rank]; lanes++) {
    if (!c.oneway && lanes > 1 && lanes % 2) continue;
    if (!c.oneway && lanes === 1 && r.rank > 1) continue;
    const width = lanes * r.lane + park * PARK_M + 2 * r.shoulder;
    if (width > free && !(lanes === 1 && !park)) continue;
    // Room to park comes before a wider road, but never costs a street its second lane.
    const worth = width + park * 0.8 - (lanes === 1 && r.rank > 1 ? 6 : 0);
    if (!best || worth > best.worth) best = { lanes, park, width, worth };
  }
  return best ?? { lanes: 2, park: 0, width: Math.max(4.6, free) }; // an old lane: two cars pass with care
}

/** From this height on a house belongs to a city's core (m). */
export const TALL_M = 12.5;

/**
 * Widths from the space between the walls. solid(x, y) is 1 on a house, 3 on a
 * tall one, 2 on water. In a core the pavement fills all up to the walls; a row
 * of low houses has its pavement at the kerb; among houses that stand apart a
 * street is narrow, a strip of grass and a thin path go with it, and the
 * gardens are left to themselves.
 * Sets widthM, lanes, park (0..2 sides), walkLeftM, walkRightM, urban, core, row, pathM, vergeM.
 */
export function corridors(chains, solid, verges = false) {
  const grid = segmentGrid(chains, true);
  chains.forEach((c, ci) => {
    const r = ROADS[c.cls], room = [[], []], beside = [[], []]; let walls = 0, tall = 0;
    if (solid) for (let s = 4; s < c.lenM; s += 8) {
      if (onDeck(c, s) || c.cross.some((q) => Math.abs(q.s - s) < 14)) continue;
      const [x, y, dx, dy] = place(c, s);
      for (const side of [0, 1]) {
        const nx = side ? -dy : dy, ny = side ? dx : -dx;
        let d = 1, twin = 99, wall = 0;
        while (d < REACH_M && !(wall = solid(x + nx * d, y + ny * d))) d += 0.9;
        if (d < REACH_M && wall !== 2) { walls++; if (wall === 3) tall++; }
        const list = near(grid, x, y);
        for (let q = 0; q < list.length; q += 2) {
          if (list[q] === ci) continue;
          const o = chains[list[q]], a = o.pts[list[q + 1] - 1], b = o.pts[list[q + 1]], ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey;
          if (Math.abs(ex * dx + ey * dy) < 0.96 * Math.sqrt(l2)) continue;
          const t = ((x - a[0]) * ex + (y - a[1]) * ey) / l2;
          if (t < 0 || t > 1) continue;
          const w = (a[0] + ex * t - x) * nx + (a[1] + ey * t - y) * ny;
          if (w > 1 && w < twin) twin = w;
        }
        room[side].push(d);
        beside[side].push(twin);
      }
    }
    const [left, right] = room.map((l) => (l.length ? share(l, 0.35) : REACH_M)), [twinL, twinR] = beside.map((l) => (l.length ? share(l, 0.5) : 99));
    const urban = left < 24 || right < 24;
    // How closed the fronts are: 1 where wall follows wall, about a half where houses stand apart.
    const front = room.map((l, i) => (l.length ? l.filter((d) => d < [left, right][i] + 3).length / l.length : 0));
    c.closed = left < 24 && right < 24 ? (front[0] + front[1]) / 2 : Math.max(left < 24 ? front[0] : 0, right < 24 ? front[1] : 0);
    c.urban = urban; c.core = walls > 0 && tall / walls > 0.4 && (c.closed > 0.45 || r.rank > 2); c.row = urban && !c.core && c.closed > 0.7 && left + right < 24;
    c.rank = r.rank;
    if (c.cls === 'service') Object.assign(c, { lanes: 1, park: 0, widthM: c.service === 'parking_aisle' ? 5.5 : 3.6 });
    else if (c.ramp) Object.assign(c, { lanes: 1, park: 0, widthM: r.lane + 2 * r.shoulder + 0.6 });
    else if (urban && c.cls !== 'motorway') {
      const free = Math.min(left, twinL / 2) + Math.min(right, twinR / 2);
      // Every other street of a suburb has no room to park beside its lanes.
      const most = c.core ? r.most : r.rank === 1 && hash(c.pts[0][0], c.pts[0][1], 11) < 0.45 ? 6.7 : r.open;
      const { lanes, park, width } = fit(c, r, Math.min(most, free - 2 * Math.min(r.walk, free * 0.17)));
      Object.assign(c, { lanes, park, widthM: width });
    } else {
      const lanes = c.oneway ? Math.min(r.lanes, c.cls === 'primary' ? 2 : 3) : c.cls === 'primary' || c.cls === 'trunk' ? 4 : 2;
      Object.assign(c, { lanes, park: 0, widthM: c.cls === 'minor' ? 6.6 : lanes * r.lane + 2 * r.shoulder });
    }
    const walk = (wall, twin) => (r.walk && c.core && twin > 14 ? Math.max(1.4, Math.min(wall < 24 ? 8 : 4.5, wall - c.widthM / 2)) : 0);
    c.pathM = !r.walk || !urban || c.core ? 0 : c.row ? Math.max(1.2, Math.min(2.8, Math.min(left, right) - c.widthM / 2)) : r.rank > 2 ? 2 : 1.4;
    c.vergeM = verges && r.rank < 4 && !c.row ? Math.max(0, Math.min(1.9, (Math.min(left, right) - c.widthM / 2 - c.pathM) * 0.5)) : 0;
    c.walkLeftM = walk(left, twinL);
    c.walkRightM = walk(right, twinR);
    c.wallLeftM = left;
    c.wallRightM = right;
  });
  return chains;
}

/** Half the length of a chain that a crossing takes, with `extra` metres beyond the other road's kerb. */
export function crossingHalf(chains, c, q, extra) {
  const o = chains[q.other], sin = Math.max(0.35, q.sin);
  return (o.widthM / 2 + (c.widthM / 2) * Math.sqrt(1 - sin * sin)) / sin + extra;
}

/** The stretches of a chain left over when each crossing takes extra(other) metres past its kerb. */
export function clearRuns(chains, c, extra, least = 3) {
  const cuts = [...c.decks, ...c.cross.map((q) => { const h = crossingHalf(chains, c, q, extra(chains[q.other])); return [q.s - h, q.s + h]; })].sort((a, b) => a[0] - b[0]);
  const out = [];
  let at = 0.5;
  for (const [a, b] of cuts) { if (a - at > least) out.push([at, a]); at = Math.max(at, b); }
  if (c.lenM - 0.5 - at > least) out.push([at, c.lenM - 0.5]);
  return out;
}

/** Twice the signed area of a ring. */
export const twiceArea = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a; };

/** A polygon feature as [{ outer, holes }]. Tile sets wind their rings either way: the first ring says which way is outside. */
export function polygons(f) {
  const out = [];
  let outside = 0;
  for (const r of f.rings) {
    const a = r.length > 2 ? Math.sign(twiceArea(r)) : 0;
    if (!a) continue;
    outside ||= a;
    if (a === outside) out.push({ outer: r, holes: [] });
    else out.at(-1).holes.push(r);
  }
  return out;
}
