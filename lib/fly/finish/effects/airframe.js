import { FINISH_AIRCRAFT_ON } from '../../finish-line.js';
import { heroSlug } from '../aircraft/models.js';
import { AIRFRAMES } from '../flight/airframes.js';
import { airlinerRows, airRow, wheelRow } from '../aircraft/airliners.js';

/**
 * Where the air is thin round each aircraft. Body metres, right half (x > 0), nose -z; measured from the models
 * (top view of every triangle) and held by scripts/finish/verify-effects.mjs.
 *
 *   wing   root, kink, tip: [x, leading edge z, trailing edge z, skin height y]
 *   body   [half width, height of its back at the wing, nose z, tail z]
 *   core   where the strake or chine vortex starts and where it crosses the trailing edge: [x, y, z, x, z], null without one
 *   tip    [x, y, z] of the trailing edge at the tip
 *   red    how far aft of the middle the red lamp on the back sits, where the model has one of glass
 *   slot   of a flat nozzle: what its width and its height are multiplied by to make the circle `jet`
 *   jet    radius of a nozzle, m; 0 = no jet. Where the nozzles are the drawn aircraft knows itself
 *   soot   0..1 dark smoke of an old engine
 *   stubs  where the exhaust pipes of a piston engine end, right side
 *   tyre   half width and radius of a main wheel, of a nose or tail wheel, m
 *   feet   where the wheels of a leg stand round the place flightState.wheels gives, [outward, aft]; one of them if left out
 */
/** The wheels of a truck: pairs `spread` metres either side of it, one at every z of axles. */
const truck = (spread, axles, x = 0, z = 0) => axles.flatMap((a) => [[x - spread, z + a], [x + spread, z + a]]);
const ONE = [[0, 0]];
const WHEELS = {
  bane: { tyre: [.17,.51,.105,.35], main: truck(.32,[-.56,.56]) },
  shrike: { tyre: [.135,.45,.105,.305] },
  ...airlinerRows((r, f) => { const w = wheelRow(r, f); return { tyre: w.tyre, main: truck(w.spread, w.axles), nose: truck(w.nose, [0]) }; }),
  fighter: { tyre: [0.15, 0.42, 0.1, 0.29] },
  military: { tyre: [0.15, 0.42, 0.1, 0.3] },
  'warbird-jet': { tyre: [0.1, 0.3, 0.07, 0.22] },
  f35: { tyre: [0.14, 0.37, 0.09, 0.245] },
  'warbird-prop': { tyre: [0.12, 0.343, 0.06, 0.16] },
  prop: { tyre: [0.075, 0.2, 0.065, 0.17] },
  glider: { tyre: [0.06, 0.19, 0.03, 0.1] },
  bizjet: { tyre: [0.1, 0.34, 0.07, 0.225], main: truck(0.185, [0]), nose: truck(0.13, [0]) },
  airliner: { tyre: [0.24, 0.635, 0.17, 0.508], main: truck(0.53, [-0.73, 0.73]), nose: truck(0.3, [0]) },
  cargo: { tyre: [0.22, 0.62, 0.22, 0.62], main: [...truck(0.54, [-0.74, 0.74]), ...truck(0.54, [-0.74, 0.74], -3.58, 3.2)], nose: truck(0.46, [0]) },
  'flying-wing': { tyre: [0.17, 0.5, 0.12, 0.36], main: truck(0.32, [-0.56, 0.56]), nose: truck(0.2, [0]) },
  c17: { tyre: [0.24, 0.635, 0.19, 0.508], main: [-1.65, 1.65].flatMap((z) => [-0.7, -0.03, 0.63].map((x) => [x, z])), nose: truck(0.36, [0]) },
  concorde: { tyre: [0.19, 0.6, 0.13, 0.395], main: truck(0.37, [-0.69, 0.69]), nose: truck(0.22, [0]) },
};

const ROWS = {
  bane: { wing: [[2.3,-10.8,11,.94],[10.8,-1.92,8.9,.32],[24.6,8.47,11.51,.5]], body: [5.8,2.34,-13,13], core: null, tip: [25.8,.56,11.45], jet: .54, soot: 0 },
  shrike: { wing: [[2.8,-2.61,4.6,.23],[4.9,-.43,4.35,.14],[7.45,2.25,3.93,.02]], body: [1.68,1.25,-10.4,10.4], core: [1.22,.04,-5.1,2.9,4.45], tip: [7.6,-.04,3.91], jet: .49, soot: .05 },
  ...airlinerRows(airRow),
  fighter: { wing: [[1.5, -2.9, 6.6, 0.46], [3.5, -0.42, 5.48, 0.17], [6.9, 2.9, 4.55, 0.01]], body: [1.5, 0.62, -10.5, 9.4], core: [1.05, 0.2, -4.1, 2.75, 5.8], tip: [7, -0.02, 4.5], jet: 0.515, soot: 0 },
  military: { wing: [[1.4, -1.6, 4.6, 0.12], [3.4, -0.2, 4.25, 0.1], [6.7, 2.1, 3.5, 0.31]], body: [1.35, 0.95, -8.5, 8.2], core: [1.0, 0.36, -3.2, 2.3, 4.6], tip: [6.85, 0.32, 3.5], jet: 0.44, soot: 0.15 },
  'warbird-jet': { wing: [[0.95, -0.8, 4.4, 0.02], [2.4, 0.45, 4.4, 0.07], [4.7, 2.8, 3.15, 0.22]], body: [0.8, 0.6, -6, 5.6], core: [0.7, 0.22, -2.4, 1.6, 4.4], tip: [4.85, 0.22, 3.1], jet: 0.3, soot: 0.8 },
  f35: { wing: [[1.5, -2.2, 3.1, 0.24], [2.7, -0.84, 3.06, 0.18], [5.2, 0.85, 2.3, 0.05]], body: [1.45, 0.75, -8.1, 6.3], core: [0.85, 0.3, -4.3, 1.75, 3.2], tip: [5.33, 0.02, 2.3], jet: 0.59, soot: 0 },
  'warbird-prop': { wing: [[0.7, -1.7, 0.7, -0.37], [2.8, -1.5, 0.3, -0.22], [5.55, -1.3, -0.2, -0.04]], body: [0.6, 0.45, -4.4, 5.3], core: null, tip: [5.64, -0.06, -0.3], jet: 0, soot: 0.25, stubs: [0.465, 0.475, 0.482, 0.488, 0.492, 0.495].map((x, i) => [x, 0.095, 0.205 * i - 3.03]) },
  prop: { wing: [[0.6, -1.29, 0.2, 1.01], [2.4, -1.29, -0.06, 1.04], [5.85, -1.18, -0.11, 1.18]], body: [0.6, 0.6, -4.5, 4.4], core: null, tip: [5.94, 1.18, -0.2], jet: 0, soot: 0 },
  glider: { wing: [[0.4, -0.75, 0.05, 0.16], [3.85, -0.65, -0.05, 0.21], [9.5, -0.56, -0.38, 0.39]], body: [0.35, 0.33, -4, 3.9], core: null, tip: [9.63, 0.4, -0.35], jet: 0, soot: 0 },
  bizjet: { wing: [[1.1, -2.1, 3.3, -0.2], [4.25, -0.62, 3.62, -0.09], [10.4, 2.7, 4.2, 0.24]], body: [1.05, 0.94, -10, 9.6], core: null, tip: [10.58, 0.3, 4.2], jet: 0.42, soot: 0 },
  airliner: { wing: [[3.1, -6, 9.6, -0.5], [11.8, -1.6, 10.3, -0.25], [28.8, 7.6, 12.1, 0.66]], body: [2.95, 2.9, -28.5, 27], core: null, tip: [29.7, 0.75, 12.2], jet: 0.95, soot: 0.05 },
  cargo: { wing: [[3.3, -7.2, 11.4, -0.65], [13.1, -1.7, 12.6, -0.3], [31.8, 9.3, 14.9, 0.82]], body: [3.2, 3.4, -35, 33], core: null, tip: [32.8, 0.95, 15], jet: 0.85, soot: 0.55 },
  'flying-wing': { wing: [[2.3, -7.5, 7.5, 0.9], [11, -1.8, 3.15, 0.25], [21.2, 4.8, 7.4, 0.07]], body: [4.6, 1.5, -9, 8], core: null, tip: [22, 0.05, 6.4], jet: 0.55, soot: 0 },
  c17: { wing: [[2.8, -7.8, 5, 3.5], [10.3, -4.9, 4.64, 3.15], [25, 2.4, 4.64, 1.97]], body: [2.75, 3.5, -26.5, 25], core: null, tip: [25.8, 1.95, 4.6], jet: 0.8, soot: 0.5 },
  concorde: { wing: [[1.9, -10.8, 23, -0.3], [6.5, 3.4, 22.7, -0.4], [12.4, 17.8, 21.6, -0.52]], body: [1.45, 1.5, -30.8, 30], core: [1.7, -0.25, -11.5, 7.2, 22.6], tip: [12.78, -0.55, 21.5], jet: 0.62, soot: 0.45 },
};

/** The same for AIRCRAFT's new models (aircraft/models.js), by the name of the model. Vector, F-35A and Mustang were measured above. */
export const MODEL_ROWS = {
  talon: { wing: [[1.8, -2.6, 5.08, 0.22], [3.4, 0.08, 5.08, 0.15], [6.6, 3.6, 5.08, 0.01]], body: [1.4, 0.9, -8.9, 8.3], core: [1.0, 0.3, -4, 2.4, 5.1], tip: [6.8, -0.02, 4.9], jet: 0.4, slot: [0.8, 1.7], red: 0.9, soot: 0.15 },
  leviathan: { wing: [[3.3, -14.6, 0.2, -1.5], [11.5, -7.3, 2.2, -1], [31.5, 10.2, 14.1, 1]], body: [3.2, 3.6, -35.3, 34.2], core: null, tip: [32.2, 1.5, 14], jet: 0.62, soot: 0.55 },
  stratoliner: { wing: [[3, -9.2, 2.4, -0.6], [9, -5.2, 2.6, -0.8], [29, 10.2, 11.6, 1.86]], body: [2.95, 3, -28.4, 28.5], core: null, tip: [30, 2, 12.1], jet: 0.6, soot: 0.05 },
  c17: { wing: [[2.8, -9.3, 4.6, 3.55], [10.4, -5, 2.6, 3.2], [25, 3, 5.7, 2.3]], body: [2.75, 4.1, -26.5, 26.4], core: null, tip: [25.8, 2.9, 5.9], jet: 0.52, soot: 0.5 },
  concorde: { wing: [[1.9, -7.2, 19.4, -0.7], [6.4, 6.5, 19.4, -0.97], [12.4, 17.2, 19.4, -1.46]], body: [1.45, 1.66, -31.9, 30.8], core: [1.8, -0.7, -8.5, 7.2, 19.4], tip: [12.75, -1.5, 19.4], jet: 0.56, soot: 0.45 },
  skylark: { wing: [[0.6, -1.3, 0.2, 1.24], [2.4, -1.3, 0.2, 1.28], [5.3, -1.1, -0.1, 1.34]], body: [0.55, 1.2, -4, 4.94], core: null, tip: [5.45, 1.3, -0.2], jet: 0, soot: 0 },
};

/** Height of the back a quarter of the way aft and of the belly in the middle, m, where the beacons sit; measured on AIRCRAFT's models. */
const HULL = {
  bane: [1.28, -.85], shrike: [.54, -.53],
  a220: [1.85, -1.85], a320: [2.07, -2.07], a330: [2.96, -2.82], a350: [3.29, -3.16], b737: [2.2, -2], b757: [2, -2], b767: [2.7, -2.85], b777: [3.2, -3.13], b787: [3.12, -3.06], business: [1.19, -1.31], crj: [1.34, -1.41], ejet: [1.67, -1.67],
  fighter: [0.63, -0.66], military: [0.66, -0.65], 'warbird-jet': [0.83, -0.73], f35: [0.8, -1.08], 'warbird-prop': [0.69, -1.04], prop: [0.91, -0.68], glider: [0.34, -0.39],
  bizjet: [1.14, -1.34], airliner: [2.98, -3.28], cargo: [3.59, -3.6], 'flying-wing': [1.29, -0.45], c17: [3.48, -3.43], concorde: [1.66, -1.66],
};
const known = new Map();
/** The row with what the flight core knows of the type: mass, wing area, the load it is built for, span. */
export function aeroOf(id) {
  let a = known.get(id);
  if (!a) {
    const row = (FINISH_AIRCRAFT_ON && MODEL_ROWS[heroSlug(id)]) || ROWS[id] || ROWS.fighter;
    const F = AIRFRAMES[id] ?? AIRFRAMES.fighter;
    const { tyre, main = ONE, nose = ONE } = WHEELS[id] ?? WHEELS.fighter;
    a = Object.freeze({ ...row, id, tyre, feet: { main, nose }, m: F.m, S: F.S, nmax: F.nmax, span: 2 * row.tip[0], length: row.body[3] - row.body[2], hull: (FINISH_AIRCRAFT_ON && HULL[id]) || [row.body[1], -0.9 * row.body[1] - 0.1], burner: F.eng === 'ab', prop: F.eng === 'prop' });
    known.set(id, a);
  }
  return a;
}
export const AERO_IDS = Object.keys(ROWS);
