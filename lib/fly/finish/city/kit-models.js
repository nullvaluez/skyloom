import { BufferAttribute, BufferGeometry } from 'three';
import { BLOCK_FAR, BLOCK_MODELS } from './blocks/pieces.js';
import { PIECES } from './kit.js';

/**
 * The shapes of the roof pieces (kit.js), a few dozen triangles each, in metres:
 * x along the building, y up from the deck, z across. Built once at start; no
 * download. Every vertex carries a colour, how much of the building's paint it
 * takes, and a finish the shader draws (kit-layer.js).
 */
export const FINISH = { plain: 0, louvre: 1, fan: 2, solar: 3, wood: 4, glass: 5, lamp: 6, pad: 7, leaf: 8, panel: 9 };
const srgb = (hex) => [1, 3, 5].map((i) => { const s = parseInt(hex.slice(i, i + 2), 16) / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
const STEEL = '#8d9192', PALE = '#c9cbc8', DARK = '#3a3d40', TIN = '#a7adb0', WOOD = '#7c614a', TERRA = '#a8593a', RUST = '#6a5145';

class Shape {
  pos = []; nor = []; col = []; uv = [];
  /** Corners in order round a flat face, seen from outside, anticlockwise. */
  face(points, { c = PALE, tint = 0, finish = 'plain', uv = null } = {}) {
    const [a, b, d] = points, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
    const rgb = srgb(c);
    for (let i = 1; i + 1 < points.length; i++) for (const k of [0, i, i + 1]) {
      const p = points[k], shade = 0.62 + 0.38 * Math.min(1, Math.max(0, p[1]) / 1.1 + (n[1] > 0.5 ? 0.6 : 0)); // darker where it meets the deck
      this.pos.push(...p); this.nor.push(...n); this.col.push(rgb[0] * shade, rgb[1] * shade, rgb[2] * shade, tint); this.uv.push(...(uv ? uv[k] : [0, 0]), FINISH[finish]);
    }
    return this;
  }
  /** A box between two corners; `top` and `skip` say what its lid is and which sides are left out (l r f b t). */
  box(x0, y0, z0, x1, y1, z1, look = {}, { top = look, skip = '' } = {}) {
    const h = y1 - y0, w = x1 - x0, d = z1 - z0, s = (len) => [[0, 0], [len, 0], [len, h], [0, h]];
    if (!skip.includes('f')) this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], { uv: s(w), ...look });
    if (!skip.includes('b')) this.face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], { uv: s(w), ...look });
    if (!skip.includes('r')) this.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], { uv: s(d), ...look });
    if (!skip.includes('l')) this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], { uv: s(d), ...look });
    if (!skip.includes('t')) this.face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], { uv: [[0, 0], [w, 0], [w, d], [0, d]], ...top });
    return this;
  }
  /** A turned body: rings of [radius, height], n sides; closed at the top when its last radius is not 0, unless cap is null. */
  turn(cx, cz, rings, n, look = {}, cap = look) {
    const at = (r, y, k) => { const a = (k / n) * 2 * Math.PI; return [cx + Math.cos(a) * r, y, cz - Math.sin(a) * r]; };
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) {
      const [r0, y0] = rings[i], [r1, y1] = rings[i + 1], arc = (2 * Math.PI) / n, u = [k * arc * r0, (k + 1) * arc * r0];
      if (r1 < 0.01) this.face([at(r0, y0, k), at(r0, y0, k + 1), at(0, y1, k)], { uv: [[u[0], 0], [u[1], 0], [u[0], y1 - y0]], ...look });
      else this.face([at(r0, y0, k), at(r0, y0, k + 1), at(r1, y1, k + 1), at(r1, y1, k)], { uv: [[u[0], 0], [u[1], 0], [u[1], y1 - y0], [u[0], y1 - y0]], ...look });
    }
    const [r, y] = rings.at(-1);
    if (r >= 0.01 && cap) this.face(Array.from({ length: n }, (_, k) => at(r, y, k)), { uv: Array.from({ length: n }, (_, k) => [Math.cos((k / n) * 2 * Math.PI), Math.sin((k / n) * 2 * Math.PI)]), ...cap });
    return this;
  }
  fan(cx, cz, y, r, n = 10) { return this.turn(cx, cz, [[r * 1.12, y - 0.12], [r * 1.12, y + 0.16]], n, { c: STEEL }, { c: DARK, finish: 'fan' }); }
  /** A thin bar between two points, square in section. */
  bar(a, b, t, look = { c: DARK }) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), e = d.map((q) => q / l), up = Math.abs(e[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const s = [e[1] * up[2] - e[2] * up[1], e[2] * up[0] - e[0] * up[2], e[0] * up[1] - e[1] * up[0]], sl = Math.hypot(...s), u = s.map((q) => (q / sl) * t), v = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]];
    const p = (o, i, j) => [o[0] + u[0] * i + v[0] * j, o[1] + u[1] * i + v[1] * j, o[2] + u[2] * i + v[2] * j];
    for (const [i, j, k, m] of [[1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1]]) this.face([p(a, i, j), p(a, k, m), p(b, k, m), p(b, i, j)].reverse(), look);
    return this;
  }
  build() {
    const g = new BufferGeometry(), u8 = (v) => Uint8Array.from(v, (x) => Math.round(Math.min(1, Math.max(0, x)) * 255));
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(Int8Array.from(this.nor, (x) => Math.round(x * 127)), 3, true));
    g.setAttribute('aPaint', new BufferAttribute(u8(this.col), 4, true)); // linear rgb, share of the building's paint
    g.setAttribute('aFinish', new BufferAttribute(new Float32Array(this.uv), 3)); // metres on the face, finish
    return g;
  }
}

const own = { c: '#ffffff', tint: 1 }, lid = { c: '#9a9a98' };
const MODELS = {
  stairs: (s) => { // a stair head with a sloping back
    const x0 = -1.25, x1 = 1.25, zb = -2.1, zf = 1.5, hf = 2.6, hb = 1.15;
    s.face([[x0, 0, zf], [x1, 0, zf], [x1, hf, zf], [x0, hf, zf]], own).face([[x1, 0, zb], [x0, 0, zb], [x0, hb, zb], [x1, hb, zb]], own);
    s.face([[x1, 0, zf], [x1, 0, zb], [x1, hb, zb], [x1, hf, -0.4], [x1, hf, zf]], own).face([[x0, 0, zb], [x0, 0, zf], [x0, hf, zf], [x0, hf, -0.4], [x0, hb, zb]], own);
    s.face([[x0, hf, zf], [x1, hf, zf], [x1, hf, -0.4], [x0, hf, -0.4]], lid).face([[x0, hf, -0.4], [x1, hf, -0.4], [x1, hb, zb], [x0, hb, zb]], lid);
    s.box(-0.5, 0, zf, 0.5, 2.05, zf + 0.05, { c: '#4a4f52' }).box(-0.12, 2.15, zf, 0.12, 2.3, zf + 0.16, { c: '#ffd9a0', finish: 'lamp' });
  },
  lift: (s) => s.box(-2.3, 0, -2.9, 2.3, 4.1, 2.9, own, { top: lid }).box(-2.45, 4.1, -3.05, 2.45, 4.35, 3.05, { c: '#b9b5ac' }, { top: lid })
    .box(-1.5, 1.6, 2.9, 0.4, 3.2, 2.95, { c: '#6d7274', finish: 'louvre' }).box(0.9, 0, 2.9, 1.9, 2.1, 2.95, { c: '#4a4f52' }).box(2.3, 1.4, -1.6, 2.36, 3.0, 0.9, { c: '#6d7274', finish: 'louvre' }).turn(-0.9, -1.2, [[0.45, 4.35], [0.45, 5.1]], 8, { c: TIN }),
  tank: (s) => { // timber staves, iron hoops and a cone on steel legs
    for (const [x, z] of [[-1.35, -1.35], [1.35, -1.35], [1.35, 1.35], [-1.35, 1.35]]) s.box(x - 0.11, 0, z - 0.11, x + 0.11, 2.7, z + 0.11, { c: RUST }, { skip: 't' });
    s.bar([-1.35, 0.3, 1.35], [1.35, 2.5, 1.35], 0.05, { c: RUST }).bar([1.35, 0.3, -1.35], [-1.35, 2.5, -1.35], 0.05, { c: RUST }).bar([1.35, 0.3, 1.35], [1.35, 2.5, -1.35], 0.05, { c: RUST }).bar([-1.35, 0.3, -1.35], [-1.35, 2.5, 1.35], 0.05, { c: RUST });
    s.box(-1.75, 2.62, -1.75, 1.75, 2.82, 1.75, { c: RUST }).turn(0, 0, [[1.82, 2.82], [1.76, 6.15]], 14, { c: WOOD, finish: 'wood' }).turn(0, 0, [[2.0, 6.1], [0, 7.45]], 14, { c: '#57534d' });
  },
  panels: (s) => s.box(-1.9, 0, -1.2, 1.9, 0.55, 1.2, { c: DARK }).box(-2, 0.55, -1.3, 2, 2.95, 1.3, { c: '#d6d2c2', finish: 'panel' }).box(1.2, 2.95, -0.4, 1.9, 3.1, 0.4, { c: PALE }),
  cistern: (s) => { for (const x of [-0.85, 0.85]) s.turn(x, 0, [[0.62, 0.35], [0.78, 0.75], [0.76, 1.5], [0.5, 1.72]], 10, { c: '#3f74a8' }).turn(x, 0, [[0.5, 1.72], [0.42, 1.86]], 10, { c: '#5b8dbd' }); s.box(-1.7, 0, -0.8, 1.7, 0.36, 0.8, { c: '#8f8b84' }); },
  chiller: (s) => { s.box(-3.4, 0.25, -1.1, 3.4, 2.35, 1.1, { c: PALE, finish: 'louvre' }, { top: { c: TIN } }).box(-3.3, 0, -0.9, 3.3, 0.25, 0.9, { c: DARK }, { skip: 't' }); for (const x of [-2.55, -0.85, 0.85, 2.55]) s.fan(x, 0, 2.5, 0.72); },
  cooler: (s) => s.box(-2, 0.4, -2, 2, 1.9, 2, { c: '#9da39f', finish: 'louvre' }, { skip: 't' }).box(-2, 1.9, -2, 2, 3.5, 2, { c: '#c6c4b8' }).box(-1.9, 0, -1.9, 1.9, 0.4, 1.9, { c: DARK }, { skip: 't' }).turn(0, 0, [[1.75, 3.5], [1.55, 4.0], [1.62, 4.35]], 14, { c: '#b4b3a8' }, { c: DARK, finish: 'fan' }),
  handler: (s) => s.box(-2.1, 0.3, -1, 1.5, 2.1, 1, { c: PALE }, { top: { c: TIN } }).box(-1.9, 0, -0.8, 1.3, 0.3, 0.8, { c: DARK }, { skip: 't' }).box(-2.16, 0.6, -0.8, -2.1, 1.9, 0.8, { c: '#777c7e', finish: 'louvre' }, { skip: 'r' }).box(1.5, 0.7, -0.6, 2.4, 1.7, 0.6, { c: TIN }).box(1.7, 0, -0.45, 2.3, 0.7, 0.45, { c: TIN }, { skip: 't' }).fan(-1.1, 0, 2.2, 0.55, 8),
  units: (s) => { for (const x of [-1.15, 0, 1.15]) s.box(x - 0.45, 0.12, -0.42, x + 0.45, 0.98, 0.42, { c: '#c2c4c0', finish: 'louvre' }, { top: { c: DARK, finish: 'fan', uv: [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]] } }); s.box(-1.7, 0, -0.36, 1.7, 0.12, 0.36, { c: DARK }); },
  vents: (s) => s.turn(-0.6, 0.2, [[0.14, 0], [0.16, 0.92], [0.3, 1.0], [0, 1.2]], 5, { c: TIN }).turn(0.5, -0.4, [[0.1, 0], [0.1, 1.25]], 4, { c: DARK }).turn(0.45, 0.5, [[0.22, 0], [0.4, 0.5], [0.36, 0.72]], 6, { c: STEEL }),
  skylight: (s) => { s.box(-1.35, 0, -0.85, 1.35, 0.32, 0.85, { c: '#d3d3ce' }, { skip: 't' }); const g = { c: '#5d7480', finish: 'glass' }; s.face([[-1.35, 0.32, 0.85], [1.35, 0.32, 0.85], [1.35, 0.85, 0], [-1.35, 0.85, 0]], { ...g, uv: [[0, 0], [2.7, 0], [2.7, 1], [0, 1]] }).face([[1.35, 0.32, -0.85], [-1.35, 0.32, -0.85], [-1.35, 0.85, 0], [1.35, 0.85, 0]], { ...g, uv: [[0, 0], [2.7, 0], [2.7, 1], [0, 1]] }).face([[1.35, 0.32, 0.85], [1.35, 0.32, -0.85], [1.35, 0.85, 0]], g).face([[-1.35, 0.32, -0.85], [-1.35, 0.32, 0.85], [-1.35, 0.85, 0]], g); },
  solar: (s) => { for (const z of [-1.5, 0.3, 2.1]) { const f = { c: '#16233c', finish: 'solar' }; s.face([[-3.4, 0.25, z], [3.4, 0.25, z], [3.4, 0.75, z - 1.25], [-3.4, 0.75, z - 1.25]], { ...f, uv: [[0, 0], [6.8, 0], [6.8, 1.35], [0, 1.35]] }).face([[3.4, 0.2, z - 1.25], [-3.4, 0.2, z - 1.25], [-3.4, 0.75, z - 1.25], [3.4, 0.75, z - 1.25]], { c: TIN }); } },
  mast: (s) => { s.turn(0, 0, [[0.16, 0], [0.09, 8.6]], 6, { c: STEEL }); for (const [x, z] of [[0.35, 0], [-0.2, 0.3], [-0.2, -0.3]]) s.box(x - 0.1, 5.6, z - 0.12, x + 0.1, 7.5, z + 0.12, { c: '#d8dad8' }); s.box(-0.5, 0, -0.5, 0.5, 0.3, 0.5, { c: DARK }); },
  dish: (s) => { s.turn(0, 0, [[0.07, 0], [0.07, 0.9]], 5, { c: DARK }); const n = 10, at = (r, d, k) => { const a = (k / n) * 2 * Math.PI, x = Math.cos(a) * r, y = Math.sin(a) * r; return [x, 1.25 + y * 0.8 + d * 0.6, 0.15 - y * 0.6 + d * 0.8]; }; for (let k = 0; k < n; k++) s.face([at(0.75, 0.22, k), at(0.75, 0.22, k + 1), at(0, 0, k)].reverse(), { c: '#dcdedb' }).face([at(0.75, 0.22, k), at(0.75, 0.22, k + 1), at(0, 0, k)], { c: '#8f9290' }); },
  chimney: (s) => { s.box(-1.35, 0, -0.36, 1.35, 2.3, 0.36, own).box(-1.45, 2.3, -0.45, 1.45, 2.48, 0.45, { c: '#b7b1a4' }); for (const x of [-1, -0.5, 0, 0.5, 1]) s.turn(x, 0, [[0.15, 2.48], [0.12, 3.05]], 4, { c: TERRA }, { c: DARK }); },
  dormer: (s) => { const z = { c: '#4d555c' }; s.box(-0.62, 0, -1.25, 0.62, 1.75, 0.1, z, { skip: 'f', top: { c: '#5f686f' } }).face([[-0.62, 0, 0.1], [0.62, 0, 0.1], [0.62, 1.75, 0.1], [-0.62, 1.75, 0.1]], { c: '#e4dfd2' }).face([[-0.4, 0.25, 0.14], [0.4, 0.25, 0.14], [0.4, 1.5, 0.14], [-0.4, 1.5, 0.14]], { c: '#242c33', finish: 'glass', uv: [[0, 0], [0.8, 0], [0.8, 1.25], [0, 1.25]] }).box(-0.74, 1.75, -1.25, 0.74, 1.88, 0.24, { c: '#69727a' }); },
  helipad: (s) => { s.turn(0, 0, [[9.2, 0], [9.2, 0.45]], 20, { c: '#8a8c8b' }, { c: '#5d625f', finish: 'pad' }); for (let k = 0; k < 8; k++) { const a = (k / 8) * 2 * Math.PI + 0.2, x = Math.cos(a) * 9.0, z = Math.sin(a) * 9.0; s.box(x - 0.12, 0.45, z - 0.12, x + 0.12, 0.65, z + 0.12, { c: '#9dffb8', finish: 'lamp' }); } },
  terrace: (s) => {
    s.box(-3.2, 0, -2.4, 3.2, 0.14, 2.4, { c: '#8d6f51' }, { top: { c: '#9c7c5b', finish: 'wood' } });
    for (const [a, b, c, d] of [[-3.2, -2.4, 3.2, -1.8], [-3.2, -1.8, -2.6, 2.4]]) s.box(a, 0.14, b, c, 0.75, d, { c: '#5e5a55' }, { top: { c: '#3d5a2a', finish: 'leaf' } });
    for (const [x, z] of [[-1.2, 0.2], [1.5, 0.8]]) s.turn(x, z, [[0.05, 0.14], [0.05, 2.2]], 4, { c: DARK }).turn(x, z, [[1.35, 2.05], [0, 2.75]], 8, { c: '#d9cfb6' }).turn(x, z, [[0.45, 0.8], [0.45, 0.86]], 8, { c: '#bdb5a6' });
    s.box(2.9, 0.14, -1.7, 3.05, 2.3, -1.55, { c: DARK }).box(2.86, 2.3, -1.74, 3.09, 2.55, -1.51, { c: '#ffd39a', finish: 'lamp' }).box(-2.5, 0.75, 2.1, -2.3, 1.0, 2.3, { c: '#ffd39a', finish: 'lamp' });
  },
  garden: (s) => {
    s.box(-4, 0, -3, 4, 0.35, 3, { c: '#6b675f' }, { top: { c: '#4a6630', finish: 'leaf' } });
    for (const [x, z, r, h] of [[-2.6, -1.4, 1.1, 2.9], [0.4, 1.5, 0.9, 2.3], [2.7, -0.8, 1.2, 3.2], [2.2, 1.9, 0.7, 1.7], [-1.2, 1.2, 0.6, 1.4]]) s.turn(x, z, [[0.09, 0.3], [0.09, h * 0.45]], 4, { c: '#4b3a2c' }).turn(x, z, [[r * 0.55, h * 0.38], [r, h * 0.62], [r * 0.7, h * 0.88], [0, h]], 7, { c: '#3f5c2a', finish: 'leaf' });
  },
  crane: (s) => s.box(-1.2, 0, -1.2, 1.2, 0.35, 1.2, { c: DARK }).box(-0.9, 0.35, -0.9, 0.9, 2.1, 0.9, { c: '#d9d4c4' }).bar([0, 1.9, 0], [6.5, 3.4, 0], 0.22, { c: '#c9c4b5' }).bar([6.5, 3.4, -1.2], [6.5, 3.4, 1.2], 0.1, { c: STEEL }).box(-2.3, 1.2, -0.7, -0.9, 1.9, 0.7, { c: STEEL }),
};

// The same outline and colours in a fifth of the triangles, from FAR_FROM_M on (kit-layer.js), where a leg or a pot is a pixel wide.
const FAR = {
  tank: (s) => s.box(-1.35, 0, -1.35, 1.35, 2.7, 1.35, { c: '#4d3c33' }, { skip: 't' }).turn(0, 0, [[1.86, 2.66], [1.78, 6.12]], 8, { c: WOOD }, null).turn(0, 0, [[2.0, 6.1], [0, 7.45]], 8, { c: '#57534d' }),
  lift: (s) => s.box(-2.3, 0, -2.9, 2.3, 4.1, 2.9, own, { skip: 't' }).box(-2.45, 4.1, -3.05, 2.45, 4.35, 3.05, { c: '#b9b5ac' }, { top: lid }),
  chiller: (s) => { s.box(-3.4, 0, -1.1, 3.4, 2.6, 1.1, { c: PALE, finish: 'louvre' }, { top: { c: '#6f7476' } }); },
  cooler: (s) => s.box(-2, 0, -2, 2, 1.9, 2, { c: '#8b908d', finish: 'louvre' }, { skip: 't' }).box(-2, 1.9, -2, 2, 3.5, 2, { c: '#c6c4b8' }).turn(0, 0, [[1.75, 3.5], [1.6, 4.35]], 6, { c: '#b4b3a8' }, { c: DARK }),
  handler: (s) => s.box(-2.15, 0, -1, 1.5, 2.2, 1, { c: PALE }, { top: { c: '#989ea1' } }).box(1.5, 0.35, -0.6, 2.4, 1.7, 0.6, { c: TIN }, { skip: 'l' }),
  units: (s) => s.box(-1.62, 0, -0.42, 1.62, 0.98, 0.42, { c: '#aeb0ac', finish: 'louvre' }, { top: { c: '#4b4e50' } }),
  chimney: (s) => s.box(-1.4, 0, -0.38, 1.4, 2.48, 0.38, own, { top: { c: '#b7b1a4' } }).box(-1.12, 2.48, -0.1, 1.12, 3.0, 0.1, { c: '#8f6a55' }),
  garden: (s) => { s.box(-4, 0, -3, 4, 0.35, 3, { c: '#6b675f' }, { top: { c: '#4a6630', finish: 'leaf' } }); for (const [x, z, r, h] of [[-2.6, -1.4, 1.1, 2.9], [0.4, 1.5, 0.9, 2.3], [2.7, -0.8, 1.2, 3.2]]) s.turn(x, z, [[r * 0.55, h * 0.3], [r, h * 0.62], [0, h]], 5, { c: '#3f5c2a', finish: 'leaf' }); },
};
export const FAR_FROM_M = 600;

const built = (models) => PIECES.map(({ name }) => { if (!models[name]) return null; const s = new Shape(); models[name](s); return s.build(); });
/** One geometry a piece, in the order of PIECES; of the far level null where a piece has none. */
export const kitModels = () => built({ ...MODELS, ...BLOCK_MODELS });
export const kitFarModels = () => built({ ...FAR, ...BLOCK_FAR });
