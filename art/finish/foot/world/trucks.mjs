/**
 * Lorry, bus, tractor and trailer as one stands beside them, for cars.mjs, from the walls, boxes, bars and turned things of solids.mjs. Outline, colours and lamps are those of the same kinds seen from the air
 * (lib/fly/finish/land/vehicle-models.js), so that nobody sees one level pass into the other. What is smaller than a hand and comes a hundred times (rivets, the dots of a sign, tape, numbers) is painted by
 * place in lib/fly/finish/foot/world/cars.js.
 */
import { P, curve, mix } from './sheet.mjs';
import { bigWheel, flap, guard, lathe, quad, rod, shell, slab, soft, stud, tri, turned, wall } from './solids.mjs';

const BOTH = [-1, 1], span = (a, b, step) => { const n = Math.max(1, Math.round((b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n)); };
/** Rings of a pane: a bead of rubber, a black border, the glass a little deeper. */
const PANE = [[0.014, 0.006, P.trim], [0.030, -0.008, P.gap]], SCREEN = [[0.022, 0.006, P.trim], [0.040, -0.006, P.gap]], LAMP = [[0.010, 0.004, P.gap], [0.016, -0.006, P.gap]];
const pane = (u, v, r = 0.06, part = P.glass, rings = PANE) => ({ u, v, r, rings, part });
/** A small lamp or a stud on a wall, w along it and h up it. */
function dot(m, at, u, v, w, h, part, thick = 0.018) { const { p, n } = at(u, v, thick / 2), s = (Math.abs(n[0]) > 0.7 ? [thick, h, w] : [w, h, thick]).map((q) => q / 2); m.box(p.map((q, i) => q - s[i]), p.map((q, i) => q + s[i]), part); }
/** A round lamp on a tail: a rim of rubber, a lens that bulges. */
function lamp(m, x, y, z, r, part) { lathe(m, [x, y, z], 2, [[-0.01, r + 0.012, P.trim], [0.008, r + 0.010], [0.008, r, part], [0.014, r * 0.8], [0.018, 0]], part, 14); }
/** A wiper that lies on a screen: its arm from the pivot to the middle of the blade. */
function wiper(m, at, [u, v], [a, b], long) { const q = (x, y, d) => at(x, y, d).p; rod(m, [q(u, v, 0.02), q(mix(u, a, 0.5), mix(v, b, 0.5), 0.045), q(a, b, 0.032)], 0.0075, P.trim, 5); lathe(m, q(u, v, 0), 2, [[-0.03, 0.02], [0.01, 0.02], [0.01, 0]], P.trim, 8); const du = b - v, dv = u - a, l = Math.hypot(du, dv), t = [(a - u) / l, (b - v) / l], c = (k, d) => q(a + t[0] * long * k, b + t[1] * long * k, d); rod(m, [c(-0.5, 0.016), c(0, 0.022), c(0.5, 0.016)], 0.007, P.trim, 4); }
/** Mirrors of a cab: a tall flat one, a round one under it, on two arms. x, y, z: the middle of the tall one. */
function mirror(m, s, [x, y, z], [w, h], from, small = true) {
  for (const p of from) rod(m, soft([p, [s * x, p[1] + 0.02, z - 0.02], [s * x, y, z - 0.02]], 0.05), 0.011, P.trim, 6);
  slab(m, [s * (x - w / 2), y - h / 2, z - 0.045], [s * (x + w / 2), y + h / 2, z + 0.02], P.trim, 0.02); const face = (yy, hh, d) => { const a = s * x - w / 2 + 0.012, b = s * x + w / 2 - 0.012, n = [0, 0, 1], q = [[a, yy - hh], [b, yy - hh], [b, yy + hh], [a, yy + hh]].map(([X, Y]) => ({ p: [X, Y, d], n })); quad(m, ...q, P.chrome); }; face(y, h / 2 - 0.014, z + 0.0212);
  if (small) { slab(m, [s * (x - w / 2), y - h / 2 - 0.20, z - 0.04], [s * (x + w / 2), y - h / 2 - 0.015, z + 0.012], P.trim, 0.02); lathe(m, [s * x, y - h / 2 - 0.107, z + 0.010], 2, [[0, 0.076], [0.010, 0.05], [0.014, 0]], P.chrome, 16); }
}
/** The plate, a lamp on either side of it. */
const plate = (m, x, y, z, s) => { slab(m, [x - 0.155, y - 0.078, z - 0.004], [x + 0.155, y + 0.078, z + 0.004], P.sign, 0.002); for (const d of BOTH) stud(m, [x + d * 0.10, y + 0.095, z + s * 0.012], [0.05, 0.018, 0.03], P.trim); };

// ---- a city bus, 12.2 m ------------------------------------------------------------------------------------------------------------------------
export function bus(m) {
  const S = shell({ W: 1.275, z0: -6.10, z1: 6.09, rf: 0.22, rr: 0.12, bow: 0.08, rows: [0.30, 0.62, 1.30, 1.33, 2.47, 2.70, 2.93], side: curve([[0.3, 0.02], [0.5, 0], [2.5, 0], [2.93, 0.035]]), front: curve([[0.3, 0.05], [0.6, 0.02], [1.05, 0], [2.5, 0.10], [2.93, 0.15]]), rear: curve([[0.3, 0.03], [0.6, 0], [2.4, 0], [2.93, 0.04]]), round: 0.18, crown: 0.04 });
  const V0 = S.rows, FRONT = -3.5, BACK = 3.1, r = 0.5, black = (y) => y > 1.33 && y < 2.47, U = [S.zs, ...span(-5.6, 5.6, 0.9), S.ze], wheelAt = (z) => ({ u: [z - 0.68, z + 0.68], v: [0.30, 1.16], arch: [z, r, 0.60] }), low = [0.34, 1.28];
  const panes = (list) => list.flatMap(([a, b, vent]) => (vent ? [pane([a, b], [1.365, 2.07]), pane([a, b], [2.105, 2.435], 0.05)] : [pane([a, b], [1.365, 2.435])]));
  const seams = (list) => list.map((u) => ({ u, v: low })), side = (s, holes, gaps) => wall(m, S.side(s), { u: U, v: V0, paint: (u, v) => (black(v) && u > -5.62 && u < 5.62 ? P.trim : P.box), holes: [...holes, wheelAt(FRONT), wheelAt(BACK)], seams: [{ v: 1.315, u: [-5.6, 5.6] }, { v: 2.62, u: [-5.62, 5.9] }, ...[-2.88, 0.1, 3.0].map((u) => ({ u, v: [2.62, 2.92] })), ...gaps] });
  // The kerb's side: a door before the front wheel, one in the middle, each of two leaves nearly all glass.
  const door = ([a, b], sill) => ({ u: [a, b], v: [0.30, 2.53], r: 0.05, rings: [[0.004, -0.012, P.trim], [0.006, -0.045, P.gap]], fill(d, vs) {
    const at = (u, v, e = 0) => S.side(1)(u, v, d + e), c = (a + b) / 2, leaf = ([p, q]) => ({ u: [p, q], v: [sill + 0.10, 2.42], r: 0.05, rings: [[0.014, 0.006, P.trim], [0.024, -0.006, P.gap]], part: P.glass });
    wall(m, at, { u: [a + 0.006, b - 0.006], v: [0.306, sill, ...vs.filter((v) => v > sill + 0.02 && v < 2.5), 2.524], paint: (u, v) => (v < sill ? P.steel : P.trim), holes: [leaf([a + 0.075, c - 0.05]), leaf([c + 0.05, b - 0.075])], seams: [{ u: c, v: [sill, 2.52], w: 0.022 }] });
    for (const k of BOTH) rod(m, [at(c + k * 0.032, 0.42, 0.012).p, at(c + k * 0.032, 2.44, 0.012).p], 0.010, P.trim, 5); // the rubber edges that meet
  } });
  side(1, [door([-5.58, -4.32], 0.36), door([-0.55, 0.95], 0.38), ...panes([[-4.22, -2.92], [-2.84, -1.74, 1], [-1.66, -0.65], [1.05, 2.33, 1], [2.41, 3.69], [3.77, 5.05, 1], [5.13, 5.57]])], [...seams([-4.24, -1.70, 1.04, 2.37, 4.40, 5.09]), ...flap([1.25, 2.05], [0.40, 0.98]), ...flap([4.2, 5.4], [0.40, 0.98])]);
  side(-1, [pane([-5.52, -4.52], [1.365, 2.435]), ...panes([[-4.42, -3.04], [-2.96, -1.58, 1], [-1.50, -0.12], [-0.04, 1.34, 1], [1.42, 2.80], [2.88, 4.26, 1], [4.34, 5.57]])], [...seams([-4.47, -2.78, -1.54, -0.08, 1.38, 2.36, 4.30]), ...flap([-2.45, -1.75], [0.40, 0.98]), ...flap([0.30, 1.70], [0.40, 0.98]), ...flap([4.45, 5.60], [0.40, 0.98])]);
  for (const s of BOTH) {
    wall(m, S.corner(s), { u: span(0, S.long, S.long / 4), v: V0, paint: (u, v) => (v > 1.06 && v < 2.93 ? P.trim : P.box), holes: [{ u: [0.06, 0.16], v: [0.72, 0.88], r: 0.03, rings: LAMP, part: P.blink }] });
    wall(m, S.back(s), { u: span(0, S.back_, S.back_ / 4), v: V0 });
    for (const [u, part] of [[-5.75, P.blink], [-2.6, P.blink], [0.1 - s * 0.9, P.blink], [2.2, P.blink], [5.85, P.tail]]) dot(m, S.side(s), u, 1.12, 0.10, 0.045, part);
    for (const u of s > 0 ? [1.32, 4.27] : [0.37, 4.52]) lathe(m, S.side(s)(u, 0.90, 0).p, 0, [[0, 0.022], [0.005, 0.020], [0.006, 0]], P.steel, 10, s); // locks of the flaps
    for (const z of [FRONT, BACK]) bigWheel(m, s, 1.245, z, { r, wide: 0.275, twin: z === BACK });
    mirror(m, s, [1.395, 1.98, -5.93], [0.17, 0.36], [[s * 1.16, 2.42, -5.96]]);
  }
  // The nose: two panes that bow with it, the sign over them, lamps in a black mask, a bumper of rubber.
  wall(m, S.front, { u: [...span(-S.X0, S.X0, 0.27)], v: V0, paint: (u, v) => (v > 1.06 && v < 2.93 ? P.trim : P.box), seams: [{ v: 0.98, u: [-S.X0, S.X0] }], holes: [pane([-1.03, -0.014], [1.12, 2.46], 0.07, P.shield, SCREEN), pane([0.014, 1.03], [1.12, 2.46], 0.07, P.shield, SCREEN), pane([-0.98, 0.98], [2.55, 2.90], 0.03, P.sign, LAMP), ...BOTH.map((s) => ({ u: s < 0 ? [-1.05, -0.70] : [0.70, 1.05], v: [0.68, 0.92], r: 0.07, rings: LAMP, part: P.head }))] });
  S.rail(m, [[0.30, -0.02], [0.31, 0.045], [0.36, 0.060], [0.54, 0.060], [0.60, 0.035], [0.61, -0.02]], P.trim, 0.42); plate(m, 0, 0.45, -6.166, -1);
  wiper(m, S.front, [-0.16, 1.09], [-0.52, 1.62], 0.92); wiper(m, S.front, [0.86, 1.09], [0.50, 1.62], 0.92); for (const u of [-1.0, -0.17, 0, 0.17, 1.0]) dot(m, S.front, u, 3.0, 0.07, 0.03, P.blink);
  // The tail: louvres before the engine, a flap over them, lamps one over the other, a number.
  const round = (u, v, part) => ({ u: [u - 0.075, u + 0.075], v: [v - 0.075, v + 0.075], r: 0.074, seg: 4, rings: [[0.010, 0.006, P.trim], [0.014, 0.004, part]], part }), bars = Array.from({ length: 9 }, (_, i) => 1.10 + i * 0.066);
  wall(m, S.rear, { u: span(-S.xr, S.xr, 0.5), v: V0, holes: [...BOTH.flatMap((s) => [round(s * 1.045, 0.985, P.tail), round(s * 1.045, 1.155, P.tail), round(s * 1.045, 1.345, P.blink), round(s * 1.045, 0.80, P.steel)]), { u: [-0.86, 0.86], v: [1.06, 1.70], r: 0.03, rings: [[0.012, 0.004, P.trim], [0.016, -0.03, P.gap]], part: P.gap }, pane([-0.88, 0.88], [1.86, 2.42], 0.06, P.trim, [[0.012, 0.004, P.trim], [0.018, -0.004, P.gap]]), pane([0.30, 0.90], [2.56, 2.86], 0.03, P.sign, LAMP)], seams: [...flap([-0.92, 0.92], [0.70, 1.78]), { v: 2.50, u: [-S.xr, S.xr] }] });
  for (const y of bars) { const z = 6.066; quad(m, ...[[-0.84, y, z], [0.84, y, z], [0.84, y + 0.045, z + 0.026], [-0.84, y + 0.045, z + 0.026]].map((p) => ({ p, n: [0, -0.5, 0.86] })), P.trim); quad(m, ...[[-0.84, y + 0.045, z + 0.026], [0.84, y + 0.045, z + 0.026], [0.84, y + 0.052, z], [-0.84, y + 0.052, z]].map((p) => ({ p, n: [0, 0.98, 0.2] })), P.trim); }
  S.rail(m, [[0.30, -0.02], [0.31, 0.03], [0.36, 0.045], [0.54, 0.045], [0.60, 0.025], [0.61, -0.02]], P.trim, 0.30, true); plate(m, 0, 0.84, 6.097, 1); for (const u of [-1.0, -0.17, 0, 0.17, 1.0]) dot(m, S.rear, u, 3.0, 0.07, 0.03, P.tail);
  S.roof(m, P.box); S.floor(m); slab(m, [-0.70, 3.10, -1.5], [0.70, 3.41, 3.0], P.box, 0.07); slab(m, [-0.64, 3.10, -4.4], [0.64, 3.35, -3.0], P.steel, 0.05); for (const s of BOTH) for (const z of [-1.0, 0.1, 1.2, 2.3]) slab(m, [s * 0.69, 3.20, z], [s * 0.704, 3.35, z + 0.8], P.grille, 0.003);
  // Under it: what keeps the low sun from shining through between the wheels.
  for (const [a, b] of [[-5.6, -4.12], [-2.88, 2.48], [3.72, 5.8]]) m.box([-1.10, 0.20, a], [1.10, 0.34, b], P.gap); for (const z of [FRONT, BACK]) { m.box([-0.95, r - 0.10, z - 0.09], [0.95, r + 0.10, z + 0.09], P.gap); m.box([-0.80, 0.30, z - 0.62], [0.80, 1.12, z + 0.62], P.gap); }
}

// ---- a lorry with a cab over its engine and a box, 8.6 m -------------------------------------------------------------------------------------
export function lorry(m) {
  const r = 0.47, FRONT = -3.2, BACK = 2.275;
  { // the cab
    const S = shell({ W: 1.10, z0: -4.27, z1: -2.32, rf: 0.17, rr: 0.07, bow: 0.05, rows: [0.52, 0.80, 1.30, 1.7, 2.08], side: curve([[0.52, 0.03], [0.75, 0], [1.3, 0], [2.08, 0.05]]), front: curve([[0.52, 0.04], [0.78, 0], [1.28, 0.005], [2.08, 0.13]]), round: 0.16, crown: 0.03, belt: 1.3, lift: curve([[-4.3, 2.27], [-3.7, 2.40], [-2.9, 2.48], [-2.3, 2.50]]), lean: 0.45 }), V0 = S.rows, U = [S.zs, ...span(-3.9, -2.55, 0.45), S.ze];
    for (const s of BOTH) {
      wall(m, S.side(s), { u: U, v: V0, paint: () => P.paint, holes: [{ u: [-3.80, -2.60], v: [0.52, 1.09], arch: [FRONT, r, 0.55] }, pane([-3.98, -2.98], [1.38, 2.06], 0.07), { u: [-2.93, -2.75], v: [1.16, 1.25], r: 0.03, rings: [[0.012, -0.016, P.gap]], part: P.trim }], seams: [{ u: -4.045, v: [1.12, 2.10] }, { u: -2.70, v: [1.12, 2.10] }, { v: 1.12, u: [-4.045, -2.70] }, { v: 2.10, u: [-4.045, -2.70] }] });
      { const q = S.side(s)(-2.84, 1.205, 0.012).p; slab(m, [q[0] - 0.006, 1.192, -2.92], [q[0] + 0.006, 1.222, -2.76], P.trim, 0.005); }
      wall(m, S.corner(s), { u: span(0, S.long, S.long / 4), v: V0, paint: () => P.paint, holes: [{ u: [0.07, 0.18], v: [0.76, 0.92], r: 0.03, rings: LAMP, part: P.blink }] }); wall(m, S.back(s), { u: span(0, S.back_, S.back_ / 2), v: V0, paint: () => P.paint });
      slab(m, [s * 0.78, 0.36, -4.16], [s * 1.10, 0.40, -3.82], P.steel, 0.008); slab(m, [s * 0.98, 0.40, -4.12], [s * 1.02, 0.60, -3.86], P.trim, 0.008); // a step, and what it hangs on
      mirror(m, s, [1.315, 1.70, -4.12], [0.17, 0.40], [[s * 1.05, 2.02, -4.0], [s * 1.08, 1.42, -4.03]]); for (const z of [-4.0]) rod(m, soft([[s * 1.07, 1.44, z + 0.03], [s * 1.12, 1.46, z + 0.03], [s * 1.10, 1.98, z + 0.06], [s * 1.05, 2.0, z + 0.06]], 0.03, 2), 0.010, P.trim, 5);
      guard(m, [[-2.62, 1.02], [-2.56, 0.86], [-2.52, 0.60], [-2.50, 0.42]], s * 0.72, s * 1.10, P.trim, 0.012); bigWheel(m, s, 1.05, FRONT, { r, wide: 0.24, disc: P.steel, holes: 8 });
    }
    wall(m, S.front, { u: span(-S.X0, S.X0, 0.24), v: V0, paint: () => P.paint, holes: [pane([-0.91, 0.91], [1.39, 2.06], 0.09, P.shield, SCREEN), { u: [-0.52, 0.52], v: [0.82, 1.02], r: 0.03, rings: [[0.014, 0.008, P.chrome], [0.020, -0.012, P.gap]], part: P.grille }, ...BOTH.map((s) => ({ u: s < 0 ? [-0.92, -0.59] : [0.59, 0.92], v: [0.73, 0.95], r: 0.05, rings: LAMP, part: P.head }))], seams: [{ v: 1.10, u: [-S.X0, S.X0] }] });
    wall(m, S.rear, { u: [-S.xr, 0, S.xr], v: V0, paint: () => P.paint, holes: [pane([-0.55, 0.55], [1.55, 2.0], 0.06)] }); S.roof(m, P.paint, U); S.floor(m);
    S.rail(m, [[0.40, -0.05], [0.41, 0.045], [0.46, 0.060], [0.64, 0.060], [0.685, 0.040], [0.69, -0.03]], P.box, 0.28); plate(m, 0, 0.55, -4.336, -1); for (const s of BOTH) slab(m, [s * 0.50, 0.49, -4.33], [s * 0.72, 0.61, -4.318], P.gap, 0.004);
    S.rail(m, [[2.03, 0.012], [2.065, 0.135], [2.085, 0.135], [2.055, 0.012]], P.trim, -1); wiper(m, S.front, [-0.62, 1.355], [-0.26, 1.60], 0.62); wiper(m, S.front, [0.18, 1.355], [0.52, 1.60], 0.62);
    for (const u of [-0.78, -0.2, 0, 0.2, 0.78]) dot(m, S.front, u, 2.20, 0.085, 0.035, P.blink, 0.05);
  }
  { // the box: sheet between posts, rails of bare metal, a door that rolls up
    const S = shell({ W: 1.225, z0: -2.10, z1: 4.285, rf: 0.09, rr: 0.014, rows: [0.99, 1.115, 1.7, 2.6, 3.37, 3.465], round: 0.035 }), V0 = S.rows, frame = (u, v) => (v < 1.115 || v > 3.37 ? P.steel : P.box);
    for (const s of BOTH) { wall(m, S.side(s), { u: [S.zs, ...span(-1.9, 4.2, 1.02), S.ze], v: V0, paint: frame }); wall(m, S.corner(s), { u: span(0, S.long, S.long / 4), v: V0, paint: () => P.steel }); wall(m, S.back(s), { u: [0, S.back_], v: V0, paint: () => P.steel }); for (const [u, v, part] of [[-1.88, 1.05, P.blink], [1.1, 1.05, P.blink], [4.12, 1.05, P.tail], [-1.88, 3.41, P.blink], [4.12, 3.41, P.tail]]) dot(m, S.side(s), u, v, 0.10, 0.045, part, 0.024); }
    wall(m, S.front, { u: span(-S.X0, S.X0, 0.6), v: V0, paint: frame });
    const leaves = Array.from({ length: 7 }, (_, i) => 1.135 + (i + 1) * 0.2795), folds = leaves.flatMap((y) => [y - 0.022, y - 0.006, y + 0.006, y + 0.022]);
    wall(m, S.rear, { u: [-S.xr, S.xr], v: V0, paint: () => P.steel, holes: [{ u: [-1.09, 1.09], v: [1.135, 3.33], r: 0.004, seg: 1, rings: [[0.004, -0.055, P.steel]], fill(d) { wall(m, (u, v, e = 0) => { const n = leaves.reduce((b, y) => (Math.abs(v - y) < Math.abs(b) ? v - y : b), 9), q = S.rear(u, v, d + e - (Math.abs(n) < 0.0065 ? 0.012 : 0)); return Math.abs(n) > 0.005 && Math.abs(n) < 0.0215 ? { p: q.p, n: [0, Math.sign(n) * -0.35, 0.94] } : q; }, { u: [-1.086, -0.5, 0.5, 1.086], v: [1.139, ...folds, 3.326], paint: (u, v) => (leaves.some((y) => Math.abs(v - y) < 0.006) ? P.gap : P.box) }); } }] });
    slab(m, [-0.09, 1.19, 4.225], [0.09, 1.30, 4.262], P.steel, 0.008); rod(m, soft([[-0.05, 1.25, 4.262], [-0.05, 1.25, 4.295], [0.12, 1.25, 4.295]], 0.012, 2), 0.009, P.chrome, 6); rod(m, [[0.30, 1.60, 4.236], [0.30, 1.16, 4.240]], 0.012, P.trim, 4); // latch, and the strap to pull it down
    for (const s of BOTH) rod(m, soft([[s * 1.16, 1.45, 4.28], [s * 1.16, 1.45, 4.34], [s * 1.16, 1.95, 4.34], [s * 1.16, 1.95, 4.28]], 0.03, 2), 0.011, P.steel, 6); for (const u of [-1.10, -0.2, 0, 0.2, 1.10]) dot(m, S.rear, u, 3.405, 0.085, 0.040, P.tail, 0.024); S.roof(m, P.steel); S.floor(m);
  }
  // The frame and what hangs on it.
  for (const s of BOTH) {
    m.box([Math.min(s * 0.36, s * 0.44), 0.64, -4.0], [Math.max(s * 0.36, s * 0.44), 0.90, 4.12], P.trim); bigWheel(m, s, 1.135, BACK, { r, wide: 0.24, twin: true, disc: P.steel, holes: 8 });
    guard(m, [[BACK - 0.56, 0.62], [BACK - 0.52, 0.80], [BACK - 0.36, 0.955], [BACK - 0.12, 0.985], [BACK + 0.12, 0.985], [BACK + 0.36, 0.955], [BACK + 0.52, 0.80], [BACK + 0.56, 0.62]], s * 0.55, s * 1.17, P.trim, 0.02); slab(m, [s * 0.60, 0.20, BACK + 0.66], [s * 1.16, 0.86, BACK + 0.672], P.trim, 0.004);
    slab(m, [s * 0.78, 0.76, 4.20], [s * 1.19, 0.965, 4.29], P.steel, 0.01); slab(m, [s * 0.80, 0.785, 4.285], [s * 1.05, 0.940, 4.316], P.tail, 0.012); slab(m, [s * 1.06, 0.785, 4.285], [s * 1.17, 0.940, 4.314], P.blink, 0.012); slab(m, [s * 0.50, 0.52, 4.06], [s * 0.56, 1.0, 4.14], P.steel, 0.008);
  }
  for (const z of span(-1.95, 4.05, 0.5)) m.box([-1.16, 0.90, z - 0.03], [1.16, 0.99, z + 0.03], P.trim); // the sills under the floor
  slab(m, [-1.09, 0.445, 4.10], [1.09, 0.575, 4.24], P.steel, 0.014); plate(m, 0.0, 0.84, 4.20, 1); m.box([-0.36, 0.76, 4.12], [0.36, 0.92, 4.19], P.trim);
  { // tank and battery box; a silencer; the way of the air behind the cab
    lathe(m, [-0.80, 0.66, -1.95], 2, [[0, 0], [0, 0.20], [0.03, 0.245], [0.97, 0.245], [1.0, 0.20], [1.0, 0]], P.rim, 20); for (const z of [-1.72, -1.18]) lathe(m, [-0.80, 0.66, z], 2, [[-0.025, 0.247], [-0.025, 0.252], [0.025, 0.252], [0.025, 0.247]], P.trim, 20); lathe(m, [-0.92, 0.86, -1.45], 1, [[0, 0.045], [0.05, 0.045], [0.055, 0]], P.chrome, 12);
    slab(m, [0.56, 0.42, -1.92], [1.08, 0.88, -1.28], P.trim, 0.02); slab(m, [0.54, 0.80, -1.94], [1.10, 0.90, -1.26], P.trim, 0.015); for (const z of [-1.76, -1.44]) slab(m, [1.095, 0.68, z - 0.02], [1.108, 0.86, z + 0.02], P.steel, 0.004); lathe(m, [0.72, 0.60, -1.05], 2, [[0, 0], [0.01, 0.10], [0.04, 0.14], [0.86, 0.14], [0.89, 0.10], [0.90, 0]], P.inside, 14);
    rod(m, [[-0.92, 0.95, -2.205], [-0.92, 2.52, -2.205]], 0.065, P.trim, 10); lathe(m, [-0.92, 2.52, -2.205], 1, [[0, 0.065], [0.01, 0.105], [0.14, 0.105], [0.17, 0.08], [0.17, 0]], P.trim, 14); m.box([-0.10, 0.46, -2.4], [0.10, 0.60, BACK], P.trim); m.box([-0.95, 0.38, BACK - 0.09], [0.95, 0.56, BACK + 0.09], P.trim); m.box([-0.24, 0.27, BACK - 0.22], [0.24, 0.66, BACK + 0.22], P.trim); m.box([-0.92, 0.36, FRONT - 0.06], [0.92, 0.50, FRONT + 0.06], P.trim); m.box([-0.55, 0.44, -4.1], [0.55, 1.0, -2.4], P.gap);
  }
}

// ---- a tractor with a long nose and a place to sleep, 6.4 m -----------------------------------------------------------------------------------
export function tractor(m) {
  const r = 0.5, FRONT = -2.1, BACK = [1.15, 2.4];
  { // the hood
    const S = shell({ W: 0.80, z0: -3.02, z1: -1.40, rf: 0.13, rr: 0.03, bow: 0.02, rows: [0.78, 1.0, 1.30, 1.52], side: curve([[0.78, 0], [1.35, 0], [1.52, 0.02]]), taper: curve([[-3.0, 0.17], [-2.85, 0.17], [-1.7, 0.01], [-1.4, 0]]), round: 0.15, crown: 0.07, belt: 1.2, lift: curve([[-3.02, 1.56], [-2.6, 1.70], [-2.0, 1.80], [-1.4, 1.88]]) }), V0 = S.rows, U = [S.zs, ...span(-2.7, -1.6, 0.36), S.ze], X = 0.50;
    for (const s of BOTH) { wall(m, S.side(s), { u: U, v: V0, paint: () => P.paint, holes: [{ u: [-1.86, -1.56], v: [1.18, 1.42], r: 0.03, rings: [[0.012, 0.005, P.chrome], [0.018, -0.01, P.gap]], part: P.grille }], seams: [{ u: -1.50, v: [0.8, 1.7] }] }); wall(m, S.corner(s), { u: span(0, S.long, S.long / 4), v: V0, paint: () => P.paint }); { const q = S.side(s)(-1.55, 1.08, 0.012).p; stud(m, q, [0.03, 0.10, 0.035], P.trim); } }
    wall(m, S.front, { u: span(-S.X0, S.X0, 0.2), v: V0, paint: () => P.paint, holes: [{ u: [-X, X], v: [0.82, 1.48], r: 0.07, rings: [[0.010, 0.022, P.chrome], [0.034, 0.024, P.chrome], [0.046, -0.02, P.chrome]], part: P.gap }] }); for (let i = -6; i <= 6; i++) { const z = S.front(i * 0.066, 1.15).p[2], at = (dx, dz, n) => [0.87, 1.428].map((y) => ({ p: [i * 0.066 + dx, y, z + dz + 0.004], n })), [a, b, c, d] = [at(-0.010, 0.016, [-0.9, 0, -0.44]), at(-0.006, -0.012, [-0.35, 0, -0.94]), at(0.006, -0.012, [0.35, 0, -0.94]), at(0.010, 0.016, [0.9, 0, -0.44])]; for (const [q, w] of [[a, b], [b, c], [c, d]]) quad(m, q[0], w[0], w[1], q[1], P.chrome); } S.roof(m, P.paint, U);
  }
  { // bumper, lamps, and the wings that sweep over the wheels
    const S = shell({ W: 1.22, z0: -3.19, z1: -2.2, rf: 0.17, rr: 0.05, bow: 0.05, rows: [0.4, 0.7], round: 0.02 }); S.rail(m, [[0.42, -0.10], [0.395, -0.01], [0.41, 0.008], [0.70, 0.008], [0.715, -0.01], [0.69, -0.10]], P.chrome, 0.20); for (const s of BOTH) lathe(m, [s * 0.40, 0.56, -3.178], 2, [[-0.02, 0], [-0.02, 0.05], [0.0, 0.056]], P.gap, 14); plate(m, 0, 0.54, -3.202, -1); m.box([-1.0, 0.42, -3.08], [1.0, 0.68, -2.98], P.gap);
    const line = [[-3.00, 0.72], [-3.03, 0.90], [-2.98, 1.06], [-2.84, 1.155], [-2.60, 1.20], [-2.35, 1.215], [-2.10, 1.215], [-1.86, 1.19], [-1.68, 1.12], [-1.54, 0.99], [-1.46, 0.82], [-1.43, 0.62]];
    for (const s of BOTH) {
      guard(m, line, s * 0.60, s * 1.215, P.paint, 0.05, P.gap); slab(m, [s * 0.60, 0.735, -2.985], [s * 1.17, 1.02, -2.70], P.gap, 0.01); m.box([Math.min(s * 0.58, s * 0.62), 0.62, -3.0], [Math.max(s * 0.58, s * 0.62), 1.14, -1.46], P.gap);
      slab(m, [s * 0.655, 0.915, -3.115], [s * 1.045, 1.165, -2.92], P.chrome, 0.045); { const z = -3.119, c = [s * 0.85, 1.04], q = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * Math.PI, e = (v) => Math.sign(v) * Math.abs(v) ** 0.5; q.push({ p: [c[0] + 0.165 * e(Math.cos(a)), c[1] + 0.095 * e(Math.sin(a)), z], n: [0, 0, -1] }); } for (let i = 1; i < 23; i++) tri(m, q[0], q[i], q[i + 1], P.head); } slab(m, [s * 1.045, 0.96, -3.07], [s * 1.085, 1.12, -2.97], P.blink, 0.012);
      bigWheel(m, s, 1.165, FRONT, { r, wide: 0.27 }); for (const z of BACK) bigWheel(m, s, 1.17, z, { r, wide: 0.265, twin: true });
    }
  }
  { // cab and sleeper: one sheet, its roof goes up to the height of what comes behind
    const S = shell({ W: 1.1875, z0: -1.56, z1: 0.70, rf: 0.18, rr: 0.05, bow: 0.06, rows: [1.0, 1.5, 1.93, 2.72, 2.78], side: curve([[1.0, 0.01], [1.3, 0], [2.0, 0], [2.78, 0.05]]), front: curve([[1.0, 0], [1.88, 0.02], [2.78, 0.42]]), round: 0.14, crown: 0.04, belt: 2.72, lift: curve([[-1.3, 2.93], [-1.0, 3.02], [-0.6, 3.30], [-0.1, 3.66], [0.35, 3.86], [0.7, 3.90]]), lean: 0.95 }), V0 = S.rows, U = [S.zs, ...span(-1.15, 0.6, 0.35), S.ze];
    for (const s of BOTH) {
      wall(m, S.side(s), { u: U, v: V0, paint: () => P.paint, holes: [pane([-0.96, -0.20], [1.95, 2.63], 0.07), pane([-1.17, -0.99], [1.97, 2.50], 0.05), { u: [-0.36, -0.18], v: [1.62, 1.71], r: 0.03, rings: [[0.012, -0.016, P.gap]], part: P.chrome }], seams: [{ u: -1.225, v: [1.06, 2.70] }, { u: -0.12, v: [1.06, 2.70] }, { v: 1.06, u: [-1.225, -0.12] }, { v: 2.70, u: [-1.225, -0.12] }, { u: -0.02, v: [1.0, 2.75], w: 0.02 }, ...flap([0.08, 0.60], [1.10, 1.62])] });
      wall(m, S.corner(s), { u: span(0, S.long, S.long / 4), v: V0, paint: () => P.paint }); wall(m, S.back(s), { u: span(0, S.back_, S.back_ / 2), v: V0, paint: () => P.paint });
      { const q = S.side(s)(-0.27, 1.675, 0.014).p; slab(m, [q[0] - 0.007, 1.655, -0.345], [q[0] + 0.007, 1.69, -0.195], P.chrome, 0.006); } rod(m, soft([[s * 1.18, 1.18, -0.07], [s * 1.235, 1.18, -0.07], [s * 1.235, 2.05, -0.07], [s * 1.18, 2.05, -0.07]], 0.03, 2), 0.014, P.chrome, 7);
      for (const y of [1.30, 1.42]) dot(m, S.side(s), 0.66, y, 0.03, 0.05, P.blink, 0.02); mirror(m, s, [1.37, 2.12, -1.12], [0.17, 0.42], [[s * 1.12, 2.58, -1.0], [s * 1.18, 1.86, -1.05]]);
      // an air cleaner on the cowl, a tank under the door with two steps, a stack behind the sleeper
      lathe(m, [s * 1.0, 1.24, -1.44], 1, [[0, 0.05], [0.07, 0.15], [0.62, 0.155], [0.62, 0.168], [0.67, 0.168], [0.74, 0.14], [0.79, 0]], P.chrome, 14); rod(m, soft([[s * 1.0, 1.95, -1.44], [s * 1.0, 2.0, -1.50], [s * 0.70, 1.80, -1.50]], 0.05, 2), 0.05, P.trim, 7);
      lathe(m, [s * 0.90, 0.71, -1.33], 2, [[0, 0], [0.004, 0.20], [0.03, 0.285], [0.055, 0.305], [1.80, 0.305], [1.825, 0.285], [1.851, 0.20], [1.855, 0]], P.chrome, 24); for (const z of [-1.18, -0.42, 0.36]) lathe(m, [s * 0.90, 0.71, z], 2, [[-0.028, 0.311], [0.028, 0.311]], P.steel, 24); lathe(m, [s * 1.0, 0.985, 0.16], 1, [[0, 0.055], [0.05, 0.055], [0.056, 0]], P.chrome, 10);
      for (const y of [0.52, 0.86]) { slab(m, [s * 1.03, y, -1.02], [s * 1.245, y + 0.03, -0.52], P.steel, 0.008); } for (const z of [-1.0, -0.54]) slab(m, [s * 1.215, 0.50, z - 0.02], [s * 1.232, 0.92, z + 0.02], P.steel, 0.005);
      { const x = s * 1.09, z = 0.845; lathe(m, [x, 0, z], 1, [[0.98, 0.03], [1.02, 0.066], [1.30, 0.066], [1.30, 0.10, P.steel], [2.45, 0.10], [2.45, 0.066, P.chrome], [3.52, 0.066]], P.chrome, 14); rod(m, soft([[x, 3.50, z], [x, 3.62, z], [x + s * 0.03, 3.74, z + 0.11]], 0.07, 3), 0.066, P.chrome, 12, false); rod(m, [[x, 2.9, z], [s * 1.0, 2.9, 0.68]], 0.018, P.chrome, 5); }
    }
    wall(m, S.front, { u: span(-S.X0, S.X0, 0.25), v: V0, paint: () => P.paint, holes: [pane([-0.96, -0.022], [1.95, 2.66], 0.08, P.shield, SCREEN), pane([0.022, 0.96], [1.95, 2.66], 0.08, P.shield, SCREEN)] }); wall(m, S.rear, { u: span(-S.xr, S.xr, 0.7), v: V0, paint: () => P.paint, holes: [pane([-0.40, 0.40], [1.95, 2.35], 0.06)] }); S.roof(m, P.paint, U); S.floor(m);
    S.rail(m, [[2.68, 0.012], [2.60, 0.215], [2.615, 0.225], [2.715, 0.02]], P.paint, -1); for (const u of [-0.86, -0.30, 0, 0.30, 0.86]) { const p = S.front(u, S.top - 0.03, 0).p; lathe(m, [p[0], p[1] - 0.01, p[2] - 0.05], 2, [[0, 0], [0.01, 0.022], [0.04, 0.036], [0.16, 0.030], [0.20, 0]], P.blink, 9); }
    wiper(m, S.front, [-0.55, 1.915], [-0.42, 2.22], 0.50); wiper(m, S.front, [0.42, 1.915], [0.55, 2.22], 0.50);
  }
  // The frame, the plate the trailer lies on, the lamps.
  for (const s of BOTH) {
    m.box([Math.min(s * 0.36, s * 0.45), 0.70, -2.95], [Math.max(s * 0.36, s * 0.45), 0.98, 3.12], P.trim); slab(m, [s * 0.52, 0.985, 0.60], [s * 0.80, 1.005, 1.0], P.steel, 0.004); slab(m, [s * 0.40, 0.98, 1.36], [s * 0.50, 1.13, 2.14], P.trim, 0.01); slab(m, [s * 0.70, 0.20, 2.985], [s * 1.20, 0.86, 2.998], P.trim, 0.004); rod(m, [[s * 0.44, 0.90, 2.99], [s * 1.20, 0.90, 2.99]], 0.02, P.chrome, 6); slab(m, [s * 0.70, 0.20, 3.0], [s * 1.20, 0.27, 3.006], P.chrome, 0.002);
    for (const x of [0.50, 0.70]) lamp(m, s * x, 0.87, 3.17, 0.055, P.tail); lamp(m, s * 0.86, 0.87, 3.17, 0.045, P.blink); guard(m, [[0.55, 0.70], [0.565, 0.84], [0.62, 0.96], [0.70, 1.04], [0.80, 1.085], [0.92, 1.10]], s * 0.62, s * 1.19, P.chrome, 0.012, P.trim); 
    for (const [x, h, sag] of [[0.20, 1.98, 0.40], [0.30, 1.90, 0.52]]) rod(m, Array.from({ length: 10 }, (_, i) => { const k = i / 9; return [s * mix(x, x * 0.55, k), mix(h, 1.74, k) - sag * 4 * k * (1 - k), mix(0.70, 1.26, k)]; }), 0.013, P.trim, 5, false); // the hoses that go to it
  }
  slab(m, [-0.92, 0.78, 3.10], [0.92, 0.96, 3.16], P.steel, 0.012); plate(m, 0, 0.87, 3.17, 1); m.box([-0.36, 0.74, 3.0], [0.36, 0.94, 3.1], P.trim);
  turned(m, [0, 1.12, 1.78], 0, -0.05, () => { lathe(m, [0, 1.10, 1.70], 1, [[0, 0], [0, 0.44], [0.012, 0.47], [0.045, 0.47], [0.055, 0.45], [0.055, 0]], P.inside, 18); for (const s of BOTH) slab(m, [s * 0.10, 1.10, 1.80], [s * 0.40, 1.156, 2.26], P.inside, 0.012); });
  m.box([-0.98, r - 0.09, FRONT - 0.07], [0.98, r + 0.07, FRONT + 0.07], P.trim); for (const z of BACK) { m.box([-0.96, r - 0.09, z - 0.09], [0.96, r + 0.09, z + 0.09], P.trim); m.box([-0.24, r - 0.22, z - 0.22], [0.24, r + 0.24, z + 0.22], P.trim); } m.box([-0.40, 0.42, -2.9], [0.40, 1.05, -0.4], P.gap); m.box([-0.07, 0.46, -0.4], [0.07, 0.60, 2.4], P.trim);
}

// ---- a dry van behind it, 14.6 m --------------------------------------------------------------------------------------------------------------
export function trailer(m) {
  const S = shell({ W: 1.275, z0: -7.295, z1: 7.275, rf: 0.14, rr: 0.014, rows: [1.11, 1.275, 1.9, 2.8, 3.6, 3.95, 4.045], round: 0.04, crown: 0.01 }), V0 = S.rows, AXLES = [4.65, 5.9], r = 0.5, frame = (u, v) => (v < 1.275 || v > 3.95 ? P.steel : P.box);
  for (const s of BOTH) {
    wall(m, S.side(s), { u: [S.zs, ...span(-7.0, 7.1, 1.41), S.ze], v: V0, paint: frame }); wall(m, S.corner(s), { u: span(0, S.long, S.long / 5), v: V0, paint: frame }); wall(m, S.back(s), { u: [0, S.back_], v: V0, paint: () => P.steel });
    for (const [u, v, part] of [[-7.02, 1.19, P.blink], [-3.0, 1.075, P.blink], [0.4, 1.075, P.blink], [7.12, 1.19, P.tail], [-7.02, 4.0, P.blink], [7.12, 4.0, P.tail]]) dot(m, S.side(s), u, Math.max(v, 1.13), 0.10, 0.045, part, 0.026);
    for (const z of AXLES) bigWheel(m, s, 1.215, z, { r, wide: 0.265, twin: true }); slab(m, [s * 0.72, 0.22, 6.62], [s * 1.24, 1.08, 6.632], P.trim, 0.004);
    // legs to stand on: a square post, a thinner one in it, a foot; stays, the shaft from one to the other, the crank
    slab(m, [s * 0.86, 0.58, -4.76], [s * 0.98, 1.11, -4.64], P.trim, 0.012); slab(m, [s * 0.88, 0.34, -4.74], [s * 0.96, 0.60, -4.66], P.steel, 0.008); slab(m, [s * 0.80, 0.30, -4.84], [s * 1.04, 0.335, -4.56], P.steel, 0.008); rod(m, [[s * 0.92, 0.66, -4.64], [s * 0.92, 1.10, -4.10]], 0.022, P.trim, 6); rod(m, [[s * 0.90, 0.70, -4.70], [s * 0.20, 1.10, -4.70]], 0.018, P.trim, 6);
    // the skirt that keeps the wind out, in four pieces, cut away before the legs
    for (let i = 0; i < 4; i++) { const a = -2.2 + i * 1.325, b = a + 1.317, at = (u, v, d = 0) => { const x = s * (1.165 + d), k = i === 0 ? Math.max(0, 1 - (u - a) / 0.5) : 0; return { p: [x, mix(v, 1.11, k * 0.72 * (1 - (v - 0.45) / 0.66)), u], n: [s, 0, 0] }; }; wall(m, at, { u: i === 0 ? [a, a + 0.25, a + 0.5, b] : [a, b], v: [0.45, 0.50, 1.11], paint: (u, v) => (v < 0.5 ? P.trim : P.steel), seams: i ? [{ u: a + 0.006, v: [0.45, 1.11], w: 0.012 }] : [] }); wall(m, (u, v, d) => { const q = at(u, v, d - 0.014); return { p: q.p, n: [-s, 0, 0] }; }, { u: i === 0 ? [a, a + 0.25, a + 0.5, b] : [a, b], v: [0.45, 1.11], paint: () => P.gap }); }
  }
  rod(m, [[-0.92, 0.94, -4.70], [0.92, 0.94, -4.70]], 0.02, P.trim, 6); rod(m, soft([[-0.98, 0.94, -4.70], [-1.16, 0.94, -4.70], [-1.16, 0.72, -4.70], [-1.24, 0.72, -4.70]], 0.03, 2), 0.011, P.steel, 6);
  // The nose: plates between posts, where the hoses end, two lamps high up.
  wall(m, S.front, { u: span(-S.X0, S.X0, 0.6), v: V0, paint: frame, seams: [{ u: -0.38, v: [1.3, 3.94] }, { u: 0.38, v: [1.3, 3.94] }] }); slab(m, [-0.32, 1.62, -7.33], [0.32, 1.86, -7.292], P.steel, 0.01); for (const x of [-0.22, 0, 0.22]) lathe(m, [x, 1.74, -7.36], 2, [[-0.03, 0], [-0.03, 0.035], [0.03, 0.045]], P.trim, 12); for (const u of [-1.05, 1.05]) dot(m, S.front, u, 3.99, 0.10, 0.045, P.blink, 0.026);
  // The tail: a frame, two leaves with rubber round them, four bars that lock them, five hinges a side.
  const X = 1.185; wall(m, S.rear, { u: [-S.xr, S.xr], v: V0, paint: () => P.steel, holes: [{ u: [-X, X], v: [1.245, 3.955], r: 0.004, seg: 1, rings: [[0.004, -0.02, P.steel], [0.022, -0.012, P.trim]], fill(d) { wall(m, (u, v, e = 0) => S.rear(u, v, d + e), { u: [-X + 0.022, -0.6, 0.6, X - 0.022], v: [1.267, 1.7, 2.3, 2.9, 3.5, 3.933], seams: [{ u: 0, v: [1.267, 3.933], w: 0.026 }] }); } }] });
  for (const s of BOTH) {
    for (const x of [0.33, 0.86]) { rod(m, [[s * x, 1.19, 7.297], [s * x, 4.0, 7.297]], 0.0165, P.steel, 8); for (const y of [1.21, 3.975]) slab(m, [s * x - 0.045, y - 0.03, 7.27], [s * x + 0.045, y + 0.03, 7.325], P.steel, 0.008); for (const y of [1.62, 2.35, 3.15, 3.7]) slab(m, [s * x - 0.05, y - 0.028, 7.262], [s * x + 0.05, y + 0.028, 7.318], P.steel, 0.008); }
    for (const [x, y] of [[0.33, 1.86], [0.86, 1.98]]) { rod(m, soft([[s * x, y, 7.30], [s * x, y, 7.325], [s * (x - 0.03 + (x < 0.5 ? 0.42 : -0.40)), y - 0.03, 7.325]], 0.02, 2), 0.012, P.steel, 6); slab(m, [s * (x + (x < 0.5 ? 0.30 : -0.28)) - 0.03, y - 0.06, 7.262], [s * (x + (x < 0.5 ? 0.30 : -0.28)) + 0.03, y + 0.03, 7.318], P.steel, 0.006); }
    for (const y of [1.42, 2.0, 2.6, 3.2, 3.78]) { slab(m, [s * 1.06, y - 0.045, 7.262], [s * 1.255, y + 0.045, 7.284], P.steel, 0.006); rod(m, [[s * 1.225, y - 0.06, 7.292], [s * 1.225, y + 0.06, 7.292]], 0.013, P.steel, 7); }
    slab(m, [s * 0.74, 0.92, 7.19], [s * 1.26, 1.12, 7.27], P.steel, 0.012); for (const [x, part] of [[0.86, P.tail], [1.01, P.tail], [1.16, P.tail]]) lamp(m, s * x, 1.02, 7.272, 0.056, part); slab(m, [s * 0.52, 0.55, 7.10], [s * 0.60, 1.11, 7.20], P.steel, 0.01); m.box([Math.min(s * 0.42, s * 0.52), 0.82, 3.9], [Math.max(s * 0.42, s * 0.52), 1.11, 6.7], P.trim); for (const z of AXLES) lathe(m, [s * 0.47, 0.56, z + 0.30], 1, [[0, 0.10], [0.05, 0.135], [0.22, 0.135], [0.27, 0.09]], P.trim, 12);
  }
  for (const u of [-1.12, -0.2, 0, 0.2, 1.12]) dot(m, S.rear, u, 4.0, 0.085, 0.040, P.tail, 0.026); slab(m, [-1.20, 0.455, 7.12], [1.20, 0.575, 7.25], P.steel, 0.014); slab(m, [-0.50, 0.93, 7.19], [0.50, 1.11, 7.27], P.steel, 0.01); plate(m, 0, 1.02, 7.276, 1);
  for (const z of AXLES) { m.box([-0.98, r - 0.075, z - 0.075], [0.98, r + 0.075, z + 0.075], P.trim); } m.box([-0.5, 1.0, -6.9], [0.5, 1.11, -5.6], P.gap); lathe(m, [0, 0.86, 3.3], 2, [[0, 0], [0.01, 0.10], [0.04, 0.13], [0.76, 0.13], [0.79, 0.10], [0.8, 0]], P.inside, 14); S.roof(m, P.box); S.floor(m);
}

const L = { lorry: 8.6, bus: 12.2, tractor: 6.4, trailer: 14.6 };
/**
 * The four as cars.mjs keeps them. axles from the middle (m), r of a wheel, out: where its outer face stands; belly: from which height on, and between which places along it, nothing may let the sun through;
 * under: how far out the road under it is dark, how much light it keeps; lens: the two lenses of a lamp; cabin: belt, roof, half width, first row of seats.
 */
export const trucks = () => ({
  lorry: { of: 'lorry', make: lorry, long: L.lorry, wide: 1.225, axles: [-3.2, 2.275], r: 0.47, out: 1.135, belly: [1.0, -2.05, 4.2], under: [1.1, 4.1, 0.16], lens: [0.69, 0.84, 0.82, 0.84], cabin: [1.40, 2.36, 1.0, -3.12] },
  bus: { of: 'bus', make: bus, long: L.bus, wide: 1.275, axles: [-3.5, 3.1], r: 0.5, out: 1.245, belly: [0.34, -5.8, 5.9], under: [1.15, 5.9, 0.05], lens: [0.79, 0.80, 0.95, 0.80], cabin: [1.33, 2.74, 1.22, -5.0] },
  tractor: { of: 'tractor', make: tractor, long: L.tractor, wide: 1.25, axles: [-2.1, 1.15, 2.4], r: 0.5, out: 1.17, belly: [1.05, -1.3, 0.62], under: [1.1, 3.0, 0.14], lens: [0.775, 1.04, 0.925, 1.04], cabin: [1.95, 2.86, 1.08, -0.42] },
  trailer: { of: 'trailer', make: trailer, long: L.trailer, wide: 1.275, axles: [4.65, 5.9], r: 0.5, out: 1.215, belly: [1.12, -7.2, 7.2], under: [1.15, 7.1, 0.30], lens: [9, 9, 9, 9], cabin: [9, 9.5, 1, 0] },
});
