import { G, aeroAt, alphaForLift, clamp, configure, mix, smooth, thrustAt } from '../flight/core.js';

/**
 * The one long brake of a landing: from the speed somebody comes with to the one he lands with, which he has `gate`
 * seconds of flight before the runway. crew.js flies it, sense.js foretells it, both with pull().
 *   ease, held   how much harder than an even brake it begins, for whoever lets go and for whoever keeps the key down; over 1 it ends softly
 *   waits        taken far out it lets the speed run until the brake is worth this share of what the type is good for
 *   settle       s in which the last of it goes, and any fault of speed afterwards
 *   onset        m/s^2 a second it grows by, + and -
 */
export const SLOW = { gate: 9, ease: 1.1, held: 1.2, waits: [0.3, 1], settle: 2.4, onset: 6 };
/** Speeds, times that of the approach, at which the flaps come a little, the wheels, and all of the flaps. */
export const LEVERS = { flaps: 1.85, wheels: 1.6, full: 1.32, some: 0.35, first: 4 }; // first: s after the landing is taken, so that every answer has its moment

/** What the airbrake pulls with when it is all the way out, g (core.js). */
export const airbrake = (F, eas) => clamp(F.nmax / 7, 0.3, 1.3) * Math.min(1.8, (eas / F.ias.cruise) ** 2);

const ae = {};
/** Drag of the aircraft in level flight near the ground without its airbrake, g. */
export function dragAt(F, eas, levers) {
  configure(F, aeroAt(F, eas / 340, ae), levers);
  const cl = (F.m * G) / (0.6125 * eas * eas * F.S);
  if (cl > 0.97 * ae.clmax) return 0.3;
  return (ae.cd0 + ae.k * cl * cl + F.khi * Math.max(0, cl - 0.8) ** 2) / cl;
}

/** What the brakes do on the ground while nobody presses them, and how a pressed one grows. auto: share by itself; sec: s until a pressed one gives all; tap: s until let go it has eased; first: the most of it before the nose is down. */
export const PEDAL = { auto: 0.3, sec: 0.8, tap: 0.4, first: 0.25 };

const FROM = 0.9;
const STEP = 0.1;
/** What a type can slow down with, engine idle, levers where they are at that speed: g at speeds from .9 times that of its approach, every tenth. `good`: what it does with ease, m/s^2. */
export function brakesOf(F, gear) {
  const most = new Float32Array(32);
  for (let i = 0; i < most.length; i++) {
    const r = FROM + STEP * i;
    const eas = r * gear.approach;
    const down = gear.fixed || r < LEVERS.wheels ? 1 : 0;
    most[i] = dragAt(F, eas, { gear: down, flap: F.eng === 'none' ? 0 : r < LEVERS.full ? 1 : r < LEVERS.flaps ? LEVERS.some : 0 }) + airbrake(F, eas);
  }
  const top = Math.min(most.length - 1, Math.max(3, Math.round((F.ias.cruise / gear.approach - FROM) / STEP)));
  let least = Infinity;
  for (let i = 4; i <= top; i++) least = Math.min(least, most[i]);
  return { most, good: clamp(0.88 * least - 0.055, 0.06, 0.42) * G };
}
/** The most of it at an airspeed r times that of the approach, m/s^2. */
export function mostAt({ most }, r) {
  const at = clamp((r - FROM) / STEP, 0, most.length - 1.001);
  const i = Math.floor(at);
  return mix(most[i], most[i + 1], at - i) * G;
}

/** How hard to brake now, m/s^2 (- to gain speed). v, to: over the ground, now and at the gate; left: m to it; key 0..1. */
export function pull(v, to, left, key, good) {
  const need = (v * v - to * to) / (2 * Math.max(left, SLOW.settle * v));
  if (need <= 0) return need;
  const run = smooth(3, 8, left / v);
  const waits = mix(1, smooth(SLOW.waits[0], SLOW.waits[1], need / good), run);
  const held = Math.max(SLOW.held * need, 0.5 * good * run * smooth(1.45, 1.7, v / to)); // the key is answered at once, but nobody is slow miles before the runway
  return mix(SLOW.ease * need * waits, held, key);
}
/** Drag of the aircraft on its wheels with flaps for a take-off, nose down: the wing carries little yet, g. */
export function rollDrag(F, eas) {
  configure(F, aeroAt(F, eas / 340, ae), { flap: F.flapCl ? 0.45 : 0, gear: 1, agl: 2 });
  const cl = Math.min(1, ae.cla * ae.inc);
  return ((ae.cd0 + ae.groundK * ae.k * cl * cl) * 0.6125 * eas * eas * F.S) / (F.m * G);
}
/** Drag after a landing: flaps and spoilers out, the wing carries nothing, g. */
export function stopDrag(F, eas) {
  configure(F, aeroAt(F, eas / 340, ae), { flap: 1, gear: 1, spoiler: 1, agl: 2 });
  return (ae.cd0 * 0.6125 * eas * eas * F.S) / (F.m * G);
}
/**
 * How a helped take-off lifts its nose, so that the wheels leave with `clear` degrees left under the tail, three tenths of its angle where that is less. rate: deg/s, three for a heavy one as crews
 * are taught, livelier for who is; up: times `rotate`, the speed it begins at. F.flex is the power airliners take off with: ours are a quarter over
 * the real engines, so .8 of it is what those give at full thrust; spare: runway it has to leave, or it is full power after all.
 * holds: deg under the angle of the tail between which the nose is stopped: there it waits for the speed.
 * nose, deg: where it rests in the climb: the path its file asks for, or what the engines carry, and what the wing needs on top of it at `climbs` times `rotate` and at most `wing` (the second of both for who is off the ground faster than that); an airliner between the two angles crews are taught.
 */
export const LIFT = { rate: 3, lively: 0.6, clear: 3.6, up: [0.98, 1.09], spare: 1.35, holds: [2.8, 1.2], climbs: [1.2, 1.5], wing: [7.5, 6], nose: [12.5, 15] };
export function liftPlan(F, gear) {
  const fast = +(F.nodes > 5 && F.eng !== 'prop');
  const v = LIFT.climbs[fast] * gear.rotate;
  const path = Math.min(F.climb, (0.85 * (thrustAt(F, 1.225, v / 340, v, 1) / (F.m * G) - dragAt(F, v, { flap: F.flapCl ? 0.45 : 0 }))) * (180 / Math.PI));
  const wing = Math.min(LIFT.wing[fast], (alphaForLift((F.m * G) / (0.6125 * v * v * F.S), ae.clmax, ae.cla) - ae.inc) * (180 / Math.PI));
  const nose = F.flex ? clamp(path + wing, ...LIFT.nose) : path + wing;
  if (F.eng === 'prop') return { rate: clamp(2.4, 0.45 * F.nodes, 0.85 * F.nodes), up: 1.07, nose }; // no power to spare: it climbs on speed
  const rate = Math.min(F.nodes, Math.max(LIFT.rate, LIFT.lively * F.nodes));
  let r = 1.06;
  while (r < 1.4 && noseAt(F, r * gear.rotate) > F.strike - Math.min(LIFT.clear, 0.3 * F.strike)) r += 0.01;
  const push = G * Math.max(0.1, (0.8 * (F.flex ?? 1) * (F.wet ?? F.dry ?? 0)) / (F.m * G) - 0.06);
  return { rate, nose, up: clamp(r - (0.8 * push * (noseAt(F, r * gear.rotate) / rate)) / gear.rotate, ...LIFT.up) };
}

/** How far up the nose has to be for the wing to carry the aircraft close to the ground, deg. */
export function noseAt(F, eas, flap = F.flapCl ? 0.45 : 0) {
  configure(F, aeroAt(F, eas / 340, ae), { flap, gear: 1, agl: 2 });
  return Math.max(2, (alphaForLift((F.m * G) / (0.6125 * eas * eas * F.S), ae.clmax, ae.cla) - ae.inc) * (180 / Math.PI));
}
