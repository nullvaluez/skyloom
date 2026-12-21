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
  const limit = Math.max(1, flight.cfg?.accel ?? 1);
  const measured = (flight.speed - previous) / dt;
  if (Math.abs(measured) > 3 * limit) return (rig.surge = 0); // warp or aircraft change
  const rate = (flight.airspeedRate ?? measured) / limit;
  const target = Math.min(1, Math.max(-1, rate));
  const current = rig.surge || 0;
  rig.surge = target + (current - target) * Math.exp(-dt * 6);
  return Math.abs(rig.surge) > .001 ? rig.surge : 0;
}

// A boost request opens one short window. Only delivered acceleration
// pushes the camera back. A held request on a cut never reopens the window.
export function boostResponse(rig, flight, dt, active, duration) {
  const powered = flight.boosting && !flight.cfg?.unpowered;
  if (!active || !(dt > 0) || dt > .2) {
    rig.boostAge = Infinity;
    rig.wasPowered = powered;
    return 0;
  }
  if (powered && rig.wasPowered === false) rig.boostAge = 0;
  rig.wasPowered = powered;
  if (!powered || !Number.isFinite(rig.boostAge) || rig.boostAge > 3 * duration) return 0;
  rig.boostAge += dt;
  // Scale the pulse by both relative and absolute acceleration. A freighter
  // at its thrust limit still gathers speed more slowly than a fighter.
  const authority = Math.min(1, .35 + (flight.cfg?.accel ?? 0) / 50);
  const push = authority * Math.min(1, Math.max(0, rig.surge * 3.8));
  return push * Math.exp(-Math.max(0, rig.boostAge - .24) * 3 / duration);
}
