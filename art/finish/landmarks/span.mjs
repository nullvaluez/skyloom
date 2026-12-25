import { add, cross, len, mix, sub, unit } from './kit.mjs';

/**
 * Bridges. The bridge's own frame: x along it, y above the water, z to the right.
 * A deck line is y(x); everything else hangs on it or carries it.
 */
export const range = (a, b, step) => { const n = Math.max(1, Math.round(Math.abs(b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
/** Straight pieces between [x, y] points, eased over `soft` metres at each corner. */
export function profile(points, soft = 30) {
  const raw = (x) => { let i = 0; while (i < points.length - 2 && x > points[i + 1][0]) i++; const [a, b] = [points[i], points[i + 1]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
  return (x) => [-1, -0.5, 0, 0.5, 1].reduce((s, t, i) => s + raw(x + t * soft) * [1, 2, 3, 2, 1][i], 0) / 9;
}
/** A cable under an even load between two points: a parabola `sag` below its chord. */
export const parabola = (xa, ya, xb, yb, sag) => (x) => { const t = (x - xa) / (xb - xa); return ya + (yb - ya) * t - 4 * sag * t * (1 - t); };

/** A lane surface: u in lanes / 2, v in 24 m, so the marks fall between the lanes. */
export function lanes(k, deck, x0, x1, z0, z1, count, step, lift = 0) {
  k.use({ sheet: 'road', tint: '#808080' });
  const xs = range(x0, x1, step), size = 24;
  for (let i = 0; i + 1 < xs.length; i++) {
    const [a, b] = [xs[i], xs[i + 1]], n = unit([-(deck(b) - deck(a)), b - a, 0]);
    k.face([[a, deck(a) + lift, z1], [b, deck(b) + lift, z1], [b, deck(b) + lift, z0], [a, deck(a) + lift, z0]], [[count / 2, a / size], [count / 2, b / size], [0, b / size], [0, a / size]], n);
  }
}
/** A flat strip along the deck, `dy` above or below it, facing up or down. */
export function strip(k, deck, x0, x1, z0, z1, dy, step, { down = false, uv } = {}) {
  const xs = range(x0, x1, step);
  for (let i = 0; i + 1 < xs.length; i++) {
    const [a, b] = [xs[i], xs[i + 1]], p = [[a, deck(a) + dy, z1], [b, deck(b) + dy, z1], [b, deck(b) + dy, z0], [a, deck(a) + dy, z0]], n = unit([deck(a) - deck(b), b - a, 0]);
    const t = uv && p.map(uv);
    if (down) k.face(p.slice().reverse(), t?.slice().reverse(), n.map((v) => -v)); else k.face(p, t, n);
  }
}
/** An upright band along the deck between two heights above it, facing +z or -z. */
export function band(k, deck, x0, x1, z, lo, hi, step, side, uv) {
  const xs = range(x0, x1, step);
  for (let i = 0; i + 1 < xs.length; i++) {
    const [a, b] = side > 0 ? [xs[i], xs[i + 1]] : [xs[i + 1], xs[i]];
    const p = [[a, deck(a) + lo, z], [b, deck(b) + lo, z], [b, deck(b) + hi, z], [a, deck(a) + hi, z]];
    k.face(p, uv && p.map(uv), [0, 0, side]);
  }
}
/**
 * A stiffening truss in the plane z. panel: metres; lod 0 real members, 1 a panel with holes, 2 a thin plate.
 * diagonals 'x' both ways over two panels, 'n' one way, 'w' to and fro.
 */
export function truss(k, deck, x0, x1, z, lo, hi, { panel, chord = 0.32, post = 0.2, tie = 0.13, diagonals = 'x', paint, holes = 'truss', reach = 2 } ) {
  if (k.lod > 0) {
    k.use({ sheet: holes, tint: paint });
    const size = k.lod > 1 ? 60 : 24, uv = (p) => [p[0] / (panel * 2), (p[1] - deck(p[0]) - lo) / (hi - lo)];
    for (const side of [1, -1]) band(k, deck, x0, x1, z + side * 0.05, lo, hi, size, side, uv);
    return;
  }
  k.use({ sheet: 'steel', tint: paint });
  const xs = range(x0, x1, panel), at = (i, y) => [xs[i], deck(xs[i]) + y, z];
  for (let i = 0; i + 1 < xs.length; i += 4) { const j = Math.min(i + 4, xs.length - 1); for (const y of [lo + chord / 2, hi - chord / 2]) k.beam(at(i, y), at(j, y), chord, chord); }
  for (let i = 0; i < xs.length; i++) k.beam(at(i, lo), at(i, hi), post, post, { up: [1, 0, 0] });
  for (let i = 0; i + reach < xs.length; i++) {
    if (diagonals === 'x' || (diagonals === 'n' && i % reach === 0) || (diagonals === 'w' && i % (2 * reach) === 0)) k.beam(at(i, lo + chord), at(i + reach, hi - chord), tie);
    if (diagonals === 'x' || (diagonals === 'w' && i % (2 * reach) === reach)) k.beam(at(i, hi - chord), at(i + reach, lo + chord), tie);
  }
}
/**
 * What an aircraft meets at a cable: the plane of its hangers down to foot(x), or, where it is a bare rope, a strip about
 * it, so wide where it climbs that a wing across it meets the strip with its nose or a tip. At the middle level, as all that is hit.
 */
export function net(k, curve, foot, x0, x1, zAt) {
  if (k.lod !== 1) return;
  const wide = (x) => 0.4 + 2.5 * Math.abs(curve(x + 1) - curve(x - 1)) / 2, low = foot ?? ((x) => curve(x) - wide(x)), high = foot ? curve : (x) => curve(x) + wide(x), long = range(x0, x1, 180);
  for (let i = 0; i + 1 < long.length; i++) k.unseen('cable', (h) => {
    const xs = range(long[i], long[i + 1], 22);
    for (let j = 0; j + 1 < xs.length; j++) { const [a, b] = [xs[j], xs[j + 1]]; h.face([[a, low(a), zAt(a)], [b, low(b), zAt(b)], [b, high(b), zAt(b)], [a, high(a), zAt(a)]], null, [0, 0, 1]); }
  });
}
/** Main cable along curve(x), its hangers down to foot(x), and its necklace of lamps. */
export function cable(k, curve, x0, x1, z, { radius, step = 10, hangers, foot, hangerRadius = 0.021, lights, tint = '#6d6a63', hangerTint = '#57544d', lamp = '#e6f0ff', power = 1, skip = 0 }) {
  const xs = range(x0, x1, step), zAt = typeof z === 'function' ? z : () => z;
  net(k, curve, hangers ? foot : null, x0, x1, zAt);
  if (k.lod) return;
  k.cable(xs.map((x) => [x, curve(x), zAt(x)]), radius, tint);
  if (hangers) for (const x of range(x0, x1, hangers).slice(1, -1)) if (curve(x) - foot(x) > 0.8 && Math.min(Math.abs(x - x0), Math.abs(x - x1)) > skip) k.wire([x, curve(x) - radius, zAt(x)], [x, foot(x), zAt(x)], hangerRadius, hangerTint);
  if (lights) for (const x of range(x0, x1, lights).slice(1, -1)) k.point([x, curve(x) + radius + 0.25, zAt(x)], lamp, { power, size: 0.3 });
}
/** A pointed arch (radius = `lancet` times its width) as a hole for Kit.plate: [across, height] from its foot. */
export function pointed(cx, width, y0, y1, { lancet = 1.1, steps = 10 } = {}) {
  const w = width / 2, r = lancet * width, c = r - w, rise = Math.sqrt(r * r - c * c), spring = y1 - rise, out = [[cx - w, y0], [cx + w, y0]], end = Math.atan2(rise, c);
  for (let i = 0; i <= steps; i++) { const t = (end * i) / steps; out.push([cx - c + r * Math.cos(t), spring + r * Math.sin(t)]); }
  for (let i = steps - 1; i >= 0; i--) { const t = (end * i) / steps; out.push([cx + c - r * Math.cos(t), spring + r * Math.sin(t)]); }
  return out;
}
export function round(cx, width, y0, y1, steps = 14) {
  const w = width / 2, spring = y1 - w, out = [[cx - w, y0], [cx + w, y0]];
  for (let i = 0; i <= steps; i++) { const t = (Math.PI * i) / steps; out.push([cx + w * Math.cos(t), spring + w * Math.sin(t)]); }
  return out;
}
/** A masonry viaduct: two faces with round arches, a floor and dark vaults behind. ground(x) and deck(x) are heights. */
export function viaduct(k, deck, ground, x0, x1, halfWidth, { bay = 15, pier = 4.5, recess = 5, stone = { sheet: 'ashlar', tint: '#a59a87' }, vault = { sheet: 'brickwork', tint: '#7d5d4c' }, cap = 1.1 } = {}) {
  const n = Math.max(1, Math.round((x1 - x0) / bay)), w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * w, b = a + w, c = (a + b) / 2, lo = Math.min(ground(a), ground(b)) - 4, crown = Math.min(deck(a), deck(b)) - 2.4, open = crown - ground(c) > 4.5;
    for (const side of [1, -1]) {
      const [p, q] = side > 0 ? [a, b] : [b, a], z = side * (halfWidth - recess);
      const hole = open ? [round(side * c, w - pier, ground(c) - 1, crown, k.lod ? 5 : 14)] : [];
      k.use(stone).plate([[side * p, lo], [side * q, lo], [side * q, deck(q) + cap], [side * p, deck(p) + cap]], hole, recess, { origin: [0, 0, side * (halfWidth - recess / 2)], right: [side, 0, 0], back: false, rim: false, holeSurface: vault, smoothHoles: true });
      if (open) k.use(vault).face([[p, lo, z], [q, lo, z], [q, crown, z], [p, crown, z]], null, [0, 0, side]);
    }
  }
}
/** An open panel between four corners (foot left, foot right, head right, head left): both faces of a sheet with holes, nu by nv of them. */
export function open(k, [a, b, c, d], { sheet = 'xbrace', paint, nu = 1, nv = 1, lit }) {
  k.use({ sheet, tint: paint, lit });
  const uv = [[0, 0], [nu, 0], [nu, nv], [0, nv]];
  k.face([a, b, c, d], uv).face([b, a, d, c], [uv[1], uv[0], uv[3], uv[2]]);
}
/** A built-up member: four corner angles and lacing on every side. Further out a plain bar with as much steel. */
export function laced(k, a, b, w, h = w, { up = [0, 1, 0], paint, lit } = {}) {
  if (k.lod) return k.use({ sheet: 'steel', tint: paint, lit }).beam(a, b, w * 0.6, h * 0.6, { up });
  k.use({ sheet: 'lacing', tint: paint, lit });
  const d = unit(sub(b, a)); let s = cross(d, up); if (len(s) < 1e-3) s = cross(d, [1, 0, 0]);
  s = unit(s); const u = unit(cross(s, d)), L = len(sub(b, a)), at = (p, i, j) => add(add(p, s, (i * w) / 2), u, (j * h) / 2);
  for (const [i0, j0, i1, j1, wide] of [[1, 1, -1, 1, w], [-1, -1, 1, -1, w], [1, -1, 1, 1, h], [-1, 1, -1, -1, h]]) {
    const n = Math.max(1, Math.round(L / wide)), q = [at(a, i0, j0), at(b, i0, j0), at(b, i1, j1), at(a, i1, j1)], uv = [[0, 0], [0, n], [1, n], [1, 0]];
    k.face(q, uv).face([q[1], q[0], q[3], q[2]], [uv[1], uv[0], uv[3], uv[2]]);
  }
  return k;
}
/**
 * A braced bay between two posts, its corners as in `open`: `rows` crossed panels one above the other, a strut on each.
 * w: thickness of the bars; near they are bars (or built-up members), further out a sheet.
 */
export function braced(k, [a, b, c, d], { rows = 1, w = 0.5, paint, strut = w * 1.2, lace = false, form = 'x', deep = w, lit } = {}) {
  if (k.lod) return open(k, [a, b, c, d], { sheet: 'xbrace', paint, nv: rows, lit });
  const n = unit(cross(sub(b, a), sub(d, a))), bar = (p, q, t) => (lace ? laced(k, p, q, t, deep, { up: n, paint, lit }) : k.use({ sheet: 'steel', tint: paint, lit }).beam(p, q, t, deep, { up: n }));
  for (let r = 0; r < rows; r++) {
    const p = mix(a, d, r / rows), q = mix(b, c, r / rows), u = mix(b, c, (r + 1) / rows), v = mix(a, d, (r + 1) / rows);
    if (form === 'k') { const m = mix(v, u, 0.5); bar(p, m, w); bar(q, m, w); } else { bar(p, u, w); bar(q, v, w); }
    bar(v, u, strut);
  }
  return k;
}
/** A round-headed opening in a flat plate between posts: outline [across, height]. */
export const portal = (z0, z1, lo, hi, w, spring, top) => ({ outline: [[z0, lo], [z1, lo], [z1, hi], [z0, hi]], hole: round((z0 + z1) / 2, w, spring, top, 14) });
/** The outer edge of a slab, `up` above the road, with its inside and top. */
export function fascia(k, deck, a, b, t, half, lo, y, up, step, wide = 0.25) {
  band(k, deck, a, b, t * half, lo, y + up, step, t);
  if (k.lod > 1) return;
  band(k, deck, a, b, t * (half - wide), y, y + up, step, -t); strip(k, deck, a, b, Math.min(t * half, t * (half - wide)), Math.max(t * half, t * (half - wide)), y + up, step);
}
/** The slab of one level: road, kerbs, fascia and the floor from below. */
export function level(k, deck, a, b, half, step, { dy = 0, deep = 1.4, paint, floor = '#3f4346', roads = [], tracks = [], walks = [], rail = 1.1 } = {}) {
  for (const [z0, z1, n] of roads) lanes(k, deck, a, b, z0, z1, n, step, dy);
  for (const [z0, z1] of tracks) { k.use({ sheet: 'track', tint: '#808080' }); strip(k, deck, a, b, z0, z1, dy + 0.05, step, { uv: (p) => [(p[2] - z0) / 3.6, (p[0] - a) / 3.6] }); }
  for (const [z0, z1] of walks) { k.use({ sheet: 'concrete', tint: '#8d8b86' }); strip(k, deck, a, b, z0, z1, dy + 0.12, step); }
  k.use({ sheet: 'steelwork', tint: floor }); strip(k, deck, a, b, -half, half, dy - 0.04, step);
  k.use({ sheet: 'floorbeams', tint: floor }); strip(k, deck, a, b, -half, half, dy - deep, step, { down: true });
  k.use({ sheet: 'steelwork', tint: paint });
  for (const t of [1, -1]) {
    fascia(k, deck, a, b, t, half, dy - deep, dy, 0.25, step);
    if (rail && k.lod < 2) for (const side of [t, -t]) band(k, deck, a, b, t * (half - 0.1), dy + rail - 0.12, dy + rail, step, side), k.lod || band(k, deck, a, b, t * (half - 0.1), dy + rail * 0.55, dy + rail * 0.55 + 0.05, step, side);
  }
}
/**
 * A suspension bridge from its numbers; what makes it that bridge comes as functions.
 * s: { main, side, saddle, sag, deck(x), foot(x) of the hangers above the deck, planes: [z or z(x)], radius, hangers (metres apart), ropes,
 *      section(k, a, b, step), tower(k, side), approach(k, side), sideCable: false for straight backstays, anchor: [x, y] of the cable's end,
 *      paint, necklace: metres apart or 0, lamp, half }
 */
export function suspension(k, s) {
  const M = s.main / 2, S = M + s.side, step = s.steps?.[k.lod] ?? [12, 30, 90][k.lod], [ax, ay] = s.anchor ?? [S, s.deck(S) + 2];
  const sideSag = s.sideCable === false ? 0 : s.sag * ((ax - M) / s.main) ** 2, main = parabola(-M, s.saddle, M, s.saddle, s.sag), side = parabola(M, s.saddle, ax, ay, sideSag);
  const curve = (x) => (Math.abs(x) <= M ? main(x) : side(Math.abs(x)));
  for (const t of [-1, 1]) k.solid(t < 0 ? 'tower-a' : 'tower-b', () => k.at([t * M, 0, 0], 0, () => s.tower(k, t)));
  for (const xs = range(-S, S, 90), i = { v: 0 }; i.v + 1 < xs.length; i.v++) s.section(k, xs[i.v], xs[i.v + 1], step);
  if (s.approach) for (const t of [-1, 1]) s.approach(k, t, step);
  if (k.lod > 1) return curve;
  const outer = Math.max(...s.planes.map((z) => (typeof z === 'function' ? Math.abs(z(M)) : Math.abs(z)))), foot = s.foot ?? (() => 0.5);
  for (const z of s.planes) {
    const zAt = typeof z === 'function' ? z : () => z, opt = { radius: s.radius, step: 22, hangers: s.hangers, foot: (x) => s.deck(x) + foot(x), hangerRadius: 0.045 * Math.sqrt(s.ropes ?? 1), tint: s.cable ?? s.paint, hangerTint: '#6c7073', lights: s.necklace && Math.abs(zAt(M)) === outer ? s.necklace : 0, lamp: s.lamp, power: s.power ?? 1.6 };
    cable(k, curve, -M, M, z, opt);
    for (const t of [-1, 1]) cable(k, curve, Math.min(t * M, t * ax), Math.max(t * M, t * ax), z, s.sideCable === false ? { ...opt, hangers: 0 } : opt);
  }
  return curve;
}
/** Street lamps along a deck: the lamp one sees and the light it throws on the road. */
export function streetLamps(k, deck, x0, x1, step, zs, { up = 9, color = '#ffd2a0', power = 1.1, dy = 0, pool = 0.7 } = {}) {
  if (k.lod) return;
  for (const x of range(x0, x1, step)) for (const z of zs) { k.point([x, deck(x) + dy + up, z], color, { power, size: 0.3 }); if (pool) k.lamp([x, deck(x) + dy + up - 0.2, z], [x, deck(x) + dy, z], { angle: 66, power: pool }); }
}
/** A road that bends: the polyline [x, z] of its middle, rounded over `soft` metres either way. at(s) and dir(s) by metres along it, past its ends too. */
export function course(points, soft = 40) {
  const L = [0]; for (let i = 1; i < points.length; i++) L.push(L[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const raw = (s) => { let i = 0; while (i < points.length - 2 && s > L[i + 1]) i++; const [a, b] = [points[i], points[i + 1]], t = (s - L[i]) / (L[i + 1] - L[i]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  const at = (s) => [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].reduce((q, t, i) => { const p = raw(s + t * soft), w = [1, 2, 3, 4, 5, 4, 3, 2, 1][i] / 25; return [q[0] + p[0] * w, q[1] + p[1] * w]; }, [0, 0]);
  const dir = (s) => { const [a, b] = [at(s - 1), at(s + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  /** Metres along it where it crosses x (it must run towards +x). */
  const where = (x) => { let a = -2000, b = L[L.length - 1] + 2000; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (at(m)[0] < x) a = m; else b = m; } return (a + b) / 2; };
  return { length: L[L.length - 1], at, dir, where, point: (s, z, y) => { const [x, c] = at(s), d = dir(s); return [x - d[1] * z, y, c + d[0] * z]; } };
}
/** A strip along a course between two lines [across, height] given for each station; it faces the side from which the first lies left of the second, looking along. */
export function ribbon(k, c, stations, left, right, uv) {
  const size = k.surface.size ?? 8, o = Math.floor(stations[0] / size) * size;
  return k.sheet(stations.map((s) => [c.point(s, ...left(s)), c.point(s, ...right(s))]), { uv: uv ?? ((p, r, i) => { const [a, b] = [left(stations[r]), right(stations[r])]; return [(i ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0) / size, (stations[r] - o) / size]; }) });
}
/**
 * One carriageway along a course as a hollow box: road(s) its height, deep(s) the box below it. half: to the parapet, foot: half the box's floor,
 * roads: [[from, to, lanes]], walks: [[from, to]], edge: the slab's own depth at its rim, rail: height of the parapet.
 */
export function carriageway(k, c, a, b, road, { half, foot, deep, roads, walks = [], edge = 0.9, rail = 0.9, paint, floor = '#a8a69f', box = { sheet: 'concrete', tint: '#c4c1b8' }, step = [12, 30, 90][k.lod] }) {
  const st = range(a, b, step), flat = (z, dy) => (s) => [z, road(s) + dy], below = (z) => (s) => [z, road(s) - deep(s)], o = Math.floor(a / 24);
  for (const [z0, z1, n] of roads) k.use({ sheet: 'road', tint: '#808080' }), ribbon(k, c, st, flat(z0, 0), flat(z1, 0), (_, r, i) => [(i * n) / 2, st[r] / 24 - o]);
  for (const [z0, z1] of walks) k.use({ sheet: 'concrete', tint: '#8d8b86' }), ribbon(k, c, st, flat(z0, 0.14), flat(z1, 0.14));
  k.use({ sheet: 'concrete', tint: floor }); ribbon(k, c, st, flat(-half, -0.04), flat(half, -0.04));
  k.use(box);
  ribbon(k, c, st, flat(half, k.lod < 2 ? rail : 0), flat(half, -edge)); ribbon(k, c, st, flat(-half, -edge), flat(-half, k.lod < 2 ? rail : 0));
  ribbon(k, c, st, flat(half, -edge), below(foot)); ribbon(k, c, st, below(-foot), flat(-half, -edge)); ribbon(k, c, st, below(foot), below(-foot));
  if (k.lod < 2) { k.use({ ...box, tint: paint ?? box.tint }); for (const t of [1, -1]) { const [i, u] = [t * (half - 0.35), t * half]; ribbon(k, c, st, flat(Math.min(i, u), rail), flat(Math.max(i, u), rail)); if (t > 0) ribbon(k, c, st, flat(i, 0), flat(i, rail)); else ribbon(k, c, st, flat(i, rail), flat(i, 0)); } }
}
