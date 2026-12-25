import earcut from 'earcut';

/**
 * Collects the triangles of an airport's buildings; buildings-shader.js paints them by kind.
 *   position, normal, wall: x metres along (on a roof: east), y metres up (on a roof: south), z kind (+ ROOF), w seed 0..1 (+ 1: this wall has the doors); top: height of the wall
 */
export const BUILT = { hall: 1, hangar: 2, cargo: 3, tank: 4, tower: 5, cab: 6, bridge: 7, steel: 8, plant: 9, rows: 10, deck: 11, sock: 12, sign: 13 }, ROOF = 32;
const hyp = Math.hypot;

export class Solid {
  constructor() { this.p = []; this.n = []; this.w = []; this.t = []; this.i = []; this.solids = []; this.from = [0, 0]; }
  /** Everything added since the last call is one solid thing: its triangles and its box, for whoever may hit it. soft: nobody can. */
  solid(soft = false) {
    const [from, v0] = this.from, to = this.p.length / 3, box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    this.from = [this.i.length, to];
    if (to === v0 || soft) return;
    for (let i = v0; i < to; i++) for (let k = 0; k < 3; k++) { const v = this.p[i * 3 + k]; box[k] = Math.min(box[k], v); box[k + 3] = Math.max(box[k + 3], v); }
    this.solids.push({ from, count: this.i.length - from, box });
  }
  vertex(x, y, z, nx, ny, nz, u, v, kind, seed, top) { this.p.push(x, y, z); this.n.push(nx * 127, ny * 127, nz * 127, 0); this.w.push(u, v, kind, seed); this.t.push(top); return this.p.length / 3 - 1; }
  /** Four corners in order, [x, y, z, u, v] each; n: one normal or one a corner. */
  quad(corners, n, kind, seed, top) {
    const v = corners.map(([x, y, z, u, w], i) => { const [a, b, c] = Array.isArray(n[0]) ? n[i] : n; return this.vertex(x, y, z, a, b, c, u, w, kind, seed, top); });
    this.i.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  }
  /** A wall from a to b, seen from its right-hand side when out = 1. */
  wall([ax, az], [bx, bz], y0, y1, out, along, kind, seed) {
    const l = hyp(bx - ax, bz - az) || 1, h = y1 - y0;
    this.quad([[ax, y0, az, along, 0], [bx, y0, bz, along + l, 0], [bx, y1, bz, along + l, h], [ax, y1, az, along, h]], [(-(bz - az) / l) * out, 0, ((bx - ax) / l) * out], kind, seed, h);
  }
  roof(rings, y, kind, seed, top) {
    const flat = rings.flat(), holes = [];
    let at = 0;
    for (const r of rings) { if (at) holes.push(at); at += r.length; }
    const base = this.p.length / 3;
    for (const [x, z] of flat) this.vertex(x, y, z, 0, 1, 0, x, z, kind + ROOF, seed, top);
    for (const k of earcut(flat.flat(), holes)) this.i.push(base + k);
  }
  /** A box: middle, half sizes along (ux, uz) and across, its floor and top. */
  box(x, z, ux, uz, la, lb, y0, y1, kind, seed) {
    const c = [[-la, -lb], [la, -lb], [la, lb], [-la, lb]].map(([a, b]) => [x + ux * a - uz * b, z + uz * a + ux * b]);
    for (let i = 0, along = 0; i < 4; i++) { this.wall(c[i], c[(i + 1) % 4], y0, y1, -1, along, kind, seed); along += i % 2 ? lb * 2 : la * 2; }
    this.roof([c], y1, kind, seed, y1 - y0);
  }
  /** A tunnel between two points in space. */
  tube([ax, ay, az], [bx, by, bz], half, kind, seed) {
    const l = hyp(bx - ax, bz - az) || 1, ux = (bx - ax) / l, uz = (bz - az) / l, h = half * 2;
    for (const s of [1, -1]) this.quad([[ax - uz * half * s, ay - half, az + ux * half * s, 0, 0], [bx - uz * half * s, by - half, bz + ux * half * s, l, 0], [bx - uz * half * s, by + half, bz + ux * half * s, l, h], [ax - uz * half * s, ay + half, az + ux * half * s, 0, h]], [-uz * s, 0, ux * s], kind, seed, h);
    for (const s of [1, -1]) this.quad([[ax - uz * half, ay + half * s, az + ux * half, 0, 0], [bx - uz * half, by + half * s, bz + ux * half, l, 0], [bx + uz * half, by + half * s, bz - ux * half, l, h], [ax + uz * half, ay + half * s, az - ux * half, 0, h]], [0, s, 0], s > 0 ? kind + ROOF : kind, seed, h);
  }
  /**
   * A shed on a rectangle b (outline.js boxOf), its roof rising from the eaves to the long axis: a gable, or a vault
   * when arc. doors: a bit a side: 1 and 2 the long ones, 4 and 8 the ends.
   */
  shed(b, y0, eave, rise, arc, kind, seed, doors) {
    const at = (s, t) => [b.x + b.ux * s - b.uz * t, b.z + b.uz * s + b.ux * t], n = arc ? 10 : 2, lift = (t) => rise * (arc ? 1 - (t / b.wide) ** 2 : 1 - Math.abs(t) / b.wide), h = eave - y0, L = b.long, W = b.wide, over = 0.5;
    for (const [side, bit] of [[-1, 1], [1, 2]]) this.wall(at(-L, W * side), at(L, W * side), y0, eave, side, 0, kind, seed + (doors & bit ? 1 : 0));
    for (let i = 0; i < n; i++) {
      const t0 = -W + (2 * W * i) / n, t1 = -W + (2 * W * (i + 1)) / n, y1 = eave + lift(t0), y2 = eave + lift(t1);
      for (const [end, bit] of [[-1, 4], [1, 8]]) { const p = at(L * end, t0), q = at(L * end, t1); this.quad([[p[0], y0, p[1], t0 + W, 0], [q[0], y0, q[1], t1 + W, 0], [q[0], y2, q[1], t1 + W, y2 - y0], [p[0], y1, p[1], t0 + W, y1 - y0]], [b.ux * end, 0, b.uz * end], kind, seed + (doors & bit ? 1 : 0), h); }
      const tilt = (t) => { const m = arc ? (-2 * rise * t) / (W * W) : (t0 + t1 < 0 ? rise : -rise) / W, l = hyp(m, 1); return [(b.uz * m) / l, 1 / l, (-b.ux * m) / l]; }, a = at(-L - over, t0), c = at(L + over, t0), d = at(L + over, t1), e = at(-L - over, t1);
      this.quad([[a[0], y1, a[1], 0, t0], [c[0], y1, c[1], 2 * L, t0], [d[0], y2, d[1], 2 * L, t1], [e[0], y2, e[1], 0, t1]], [tilt(t0), tilt(t0), tilt(t1), tilt(t1)], kind + ROOF, seed, h);
    }
  }
  /**
   * A body turned round a point: rings of [y, radius, kind of the part above it], from the foot up. Few sides are flat, many
   * round. egg: how far one side is drawn out, toward turn (radians).
   */
  loft(x, z, rings, sides, seed, { turn = 0, egg = 0 } = {}) {
    const round = sides > 12, foot = rings[0][0], most = Math.max(...rings.map((r) => r[1])), top = rings.at(-1)[0] - foot, out = (a) => 1 + egg * Math.max(0, Math.cos(a - turn)) ** 3;
    for (let k = 1; k < rings.length; k++) {
      const [y0, r0, kind] = rings[k - 1], [y1, r1] = rings[k], rise = y1 - y0, slope = hyp(rise, r0 - r1) || 1;
      if (!kind) continue;
      for (let i = 0; i < sides; i++) {
        const a0 = turn + ((i - 0.5) / sides) * 2 * Math.PI, a1 = turn + ((i + 0.5) / sides) * 2 * Math.PI, normal = (a) => [(Math.cos(a) * rise) / slope, (r0 - r1) / slope, (Math.sin(a) * rise) / slope], n = round ? [normal(a0), normal(a1), normal(a1), normal(a0)] : normal((a0 + a1) / 2);
        this.quad([[a0, r0, y0], [a1, r0, y0], [a1, r1, y1], [a0, r1, y1]].map(([a, r, y]) => [x + Math.cos(a) * r * out(a), y, z + Math.sin(a) * r * out(a), (a - turn) * most, y - foot]), n, rise ? kind : kind + ROOF, seed, top);
      }
    }
  }
  arrays() { return { sphere: sphereOf(this.p), position: Float32Array.from(this.p), normal: Int8Array.from(this.n), wall: Float32Array.from(this.w), top: Float32Array.from(this.t), index: Uint32Array.from(this.i), solids: this.solids }; }
}

/** What encloses these corners: [x, y, z, radius]. In the worker: three needs seven milliseconds for the houses of Kennedy. */
export function sphereOf(p) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) { const c = i % 3; if (p[i] < lo[c]) lo[c] = p[i]; if (p[i] > hi[c]) hi[c] = p[i]; }
  const [x, y, z] = lo.map((v, c) => (v + hi[c]) / 2);
  let far = 0;
  for (let i = 0; i < p.length; i += 3) far = Math.max(far, (p[i] - x) ** 2 + (p[i + 1] - y) ** 2 + (p[i + 2] - z) ** 2);
  return Float32Array.of(x, y, z, Math.sqrt(far) + 0.01);
}
