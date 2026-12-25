import { ccw, rect } from '../kit.mjs';
import { pointed } from '../span.mjs';

/**
 * Notre-Dame de Paris, 1163 to 1345, the roof and Viollet-le-Duc's spire rebuilt after the fire and open again since December
 * 2024. Wikipedia: 128 m long, 48 m wide, nave 12 m wide and 35 m high, towers 69 m, spire 96 m, west rose 9.6 m and the two of
 * the transept 13 m across. Plan, heights of walls and roofs and the bearing: the map's building parts. x runs from the towers
 * in the west to the apse in the east.
 */
const STONE = { sheet: 'limestone', tint: '#cfc3a9', lit: [0.42, 0, 60] }, FINE = { sheet: 'plain', tint: '#cbbea3', lit: [0.42, 0, 60] }, LEAD = { sheet: 'metal', tint: '#828d95', lit: 0.10 }, DARK = { sheet: 'lampglass', tint: '#23262c' }, GLASS = { sheet: 'plain', tint: '#3d3a46', glow: 0.8, group: 1 };
const W0 = -64, W1 = -46.5, T0 = -5.5, T1 = 8.5, APSE = 45, NAVE = 7.2, AISLE = 20.5;

/** A wheel window: stone spokes over glass, radius r, in the plane z facing +z. */
function rose(k, x, y, z, r, spokes) {
  const near = k.lod === 0, disc = (q, d) => Array.from({ length: near ? 28 : 10 }, (_, i) => { const a = (i / (near ? 28 : 10)) * 2 * Math.PI; return [x + q * Math.cos(a), y + q * Math.sin(a), z + d]; });
  k.use(GLASS).face(disc(r, 0.04)); if (!near) return;
  k.use(FINE); for (let i = 0; i < spokes; i++) { const a = (i / spokes) * 2 * Math.PI; k.beam([x + r * 0.16 * Math.cos(a), y + r * 0.16 * Math.sin(a), z + 0.14], [x + r * Math.cos(a), y + r * Math.sin(a), z + 0.14], 0.17, 0.25, { up: [0, 0, 1], sides: 'tlr' }); }
  for (const q of [0.18, 0.56, 1]) { const c = disc(r * q, 0.16); for (let i = 0; i < c.length; i++) k.beam(c[i], c[(i + 1) % c.length], q === 1 ? 0.55 : 0.22, 0.3, { up: [0, 0, 1], sides: 'tlr' }); }
}
/** A window with a pointed head, `d` before the wall, two lights and a small wheel near by. */
function lancet(k, x, w, y0, y1, z) { const near = k.lod === 0; k.use(GLASS).face(pointed(x, w, y0, y1, { steps: near ? 5 : 2 }).map(([a, b]) => [a, b, z + 0.04])); if (near) k.use(FINE).beam([x, y0, z + 0.1], [x, y1 - w * 0.6, z + 0.1], 0.16, 0.22, { up: [0, 0, 1], sides: 'tlr' }); }

/** One side of the building, along +z: walls of chapels, tribunes and clerestory, and the buttresses that fly between them. */
function flank(k) {
  const near = k.lod === 0, bays = [[W1, T0, 7], [T1, 30, 4]];
  for (const [a, b, n] of bays) for (let i = 0; i < n; i++) {
    const w = (b - a) / n, x = a + (i + 0.5) * w; if (k.lod < 2) { lancet(k, x, w * 0.5, 4, 12.5, AISLE); lancet(k, x, w * 0.52, 23, 32, NAVE); lancet(k, x, w * 0.34, 14.6, 19, 13.4); if (near) { k.use(FINE).face([[x - w * 0.42, 15.2, AISLE + 0.12], [x + w * 0.42, 15.2, AISLE + 0.12], [x, 19, AISLE + 0.12]]); k.beam([x - w * 0.42, 15.2, AISLE + 0.1], [x, 19, AISLE + 0.1], 0.35, 0.4, { up: [0, 0, 1] }).beam([x + w * 0.42, 15.2, AISLE + 0.1], [x, 19, AISLE + 0.1], 0.35, 0.4, { up: [0, 0, 1] }); } }
  }
  if (k.lod > 1) return;
  // round the apse, a window to every side of its polygons
  if (near) for (let i = 0; i < 5; i++) k.at([30, 0, 0], -(i + 0.5) * 18, () => { lancet(k, 0, 3.4, 4, 12.4, AISLE * Math.cos(0.157)); if (i % 2 === 0) lancet(k, 0, 2.2, 14.6, 19.2, 13.4 * Math.cos(0.157)); if (i < 4) k.at([0, 0, 0], (i + 0.5) * 18 - (i + 0.5) * 22.5, () => lancet(k, 0, 1.7, 23, 32, NAVE * Math.cos(0.196))); });
  for (const [a, b, n] of bays) for (let i = 0; i <= n; i++) flyer(k, a + ((b - a) * i) / n, 0);
}
/** A buttress with its pinnacle and the long arch to the wall of the nave; turn: about [30, 0] for those of the apse. */
function flyer(k, x, turn) {
  const near = k.lod === 0, go = () => {
    k.use(STONE).box(1.5, 23, 4.6, [turn ? 0 : x, -2, AISLE + 0.4]); k.use(FINE); const px = turn ? 0 : x; if (near) { k.box(1.1, 3.2, 1.1, [px, 21, AISLE + 1.6]); spike(k, px, 24.2, AISLE + 1.6, 0.62, 3); }
    const arc = Array.from({ length: near ? 7 : 3 }, (_, j) => { const t = j / (near ? 6 : 2); return [AISLE - 1.4 - t * (AISLE - NAVE - 1.6), 19.5 + 9.4 * t ** 0.7]; }); for (let j = 0; j + 1 < arc.length; j++) k.beam([px, arc[j][1], arc[j][0]], [px, arc[j + 1][1], arc[j + 1][0]], 0.75, 1.15);
  };
  if (turn) k.at([30, 0, 0], turn, go); else go();
}
const spike = (k, x, y, z, r, h, s = FINE) => { k.use(s); const q = [[-r, r], [r, r], [r, -r], [-r, -r]]; for (let i = 0; i < 4; i++) { const [a, b] = [q[i], q[(i + 1) % 4]]; k.face([[x + a[0], y, z + a[1]], [x + b[0], y, z + b[1]], [x, y + h, z]]); } };

export default function build(k) {
  const near = k.lod === 0, polygon = (r, n, a0, a1) => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [30 + r * Math.sin(a), -r * Math.cos(a)]; });
  const round = (r, n) => ccw([[W1, -r], ...polygon(r, n, 0, 180), [W1, r]]);
  k.solid('body', () => {
    k.use(STONE).prism(round(AISLE, near ? 10 : 5), -2, 13.6, { roof: LEAD }).prism(round(13.4, near ? 10 : 5), 13.6, 20.5, { roof: LEAD }).walls(round(NAVE, near ? 8 : 4), 20, 33); k.prism(rect(T1 - T0 + 0.1, 48, 0, (T0 + T1) / 2 + 0.05, 0), -2, 33, { roof: null });
    k.use(FINE); if (k.lod < 2) for (const [r, y] of [[AISLE + 0.25, 13], [13.65, 19.9], [NAVE + 0.3, 32.4]]) { const o = round(r, near ? 10 : 5); k.walls(o, y, y + 1.2).cap(o, y + 1.2, { holes: [round(r - 0.7, near ? 10 : 5)] }).cap(o, y, { down: true, holes: [round(r - 0.7, near ? 10 : 5)] }); }
  });
  // the roofs of lead: steep over nave and transept, hipped round the apse
  k.solid('roof', () => {
    k.use(LEAD); const R = 7.6, top = 43.6, e = 32.9, apse = polygon(R, near ? 8 : 4, 0, 180); for (const s of [1, -1]) { const q = [[W1, e, s * R], [30, e, s * R], [30, top, 0], [W1, top, 0]]; k.face(s > 0 ? q : q.slice().reverse()); } for (let i = 0; i + 1 < apse.length; i++) k.face([[apse[i + 1][0], e, apse[i + 1][1]], [apse[i][0], e, apse[i][1]], [30, top, 0]]);
    const m = (T0 + T1) / 2, h = 6.6; for (const s of [1, -1]) { const q = [[m + s * h, e, 24], [m + s * h, e, -24], [m, top, -24], [m, top, 24]]; k.face(s > 0 ? q : q.slice().reverse()); }
  });
  // half a turn and a mirror: only z changes its sign
  for (const s of [1, -1]) k.solid(s > 0 ? 'south' : 'north', () => k.at([0, 0, 0], s > 0 ? 0 : 180, () => { flank(k); transept(k); if (k.lod < 2) for (const turn of s > 0 ? [-30, -60, -90] : [-30, -60]) flyer(k, 0, turn); }, s < 0));
  k.solid('west', () => {
    const Z = 20.8, front = W0; k.use(STONE).box(W1 - W0, 45, 2 * Z, [(W0 + W1) / 2, -2, 0], { top: false }); k.use(LEAD).cap(rect(W1 - W0, 2 * Z, 0, (W0 + W1) / 2, 0), 43);
    for (const s of [1, -1]) {
      const c = [(W0 + W1) / 2 + 0.3, s * 13.2], w = 13.4; k.use(STONE).prism(rect(w, w, 0, ...c), 43, 68, { roof: LEAD }); k.use(FINE); for (const [y, g] of [[43.2, 1.2], [66.6, 1.3]]) { const r = rect(w + g, w + g, 0, ...c); k.walls(r, y, y + 1.5).cap(r, y + 1.5).cap(r, y, { down: true }); }
      if (k.lod < 2) for (let q = 0; q < 4; q++) k.at([c[0], 0, c[1]], q * 90, () => { for (const x of [-2.7, 2.7]) k.use(DARK).face(pointed(x, 3.1, 46, 64.5, { steps: near ? 6 : 2 }).map(([a, b]) => [a, b, w / 2 + 0.05])); if (near) { k.use(FINE); for (const x of [-6, 0, 6]) k.box(1.1, 23, 1, [x, 44.6, w / 2 + 0.2]); for (const x of [-2.7, 2.7]) for (let y = 48; y < 62; y += 2.2) k.use(FINE).box(2.9, 0.16, 0.5, [x, y, w / 2 - 0.05]); } });
    }
    // what faces the square: three portals, the kings, the rose between two windows, the open gallery
    k.at([front, 0, 0], 90, () => {
      const wall = 0.05; if (k.lod > 1) { rose(k, 0, 25.5, wall, 4.8, 12); return; }
      const deep = (x, w, h) => { for (let i = 0; i < (near ? 4 : 1); i++) { const q = 1 - i * 0.12; k.use(i % 2 ? DARK : FINE).face(pointed(x, w * q, -1, h * (0.94 + 0.06 * q), { steps: near ? 8 : 3 }).map(([a, b]) => [a, b, wall + 0.02 + i * 0.03])); } k.use(DARK).face([[x - w * 0.3, -1, wall + 0.2], [x + w * 0.3, -1, wall + 0.2], [x + w * 0.3, h * 0.55, wall + 0.2], [x - w * 0.3, h * 0.55, wall + 0.2]]); };
      deep(0, 9.4, 14.2); deep(-13.4, 8, 12.6); deep(13.4, 8, 12.6); rose(k, 0, 25.6, wall, 4.8, 24); for (const x of [-13.4, 13.4]) { lancet(k, x - 1.9, 3.2, 20.4, 29.2, wall); lancet(k, x + 1.9, 3.2, 20.4, 29.2, wall); }
      k.use(FINE); for (const [x, y1] of [[-20, 43], [-7, 43], [7, 43], [20, 43]]) k.box(2, y1 + 2, 2.2, [x, -2, 0.4]); for (const [y, h] of [[15.6, 0.7], [19.2, 0.8], [31.2, 0.8], [42.4, 1.4]]) k.box(42.5, h, 1.6, [0, y, 0.5], { bottom: true });
      k.use(DARK).face([[-19, 16.3, wall], [19, 16.3, wall], [19, 19.2, wall], [-19, 19.2, wall]]); k.use(DARK).face([[-19.4, 32.4, wall], [19.4, 32.4, wall], [19.4, 41, wall], [-19.4, 41, wall]]); if (!near) return;
      k.use(FINE); for (let i = 0; i < 28; i++) k.box(0.62, 2.7, 0.7, [-18.5 + i * 1.37, 16.3, 0.4]); for (let x = -19; x <= 19.1; x += 1.9) { k.box(0.34, 6.6, 0.5, [x, 32.2, 0.7]); if (x < 18) for (const d of [0, 1]) k.beam([x + d * 1.9, 38.8, 0.7], [x + 0.95, 40.8, 0.7], 0.24, 0.4, { up: [0, 0, 1] }); }
    });
  });
  k.solid('spire', () => {
    const m = (T0 + T1) / 2, oct = (r) => Array.from({ length: 8 }, (_, i) => [m + r * Math.cos((i / 4) * Math.PI), -r * Math.sin((i / 4) * Math.PI)]); k.use(LEAD).walls(oct(3.1), 41, 46).cap(oct(3.3), 46).walls(oct(2.2), 46, 52); if (near) for (let i = 0; i < 8; i++) { const [x, z] = oct(2.7)[i]; k.use(LEAD).box(0.4, 6.4, 0.4, [x, 46, z]); spike(k, x, 52.4, z, 0.4, 3, LEAD); } k.walls(oct(2.7), 52, 53).cap(oct(2.7), 53).walls(oct(1.9), 53, 59).cap(oct(2.3), 59).cap(oct(2.3), 59, { down: true }); if (near) for (let i = 0; i < 8; i++) { const [x, z] = oct(2.2)[i]; spike(k, x, 59, z, 0.3, 3.4, LEAD); } k.taper(oct(1.8), 59, oct(0.14), 91.5); k.use({ sheet: 'steel', tint: '#d9b04a', crown: 0.8 }).box(0.16, 4.4, 0.16, [m, 91.4, 0]).box(0.16, 0.16, 2, [m, 93.6, 0]);
  });
  if (!near) return;
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 2 * Math.PI; k.lamp([-8 + 78 * Math.cos(a), 0.6, 40 * Math.sin(a)], [-8 + 46 * Math.cos(a), 34, 8 * Math.sin(a)], { angle: 44, power: 4.2 }); }
  for (const z of [-13, 13]) k.lamp([W0 - 16, 0.6, z], [W0, 40, z * 0.8], { angle: 34, power: 4.5 });
}
/** The front of the transept, facing +z: the great rose over a row of lights, a gable, a pinnacle on each side. */
function transept(k) {
  const near = k.lod === 0, m = (T0 + T1) / 2, z = 24; rose(k, m, 24, z, 6.4, near ? 24 : 12); if (k.lod > 1) return;
  k.use(STONE).plate([[m - 7, 32.8], [m + 7, 32.8], [m, 45.5]], [], 0.8, { origin: [0, 0, z - 0.4] }); k.use(DARK).face(pointed(m, 5, -1, 9.6, { steps: 6 }).map(([a, b]) => [a, b, z + 0.05])); for (let i = 0; i < (near ? 8 : 4); i++) lancet(k, m - 5.6 + (i + 0.5) * (11.2 / (near ? 8 : 4)), near ? 1.05 : 2.2, 12.6, 17.2, z);
  k.use(FINE); for (const s of [-1, 1]) { k.box(1.7, 35, 1.7, [m + s * 7.2, -2, z + 0.2]); spike(k, m + s * 7.2, 33, z + 0.2, 1, 9); k.beam([m + s * 7, 33, z + 0.15], [m, 45.7, z + 0.15], 0.5, 0.5, { up: [0, 0, 1] }); }
}
