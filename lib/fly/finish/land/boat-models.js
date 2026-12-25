import { BufferAttribute, BufferGeometry } from 'three';
import { KIND, VESSELS } from './boat-kinds.js';
export { KIND, VESSELS };

/**
 * Eight kinds of vessel as one geometry, true metres, bow toward -z, waterline at
 * y = 0. An instance shows one of them; the vertex shader folds the others away.
 * aPart: kind, light it gives at night, 1 where the owner's colour goes.
 */
const WHITE = [0.62, 0.63, 0.62], GLASS = [0.02, 0.028, 0.035], DARK = [0.03, 0.032, 0.035], DECK = [0.20, 0.17, 0.14], STEEL = [0.24, 0.25, 0.25], RED = [0.26, 0.03, 0.02];
const CARGO = [[0.30, 0.035, 0.02], [0.02, 0.07, 0.22], [0.42, 0.42, 0.40], [0.03, 0.16, 0.10], [0.42, 0.17, 0.02], [0.09, 0.10, 0.12], [0.25, 0.02, 0.03], [0.05, 0.22, 0.30]];

class Builder {
  constructor() { this.p = []; this.c = []; this.a = []; this.kind = 0; }
  tri(a, b, c, colour, glow = 0, own = 0) { for (const v of [a, b, c]) { this.p.push(...v); this.c.push(...colour); this.a.push(this.kind, glow, own); } }
  quad(a, b, c, d, colour, glow, own) { this.tri(a, b, c, colour, glow, own); this.tri(a, c, d, colour, glow, own); }
  /** A block from x0..x1, y0..y1, z0..z1; taper narrows its top. Its walls are darker at the foot by shade alone. */
  box(x0, x1, y0, y1, z0, z1, colour, { top = colour, glow = 0, own = 0, taper = 0, rake = 0 } = {}) {
    const X0 = x0 + taper, X1 = x1 - taper, Z0 = z0 + rake, Z1 = z1 - taper, lo = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], hi = [[X0, y1, Z0], [X1, y1, Z0], [X1, y1, Z1], [X0, y1, Z1]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(lo[j], lo[i], hi[i], hi[j], colour, glow, own); }
    this.quad(hi[3], hi[2], hi[1], hi[0], top, 0, own);
  }
  /** A deck house with a band of windows round it. */
  house(x0, x1, y0, y1, z0, z1, colour, { rows = 1, glow = 0.8, own = 0, top, rake = 0 } = {}) {
    this.box(x0, x1, y0, y1, z0, z1, colour, { own, top, rake });
    const h = (y1 - y0) / rows;
    for (let r = 0; r < rows; r++) this.box(x0 - 0.06, x1 + 0.06, y0 + h * (r + 0.42), y0 + h * (r + 0.8), z0 + rake * ((r + 0.42) / rows) - 0.06, z1 + 0.06, GLASS, { glow });
  }
  /** A hull lofted from stern to bow. stations: [z share 0 stern .. 1 bow, half beam at the water, half beam at the deck, deck height]. */
  hull(long, stations, side, deck, own = 0, boot = null) {
    const at = ([t, w, d, h]) => ({ z: long / 2 - t * long, w, d, h, zd: long / 2 - t * long - (t > 0.98 ? h * 0.35 : 0) }), s = stations.map(at);
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1], b = s[i];
      for (const x of [1, -1]) {
        const mid = (q, f) => [x * (q.w + (q.d - q.w) * f), -0.6 + (q.h + 0.6) * f, q.z + (q.zd - q.z) * f], wall = (f0, f1, c, o) => { const q = [mid(a, f0), mid(b, f0), mid(b, f1), mid(a, f1)]; this.quad(...(x > 0 ? q : q.reverse()), c, 0, o); };
        if (boot) { wall(0, 0.22, boot, 0); wall(0.22, 1, side, own); } else wall(0, 1, side, own);
      }
      this.quad([-a.d, a.h, a.zd], [a.d, a.h, a.zd], [b.d, b.h, b.zd], [-b.d, b.h, b.zd], deck);
    }
    const a = s[0]; this.quad([a.w, -0.6, a.z], [a.d, a.h, a.z], [-a.d, a.h, a.z], [-a.w, -0.6, a.z], side, 0, own);
  }
  lamp(x, y, z, size, colour, glow) { this.box(x - size, x + size, y - size, y + size, z - size, z + size, colour, { glow }); }
}

function ferry(b) { // double-ended, the owner's colour from the waterline to the bridge
  b.hull(94, [[0, 2, 5, 5], [0.06, 6.5, 8.5, 4.6], [0.16, 9.6, 10.5, 4.4], [0.5, 10.2, 10.5, 4.4], [0.84, 9.6, 10.5, 4.4], [0.94, 6.5, 8.5, 4.6], [1, 2, 5, 5]], [0.35, 0.35, 0.34], DECK, 1, DARK);
  b.house(-9.8, 9.8, 4.4, 9.2, -39, 39, [0.35, 0.35, 0.34], { own: 1, glow: 0.7 });
  b.house(-9.2, 9.2, 9.2, 13.4, -34, 34, [0.35, 0.35, 0.34], { own: 1, glow: 0.9, top: [0.30, 0.31, 0.32] });
  for (const e of [-1, 1]) { b.house(-5, 5, 13.4, 16.6, e * 26 - 3, e * 26 + 3, WHITE, { glow: 0.25 }); b.box(-0.3, 0.3, 16.6, 25, e * 26 - 0.3, e * 26 + 0.3, STEEL); b.lamp(0, 25.3, e * 26, 0.55, WHITE, 5); }
  for (const e of [-1, 1]) b.box(-1.8, 1.8, 13.4, 20, e * 7 - 2.4, e * 7 + 2.4, DARK, { taper: 0.25 });
}
function container(b) {
  b.hull(292, [[0, 13, 20, 15], [0.05, 18, 21, 14.6], [0.16, 21, 21, 14], [0.76, 21, 21, 14], [0.9, 13, 18, 15.5], [0.97, 4, 11, 18], [1, 0.6, 5, 19]], [0.022, 0.035, 0.065], DECK, 1, RED);
  b.house(-19.5, 19.5, 14, 44, 82, 96, WHITE, { rows: 8, glow: 0.45 }); b.house(-21, 21, 44, 47.5, 83, 92, WHITE, { glow: 0.12 }); b.box(-0.6, 0.6, 47.5, 58, 87, 88.2, STEEL); b.lamp(0, 58.4, 87.6, 0.9, WHITE, 6);
  b.box(-5, 5, 14, 48, 108, 118, CARGO[1]); b.box(-0.5, 0.5, 18, 32, -134, -133, STEEL); b.lamp(0, 32.4, -133.5, 0.8, WHITE, 6);
  let n = 7; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let bay = 0; bay < 18; bay++) {
    const z = bay < 15 ? 78 - bay * 13.4 - 12.4 : 100 + (bay - 15) * 13.4 + (bay === 15 ? 20 : 20), half = bay > 12 && bay < 15 ? 13 + (14 - bay) * 3 : 20; if (z > 132) continue;
    const base = 9 + Math.floor(rnd() * 5) * 2.6;
    for (let c = 0; c < 8; c++) { const w = half / 4, x = -half + c * w; b.box(x + 0.06, x + w - 0.06, 14, 14 + Math.max(2.6, base - Math.floor(rnd() * 3) * 2.6), z, z + 12.2, CARGO[Math.floor(rnd() * 8)], { top: CARGO[Math.floor(rnd() * 8)] }); }
  }
}
function tug(b) { // pushing a barge of sand
  const S = 47; // the tug's middle, aft
  b.box(-9, 9, -0.8, 3.4, -61, 33, [0.12, 0.045, 0.028], { top: [0.10, 0.06, 0.04], rake: 5 });
  const sand = [0.30, 0.24, 0.15];
  for (let i = 0; i < 4; i++) { const z = -52 + i * 20, top = [0, 7.8, z + 9], c = [[-7, 3.4, z], [-7, 3.4, z + 18], [7, 3.4, z + 18], [7, 3.4, z]]; for (let q = 0; q < 4; q++) b.tri(c[q], c[(q + 1) % 4], top, sand); }
  const hull = new Builder(); hull.kind = b.kind; hull.hull(27, [[0, 3, 3.8, 2.2], [0.15, 4.2, 4.5, 2], [0.6, 4.4, 4.6, 2.4], [0.88, 3, 3.8, 3.4], [1, 1, 2.2, 3.9]], DARK, DECK, 0, RED);
  hull.house(-3, 3, 2.2, 5.2, -7, 4.5, [0.45, 0.30, 0.10], { glow: 0.7 }); hull.house(-2.4, 2.4, 5.2, 8.2, -6.4, -1, WHITE, { glow: 0.2 }); hull.box(-0.9, 0.9, 5.2, 9.6, 0.6, 2.8, RED); hull.box(-0.15, 0.15, 8.2, 14, -3.4, -3.1, STEEL); hull.lamp(0, 14.2, -3.2, 0.35, WHITE, 6); hull.lamp(0, 12.4, -3.2, 0.3, WHITE, 5);
  for (let i = 0; i < hull.p.length; i += 3) b.p.push(hull.p[i], hull.p[i + 1], hull.p[i + 2] + S);
  b.c.push(...hull.c); b.a.push(...hull.a);
}
function sail(b) {
  b.hull(13, [[0, 1.3, 1.5, 1.2], [0.35, 1.8, 2, 1.15], [0.7, 1.35, 1.6, 1.3], [1, 0.05, 0.15, 1.6]], WHITE, [0.36, 0.26, 0.15]);
  b.box(-0.9, 0.9, 1.1, 1.8, -2.6, 1.4, WHITE); b.box(-0.09, 0.09, 1.2, 18.5, -1.4, -1.2, STEEL);
  const cloth = [0.70, 0.69, 0.65];
  for (const x of [-1, 1]) { // the wind fills them to one side
    const main = [[0, 2.4, -1.1], [1.1, 2.5, 5.2], [0, 18, -1.1]], jib = [[0, 2, -6.2], [1.3, 2.4, -0.4], [0, 15.5, -1.3]];
    for (const t of [main, jib]) { const v = x > 0 ? t : [...t].reverse(); b.tri(...v, cloth); }
  }
  b.lamp(0, 18.7, -1.3, 0.14, WHITE, 5);
}
function yacht(b) {
  b.hull(28, [[0, 2.7, 3, 2.3], [0.4, 3, 3.3, 2.6], [0.75, 2.1, 3, 3.1], [1, 0.05, 0.5, 3.9]], WHITE, [0.34, 0.24, 0.14]);
  b.house(-2.6, 2.6, 2.5, 5, -5.5, 9.5, WHITE, { glow: 0.8, rake: 3 }); b.house(-2, 2, 5, 6.9, -1.8, 7, WHITE, { glow: 0.3, rake: 1.6 }); b.box(-0.12, 0.12, 6.9, 9, 3, 3.3, STEEL); b.lamp(0, 9.1, 3.1, 0.22, WHITE, 5);
}
function fast(b) { // a commuter catamaran
  for (const x of [-1, 1]) { b.box(x * 3 - 1.1, x * 3 + 1.1, -0.6, 2.2, -12.5, 13, WHITE, { rake: 3 }); }
  b.box(-4.1, 4.1, 1.4, 2.5, -11.5, 13, WHITE, { top: STEEL, own: 1, rake: 1 }); b.house(-3.7, 3.7, 2.5, 5, -9.5, 9.5, WHITE, { glow: 1, rake: 2.5 }); b.house(-2.2, 2.2, 5, 7.1, -6, -1.5, WHITE, { glow: 0.2, rake: 1 }); b.box(-3.4, 3.4, 5, 5.9, 0, 9, STEEL); b.box(-0.12, 0.12, 7.1, 10, -3, -2.7, STEEL); b.lamp(0, 10.2, -2.9, 0.24, WHITE, 5);
}

function bulk(b) { // five holds with four cranes between them, the house aft; half laden, so its red bottom shows
  b.hull(190, [[0, 9, 14, 13], [0.06, 14, 16, 12.5], [0.18, 16, 16, 12], [0.8, 16, 16, 12], [0.92, 10, 13.5, 13.5], [0.98, 3, 8, 15.5], [1, 0.5, 3.6, 16]], [0.05, 0.05, 0.055], [0.22, 0.085, 0.05], 1, RED);
  b.house(-14.5, 14.5, 12, 29, 66, 79, WHITE, { rows: 5, glow: 0.5 }); b.house(-15.5, 15.5, 29, 32, 67, 76, WHITE, { glow: 0.12 }); b.box(-0.5, 0.5, 32, 42, 70, 71, STEEL); b.lamp(0, 42.3, 70.5, 0.7, WHITE, 6); b.box(-3.5, 3.5, 12, 35, 81, 88, CARGO[1]); b.lamp(0, 24, -88, 0.6, WHITE, 6);
  for (let i = 0; i < 5; i++) { const z = 34 - i * 27; b.box(-8.5, 8.5, 12, 14.4, z - 8.5, z + 8.5, [0.30, 0.13, 0.07], { top: [0.34, 0.16, 0.09] }); if (i === 4) continue; const y = 27; b.box(-1.3, 1.3, 12, y, z - 15, z - 12.4, [0.55, 0.42, 0.10]); b.house(-1.9, 1.9, y - 3, y + 1.6, z - 15.8, z - 11.6, [0.55, 0.42, 0.10], { glow: 0.3 }); b.box(-0.5, 0.5, y - 0.4, y + 0.5, z - 12, z + 11, [0.55, 0.42, 0.10]); }
}
function harbour(b) { // a tug that waits
  b.hull(29, [[0, 4, 4.8, 2.3], [0.15, 4.8, 5, 2.1], [0.6, 4.9, 5, 2.6], [0.88, 3.4, 4.4, 3.8], [1, 1.2, 2.6, 4.4]], DARK, DECK, 0, RED);
  b.house(-3.4, 3.4, 2.4, 5.6, -7.5, 4.5, [0.45, 0.30, 0.10], { glow: 0.7 }); b.house(-2.6, 2.6, 5.6, 8.8, -6.6, -1, WHITE, { glow: 0.3 }); for (const x of [-1, 1]) b.box(x * 1.9 - 0.55, x * 1.9 + 0.55, 5.6, 9.6, 1, 2.6, RED); b.box(-0.15, 0.15, 8.8, 15, -3.4, -3.1, STEEL); b.lamp(0, 15.2, -3.2, 0.35, WHITE, 6);
}

/** The side lights every vessel carries, red to port, green to starboard, white astern. */
function lights(b, { long, beam }, h) { b.lamp(-beam / 2 + 0.4, h, -long * 0.22, 0.28, [0.7, 0.02, 0.01], 6); b.lamp(beam / 2 - 0.4, h, -long * 0.22, 0.28, [0.01, 0.6, 0.12], 6); b.lamp(0, h * 0.8, long * 0.47, 0.25, WHITE, 4); }

export function vesselGeometry() {
  const b = new Builder();
  [ferry, container, tug, sail, yacht, fast, bulk, harbour].forEach((make, kind) => { b.kind = kind; make(b); if (kind < KIND.bulk) lights(b, VESSELS[kind], [13.8, 45, 6, 2, 3.4, 5][kind]); });
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(b.p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(b.c), 3)); g.setAttribute('aPart', new BufferAttribute(new Float32Array(b.a), 3));
  g.computeVertexNormals();
  return g;
}
