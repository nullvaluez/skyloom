import { SLOT } from './slots.js';
import { cross, dot, unit } from './solid.js';

/**
 * The buffers of one house while it is built. A corner: place (m), normal, slot
 * (what it is made of: slots.js), a number of its thing (a window's own), two
 * numbers for its surface (m along and across, or the place in a pane), four
 * bytes: how much of the sky it sees, what of its light the rest sends on, and two for the
 * surface; and in a buffer of their own, for they change with the sun: the sunlight the rest sends on, red, green, blue. In a hole of a wall also how deep, and which way the hole looks.
 * pack() writes them as they go to the card, 20 + 4 bytes a corner.
 *
 * A house is built at one of three levels, each whole and closed by itself. Whoever makes a thing knows what of it is narrower than FINE[level] metres and
 * makes that plainer or draws it by rule: broken edges, mouldings, the bars of a window. Nothing is left out that one would see.
 */
export const FINE = [0, 0.0115, 0.035];
/** The level at which somebody sees a house to whom a pixel covers px metres of its nearest wall. was: the one that stands; it gives way only a tenth later, so that nothing goes to and fro. */
export const levelOf = (px, was = null) => { const at = (px_) => (px_ >= FINE[2] ? 2 : px_ >= FINE[1] ? 1 : 0), want = at(px); return was !== null && want > was ? Math.max(was, at(px / 1.1)) : want; };
export const GLOW = 0.64; // the most of the sun's light that comes back from round about
/** A line of points without those that lie within `by` of the line the others make. */
export function plainer(p, by) {
  const a = p[0], b = p[p.length - 1], d = b.map((v, k) => v - a[k]), l2 = d.reduce((s, v) => s + v * v, 0); let far = by, at = -1;
  for (let i = 1; i < p.length - 1; i++) { const e = p[i].map((v, k) => v - a[k]), t = l2 > 1e-12 ? Math.max(0, Math.min(1, e.reduce((s, v, k) => s + v * d[k], 0) / l2)) : 0, off = Math.sqrt(e.reduce((s, v, k) => s + (v - d[k] * t) ** 2, 0)); if (off > far) { far = off; at = i; } }
  return at < 0 ? [a, b] : [...plainer(p.slice(0, at + 1), by).slice(0, -1), ...plainer(p.slice(at), by)];
}
/** m2 two triangles in one plane share. */
function shared(a, b, n) {
  let q = a; for (let k = 0; k < 3 && q.length > 2; k++) { const s = b[k], r = b[(k + 1) % 3], m = cross([r[0] - s[0], r[1] - s[1], r[2] - s[2]], n), f = q.map((w) => (w[0] - s[0]) * m[0] + (w[1] - s[1]) * m[1] + (w[2] - s[2]) * m[2]); q = q.flatMap((w, i) => { const j = (i + 1) % q.length, cut = f[i] * f[j] < 0 ? [w.map((v, c) => v + ((q[j][c] - v) * f[i]) / (f[i] - f[j]))] : []; return f[i] <= 0 ? [w, ...cut] : cut; }); }
  let s = 0; for (let i = 1; i < q.length - 1; i++) s += Math.hypot(...cross([q[i][0] - q[0][0], q[i][1] - q[0][1], q[i][2] - q[0][2]], [q[i + 1][0] - q[0][0], q[i + 1][1] - q[0][1], q[i + 1][2] - q[0][2]])) / 2; return s;
}
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
/** A line whose two ends are moved outwards by `by` metres. */
export const longer = (p, by) => { const on = (a, b) => { const d = unit([a[0] - b[0], a[1] - b[1], a[2] - b[2]]); return a.map((v, k) => v + d[k] * by); }; return [on(p[0], p[1]), ...p.slice(1, -1), on(p[p.length - 1], p[p.length - 2])]; };
/** The triangles of a flat outline whose corners go counter-clockwise, also of one that is hollow somewhere. */
export function ears(p) {
  const left = p.map((_, i) => i), out = [], turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  while (left.length > 3) { const n = left.length, k = Math.max(0, left.findIndex((_, i) => { const [a, b, c] = [left[(i + n - 1) % n], left[i], left[(i + 1) % n]].map((q) => p[q]); return turn(a, b, c) > 1e-9 && !left.some((q) => { const r = p[q]; return r !== a && r !== b && r !== c && turn(a, b, r) >= 0 && turn(b, c, r) >= 0 && turn(c, a, r) >= 0; }); })); out.push([left[(k + n - 1) % n], left[k], left[(k + 1) % n]]); left.splice(k, 1); }
  return [...out, left];
}
export class Mesh {
  constructor(level = 0, room = 24000) { this.level = level; this.fine = FINE[level]; this.n = 0; this.t = 0; /** The first corners of what was made one after the other: boards, sashes, parts of the kit. */ this.marks = []; /** From where a corner asks what light it gets, { p, n }, where that is not its own place: the cards of a shrub (green.js). */ this.asks = []; this.grow(room); this.idx = new Uint32Array(room * 3); /** (from, to, which way it looks) -> where on it, 0..1, a long board needs corners of its own to be dark where it lies in the dark; whoever knows the light sets it. */ this.cuts = null; }
  grow(room) {
    const keep = (name, Type, k) => { const a = new Type(room * k); if (this[name]) a.set(this[name]); this[name] = a; };
    this.room = room; keep('at', Float32Array, 3); keep('nor', Float32Array, 3); keep('tag', Uint16Array, 1); keep('aux', Float32Array, 2); keep('eye', Uint8Array, 4); keep('glow', Uint8Array, 4); keep('deep', Uint16Array, 1);
  }
  /** What comes now is a thing of its own. */
  mark() { if (this.marks[this.marks.length - 1] !== this.n) this.marks.push(this.n); }
  /**
   * Where a board lies in the plane of another face and looks the same way, the two flicker: the one that was made later comes forward, all of its face, by so
   * little that nobody sees it. skin: how many corners the skin of the house has, which lies nowhere twice.
   */
  apart(skin) {
    const { at, idx, tag, marks } = this, bins = new Map(), key = (x, y, z, d) => (((Math.round(x * 40) + 64) * 128 + Math.round(y * 40) + 64) * 128 + Math.round(z * 40) + 64) * 131072 + d + 65536, thing = (c) => { let a = 0, b = marks.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (marks[m] <= c) a = m; else b = m - 1; } return a; };
    for (let t = 0; t < this.t; t += 3) {
      const c = [idx[t], idx[t + 1], idx[t + 2]], slot = tag[c[0]] & 31; if (slot === SLOT.leaf || slot === SLOT.leaf2) continue; const p = c.map((i) => [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]]), n = cross([p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]]), l = Math.hypot(...n); if (l < 1.2e-3) continue;
      n[0] /= l; n[1] /= l; n[2] /= l; let d = dot(n, p[0]); const own = c[0] < skin ? -1 : thing(c[0]), me = { p, n, d, own, lo: [0, 1, 2].map((k) => Math.min(p[0][k], p[1][k], p[2][k])), hi: [0, 1, 2].map((k) => Math.max(p[0][k], p[1][k], p[2][k])) };
      for (let q = 0; own >= 0 && q < 3; q++) { // three times at most: out of one plane it may come into the next
        const hit = [-1, 0, 1].some((e) => (bins.get(key(...n, Math.round(d * 500) + e)) ?? []).some((o) => o.own !== own && Math.abs(o.d - d) < 0.0012 && o.n[0] * n[0] + o.n[1] * n[1] + o.n[2] * n[2] > 0.9999 && [0, 1, 2].every((k) => o.lo[k] < me.hi[k] + 1e-3 && o.hi[k] > me.lo[k] - 1e-3) && shared(o.p, p, n) > 4e-4)); if (!hit) break;
        for (let i = marks[own], end = marks[own + 1] ?? this.n; i < end; i++) if (Math.abs(at[i * 3] * n[0] + at[i * 3 + 1] * n[1] + at[i * 3 + 2] * n[2] - d) < 5e-4 && this.nor[i * 3] * n[0] + this.nor[i * 3 + 1] * n[1] + this.nor[i * 3 + 2] * n[2] > 0.99) for (let k = 0; k < 3; k++) at[i * 3 + k] += n[k] * 0.0022; d += 0.0022; me.d = d;
      }
      const k = key(...n, Math.round(d * 500)), list = bins.get(k); if (list) list.push(me); else bins.set(k, [me]);
    }
  }
  /** -> its number. see: 0..1 sky, 0..1 ground; b, c: two bytes for the surface. */
  corner(p, n, slot, u = 0, v = 0, id = 0, sky = 1, ground = 1, b = 0, c = 0) {
    if (this.n === this.room) this.grow(this.room * 2);
    const i = this.n++, j = i * 3;
    this.at[j] = p[0]; this.at[j + 1] = p[1]; this.at[j + 2] = p[2]; this.nor[j] = n[0]; this.nor[j + 1] = n[1]; this.nor[j + 2] = n[2];
    this.tag[i] = slot + 32 * (id & 1023); this.deep[i] = 0; this.aux[i * 2] = u; this.aux[i * 2 + 1] = v;
    this.eye[i * 4] = Math.round(sky * 255); this.eye[i * 4 + 1] = Math.round(ground * 255); this.eye[i * 4 + 2] = b; this.eye[i * 4 + 3] = c;
    return i;
  }
  /** What light a corner gets in the shade (open.js), of which `share` reaches it past its own mouldings. */
  light(i, [sky, back, r, g, b], share = [1, 1]) {
    const o = i * 4, part = share[0]; this.eye[o] = Math.min(255, Math.round(sky * share[0] * 255)); this.eye[o + 1] = Math.min(255, Math.round(back * share[1] * 510));
    this.glow[o] = Math.min(255, Math.round(255 * Math.sqrt(r * part / GLOW))); this.glow[o + 1] = Math.min(255, Math.round(255 * Math.sqrt(g * part / GLOW))); this.glow[o + 2] = Math.min(255, Math.round(255 * Math.sqrt(b * part / GLOW)));
  }
  /** Everything from corner `from` on belongs to hole H (joinery.js): it is told where, how large the hole is, how deep it lies, so that the shader can look out of it at the sun. Also what lies on the face of the wall, for a side of the hole goes from there to its back. */
  inHole(from, H, round = false, to = this.n) {
    const way = (Math.round(Math.atan2(H.N[0], H.N[2]) / (Math.PI / 4)) + 8) & 7, w = Math.min(255, Math.round(H.w / 0.025)), h = Math.min(255, Math.round(H.h / 0.025));
    for (let i = from; i < to; i++) {
      const d = [0, 1, 2].map((k) => this.at[i * 3 + k] - H.O[k]), z = -(d[0] * H.N[0] + d[2] * H.N[2]), u = d[0] * H.X[0] + d[2] * H.X[2], out = z < 0.004; // a sill or a threshold stands out of it
      if (!this.glow[i * 4 + 3]) { this.aux[i * 2] = u; this.aux[i * 2 + 1] = d[1]; this.eye[i * 4 + 2] = w; this.eye[i * 4 + 3] = h; } this.deep[i] = (out ? 0 : Math.max(1, Math.min(127, Math.round(127 * Math.sqrt(z / 0.6)))) << 3) | way; if (round) this.tag[i] |= 32768;
    }
  }
  /** From corner `from` on lies a pane or a door W x H metres large whose bars or panels are drawn by rule (dSash and dPanels in doorstep-glsl.js), code: how. Their surface numbers count from the middle of its foot. */
  rule(from, code, W, H) { const w = Math.min(255, Math.round(W / 0.025)), h = Math.min(255, Math.round(H / 0.025)); for (let i = from; i < this.n; i++) { this.glow[i * 4 + 3] = code; this.eye[i * 4 + 2] = w; this.eye[i * 4 + 3] = h; } }
  /** From corner `from` on lies a card of green.js: 1 + its paint, 17 + it for the dark inside of a shrub, 33 + it for the wood of a tree. */
  card(from, code) { for (let i = from; i < this.n; i++) this.glow[i * 4 + 3] = code; }
  tri(a, b, c) {
    if (this.t + 3 > this.idx.length) { const more = new Uint32Array(this.idx.length * 2); more.set(this.idx); this.idx = more; }
    this.idx[this.t++] = a; this.idx[this.t++] = b; this.idx[this.t++] = c;
  }
  /** A flat piece with corners a, b, c, d the right way round. */
  quad(a, b, c, d, slot, uv = null, more = []) {
    const n = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]])), i = [a, b, c, d].map((p, k) => this.corner(p, n, slot, uv?.[k][0] ?? 0, uv?.[k][1] ?? 0, ...more));
    this.tri(i[0], i[1], i[2]); this.tri(i[0], i[2], i[3]);
  }
  /** A box with its edges broken by `edge`: what catches the light on every real board. at: middle; half: half sizes; X, Y, Z: its own axes. hide: which of its sides x X y Y z Z nobody sees; whole: one sees its thickness from afar too, as at the corner of a house. */
  box(at, half, slot, { X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], edge = 0.003, hide = '', whole = false } = {}) {
    this.mark(); const A = [X, Y, Z], names = ['x', 'y', 'z'], long = half[0] > half[1] ? (half[0] > half[2] ? 0 : 2) : half[1] > half[2] ? 1 : 2;
    if (this.fine) {
      edge = 0; if (half.filter((h) => h * 2 < this.fine * 0.4).length > 1) return A;
      const on = whole ? undefined : [0, 1, 2].find((a) => half[a] * 2 < this.fine * 2.2 && hide.includes(names[a]) !== hide.includes(names[a].toUpperCase())); if (on !== undefined) hide = names.flatMap((n, a) => (a === on ? [hide.includes(n) ? n : n.toUpperCase()] : [n, n.toUpperCase()])).join(''); // of a board on a wall only its face
    }
    if (half[long] > 0.8 && this.cuts) {
      const ends = [-1, 1].map((s) => at.map((v, k) => v + A[long][k] * s * half[long])), t = this.cuts(ends[0], ends[1], A[long === 2 ? 1 : 2]);
      if (t.length) { const all = [0, ...t, 1], n = names[long], cuts = this.cuts; this.cuts = null; for (let i = 0; i < all.length - 1; i++) { const h = half.slice(); h[long] *= all[i + 1] - all[i]; this.box(mix(ends[0], ends[1], (all[i] + all[i + 1]) / 2), h, slot, { X, Y, Z, edge, whole, hide: hide + (i ? n : '') + (i < all.length - 2 ? n.toUpperCase() : '') }); } this.cuts = cuts; return A; }
    }
    const P = (s) => [0, 1, 2].map((k) => at[k] + X[k] * s[0] + Y[k] * s[1] + Z[k] * s[2]), N = (s) => unit([0, 1, 2].map((k) => X[k] * s[0] + Y[k] * s[1] + Z[k] * s[2])), e = Math.min(edge, ...half.map((h) => h * 0.9)), gone = (a, s) => hide.includes('xyz'[a].toUpperCase().repeat(s > 0 ? 1 : 0) || 'xyz'[a]), by = (a, s) => (gone(a, s) ? 0 : e); // beside a neighbour it goes right up to it, or one looks through the joint
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { // the six sides, drawn in by the edge
      if (gone(a, s)) continue; const b = (a + 1) % 3, c = (a + 2) % 3, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const r = [0, 0, 0]; r[a] = s * half[a]; r[b] = u * (half[b] - by(b, u)); r[c] = v * (half[c] - by(c, v)); return P(r); }); if (s < 0) q.reverse();
      this.quad(...q, slot);
    }
    if (e > 0) for (let a = 0; a < 3; a++) { // the twelve edges along axis a
      const b = (a + 1) % 3, c = (a + 2) % 3; for (const [u, v] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
        if (gone(b, u) || gone(c, v)) continue; const r = (l, o, i) => { const w = [0, 0, 0]; w[a] = l * (half[a] - by(a, l)); w[b] = u * (half[b] - (o ? 0 : e)); w[c] = v * (half[c] - (i ? 0 : e)); return P(w); }, n1 = [0, 0, 0], n2 = [0, 0, 0]; n1[b] = u; n2[c] = v;
        const k = [[r(-1, 1, 0), N(n1)], [r(1, 1, 0), N(n1)], [r(1, 0, 1), N(n2)], [r(-1, 0, 1), N(n2)]].map(([p, n]) => this.corner(p, n, slot)); if (u * v < 0) { this.tri(k[0], k[1], k[2]); this.tri(k[0], k[2], k[3]); } else { this.tri(k[0], k[2], k[1]); this.tri(k[0], k[3], k[2]); }
      }
    }
    if (e > 0) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { if (gone(0, x) || gone(1, y) || gone(2, z)) continue; const s = [x, y, z], k = [0, 1, 2].map((a) => { const n = [0, 0, 0]; n[a] = s[a]; return this.corner(P(s.map((w, i) => w * (half[i] - (i === a ? 0 : e)))), N(n), slot); }); if (x * y * z > 0) this.tri(...k); else this.tri(k[0], k[2], k[1]); }
    return A;
  }
  /** The buffers for the card. Whole millimetres and the tag; the normal folded into two numbers of 11 bits, with 10 for the hole; the surface's own numbers, millimetres; four bytes. */
  pack() {
    const v = new Int16Array(this.n * 10), eye = new Uint8Array(v.buffer), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], w = new Uint16Array(v.buffer), s16 = (x) => Math.max(-32767, Math.min(32767, Math.round(x)));
    for (let i = 0; i < this.n; i++) {
      const o = i * 10, j = i * 3, x = this.nor[j], y = this.nor[j + 1], z = this.nor[j + 2], l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let a = x / l, b = z / l;
      if (y < 0) { const c = (1 - Math.abs(b)) * (a >= 0 ? 1 : -1); b = (1 - Math.abs(a)) * (b >= 0 ? 1 : -1); a = c; }
      for (let k = 0; k < 3; k++) { const p = this.at[j + k]; v[o + k] = s16(p * 1000); if (p < lo[k]) lo[k] = p; if (p > hi[k]) hi[k] = p; }
      w[o + 3] = this.tag[i]; const f = Math.round((a * 0.5 + 0.5) * 2047) + Math.round((b * 0.5 + 0.5) * 2047) * 2048 + this.deep[i] * 4194304; w[o + 4] = f % 65536; w[o + 5] = Math.floor(f / 65536); v[o + 6] = s16(this.aux[i * 2] * 1000); v[o + 7] = s16(this.aux[i * 2 + 1] * 1000); eye.set(this.eye.subarray(i * 4, i * 4 + 4), o * 2 + 16);
    }
    return { v, glow: this.glow.slice(0, this.n * 4), idx: (this.n < 65536 ? Uint16Array : Uint32Array).from(this.idx.subarray(0, this.t)), n: this.n, triangles: this.t / 3, lo, hi, level: this.level };
  }
}

/**
 * Runs a profile along a path that lies in one plane, such as a gutter round a house or a board up a gable, with true mitres. m: the normal of
 * that plane. The path goes counter-clockwise round the thing as seen from where m points, so that across, way x m, is outwards. profile: points
 * [along m, across], counter-clockwise too with across to the right and m up: up the outside, over the top, back in.
 *  Where the path bends little it is shaded as a curve, at a corner it keeps its edge. closed: the path is a ring; caps: [start, end], a face over the open ends, and seat: the corners on which the thing sits, from the end of its profile back to its beginning, where that is no straight line; b, c: two bytes for the surface. The surface's numbers: metres along the path and round the profile. */
export function sweep(M, path, m, profile, slot, { closed = false, caps = [false, false], seat = [], round = 0.9, id = 0, b = 0, c = 0, u0 = 0 } = {}) {
  M.mark();
  if (M.fine) {
    const by = M.fine * 0.6; profile = plainer(profile, by); const [[s0, t0], [s1, t1]] = profile; if (profile.length === 2 && (Math.hypot(s1 - s0, t1 - t0) < M.fine || Math.abs(s0) + Math.abs(s1) < 1e-3 || Math.abs(t0) + Math.abs(t1) < 1e-3)) return u0; // all of it is narrower than one sees, or nothing stands out any more
    if (path.length > 2) path = closed ? plainer([...path, path[0]], by).slice(0, -1) : plainer(path, by); if (closed && path.length < 3) return u0;
  }
  if (M.cuts) path = path.flatMap((a, i) => { const b = path[(i + 1) % path.length]; if (i === path.length - 1 && !closed) return [a]; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; return Math.hypot(...d) < 1.6 ? [a] : [a, ...M.cuts(a, b, unit(cross(d, m))).map((t) => mix(a, b, t))]; });
  const N = path.length, segs = closed ? N : N - 1, way = [], P = (q, s, t, x) => [0, 1, 2].map((k) => q[k] + m[k] * s + x[k] * t);
  for (let i = 0; i < segs; i++) { const p = path[i], q = path[(i + 1) % N]; way.push(unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]])); }
  const side = way.map((d) => cross(d, m)), joint = path.map((_, i) => { const a = side[closed ? (i + segs - 1) % segs : Math.max(0, i - 1)], b2 = side[i % segs] && (closed || i < segs) ? side[i % segs] : side[segs - 1], k = 1 + dot(a, b2); return a.map((v, j) => (v + b2[j]) / Math.max(k, 0.12)); });
  const curve = path.map((_, i) => { const a = way[closed ? (i + segs - 1) % segs : i - 1], b2 = way[closed ? i % segs : i]; return !!a && !!b2 && i <= segs && dot(a, b2) > (M.level === 2 ? 0.7 : 0.86); });
  // The normals of the profile: of each piece, and smoothed where two pieces meet at a small angle.
  const K = profile.length, flat = profile.slice(0, -1).map((p, i) => { const q = profile[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; }), at = (i, end) => { const a = flat[i], o = flat[end ? i + 1 : i - 1]; if (!o || a[0] * o[0] + a[1] * o[1] < round) return a; const l = Math.hypot(a[0] + o[0], a[1] + o[1]); return [(a[0] + o[0]) / l, (a[1] + o[1]) / l]; };
  const run = [0]; profile.forEach((p, i) => { if (i) run.push(run[i - 1] + Math.hypot(p[0] - profile[i - 1][0], p[1] - profile[i - 1][1])); });
  let u = u0;
  for (let i = 0; i < segs; i++) {
    const a = path[i], j = (i + 1) % N, z = path[j], l = Math.hypot(z[0] - a[0], z[1] - a[1], z[2] - a[2]), xa = curve[i] ? unit(joint[i]) : side[i], xz = curve[j] ? unit(joint[j]) : side[i];
    for (let k = 0; k < K - 1; k++) {
      const [s0, t0] = profile[k], [s1, t1] = profile[k + 1], n0 = at(k, false), n1 = at(k, true), n = (w, x) => unit([0, 1, 2].map((q) => m[q] * w[0] + x[q] * w[1]));
      const v = [[P(a, s0, t0, joint[i]), n(n0, xa), u, run[k]], [P(z, s0, t0, joint[j]), n(n0, xz), u + l, run[k]], [P(z, s1, t1, joint[j]), n(n1, xz), u + l, run[k + 1]], [P(a, s1, t1, joint[i]), n(n1, xa), u, run[k + 1]]].map(([p, nn, x, y]) => M.corner(p, nn, slot, x, y, id, 1, 1, b, c));
      M.tri(v[0], v[1], v[2]); M.tri(v[0], v[2], v[3]);
    }
    u += l;
  }
  const whole = [...(Math.hypot(profile[0][0] - profile[K - 1][0], profile[0][1] - profile[K - 1][1]) < 1e-6 ? profile.slice(1) : profile), ...seat], lid = (i, d, flip) => { const n = flip ? d.map((v) => -v) : d, e = whole.map(([s, t]) => M.corner(P(path[i], s, t, joint[i]), n, slot)); for (const [a, b, c] of ears(whole.map(([s, t]) => [t, s]))) if (flip) M.tri(e[a], e[b], e[c]); else M.tri(e[a], e[c], e[b]); };
  if (!closed && K > 2) { if (caps[0]) lid(0, way[0], true); if (caps[1]) lid(N - 1, way[segs - 1], false); }
  return u;
}
