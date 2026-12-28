/**
 * A roof out of the points a laser has left on it: up to ten simple roofs whose upper envelope is what was measured. A simple roof is a ridge with its slopes, cut
 * off by a rectangle; hips, valleys and dormers come of several of them standing in each other. Pure: plain numbers in, plain numbers out, whoever has measured them
 * (a cell of a raster of heights is a point too).
 *
 *   solveRoof({ ring, x, y, z, kind, back })  ->  { turn, x, z, land: [climb along x, along z], roofs, told, off: [dx, dz] }, or null where no such roof stands
 *
 * ring: the outline, [x, z] in true metres; x, z, y: the points, y up; kind: 2 is ground; back: as laz.js has it (may be missing). About the middle x, z of the
 * outline the house has two axes, turned by `turn`: a runs along (cos, sin), b along (-sin, cos). A roof, heights in metres over the land at that middle:
 *
 *   dir           0: its ridge runs along a, 1: along b. "Along" and "across" are meant so from here on
 *   from to       its ends along            near far   its gutters across           ridge   where the ridge lies across
 *   top           height of the ridge       start end  where the ridge itself begins and ends: from there to the end of the roof falls a hip
 *   low           heights of its four edges: near, far, and those at from and to, where a hip comes down (at the gable of a roof without: top)
 *
 * told: share of the roof that comes out within .35 m. off: how far the points lie beside the outline, which was drawn over a photograph.
 */
import { areaOf, boxOf, inside, toWall } from '../open.js';

const UP = 3, LEAST = 2, WORTH = 2, SOFT = 0.35, FLAT = 0.12, EVEN = 0.13, LEVEL = 0.3, MOST = 10, TRUST = 0.7; // m over the land a roof has at least; m2 a further roof must explain; m off at which a point counts as missed; slope and m of a plane; m between gutters that are one; how many roofs; share of it that must be told right
const mid = (a, q = 0.5) => { const s = Float64Array.from(a).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN; };
const over = (p, q) => Math.min(p[1], q[1]) - Math.max(p[0], q[0]);

/** Height = f[0] a + f[1] b + f[2] through the points `ids`, by least squares; null when they stand in a line. */
function plane(A, B, H, ids, n = ids.length) {
  let a0 = 0, b0 = 0, h0 = 0; for (let k = 0; k < n; k++) { const i = ids[k]; a0 += A[i]; b0 += B[i]; h0 += H[i]; } a0 /= n; b0 /= n; h0 /= n; let aa = 0, ab = 0, bb = 0, ah = 0, bh = 0;
  for (let k = 0; k < n; k++) { const i = ids[k], a = A[i] - a0, b = B[i] - b0, h = H[i] - h0; aa += a * a; ab += a * b; bb += b * b; ah += a * h; bh += b * h; }
  const det = aa * bb - ab * ab; if (det < 1e-6 * (aa + bb) ** 2 + 1e-9) return null; const f = (ah * bb - bh * ab) / det, g = (bh * aa - ah * ab) / det; return [f, g, h0 - f * a0 - g * b0];
}
/** visit(i, far²) for every point within r of a place: the points lie in squares. */
function squares(A, B, n, size) {
  let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity; for (let i = 0; i < n; i++) { a0 = Math.min(a0, A[i]); a1 = Math.max(a1, A[i]); b0 = Math.min(b0, B[i]); b1 = Math.max(b1, B[i]); }
  const w = Math.floor((a1 - a0) / size) + 1, d = Math.floor((b1 - b0) / size) + 1, first = new Int32Array(w * d + 1), order = new Int32Array(n), cell = new Int32Array(n);
  for (let i = 0; i < n; i++) first[(cell[i] = Math.floor((B[i] - b0) / size) * w + Math.floor((A[i] - a0) / size)) + 1]++; for (let i = 0; i < w * d; i++) first[i + 1] += first[i]; const at = first.slice(); for (let i = 0; i < n; i++) order[at[cell[i]]++] = i;
  return (a, b, r, visit) => { const i0 = Math.max(0, Math.floor((a - r - a0) / size)), i1 = Math.min(w - 1, Math.floor((a + r - a0) / size)), j1 = Math.min(d - 1, Math.floor((b + r - b0) / size)); for (let j = Math.max(0, Math.floor((b - r - b0) / size)); j <= j1; j++) for (let k = first[j * w + i0], end = first[j * w + i1 + 1]; k < end; k++) { const i = order[k], e = (A[i] - a) ** 2 + (B[i] - b) ** 2; if (e <= r * r) visit(i, e); } };
}
/** The pieces of plane the points lie in: { ids, f }[], the evenest places first and from there outwards, as long as the next point lies in the plane. */
function pieces(A, B, H, n) {
  const near = squares(A, B, n, 1.2), fa = new Float32Array(n), fb = new Float32Array(n), off = new Float32Array(n).fill(9), of = new Int32Array(n).fill(-1), ids = new Int32Array(256), far = new Float32Array(256), out = [];
  for (let i = 0; i < n; i++) {
    let k = 0; const take = (j, e) => { if (k < 256) { ids[k] = j; far[k++] = e; } }; near(A[i], B[i], 1.15, take); if (k < 5) { k = 0; near(A[i], B[i], 1.85, take); } if (k < 5) continue;
    if (k > 12) { const cut = far.slice(0, k).sort()[11]; let q = 0; for (let p = 0; p < k; p++) if (far[p] <= cut) ids[q++] = ids[p]; k = q; } // its dozen neighbours
    const f = plane(A, B, H, ids, k); if (!f) continue; let worst = 0; for (let p = 0; p < k; p++) worst = Math.max(worst, Math.abs(H[ids[p]] - f[0] * A[ids[p]] - f[1] * B[ids[p]] - f[2])); fa[i] = f[0]; fb[i] = f[1]; off[i] = worst;
  }
  for (const seed of Array.from(off.keys()).sort((p, q) => off[p] - off[q])) {
    if (of[seed] !== -1 || off[seed] > EVEN) continue; const mine = [seed]; of[seed] = 0; let f = [fa[seed], fb[seed], H[seed] - fa[seed] * A[seed] - fb[seed] * B[seed]], next = 12;
    for (let q = 0; q < mine.length; q++) { const i = mine[q]; near(A[i], B[i], 1.25, (j) => { if (of[j] !== -1 || Math.abs(H[j] - f[0] * A[j] - f[1] * B[j] - f[2]) > FLAT || (off[j] < EVEN && Math.hypot(fa[j] - f[0], fb[j] - f[1]) > 0.3)) return; of[j] = 0; mine.push(j); }); if (mine.length >= next) { f = plane(A, B, H, mine) ?? f; next = Math.ceil(next * 1.6); } }
    if (mine.length > 9) out.push({ ids: mine, f: plane(A, B, H, mine) ?? f }); else for (const i of mine) of[i] = -1; // too small: its points are free again
  }
  return out;
}

// ---- a roof while it is looked for: dir, r (the ridge across), top, s0 s1 (slopes to either side), p0 p1 (where the ridge ends) with e0 e1 (slopes beyond, 0: none), and its rectangle a0 a1 b0 b1
let gA = 0, gB = 0; // the slope along and across at the place height() was asked for last
function height(q, a, b) {
  const d = b - q.r; let y; if (d < 0) { y = q.top + q.s0 * d; gB = q.s0; } else { y = q.top - q.s1 * d; gB = -q.s1; } gA = 0;
  if (q.e0 > 0) { const e = q.top - q.e0 * (q.p0 - a); if (e < y) { y = e; gA = q.e0; gB = 0; } } if (q.e1 > 0) { const e = q.top - q.e1 * (a - q.p1); if (e < y) { y = e; gA = -q.e1; gB = 0; } } return y;
}
const holds = (q, a, b) => a >= q.a0 && a <= q.a1 && b >= q.b0 && b <= q.b1, gutters = (q) => [q.top - q.s0 * (q.r - q.b0), q.top - q.s1 * (q.b1 - q.r)];

/** Every set of planes that could be a roof: two that meet in a ridge, with or without one that ends it; one by itself; a flat one. A plane: { way (0: it falls along a, 1: along b), g, c (height = c + g t), t, o (from, to along and across its fall), n }. */
function likely(planes) {
  const out = [], plain = { p0: 0, p1: 0, e0: 0, e1: 0 };
  for (const A of planes) {
    if (A.flat) { out.push({ dir: 0, r: 0, top: A.high, s0: 0, s1: 0, ...plain }); continue; }
    const dir = 1 - A.way, up = A.t[A.g < 0 ? 0 : 1], g = Math.abs(A.g); out.push({ dir, r: up, top: A.c + A.g * up, s0: g, s1: g, ...plain }); if (A.g > 0) continue;
    for (const B of planes) {
      if (B.flat || B.way !== A.way || B.g < 0 || over(A.o, B.o) < 0.6 || -A.g / B.g > 1.8 || -B.g / A.g > 1.8) continue;
      const r = (A.c - B.c) / (B.g - A.g), top = A.c + A.g * r; if (r > A.t[0] + 2 || r < B.t[1] - 2 || r < A.t[0] - UP || r > B.t[1] + UP || top > 16) continue;
      const s = (B.g - A.g) / 2, like = Math.abs(A.g + B.g) < 0.08, q = { dir, r, top, s0: like ? s : B.g, s1: like ? s : -A.g, ...plain }, a0 = Math.min(A.o[0], B.o[0]), a1 = Math.max(A.o[1], B.o[1]), ends = [[null], [null]];
      for (const E of planes) if (!E.flat && E.way !== A.way && E.o[0] < r + 0.8 && E.o[1] > r - 0.8) { const p = (top - E.c) / E.g; if (p > a0 - 0.5 && p < a1 + 0.5) ends[E.g > 0 ? 0 : 1].push([p, Math.abs(E.g)]); }
      for (const x of ends[0]) for (const y of ends[1]) if (!x || !y || x[0] < y[0] + 0.3) out.push({ ...q, ...(x && { p0: x[0], e0: x[1] }), ...(y && { p1: y[0], e1: y[1] }) });
    }
  }
  return out;
}

/** points, land: { n, W, a, b, h (height), ga, gb (slope of its plane), sure } and { n, a, b }: what a set of roofs has to explain, W square metres each. */
function choose(points, land, could, most) {
  const { n, h, W } = points, A = [points.a, points.b], B = [points.b, points.a], GA = [points.ga, points.gb], GB = [points.gb, points.ga], LA = [land.a, land.b], LB = [land.b, land.a], base = new Float64Array(n), was = new Float64Array(n), taken = new Uint8Array(land.n), delta = new Float64Array(n), least = [0, 0], span = [0, 0];
  for (const d of [0, 1]) { let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { lo = Math.min(lo, A[d][i]); hi = Math.max(hi, A[d][i]); } least[d] = lo - 0.3; span[d] = hi - lo + 0.6; }
  let left = 0, high = 3; // m2 the roofs that stand leave unexplained. While they are chosen too high is worse than missing: another roof can only cover what is too low
  const price = (y, ga, gb, i, dir) => { const d = y - h[i], e = (d * d) / (SOFT * SOFT); if (e > 1) return d > 0 ? W * high : W; let v = 0.65 * e; if (points.sure[i]) { const p = ga - GA[dir][i], q = gb - GB[dir][i], o = (p * p + q * q) * 6; v += o > 1 ? 0.35 : 0.35 * o; } return W * v; };
  /** Takes the roofs, all but one, as what is there. */
  const stand = (roofs, but = -1) => {
    base.fill(-1); was.fill(W); taken.fill(0); roofs.forEach((q, j) => { if (j === but) return; const { dir } = q; for (let i = 0; i < n; i++) if (holds(q, A[dir][i], B[dir][i])) { const y = height(q, A[dir][i], B[dir][i]); if (y > base[i]) { base[i] = y; was[i] = price(y, gA, gB, i, dir); } } for (let i = 0; i < land.n; i++) if (holds(q, LA[dir][i], LB[dir][i])) taken[i] = 1; });
    left = 0; for (let i = 0; i < n; i++) left += was[i]; for (let i = 0; i < land.n; i++) if (taken[i]) left += W;
  };
  /** m2 left with q over what is there. */
  const with_ = (q) => { const a = A[q.dir], b = B[q.dir], x = LA[q.dir], y = LB[q.dir]; let sum = left; for (let i = 0; i < n; i++) if (holds(q, a[i], b[i])) { const z = height(q, a[i], b[i]); if (z > base[i]) sum += price(z, gA, gB, i, q.dir) - was[i]; } for (let i = 0; i < land.n; i++) if (!taken[i] && holds(q, x[i], y[i])) sum += W; return sum; };

  const C = 0.9, F = 0.1, R = 1.3, G = new Float64Array(80 * 80), sum = new Float64Array(80), rest = new Float64Array(81), bins = new Float64Array(26);
  // Every candidate is asked some fifteen times, and only what stands beside it has changed: its height at every point, what it costs to be the one seen there (-1: far too high), and in which square a point lies are worked out once.
  const wide = [0, 1].map((d) => Math.min(80, Math.ceil(span[d] / C))), cellsOf = (P, Q, m) => [0, 1].map((d) => Int32Array.from({ length: m }, (_, i) => { const u = Math.floor((P[d][i] - least[d]) / C), v = Math.floor((Q[d][i] - least[1 - d]) / C); return u >= 0 && v >= 0 && u < wide[d] && v < wide[1 - d] ? v * wide[d] + u : -1; })), CELL = cellsOf(A, B, n), LAND = cellsOf(LA, LB, land.n);
  const known = could.map((p) => { const { dir } = p, a = A[dir], b = B[dir], tall = new Float64Array(n), cost = new Float64Array(n); for (let i = 0; i < n; i++) { const y = (tall[i] = height(p, a[i], b[i])); cost[i] = y - h[i] > SOFT || y < LEAST ? -1 : h[i] - y > SOFT ? W : price(y, gA, gB, i, dir); } return { tall, cost }; });
  /** How much candidate `at` can explain, m2, in the best rectangle for it: every point brings what it wins or costs, and the largest sum is found, first by squares, then each edge to a hand's breadth. */
  function gain(at, enough) {
    const p = could[at], { dir } = p, { tall, cost } = known[at], cell = CELL[dir], ground = LAND[dir], a0 = least[dir], b0 = least[1 - dir], na = wide[dir], nb = wide[1 - dir], far = W * high; let hope = 0;
    for (let i = 0; i < n; i++) { const v = tall[i] <= base[i] ? 0 : was[i] - (cost[i] < 0 ? far : cost[i]); delta[i] = v; if (v > 0) hope += v; } if (hope <= enough) return hope;
    G.fill(0, 0, na * nb); for (let i = 0; i < n; i++) G[cell[i]] += delta[i]; for (let i = 0; i < land.n; i++) if (!taken[i] && ground[i] >= 0) G[ground[i]] -= W;
    // No rectangle that begins at a row can win more than all that is to be won from there on.
    rest[nb] = 0; for (let j = nb - 1; j >= 0; j--) { let won = 0; for (let i = 0, o = j * na; i < na; i++) if (G[o + i] > 0) won += G[o + i]; rest[j] = rest[j + 1] + won; }
    let top = 0; for (let j = 0; j < nb && rest[j] > Math.max(top, enough); j++) { sum.fill(0, 0, na); for (let k = j; k < nb; k++) { let run = 0, from = 0; for (let i = 0, o = k * na; i < na; i++) { run += sum[i] += G[o + i]; if (run > top) { top = run; p.a0 = a0 + from * C; p.a1 = a0 + (i + 1) * C; p.b0 = b0 + j * C; p.b1 = b0 + (k + 1) * C; } if (run < 0) { run = 0; from = i + 1; } } } }
    return top;
  }
  function edges(p) { // after gain(p)
    const { dir } = p, q = { ...p };
    for (let round = 0; round < 2; round++) for (const [e, along, up] of [['a0', 1, 0], ['a1', 1, 1], ['b0', 0, 0], ['b1', 0, 1]]) {
      const T = along ? A : B, O = along ? B : A, TL = along ? LA : LB, OL = along ? LB : LA, lo = along ? q.b0 : q.a0, hi = along ? q.b1 : q.a1, from = q[e] - R, put = (t, o, v) => { const k = Math.floor((t - from) / F); if (o >= lo && o <= hi && k >= 0 && k < 26) bins[up ? k : 25 - k] += v; };
      bins.fill(0); for (let i = 0; i < n; i++) if (delta[i] !== 0) put(T[dir][i], O[dir][i], delta[i]); for (let i = 0; i < land.n; i++) if (!taken[i]) put(TL[dir][i], OL[dir][i], -W);
      let run = 0, top = -Infinity, last = 0; for (let k = 0; k < 26; k++) { run += bins[k]; if (run > top + 1e-9) { top = run; last = k; } } if (last < 25 && bins[last + 1] >= 0) last++; // and a hand farther where nothing speaks against it: the edge lies beyond the last point
      q[e] = up ? from + (last + 1) * F : from + 2 * R - (last + 1) * F;
    }
    if (q.r < q.b0) { q.top -= q.s1 * (q.b0 - q.r); q.r = q.b0; } if (q.r > q.b1) { q.top -= q.s0 * (q.r - q.b1); q.r = q.b1; } if (q.p0 <= q.a0 + 0.1) q.e0 = 0; if (q.p1 >= q.a1 - 0.1) q.e1 = 0; // a slope without its ridge
    return q.a1 - q.a0 < 1.4 || q.b1 - q.b0 < 1.4 || Math.min(...gutters(q)) < LEAST - 0.1 ? null : q;
  }

  // One after the other, always the one that explains most. What a set of planes could explain on the bare land it can never surpass: most need not be asked again.
  stand([]); const bound = could.map((_, i) => gain(i, 0)), order = could.map((_, i) => i).sort((i, j) => bound[j] - bound[i]);
  const best = () => { let top = WORTH, at = -1; for (const i of order) { if (bound[i] <= top) break; const v = gain(i, top); if (v > top) { top = v; at = i; } } if (at < 0) return null; gain(at, 0); return { v: top, at, q: edges(could[at]) }; };
  const roofs = [], add = () => { for (const spent = []; ;) { const t = roofs.length < most && best(); if (!t) { for (const [i, b] of spent) bound[i] = b; return; } const now = left; if (t.q) roofs.push(t.q); stand(roofs); if (!t.q || left > now - WORTH / 2) { if (t.q) roofs.pop(); stand(roofs); spent.push([t.at, bound[t.at]]); bound[t.at] = 0; } } };
  add(); high = 1; stand(roofs); let now = left;
  // Each once more, the others standing: another one may do better now, or none be needed.
  for (let round = 0; round < 3; round++) {
    const from = now; for (let j = 0; j < roofs.length; j++) { stand(roofs, j); const without = left, t = best(), old = roofs[j]; if (without < now + WORTH) { roofs.splice(j--, 1); now = without; continue; } if (!t?.q) continue; const v = with_(t.q); if (v < now - 0.4) { roofs[j] = t.q; now = v; } else roofs[j] = old; }
    stand(roofs); add(); now = left; if (from - now < 0.5) break;
  }
  // And a little to and fro.
  for (let round = 0; round < 2; round++) for (let j = 0; j < roofs.length; j++) {
    stand(roofs, j); let q = roofs[j], v = with_(q); const go = (change, better = 0.005) => { const t = { ...q, ...change }; if (t.r < t.b0 || t.r > t.b1 || t.b1 - t.b0 < 1.4 || Math.min(...gutters(t)) < LEAST - 0.1) return false; const w = with_(t); if (w > v - better) return false; v = w; q = t; return true; };
    for (const d of [0.2, 0.08]) for (let more = true, k = 0; more && k < 4; k++) { more = false; for (const x of [d, -d]) for (const c of [{ a0: q.a0 + x }, { a1: q.a1 + x }, { b0: q.b0 + x }, { b1: q.b1 + x }, q.e0 && { p0: q.p0 + x }, q.e1 && { p1: q.p1 + x }]) if (c && go(c)) more = true; }
    for (const [e, x] of [['b0', 0.1], ['b1', -0.1]]) for (let k = 0; k < 10 && go({ [e]: q[e] + x }, -0.01); k++); // no gutter farther out than it has to be
    roofs[j] = q;
  }
  stand(roofs); return { roofs, base };
}

/** The land round a house as a plane through what is called ground, three times, each time without what lies off it: [climb along x, along z, height at 0, 0]. */
function landOf(X, Z, y, ids) {
  let f = plane(X, Z, y, ids) ?? [0, 0, mid(ids.map((i) => y[i]))]; for (let k = 0; k < 3; k++) { const off = ids.map((i) => Math.abs(y[i] - f[0] * X[i] - f[1] * Z[i] - f[2])), far = Math.max(0.15, 2.5 * mid(off)); ids = ids.filter((_, q) => off[q] <= far); f = plane(X, Z, y, ids) ?? f; } return f;
}
/** The planes of the pieces as likely() wants them. What belongs to one plane, cut apart by a wing or a dormer, is one. */
function planesOf(list, A, B, H) {
  const out = [], reach = (ids, T) => { const v = Float64Array.from(ids, (i) => T[i]).sort(), k = Math.floor(0.02 * v.length); return [v[k] - 0.15, v[v.length - 1 - k] + 0.15]; };
  for (const { ids, f } of list) {
    const steep = Math.hypot(f[0], f[1]), way = Math.abs(f[0]) > Math.abs(f[1]) ? 0 : 1; if (steep <= FLAT) { out.push({ flat: true, high: mid(ids.map((i) => H[i])), n: ids.length }); continue; } if (Math.abs(f[1 - way]) > 0.3 * steep) continue; // it falls towards a corner: a bay, a turret, a tree
    const T = way ? B : A; let t = 0, h = 0, tt = 0, th = 0; for (const i of ids) { t += T[i]; h += H[i]; } t /= ids.length; h /= ids.length; for (const i of ids) { tt += (T[i] - t) ** 2; th += (T[i] - t) * (H[i] - h); } const g = th / tt; out.push({ way, g, c: h - g * t, t: reach(ids, T), o: reach(ids, way ? A : B), n: ids.length });
  }
  const one = []; for (const p of out.sort((p, q) => q.n - p.n)) {
    const t = p.flat || (p.t[0] + p.t[1]) / 2, q = one.find((q) => (p.flat ? q.flat && Math.abs(p.high - q.high) < 0.12 : !q.flat && q.way === p.way && p.g * q.g > 0 && Math.abs(p.g - q.g) < 0.1 && Math.abs(p.c + p.g * t - q.c - q.g * t) < 0.2)); if (!q) { one.push(p); continue; } if (p.flat) continue;
    const k = p.n / (p.n + q.n), g = p.g * k + q.g * (1 - k); q.c = (p.c + p.g * t) * k + (q.c + q.g * t) * (1 - k) - g * t; q.g = g; q.n += p.n; q.t = [Math.min(p.t[0], q.t[0]), Math.max(p.t[1], q.t[1])]; q.o = [Math.min(p.o[0], q.o[0]), Math.max(p.o[1], q.o[1])];
  }
  return one;
}

export function solveRoof({ ring, x, y, z, kind, back }, { most = MOST } = {}) {
  const [x0, z0, x1, z1] = boxOf(ring), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, n0 = x.length, X = Float64Array.from(x, (v) => v - cx), Z = Float64Array.from(z, (v) => v - cz), beside = new Float32Array(n0); for (let i = 0; i < n0; i++) beside[i] = inside(ring, x[i], z[i]) ? -toWall(ring, x[i], z[i]) : toWall(ring, x[i], z[i]);
  let ground = []; for (let i = 0; i < n0; i++) if (kind[i] === 2 && beside[i] > 0) ground.push(i); if (ground.length < 20) { const rest = []; for (let i = 0; i < n0; i++) if (beside[i] > 1) rest.push(i); const low = mid(rest.map((i) => y[i]), 0.2); ground = rest.filter((i) => y[i] < low + 0.5); } if (ground.length < 8) return null;
  const land = landOf(X, Z, y, ground), bare = []; let roof = [];
  // What a roof sends back is the last of its pulse: what comes before is a tree over it. Two metres over the land and more, on the outline or right beside it.
  for (let i = 0; i < n0; i++) { if (beside[i] > 2.5 || (back && ((back[i] >> 3) & 7) !== (back[i] & 7))) continue; const up = y[i] - land[2]; if (kind[i] === 2 || up < 1.2) bare.push(i); else if (up > LEAST && beside[i] < 1.6) roof.push(i); }
  const cell = (a, b, C) => Math.floor(a / C + 512) * 1024 + Math.floor(b / C + 512), area = areaOf(ring), seen = new Set(); if (roof.length > 6 * area) roof = roof.filter((i) => { const k = cell(X[i], Z[i], 0.4); return !seen.has(k) && seen.add(k); }); // a dense scan says the same thing many times
  const n = roof.length, A = new Float64Array(n), B = new Float64Array(n), H = Float64Array.from(roof, (i) => y[i] - land[2]); if (n < 40 || new Set(roof.map((i) => cell(X[i], Z[i], 1.5))).size * 2.25 < 0.8 * area) return null; // not built yet when somebody flew there, or half of it
  // Its axes: those of the outline first, then those of its own planes, which know them better.
  let s4 = 0, c4 = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const dx = ring[i][0] - ring[j][0], dz = ring[i][1] - ring[j][1], l = Math.hypot(dx, dz), t = 4 * Math.atan2(dz, dx); s4 += l * Math.sin(t); c4 += l * Math.cos(t); } let turn = Math.atan2(s4, c4) / 4, c, s;
  const lay = (ids, A, B) => { c = Math.cos(turn); s = Math.sin(turn); ids.forEach((i, k) => { A[k] = X[i] * c + Z[i] * s; B[k] = Z[i] * c - X[i] * s; }); }; lay(roof, A, B); const list = pieces(A, B, H, n);
  { let a = 0, b = 0, all = 0; for (const { ids, f } of list) if (Math.hypot(f[0], f[1]) > 0.2) { const t = 4 * Math.atan2(f[1], f[0]); a += ids.length * Math.sin(t); b += ids.length * Math.cos(t); all += ids.length; } if (all > 0.3 * n && Math.hypot(a, b) > 0.7 * all) { const d = Math.atan2(a, b) / 4, p = Math.cos(d), q = Math.sin(d); turn += d; lay(roof, A, B); for (const o of list) o.f = [o.f[0] * p + o.f[1] * q, o.f[1] * p - o.f[0] * q, o.f[2]]; } }
  const planes = planesOf(list, A, B, H); if (!planes.length) return null;

  // Who judges: one point for every half metre square, on a large house fewer, first those that lie in a plane; and the land where no roof is, but for the strip under the eaves.
  const C = Math.max(0.5, Math.sqrt((x1 - x0) * (z1 - z0) / 1200));
  const of = new Int32Array(n).fill(-1), pick = [], covered = new Set(); seen.clear(); list.forEach(({ ids }, k) => { for (const i of ids) of[i] = k; }); for (const flat of [false, true]) for (let i = 0; i < n; i++) { const k = cell(A[i], B[i], C); if (of[i] < 0 !== flat || seen.has(k)) continue; seen.add(k); pick.push(i); }
  for (let i = 0; i < n; i++) for (const [a, b] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) covered.add(cell(A[i] + a, B[i] + b, 0.3));
  const la = new Float64Array(bare.length), lb = new Float64Array(bare.length); lay(bare, la, lb); seen.clear(); const open = [...bare.keys()].filter((i) => { const k = cell(la[i], lb[i], C); if (covered.has(cell(la[i], lb[i], 0.3)) || seen.has(k)) return false; seen.add(k); return true; });
  const take = (T, ids) => Float64Array.from(ids, (i) => T[i]), points = { n: pick.length, W: C * C, a: take(A, pick), b: take(B, pick), h: take(H, pick), ga: Float64Array.from(pick, (i) => (of[i] < 0 ? 0 : list[of[i]].f[0])), gb: Float64Array.from(pick, (i) => (of[i] < 0 ? 0 : list[of[i]].f[1])), sure: Uint8Array.from(pick, (i) => (of[i] < 0 ? 0 : 1)) };
  const { roofs, base } = choose(points, { n: open.length, a: take(la, open), b: take(lb, open) }, likely(planes), most); if (!roofs.length) return null;
  let right = 0, all = 0; for (let i = 0; i < points.n; i++) if (points.sure[i]) { all++; if (Math.abs(base[i] - points.h[i]) < SOFT) right++; }
  const told = right / Math.max(1, all); return told < TRUST ? null : { turn, x: cx, z: cz, land: [land[0], land[1]], roofs: tidy(roofs), told, off: offOf(ring, x, z, roof, bare) };
}

/** As a builder would have it: gutters at one height where they nearly are, on both sides of a roof, round its hips and from roof to roof, each moved along its own slope. */
function tidy(roofs) {
  const all = roofs.map((q) => { const [low0, low1] = gutters(q); return { q, low: [q.r - q.b0 > 0.2 ? low0 : null, q.b1 - q.r > 0.2 ? low1 : null, q.e0 ? q.top - q.e0 * (q.p0 - q.a0) : null, q.e1 ? q.top - q.e1 * (q.a1 - q.p1) : null] }; }), wide = ({ q }, i) => (i < 2 ? q.a1 - q.a0 : q.b1 - q.b0);
  const each = all.flatMap((r) => r.low.flatMap((y, i) => (y === null ? [] : [{ r, i, y, w: wide(r, i) }]))).sort((p, q) => p.y - q.y);
  for (let i = 0; i < each.length;) { let j = i + 1, sum = each[i].y * each[i].w, w = each[i].w; while (j < each.length && each[j].y - each[i].y < LEVEL) { sum += each[j].y * each[j].w; w += each[j++].w; } for (; i < j; i++) each[i].r.low[each[i].i] = sum / w; }
  return all.map(({ q, low }) => {
    const run = (y, s, old) => (s > 0.05 ? (q.top - y) / s : old), out = { // a side that is null or an end that is none: the roof stops at its ridge
      dir: q.dir, from: q.a0, to: q.a1, near: low[0] === null ? q.r : q.r - run(low[0], q.s0, q.r - q.b0), far: low[1] === null ? q.r : q.r + run(low[1], q.s1, q.b1 - q.r), ridge: q.r, top: q.top, start: q.a0, end: q.a1 };
    if (q.e0) { out.start = q.p0; out.from = q.p0 - run(low[2], q.e0); } if (q.e1) { out.end = q.p1; out.to = q.p1 + run(low[3], q.e1); } out.low = low.map((y) => y ?? q.top); return out;
  });
}
/** How far the points lie beside the outline: the shift that brings most of the roof into it and the land out of it. */
function offOf(ring, x, z, roof, bare) {
  const [x0, z0, x1, z1] = boxOf(ring), C = 0.2, M = 3, w = Math.ceil((x1 - x0 + 4 * M) / C), d = Math.ceil((z1 - z0 + 4 * M) / C), mask = new Int8Array(w * d); for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) mask[j * w + i] = inside(ring, x0 - 2 * M + (i + 0.5) * C, z0 - 2 * M + (j + 0.5) * C) ? 1 : 0;
  const at = (i, dx, dz) => { const u = Math.floor((x[i] - dx - x0 + 2 * M) / C), v = Math.floor((z[i] - dz - z0 + 2 * M) / C); return u >= 0 && v >= 0 && u < w && v < d ? mask[v * w + u] : 0; }, worth = (dx, dz) => { let sum = 0; for (const i of roof) sum += at(i, dx, dz); for (const i of bare) sum -= at(i, dx, dz); return sum; };
  let best = [worth(0, 0), 0, 0]; for (const [r, step] of [[2.4, 0.8], [0.6, 0.3], [0.2, 0.1]]) { const [, u, v] = best; for (let dz = v - r; dz < v + r + 0.01; dz += step) for (let dx = u - r; dx < u + r + 0.01; dx += step) { const s = worth(dx, dz); if (s > best[0]) best = [s, dx, dz]; } } return [best[1], best[2]];
}
