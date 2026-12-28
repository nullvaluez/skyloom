import { clamp } from '../calc.js';

/**
 * The first seconds on the ground are planned: somebody on the walk has stopped and looks up, birds sit on the lawn before him and go up as his feet
 * touch, leaves run from under them, a dog has something to say. For all of it to be there in time the place where he will stand has to be known while
 * he still hangs under the cloth. Pure.
 */
export const ARRIVE = { from: 78, sees: 42, looks: [2, 4.5] }; // m over the ground: from here on the place is made ready; m from which people stop and look up; s they go on looking at one who stands

/** Where he comes down and which way he looks then: { x, z, yaw }, or null as long as nobody can know. */
export function comesDown(foot, out) {
  if (foot.mode !== 'canopy' || !(foot.agl < ARRIVE.from)) return null;
  const { pos, vel, k = 1, lands } = foot; if (lands && Math.hypot(lands.x - pos.x, lands.z - pos.z) / k < 40 + 2.2 * foot.agl) return Object.assign(out, lands); // before a house he has chosen
  const t = clamp(foot.agl / Math.max(1.5, -vel.y), 0, 30);
  out.x = pos.x + vel.x * t * k; out.z = pos.z + vel.z * t * k; out.yaw = Math.hypot(vel.x, vel.z) > 0.8 ? Math.atan2(vel.x, -vel.z) : foot.yaw;
  return out;
}
/** Of places round where he will stand the one he will see best: before him, `wants` metres off. list: [{ x, z }]. */
export function seenBest(list, at, k, wants) {
  let best = null, most = -1e9; const fx = Math.sin(at.yaw), fz = -Math.cos(at.yaw);
  for (const p of list) { const dx = (p.x - at.x) / k, dz = (p.z - at.z) / k, d = Math.hypot(dx, dz) || 1, v = (dx * fx + dz * fz) / d - Math.abs(d - wants) / wants; if (v > most) { most = v; best = p; } }
  return best;
}
