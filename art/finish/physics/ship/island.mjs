import { KIND, PART } from '../../../../lib/fly/finish/physics/ship/plan.js';
import { digits } from './digits.mjs';
import { DARK, GREY } from './hull.mjs';
import { add, mix, unit } from './shape.mjs';

const PANE = '#0b1013', FRAME = '#5b6266', MAST = '#6e767a', DOME = '#dcdedb';

/** Windows along the edges `sides` of a wall between a lower and an upper outline: panes with posts between, a sill and a brow. light: how bright the room behind them is at night. */
function windows(s, low, high, y0, y1, sides, { from = 0.42, to = 0.86, pane = 1.25, light = 0.25 } = {}) {
  for (const i of sides) {
    const j = (i + 1) % low.length, at = (k, h) => { const [a, b] = [low[k], high[k]]; return [mix(a[0], b[0], h), mix(y0, y1, h), mix(a[1], b[1], h)]; };
    const wide = Math.hypot(low[j][0] - low[i][0], low[j][1] - low[i][1]), n = Math.max(1, Math.round(wide / pane)), out = unit([low[j][1] - low[i][1], 0, -(low[j][0] - low[i][0])]).map((v) => v * 0.04);
    const p = (u, h, d = 1) => add(mix(at(i, h), at(j, h), u), out, d);
    if (s.lod > 1) { s.ink(PANE, { kind: KIND.glass, rough: 0.08, wear: light }).face([p(0.03, from), p(0.03, to), p(0.97, to), p(0.97, from)]); continue; }
    for (let k = 0; k < n; k++) { const m = 0.085 / wide, [u0, u1] = [k / n + m, (k + 1) / n - m]; s.ink(PANE, { kind: KIND.glass, rough: 0.06, wear: light }).face([p(u0, from), p(u0, to), p(u1, to), p(u1, from)]); }
    if (s.lod) continue;
    s.ink(FRAME, { wear: 0.4 });
    for (const h of [from - 0.03, to + 0.02]) { const q = [p(0, h - 0.018, 0), p(0, h + 0.018, 0), p(1, h + 0.018, 0), p(1, h - 0.018, 0)], o = q.map((v) => add(v, out, 3)); s.face(o).face([o[1], q[1], q[2], o[2]]).face([q[0], o[0], o[3], q[3]]); }
  }
}
/** A door with the step before it, on a wall that looks along dir ('l' port, 'r' starboard, 'f', 'a'). */
export function door(s, x, y, z, dir, hex = '#454b4f') {
  if (s.lod) return;
  const [t, w] = [0.09, 0.95], b = { l: [[x - t, y + 0.15, z - w / 2], [x, y + 2.05, z + w / 2]], r: [[x, y + 0.15, z - w / 2], [x + t, y + 2.05, z + w / 2]], f: [[x - w / 2, y + 0.15, z - t], [x + w / 2, y + 2.05, z]], a: [[x - w / 2, y + 0.15, z], [x + w / 2, y + 2.05, z + t]] }[dir];
  s.ink(hex, { wear: 0.6 }).box(...b, { cell: 3 });
}
/** The number on a wall: white with its shadow, and the bulbs that draw it at night. right: the way one reads it. place: puts a point of the wall where the wall bends. */
export function number(s, at, right, high, { up = [0, 1, 0], bulbs = 0, lift = 0.05, place } = {}) {
  const out = unit([right[1] * up[2] - right[2] * up[1], right[2] * up[0] - right[0] * up[2], right[0] * up[1] - right[1] * up[0]]);
  const put = ([x, y], d) => (place ? place(x * high, y * high, d) : { p: add(add(add(at, right, x * high), up, y * high), out, d), n: out });
  for (const [hex, dx, dy, d] of [['#17191a', 0.035, -0.035, lift], ['#d8dad6', 0, 0, lift * 1.9]]) for (const rings of digits()) {
    s.ink(hex, { wear: 0.35 });
    // plate() cuts outlines in plan, x to the right and up the page forward; then every corner is put on the wall.
    const flat = rings.map((r) => r.map(([x, y]) => [x + dx, -y - dy])), n0 = s.P.length / 3;
    s.plate(flat[0], 0, 1, flat.slice(1));
    for (let v = n0; v < s.P.length / 3; v++) { const { p, n } = put([s.P[v * 3], -s.P[v * 3 + 2]], d); for (let c = 0; c < 3; c++) { s.P[v * 3 + c] = p[c]; s.N[v * 3 + c] = n[c]; } [s.U[v * 2], s.U[v * 2 + 1]] = s.steel(p, n); }
  }
  if (bulbs && !s.lod) for (const [q, ...holes] of digits()) { // along the strokes
    if (holes.length > 1) { const x = q.map((p) => p[0]), [x0, x1] = [Math.min(...x) + 0.1, Math.max(...x) - 0.1], n = Math.round(((x1 - x0) * high) / bulbs); for (let k = 1; k < n; k++) s.lamp(put([mix(x0, x1, k / n), 0.5], 0.12).p, '#ffc27a', 0.1, { size: 0.09 }); }
    const c = [0, 1].map((i) => (Math.min(...q.map((p) => p[i])) + Math.max(...q.map((p) => p[i]))) / 2);
    for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], n = Math.max(1, Math.round((Math.hypot(b[0] - a[0], b[1] - a[1]) * high) / bulbs)); for (let k = 0; k < n; k++) { const p = mix(a, b, k / n).map((v, w) => v + (c[w] - v) * [0.27, 0.17][w]); s.lamp(put(p, 0.12).p, '#ffc27a', 0.1, { size: 0.09 }); } }
  }
}

function dome(s, x, y, z, r) { s.ink('#7b8286').cylinder(x, z, r * 0.55, y, y + r * 0.7, [12, 6, 4][s.lod]); s.ink(DOME, { wear: 0.25, rough: 0.45 }).ball(x, y + r * 1.35, z, r); }
/** A flat eight-sided radar in a face of the mast. c: its middle, u and v along the face, out: the way it looks. */
const octagon = (s, c, u, v, out, r) => s.face(Array.from({ length: 8 }, (_, i) => { const t = ((i + 0.5) / 8) * 2 * Math.PI; return add(add(add(c, u, r * Math.cos(t)), v, r * Math.sin(t)), out, 0.1); }));

/** The tower on the starboard edge: bridge, flight control over the deck, mast and radars. */
export function island(s) {
  const wear = 0.45, near = s.lod === 0;
  // From the deck up; every storey steps out or in a little, so that light and shade have something to hold on to.
  const L3 = [[24.9, 15.8], [35.4, 15.8], [35.4, 47], [24.9, 47]], flag = [[25.2, 20], [27, 15.4], [33.4, 15.4], [35.2, 20], [35.2, 45], [25.2, 45]];
  s.ink(GREY, { wear }).box([25.6, 0, 17], [34.8, 5.7, 46], { off: 'b' }).prism(L3, 5.7, 8.4).prism(flag, 8.4, 11.1, { off: 'b' });
  windows(s, flag, flag, 8.4, 11.1, [0, 1, 2], { from: 0.48, to: 0.8, light: 0.1 });
  const low = [[24.4, 21], [26.5, 14.7], [33.9, 14.7], [36, 21], [36, 31], [24.4, 31]], high = [[23.9, 20.8], [26.2, 14.1], [34.2, 14.1], [36.5, 20.8], [36.5, 31], [23.9, 31]];
  s.ink(GREY, { wear }).prism(low, 11.1, 14.2, { top: high }); windows(s, low, high, 11.1, 14.2, [0, 1, 2, 3, 5], { from: 0.4, to: 0.8, light: 0.12 });
  s.ink(DARK, { wear: 0.4 }).prism(high.map(([x, z]) => [30.2 + (x - 30.2) * 1.05, 22 + (z - 22) * 1.04]), 14.2, 14.45);
  s.ink(GREY, { wear }).box([25.2, 11.1, 31], [35, 14.2, 45], { off: 'b' });
  // Flight control leans out over the deck: the one room all of whose glass is lit.
  const eyrie = [[22.4, 33.6], [26, 31.6], [26, 43.4], [22.4, 41.4]], brow = [[21.7, 33.3], [26, 31], [26, 44], [21.7, 41.7]];
  s.prism([[24.2, 34.5], [26, 33], [26, 42], [24.2, 40.5]], 12.6, 14.2, { top: eyrie, off: 't' }).prism(eyrie, 14.2, 17.4, { top: brow, off: 't' }); windows(s, eyrie, brow, 14.2, 17.4, [0, 2, 3], { from: 0.3, to: 0.86, pane: 1.5, light: 0.22 });
  s.ink(DARK, { wear: 0.4 }).prism(brow.map(([x, z]) => [x - (x < 24 ? 0.4 : 0), 37.5 + (z - 37.5) * 1.05]), 17.4, 17.7);
  s.ink(GREY, { wear }).box([26, 14.2, 31.5], [34.4, 17.4, 43.5], { off: 'b' });

  // The mast: a faceted tower with flat radars in its faces, a pole above it.
  const foot = (w, l) => [[30.2 - w, 26 - l], [30.2 + w, 26 - l], [30.2 + w, 26 + l], [30.2 - w, 26 + l]];
  s.ink(MAST, { wear: 0.35 }).prism(foot(3.4, 4.4), 14.2, 22, { top: foot(2.7, 3.5), off: 'bt' }).prism(foot(2.7, 3.5), 22, 27.4, { top: foot(1.8, 2.3), off: 'b' });
  s.ink('#8f9698', { kind: KIND.plain, rough: 0.35 });
  for (const q of [-1, 1]) { octagon(s, [30.2 + q * 2.28, 24.5, 26], [0, 0, -q], unit([-q * 0.9, 5.4, 0]), unit([q * 5.4, 0.9, 0]), 1.55); octagon(s, [30.2, 24.5, 26 + q * 2.94], [q, 0, 0], unit([0, 5.4, -q * 1.2]), unit([0, 1.2, q * 5.4]), 1.35); }
  s.ink(DARK, { wear: 0.4 }).prism([[27.4, 22.9], [33, 22.9], [33, 29.1], [27.4, 29.1]], 27.4, 27.65);
  s.ink(MAST, { wear: 0.3 }).lathe(30.2, 26, [[0.6, 27.6], [0.45, 34], [0.3, 40], [0.13, 47.5], [0, 47.6]], [10, 6, 4][s.lod]);
  for (const [y, w, r] of [[33, 4.6, 0.13], [37.6, 3.4, 0.11], [42.2, 1.9, 0.08]]) {
    s.bar([30.2 - w, y, 26], [30.2 + w, y, 26], r); if (!near) continue;
    s.bar([30.2 - w * 0.8, y, 26], [30.2, y - w * 0.45, 26], 0.06).bar([30.2 + w * 0.8, y, 26], [30.2, y - w * 0.45, 26], 0.06); for (const q of [-1, -0.55, 0.55, 1]) s.block(30.2 + q * w, y + 0.1, 26, 0.36, 0.62, 0.36);
  }
  s.bar([30.2, 35.4, 22.8], [30.2, 35.4, 29.2], 0.1); if (near) { s.ink('#a9aeaf', { rough: 0.4 }); for (const z of [22.8, 29.2]) s.ball(30.2, 35.9, z, 0.42); }

  // The radars: a wide curved net that goes round once in eight seconds on its own tower, and a small quick bar.
  s.ink(MAST, { wear: 0.4 }).prism([[27.6, 47], [32.8, 47], [32.8, 52.4], [27.6, 52.4]], 0, 15.4, { top: [[28.6, 48], [31.8, 48], [31.8, 51.4], [28.6, 51.4]], off: 'bt' });
  s.ink(DARK, { wear: 0.4 }).prism([[27.4, 46.8], [33, 46.8], [33, 52.6], [27.4, 52.6]], 15.4, 15.65); s.ink(MAST).cylinder(30.2, 49.7, 0.75, 15.6, 18, [12, 8, 4][s.lod]);
  s.part(PART.radar, () => {
    const col = [14, 8, 3][s.lod], row = [5, 2, 1][s.lod], bow = (u, v) => 49.7 - 0.75 + 1.5 * (u * u * 0.55 + (v - 0.45) ** 2 * 1.2), top = (u) => 18.3 + 3.5 * (1 - 0.12 * u * u);
    const net = (d) => Array.from({ length: row + 1 }, (_, r) => Array.from({ length: col + 1 }, (_, c) => { const u = (c / col) * 2 - 1, v = r / row; return [30.2 + u * 5.2, mix(18.3, top(u), v), bow(u, v) + d]; }));
    s.ink('#82898c', { wear: 0.2 }).block(30.2, 18, 49.7, 1.1, 1.3, 1.5).ink('#6f7679', { rough: 0.7, wear: 0.2 }).skin(net(0).map((r) => [...r].reverse()), { crease: 60 }).skin(net(0.09), { crease: 60 });
    if (!near) return;
    for (let c = 0; c <= 6; c++) { const u = (c / 6) * 2 - 1; s.line([30.2 + u * 5.2, 18.3, bow(u, 0) + 0.12], [30.2 + u * 5.2, top(u), bow(u, 1) + 0.12], 0.05, '#565d60'); }
    s.bar([30.2, 19.4, 49.4], [30.2, 19.9, 46.6], 0.07).block(30.2, 19.6, 46.5, 1.3, 0.5, 0.4).ink('#9aa0a1').box([27.2, 21.9, 49], [33.2, 22.15, 49.3]);
  });
  s.ink(MAST).bar([30.2, 29.2, 26], [30.2, 29.2, 23.2], 0.16).cylinder(30.2, 23.2, 0.3, 29.2, 29.9, [8, 5, 4][s.lod]);
  s.part(PART.scanner, () => s.ink('#c6cac9', { wear: 0.1 }).box([28.6, 29.95, 22.95], [31.8, 30.3, 23.45]));
  dome(s, 28.2, 17.4, 40.8, 1.35); dome(s, 32.6, 17.4, 34.4, 1.0); dome(s, 33.6, 14.4, 24.4, 0.75); if (near) { dome(s, 27.9, 27.6, 28.2, 0.5); dome(s, 32.6, 27.6, 23.6, 0.45); }

  number(s, [25.6, 0.75, 27.4], [0, 0, 1], 4.3, { bulbs: 0.42 }); number(s, [34.8, 0.75, 27.4], [0, 0, -1], 4.3, { bulbs: 0.42 });
  if (s.lod > 1) return;
  // Walks round the storeys.
  const grown = (ring, w) => ring.map(([x, z]) => [30.2 + (x - 30.2) * (1 + (2 * w) / 10.6), 31 + (z - 31) * (1 + (2 * w) / 31)]), shut = (ring, y) => [...ring, ring[0]].map(([x, z]) => [x, y, z]);
  for (const [ring, y, w] of [[L3, 8.45, 0.55], [[[25.2, 31], [35, 31], [35, 45], [25.2, 45]], 11.15, 0.75]]) { const o = grown(ring, w); s.ink(DARK, { wear: 0.5 }).prism(o, y - 0.12, y); s.rail(shut(o, y)); }
  s.rail(shut([[26.1, 31.6], [34.3, 31.6], [34.3, 43.4], [26.1, 43.4]], 17.4)); s.rail([[25.2, 14.25, 43.6], [25.2, 14.25, 45], [35, 14.25, 45], [35, 14.25, 31.2]]); s.rail(shut([[27.5, 23], [32.9, 23], [32.9, 29], [27.5, 29]], 27.65)); s.rail(shut([[27.5, 46.9], [32.9, 46.9], [32.9, 52.5], [27.5, 52.5]], 15.65));
  if (!near) return;
  // Doors, lockers, louvres, pipes, ladders, rafts, aerials, stays.
  for (const z of [18.6, 37.4, 44.4]) door(s, 25.6, 0, z, 'l'); for (const z of [20, 36, 43]) door(s, 34.8, 0, z, 'r'); door(s, 29, 0, 17, 'f'); door(s, 24.9, 5.75, 40.5, 'l'); door(s, 25.2, 8.45, 36.5, 'l'); door(s, 25.2, 11.15, 43, 'l'); door(s, 30.2, 0, 52.35, 'a');
  s.ink('#9d2f24', { kind: KIND.plain, rough: 0.5 }); for (const z of [19.8, 36.2, 43.3]) s.box([25.38, 0.9, z - 0.3], [25.6, 1.8, z + 0.3]);
  for (const [y, z, h, l] of [[3.6, 19.6, 1.1, 2], [3.6, 41, 1.1, 2.4], [6.4, 20.2, 1.2, 1.8], [6.4, 28, 1.2, 1.8], [9.2, 41, 1.1, 2.6], [12.2, 39.4, 1, 1.6]]) {
    const x = y < 5.7 ? 25.6 : y < 8.4 ? 24.9 : 25.2; s.ink('#555c60', { wear: 0.7 }).box([x - 0.16, y, z - l / 2], [x, y + h, z + l / 2], { off: 'r' });
    for (let k = 1; k < 5; k++) s.line([x - 0.18, y + (h * k) / 5, z - l / 2], [x - 0.18, y + (h * k) / 5, z + l / 2], 0.025, '#2c3032');
  }
  s.ink(GREY, { wear: 0.6 }); for (const [x, z] of [[25.45, 34.6], [25.45, 35.1], [34.95, 33.4], [34.95, 38.4]]) s.bar([x, 0, z], [x, 5.7, z], 0.11);
  for (const [x, z, y0, y1] of [[25.3, 45.4, 0.2, 5.6], [24.6, 46.2, 5.8, 8.4], [27.4, 30, 14.4, 22], [28.1, 52.1, 0.2, 15.4]]) { for (const q of [-0.22, 0.22]) s.line([x, y0, z + q], [x, y1 + 0.9, z + q], 0.03); for (let y = y0; y < y1; y += 0.34) s.line([x, y, z - 0.22], [x, y, z + 0.22], 0.016); }
  s.ink('#c9ccc8', { wear: 0.3 }); for (const z of [20.5, 23, 25.5]) s.bar([35.85, 8.95, z - 0.7], [35.85, 8.95, z + 0.7], 0.34, 8);
  for (const [x, y, z, h] of [[24.6, 14.4, 21.6, 5], [35.8, 14.4, 21.6, 5], [34.6, 14.25, 44.6, 6], [25.6, 14.25, 44.6, 6], [34, 17.4, 32, 6]]) s.line([x, y, z], [x + (x < 30 ? -0.5 : 0.5), y + h, z + 0.4], 0.035, '#c0c4c2');
  for (const [a, b] of [[[25.8, 33, 26], [25.4, 17.7, 32.4]], [[34.6, 33, 26], [34.2, 17.6, 32.4]], [[30.2, 46.8, 26], [30.2, 22.4, 47.4]], [[30.2, 40, 26], [30.2, 27.7, 23]]]) s.line(a, b, 0.018);
  // A hoist of flags, for the colour of it.
  const FLAGS = [['#c4a21a', '#c4a21a'], ['#1c3f86', '#d6d7d3'], ['#a32a20', '#a32a20'], ['#d6d7d3', '#1c3f86'], ['#c4a21a', '#1c3f86'], ['#a32a20', '#d6d7d3']], blow = [[0, 0], [0.45, 0.08], [0.95, -0.04]];
  FLAGS.forEach((pair, i) => {
    const p = mix([25.8, 33, 26], [25.4, 17.7, 32.4], 0.12 + i * 0.13);
    for (let k = 1; k < 3; k++) { const [[u0, w0], [u, w]] = [blow[k - 1], blow[k]], q = [[p[0] + w0, p[1], p[2] + u0], [p[0] + w, p[1] - 0.05, p[2] + u], [p[0] + w, p[1] + 0.68, p[2] + u], [p[0] + w0, p[1] + 0.72, p[2] + u0]]; s.ink(pair[k - 1], { kind: KIND.plain, rough: 0.9 }).face(q).face([...q].reverse()); }
  });
}

/** What shines from it: amber floods over the deck, red at the masthead. */
export function islandLights(s) {
  for (const [x, y, z] of [[24.1, 14.6, 18], [23.8, 14.6, 23], [23.8, 14.6, 28.5], [24.9, 14.4, 44.6], [28, 15.9, 47.2], [28, 15.9, 52]]) { s.flood([x, y, z], [x - 26, 0, z + (z < 26 ? -26 : z > 46 ? 24 : 0)], { cone: 110, power: 5 }); s.lamp([x, y, z], '#ffb45e', 0.9, { size: 0.42 }); }
  for (const [x, z, tx, tz] of [[27.6, 23.2, 12, -40], [32.6, 23.2, 26, -45], [28, 28.8, 0, 90], [32.8, 28.8, 22, 110]]) { s.flood([x, 27.9, z], [tx, 0, tz], { cone: 78, power: 11 }); s.lamp([x, 27.9, z], '#ffb45e', 1.1, { size: 0.5 }); }
  for (const [p, size] of [[[30.2, 47.9, 26], 0.3], [[30.2, 37.9, 29.3], 0.24], [[30.2, 37.9, 22.7], 0.24], [[30.2, 22.6, 49.7], 0.22]]) s.lamp(p, '#ff2313', 1.1, { size, kind: 2 });
  s.lamp([30.2, 44.6, 25.6], '#fff0d6', 1.4, { size: 0.24 });
  for (const [x, z] of [[25.3, 18.6], [25.3, 37.4], [25.3, 44.4], [35.1, 36], [28, 46.3]]) { s.lamp([x, 2.5, z], '#ff9b4a', 0.5, { size: 0.16 }); s.flood([x, 2.4, z], [x + (x < 30 ? -0.4 : 0.4), 0, z], { cone: 160, power: 0.05 }); }
}
