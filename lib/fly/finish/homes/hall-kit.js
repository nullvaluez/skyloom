import earcut from 'earcut';
import { ADVANCE, CELL, GLYPHS } from './glyphs.js';

/**
 * The bricks halls are built from (halls.js): faces with a surface each, written
 * into the arrays hall-shader.js draws. Lengths in metres round the hall's own
 * anchor, x east, y up from its floor, z south. Worker side, pure.
 */
export const SURF = { wall: 0, shop: 1, office: 2, school: 3, dock: 4, store: 5, flats: 6, church: 7, deck: 8, seam: 9, shingle: 10, tile: 11, unit: 12, glass: 13, lit: 14, paint: 15, awning: 16, glyph: 17, bus: 18, barn: 19, rows: 20, gravel: 21, mesh: 22 };
/** Whole numbers a metre, for plan, height and place on a surface. */
export const FINE = 50;
/** Fields of the drawing: name, array type, numbers a vertex. All go to the graphics card normalised: bytes read as whole numbers would have its program built twice. */
export const FIELDS = { position: [Int16Array, 4], aSite: [Uint16Array, 2], aFace: [Int8Array, 4], aSpan: [Int16Array, 4], aSkin: [Uint8Array, 4], aPaint: [Uint8Array, 4], aPaint2: [Uint8Array, 4] };

export class Bricks {
  constructor() { this.n = 0; this.idx = []; this.out = Object.fromEntries(Object.keys(FIELDS).map((k) => [k, []])); this.pen = { surf: 0, a: 0, b: 0, seed: 0, rgb: [200, 200, 200], rgb2: [200, 200, 200], near: 0, glow: 0, size: 10 }; }
  /** From now on: the anchor's place in the tile (0..1) and the building's number. */
  site(u, v, seed) { this.u = Math.round(u * 65535); this.v = Math.round(v * 65535); this.pen.seed = seed & 255; }
  /** Corners a, b (foot, u from u0 to u1), c, d (top); n: the way it looks. near: seen from close by only. */
  quad(a, b, c, d, n, [u0, v0, u1, v1], L = 0, H = 0, pen = {}) {
    const q = { ...this.pen, ...pen }, o = this.out, at = [[a, u0, v0], [b, u1, v0], [c, u1, v1], [d, u0, v1]], s = (v) => Math.max(-32767, Math.min(32767, Math.round(v * FINE)));
    for (const [p, u, v] of at) {
      o.position.push(s(p[0]), s(p[1]), s(p[2]), 0); o.aSite.push(this.u, this.v); o.aFace.push(Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127), q.near ? 127 : 0);
      o.aSpan.push(s(u), s(v), s(L), s(H)); o.aSkin.push(q.surf, q.a, q.b, q.seed); o.aPaint.push(q.rgb[0], q.rgb[1], q.rgb[2], q.glow); o.aPaint2.push(q.rgb2[0], q.rgb2[1], q.rgb2[2], q.size);
    }
    const i = this.n; this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); this.n += 4;
  }
  /** A wall over the plan line a, b with the solid on its left as one walks (area > 0); u counts from the left of who looks at it. */
  wall(a, b, y0, y1, pen, v0 = y0) { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.05) return; this.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [dz / l, 0, -dx / l], [0, v0, l, v0 + y1 - y0], l, y1, pen); }
  /** A level plan: rings [[x, z]..], the first the outer one. axis: [cos, sin] its seams follow. */
  deck(rings, y, pen, [c, s] = [1, 0], up = 1) {
    const flat = [], holes = []; rings.forEach((r, i) => { if (i) holes.push(flat.length / 2); for (const p of r) flat.push(p[0], p[1]); });
    const q = { ...this.pen, ...pen }, o = this.out, f = (v) => Math.max(-32767, Math.min(32767, Math.round(v * FINE))), from = this.n;
    for (let i = 0; i < flat.length; i += 2) { const x = flat[i], z = flat[i + 1]; o.position.push(f(x), f(y), f(z), 0); o.aSite.push(this.u, this.v); o.aFace.push(0, 127 * up, 0, q.near ? 127 : 0); o.aSpan.push(f(x * c + z * s), f(z * c - x * s), 0, 0); o.aSkin.push(q.surf, q.a, q.b, q.seed); o.aPaint.push(...q.rgb, q.glow); o.aPaint2.push(...q.rgb2, q.size); this.n++; }
    for (const i of earcut(flat, holes.length ? holes : null)) this.idx.push(from + i);
  }
  /** A box of w along the direction (c, s) and d across, its middle at x, z. Which faces: sides on, lid on. */
  box(x, z, [c, s], w, d, y0, y1, pen, lid = pen, under = false) {
    const p = (u, v) => [x + u * c - v * s, z + u * s + v * c], r = [p(-w / 2, -d / 2), p(w / 2, -d / 2), p(w / 2, d / 2), p(-w / 2, d / 2)];
    if (pen) r.forEach((a, i) => this.wall(a, r[(i + 1) % 4], y0, y1, pen, 0));
    if (lid) this.quad([r[3][0], y1, r[3][1]], [r[2][0], y1, r[2][1]], [r[1][0], y1, r[1][1]], [r[0][0], y1, r[0][1]], [0, 1, 0], [0, 0, w, d], w, d, lid);
    if (under) this.quad([r[0][0], y0, r[0][1]], [r[1][0], y0, r[1][1]], [r[2][0], y0, r[2][1]], [r[3][0], y0, r[3][1]], [0, -1, 0], [0, 0, w, d], w, d, under);
  }
  /** Round or pointed: n sides from radius r0 at y0 to r1 at y1. */
  cone(x, z, n, r0, r1, y0, y1, pen, turn = 0) {
    const at = (r, i) => { const a = turn + (i / n) * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; }, side = (2 * Math.PI * Math.max(r0, r1)) / n, slope = (r0 - r1) / Math.max(0.01, y1 - y0);
    for (let i = 0; i < n; i++) { const a = at(r0, i), b = at(r0, i + 1), c = at(r1, i + 1), d = at(r1, i), m = turn + ((i + 0.5) / n) * Math.PI * 2, l = Math.hypot(1, slope); this.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [d[0], y1, d[1]], [c[0], y1, c[1]], [Math.cos(m) / l, slope / l, Math.sin(m) / l], [side * (n - i), 0, side * (n - i - 1), y1 - y0], side * n, y1 - y0, pen); }
  }
  /** A roof of two slopes over a rectangle: ridge along (c, s), over: metres it stands out. */
  gable(x, z, [c, s], w, d, y0, rise, pen, wall, over = 0.35) {
    const p = (u, y, v) => [x + u * c - v * s, y, z + u * s + v * c], l = Math.hypot(d / 2, rise), low = y0 - (over * rise) / (d / 2);
    for (const k of [-1, 1]) { const e = k * (d / 2 + over), a = p(-w / 2 - over, low, e), b = p(w / 2 + over, low, e), t = p(w / 2 + over, y0 + rise, 0), q = p(-w / 2 - over, y0 + rise, 0), n = [(-k * s * rise) / l, d / 2 / l, (k * c * rise) / l]; this.quad(k > 0 ? a : b, k > 0 ? b : a, k > 0 ? t : q, k > 0 ? q : t, n, [0, 0, w + 2 * over, l + over], w, l + over, pen); }
    if (wall) for (const k of [-1, 1]) { const a = p((k * w) / 2, y0, -d / 2), b = p((k * w) / 2, y0, d / 2), t = p((k * w) / 2, y0 + rise, 0); this.quad(k > 0 ? b : a, k > 0 ? a : b, t, t, [k * c, 0, k * s], [0, y0, d, y0 + rise], d, y0 + rise, wall); }
  }
  /** Letters on a wall: mid: the middle of their foot [x, y, z], n: the way they look [x, z], size: height of a capital. most: width they may take. */
  text(words, [x, y, z], [nx, nz], size, rgb, most = 99, pen = {}) {
    const list = [...words].map((ch) => GLYPHS.get(ch) ?? GLYPHS.get(ch.toUpperCase())).filter((g) => g !== undefined), wide = list.reduce((s, g) => s + ADVANCE[g], 0) * size; if (!list.length) return 0;
    const k = Math.min(1, most / wide), S = size * k, rx = nz, rz = -nx; let u = (-wide * k) / 2; // rx, rz: the right hand of who reads it
    for (const g of list) { const a = ADVANCE[g] * S; if (g) { const w = CELL.w * S, h = CELL.h * S, l = u + a / 2 - w / 2, y0 = y - CELL.foot * S, p = (t, v) => [x + rx * t, v, z + rz * t], col = g % CELL.cols, row = Math.floor(g / CELL.cols); this.quad(p(l, y0), p(l + w, y0), p(l + w, y0 + h), p(l, y0 + h), [nx, 0, nz], [col, row + 1, col + 1, row], S, 0, { surf: SURF.glyph, rgb, near: 0, ...pen }); } u += a; }
    return wide * k;
  }
  arrays() { return { n: this.n, idx: Uint32Array.from(this.idx), ...Object.fromEntries(Object.entries(this.out).map(([k, v]) => [k, FIELDS[k][0].from(v)])) }; }
}
