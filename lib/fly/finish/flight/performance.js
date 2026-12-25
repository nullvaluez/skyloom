import { AIRFRAMES } from './airframes.js';
import { G, aeroAt, atmosphere, thrustAt } from './core.js';

const LOW = 500; // m, where players fly

/** Climb rate in m/s that full power leaves at a true airspeed and height, wings level. */
function climbAt(F, v, y) {
  const at = atmosphere(y);
  const ae = aeroAt(F, v / at.a);
  const qS = 0.5 * at.rho * v * v * F.S;
  const cl = (F.m * G) / qS;
  if (cl > ae.clmax) return -Infinity;
  return ((thrustAt(F, at.rho, v / at.a, v, 1, F.eng === 'ab' ? 1 : 0) - qS * (ae.cd0 + ae.k * cl * cl)) * v) / (F.m * G);
}

/** Fastest level flight at a height, true m/s, within the airframe's limit. */
function topSpeed(F, y) {
  if (F.eng === 'none') return F.ias.fast;
  const limit = F.ne / Math.sqrt(atmosphere(y).rho / 1.225);
  let v = 0;
  for (let i = F.ias.slow; i <= limit; i += limit / 120) if (climbAt(F, i, y) >= 0) v = i;
  return v;
}

/** The power presets of an aircraft as FlightModel.cfg.speeds: cruise and slow at sea level, boost = its top speed low down. */
export function flightSpeeds(id) {
  const F = AIRFRAMES[id];
  return { slow: F.ias.slow, cruise: F.ias.cruise, boost: Math.round(topSpeed(F, LOW)) };
}

/** What an aircraft can do, for the hangar: top speed at its best height, tightest turn low down, climb at cruise speed on full power. */
export function performanceFacts(id) {
  const F = AIRFRAMES[id] ?? AIRFRAMES.fighter;
  const low = atmosphere(LOW);
  let top = 0;
  for (let y = 0; y <= 13000; y += 1000) top = Math.max(top, topSpeed(F, y));
  let turn = 0;
  for (let v = F.ias.slow * 0.6; v < F.ne; v += 2) {
    const n = Math.min(F.nmax, (0.5 * low.rho * v * v * F.S * aeroAt(F, v / low.a).clmax * F.lim) / (F.m * G));
    if (n > 1) turn = Math.max(turn, (G * Math.sqrt(n * n - 1)) / v);
  }
  const climb = Math.max(0, climbAt(F, F.ias.cruise, LOW));
  return { maxKt: Math.round(top * 1.943844), turnDps: Math.round((turn * 180) / Math.PI), climbFpm: Math.round((climb * 196.85) / 100) * 100 };
}
