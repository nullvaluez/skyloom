import earcut from 'earcut';
import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

/**
 * Hard-surface modelling in Node for what one sees from a few metres (kit.mjs): rounded boxes, bevelled extrusions, turned
 * and swept bodies, with smooth normals where they are round. Metres; a thing looks along -z, its right is +x, it stands
 * on y = 0. Every corner knows its colour, material, part (what moves together) and a place in metres on its face, and
 * after shade() how much of the sky it sees.
 */
export const MAT = { paint: 0, metal: 1, rubber: 2, glass: 3, ribbed: 4, hazard: 5, white: 6, amber: 7, red: 8, head: 9, folds: 10, floor: 11, cloth: 12, skin: 13, board: 14, sign: 15, bag: 16, grille: 17, strip: 18, belt: 19, lit: 20 };
const hyp = Math.hypot, unit = (v) => { const l = hyp(...v) || 1; return v.map((q) => q / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((v, i) => v - b[i]);
const linear = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

export class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.uv = []; this.part = []; this.i = []; this.glass = []; this.at = new Matrix4(); this.stack = []; this.f = []; this.now = { c: [0.5, 0.5, 0.5], mat: 0, rough: 0.5, metal: 0, part: 0, flags: 0 }; this.fine = 1.1; }
  /** Colour (#hex), material, roughness and metal of what follows. */
  look(hex, mat = MAT.paint, rough = 0.45, metal = 0) { Object.assign(this.now, { c: linear(hex), mat, rough, metal }); return this; }
  as(part) { this.now.part = part; return this; }
  /** 1: inside, lit by the lamps of a room; 2: takes the paint of the one it belongs to. */
  flag(bits) { this.now.flags = bits; return this; }
  put(x, y, z, turnY = 0, turnX = 0, turnZ = 0) { this.stack.push(this.at.clone()); this.at.multiply(new Matrix4().makeTranslation(x, y, z)).multiply(new Matrix4().makeRotationY(turnY)).multiply(new Matrix4().makeRotationX(turnX)).multiply(new Matrix4().makeRotationZ(turnZ)); return this; }
  done() { this.at = this.stack.pop(); return this; }
  corner(p, n, uv) {
    const q = new Vector3(...p).applyMatrix4(this.at), m = new Vector3(...n).transformDirection(this.at), s = this.now;
    this.p.push(q.x, q.y, q.z); this.n.push(m.x, m.y, m.z); this.c.push(...s.c); this.m.push(s.mat, s.rough, s.metal); this.uv.push(...uv); this.part.push(s.part); this.f.push(s.flags);
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) { (this.now.mat === MAT.glass ? this.glass : this.i).push(a, b, c); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  /** A flat polygon, its corners seen counterclockwise from outside. */
  face(points, uvs) {
    const n = unit(cross(sub(points[1], points[0]), sub(points[2], points[0]))), side = unit(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : cross([0, 1, 0], n)), up = cross(n, side);
    const ids = points.map((p, i) => this.corner(p, n, uvs?.[i] ?? [p[0] * side[0] + p[1] * side[1] + p[2] * side[2], p[0] * up[0] + p[1] * up[1] + p[2] * up[2]]));
    if (points.length < 5) { for (let i = 2; i < ids.length; i++) this.tri(ids[0], ids[i - 1], ids[i]); return this; }
    const flat = points.flatMap((p) => [p[0] * side[0] + p[1] * side[1] + p[2] * side[2], p[0] * up[0] + p[1] * up[1] + p[2] * up[2]]), t = earcut(flat);
    for (let i = 0; i < t.length; i += 3) this.tri(ids[t[i]], ids[t[i + 1]], ids[t[i + 2]]);
    return this;
  }
  /** A box by its middle and sizes, its edges rounded by r in s steps. skip: faces left out, of 'xXyYzZ' (capital: the far side). */
  box(cx, cy, cz, sx, sy, sz, r = 0.03, { s = 1, skip = '' } = {}) {
    const h = [sx / 2, sy / 2, sz / 2]; r = Math.min(r, ...h.map((v) => v * 0.98));
    const line = (k) => { const flat = h[k] - r, out = []; for (let i = s; i > 0; i--) out.push(-flat - r * Math.tan((i / s) * Math.PI / 4)); const n = Math.max(1, Math.ceil((2 * flat) / this.fine)); for (let i = 0; i <= n; i++) out.push(-flat + (2 * flat * i) / n); for (let i = 1; i <= s; i++) out.push(flat + r * Math.tan((i / s) * Math.PI / 4)); return out; };
    const L = [0, 1, 2].map(line);
    for (let a = 0; a < 3; a++) for (const w of [-1, 1]) {
      if (skip.includes('xyz XYZ'[a + (w > 0 ? 4 : 0)])) continue;
      const u = a === 0 ? 2 : 0, v = a === 1 ? 2 : 1, U = L[u], V = L[v], id = [];
      for (const q of V) for (const t of U) {
        const c = [0, 0, 0]; c[a] = w * h[a]; c[u] = t; c[v] = q;
        const inner = c.map((x, k) => Math.min(h[k] - r, Math.max(-(h[k] - r), x))), d = r > 1e-4 ? unit(sub(c, inner)) : [0, 0, 0].map((_, k) => (k === a ? w : 0)), p = inner.map((x, k) => x + d[k] * r);
        id.push(this.corner([cx + p[0], cy + p[1], cz + p[2]], d, [t + (a === 0 ? cz : cx), q + (a === 1 ? cz : cy)]));
      }
      for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < U.length - 1; i++) { const o = j * U.length + i, q = [id[o], id[o + 1], id[o + U.length + 1], id[o + U.length]]; this.quad(...(this.outward(q, a, w) ? q : q.reverse())); }
    }
    return this;
  }
  outward([a, b, c], axis, w) { const P = (i) => this.p.slice(i * 3, i * 3 + 3), n = cross(sub(P(b), P(a)), sub(P(c), P(a))), d = new Vector3(axis === 0 ? w : 0, axis === 1 ? w : 0, axis === 2 ? w : 0).transformDirection(this.at); return n[0] * d.x + n[1] * d.y + n[2] * d.z > 0; }

  /** A side view [[z, y], ...] pushed out across from x0 to x1, its rims bevelled by b; corners flatter than `soft` degrees are round. */
  side(outline, x0, x1, b = 0.03, soft = 25) {
    let o = outline; const area = o.reduce((s, [a, c], i) => { const [e, f] = o[(i + 1) % o.length]; return s + a * f - e * c; }, 0);
    if (area < 0) o = [...o].reverse(); // counterclockwise in (z, y)
    const N = o.length, edge = o.map((p, i) => { const q = o[(i + 1) % N], l = hyp(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; }); // outward normal of each side
    const at = o.map((p, i) => { const a = edge[(i + N - 1) % N], c = edge[i], dot = a[0] * c[0] + a[1] * c[1], m = unit([a[0] + c[0], a[1] + c[1]]), k = 1 / Math.max(0.35, m[0] * c[0] + m[1] * c[1]); return { p, m, k, round: dot > Math.cos((soft * Math.PI) / 180) }; });
    const inset = at.map(({ p, m, k }) => [p[0] - m[0] * b * k, p[1] - m[1] * b * k]), w = Math.max(1, Math.ceil((x1 - x0 - 2 * b) / this.fine)), xs = Array.from({ length: w + 1 }, (_, i) => x0 + b + ((x1 - x0 - 2 * b) * i) / w);
    let run = 0;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, [p, q] = [o[i], o[j]], l = hyp(q[0] - p[0], q[1] - p[1]); if (l < 1e-6) continue;
      const na = at[i].round ? at[i].m : edge[i], nb = at[j].round ? at[j].m : edge[i], rows = xs.map((x) => [this.corner([x, p[1], p[0]], [0, na[1], na[0]], [x, run]), this.corner([x, q[1], q[0]], [0, nb[1], nb[0]], [x, run + l])]);
      for (let k = 1; k < rows.length; k++) this.quad(rows[k - 1][0], rows[k - 1][1], rows[k][1], rows[k][0]);
      if (b > 0) for (const s of [-1, 1]) { // the bevel to each cheek
        const x = s < 0 ? x0 : x1, e = s < 0 ? rows[0] : rows.at(-1), a = this.corner([x, inset[i][1], inset[i][0]], [s, 0, 0], [x, run]), c = this.corner([x, inset[j][1], inset[j][0]], [s, 0, 0], [x, run + l]);
        if (s < 0) this.quad(a, c, e[1], e[0]); else this.quad(e[0], e[1], c, a);
      }
      run += l;
    }
    const flat = (b > 0 ? inset : o).flat(), t = earcut(flat);
    for (const s of [-1, 1]) { const x = s < 0 ? x0 : x1, id = (b > 0 ? inset : o).map(([z, y]) => this.corner([x, y, z], [s, 0, 0], [z, y])); for (let k = 0; k < t.length; k += 3) { const [a, c, d] = [id[t[k]], id[t[k + 1]], id[t[k + 2]]]; if (this.outward([a, c, d], 0, s)) this.tri(a, c, d); else this.tri(a, d, c); } }
    return this;
  }
  /** A body turned round an axis through (x, y, z): profile [[radius, height], ...] from below; arc: part of a whole turn, from: where it begins (0 = +x). */
  lathe(x, y, z, profile, n = 20, { axis = 'y', soft = 40, arc = 1, from = 0 } = {}) {
    const S = profile.length, slope = profile.slice(1).map(([r, h], i) => unit([h - profile[i][1], -(r - profile[i][0])])), dir = (a) => [Math.cos(a), Math.sin(a)], place = (r, h, c, s) => (axis === 'y' ? [x + r * c, y + h, z + r * s] : axis === 'x' ? [x + h, y + r * c, z + r * s] : [x + r * s, y + r * c, z + h]), bend = (nr, nh, c, s) => (axis === 'y' ? [nr * c, nh, nr * s] : axis === 'x' ? [nh, nr * c, nr * s] : [nr * s, nr * c, nh]);
    let run = 0;
    for (let k = 0; k < S - 1; k++) {
      const [r0, h0] = profile[k], [r1, h1] = profile[k + 1], here = slope[k], l = hyp(r1 - r0, h1 - h0); if (l < 1e-6) continue;
      const mix = (o) => (o && o[0] * here[0] + o[1] * here[1] > Math.cos((soft * Math.PI) / 180) ? unit([o[0] + here[0], o[1] + here[1]]) : here), a = mix(slope[k - 1]), b = mix(slope[k + 1]), row = [];
      for (let i = 0; i <= n; i++) { const t = (from + (i / n) * arc) * 2 * Math.PI, [c, s] = dir(t), u = (i / n) * arc * 2 * Math.PI * Math.max(r0, r1); row.push([this.corner(place(r0, h0, c, s), bend(...a, c, s), [u, run]), this.corner(place(r1, h1, c, s), bend(...b, c, s), [u, run + l])]); }
      for (let i = 0; i < n; i++) { const q = [row[i][0], row[i][1], row[i + 1][1], row[i + 1][0]], m = (from + ((i + 0.5) / n) * arc) * 2 * Math.PI, o = new Vector3(...bend(...here, ...dir(m))).transformDirection(this.at); const P = (j) => this.p.slice(j * 3, j * 3 + 3), e = r0 < 1e-6 ? [q[0], q[1], q[2]] : [q[0], q[1], q[3]], N = cross(sub(P(e[1]), P(e[0])), sub(P(e[2]), P(e[0]))), good = N[0] * o.x + N[1] * o.y + N[2] * o.z > 0, w = good ? q : [q[3], q[2], q[1], q[0]]; if (r0 < 1e-6) this.tri(w[0], w[1], w[2]); else if (r1 < 1e-6) this.tri(...(good ? [q[0], q[1], q[3]] : [q[3], q[1], q[0]])); else this.quad(...w); }
      run += l;
    }
    return this;
  }
  /** A pipe, hose or limb along points; bend: steps between two points to round it; rib: depth of the rings of a duct; to: its radius at the end. */
  pipe(points, r, n = 8, { bend = 0, rib = 0, pitch = 0.07, cap = true, to = r } = {}) {
    let path = points;
    if (bend) { path = []; const P = (i) => points[Math.min(points.length - 1, Math.max(0, i))]; for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < bend; k++) { const t = k / bend, [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; path.push(b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); } path.push(points.at(-1)); }
    if (rib) { const fine = []; let left = 0; for (let i = 0; i < path.length - 1; i++) { const l = hyp(...sub(path[i + 1], path[i])); for (; left < l; left += pitch / 2) fine.push(path[i].map((v, q) => v + ((path[i + 1][q] - v) * left) / l)); left -= l; } path = fine; }
    const T = path.map((p, i) => unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])));
    let side = unit(cross(T[0], Math.abs(T[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), run = 0, last = null;
    path.forEach((p, i) => {
      side = unit(sub(side, T[i].map((t) => t * (side[0] * T[i][0] + side[1] * T[i][1] + side[2] * T[i][2])))); const up = cross(side, T[i]), R = (r + ((to - r) * i) / (path.length - 1)) - (rib && i % 2 ? rib : 0); if (i) run += hyp(...sub(p, path[i - 1]));
      const ring = Array.from({ length: n + 1 }, (_, k) => { const a = (k / n) * 2 * Math.PI, d = [0, 1, 2].map((q) => side[q] * Math.cos(a) + up[q] * Math.sin(a)); return this.corner(p.map((v, q) => v + d[q] * R), d, [run, a * r]); });
      if (last) for (let k = 0; k < n; k++) this.quad(last[k], last[k + 1], ring[k + 1], ring[k]);
      last = ring;
    });
    if (cap) for (const [p, t, w] of [[path[0], T[0], -1], [path.at(-1), T.at(-1), 1]]) { const s2 = unit(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), u2 = cross(s2, t), nn = t.map((v) => v * w), ring = Array.from({ length: n }, (_, k) => { const a = (k / n) * 2 * Math.PI * -w; return this.corner(p.map((v, q) => v + (s2[q] * Math.cos(a) + u2[q] * Math.sin(a)) * (w < 0 ? r : to)), nn, [Math.cos(a) * r, Math.sin(a) * r]); }); for (let k = 2; k < n; k++) this.tri(ring[0], ring[k - 1], ring[k]); }
    return this;
  }
  /** A tyre on its rim, its axle across, flat where it meets the ground. */
  wheel(x, y, z, r, w, { rim = '#c9cbc8', n = 22, tyre = '#1d1d1f' } = {}) {
    const keep = { ...this.now }, h = w / 2;
    this.look(tyre, MAT.rubber, 0.88); this.lathe(x, y, z, [[r * 0.60, -h * 0.80], [r * 0.80, -h], [r * 0.955, -h * 0.90], [r, -h * 0.55], [r, h * 0.55], [r * 0.955, h * 0.90], [r * 0.80, h], [r * 0.60, h * 0.80]], n, { axis: 'x', soft: 60 });
    this.look(rim, MAT.metal, 0.45, 0.4); for (const s of [-1, 1]) { const f = (q) => q * s; this.lathe(x, y, z, [[0, f(h * 0.42)], [r * 0.18, f(h * 0.42)], [r * 0.24, f(h * 0.30)], [r * 0.50, f(h * 0.36)], [r * 0.57, f(h * 0.62)], [r * 0.61, f(h * 0.80)]].sort((a, b) => (s > 0 ? b[0] - a[0] : a[0] - b[0])), n, { axis: 'x', soft: 50 }); }
    this.look('#3a3b3d', MAT.metal, 0.5, 0.5); for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * Math.PI; for (const s of [-1, 1]) this.box(x + s * h * 0.38, y + Math.cos(a) * r * 0.36, z + Math.sin(a) * r * 0.36, 0.02, 0.025, 0.025, 0); }
    Object.assign(this.now, keep); return this;
  }
  /** The same once more in the mirror of x. */
  mirrored(draw) { draw(1); draw(-1); return this; }

  /** What each corner sees of the sky: rays against the thing itself and the ground under it. far: metres a neighbour still counts. apart: every part for itself, where they are modelled one inside the other. */
  shade({ rays = 72, far = 2.4, ground = true, apart = false } = {}) {
    const n = this.p.length / 3, all = this.i, trees = new Map(); // glass takes no light away
    let top = 0;
    const P = Float32Array.from(this.p), tree = (part) => { if (!trees.has(part)) { const g = new BufferGeometry(), own = []; for (let i = 0; i < all.length; i += 3) if (!apart || this.part[all[i]] === part) own.push(all[i], all[i + 1], all[i + 2]); g.setAttribute('position', new BufferAttribute(P, 3)); g.setIndex(own); trees.set(part, new MeshBVH(g)); } return trees.get(part); };
    const ray = new Ray(), dirs = Array.from({ length: rays }, (_, i) => { const z = Math.sqrt(1 - (i + 0.5) / rays), a = i * 2.399963, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; });
    this.ao = new Float32Array(n).fill(1);
    const known = new Map();
    for (let i = 0; i < n; i++) {
      const N = this.n.slice(i * 3, i * 3 + 3), bvh = tree(apart ? this.part[i] : 0), key = [apart ? this.part[i] : 0, ...this.p.slice(i * 3, i * 3 + 3).map((v) => Math.round(v * 200)), ...N.map((v) => Math.round(v * 12))].join();
      if (known.has(key)) { this.ao[i] = known.get(key); continue; }
      const s = unit(cross(N, Math.abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t = cross(N, s); let open = 0;
      for (const [a, b, c] of dirs) {
        const d = [0, 1, 2].map((q) => s[q] * a + t[q] * b + N[q] * c); ray.origin.set(P[i * 3] + N[0] * 0.012, P[i * 3 + 1] + N[1] * 0.012, P[i * 3 + 2] + N[2] * 0.012); ray.direction.set(...d);
        const hit = bvh.raycastFirst(ray, DoubleSide); let near = hit && hit.face.normal.dot(ray.direction) < 0 ? hit.distance : Infinity; // from behind: this corner is stuck in another piece, and must not darken the long face it belongs to
        if (ground && d[1] < 0) near = Math.min(near, Math.max(0, ray.origin.y / -d[1]));
        open += near === Infinity ? 1 : Math.min(1, near / far) ** 0.7;
      }
      this.ao[i] = open / rays; known.set(key, this.ao[i]); top = Math.max(top, this.ao[i]);
    }
    return this;
  }
  get count() { return { corners: this.p.length / 3, triangles: (this.i.length + this.glass.length) / 3 }; }
}
