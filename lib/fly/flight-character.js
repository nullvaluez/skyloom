// Accessible game handling. The existing hangar supplies the speed limits,
// rotation speeds and maximum rates. These govern the response *between* them.
// up/down are spool time constants in seconds. drag is the fraction of the
// acceleration budget spent in a steep turn. coast scales idle deceleration.
// bank/rate are response rates in 1/s. approach is pitch authority in rad/s.
import { airlinerRows } from './finish/aircraft/airliners.js';
function type(bank, rate, up, down, drag, coast, approach, trim, cutover) {
  return Object.freeze({ bank, rate, up, down, drag, coast, approach, trim, cutover });
}

export const HANDLING = Object.freeze({
  fighter:        type(3,    5,   .86, 1.36, .16, .88, .28, .55, 400),
  bane:           type(1.54, 2.75, 1.95, 2.85, .17, .54, .19, .49, 353),
  shrike:         type(3.15, 5.28, .91, 1.42, .165, .84, .28, .56, 411),
  ...airlinerRows((r) => type(1.32 * r.quick, 2.3 * r.quick, r.spool, r.spool * 1.5, .25, .6, .17 * r.quick ** .5, .57, 250)),
  military:       type(2.7,  4.6, 1.1, 1.65, .20, .81, .27, .58, 388),
  'warbird-jet':  type(3.65, 5.4, 1.5, 2.05, .31, .95, .30, .60, 265),
  'warbird-prop': type(3.35, 4.8, .38,  .68, .28, .91, .26, .63, 140),
  prop:           type(2.65, 3.8, .26,  .47, .35, .97, .23, .68,  81),
  glider:         type(1.55, 2.7,   0,    0,   0,   0,   0,   0,  50),
  bizjet:         type(2.25, 3.5, 1.3,  2.1, .22, .74, .22, .52, 212),
  airliner:       type(1.32, 2.3, 2.1,  3.2, .26, .59, .17, .57, 269),
  cargo:          type(1.04, 1.9, 2.6,  3.8, .29, .52, .15, .62, 277),
  'flying-wing':  type(1.65, 2.9, 1.8,  2.6, .18, .57, .20, .49, 345),
  f35:            type(3,    5,  1.15, 1.85, .15, .92, .22, .55, 400),
  c17:            type(1.47, 2.5, 1.9,  2.9, .31, .71, .19, .61, 235),
  concorde:       type(1.68, 2.8, 1.6,  2.4, .34, .66, .18, .59, 415),
});

// A lit nozzle and its recorded exhaust share one spool threshold.
export function reheatLevel(spool, enabled) {
  if (!enabled) return 0;
  const t = Math.max(0, Math.min(1, (spool - .72) / .28));
  return t * t * (3 - 2 * t);
}

// Both simulation owners publish the same demand and delivered output.
// Never integrate a second spool in the audio callback or reset at liftoff.
export function spoolEngine(f, demand, dt) {
  const h = f.cfg.handling;
  f.enginePower = demand;
  if (!h || !h.up) return (f.engineSpool = demand);
  const previous = f.engineSpool ?? demand;
  const tau = demand > previous ? h.up : h.down;
  f.engineSpool = demand + (previous - demand) * Math.exp(-dt / tau);
  return f.engineSpool;
}

// Trim compensates for modest climbs and turns. Beyond available power a
// sustained pull bleeds speed. Preserve positive steering authority at low
// energy and the continuous speed controller used by guided intercepts.
export function stepThrust(f, target, dt, guided) {
  const { accel, speeds, handling: h } = f.cfg;
  const requested = target - f.speed;
  const ratio = Math.min(1, target / speeds.cruise);
  const trim = .1 + ((h?.trim ?? .55) - .1) * ratio;
  const load = h && !guided
    ? h.drag * Math.sin(f.bank) ** 2 + 9.81 * Math.sin(f.pitch) / accel
    : 0;
  const demand = Math.max(-1, Math.min(1, requested / (accel * 1.8)));
  const power = f.boosting ? 1 : Math.max(0, Math.min(.88, trim + .32 * demand + load * .55));
  const spool = spoolEngine(f, power, dt);
  let limit = accel, err = requested;
  if (h && !guided) {
    const excess = Math.min(1, Math.max(0, f.speed - speeds.cruise) / (speeds.boost - speeds.cruise));
    // Shallow turns stay in trim. A hard pull costs progressively more
    // speed near the top of the envelope. Keep the engine working against
    // the pilot's request throughout, even when the wing is losing energy.
    const reserve = .14 * (1 - trim) * (1 - excess);
    const penalty = Math.min(.65, .64 * Math.max(0, load - reserve));
    err -= Math.max(0, target - speeds.slow) * penalty;
    const authority = Math.min(1, spool / Math.max(.1, power));
    const thrust = authority * (1 - .28 * excess) - load;
    const coast = h.coast * (1 - .48 * spool) + load;
    limit *= Math.max(.12, err > 0 ? thrust : coast);
  }
  f.speed += Math.sign(err) * Math.min(Math.abs(err), limit * dt);
}

// Whisper's speed presets select glide trim, never thrust. Pitch trades speed
// for height. A faster trim spends height too. Slow trim dissipates energy
// through drag. The quadratic polar penalizes both tight circles and fast dives.
export function stepGlider(f, target, dt) {
  const { speeds, accel } = f.cfg;
  const v = f.speed;
  const dv = Math.max(-accel, Math.min(accel, (target - v) * .55));
  f.speed = Math.max(speeds.slow * .78, Math.min(speeds.boost,
    v + (dv - 9.81 * Math.sin(f.pitch)) * dt));
  // A mid-roll aircraft change can leave the sailplane briefly knife-edge.
  const bank = Math.min(Math.abs(f.bank), Math.PI / 3);
  const sink = .64 + .0026 * (v - 28) ** 2 + .52 * Math.tan(bank) ** 2;
  const energy = (f.speed * f.speed - v * v) / (2 * 9.81 * dt);
  // Assisted soaring for the game's climbing discovery routes. Ease back
  // to catch a rising air mass. The updraft is capped, loses effectiveness
  // in a steep bank and disappears below slow trim. It never adds airspeed.
  const lift = Math.min(4.8, Math.max(0, Math.sin(f.pitch) * v)) *
    Math.min(1, Math.max(0, (v - speeds.slow) / 6)) * Math.cos(bank);
  return Math.min(Math.sin(f.pitch) * v, -energy + lift) - sink;
}
