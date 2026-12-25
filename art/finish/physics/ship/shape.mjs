/**
 * The shapes the ship is made of. Metres in the axes of the flight deck: x to starboard, y up from the deck, z aft.
 * One Shape a level of detail (0 near, 1 middle, 2 far); ship.mjs fills it, bake.mjs lights it and writes the file.
 *
 *   s.ink('#8a9296', { kind, rough, metal, wear })   what the next faces are made of
 *   s.at([x, y, z], { yaw, pitch, roll }, () => { ... })   a frame inside the present one, degrees
 *   s.part(n, () => { ... })   turned by the game: see PART in lib/fly/finish/physics/ship/plan.js
 */
import earcut from 'earcut';
import { KIND } from '../../../../lib/fly/finish/physics/ship/plan.js';

export const RAD = Math.PI / 180;
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const colour = (hex) => [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255));

const STEEL_TILE = 12; // m the sheet of painted steel covers (sheets.mjs)

export class Shape {
  constructor(lod) {
    this.lod = lod;
    this.P = []; this.N = []; this.U = []; this.C = []; this.K = []; // position, normal, uv, linear rgb, [kind, part, rough, metal, wear]
    this.I = [];
    this.lines = []; // { a, b, r, rgb, part }: wire, rail and aerial, drawn as ribbons
    this.lamps = []; // { p, rgb, power, size, kind }: lights one sees
    this.floods = []; // { p, to, cone, power, group }: lights that light something
    this.frame = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]];
    this.now = { rgb: [0.2, 0.2, 0.2], kind: KIND.steel, rough: 0.6, metal: 0, wear: 0.5 };
    this.turning = 0;
  }

  ink(hex, more = {}) { this.now = { rgb: typeof hex === 'string' ? colour(hex) : hex, kind: KIND.steel, rough: 0.6, metal: 0, wear: 0.5, ...more }; return this; }
  part(n, fn) { const old = this.turning; this.turning = n; fn(); this.turning = old; return this; }
  at([x, y, z], { yaw = 0, pitch = 0, roll = 0 } = {}, fn) {
    const old = this.frame, [cy, sy, cp, sp, cr, sr] = [yaw, pitch, roll].flatMap((v) => [Math.cos(v * RAD), Math.sin(v * RAD)]);
    // yaw clockwise seen from above, pitch lifts the end that looks forward (-z), roll lowers the right side.
    const turn = ([X, Y, Z]) => { let [a, b, c] = [X * cr + Y * sr, -X * sr + Y * cr, Z]; [b, c] = [b * cp - c * sp, b * sp + c * cp]; return [a * cy - c * sy, b, a * sy + c * cy]; };
    const out = (v) => add(add(add([0, 0, 0], old[0], v[0]), old[1], v[1]), old[2], v[2]);
    this.frame = [out(turn([1, 0, 0])), out(turn([0, 1, 0])), out(turn([0, 0, 1])), add(out([x, y, z]), old[3])];
    fn(this);
    this.frame = old;
    return this;
  }
  world(p) { const f = this.frame; return add(add(add(f[3], f[0], p[0]), f[1], p[1]), f[2], p[2]); }
  turned(n) { const f = this.frame; return unit(add(add(add([0, 0, 0], f[0], n[0]), f[1], n[1]), f[2], n[2])); }

  vertex(p, n, uv) {
    const q = this.world(p), m = this.turned(n), { rgb, kind, rough, metal, wear } = this.now;
    this.P.push(...q); this.N.push(...m); this.C.push(...rgb); this.K.push(kind, this.turning, rough, metal, wear);
    this.U.push(...(uv ?? this.steel(q, m)));
    return this.P.length / 3 - 1;
  }
  /** Where a point lies on the sheet of steel: metres along the wall and down it. */
  steel(q, m) {
    if (Math.abs(m[1]) > 0.75) return [q[0] / STEEL_TILE, q[2] / STEEL_TILE];
    return Math.abs(m[0]) > Math.abs(m[2]) ? [(q[2] + 0.37 * q[0]) / STEEL_TILE, -q[1] / STEEL_TILE] : [(q[0] + 0.37 * q[2]) / STEEL_TILE, -q[1] / STEEL_TILE];
  }
  /** A flat polygon, counter-clockwise seen from outside. */
  face(pts, uv) {
    const n = unit(pts.length === 3 ? cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])) : cross(sub(pts[2], pts[0]), sub(pts[3], pts[1])));
    const ids = pts.map((p, i) => this.vertex(p, n, uv?.[i]));
    for (let i = 1; i + 1 < ids.length; i++) this.I.push(ids[0], ids[i], ids[i + 1]);
    return this;
  }
  /** A flat four-sided face in pieces of about `cell` metres, so that baked light has somewhere to lie. */
  quad(a, b, c, d, cell = this.cell) {
    const nu = Math.max(1, Math.ceil(Math.max(len(sub(b, a)), len(sub(c, d))) / cell)), nv = Math.max(1, Math.ceil(Math.max(len(sub(d, a)), len(sub(c, b))) / cell));
    const n = unit(cross(sub(c, a), sub(d, b))), ids = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) ids.push(this.vertex(mix(mix(a, b, i / nu), mix(d, c, i / nu), j / nv), n));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = j * (nu + 1) + i; this.I.push(o + ids[0], o + 1 + ids[0], o + nu + 2 + ids[0], o + ids[0], o + nu + 2 + ids[0], o + nu + 1 + ids[0]); }
    return this;
  }
  get cell() { return [3, 9, 60][this.lod]; }

  /** Between two corners. off: faces left out, of 'l r b t f a' (left right bottom top forward aft). taper: the top is smaller, [each side, forward, aft]. */
  box([x0, y0, z0], [x1, y1, z1], { off = '', taper = [0, 0, 0], cell } = {}) {
    const [tx, tf, ta] = taper, lo = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], hi = [[x0 + tx, y1, z0 + tf], [x1 - tx, y1, z0 + tf], [x1 - tx, y1, z1 - ta], [x0 + tx, y1, z1 - ta]];
    const q = (name, ...p) => { if (!off.includes(name)) this.quad(...p, cell); };
    q('f', lo[1], lo[0], hi[0], hi[1]); q('r', lo[2], lo[1], hi[1], hi[2]); q('a', lo[3], lo[2], hi[2], hi[3]); q('l', lo[0], lo[3], hi[3], hi[0]);
    q('t', hi[3], hi[2], hi[1], hi[0]); q('b', lo[0], lo[1], lo[2], lo[3]);
    return this;
  }
  /** A block of size [w, h, l] standing on the middle of its foot. */
  block(x, y, z, w, h, l, more) { return this.box([x - w / 2, y, z - l / 2], [x + w / 2, y + h, z + l / 2], more); }

  /** A horizontal outline [x, z], clockwise seen from above, pulled up from y0 to y1. top: an outline of as many points for the upper edge. */
  prism(ring, y0, y1, { top = ring, off = '', cell } = {}) {
    const n = ring.length;
    if (!off.includes('s')) for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad([ring[i][0], y0, ring[i][1]], [top[i][0], y1, top[i][1]], [top[j][0], y1, top[j][1]], [ring[j][0], y0, ring[j][1]], cell); }
    if (!off.includes('t')) this.plate(top, y1, 1);
    if (!off.includes('b')) this.plate(ring, y0, -1);
    return this;
  }
  /** A flat plate of any outline, clockwise seen from above; holes are outlines too. */
  plate(ring, y, up = 1, holes = [], uv) {
    const all = [ring, ...holes], flat = all.flat(), first = []; let n = 0; for (const h of all) { if (n) first.push(n); n += h.length; }
    const ids = flat.map(([x, z]) => this.vertex([x, y, z], [0, up, 0], uv?.(x, z))), tri = earcut(flat.flat(), first);
    for (let i = 0; i < tri.length; i += 3) {
      const [a, b, c] = [flat[tri[i]], flat[tri[i + 1]], flat[tri[i + 2]]], s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (s * up < 0) this.I.push(ids[tri[i]], ids[tri[i + 1]], ids[tri[i + 2]]); else this.I.push(ids[tri[i]], ids[tri[i + 2]], ids[tri[i + 1]]);
    }
    return this;
  }
  /** Rows of points joined to a smooth skin; seen from outside the points of a row run to the right and the rows upward. crease: degrees above which an edge stays sharp. */
  skin(rows, { closed = false, crease = 40 } = {}) {
    const R = rows.length, C = rows[0].length, faces = [];
    for (let r = 0; r + 1 < R; r++) for (let c = 0; c + (closed ? 0 : 1) < C; c++) {
      const d = (c + 1) % C, q = [rows[r][c], rows[r][d], rows[r + 1][d], rows[r + 1][c]], n = cross(sub(q[2], q[0]), sub(q[3], q[1]));
      faces.push({ r, c, d, q, n: unit(n), area: len(n) });
    }
    const at = (r, c) => faces[r * (closed ? C : C - 1) + c], limit = Math.cos(crease * RAD), width = closed ? C : C - 1;
    for (const f of faces) {
      if (f.area < 1e-6) continue;
      const ids = [[f.r, f.c], [f.r, f.d], [f.r + 1, f.d], [f.r + 1, f.c]].map(([r, c], i) => {
        let n = [0, 0, 0];
        for (const fr of [r - 1, r]) for (const fc of [c - 1, c]) {
          const w = closed ? (fc + C) % C : fc;
          if (fr < 0 || fr >= R - 1 || w < 0 || w >= width) continue;
          const o = at(fr, w); if (o.area > 1e-6 && dot(o.n, f.n) > limit) n = add(n, o.n, o.area);
        }
        return this.vertex(f.q[i], unit(n));
      });
      this.I.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
    }
    return this;
  }
  /** A round body along y: [[radius, height], ...] from the foot up. */
  lathe(x, z, profile, n = [16, 8, 5][this.lod], crease = 40) {
    return this.skin(profile.map(([r, y]) => Array.from({ length: n }, (_, i) => { const t = (-i / n) * 2 * Math.PI; return [x + r * Math.cos(t), y, z + r * Math.sin(t)]; })), { closed: true, crease });
  }
  cylinder(x, z, r, y0, y1, n) { return this.lathe(x, z, [[0, y0], [r, y0], [r, y1], [0, y1]], n); }
  ball(x, y, z, r, n = [14, 8, 5][this.lod]) { const k = Math.max(4, Math.round(n / 2)); return this.lathe(x, z, Array.from({ length: k + 1 }, (_, i) => { const t = (i / k - 0.5) * Math.PI; return [Math.max(0, r * Math.cos(t)), y + r * Math.sin(t)]; }), n, 80); }
  /** A round bar from a to b. */
  bar(a, b, r, n = [6, 4, 3][this.lod]) {
    const d = unit(sub(b, a)), u = unit(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(d, u);
    const rings = [a, b].map((p) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * Math.PI; return add(add(p, u, r * Math.cos(t)), v, r * Math.sin(t)); }));
    if (r > 0.15 && this.lod < 2) this.face([...rings[0]].reverse()).face(rings[1]);
    return this.skin(rings, { closed: true, crease: 95 });
  }

  // --- thin things and lamps -----------------------------------------------
  line(a, b, r, hex = '#7d8488') { this.lines.push({ a: this.world(a), b: this.world(b), r, rgb: colour(hex), part: this.turning }); return this; }
  /** A railing along points: posts every `every` metres and rows of rail up to `high`. */
  rail(points, { high = 1.05, rows = 3, every = 2.2, r = 0.022, hex } = {}) {
    if (this.lod > 1) return this;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], n = Math.max(1, Math.round(len(sub(b, a)) / every)), up = (p, h) => [p[0], p[1] + h, p[2]];
      for (let k = 1; k <= rows; k++) this.line(up(a, (high * k) / rows), up(b, (high * k) / rows), r, hex);
      for (let k = 0; k <= n; k++) { const p = mix(a, b, k / n); this.line(p, up(p, high), r * 1.3, hex); }
    }
    return this;
  }
  lamp(p, hex, power, { size = 0.14, kind = 0 } = {}) { this.lamps.push({ p: this.world(p), rgb: colour(hex), power, size, kind, part: this.turning }); return this; }
  flood(p, to, { cone = 50, power = 1, group = 0 } = {}) { this.floods.push({ p: this.world(p), d: unit(sub(this.world(to), this.world(p))), cos: Math.cos((cone / 2) * RAD), power, group }); return this; }
}

/** The outline moved inwards by d metres (outwards when negative); clockwise seen from above (x right, z down the page). */
export function inset(ring, d) {
  const n = ring.length;
  return ring.map((p, i) => {
    const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], e = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [-(v[1] - u[1]) / l, (v[0] - u[0]) / l]; };
    const n1 = e(a, p), n2 = e(p, b), w = Math.max(0.25, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [p[0] + ((n1[0] + n2[0]) * d) / w, p[1] + ((n1[1] + n2[1]) * d) / w];
  });
}
/** Corners rounded off by r metres in n steps, where the outline turns by more than 12 degrees. */
export function rounded(ring, r, n = 4) {
  return ring.flatMap((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), cos = (u[0] * v[0] + u[1] * v[1]) / (lu * lv);
    if (cos < -0.978) return [p];
    const t = Math.min(r / Math.tan(Math.acos(clamp(cos, -1, 1)) / 2), lu * 0.45, lv * 0.45), s = [p[0] + (u[0] / lu) * t, p[1] + (u[1] / lu) * t], e = [p[0] + (v[0] / lv) * t, p[1] + (v[1] / lv) * t];
    return Array.from({ length: n + 1 }, (_, k) => { const q = k / n; return [0, 1].map((c) => (1 - q) ** 2 * s[c] + 2 * q * (1 - q) * p[c] + q * q * e[c]); });
  });
}
/** x of an outline at z, on its port (-1) or starboard (1) side. */
export function edgeAt(ring, z, side) {
  let best = -Infinity;
  for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; if ((a[1] - z) * (b[1] - z) <= 0 && a[1] !== b[1]) best = Math.max(best, side * (a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]))); }
  return side * best;
}
