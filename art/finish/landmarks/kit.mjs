import earcut from 'earcut';
import { FACADES } from '../../../lib/fly/finish/landmarks/surfaces.js';

/**
 * The shapes of landmarks. True metres from the landmark's own point: x east,
 * y up, z south. A landmark file fills a Kit once per level of detail
 * (0 near, 1 middle, 2 the horizon); bake.mjs turns that into a file.
 *
 * Surfaces: k.use({ sheet, tint, metal }) for stone, steel and roofs, read in
 * metres; k.use({ facade, tint, seed, storey }) for walls with windows, read in
 * bays and storeys, whole from corner to corner. lit (floodlight group) and crown (crown group): light it has anyway,
 * glow: its own; each a number, or [amount, height, metres in which it falls to a third above that height].
 */
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const RAD = Math.PI / 180;
/** Compass bearing to a horizontal direction. */
export const heading = (deg) => [Math.sin(deg * RAD), 0, -Math.cos(deg * RAD)];

/** Horizontal rings: lists of [x, z], counter-clockwise seen from above (north up). */
export const ringArea = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + (q[0] - p[0]) * (q[1] + p[1]); }, 0) / 2;
export const ccw = (r) => (ringArea(r) < 0 ? r.slice().reverse() : r);
export const rect = (w, d, yaw = 0, cx = 0, cz = 0) => turn([[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]], yaw, cx, cz);
export const circle = (r, n = 32, cx = 0, cz = 0) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cz - r * Math.sin((i / n) * 2 * Math.PI)]);
/** Turns a ring clockwise by a bearing and moves it. */
export function turn(ring, yaw, cx = 0, cz = 0) {
  const c = Math.cos(yaw * RAD), s = Math.sin(yaw * RAD);
  return ring.map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c]);
}
/** Moves every edge of a ring inwards (outwards if negative). */
export function inset(ring, d) {
  const n = ring.length;
  return ring.map((p, i) => {
    const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n];
    const e = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[1] - u[1]) / l, -(v[0] - u[0]) / l]; }; // inward for ccw
    const n1 = e(a, p), n2 = e(p, b), w = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    return [p[0] + ((n1[0] + n2[0]) * d) / Math.max(w, 0.2), p[1] + ((n1[1] + n2[1]) * d) / Math.max(w, 0.2)];
  });
}

/** Bay and storey of a facade, where a recipe does not say its own. */
const sizeOf = (name) => { const f = FACADES.find((q) => q.name === name); return f && { bay: f.bay, storey: f.storey }; };
const srgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export class Kit {
  constructor(lod) {
    this.lod = lod;
    this.P = []; this.N = []; this.U = []; this.C = []; this.S = []; this.W = []; // per vertex: position, normal, uv, tint, surface number, [storeys, bay, storey, kind]
    this.I = [];
    this.surfaces = [];
    this.lamps = []; // floodlights: see bake.mjs
    this.points = []; // lamps one sees: { p, color, power, kind }
    this.wires = []; // { a, b, r, sag }
    this.solids = []; // names of collision parts, by triangle range
    this.hidden = []; // collision parts that are not drawn: { name, P, I }
    this.frame = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]];
    this.current = null;
  }

  // --- placing -----------------------------------------------------------
  /** Runs fn in a frame moved to [x, y, z] and turned clockwise by `yaw` degrees. */
  at([x, y, z], yaw, fn, mirror = false) {
    const old = this.frame, c = Math.cos(yaw * RAD), s = Math.sin(yaw * RAD);
    const map = (v) => add(add(add([0, 0, 0], old[0], v[0]), old[1], v[1]), old[2], v[2]);
    this.frame = [map(mirror ? [-c, 0, -s] : [c, 0, s]), map([0, 1, 0]), map([-s, 0, c]), add(map([x, y, z]), old[3])];
    this.mirrored = mirror ? !this.mirrored : this.mirrored;
    fn(this);
    if (mirror) this.mirrored = !this.mirrored;
    this.frame = old;
  }
  /** Runs fn at another scale about the frame's origin; its floodlights give the same light on what is nearer now. */
  scaled(s, fn) {
    const old = this.frame, first = this.lamps.length; this.frame = [...old.slice(0, 3).map((v) => v.map((q) => q * s)), old[3]];
    fn(this);
    this.frame = old; for (const l of this.lamps.slice(first)) l.power *= s * s;
  }
  world(p) { const f = this.frame; return add(add(add(f[3], f[0], p[0]), f[1], p[1]), f[2], p[2]); }
  turned(n) { const f = this.frame; return add(add(add([0, 0, 0], f[0], n[0]), f[1], n[1]), f[2], n[2]); }
  use(surface) {
    const key = JSON.stringify(surface);
    let i = this.surfaces.findIndex((s) => s.key === key);
    if (i < 0) i = this.surfaces.push({ ...sizeOf(surface.facade), ...surface, key, rgb: srgb(surface.tint ?? '#bcbcbc') }) - 1;
    this.current = i;
    return this;
  }
  get surface() { return this.surfaces[this.current]; }
  /** Triangles emitted by fn belong to one collision solid. */
  solid(name, fn) { const first = this.I.length; fn(this); if (this.I.length > first) this.solids.push({ name, first, last: this.I.length }); return this; }
  /** What fn makes is hit and not drawn. */
  unseen(name, fn) {
    const k = new Kit(this.lod).use({ sheet: 'plain' });
    Object.assign(k, { frame: this.frame, mirrored: this.mirrored });
    fn(k);
    this.hidden.push({ name, P: k.P, I: k.I });
    return this;
  }

  // --- raw ---------------------------------------------------------------
  vertex(p, n, uv, wall) {
    const q = this.world(p), m = unit(this.turned(n));
    this.P.push(...q); this.N.push(...m); this.C.push(...this.surface.rgb); this.S.push(this.current);
    this.U.push(...uv); this.W.push(...(wall ?? [0, 0, 0, 0]));
    return this.P.length / 3 - 1;
  }
  tri(a, b, c) { if (this.mirrored) this.I.push(a, c, b); else this.I.push(a, b, c); }
  /** Texture coordinates of a sheet: metres along the wall and up, or the plan on flat surfaces. */
  metres(p, n) {
    const q = this.world(p), m = unit(this.turned(n)), s = this.surface.size ?? 8;
    if (Math.abs(m[1]) > 0.72) return [q[0] / s, q[2] / s];
    const h = Math.hypot(m[0], m[2]);
    return [(q[0] * m[2] - q[2] * m[0]) / h / s, q[1] / s];
  }
  /** A flat polygon of points in order, counter-clockwise seen from outside. */
  face(pts, uvs, n) {
    n ??= unit(cross(sub(pts[1], pts[0]), sub(pts[pts.length - 1], pts[0])));
    let uv = pts.map((p, i) => uvs?.[i] ?? this.metres(p, n));
    if (!this.surface.facade) { const o = uv[0].map(Math.floor); uv = uv.map((q) => [q[0] - o[0], q[1] - o[1]]); } // sheets repeat: stay near zero on a long bridge
    const ids = pts.map((p, i) => this.vertex(p, n, uv[i]));
    for (let i = 1; i + 1 < ids.length; i++) this.tri(ids[0], ids[i], ids[i + 1]);
    return this;
  }
  /** A grid of points [rows][columns] with smooth normals; `closed` joins the last column to the first. */
  sheet(rows, { uv, normal, flip = false } = {}) {
    const R = rows.length, C = rows[0].length;
    const ids = rows.map((row, r) => row.map((p, c) => {
      const same = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) < 1e-5;
      const ring = same(row[0], row[C - 1]) && C > 3;
      const l = c > 0 ? row[c - 1] : ring ? row[C - 2] : p, q = c < C - 1 ? row[c + 1] : ring ? row[1] : p;
      const dn = r > 0 ? rows[r - 1][c] : p, up = r < R - 1 ? rows[r + 1][c] : p;
      let n = normal ? normal(p, r, c) : unit(cross(sub(q, l), sub(up, dn)));
      if (!Number.isFinite(n[0]) || len(n) < 0.5) n = [0, 1, 0];
      if (flip && !normal) n = n.map((v) => -v);
      return this.vertex(p, n, uv ? uv(p, r, c) : this.metres(p, n));
    }));
    for (let r = 0; r + 1 < R; r++) for (let c = 0; c + 1 < C; c++) {
      const [a, b, d, e] = [ids[r][c], ids[r][c + 1], ids[r + 1][c + 1], ids[r + 1][c]];
      if (flip) { this.tri(a, d, b); this.tri(a, e, d); } else { this.tri(a, b, d); this.tri(a, d, e); }
    }
    return this;
  }

  /** Walls that end at the ground go on `deep` metres below it, for ground that slopes: under every open edge at the foot. */
  skirt(deep) {
    const edges = new Map(), at = (v) => this.P.slice(v * 3, v * 3 + 3), key = (v) => at(v).map((q) => Math.round(q * 50)).join();
    for (let i = 0; i < this.I.length; i += 3) for (let e = 0; e < 3; e++) { const a = this.I[i + e], b = this.I[i + ((e + 1) % 3)], ka = key(a), kb = key(b); if (!edges.delete(`${kb}|${ka}`)) edges.set(`${ka}|${kb}`, [a, b]); }
    for (const [a, b] of edges.values()) {
      const p = at(a), q = at(b), n = this.N.slice(a * 3, a * 3 + 3); if (p[1] > 0.6 || Math.abs(p[1] - q[1]) > 0.3 || Math.abs(n[1]) > 0.5 || Math.hypot(p[0] - q[0], p[2] - q[2]) < 0.3) continue;
      this.use({ sheet: 'concrete', tint: `#${this.C.slice(a * 3, a * 3 + 3).map((c) => Math.round(c * 0.8).toString(16).padStart(2, '0')).join('')}` }).face([[p[0], p[1] - deep, p[2]], [q[0], q[1] - deep, q[2]], q, p], null, n);
    }
    return this;
  }

  // --- buildings ---------------------------------------------------------
  /** One upright wall from a to b ([x, z]), its outside on the right hand of a -> b seen from above turned out, whole bays and storeys. */
  wall(a, b, y0, y1, { rows = 1, cols = 1, storeys, bays, raised } = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.02 || y1 - y0 < 0.02) return this;
    const n = [-(b[1] - a[1]) / L, 0, (b[0] - a[0]) / L], s = this.surface;
    if (!s.facade) {
      const at = (c, r) => [a[0] + ((b[0] - a[0]) * c) / cols, y0 + ((y1 - y0) * r) / rows, a[1] + ((b[1] - a[1]) * c) / cols];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) this.face([at(c, r), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1)], null, n);
      return this;
    }
    const st = storeys ?? Math.max(1, Math.round((y1 - y0) / s.storey)), bay = bays ?? Math.max(1, Math.round(L / s.bay));
    const w = [st, L / bay, (y1 - y0) / st, (raised ?? s.raised) ? 2 : 1], at = (c, r) => this.vertex([a[0] + ((b[0] - a[0]) * c) / cols, y0 + ((y1 - y0) * r) / rows, a[1] + ((b[1] - a[1]) * c) / cols], n, [(bay * c) / cols, (st * r) / rows], w);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const ids = [at(c, r), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1)]; this.tri(ids[0], ids[1], ids[2]); this.tri(ids[0], ids[2], ids[3]); }
    return this;
  }
  /** The walls of a ring (counter-clockwise), corners shared out in whole bays. */
  walls(ring, y0, y1, options) { for (let i = 0; i < ring.length; i++) this.wall(ring[i], ring[(i + 1) % ring.length], y0, y1, options); return this; }
  /** A flat roof or soffit. */
  cap(ring, y, { holes = [], down = false } = {}) {
    const flat = [ring, ...holes].flat();
    const holeAt = holes.map((_, i) => ring.length + holes.slice(0, i).reduce((s, h) => s + h.length, 0));
    const t = earcut(flat.flat(), holeAt), n = [0, down ? -1 : 1, 0];
    const uv = flat.map(([x, z]) => this.metres([x, y, z], n)), o = uv[0].map(Math.floor); // sheets repeat: stay near zero
    const ids = flat.map(([x, z], i) => this.vertex([x, y, z], n, [uv[i][0] - o[0], uv[i][1] - o[1]]));
    for (let i = 0; i < t.length; i += 3) {
      const [a, b, d] = [t[i], t[i + 1], t[i + 2]].map((v) => flat[v]);
      const up = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) < 0; // counter-clockwise from above
      if (up !== down) this.tri(ids[t[i]], ids[t[i + 1]], ids[t[i + 2]]); else this.tri(ids[t[i]], ids[t[i + 2]], ids[t[i + 1]]);
    }
    return this;
  }
  /** Walls and roof. */
  prism(ring, y0, y1, { roof, ...options } = {}) {
    this.walls(ring, y0, y1, options);
    if (roof !== null) { const keep = this.current; if (roof) this.use(roof); this.cap(ring, y1); this.current = keep; }
    return this;
  }
  /** Two rings of the same length at two heights, flat faces between them. */
  taper(a, y0, b, y1, { rows = 1 } = {}) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length, at = (p, q, t) => [p[0] + (q[0] - p[0]) * t, y0 + (y1 - y0) * t, p[1] + (q[1] - p[1]) * t];
      const middle = mix(at(a[i], b[i], 0.5), at(a[j], b[j], 0.5), 0.5);
      for (let r = 0; r < rows; r++) {
        const t0 = r / rows, t1 = (r + 1) / rows;
        this.facet([at(a[i], b[i], t0), at(a[j], b[j], t0), at(a[j], b[j], t1), at(a[i], b[i], t1)], [y0, y1], { middle });
      }
    }
    return this;
  }
  /** A leaning flat face of a tower: bays counted from its middle, storeys level. [y0, y1] is the height the storeys are counted over. */
  facet(pts, [y0, y1], { middle } = {}) {
    const s = this.surface, n = unit(cross(sub(pts[1], pts[0]), sub(pts[pts.length - 1], pts[0])));
    if (pts.length === 4 && len(sub(pts[0], pts[3])) < 1e-4) return this.facet(pts.slice(0, 3), [y0, y1], { middle });
    if (pts.length > 3 && len(sub(pts[0], pts[1])) < 1e-4) return this.facet([pts[0], ...pts.slice(2)], [y0, y1], { middle });
    if (pts.length > 3 && len(sub(pts[2], pts[3])) < 1e-4) return this.facet(pts.slice(0, 3), [y0, y1], { middle });
    if (!s.facade) return this.face(pts, null, n);
    const t = unit([n[2], 0, -n[0]]), m = middle ?? pts.reduce((q, p) => add(q, p, 1 / pts.length), [0, 0, 0]);
    const st = Math.max(1, Math.round((y1 - y0) / s.storey)), h = (y1 - y0) / st, slope = Math.hypot(n[0], n[2]);
    const ids = pts.map((p) => this.vertex(p, n, [dot(sub(p, m), t) / s.bay, (p[1] - y0) / h], [st, s.bay, h / Math.max(slope, 0.3), s.raised ? 2 : 1]));
    for (let i = 1; i + 1 < ids.length; i++) this.tri(ids[0], ids[i], ids[i + 1]);
    return this;
  }

  // --- parts -------------------------------------------------------------
  /** A box with its foot at y0. */
  box(w, h, d, [x, y, z] = [0, 0, 0], { yaw = 0, bottom = false, top = true } = {}) {
    const r = rect(w, d, yaw, x, z);
    this.walls(r, y, y + h);
    if (top) this.cap(r, y + h);
    if (bottom) this.cap(r, y, { down: true });
    return this;
  }
  /** A straight member from a to b, `w` wide and `h` high; `up` is the direction of h. Ends open unless told. */
  beam(a, b, w, h = w, { up = [0, 1, 0], ends = false, sides = 'tblr' } = {}) {
    const d = unit(sub(b, a)); let s = cross(d, up);
    if (len(s) < 1e-3) s = cross(d, [1, 0, 0]);
    s = unit(s); const u = unit(cross(s, d));
    const c = (p, i, j) => add(add(p, s, (i * w) / 2), u, (j * h) / 2);
    const f = (i0, j0, i1, j1, n) => this.face([c(a, i0, j0), c(b, i0, j0), c(b, i1, j1), c(a, i1, j1)], this.along(a, b, i0, j0, i1, j1, w, h), n);
    if (sides.includes('t')) f(1, 1, -1, 1, u);
    if (sides.includes('b')) f(-1, -1, 1, -1, u.map((v) => -v));
    if (sides.includes('r')) f(1, -1, 1, 1, s);
    if (sides.includes('l')) f(-1, 1, -1, -1, s.map((v) => -v));
    if (ends) { this.face([c(b, -1, -1), c(b, -1, 1), c(b, 1, 1), c(b, 1, -1)], null, d); this.face([c(a, -1, -1), c(a, 1, -1), c(a, 1, 1), c(a, -1, 1)], null, d.map((v) => -v)); }
    return this;
  }
  along(a, b, i0, j0, i1, j1, w, h) { const s = this.surface.size ?? 8, L = len(sub(b, a)) / s, t0 = (i0 * w + j0 * h) / 2 / s, t1 = (i1 * w + j1 * h) / 2 / s, o = (a[0] * 0.37 + a[1] * 0.21 + a[2] * 0.13) / s; return [[o, t0], [o + L, t0], [o + L, t1], [o, t1]]; }
  /** A round member through points. */
  tube(path, r, { sides = 8, caps = false } = {}) {
    const radius = typeof r === 'function' ? r : () => r, s = this.surface.size ?? 8, rows = []; let l = 0, ref = null;
    for (let i = 0; i < path.length; i++) {
      const d = unit(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]));
      let u = ref ? sub(ref, d.map((v) => v * dot(ref, d))) : cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]); u = unit(u); ref = u;
      const v = cross(d, u); if (i) l += len(sub(path[i], path[i - 1]));
      rows.push(Array.from({ length: sides + 1 }, (_, c) => { const t = (c / sides) * 2 * Math.PI, n = add(u.map((q) => q * Math.cos(t)), v, Math.sin(t)); return { p: add(path[i], n, radius(i / (path.length - 1))), n, uv: [l / s, (c / sides) * 2 * Math.PI * radius(0) / s] }; }));
    }
    this.sheet(rows.map((q) => q.map((e) => e.p)), { normal: (_, a, c) => rows[a][c].n, uv: (_, a, c) => rows[a][c].uv });
    if (caps) for (const [row, flip] of [[rows[0], true], [rows[rows.length - 1], false]]) { const pts = row.slice(0, sides).map((e) => e.p); this.face(flip ? pts.reverse() : pts); }
    return this;
  }
  /** A turned body: profile of [radius, y] from the foot up, about [cx, cz]. `hard` keeps an edge between the segments. */
  lathe(profile, { sides = 32, cx = 0, cz = 0, hard = true, from = 0, to = 360 } = {}) {
    const ring = (r, y) => Array.from({ length: sides + 1 }, (_, i) => { const t = (from + ((to - from) * i) / sides) * RAD; return [cx + r * Math.cos(t), y, cz - r * Math.sin(t)]; });
    const s = this.surface.size ?? 8;
    if (!hard) return this.sheet(profile.map(([r, y]) => ring(Math.max(r, 1e-3), y)), { uv: (p, a, c) => [(c / sides) * 2 * Math.PI * Math.max(...profile.map((q) => q[0])) / s, p[1] / s] });
    for (let i = 0; i + 1 < profile.length; i++) {
      const [r0, y0] = profile[i], [r1, y1] = profile[i + 1], l = Math.hypot(r1 - r0, y1 - y0); if (l < 1e-6) continue;
      const nr = (y1 - y0) / l, ny = -(r1 - r0) / l, a = ring(Math.max(r0, 1e-3), y0), b = ring(Math.max(r1, 1e-3), y1), flat = Math.abs(ny) > 0.72;
      this.sheet([a, b], { normal: (_, __, c) => { const t = (from + ((to - from) * c) / sides) * RAD; return [nr * Math.cos(t), ny, -nr * Math.sin(t)]; }, uv: flat ? (p) => [p[0] / s, p[2] / s] : (p, row, c) => [(c / sides) * 2 * Math.PI * Math.max(r0, r1) / s, (y0 + (row ? l * Math.sign(nr || 1) : 0)) / s] });
    }
    return this;
  }
  /**
   * A plate cut from an outline with holes, `t` thick, standing in the plane of `right` and up.
   * outline, holes: [[across, height]...], counter-clockwise seen from the front. Front faces cross(right, up).
   */
  plate(outline, holes, t, { origin = [0, 0, 0], right = [1, 0, 0], back = true, rim = true, holeSurface, smoothHoles = false } = {}) {
    const up = [0, 1, 0], out = unit(cross(right, up)), at = ([x, y], d) => add(add(add(origin, right, x), up, y), out, d);
    const all = [outline, ...holes], flat = all.flat(), holeAt = holes.map((_, i) => outline.length + holes.slice(0, i).reduce((s, h) => s + h.length, 0));
    const tris = earcut(flat.flat(), holeAt);
    for (const side of back ? [1, -1] : [1]) {
      const n = out.map((v) => v * side), ids = flat.map((p) => { const q = at(p, (side * t) / 2); return this.vertex(q, n, this.metres(q, n)); });
      for (let i = 0; i < tris.length; i += 3) {
        const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]], area = (flat[b][0] - flat[a][0]) * (flat[c][1] - flat[a][1]) - (flat[b][1] - flat[a][1]) * (flat[c][0] - flat[a][0]);
        if ((area > 0) === (side > 0)) this.tri(ids[a], ids[b], ids[c]); else this.tri(ids[a], ids[c], ids[b]);
      }
    }
    const strip = (ring, inner) => {
      const r2 = ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 === !inner ? ring : ring.slice().reverse();
      const N = r2.length, en = r2.map((p, i) => { const q = r2[(i + 1) % N], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
      let run = 0;
      for (let i = 0; i < N; i++) {
        const p = r2[i], q = r2[(i + 1) % N], l = Math.hypot(q[0] - p[0], q[1] - p[1]), s = this.surface.size ?? 8, prev = en[(i + N - 1) % N], next = en[(i + 1) % N];
        const blend = (u, v) => (smoothHoles && u[0] * v[0] + u[1] * v[1] > 0.8 ? [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2] : u), n3 = (e) => unit(add(right.map((v) => v * e[0]), up, e[1]));
        const a = n3(blend(en[i], prev)), b = n3(blend(en[i], next)), uv = [[0, run / s], [0, (run + l) / s], [t / s, (run + l) / s], [t / s, run / s]]; run += l;
        const ids = [this.vertex(at(p, t / 2), a, uv[0]), this.vertex(at(q, t / 2), b, uv[1]), this.vertex(at(q, -t / 2), b, uv[2]), this.vertex(at(p, -t / 2), a, uv[3])];
        this.tri(ids[0], ids[3], ids[2]); this.tri(ids[0], ids[2], ids[1]);
      }
    };
    if (rim) strip(outline, false);
    const keep = this.current; if (holeSurface) this.use(holeSurface);
    for (const h of holes) strip(h, true);
    this.current = keep;
    return this;
  }
  /** A cross-section [[across, up]...] (counter-clockwise looking along the path) carried along points; each point may bring its own right hand. */
  sweep(section, path, { closed = true, caps = false, rights, smooth = false } = {}) {
    const s = this.surface.size ?? 8, L = [0]; for (let i = 1; i < path.length; i++) L.push(L[i - 1] + len(sub(path[i], path[i - 1])));
    const frames = path.map((p, i) => { const d = unit(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])), r = rights?.[i] ?? unit(cross(d, [0, 1, 0])); return { p, r, u: unit(cross(r, d)), d }; });
    const at = (f, q) => add(add(f.p, f.r, q[0]), f.u, q[1]), M = section.length; let run = 0;
    for (let j = 0; j < (closed ? M : M - 1); j++) {
      const a = section[j], b = section[(j + 1) % M], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue;
      const e = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], uv0 = run / s, uv1 = (run + l) / s; run += l;
      for (let i = 0; i + 1 < path.length; i++) {
        const f = frames[i], g = frames[i + 1], n = (q) => unit(add(q.r.map((v) => v * e[0]), q.u, e[1])), flat = unit(cross(sub(at(f, b), at(f, a)), sub(at(g, a), at(f, a))));
        const side = dot(flat, n(f)) < 0 ? -1 : 1, nf = smooth ? n(f) : flat.map((v) => v * side), ng = smooth ? n(g) : nf;
        const ids = [this.vertex(at(f, a), nf, [L[i] / s, uv0]), this.vertex(at(g, a), ng, [L[i + 1] / s, uv0]), this.vertex(at(g, b), ng, [L[i + 1] / s, uv1]), this.vertex(at(f, b), nf, [L[i] / s, uv1])];
        if (side > 0) { this.tri(ids[0], ids[2], ids[1]); this.tri(ids[0], ids[3], ids[2]); } else { this.tri(ids[0], ids[1], ids[2]); this.tri(ids[0], ids[2], ids[3]); }
      }
    }
    if (caps) for (const [f, flip] of [[frames[0], true], [frames[frames.length - 1], false]]) {
      const t = earcut(section.flat()), n = f.d.map((v) => (flip ? -v : v)), ids = section.map((q) => { const p = at(f, q); return this.vertex(p, n, this.metres(p, n)); });
      for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i], t[i + 1], t[i + 2]], g = cross(sub(at(f, section[b]), at(f, section[a])), sub(at(f, section[c]), at(f, section[a]))); if (dot(g, n) > 0) this.tri(ids[a], ids[b], ids[c]); else this.tri(ids[a], ids[c], ids[b]); }
    }
    return this;
  }

  // --- light -------------------------------------------------------------
  /** A floodlight for the bake. group 0 flood, 1 crown, 2 accent. aim: a point; angle: half angle in degrees; power: light at 10 m, square on. */
  lamp(p, aim, { group = 0, angle = 40, power = 1, size = 0.6 } = {}) { this.lamps.push({ p: this.world(p), d: unit(sub(this.world(aim), this.world(p))), group, cos: Math.cos(angle * RAD), power, size }); return this; }
  /** A lamp one sees. kind: 0 steady, 1 red beacon, 2 white flash, 3 sparkle. power: brightness as a share of a street lamp. */
  point(p, color, { power = 1, kind = 0, group = 0, size = 0.35 } = {}) { this.points.push({ p: this.world(p), color, power, kind, group, size }); return this; }
  /** A cable, hanger or stay from a to b. */
  wire(a, b, radius, tint = '#4a4a48') { this.wires.push({ a: this.world(a), b: this.world(b), r: radius, rgb: srgb(tint) }); return this; }
  cable(path, radius, tint) { for (let i = 0; i + 1 < path.length; i++) this.wire(path[i], path[i + 1], radius, tint); return this; }
}
