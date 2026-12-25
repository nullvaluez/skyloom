import { G, clamp, lag, smooth } from '../flight/core.js';
import { condense, extinction } from './air.js';

/**
 * From the flight and the air to what shows: how thick the cloud over the wing is and how far it reaches, the
 * vortex cores, the threads off the tips, the belt at Mach 1. A level is a function of the state with a time to
 * rise and to fall, never a timer. sigma = extinction a metre.
 */
const RISE = 14; // 1/s: the air answers at once, the eye wants to see it happen
const FALL = 4.5;
const PEAK = 2.2; // strongest suction on the wing over its mean; the shader draws the same pattern (vapor.js)

export const createLevels = () => ({
  wing: 0, need: 9, // sigma; the share of the mean suction that is needed before water falls out
  used: 0, // the load the air has got used to
  core: 0, burst: 0, // sigma; 0..1 how far forward the vortex breaks up
  tip: 0, // 1 = a thread as thick as an arm
  belt: 0, beltAt: 0.5, beltR: 0.4, // sigma; station of the shock in lengths; radius in spans
  sonic: false,
  torn: 9, tornSigma: 0, tornR: 0.4, tornAt: 0.6, // s since the cloud of Mach 1 was left behind, and what it was then
});

/** step: s, below 0 while the flight runs back. */
export function updateLevels(L, s, aero, air, step, sonic = false) {
  const dt = Math.abs(step);
  const to = (key, want) => { L[key] = lag(L[key], want, want > L[key] ? RISE : FALL, dt); };
  const flying = smooth(20, 45, s.tas) * (s.agl > 1.5 || s.mode === 'free' ? 1 : 0);
  // The upper side carries six tenths of the lift.
  const suction = (0.62 * Math.max(0, s.n) * aero.m * G) / aero.S / air.p + 0.012 * s.mach * s.mach;
  const past = 1 - smooth(1.02, 1.2, s.mach); // beyond Mach 1 the shock sits on the trailing edge and the air is hot
  // Beside a cloud, or in rain, the air is so full that lift alone would whiten the back of an aircraft in level flight.
  // The pull decides, as a share of what the type is built for: at a third of it a veil along the leading edge and the
  // roots, thin enough to count the panels through; at two thirds a cloud; and even at the limit the pilot sees his aircraft.
  const pulled = smooth(1.3, 2.4, Math.abs(s.n));
  const load = clamp((Math.abs(s.n) - 1) / (aero.nmax - 1), 0, 1.15);
  // Whoever snatches at the stick gets it all at once: for a quarter of a second the whole upper side goes white.
  L.used = lag(L.used, load, 3.5, dt);
  const snatch = Math.max(0, load - L.used);
  const fast = smooth(0.9, 0.98, s.mach);
  to('wing', Math.min(0.45 + 2 * load + 0.7 * fast + 0.9 * snatch, extinction(condense(air, 1 - PEAK * 0.8 * suction))) * past * flying * pulled);
  // The weakest suction that still makes a droplet, by halving.
  let lo = 0; let hi = 0.9;
  for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (condense(air, 1 - mid) > 0.12) hi = mid; else lo = mid; }
  L.need = lag(L.need, clamp((0.8 * hi) / Math.max(1e-4, suction), Math.max(0.12, 1.4 - 1.12 * load - 0.15 * fast - 0.5 * snatch), 9), 10, dt);

  const sweep = Math.sin(clamp(s.alpha, 0, 1.2)) ** 2;
  if (aero.core) {
    to('core', Math.min(1.2 + 4.2 * load, 1.8 * extinction(condense(air, Math.max(0.5, 1 - (45 * sweep * s.qbar) / air.p)))) * past * flying * smooth(0.05, 0.13, s.alpha));
    L.burst = lag(L.burst, smooth(0.12, 0.5, s.alpha), 6, dt);
  }
  // Off the tip the air turns round a core of 3 % of the span. Water falls out as far from its middle as the pressure is
  // low enough: the harder the pull and the wetter the air, the thicker the thread. It answers at once, so a jerk of the
  // stick stays in the air as a knot.
  const wide = 0.03 * aero.span;
  const turn = (Math.abs(s.n) * aero.m * G) / Math.max(1, s.rho * Math.max(25, s.tas) * 0.785 * aero.span) / (2 * Math.PI * wide);
  const seen = 0.085 * wide * Math.sqrt(Math.max(0, (0.87 * s.rho * turn * turn) / (hi * air.p) - 1)); // m
  L.tip = lag(L.tip, smooth(0.005, 0.03, seen) * Math.min(1.5, seen / 0.07) * flying * pulled, 22, dt);

  // Past Mach 1 there is none until the aircraft has been slower again.
  L.sonic = L.sonic ? s.mach > 0.985 : s.mach >= 1;
  const near = L.sonic ? 0 : smooth(0.89, 0.955, s.mach);
  const lift = Math.max(0, s.n) * aero.m * G / aero.S / Math.max(1, s.qbar);
  // Few drops, each of them large: one sees through it.
  to('belt', Math.min(1, 0.27 * extinction(condense(air, 1 - 0.7 * s.mach * s.mach * (0.3 + 0.25 * Math.min(0.6, lift))))) * near * flying);
  L.beltAt = lag(L.beltAt, clamp(0.5 + 2.6 * (s.mach - 0.93), 0.47, 0.74), 8, dt);
  L.beltR = lag(L.beltR, 0.15 * Math.min(3.3, Math.max(0.03, Math.abs(1 - s.mach * s.mach)) ** -0.3333), 8, dt);
  L.torn = L.torn + step < 0 ? 9 : L.torn + step;
  if (sonic && L.belt > 0.01) {
    L.torn = 0;
    L.tornSigma = L.belt;
    L.tornR = L.beltR;
    L.tornAt = L.beltAt;
  }
  if (L.sonic) L.belt = 0; // what is left of it is in torn
  return L;
}
