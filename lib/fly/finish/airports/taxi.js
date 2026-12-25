/**
 * The taxiways of one airport: from the mapped lines to curves an aircraft can follow.
 *
 * The map gives straight pieces that meet at corners. Here they become a graph together with the runway centre
 * lines, every corner becomes a curve, and where two ways meet at an angle a turn is added between them unless the
 * map has one already. Paint, paving, lamps and signs all come from these curves. Points are [x, z] in metres.
 */
const MERGE = 1.2; // m: closer than this, two mapped points are one
const hyp = Math.hypot;

export class Graph {
  constructor() {
    this.nodes = []; // { x, z, e: [edge index] }
    this.edges = []; // { a, b, ref, runway }
    this.cells = new Map();
    this.pairs = new Set();
  }

  node(x, z) {
    const i = Math.floor(x / MERGE), j = Math.floor(z / MERGE);
    for (let v = j - 1; v <= j + 1; v++) for (let u = i - 1; u <= i + 1; u++) {
      for (const n of this.cells.get(`${u},${v}`) ?? []) if (hyp(this.nodes[n].x - x, this.nodes[n].z - z) < MERGE) return n;
    }
    const n = this.nodes.push({ x, z, e: [] }) - 1, key = `${i},${j}`;
    if (this.cells.has(key)) this.cells.get(key).push(n); else this.cells.set(key, [n]);
    return n;
  }

  edge(a, b, ref, runway = null) {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (a === b || this.pairs.has(key)) return;
    this.pairs.add(key);
    const e = this.edges.push({ a, b, ref, runway }) - 1;
    this.nodes[a].e.push(e);
    this.nodes[b].e.push(e);
  }

  /** Puts node n into edge e. */
  split(e, n) {
    const { a, b, ref, runway } = this.edges[e];
    if (n === a || n === b) return;
    this.pairs.delete(a < b ? `${a},${b}` : `${b},${a}`);
    this.nodes[b].e = this.nodes[b].e.filter((k) => k !== e);
    this.nodes[a].e = this.nodes[a].e.filter((k) => k !== e);
    this.edges[e] = { a, b: a, ref, runway, dead: true };
    this.edge(a, n, ref, runway);
    this.edge(n, b, ref, runway);
  }
}

/** Nearest point of segment p-q to (x, z): [distance, x, z, share of the way]. */
export function toSegment(x, z, px, pz, qx, qz) {
  const dx = qx - px, dz = qz - pz, l = dx * dx + dz * dz, t = l ? Math.min(1, Math.max(0, ((x - px) * dx + (z - pz) * dz) / l)) : 0;
  const ax = px + dx * t, az = pz + dz * t;
  return [hyp(x - ax, z - az), ax, az, t];
}

const length = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += hyp(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };

/** Replaces every corner of a line by a curve that leaves half of the shorter neighbour alone. Steps of at most 3 degrees. */
export function rounded(points, most = 40) {
  if (points.length < 3) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], [cx, cz] = points[i + 1];
    const la = hyp(bx - ax, bz - az), lb = hyp(cx - bx, cz - bz);
    if (la < 0.05 || lb < 0.05) continue;
    const ux = (bx - ax) / la, uz = (bz - az) / la, vx = (cx - bx) / lb, vz = (cz - bz) / lb;
    const bend = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz));
    if (bend < 0.02) { out.push(points[i]); continue; }
    const t = Math.min(la / 2, lb / 2, most), steps = Math.max(2, Math.ceil(bend / 0.052));
    for (let s = 0; s <= steps; s++) {
      const w = s / steps, a = (1 - w) * (1 - w), b = 2 * w * (1 - w), c = w * w;
      out.push([a * (bx - ux * t) + b * bx + c * (bx + vx * t), a * (bz - uz * t) + b * bz + c * (bz + vz * t)]);
    }
  }
  out.push(points.at(-1));
  return out;
}

/** An arc that leaves direction u at p and arrives along v at q, tangent lengths t: as points every 3 degrees. */
function turn(x, z, ux, uz, vx, vz, t, bend) {
  // Node in the middle of the corner: from t metres out on one way to t metres out on the other.
  const r = t / Math.tan(bend / 2), side = Math.sign(-ux * vz + uz * vx) || 1; // u and v point away from the node
  const sx = x + ux * t, sz = z + uz * t, nx = -uz * side, nz = ux * side, cx = sx - nx * r, cz = sz - nz * r;
  const from = Math.atan2(sz - cz, sx - cx), ex = x + vx * t, ez = z + vz * t;
  let sweep = Math.atan2(ez - cz, ex - cx) - from;
  while (sweep > Math.PI) sweep -= 2 * Math.PI;
  while (sweep < -Math.PI) sweep += 2 * Math.PI;
  const n = Math.max(3, Math.ceil(Math.abs(sweep) / 0.052)), out = [];
  for (let i = 0; i <= n; i++) { const a = from + (sweep * i) / n; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return out;
}

/** Distances to a set of lines, asked many times. */
export class LineIndex {
  constructor(cell = 40) { this.cell = cell; this.map = new Map(); }

  add(points, tag) {
    for (let i = 1; i < points.length; i++) {
      const s = [points[i - 1][0], points[i - 1][1], points[i][0], points[i][1], tag];
      const x0 = Math.floor(Math.min(s[0], s[2]) / this.cell), x1 = Math.floor(Math.max(s[0], s[2]) / this.cell), z0 = Math.floor(Math.min(s[1], s[3]) / this.cell), z1 = Math.floor(Math.max(s[1], s[3]) / this.cell);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const k = `${x},${z}`; if (this.map.has(k)) this.map.get(k).push(s); else this.map.set(k, [s]); }
    }
  }

  /** [distance, tag, x, z, direction x, direction z] of the nearest line within `far`, or null. `skip(tag)` leaves lines out. */
  nearest(x, z, far, skip = null) {
    const c = this.cell, i0 = Math.floor((x - far) / c), i1 = Math.floor((x + far) / c), j0 = Math.floor((z - far) / c), j1 = Math.floor((z + far) / c);
    let best = null, d = far;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const s of this.map.get(`${i},${j}`) ?? []) {
      if (skip?.(s[4])) continue;
      const q = toSegment(x, z, s[0], s[1], s[2], s[3]);
      if (q[0] < d) { d = q[0]; best = [q[0], s[4], q[1], q[2], s[2] - s[0], s[3] - s[1]]; }
    }
    return best;
  }
}

/**
 * lines: [{ ref, pts: [[x, z], ...] }], runways: [{ a: [x, z], b: [x, z], half, len }], radius: of a turn, m.
 * -> { ways: [{ ref, pts, len, ends: [node, node] }], turns: [{ pts, refs, runway }], junctions }
 * A way runs from one junction or end to the next. A turn that touches a runway is a line leading onto or off it.
 */
export function taxiways(lines, runways, radius) {
  const g = new Graph();
  for (const l of lines) for (let i = 1; i < l.pts.length; i++) g.edge(g.node(...l.pts[i - 1]), g.node(...l.pts[i]), l.ref);

  // A way that ends beside another one without touching it belongs to it.
  const loose = g.nodes.map((n, i) => i).filter((i) => g.nodes[i].e.length === 1);
  for (const n of loose) {
    const { x, z, e: [own] } = g.nodes[n];
    let best = null, near = 5;
    g.edges.forEach((e, i) => {
      if (e.dead || i === own || e.a === n || e.b === n) return;
      const a = g.nodes[e.a], b = g.nodes[e.b], q = toSegment(x, z, a.x, a.z, b.x, b.z);
      if (q[0] < near) { near = q[0]; best = [i, q]; }
    });
    if (!best) continue;
    const at = g.node(best[1][1], best[1][2]);
    g.split(best[0], at);
    g.edge(n, at, g.edges[own].ref);
  }

  // Runway centre lines join the graph where taxiways reach them.
  runways.forEach((r, index) => {
    const ux = (r.b[0] - r.a[0]) / r.len, uz = (r.b[1] - r.a[1]) / r.len;
    const of = (n) => { const dx = n.x - r.a[0], dz = n.z - r.a[1]; return [dx * ux + dz * uz, -dx * uz + dz * ux]; };
    const on = (s) => [r.a[0] + ux * s, r.a[1] + uz * s], stops = new Map([[g.node(...r.a), 0], [g.node(...r.b), r.len]]);
    for (let i = 0, n = g.edges.length; i < n; i++) {
      const e = g.edges[i];
      if (e.dead || e.runway) continue;
      const [s0, c0] = of(g.nodes[e.a]), [s1, c1] = of(g.nodes[e.b]);
      if (c0 * c1 > 0 || c0 === c1) continue;
      const s = s0 + ((s1 - s0) * c0) / (c0 - c1);
      if (s < -8 || s > r.len + 8) continue;
      const at = g.node(...on(Math.min(r.len, Math.max(0, s))));
      stops.set(at, s);
      g.split(i, at);
    }
    // Ends at the runway's edge: on to the centre line.
    g.nodes.forEach((n, i) => {
      if (n.e.length !== 1 || stops.has(i)) return;
      const [s, c] = of(n), e = g.edges[n.e[0]], from = of(g.nodes[e.a === i ? e.b : e.a]);
      if (Math.abs(c) > r.half + 30 || s < 0 || s > r.len || Math.abs(from[1]) < Math.abs(c) + 1) return;
      const slope = (s - from[0]) / (from[1] - c), at = Math.min(r.len, Math.max(0, s + Math.max(-1.6, Math.min(1.6, slope)) * c));
      const m = g.node(...on(at));
      stops.set(m, at);
      g.edge(i, m, e.ref);
    });
    const order = [...stops].sort((p, q) => p[1] - q[1]);
    for (let i = 1; i < order.length; i++) g.edge(order[i - 1][0], order[i][0], '', index + 1);
  });

  // Ways between junctions.
  const used = new Set(), ways = [], start = (n) => { const e = g.nodes[n].e; return e.length !== 2 || !!g.edges[e[0]].runway !== !!g.edges[e[1]].runway; };
  const follow = (n, first) => {
    const pts = [[g.nodes[n].x, g.nodes[n].z]], refs = new Map(), runway = g.edges[first].runway;
    let at = n, e = first;
    for (;;) {
      used.add(e);
      const { a, b, ref } = g.edges[e], next = a === at ? b : a, step = hyp(g.nodes[a].x - g.nodes[b].x, g.nodes[a].z - g.nodes[b].z);
      if (ref) refs.set(ref, (refs.get(ref) ?? 0) + step);
      pts.push([g.nodes[next].x, g.nodes[next].z]);
      at = next;
      if (start(at) || at === n) break;
      e = g.nodes[at].e.find((k) => k !== e);
      if (e === undefined || used.has(e)) break;
    }
    ways.push({ ref: [...refs].sort((p, q) => q[1] - p[1])[0]?.[0] ?? '', raw: pts, runway, ends: [n, at], len: length(pts) });
  };
  g.nodes.forEach((n, i) => { if (start(i)) for (const e of n.e) if (!used.has(e)) follow(i, e); });
  g.edges.forEach((e, i) => { if (!e.dead && !used.has(i)) follow(e.a, i); }); // closed rings
  for (const w of ways) w.pts = w.runway ? w.raw : rounded(w.raw);

  // Turns.
  const index = new LineIndex(), at = new Map();
  ways.forEach((w, i) => { if (!w.runway) index.add(w.pts, i); for (const n of new Set(w.ends)) if (at.has(n)) at.get(n).push(i); else at.set(n, [i]); });
  const turns = [], junctions = [];
  for (const [n, list] of at) {
    if (list.length < 2) continue;
    const { x, z } = g.nodes[n], arms = [];
    for (const i of list) for (const end of [0, 1]) {
      const w = ways[i];
      if (w.ends[end] !== n) continue;
      const pts = end ? [...w.raw].reverse() : w.raw;
      let reach = 0, k = 1; // the way's direction over its first 20 m
      while (k < pts.length - 1 && (reach = hyp(pts[k][0] - x, pts[k][1] - z)) < 20) k++;
      reach = hyp(pts[k][0] - x, pts[k][1] - z) || 1;
      arms.push({ i, ux: (pts[k][0] - x) / reach, uz: (pts[k][1] - z) / reach, free: Math.min(w.len * 0.48, w.runway ? 160 : 90), runway: w.runway });
    }
    junctions.push({ x, z, arms: arms.length });
    for (let p = 0; p < arms.length; p++) for (let q = p + 1; q < arms.length; q++) {
      const a = arms[p], b = arms[q];
      if (a.runway && b.runway) continue;
      const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, a.ux * b.ux + a.uz * b.uz))); // 0: straight on
      if (bend < 0.2 || bend > 2.5) continue;
      const wide = a.runway || b.runway ? 1.35 : 1;
      const t = Math.min(a.free, b.free, (bend < 0.9 ? 3.2 : 1) * wide * radius * Math.tan(bend / 2)), r = t / Math.tan(bend / 2);
      if (r < 9) continue;
      const pts = turn(x, z, a.ux, a.uz, b.ux, b.uz, t, bend), mid = pts[pts.length >> 1];
      const other = index.nearest(mid[0], mid[1], 11, (i) => i === a.i || i === b.i);
      if (other && hyp(mid[0] - x, mid[1] - z) > 3) continue; // the map has this turn already
      turns.push({ pts, runway: a.runway || b.runway || null, ways: [a.i, b.i], r });
    }
  }
  return { ways: ways.filter((w) => !w.runway), all: ways, turns, junctions, index }; // index: numbers of `all`
}
