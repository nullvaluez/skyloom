import { FINE, STRIDE } from './kinds.js';

/**
 * Builds towers and what stands under them, worker side and pure. Lengths in
 * metres; x along the building, y up, z to its right hand when one looks along
 * x; frames nest (at). Every face says what it is made of with a pen:
 *   { surf, a, b, rgb, rgb2, glow, flood, near, paint, lies }   kinds.js
 * glow: light of its own; flood: what the lamps at its foot throw on it, 0..1, or [at the foot, at the top]; near: seen from close by only;
 * paint(x, z) -> rgb: the colour of a corner by its place, metres east and south of the site; lies: every corner on the ground under it, for walls of a ruin; 'foot': only those below the floor, for a platform that stands level.
 */
const PI2 = Math.PI * 2, clampI = (v) => Math.max(-32767, Math.min(32767, Math.round(v * FINE)));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));

export class Mason {
  constructor() { Object.assign(this, { n: 0, v: [], mass: [], fine: [], frame: [1, 0, 0, 0, 0, 1], list: [], top: 0 }); this.base = { surf: 2, a: 0, b: 0, rgb: [200, 200, 200], rgb2: [230, 228, 220], glow: 0, flood: 0, near: false }; }
  /** From now on: a building at x, z of the map (scene units from the store's base), its long side turned by `turn`, its dice and how far its plan reaches. */
  site(x, z, turn, seed, reach) { this.place = [x, z]; this.seed = seed & 255; this.reach = reach; this.frame = [Math.cos(turn), Math.sin(turn), 0, 0, 0, 1]; this.top = 0; }
  /** Runs fn in a frame moved to x, y, z and turned about it, at another size. */
  at([x, y, z], turn, fn, size = 1) { const old = this.frame, [c, s, ox, oy, oz, k] = old, a = Math.cos(turn), b = Math.sin(turn); this.frame = [c * a - s * b, s * a + c * b, ox + (x * c - z * s) * k, oy + y * k, oz + (x * s + z * c) * k, k * size]; fn(); this.frame = old; }
  _put(p, m, u, v, L, H, q, share) {
    const [c, s, ox, oy, oz, k] = this.frame, y = oy + p[1] * k; if (y > this.top) this.top = y;
    this.v.push(ox + (p[0] * c - p[2] * s) * k, y, oz + (p[0] * s + p[2] * c) * k, m[0] * c - m[2] * s, m[1], m[0] * s + m[2] * c, u, v, L, H, q, share);
    return this.n++;
  }
  /** A field of points [row][column] seen from outside with the rows going up and the columns to the right; normals may be told, else each is that of its neighbours. uv: metres. */
  grid(rows, pen, { uv, normal, L = 0, H = 0 } = {}) {
    const q = { ...this.base, ...pen }, R = rows.length, C = rows[0].length, out = q.near ? this.fine : this.mass, f = Array.isArray(q.flood) ? q.flood : [q.flood, q.flood], ids = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const p = rows[r][c], m = normal ? normal(r, c) : unit(cross(sub(rows[r][Math.min(C - 1, c + 1)], rows[r][Math.max(0, c - 1)]), sub(rows[Math.min(R - 1, r + 1)][c], rows[Math.max(0, r - 1)][c]))), [u, v] = uv(r, c);
      ids.push(this._put(p, m, u, v, L, H, q, f[0] + ((f[1] - f[0]) * r) / Math.max(1, R - 1)));
    }
    for (let r = 0; r + 1 < R; r++) for (let c = 0; c + 1 < C; c++) { const i = r * C + c; out.push(ids[i], ids[i + 1], ids[i + 1 + C], ids[i], ids[i + 1 + C], ids[i + C]); }
  }
  /** One flat face, its corners counter-clockwise as one looks at it, the first two at its foot. */
  face(pts, pen, uvs, L = 0, H = 0) {
    const m = unit(cross(sub(pts[1], pts[0]), sub(pts.at(-1), pts[0]))), q = { ...this.base, ...pen }, out = q.near ? this.fine : this.mass, f = Array.isArray(q.flood) ? q.flood : [q.flood, q.flood], low = Math.min(...pts.map((p) => p[1])), high = Math.max(...pts.map((p) => p[1]));
    const ids = pts.map((p, i) => this._put(p, m, uvs[i][0], uvs[i][1], L, H, q, f[0] + ((f[1] - f[0]) * (p[1] - low)) / Math.max(0.01, high - low))); for (let i = 1; i + 1 < ids.length; i++) out.push(ids[0], ids[i], ids[i + 1]);
  }
  /** Triangles over shared points [x, y, z], their first side to whoever stands above them. */
  soup(pts, tris, pen) {
    const q = { ...this.base, ...pen }, out = q.near ? this.fine : this.mass, sum = pts.map(() => [0, 1e-4, 0]);
    for (let i = 0; i < tris.length; i += 3) { const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]], m = cross(sub(pts[b], pts[a]), sub(pts[c], pts[a])), k = m[1] < 0 ? -1 : 1; for (const v of [a, b, c]) for (let e = 0; e < 3; e++) sum[v][e] += m[e] * k; }
    const f = Array.isArray(q.flood) ? q.flood[1] : q.flood, ids = pts.map((p, i) => this._put(p, unit(sum[i]), p[0], p[2], 9, 9, q, f));
    for (let i = 0; i < tris.length; i += 3) { const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]], up = cross(sub(pts[b], pts[a]), sub(pts[c], pts[a]))[1] >= 0; out.push(ids[a], up ? ids[b] : ids[c], up ? ids[c] : ids[b]); }
  }
  /** An upright wall between two places of the plan, seen from the side where a is left. v counts from its foot. */
  wall([ax, az], [bx, bz], y0, y1, pen) { const l = Math.hypot(bx - ax, bz - az); if (l > 0.05 && y1 > y0) this.face([[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], pen, [[0, 0], [l, 0], [l, y1 - y0], [0, y1 - y0]], l, y1 - y0); }
  /** Walls round a convex plan [[x, z]...]. pen may be a function of the wall's number. */
  walls(ring, y0, y1, pen) {
    const r = round(ring), of = (i) => (typeof pen === 'function' ? pen(i) : pen), deep = y0 < 0 && y1 > 0; // openings are counted from the floor: what is under it is a foot of its own
    r.forEach((a, i) => { const b = r[(i + 1) % r.length], p = of(i); if (deep && p.b) this.wall(a, b, y0, 0, { ...p, b: 0, flood: 0 }); this.wall(a, b, deep && p.b ? 0 : y0, y1, p); });
  }
  /** A level plan, convex. up: 1, or -1 for a ceiling. */
  lid(ring, y, pen, up = 1) { const r = up > 0 ? round(ring) : round(ring).reverse(); this.face(r.map(([x, z]) => [x, y, z]), pen, r); }
  block(ring, y0, y1, pen, top = pen) { this.walls(ring, y0, y1, pen); if (top) this.lid(ring, y1, top); }
  box(x, z, w, d, y0, y1, pen, top = pen) { this.block(rect(x, z, w, d), y0, y1, pen, top); }
  /** Two rings of the same number of corners at two heights and flat faces between them: a spire, a battered wall. */
  taper(a, y0, b, y1, pen) {
    const p = round(a), q = round(b), n = p.length; let run = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]), t = Math.hypot(q[j][0] - q[i][0], q[j][1] - q[i][1]), h = Math.hypot(y1 - y0, l - t); const A = [p[i][0], y0, p[i][1]], B = [p[j][0], y0, p[j][1]], C = [q[j][0], y1, q[j][1]], D = [q[i][0], y1, q[i][1]]; this.face(t < 0.05 ? [A, B, C] : l < 0.05 ? [A, C, D] : [A, B, C, D], pen, t < 0.05 ? [[0, 0], [l, 0], [l / 2, h]] : l < 0.05 ? [[t / 2, 0], [t, h], [0, h]] : [[0, 0], [l, 0], [(l + t) / 2, h], [(l - t) / 2, h]], l, h); run += l; }
  }
  /** A turned body of n sides: profile [[radius, y]...] from the foot up. round: smooth all round, else its sides show. */
  lathe(x, z, profile, n, pen, { turn = Math.PI / n, round: soft = true } = {}) {
    const wide = Math.max(...profile.map((p) => p[0])) * PI2, len = [0]; for (let i = 1; i < profile.length; i++) len.push(len[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
    const at = (r, y, i) => { const t = turn - (i / n) * PI2; return [x + r * Math.cos(t), y, z + r * Math.sin(t)]; }, slope = profile.map((_, i) => { const a = profile[Math.max(0, i - 1)], b = profile[Math.min(profile.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
    if (soft) { this.grid(profile.map(([r, y]) => Array.from({ length: n + 1 }, (_, i) => at(Math.max(r, 0.005), y, i))), pen, { uv: (r, c) => [(c / n) * wide, len[r]], normal: (r, c) => { const t = turn - (c / n) * PI2; return [slope[r][0] * Math.cos(t), slope[r][1], slope[r][0] * Math.sin(t)]; }, L: wide, H: len.at(-1) }); return; }
    const f = Math.cos(Math.PI / n);
    for (let i = 0; i < n; i++) { const t = turn - ((i + 0.5) / n) * PI2; this.grid(profile.map(([r, y]) => [at(Math.max(r, 0.005), y, i), at(Math.max(r, 0.005), y, i + 1)]), pen, { uv: (r, c) => [wide / n / 2 + (c ? 1 : -1) * profile[r][0] * Math.sin(Math.PI / n), len[r]], normal: (r) => unit([slope[r][0] * Math.cos(t) / f, slope[r][1], slope[r][0] * Math.sin(t) / f]), L: wide / n, H: len.at(-1) }); }
  }
  /** Round or many-sided, straight between two radii. */
  cone(x, z, n, r0, r1, y0, y1, pen, how) { this.lathe(x, z, [[r0, y0], [r1, y1]], n, pen, how); }
  /** A roof of two slopes, its ridge along x. wall: the pen of the gables; over: metres it stands out; hipped: how much of each gable is cut away, 0..1. */
  gable(x, z, w, d, y0, rise, pen, wall, { over = 0.4, ends = over, thick = 0.18 } = {}) {
    const l = Math.hypot(d / 2, rise), low = y0 - (over * rise) / (d / 2), E = d / 2 + over, W = w / 2 + ends, H = l * (E / (d / 2));
    for (const k of [1, -1]) this.face([[x - k * W, low, z + k * E], [x + k * W, low, z + k * E], [x + k * W, y0 + rise, z], [x - k * W, y0 + rise, z]], pen, [[0, 0], [2 * W, 0], [2 * W, H], [0, H]], 2 * W, H);
    const under = { ...pen, surf: 2, rgb: pen.rgb.map((v) => v * 0.55) };
    for (const k of [1, -1]) { this.face([[x + k * W, low, z - E], [x - k * W, low, z - E], [x - k * W, low - thick, z - E], [x + k * W, low - thick, z - E]].reverse(), { ...under, near: true }, [[0, 0], [1, 0], [1, 1], [0, 1]]); if (wall) this.face([[x + k * w / 2, y0, z + k * d / 2], [x + k * w / 2, y0, z - k * d / 2], [x + k * w / 2, y0 + rise, z]], wall, [[0, 0], [d, 0], [d / 2, rise]], d, rise); }
  }
  /** A roof of four slopes; ridge: its length (0: a pyramid). flare: how much the foot swings out, as a share of the rise, in `steps`. */
  hip(x, z, w, d, y0, rise, pen, { over = 0.4, ridge = Math.max(0, w - d), flare = 0, steps = flare ? 4 : 1, lift = 0, cols = lift ? 6 : 1 } = {}) {
    const W = w / 2 + over, D = d / 2 + over, R = Math.min(ridge / 2, W);
    // A side is a field: from the eave to the ridge, sagging as flare says, its corners drawn up by lift.
    const side = (at, half, top, deep) => { const len = Math.hypot(deep, rise), rows = Array.from({ length: steps + 1 }, (_, r) => { const t = r / steps, h = t - flare * 4 * t * (1 - t) * 0.5, e = half + (top - half) * t; return Array.from({ length: cols + 1 }, (_, c) => { const u = (c / cols) * 2 - 1; return at(u * e, y0 + rise * h + lift * Math.abs(u) ** 3.2 * (1 - t) ** 2, t); }); }); this.grid(rows, pen, { uv: (r, c) => [half + ((c / cols) * 2 - 1) * (half + (top - half) * (r / steps)), (r / steps) * len], L: 2 * half, H: len, ...(steps === 1 && !lift ? { normal: () => unit(cross(sub(rows[0].at(-1), rows[0][0]), sub(rows[1][Math.floor(cols / 2)], rows[0][Math.floor(cols / 2)]))) } : {}) }); };
    side((u, y, t) => [x + u, y, z + D * (1 - t)], W, R, D); side((u, y, t) => [x - u, y, z - D * (1 - t)], W, R, D);
    side((u, y, t) => [x + W + (R - W) * t, y, z - u], D, 0, W - R); side((u, y, t) => [x - W - (R - W) * t, y, z + u], D, 0, W - R);
  }
  /** What a flared roof shows from below: its shaded underside, and the band of rafters at the eave. */
  eaves(x, z, w, d, y, pen, { over, drop = 0.45 }) { const a = rect(x, z, w + 2 * over, d + 2 * over); this.lid(a, y - 0.05, { ...pen, near: false }, -1); this.walls(a, y - drop, y, { ...pen, near: true }); }
  /** A broach: from a square tower to an eight-sided spire. */
  broach(x, z, w, y0, y1, pen, { over = 0.3, share = 0.24 } = {}) {
    const s = w / 2 + over, r = s / Math.cos(Math.PI / 8), low = y0 + (y1 - y0) * share, k = 1 - share, at = (rad, i) => { const t = Math.PI / 8 + (i * Math.PI) / 4; return [x + rad * Math.cos(t), z + rad * Math.sin(t)]; };
    this.taper(Array.from({ length: 8 }, (_, i) => at(r, i)), y0, Array.from({ length: 8 }, () => [x, z]), y1, pen);
    for (let i = 0; i < 4; i++) { const t = Math.PI / 4 + (i * Math.PI) / 2, c = [x + s * Math.SQRT2 * Math.cos(t), y0, z + s * Math.SQRT2 * Math.sin(t)], a = at(r, 2 * i), b = at(r, 2 * i + 1), m = [x + r * k * Math.cos(Math.PI / 8) * Math.cos(t), low, z + r * k * Math.cos(Math.PI / 8) * Math.sin(t)], h = Math.hypot(m[0] - c[0], m[1] - c[1], m[2] - c[2]), e = Math.hypot(c[0] - a[0], c[2] - a[1]); for (const [p, q] of [[[b[0], y0, b[1]], c], [c, [a[0], y0, a[1]]]]) this.face([p, q, m], pen, [[0, 0], [e, 0], [e / 2, h]], e, h); }
  }
  /** Merlons along the top of a ring. */
  crenels(ring, y, pen, { size = 0.9, high = 0.9, thick = 0.45, near = true } = {}) {
    const r = round(ring); r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round((l / size - 1) / 2)), s = l / (2 * n + 1), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l; for (let j = 0; j <= n; j++) this.at([a[0] + ux * s * (2 * j + 0.5) + uz * thick * 0.5, 0, a[1] + uz * s * (2 * j + 0.5) - ux * thick * 0.5], Math.atan2(uz, ux), () => this.box(0, 0, s, thick, y, y + high, { ...pen, near })); });
  }
  /** Crosses, crescents, flags and poles on top: `kind` latin, celtic, orthodox, crescent, spike, neon, flag. */
  finial(x, y, z, high, kind, pen, near = false) {
    const p = { surf: 3, near, ...pen }, w = Math.max(0.1, high * 0.07);
    this.box(x, z, w, w, y, y + high, p);
    if (kind === 'latin' || kind === 'celtic' || kind === 'neon') { this.box(x, z, w, high * 0.52, y + high * 0.62, y + high * 0.62 + w, p); if (kind === 'celtic') this.lathe(x, z, [[high * 0.02, y + high * 0.66 - 0.01], [high * 0.02, y + high * 0.66]], 4, p); }
    if (kind === 'orthodox') { this.box(x, z, w, high * 0.5, y + high * 0.58, y + high * 0.58 + w, p); this.box(x, z, w, high * 0.24, y + high * 0.78, y + high * 0.78 + w, p); this.at([x, y + high * 0.36, z], 0, () => this.face([[w / 2, -high * 0.06, high * 0.14], [w / 2, high * 0.06, -high * 0.14], [w / 2, high * 0.06 + w, -high * 0.14], [w / 2, -high * 0.06 + w, high * 0.14]], p, [[0, 0], [1, 0], [1, 1], [0, 1]])); }
    if (kind === 'crescent') { const r = high * 0.24, m = 7, ring = (R, o) => Array.from({ length: m + 1 }, (_, i) => { const t = -Math.PI * 0.5 + ((i / m) * 1.6 - 0.3) * Math.PI; return [0, y + high + r * 0.8 + o + R * Math.sin(t), R * Math.cos(t)]; }), A = ring(r, 0), B = ring(r * 0.72, r * 0.16); for (const k of [1, -1]) for (let i = 0; i < m; i++) { const f = [A[i], A[i + 1], B[i + 1], B[i]].map(([, b, c]) => [x + k * w * 0.3, b, z + c]); this.face(k > 0 ? f : f.reverse(), p, [[0, 0], [1, 0], [1, 1], [0, 1]]); } }
    if (kind === 'flag') for (const k of [1, -1]) { const f = [[0, 0.62], [high * 0.42, 0.62], [high * 0.42, 0.95], [0, 0.95]].map(([u, v]) => [x + u, y + v * high, z + k * 0.02]); this.face(k > 0 ? f : f.reverse(), { ...p, surf: 2, ...pen?.cloth }, [[0, 0], [1, 0], [1, 1], [0, 1]]); }
  }
  /** Something seen on a face of a tower: a clock, a sign. The face looks along x. */
  plate(x, y, z, w, h, pen) { this.face([[x, y - h / 2, z + w / 2], [x, y - h / 2, z - w / 2], [x, y + h / 2, z - w / 2], [x, y + h / 2, z + w / 2]], pen, [[0, 0], [w, 0], [w, h], [0, h]], w, h); }
  /** fn four times, looking along each side of a square. */
  four(x, z, fn) { for (let i = 0; i < 4; i++) this.at([x, 0, z], (i * Math.PI) / 2, () => fn(i)); }

  /** This building is done: it stands in the list with its height and reach. */
  done(more = {}) { this.list.push({ x: this.place[0], z: this.place[1], r: this.reach, h: this.top, ...more }); this._write(); }
  _write() {
    this.rows ??= []; const count = this.v.length / 12, bytes = new ArrayBuffer(count * STRIDE), D = new DataView(bytes), f = this.v, byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
    for (let i = 0; i < count; i++) {
      const o = i * STRIDE, a = i * 12, q = f[a + 10], rgb = q.paint?.(f[a], f[a + 2]) ?? q.rgb;
      [this.place[0], this.place[1], 0, q.lies === true || (q.lies === 'foot' && f[a + 1] < 0.01) ? -Math.max(0.5, this.reach) : this.reach].forEach((v, c) => D.setFloat32(o + c * 4, v, true));
      for (let c = 0; c < 3; c++) { D.setInt16(o + 16 + c * 2, clampI(f[a + c]), true); D.setInt8(o + 24 + c, Math.round(f[a + 3 + c] * 127)); D.setUint8(o + 40 + c, byte(rgb[c])); D.setUint8(o + 44 + c, byte(q.rgb2[c])); }
      D.setInt8(o + 27, q.near ? 127 : 0); for (let c = 0; c < 4; c++) D.setInt16(o + 28 + c * 2, clampI(f[a + 6 + c]), true);
      D.setUint8(o + 36, q.surf); D.setUint8(o + 37, q.a); D.setUint8(o + 38, q.b); D.setUint8(o + 39, this.seed); D.setUint8(o + 43, byte(q.glow * 255)); D.setUint8(o + 47, byte(f[a + 11] * 255));
    }
    this.rows.push(bytes); this.v.length = 0;
  }
  /** All of it: { n, bytes, mass, fine (indices), list }. */
  arrays() { const all = new Uint8Array(this.n * STRIDE); let at = 0; for (const r of this.rows ?? []) { all.set(new Uint8Array(r), at); at += r.byteLength; } return { n: this.n, bytes: all, mass: Uint32Array.from(this.mass), fine: Uint32Array.from(this.fine), list: this.list }; }
}

/** Plans, [[x, z]...]. */
export const rect = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
export const ngon = (x, z, r, n, turn = Math.PI / n) => Array.from({ length: n }, (_, i) => { const t = turn + (i / n) * PI2; return [x + r * Math.cos(t), z + r * Math.sin(t)]; });
/** A half circle that ends a building toward +x. */
export const apse = (x, z, r, n = 7) => Array.from({ length: n }, (_, i) => { const t = -Math.PI / 2 + (i / (n - 1)) * Math.PI; return [x + r * Math.cos(t), z + r * Math.sin(t)]; });
/** As one walks it with the outside on the right hand: seen from outside the first corner is left. */
function round(ring) { let a = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; } return a > 0 ? ring.slice().reverse() : ring; }
