import facts from './facts.js';

/**
 * The twelve airliners of live traffic as aircraft one flies: one row each, and every list of the game that knows an aircraft
 * takes its rows from here (scripts/finish/verify-airliners.mjs walks over all of them). Numbers and words, no three.js.
 *
 * variant: which engines and wing tips of its family (fleet-types.js); art/finish/aircraft/flown.py builds the same ones.
 * t, S, b: a normal load in tonnes, wing in m2, span in m; kN: thrust of all engines, a quarter over the real one, as in
 * airframes.js; app: approach speed at that weight, m/s; mmo, vmo: the limits, Mach and m/s; roll: degrees a second;
 * quick: 1 answers like the Stratoliner, more is livelier; spool: seconds from idle; strike: degrees of nose at which the tail comes down to
 * the runway: what the hull allows with its legs out, within a degree or two of the real ones (737: 9, 777: 9, A320: 12).
 * tail: metres from the end of the tube to the tip of the tail, as on the real one: the family table's are a fifth too short, which makes them stubby.
 * truck: degrees a bogie hangs askew by in the air, + with its rear wheels low.
 * voice: the recording, its pitch and loudness; the smaller the fans, the higher they sing (measured on the recordings, nobody has listened yet). house is linear, the paints are sRGB: hull, second colour, third colour.
 */
export const AIRLINERS = {
  a220: { name: 'A220-300', kind: 'Narrowbody', blurb: 'The smallest Airbus. Light on the stick, quick to climb and quiet for its size.',
    variant: 0, design: 'a220', tail: 11.6, reg: 'SKY 220', t: 58, S: 112, b: 35.1, kN: 259, app: 66, mmo: 0.82, vmo: 175, roll: 43, quick: 1.5, spool: 1.6, strike: 10, voice: ['meridian', 1.12, 0.92],
    house: [[0.56, 0.57, 0.575], [0.012, 0.13, 0.15], [0.74, 0.20, 0.045]],
    paints: [['kingfisher', 'Kingfisher', 'Deep teal hull, white wedge, orange edge', '#0c4a58', '#eef0ec', '#f07a2b'], ['first-frost', 'First Frost', 'Ice white over slate, one line of mint', '#f0f3f2', '#4b5a66', '#7fd1b9']] },
  a320: { name: 'A320neo', kind: 'Narrowbody', blurb: 'The workhorse of short hops. Two big new fans and a wing that sits well on final.',
    variant: 9, design: 'a320', tail: 12.8, reg: 'SKY 320', t: 67, S: 122.6, b: 35.8, kN: 301, app: 67, mmo: 0.82, vmo: 180, roll: 40, quick: 1.45, spool: 1.7, strike: 12, voice: ['stratoliner', 0.98, 0.94],
    house: [[0.56, 0.565, 0.57], [0.010, 0.036, 0.115], [0.72, 0.27, 0.02]],
    paints: [['crimson-loom', 'Crimson Loom', 'Bone white and deep red, threads of gold', '#efe9dd', '#7d1626', '#e2a93b'], ['night-thread', 'Night Thread', 'Midnight hull, silver tail, copper threads', '#1b2738', '#b9c2c9', '#d8763a']] },
  a330: { name: 'A330-900', kind: 'Widebody', blurb: 'Long, slim wings and easy manners. It floats, so be patient over the threshold.',
    variant: 10, design: 'a330', tail: 19.4, truck: 12, reg: 'SKY 330', t: 200, S: 465, b: 64, kN: 800, app: 70, mmo: 0.86, vmo: 170, roll: 31, quick: 0.95, spool: 2.2, strike: 9.8, voice: ['stratoliner', 0.78, 1.06],
    house: [[0.56, 0.56, 0.545], [0.009, 0.050, 0.032], [0.58, 0.46, 0.20]],
    paints: [['trade-wind', 'Trade Wind', 'Sand and lagoon, feathers edged in coral', '#ece4d2', '#11617a', '#ef8a62'], ['basalt', 'Basalt', 'Graphite hull, pale tail, ember feathers', '#33393f', '#cfd3d2', '#e8562e']] },
  a350: { name: 'A350-900', kind: 'Widebody', blurb: 'Carbon wings that curl at the tips and bend as they load. Smooth, fast and hushed.',
    variant: 0, design: 'a350', tail: 20.4, truck: -9, reg: 'SKY 350', t: 210, S: 443, b: 64.75, kN: 935, app: 71, mmo: 0.89, vmo: 175, roll: 34, quick: 1.08, spool: 2.1, strike: 9.5, voice: ['stratoliner', 0.74, 1.04],
    house: [[0.57, 0.575, 0.58], [0.022, 0.030, 0.048], [0.62, 0.36, 0.13]],
    paints: [['polar-night', 'Polar Night', 'Blue-black back over a pearl belly, green light between', '#e9edf0', '#101a2c', '#5fe0b0'], ['terracotta', 'Terracotta', 'Warm clay above, cream below', '#efe6d6', '#9c4a2c', '#2e4d55']] },
  b737: { name: '737 MAX 8', kind: 'Narrowbody', blurb: 'Low on its legs and lively in roll. The one you have flown on more than any other.',
    variant: 10, design: 'b737', tail: 12.6, reg: 'SKY 737', t: 67, S: 127, b: 35.9, kN: 325, app: 72, mmo: 0.82, vmo: 175, roll: 42, quick: 1.45, spool: 1.7, strike: 7.8, voice: ['stratoliner', 1.02, 0.96],
    house: [[0.55, 0.555, 0.55], [0.115, 0.014, 0.018], [0.70, 0.36, 0.05]],
    paints: [['pine-ridge', 'Pine Ridge', 'Forest green ridges on ivory, a line of brass', '#efebdf', '#1f4a3a', '#c99a3f'], ['blue-hour', 'Blue Hour', 'Evening blues with the last light on the ridge', '#c9d4e2', '#1d3566', '#f29a5c']] },
  b757: { name: '757-200', kind: 'Narrowbody', blurb: 'Tall legs, a small wing load and far too much thrust. Nothing its size climbs like it.',
    variant: 1, design: 'b757', tail: 14.4, truck: 11, reg: 'SKY 757', t: 88, S: 185, b: 41, kN: 478, app: 67, mmo: 0.86, vmo: 180, roll: 40, quick: 1.3, spool: 1.8, strike: 10.3, climb: 12, voice: ['c17', 0.96, 1.08],
    house: [[0.56, 0.56, 0.555], [0.040, 0.044, 0.052], [0.80, 0.23, 0.012]],
    paints: [['skyrocket', 'Skyrocket', 'White, royal blue and a red tail that points up', '#f1f1ee', '#1f3f95', '#d8322c'], ['desert-start', 'Desert Start', 'Sand hull, dark bronze arrows', '#dfcfae', '#4c3626', '#d9742f']] },
  b767: { name: '767-300ER', kind: 'Widebody', blurb: 'The quiet ocean crosser. Steady hands, soft landings and a deep hum all the way.',
    variant: 1, design: 'b767', tail: 16.8, truck: -10, reg: 'SKY 767', t: 145, S: 283, b: 50.9, kN: 690, app: 70, mmo: 0.86, vmo: 180, roll: 35, quick: 1.12, spool: 2, strike: 10.5, voice: ['stratoliner', 0.86, 1.02],
    house: [[0.56, 0.555, 0.54], [0.040, 0.062, 0.100], [0.74, 0.135, 0.060]],
    paints: [['atlantic', 'Atlantic', 'Sea green horizon under a white sky', '#f0f2ef', '#0f5a5c', '#e7b84a'], ['long-dusk', 'Long Dusk', 'Slate hull with a burning horizon', '#43505f', '#1b232e', '#ff8b4d']] },
  b777: { name: '777-300ER', kind: 'Widebody', blurb: 'Six wheels a leg and the largest fans here. Plan every turn early; it carries its speed.',
    variant: 1, design: 'b777', tail: 21.6, truck: 12, reg: 'SKY 777', t: 270, S: 437, b: 64.8, kN: 1280, app: 76, mmo: 0.89, vmo: 170, roll: 28, quick: 0.82, spool: 2.6, strike: 8.8, voice: ['leviathan', 0.70, 1.16],
    house: [[0.56, 0.57, 0.57], [0.007, 0.024, 0.026], [0.36, 0.62, 0.50]],
    paints: [['meridian-gold', 'Meridian Gold', 'Ivory hull, black tail, rings of gold', '#f1ecdd', '#1c1a19', '#caa04a'], ['monsoon', 'Monsoon', 'Rain grey with indigo and lime rings', '#c3cbd0', '#2a2f66', '#b7d43c']] },
  b787: { name: '787-9', kind: 'Widebody', blurb: 'Watch the wings: they rise by metres once they carry it. Calm air feels calmer in here.',
    variant: 0, design: 'b787', tail: 18.8, truck: 11, reg: 'SKY 787', t: 200, S: 377, b: 60.1, kN: 825, app: 73, mmo: 0.90, vmo: 175, roll: 34, quick: 1.02, spool: 2.1, strike: 9, voice: ['stratoliner', 0.77, 1.02],
    house: [[0.57, 0.58, 0.585], [0.008, 0.026, 0.060], [0.62, 0.58, 0.035]],
    paints: [['rose-dawn', 'Rose Dawn', 'Pearl hull and a rose wave with a gold crest', '#f2eee9', '#b4506a', '#f0b45a'], ['deep-water', 'Deep Water', 'Ink blue hull, white surf, turquoise crest', '#12284a', '#e8eef0', '#35c4c4']] },
  business: { name: 'Challenger 650', kind: 'Business jet', blurb: 'Ten seats and a lot of engine. Small enough to throw around, wide enough to stand in.',
    variant: 16, design: 'business', tail: 6.6, reg: 'SKY 650', t: 17.5, S: 45.4, b: 19.6, kN: 103, app: 62, mmo: 0.85, vmo: 179, roll: 62, quick: 2, spool: 1.3, strike: 13, voice: ['meridian', 1.46, 0.80],
    house: [[0.55, 0.545, 0.53], [0.020, 0.020, 0.024], [0.42, 0.20, 0.075]],
    paints: [['racing-green', 'Racing Green', 'Dark green with a cream blade and a brass line', '#17382c', '#ece5d3', '#c2963e'], ['first-class', 'First Class', 'Pearl over wine red, silver line', '#f0ede8', '#5b1727', '#b8bfc6']] },
  crj: { name: 'CRJ900', kind: 'Regional jet', blurb: 'A long, slim body with the engines at the tail. Quick in roll, flat and fast on final.',
    variant: 0, design: 'crj', tail: 8.6, reg: 'SKY 900', t: 33, S: 71, b: 24.85, kN: 161, app: 70, mmo: 0.85, vmo: 172, roll: 50, quick: 1.7, spool: 1.5, strike: 6.6, voice: ['meridian', 1.36, 0.88],
    house: [[0.56, 0.555, 0.53], [0.020, 0.060, 0.125], [0.42, 0.085, 0.022]],
    paints: [['robin', 'Robin', 'Olive back, orange breast, cream belly', '#efece2', '#4a4a36', '#d9642c'], ['lemon-ice', 'Lemon Ice', 'White and grey with a yellow swallowtail', '#f2f3f0', '#5a6268', '#f0c62b']] },
  ejet: { name: 'E190-E2', kind: 'Regional jet', blurb: 'No middle seats and a very clean wing. Precise, a little eager and happy on short runways.',
    variant: 10, design: 'ejet', tail: 10, reg: 'SKY 190', t: 49, S: 103, b: 33.7, kN: 235, app: 65, mmo: 0.82, vmo: 165, roll: 46, quick: 1.6, spool: 1.5, strike: 8.2, voice: ['meridian', 1.18, 0.94],
    house: [[0.56, 0.555, 0.53], [0.30, 0.072, 0.028], [0.014, 0.032, 0.055]],
    paints: [['rainforest', 'Rainforest', 'Leaf green weave on white, a yellow thread', '#f0f3ec', '#1d6b3c', '#f2c230'], ['harbour', 'Harbour', 'Navy hull, sail white weave, red thread', '#16294a', '#eceff0', '#d6423a']] },
};
export const AIRLINER_IDS = Object.keys(AIRLINERS);
export const isAirliner = (id) => Object.hasOwn(AIRLINERS, id);
/** What the rig of an airliner has to know about its legs (hero-rig.js), null for everybody else. */
export function linerOf(id) {
  if (!isAirliner(id)) return null;
  const { clearanceM, axles, gear: { radius, points: [[x, , z]] } } = facts[id];
  return { truck: 1.175 * radius * (axles - 1) * Math.sin((Math.abs(AIRLINERS[id].truck ?? 0) * Math.PI) / 180), stands: clearanceM, aft: z, side: Math.abs(x) };
}
/** { id: fn(row, facts, id) } for a list that holds one row an aircraft. */
export const airlinerRows = (fn) => Object.fromEntries(AIRLINER_IDS.map((id) => [id, fn(AIRLINERS[id], facts[id], id)]));

const round = (v, n = 3) => Number(v.toFixed(n)), RHO = 1.225;
/** What the wing gives, clean, and with full flaps so that the published approach is 1.23 times the stall. */
const CLEAN = 1.5, topLift = (r) => (2 * r.t * 9810) / (RHO * r.S * (r.app / 1.23) ** 2);

/** An airliner comes down its slope with the nose some three degrees up, lower only where the tail is close to the runway: so much of the flaps' lift has to be asked of the wing. */
const flapInc = (r) => { const cl = Math.max(0.5, topLift(r) - CLEAN), nose = Math.min(3, Math.max(0.8, r.strike - 5.5)); return round(((topLift(r) / 1.31 ** 2 / 5.1 - ((nose + 3) * Math.PI) / 180 - 0.04) * 5.1) / cl, 2); };
/** finish/flight/airframes.js: how it flies; a long wing answers more slowly, a slender one drags less. */
export const flightRow = (r) => ({
  m: r.t * 1000, S: r.S, b: r.b, cla: 5.1, clm: CLEAN, inc: 0.04, cd0: r.t < 40 ? 0.0205 : 0.018, k: round(1 / (Math.PI * 0.82 * (r.b ** 2 / r.S)), 4), khi: 0.06, mdd: round(r.mmo - 0.015), cdw: 0.06,
  eng: 'fan', dry: r.kN * 1000, lapse: 0.72, up: r.spool, down: round(r.spool * 1.4, 2), nmax: 2.5, nmin: -1, lim: 0.86, steer: 0.7, roll: r.roll, wp: round(2.1 * r.quick, 2), wq: round(1.9 * r.quick, 2), wr: round(Math.min(1.3, 0.9 + 0.1 * r.quick), 2), ka: round(1.3 * r.quick, 2), qmax: round(8.6 * r.quick, 1),
  ias: { slow: round(r.app * 1.12, 0), cruise: r.t < 80 ? 142 : 148 }, mmo: r.mmo, ne: r.vmo, side: 1, bank: r.t < 80 ? 55 : 50, psm: 0, tame: 0.95 });
/** The same file, slow flight and wheels. */
export const slowRow = (r, f) => ({
  flapCl: round(Math.max(0.5, topLift(r) - CLEAN), 2), flapCd: 0.055, gearCd: 0.018, spoilCl: 0.7, spoilCd: 0.07, rev: 0.42, roar: 0.55, flex: 0.8, flapSec: r.t < 80 ? 6 : 7, gearSec: r.t < 80 ? 4.5 : 5.5, L: f.lengthM, gyr: [0.25, 0.36, 0.44], travel: r.t < 40 ? 0.42 : r.t < 100 ? 0.55 : 0.78, sink: 3.7, stop: 0.41, nodes: round(0.9 * r.quick + 2, 1), flapInc: flapInc(r), ease: 0.026, climbSec: 7.5, climb: r.climb ?? (r.t < 80 ? 9 : 8), gearMax: 128, strike: r.strike });
/** fly-constants.js: the flight of the game before the Finish Line, its trails and its voice. */
export const configRow = (r, f) => ({
  flight: { speeds: { slow: Math.round(r.app), cruise: 240, boost: 305 }, accel: round((8.5 * r.kN) / r.t / 3.6, 1), maxPitchRateDeg: Math.round(19 * r.quick ** 0.5), maxYawRateDeg: 8, maxBankDeg: r.t < 80 ? 40 : 35, ceiling: 12500, cameraOffsetScale: round(1.2 + (f.lengthM - 20) * 0.0325, 2) },
  afterburner: { enabled: false }, contrail: { enabled: true, twin: true, engineSpanM: round(2 * f.engines[1].pos[0], 1), backM: round(f.lengthM * 0.55, 0) }, shadowRadiusM: Math.round(f.spanM * 0.62 + 24), audio: { mode: r.t < 80 ? 'jet' : 'heavy', hzMul: round(0.62 + 0.2 * r.quick, 2), subMul: 1.2 } });
/** operations-profiles.js: rotate, approach, accel, braking, clearance, length. */
export const operationsRow = (r, f) => [Math.round(r.app * 0.93), Math.round(r.app * 1.06), round(3.1 * (r.kN / r.t / 3.46) ** 0.6, 1), 4, f.clearanceM, round(f.lengthM, 0)];
/** finish/effects/airframe.js: tyres and trucks; the wing as the air meets it. */
export const wheelRow = (r, f) => { const { radius: R, noseRadius: n } = f.gear, axles = f.axles ?? 1; return { tyre: [0.37 * R, R, 0.36 * n, n].map((v) => round(v)), spread: round((axles > 1 ? 0.72 : 0.62) * R), axles: Array.from({ length: axles }, (_, i) => round((i - (axles - 1) / 2) * 2.35 * R)), nose: round(0.62 * n) }; };
export const airRow = (r, f) => ({ wing: f.wing, body: f.body, core: null, tip: f.tips[1], jet: f.engines[1].radius * 1.5, soot: r.voice[0] === 'c17' ? 0.12 : 0.04 });
