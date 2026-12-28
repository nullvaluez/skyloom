/** Measures the 27 models and writes lib/fly/finish/foot/exits.js: where one leans out, how one goes, where one stands beside it and what one walks round.
 *   node scripts/finish/foot-tables.mjs          run it again when a model changes */
import { writeFileSync } from 'node:fs';
import { boxesOf, halfWidth, hullOf } from './_foot-hull.mjs';
import { TYPES, imp } from './_physics-world.mjs';

const { aircraftFacts } = await imp('finish/aircraft/manifest.js'), { isAirliner } = await imp('finish/aircraft/airliners.js'), { gearOf } = await imp('finish/physics/gear.js');
/** kind, and m behind the pilot's eye. */
const KIND = { bizjet: ['door', 2.6], airliner: ['door', 4.6], cargo: ['door', 5.5], concorde: ['door', 3.6], c17: ['ramp', 0], prop: ['door', 0.25], 'flying-wing': ['hatch', 1.2], bane: ['hatch', 1.2] };
/** From these two a wing would catch whoever only lets himself fall: he leaps off. m/s right, up, aft. */
const LEAP = { 'warbird-prop': [-4, 6, 2], shrike: [-4, 3, 0] };
const r2 = (v) => +v.toFixed(2);
const rows = [];
for (const id of TYPES) {
  const h = hullOf(id), f = aircraftFacts(id), [, ey, ez] = f.eye, [kind, aft] = KIND[id] ?? (isAirliner(id) ? ['door', f.spanM < 30 ? 2.8 : 4.4] : ['sill', 0.05]);
  let z = ez + aft, y = ey + 0.26, x = -(halfWidth(h, z, ey - 0.3, 0.3, 0.3) + 0.12), push = [-2.6, 0.5, 0];
  const beside = (from, to, wide, high) => { let w = 0; for (let q = from; q < to; q += 0.1) for (const d of [-0.4, 0, 0.4]) w = Math.max(w, halfWidth(h, z + d, q, wide, high)); return -(w + 0.3); };
  if (kind === 'door') { y = ey - 0.2; x = beside(ey - 0.9, ey + 0.4, 0.3, 0.1); push = [-2.4, 0.2, 0]; }
  if (id === 'prop') { z = ez + 0.9; y = 0.32; x = beside(-0.4, 0.1, 0.2, 0.1); } // under its high wing, behind the strut
  if (kind === 'ramp') { z = 9.5; y = -0.6; x = beside(y - 0.4, y - 0.35, 0.4, 0.6); push = [-2.4, 0.2, 0]; }
  if (kind === 'hatch') { let low = 0; for (let i = 0; i < h.length; i += 3) if (Math.abs(h[i] + 0.9) < 0.6 && Math.abs(h[i + 2] - z) < 0.6) low = Math.min(low, h[i + 1]); x = -0.9; y = low - 0.32; push = [-0.4, -1.2, 0]; }
  // On the ground: what stands between the shins and the crown of who walks there, and the wheels.
  const { clearance, points, radius } = gearOf(id), boxes = boxesOf(h, -clearance + 0.1, -clearance + 1.85);
  for (const [i, [px, , pz]] of points.entries()) if (i > 0) { const r = Math.max(0.25, radius[i === 2 ? 1 : 0]); boxes.push([Math.max(0, Math.abs(px) - 0.45), pz - r, Math.abs(px) + 0.45, pz + r].map((v) => +v.toFixed(1))); }
  const free = (fx, fz) => !boxes.some(([x0, z0, x1, z1]) => -fx > x0 - 0.45 && -fx < x1 + 0.45 && fz > z0 - 0.45 && fz < z1 + 0.45);
  let foot = null, least = Infinity;
  for (let fx = Math.min(x, -0.9) - 0.6; fx > -14; fx -= 0.1) for (let dz = -3; dz <= 3; dz += 0.1) { const far = Math.hypot(fx - x + 0.6, 1.3 * dz); if (far < least && free(fx, z + dz)) { least = far; foot = [fx, z + dz]; } }
  rows.push(`  ${/^[a-z]\w*$/.test(id) ? id : `'${id}'`}: { kind: '${kind}', at: [${[x, y, z].map(r2).join(', ')}], push: [${(LEAP[id] ?? push).join(', ')}], foot: [${foot.map(r2).join(', ')}], boxes: [${boxes.map((b) => `[${b.join(', ')}]`).join(', ')}] },`);
}
writeFileSync(new URL('../../lib/fly/finish/foot/exits.js', import.meta.url), `/**
 * The way out of each aircraft and round it, body metres (x right, y up, z aft of flight.pos). Written by scripts/finish/foot-tables.mjs from the models.
 *   kind   'sill' over the side of the cockpit, 'door' beside it, 'hatch' down through the floor, 'ramp' the side door for parachutists
 *   at     the eye, leaning out; push: m/s one leaves with (right, up, aft), over that of the aircraft
 *   foot   [x, z] where one stands beside it on the ground; boxes: [x0, z0, x1, z1] of what is in a walker's way, the right half; the left one is the same
 */
export const EXITS = Object.freeze({
${rows.join('\n')}
});
export const exitOf = (id) => EXITS[id] ?? EXITS.fighter;
`);
console.log(`${rows.length} aircraft`);
