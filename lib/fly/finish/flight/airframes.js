/**
 * One row per hangar aircraft for core.js. SI units, sea-level static thrust in newtons. Loadings and
 * limits sit close to the real counterparts, thrust is about a quarter higher so that a chase never feels slow.
 *
 *   m kg, S m2, b m      mass, wing area, span
 *   cla, clm, inc        lift slope 1/rad, clean CLmax, zero-lift incidence rad
 *   cd0, k, khi          drag at zero lift, induced factor, extra drag above CL 0.8
 *   mdd, cdw             drag rise Mach, height of the wave drag hump
 *   eng                  'ab' 'fan' 'prop' 'none'; dry and wet N, p W, lapse = density exponent, up and down = spool s, intake = Mach it starts to choke at (1.9)
 *   nmax, nhi, nmin      g: full pull, High-G, full push
 *   lim, steer           share of CLmax a full pull uses, and the share of that a turn key uses
 *   over                 angle of attack a type without protection reaches in Pilot handling, x the stall angle
 *   roll, qmax           deg/s; wp wq wr = roll, pitch and yaw bandwidth 1/s; ka = angle of attack loop 1/s
 *   ias, mmo, ne         slow and cruise equivalent airspeed m/s, Mach the cruise holds, never-exceed EAS
 *   side                 most sideways g the assist lends while the wings are still rolling
 *   bank                 steepest bank of a turn key, deg; psm = post-stall: 0 none, 1 cobra, 2 all the way round
 *   fin                  weathercock and side force over those of an aircraft with a tail (1)
 *   prop                 what a propeller does besides pulling, at full power: swing = nose to the left by its wash on the fin and the blade that
 *                        goes down, torque = roll to the left, rad/s2; gyro = yaw for each rad/s of the nose, 1/s (its moments over ours)
 *
 * Slow flight and wheels (SLOW):
 *   flapCl, flapCd       top lift of full flaps, so that the published approach speed is 1.23 times the stall, and their drag; gearCd, spoilCd drag; spoilCl share of the lift the spoilers dump
 *   tame                 how much of its power it gives up at its limit (0.75)
 *   rev                  reverse thrust, share of dry; roar = power the crew sets once the reversers are open (0); flex = power an airliner takes off with, share of all it has (1); flapSec, gearSec: full travel in s
 *   L                    length m; gyr = radii of gyration over b/2, L/2 and (b+L)/4: roll, pitch, yaw (Raymer, table 16.1)
 *   travel               strut stroke m, three fifths of it used at rest; sink = the touchdown the legs are built for, m/s
 *   stop                 hardest braking on dry concrete, g; nodes = nose rate of a full pull at take-off, deg/s
 *   flapInc              share of the flaps' lift that comes without raising the nose (0.95); ease = nose let down after a landing, rad/s; climbSec = s until a helped take-off climbs as steeply as it will
 *   climb                the climb a helped take-off settles on, deg; gearMax = EAS the gear stands, m/s; strike = pitch that drags the tail, deg; aero = nose held up after a landing, deg; hook = tip of the one that is let down for a ship, m
 */
/** Lift and g limits of the four jets. One number for the owner. */
import { airlinerRows, flightRow, slowRow } from '../aircraft/airliners.js';
export const AGILITY = 1.15;

const ROWS = {
  // Fictional, game-tuned types. BANE trades roll response for span and low induced drag.
  bane: { m: 109000, S: 448, b: 51.6, cla: 4.6, clm: 1.08, inc: 0.03, cd0: 0.0087, k: 0.057, khi: 0.10, mdd: 0.85, cdw: 0.069,
    eng: 'fan', dry: 442e3, lapse: 0.72, up: 1.9, down: 2.7, nmax: 3, nmin: -1, lim: 0.86, steer: 0.62, roll: 47, wp: 2.65, wq: 2.35, wr: 1, ka: 1.8, qmax: 12,
    ias: { slow: 80, cruise: 165 }, mmo: 0.85, ne: 211, side: 1.2, bank: 54, psm: 0, fin: 0.35 },
  shrike: { m: 20100, S: 61, b: 15.2, cla: 4, clm: 1.77, inc: 0.035, cd0: 0.021, k: 0.115, khi: 0.11, mdd: 0.93, cdw: 0.029,
    eng: 'ab', dry: 180e3, wet: 309e3, lapse: 0.72, up: 0.62, down: 1.02, nmax: 9, nhi: 12, nmin: -4, lim: 0.84, steer: 0.86, roll: 275, wp: 10.1, wq: 9.6, wr: 4, ka: 4, qmax: 58,
    ias: { slow: 97, cruise: 195 }, mmo: 0.93, ne: 408, side: 6.8, bank: 82, psm: 1 },
  ...airlinerRows(flightRow),
  fighter: { m: 17500, S: 58, b: 17.8, cla: 3.9, clm: 1.81, inc: 0.035, cd0: 0.0205, k: 0.105, khi: 0.1, mdd: 0.93, cdw: 0.03,
    eng: 'ab', dry: 165e3, wet: 292e3, lapse: 0.72, up: 0.55, down: 0.9, nmax: 9, nhi: 12, nmin: -4, lim: 0.84, steer: 0.86, roll: 280, wp: 10.4, wq: 10, wr: 4, ka: 4.2, qmax: 62,
    ias: { slow: 95, cruise: 180 }, mmo: 0.92, ne: 405, side: 7, bank: 82, psm: 2 },
  military: { m: 14800, S: 44, b: 13.7, cla: 3.9, clm: 1.77, inc: 0.035, cd0: 0.0215, k: 0.118, khi: 0.11, mdd: 0.92, cdw: 0.029,
    eng: 'ab', dry: 132e3, wet: 226e3, lapse: 0.72, up: 0.6, down: 1, nmax: 9, nhi: 12, nmin: -4, lim: 0.84, steer: 0.86, roll: 260, wp: 9.8, wq: 9.5, wr: 4, ka: 4, qmax: 58,
    ias: { slow: 98, cruise: 190 }, mmo: 0.92, ne: 400, side: 6.8, bank: 82, psm: 1 },
  'warbird-jet': { m: 5400, S: 18, b: 9.7, cla: 3.6, clm: 1.6, inc: 0.03, cd0: 0.021, k: 0.15, khi: 0.15, mdd: 0.9, cdw: 0.03,
    eng: 'ab', dry: 38e3, wet: 60e3, lapse: 0.75, up: 0.9, down: 1.3, nmax: 7.5, nhi: 10, nmin: -3.5, lim: 0.86, steer: 0.86, over: 1.16, roll: 320, wp: 11, wq: 9.5, wr: 4, ka: 4, qmax: 55,
    ias: { slow: 90, cruise: 165 }, mmo: 0.88, ne: 365, side: 5.6, bank: 80, psm: 0 },
  f35: { m: 17200, S: 46, b: 10.7, cla: 3.7, clm: 1.9, inc: 0.035, cd0: 0.022, k: 0.128, khi: 0.1, mdd: 0.92, cdw: 0.04,
    eng: 'ab', dry: 158e3, wet: 246e3, lapse: 0.72, intake: 1.3, up: 0.75, down: 1.2, nmax: 9, nhi: 12, nmin: -4, lim: 0.85, steer: 0.86, roll: 265, wp: 10, wq: 10, wr: 4, ka: 4, qmax: 58,
    ias: { slow: 98, cruise: 190 }, mmo: 0.92, ne: 385, side: 7, bank: 82, psm: 1 },
  'warbird-prop': { m: 4100, S: 21.8, b: 11.6, cla: 4.9, clm: 1.6, inc: 0.04, cd0: 0.017, k: 0.062, khi: 0.05, mdd: 0.74, cdw: 0.09,
    eng: 'prop', p: 1.32e6, dry: 17.5e3, lapse: 0.25, prop: { swing: 0.44, torque: 0.86, gyro: 1.26 }, up: 0.22, down: 0.4, nmax: 7.5, nmin: -3, lim: 0.9, steer: 0.8, over: 1.22, roll: 150, wp: 7.8, wq: 7, wr: 3, ka: 3.6, qmax: 50,
    ias: { slow: 58, cruise: 122 }, mmo: 0.7, ne: 225, side: 4, bank: 76, psm: 0 },
  prop: { m: 1100, S: 16.2, b: 11.9, cla: 4.9, clm: 1.6, inc: 0.05, cd0: 0.033, k: 0.059, khi: 0.04, mdd: 0.6, cdw: 0.08,
    eng: 'prop', p: 122e3, dry: 2.2e3, lapse: 0.9, prop: { swing: 0.25, torque: 0.18, gyro: 0.23 }, up: 0.18, down: 0.3, nmax: 4.4, nmin: -1.8, lim: 0.92, steer: 0.9, over: 1.15, roll: 110, wp: 5.9, wq: 4.6, wr: 2.4, ka: 2.8, qmax: 32,
    ias: { slow: 33, cruise: 60 }, mmo: 0.5, ne: 86, side: 2.4, bank: 68, psm: 0 },
  glider: { m: 420, S: 11.2, b: 19.3, cla: 5.7, clm: 1.45, inc: 0.045, cd0: 0.0088, k: 0.0128, khi: 0.03, mdd: 0.5, cdw: 0.08,
    eng: 'none', nmax: 5.3, nmin: -2.6, lim: 0.9, steer: 0.86, over: 1.14, roll: 46, wp: 3.9, wq: 4.2, wr: 1.9, ka: 2.6, qmax: 28,
    ias: { slow: 24, cruise: 32, fast: 52 }, mmo: 0.4, ne: 74, side: 1, bank: 52, psm: 0 },
  bizjet: { m: 16500, S: 48, b: 21.2, cla: 5, clm: 1.45, inc: 0.035, cd0: 0.021, k: 0.044, khi: 0.06, mdd: 0.8, cdw: 0.05,
    eng: 'fan', dry: 68e3, lapse: 0.75, up: 1.1, down: 1.7, nmax: 3.5, nmin: -1, lim: 0.86, steer: 0.62, roll: 72, wp: 3.9, wq: 3.4, wr: 1.8, ka: 2.3, qmax: 20,
    ias: { slow: 66, cruise: 140 }, mmo: 0.82, ne: 180, side: 1.6, bank: 60, psm: 0 },
  airliner: { m: 185000, S: 361, b: 59.5, cla: 5.1, clm: 1.55, inc: 0.04, cd0: 0.0175, k: 0.041, khi: 0.06, mdd: 0.83, cdw: 0.06,
    eng: 'fan', dry: 640e3, lapse: 0.72, up: 2, down: 2.8, nmax: 2.5, nmin: -1, lim: 0.86, steer: 0.7, roll: 33, wp: 2.1, wq: 1.9, wr: 1, ka: 1.3, qmax: 9,
    ias: { slow: 82, cruise: 148 }, mmo: 0.83, ne: 185, side: 1, bank: 50, psm: 0 },
  cargo: { m: 300000, S: 541, b: 65.6, cla: 5, clm: 1.6, inc: 0.04, cd0: 0.0185, k: 0.043, khi: 0.06, mdd: 0.84, cdw: 0.06,
    eng: 'fan', dry: 1010e3, lapse: 0.72, up: 2.4, down: 3.3, nmax: 2.4, nmin: -1, lim: 0.86, steer: 0.7, roll: 28, wp: 1.8, wq: 1.6, wr: 0.85, ka: 1.15, qmax: 7.5,
    ias: { slow: 84, cruise: 152 }, mmo: 0.83, ne: 188, side: 0.9, bank: 46, psm: 0 },
  'flying-wing': { m: 78000, S: 330, b: 44, cla: 4.6, clm: 1.05, inc: 0.03, cd0: 0.0085, k: 0.058, khi: 0.1, mdd: 0.84, cdw: 0.07,
    eng: 'fan', dry: 330e3, lapse: 0.72, up: 1.7, down: 2.5, nmax: 3, nmin: -1, lim: 0.86, steer: 0.62, roll: 52, wp: 2.8, wq: 2.4, wr: 1, ka: 1.8, qmax: 13,
    ias: { slow: 78, cruise: 160 }, mmo: 0.84, ne: 205, side: 1.2, bank: 56, psm: 0, fin: 0.35 },
  c17: { m: 170000, S: 353, b: 51.8, cla: 5, clm: 1.9, inc: 0.045, cd0: 0.022, k: 0.046, khi: 0.05, mdd: 0.76, cdw: 0.07,
    eng: 'fan', dry: 720e3, lapse: 0.72, up: 1.8, down: 2.6, nmax: 3, nmin: -1, lim: 0.88, steer: 0.7, roll: 36, wp: 2.3, wq: 2, wr: 1, ka: 1.45, qmax: 10,
    ias: { slow: 72, cruise: 150 }, mmo: 0.77, ne: 180, side: 1.05, bank: 52, psm: 0 },
  concorde: { m: 130000, S: 358, b: 25.6, cla: 2.7, clm: 1.05, inc: 0.02, cd0: 0.0098, k: 0.19, khi: 0.1, mdd: 0.95, cdw: 0.0075,
    eng: 'ab', dry: 560e3, wet: 760e3, lapse: 0.62, up: 1.5, down: 2.3, nmax: 2.7, nmin: -1, lim: 0.86, steer: 0.62, roll: 46, wp: 2.7, wq: 2.3, wr: 1.1, ka: 1.7, qmax: 11,
    ias: { slow: 98, cruise: 175 }, mmo: 0.95, ne: 285, side: 1.15, bank: 54, psm: 0 },
};

const JET = [0.23, 0.38, 0.52];
const PROP = [0.25, 0.38, 0.39];
const TWIN = [0.23, 0.33, 0.45];
const QUAD = [0.31, 0.33, 0.45];
const SLOW = {
  bane: { flapCl: 0.15, flapCd: 0.03, gearCd: 0.01, spoilCl: 0.4, spoilCd: 0.05, rev: 0, flapSec: 4, gearSec: 4, L: 26, gyr: [0.32, 0.32, 0.46], travel: 0.42, sink: 3.7, stop: 0.36, nodes: 4, climb: 7, gearMax: 125, strike: 10 },
  shrike: { flapCl: 0.35, flapCd: 0.035, gearCd: 0.03, spoilCl: 0.5, spoilCd: 0.06, rev: 0, flapSec: 3, gearSec: 3, L: 20.8, gyr: JET, travel: 0.36, sink: 5, stop: 0.48, nodes: 9, climb: 13, gearMax: 139, strike: 12 },
  ...airlinerRows(slowRow),
  fighter: { flapCl: 0.35, flapCd: 0.035, gearCd: 0.028, spoilCl: 0.5, spoilCd: 0.06, rev: 0, flapSec: 3, gearSec: 3, L: 20, gyr: JET, travel: 0.36, sink: 5, stop: 0.5, nodes: 9, climb: 14, gearMax: 130, strike: 14, aero: 12, hook: [0, -2.42, 6.5] },
  military: { flapCl: 0.35, flapCd: 0.035, gearCd: 0.03, spoilCl: 0.5, spoilCd: 0.06, rev: 0, flapSec: 3, gearSec: 3, L: 17, gyr: JET, travel: 0.36, sink: 5, stop: 0.48, nodes: 9, climb: 13, gearMax: 130, strike: 14, hook: [0, -2.35, 6.2] },
  'warbird-jet': { flapCl: 0.45, flapCd: 0.045, gearCd: 0.032, spoilCl: 0.4, spoilCd: 0.05, rev: 0, flapSec: 3, gearSec: 3, L: 12, gyr: JET, travel: 0.28, sink: 4, stop: 0.45, nodes: 9, climb: 12, gearMax: 120, strike: 14, aero: 11.5 },
  f35: { flapCl: 0.35, flapCd: 0.035, gearCd: 0.03, spoilCl: 0.5, spoilCd: 0.06, rev: 0, flapSec: 3, gearSec: 3, L: 15.7, gyr: JET, travel: 0.34, sink: 5, stop: 0.48, nodes: 9, climb: 13, gearMax: 150, strike: 14, aero: 11, hook: [0, -2.08, 5.4] },
  'warbird-prop': { flapCl: 0.28, flapCd: 0.055, gearCd: 0.03, rev: 0, flapSec: 4, gearSec: 4, L: 9.8, gyr: PROP, travel: 0.26, sink: 3.5, stop: 0.36, nodes: 8, climb: 8, gearMax: 76, strike: 14 },
  prop: { flapCl: 0.36, flapCd: 0.045, gearCd: 0, rev: 0, flapSec: 4, gearSec: 1, L: 8.3, gyr: PROP, travel: 0.2, sink: 3, stop: 0.36, nodes: 8, climb: 6, gearMax: 90, strike: 13 },
  glider: { flapCl: 0.12, flapCd: 0.01, gearCd: 0.003, spoilCl: 0.35, spoilCd: 0.05, rev: 0, flapSec: 2, gearSec: 1.5, L: 7, gyr: [0.3, 0.38, 0.45], travel: 0.12, sink: 3, stop: 0.3, nodes: 6, climb: 3, gearMax: 60, strike: 9 },
  bizjet: { flapCl: 0.85, flapCd: 0.055, gearCd: 0.02, spoilCl: 0.6, spoilCd: 0.06, rev: 0.4, flapSec: 5, gearSec: 4, L: 20, gyr: [0.3, 0.3, 0.43], travel: 0.32, sink: 3.6, stop: 0.42, nodes: 5, climb: 9, gearMax: 118, strike: 12 },
  airliner: { flapCl: 0.55, flapCd: 0.05, gearCd: 0.018, spoilCl: 0.7, spoilCd: 0.07, rev: 0.42, flex: 0.8, flapSec: 7, gearSec: 5, L: 57, gyr: TWIN, travel: 0.5, sink: 3.7, stop: 0.4, nodes: 3, climb: 8, gearMax: 130, strike: 11.5 },
  cargo: { flapCl: 0.5, flapCd: 0.055, gearCd: 0.018, spoilCl: 0.7, spoilCd: 0.07, rev: 0.42, flex: 0.8, flapSec: 8, gearSec: 6, L: 70, gyr: QUAD, travel: 0.6, sink: 3.7, stop: 0.38, nodes: 2.8, climb: 7, gearMax: 135, strike: 11.5 },
  'flying-wing': { flapCl: 0.15, flapCd: 0.03, gearCd: 0.01, spoilCl: 0.4, spoilCd: 0.05, rev: 0, flapSec: 4, gearSec: 4, L: 18, gyr: [0.32, 0.32, 0.46], travel: 0.42, sink: 3.7, stop: 0.36, nodes: 4, climb: 7, gearMax: 125, strike: 12 },
  c17: { flapCl: 1.25, flapCd: 0.07, gearCd: 0.022, spoilCl: 0.75, spoilCd: 0.07, rev: 0.55, flapSec: 6, gearSec: 5, L: 53, gyr: QUAD, travel: 0.66, sink: 4.6, stop: 0.44, nodes: 3.2, climb: 9, gearMax: 125, strike: 11.5 },
  concorde: { flapCl: 0, flapCd: 0, gearCd: 0.008, rev: 0.4, flapSec: 5, gearSec: 6, L: 61.7, gyr: [0.27, 0.33, 0.45], travel: 0.5, sink: 3.7, stop: 0.38, nodes: 3, climb: 8, gearMax: 140, strike: 14.5 },
};

const agile = (F) => (F.nhi ? { ...F, clm: F.clm * AGILITY, nmax: F.nmax * AGILITY } : F);
export const AIRFRAMES = Object.freeze(Object.fromEntries(Object.entries(ROWS).map(([id, F]) => [id, Object.freeze({ ...agile(F), ...SLOW[id] })])));
