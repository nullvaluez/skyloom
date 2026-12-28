import { Euler, Quaternion, Vector3 } from 'three';

/**
 * flight.away: the pose of the own aircraft while its pilot is out, for everybody who draws, hears or measures it (render-view.js, finish/flight/state.js).
 * It answers for everything the flight has; what moves is its own.
 */
const euler = new Euler();
const NOSE = 0.055; // rad the nose stands over the path of an aircraft that is slow

export function createAway(flight) {
  const away = Object.create(flight, { sourceFlight: { value: flight } });
  Object.assign(away, { pos: new Vector3(), vel: new Vector3(), orientation: new Quaternion(), flies: true, path: null, track: null, boosting: false, engine: 0.5 });
  /** From the pose of holding.js; base: { x, z, k }: where its metres begin. */
  away.show = (j, base, spool, dt) => {
    const flat = Math.cos(j.pitch) * j.speed;
    away.pos.set(base.x + j.x * base.k, j.y, base.z + j.z * base.k);
    away.vel.set(Math.sin(j.heading) * flat, j.vy, -Math.cos(j.heading) * flat);
    const pitch = j.pitch + (j.nose ?? NOSE); // nose: exit/exit.js
    away.orientation.setFromEuler(euler.set(pitch, -j.heading, -j.bank, 'YXZ'));
    away.engine += (spool - away.engine) * (1 - Math.exp(-1.2 * dt));
    Object.assign(away, { heading: j.heading, pitch, bank: j.bank, speed: j.speed, rollRate: j.bankV, turnRate: j.turn, pitchRate: 0, airspeedRate: j.push, enginePower: spool, engineSpool: away.engine, agl: j.y - flight.groundElev });
  };
  return away;
}
/** What stands on the ground stays as it is. */
export function parkedAway(flight, pose) {
  const away = Object.create(flight, { sourceFlight: { value: flight } });
  const { pos, heading, pitch, bank } = pose;
  Object.assign(away, { pos: pos.clone(), vel: new Vector3(), orientation: (pose.orientation ? pose.orientation.clone() : new Quaternion().setFromEuler(euler.set(pitch, -heading, -bank, 'YXZ'))), heading, pitch, bank, speed: 0, flies: false });
  return away;
}
