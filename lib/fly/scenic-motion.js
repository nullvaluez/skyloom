// A common cruise reference leaves room on both sides, even on transports
// whose fast preset is only a few knots above cruise.
export function airflow(speed, speeds) {
  const cruise = speeds.cruise;
  if (speed <= cruise) return .56 * Math.max(0, speed / cruise);
  return .56 + .44 * Math.min(1, (speed - cruise) / Math.max(1, speeds.boost - cruise));
}

// Signed speed changes, normalized to this aircraft's own acceleration
// envelope. Never feed a render pose or a camera impulse into the simulator.
export function speedResponse(rig, flight, dt, active) {
  const previous = rig.previousSpeed;
  rig.previousSpeed = active ? flight.speed : null;
  if (previous == null || !active || !(dt > 0) || dt > .2) return (rig.surge = 0);
  const rate = (flight.speed - previous) / (dt * Math.max(1, flight.cfg?.accel ?? 1));
  if (Math.abs(rate) > 3) return (rig.surge = 0); // warp or aircraft change
  const target = Math.min(1, Math.max(-1, rate));
  const current = rig.surge || 0;
  rig.surge = target + (current - target) * Math.exp(-dt * 6);
  return Math.abs(rig.surge) > .001 ? rig.surge : 0;
}
