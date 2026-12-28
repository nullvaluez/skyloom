/**
 * Flat pieces and what stands in their way. A plane is [nx, ny, nz, d]: inside
 * is where n·p <= d. A solid is a list of planes, always convex: the walls of
 * a body up to its roof, a roof with its eaves, a window's hole. A face is
 * { n, p: [[x, y, z], ...] } with whatever else its maker hangs on it, convex
 * too, corners the right way round when seen from outside. Metres, pure.
 */
export const EPS = 1e-4;
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const over = (h, q) => h[0] * q[0] + h[1] * q[1] + h[2] * q[2] - h[3];
/** The plane through q that looks along n. */
export const plane = (n, q) => { const u = unit(n); return [...u, dot(u, q)]; };

/** Both parts of a convex polygon, [inside, outside]; null where nothing is left. */
export function split(p, h) {
  const N = p.length, [a0, a1, a2, a3] = h; let hi = -Infinity, lo = Infinity; const s = new Array(N);
  for (let i = 0; i < N; i++) { const q = p[i], v = (s[i] = a0 * q[0] + a1 * q[1] + a2 * q[2] - a3); if (v > hi) hi = v; if (v < lo) lo = v; }
  if (hi <= EPS) return [p, null];
  if (lo >= -EPS) return [null, p];
  const a = [], b = [];
  for (let i = 0; i < N; i++) {
    const j = i + 1 === N ? 0 : i + 1, q = p[i], u = s[i], v = s[j];
    if (u <= EPS) a.push(q);
    if (u >= -EPS) b.push(q);
    if ((u < -EPS && v > EPS) || (u > EPS && v < -EPS)) { const t = u / (u - v), r = p[j], c = [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t, q[2] + (r[2] - q[2]) * t]; a.push(c); b.push(c); }
  }
  return [a.length > 2 ? a : null, b.length > 2 ? b : null];
}
/** Twice the area of a polygon. */
export function wide(p) {
  let x = 0, y = 0, z = 0; const [ox, oy, oz] = p[0];
  for (let i = 1; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], ux = a[0] - ox, uy = a[1] - oy, uz = a[2] - oz, vx = b[0] - ox, vy = b[1] - oy, vz = b[2] - oz; x += uy * vz - uz * vy; y += uz * vx - ux * vz; z += ux * vy - uy * vx; }
  return Math.hypot(x, y, z);
}
const LEAST = 2e-6; // m2 a piece has at least

/** What a solid's plane h shows of itself: a face, or null. */
export function faceOf(h, solid) {
  const n = h.slice(0, 3), a = unit(Math.abs(n[1]) < 0.9 ? cross([0, 1, 0], n) : cross([0, 0, 1], n)), b = cross(n, a), o = n.map((v) => v * h[3]), R = 90;
  let p = [[-R, -R], [R, -R], [R, R], [-R, R]].map(([u, v]) => [0, 1, 2].map((k) => o[k] + a[k] * u + b[k] * v));
  for (const g of solid) { if (g === h) continue; [p] = split(p, g); if (!p) return null; }
  return wide(p) > LEAST ? { n, p } : null;
}

/** How a face lies in plane h: 1 in it and looking the same way, -1 looking the other way, 0 not in it. */
function lies(f, h) { const way = h[0] * f.n[0] + h[1] * f.n[1] + h[2] * f.n[2]; if (way < 0.99999 && way > -0.99999) return 0; for (const q of f.p) if (Math.abs(over(h, q)) > 1e-3) return 0; return way > 0 ? 1 : -1; }
/**
 * A face at a solid: [the piece inside or null, the pieces outside]. same, other: does a face stay outside that lies in one of the solid's own planes and
 * looks the same way as it, or the other way? Of two bodies in one line one shows the wall, never both: they would flicker. Back to back neither does.
 */
export function part(f, solid, same = true, other = false) {
  let inside = f.p; const rest = [];
  for (const h of solid) {
    const at = lies(f, h); if (at) { if (at > 0 ? same : other) return [null, [f]]; continue; }
    const [a, b] = split(inside, h); if (b) rest.push(b); if (!(inside = a)) return [null, [f]];
  }
  if (wide(inside) < LEAST) return [null, [f]];
  return [{ ...f, p: inside }, rest.filter((p) => wide(p) > LEAST).map((p) => ({ ...f, p }))];
}
/** What a solid leaves of some faces. */
export const cut = (faces, solid, same = true, other = false) => faces.flatMap((f) => part(f, solid, same, other)[1]);

const around = (faces) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const f of faces) for (const q of f.p) for (let k = 0; k < 3; k++) { if (q[k] < lo[k]) lo[k] = q[k]; if (q[k] > hi[k]) hi[k] = q[k]; } return [lo, hi]; };
const meet = (a, b) => a[0][0] < b[1][0] + 2e-3 && a[1][0] > b[0][0] - 2e-3 && a[0][1] < b[1][1] + 2e-3 && a[1][1] > b[0][1] - 2e-3 && a[0][2] < b[1][2] + 2e-3 && a[1][2] > b[0][2] - 2e-3;
/**
 * What one sees of solids that stand in one another, less what is hollowed out of them: closed by itself, whatever they are, for every edge of a piece is
 * an edge of its neighbour. solids, hollows: lists of planes, each with `tags`, one for every plane: what its face is made of and whatever else shall hang
 * on it, or null where a larger face is given for it in `loose`: { n, p, body, ... }, a whole slope over all solids of that `body`. A solid may have a room
 * of its own (`less`), and `core`, what it is made of inside, where a hole goes through it; a hollow may be one of a few solids alone (`only`).
 */
export function skin(solids, hollows = [], loose = []) {
  const make = (s, i) => { const f = s.flatMap((h, k) => { const q = faceOf(h, s); return q ? [Object.assign(q, { k })] : []; }); return { s, i, f, box: around(f) }; };
  const all = solids.map(make).filter((a) => a.f.length > 3), holes = hollows.map(make).filter((a) => a.f.length > 3), out = [], others = (list, a) => list.filter((b) => b !== a);
  const pass = (faces, list, how) => { for (const b of list) { if (!faces.length) break; faces = faces.flatMap((f) => (meet(around([f]), b.box) ? how(f, b) : [f])); } return faces; };
  /** Of a face that has gone into solid b: what stands in a room of b's own, or in a hollow of b alone, is seen there. */
  const rooms = new Map(all.map((b) => [b, [...(b.s.less ? [b.s.less] : []), ...holes.filter((h) => h.s.only?.includes(b.s)).map((h) => h.s)]]));
  const solid = (same) => (f, b) => { const [inside, off] = part(f, b.s, same(b), false); if (!inside) return off; let deep = [inside]; const seen = []; for (const r of rooms.get(b)) deep = deep.flatMap((q) => { const [room, left] = part(q, r, false, false); if (room) seen.push(room); return left; }); return [...off, ...seen]; };
  for (const a of all) for (const { k, n, p } of a.f) { const tag = a.s.tags[k], f = tag && { n, p, ...tag, body: a.s.body, of: a.s }; if (f) out.push(...pass(a.s.less ? part(f, a.s.less, false, false)[1] : [f], others(all, a), solid((b) => a.i < b.i))); }
  for (const f of loose) out.push(...pass([f], all.filter((b) => b.s.body !== f.body), solid((b) => f.body < b.s.body)));
  const at = (f, b) => !b.s.only || b.s.only.includes(f.of), back = ({ n, p }, tag) => ({ n: n.map((v) => -v), p: p.slice().reverse(), ...tag });
  for (const a of all) if (a.s.less) for (const q of make(a.s.less, 0).f) { const tag = a.s.less.tags[q.k], f = tag && part(back(q, { ...tag, body: a.s.body, of: a.s }), a.s, false, true)[0]; if (f) out.push(...pass([f], others(all, a), solid(() => false))); }
  const seen = holes.length ? pass(out, holes, (f, b) => (at(f, b) ? part(f, b.s, false, false)[1] : [f])) : out;
  for (const a of holes) for (const q of a.f) { // the sides of a hole are there where there is something to be hollowed out
    const tag = a.s.tags[q.k]; if (!tag) continue; const box = around([q]), mine = []; let rest = [back(q, tag)];
    for (const b of all) if (rest.length && meet(box, b.box) && (!a.s.only || a.s.only.includes(b.s))) rest = rest.flatMap((f) => { const [inside, off] = part(f, b.s, false, true); if (!inside) return off; const [room, wall] = b.s.less ? part(inside, b.s.less, false, false) : [null, [inside]]; mine.push(...wall.map((w) => ({ ...w, of: b.s, body: w.body ?? b.s.body, slot: w.wall ? w.slot : b.s.core ?? w.slot }))); return room ? [...off, room] : off; });
    const free = a.s.only ? pass(mine, all.filter((b) => !a.s.only.includes(b.s)), solid(() => false)) : mine; // what it is not a hollow of stands in it as before
    seen.push(...pass(free, others(holes, a), (f, b) => (at(f, b) ? part(f, b.s, false, a.i < b.i)[1] : [f])));
  }
  return seen;
}

/** Pieces of one plane and one stuff that share a whole edge become one where that is convex: fewer corners, fewer edges to meet. same(a, b): may they? */
export function join(faces, same) {
  const planes = new Map(); for (const f of faces) { const key = `${Math.round(f.n[0] * 500)},${Math.round(f.n[1] * 500)},${Math.round(f.n[2] * 500)},${Math.round(dot(f.n, f.p[0]) * 200)}`; if (planes.has(key)) planes.get(key).push(f); else planes.set(key, [f]); }
  const near = (a, b) => Math.abs(a[0] - b[0]) < 5e-4 && Math.abs(a[1] - b[1]) < 5e-4 && Math.abs(a[2] - b[2]) < 5e-4, bend = (n, a, b, c) => dot(n, cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - b[0], c[1] - b[1], c[2] - b[2]]));
  const one = (f, g) => { // f and g as one polygon, or null
    const P = f.p, Q = g.p; for (let i = 0; i < P.length; i++) for (let j = 0; j < Q.length; j++) { if (!near(P[i], Q[(j + 1) % Q.length]) || !near(P[(i + 1) % P.length], Q[j])) continue;
      const p = [...P.slice(i + 1), ...P.slice(0, i + 1), ...Array.from({ length: Q.length - 2 }, (_, k) => Q[(j + 2 + k) % Q.length])], N = p.length, a = P.length - 1; // p[0]: the end of the edge, p[a]: its beginning
      for (const k of [0, a]) if (bend(f.n, p[(k + N - 1) % N], p[k], p[(k + 1) % N]) < -1e-6) return null; return p; }
    return null;
  };
  const out = []; for (const list of planes.values()) { for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { if (!same(list[i], list[j])) continue; const p = one(list[i], list[j]); if (!p) continue; list[i] = { ...list[i], p }; list.splice(j, 1); j = i; } out.push(...list); }
  return out;
}

/** Faces cut in two along planes, both parts kept: more corners for the shade to stand on. */
export function slice(faces, planes) {
  let out = faces;
  for (const h of planes) out = out.flatMap((f) => { const [a, b] = split(f.p, h); return a && b && wide(a) > LEAST && wide(b) > LEAST ? [{ ...f, p: a }, { ...f, p: b }] : [f]; });
  return out;
}

/** The part of the line o + t·d, t from lo to hi, inside a solid grown by `more`: [from, to] or null. */
export function within(o, d, lo, hi, solid, more = 0) {
  for (const h of solid) {
    const a = over(h, o) - more, b = dot(h, d);
    if (Math.abs(b) < 1e-9) { if (a > 0) return null; } else if (b > 0) hi = Math.min(hi, -a / b); else lo = Math.max(lo, -a / b);
    if (hi - lo < 1e-4) return null;
  }
  return [lo, hi];
}
/** What solids leave of a stretch of a line: a list of [from, to]. */
export function runs(o, d, lo, hi, solids, more = -0.004) {
  let left = [[lo, hi]];
  for (const s of solids) { const w = within(o, d, lo, hi, s, more); if (w) left = left.flatMap(([a, b]) => (w[1] <= a || w[0] >= b ? [[a, b]] : [[a, w[0]], [w[1], b]].filter(([u, v]) => v - u > 0.012))); }
  return left;
}

// ---- whole millimetres
const NEAR = [0.0027, 0.0036, 0.0048, 0.002, 0.0062], BOX = 0.5; // m; corners nearer than that are one: the first way that leaves nothing open
const cell = (x, y, z) => ((x + 131072) * 262144 + z + 131072) * 32768 + y + 8192, file = (map, k, v) => { const list = map.get(k); if (list) list.push(v); else map.set(k, [v]); };
/** The corners of a polygon but those in the middle of an edge, and of two that lie in one place the second. */
function corners(all) {
  const p = all.filter((q, i) => { const r = all[(i + 1) % all.length]; return Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2]) > 4 * EPS; }), out = [], N = p.length;
  for (let i = 0; i < N; i++) {
    const a = out.length ? out[out.length - 1] : p[N - 1], q = p[i], b = i + 1 < N ? p[i + 1] : out[0] ?? p[0], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], ex = q[0] - a[0], ey = q[1] - a[1], ez = q[2] - a[2], l2 = dx * dx + dy * dy + dz * dz, t = l2 > 0 ? (ex * dx + ey * dy + ez * dz) / l2 : 0;
    if (!(t > 0 && t < 1 && Math.hypot(ex - dx * t, ey - dy * t, ez - dz * t) < 2 * EPS)) out.push(q);
  }
  return out;
}
/** One try of heal(). -> [faces, how many edges are open]. */
function closed(faces, near) {
  // Corners in one place are one node; nodes nearer than `near` are one heap, and so is whatever hangs on them.
  const nodes = [], known = new Map(), beside = new Map(), up = [], root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const node = (q) => {
    const k = cell(Math.round(q[0] * 5000), Math.round(q[1] * 5000), Math.round(q[2] * 5000)), old = known.get(k); if (old !== undefined) return old;
    const i = nodes.push(q) - 1, [x, y, z] = q.map((v) => Math.floor(v / near)); up.push(i); known.set(k, i);
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const j of beside.get(cell(x + a, y + b, z + c)) ?? []) { const r = nodes[j]; if ((r[0] - q[0]) ** 2 + (r[1] - q[1]) ** 2 + (r[2] - q[2]) ** 2 >= near * near) continue; const u = root(i), v = root(j); if (u !== v) up[Math.max(u, v)] = Math.min(u, v); }
    file(beside, cell(x, y, z), i); return i;
  };
  const rings = faces.map((f) => corners(f.p).map(node)), N = nodes.length, boxes = new Map(), ways = new Map(); nodes.forEach((q, i) => file(boxes, cell(...q.map((v) => Math.floor(v / BOX))), i));
  /** The heaps an edge runs through: whoever has it, from either side and in however many pieces, gets the same ones. */
  const way = (i, j) => {
    const from = Math.min(i, j), to = Math.max(i, j), k = from * N + to; let w = ways.get(k);
    if (!w) {
      const a = nodes[from], b = nodes[to], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, on = [], long = [0, 1, 2].reduce((p, q) => (Math.abs(d[q]) > Math.abs(d[p]) ? q : p)), u = (long + 1) % 3, v = (long + 2) % 3, c = [0, 0, 0];
      if (l2 > 1e-10) for (let s = Math.floor((Math.min(a[long], b[long]) - near) / BOX), end = Math.floor((Math.max(a[long], b[long]) + near) / BOX); s <= end; s++) { // box after box along it
        const [t0, t1] = [s, s + 1].map((e) => Math.min(1, Math.max(0, (e * BOX - a[long]) / d[long]))), wide = (e) => { const p = a[e] + d[e] * t0, q = a[e] + d[e] * t1; return [Math.floor((Math.min(p, q) - near) / BOX), Math.floor((Math.max(p, q) + near) / BOX)]; }, [u0, u1] = wide(u), [v0, v1] = wide(v); c[long] = s;
        for (c[u] = u0; c[u] <= u1; c[u]++) for (c[v] = v0; c[v] <= v1; c[v]++) for (const n of boxes.get(cell(...c)) ?? []) { const q = nodes[n], ex = q[0] - a[0], ey = q[1] - a[1], ez = q[2] - a[2], t = (ex * d[0] + ey * d[1] + ez * d[2]) / l2; if (t > 0 && t < 1 && (ex - d[0] * t) ** 2 + (ey - d[1] * t) ** 2 + (ez - d[2] * t) ** 2 < near * near) on.push([t, n]); }
      }
      ways.set(k, (w = [from, ...on.sort((p, q) => p[0] - q[0]).map(([, n]) => n), to].map(root)));
    }
    return i > j ? w.slice().reverse() : w;
  };
  const spots = nodes.map((q, i) => (root(i) === i ? q.map((v) => Math.round(v * 1000)) : null)), edges = new Map(), out = [];
  faces.forEach((f, n) => {
    const p = rings[n].flatMap((i, k) => way(i, rings[n][(k + 1) % rings[n].length]).slice(0, -1));
    for (let i = 0; p.length > 2 && i < p.length;) { const M = p.length, j = (i + 1) % M, k = (i + 2) % M; if (p[i] === p[j]) p.splice(j, 1); else if (p[i] === p[k]) { p.splice(Math.max(j, k), 1); p.splice(Math.min(j, k), 1); } else { i++; continue; } i = 0; } // twice in one place, or there and back again
    if (p.length < 3) return; out.push({ ...f, p: p.map((i) => spots[i]) }); p.forEach((a, i) => { const b = p[(i + 1) % p.length], k = Math.min(a, b) * N + Math.max(a, b); edges.set(k, (edges.get(k) ?? 0) + (a < b ? 1 : -1)); });
  });
  let open = 0; for (const [k, v] of edges) if (v && (spots[Math.floor(k / N)][1] > 1 || spots[k % N][1] > 1)) open++; // where a wall goes into the land it ends
  return [out, open];
}
/**
 * Whole millimetres, as the finished house is stored, and closed: corners that lie a few millimetres apart become one, and corners of one face that lie on the
 * edge of another are put into that edge, or a line of light shows between the two. Gives new faces.
 */
export function heal(faces) { let best = null; for (const near of NEAR) { const t = closed(faces, near); if (!best || t[1] < best[1]) best = t; if (!t[1]) break; } return best[0]; }

/** Triangles of a convex polygon that may have corners in the middle of an edge: [corners, indices]. The fan starts at the corner that leaves no needle; where none does, in the middle. */
export function fan(p) {
  const n = p.length, size = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], l = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, 1e-12); return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / l; }; let best = 0.004, at = -1;
  for (let o = 0; o < n; o++) { let least = 1; for (let i = 1; i < n - 1 && least > best; i++) least = Math.min(least, size(p[o], p[(o + i) % n], p[(o + i + 1) % n])); if (least > best) { best = least; at = o; } }
  const idx = []; if (at >= 0) { for (let i = 1; i < n - 1; i++) idx.push(at, (at + i) % n, (at + i + 1) % n); return [p, idx]; }
  for (let i = 0; i < n; i++) idx.push(n, i, (i + 1) % n); return [[...p, [0, 1, 2].map((k) => p.reduce((q, r) => q + r[k], 0) / n)], idx];
}
