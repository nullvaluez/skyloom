import { M_TO_FT, MPS_TO_KT } from '../../coords.js';

/**
 * The numbers a pilot reads, from one place, so the HUD outside, the cockpit's
 * displays and its HUD never disagree. Returns the same object every call. SCREENS owns the file.
 */
const m = { kt: 0, ft: 0, aglFt: 0, vsFpm: 0, hdgDeg: 0, g: 1, throttle: 0, burner: 0, climb: null, gear: 0, hook: 0, fpv: [0, 0, -1] };
/** LANDING: one number from the air to the stand and off again. Fast on its wheels it is still the airspeed, at a walk the way over the ground, and in between it passes over by speed, not by time: nothing jumps at the touch or the lift-off, whatever the wind. */
export function rolling(ground, air) {
  const t = Math.min(1, Math.max(0, (ground - 30) / 50));
  return ground + (air - ground) * t * t * (3 - 2 * t);
}
export function hudModel(runtime) {
  const s = runtime.flightState;
  if (!s) return m;
  // PHYSICS: on its wheels the wind is no speed; on a ship, nor is the way of the ship once it stands. With the wheels out the height is theirs, over the deck as well: standing it is 0.
  const core = runtime.flight?.dynamics?.core;
  const deck = !!s.deck?.on && !!core?.wheels;
  m.kt = (!s.grounded ? s.tas : !deck ? s.vel.length() : core.wheels.rolls > 1 ? s.tas : 0) * MPS_TO_KT;
  if (runtime.landing && s.grounded && !deck) m.kt = rolling(s.vel.length() * MPS_TO_KT, s.tas * MPS_TO_KT);
  m.ft = s.pos.y * M_TO_FT;
  m.aglFt = Math.max(0, (deck ? core.agl : s.agl) - (core?.wheels?.clearance ?? 0) * s.surf.gear) * M_TO_FT;
  // The sea lies a few feet off the zero of the chart: over water both heights are the same one.
  if (m.aglFt > m.ft && m.aglFt - m.ft < 60) m.aglFt = Math.max(0, m.ft);
  m.vsFpm = s.vel.y * M_TO_FT * 60;
  m.hdgDeg = (((s.heading * 180) / Math.PI) % 360 + 360) % 360;
  m.g = s.n;
  m.throttle = s.throttle;
  m.burner = s.reheat;
  // PHYSICS: what a sailplane lives by, feet a minute over a second; null for everybody else.
  m.climb = runtime.flight?.cfg.unpowered && !s.grounded ? (m.climb ?? 0) + (m.vsFpm - (m.climb ?? 0)) * (1 - Math.exp(-1.6 * s.dt)) : null;
  m.gear = s.grounded || runtime.flight?.dynamics?.crew?.gear.fixed ? 0 : s.surf.gear; // PHYSICS: 0 in, 1 down and locked; only while flying
  m.hook = s.grounded || !s.deck?.near ? 0 : s.deck.hook;
  const v = Math.max(1, s.vel.length());
  m.fpv[0] = s.vel.x / v; // unit vector, true frame
  m.fpv[1] = s.vel.y / v;
  m.fpv[2] = s.vel.z / v;
  return m;
}
