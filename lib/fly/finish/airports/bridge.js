import { Matrix4 } from 'three';
import { airframeLayout, boardingDoor } from '../../fleet-layout.js';
import { FLEET_FAMILIES } from '../../fleet-types.js';
import { hyp, inside } from './layout.js';

/**
 * Bridges between the hall and the aircraft at its gates. planBridges (worker) finds for every gate where the rotunda
 * stands so that a tunnel of a real length reaches the door; pose() sets the parts of a model (art/finish/airports/models.mjs
 * bridge) for anything between swung away (0) and closed round the door (1).
 */
const R = 1.72, SHORT = 12.0, LONG = 18.4, DROP = 0.24, REACH = 2.82; // m: rotunda, tunnel drawn in and out, step between the tunnels, middle of the cab to the hull
const DOORS = { jumbo: [9.6, 3.1, 4.9], wide: [8.2, 2.7, 4.6], mid: [7.2, 2.3, 4.0], narrow: [5.2, 1.85, 3.4], regional: [4.6, 1.3, 1.9] }; // nose to door, half a hull, sill: where nobody stands
const SWING = 0.30;

export function planBridges(f, height) {
  if (f.rank === 'small') return [];
  const taken = new Map(f.fleet.map((p) => [p.stand, p])), out = [], halls = f.sorted.filter((q) => q.b.area > 300);
  const indoors = (x, z) => halls.some((q) => hyp(q.b.x - x, q.b.z - z) < (q.b.reach ?? 1e9) + 2 && q.b.pieces.some((p) => inside(p, x, z)));
  f.stands.forEach((s, stand) => {
    if (s.kind !== 'gate' || s.wall > 60 || s.span < 28) return;
    const p = taken.get(stand), F = p && FLEET_FAMILIES[p.family], door = F && boardingDoor(F), k = p?.scale ?? 1, plug = (p?.spec.plugF ?? 0) * k;
    const [back, half, sill] = door ? [door.station * k + (door.station > airframeLayout(F).noseEnd ? plug : 0), door.half * k, door.sillAboveGround * k] : DOORS[s.cls] ?? DOORS.narrow, side = half + REACH;
    let best = null;
    for (let ahead = 0.5; ahead <= Math.min(18, s.wall - R - 1.2); ahead += 0.5) for (let off = side + 1; off <= s.span / 2 + 2; off += 0.5) {
      const l = hyp(back + ahead, off - side), a = Math.atan2(off - side, back + ahead);
      if (l < SHORT || l > LONG) continue;
      const cost = Math.abs(l - 14.4) * 0.5 + Math.abs(a - 0.7) * 5 + Math.max(0, off - s.span / 2) * 2;
      if (!best || cost < best.cost) best = { cost, ahead, off, l };
    }
    if (!best) return;
    const lx = s.uz, lz = -s.ux, at = (u, l) => [s.x + s.ux * u + lx * l, s.z + s.uz * u + lz * l], [x, z] = at(best.ahead, best.off), [cx, cz] = at(-back, side), y = height(x, z), ground = Number.isFinite(y) ? y : s.y;
    let link = Math.max(2, s.wall - best.ahead);
    for (let d = R; d < s.wall - best.ahead + 16; d += 0.4) if (indoors(x + s.ux * d, z + s.uz * d)) { link = d + 0.8; break; }
    const heading = Math.atan2(cz - z, cx - x), mid = best.l - 4.4, foot = height(x + Math.cos(heading) * mid, z + Math.sin(heading) * mid);
    out.push({ stand, x, z, y: ground, floor: ground + Math.min(4.7, Math.max(3.3, sill + 1.1)), heading, len: best.l, cab: Math.atan2(-lz, -lx), sill: s.y + sill - 0.03, foot: Number.isFinite(foot) ? foot : ground, link, wall: Math.atan2(s.uz, s.ux), text: s.ref ?? '', turn: Math.sign(Math.sin(heading - Math.atan2(-s.uz, -s.ux))) || 1 });
  });
  return out;
}

const M = (id, t) => { let m = t.parts.get(id); if (!m) t.part(id, (m = new Matrix4())); return m; }, place = (m, x, y, z, heading, pitch = 0) => { m.makeRotationY(Math.atan2(-Math.cos(heading), -Math.sin(heading))); if (pitch) m.multiply(tilt.makeRotationX(pitch)); return m.setPosition(x, y, z); }, tilt = new Matrix4(), size = new Matrix4(), move = new Matrix4();
/** t: the model in near.js, b: from planBridges, k: 0 swung away .. 1 at the door. Returns where its tunnel runs, for who walks in it. */
export function pose(t, b, k) {
  const e = k * k * (3 - 2 * k), len = Math.max(SHORT, b.len - 5.4 * (1 - e)), way = b.heading + b.turn * SWING * (1 - e), cab = b.cab + b.turn * 0.5 * (1 - e), ux = Math.cos(way), uz = Math.sin(way), slope = (b.sill + DROP - b.floor) / b.len, line = (d) => b.floor + slope * d, tip = line(len) - DROP, on = len - 4.4, bx = b.x + ux * on, bz = b.z + uz * on, pitch = Math.atan(slope);
  t.root.identity(); t.x = b.x + ux * len * 0.6; t.z = b.z + uz * len * 0.6;
  place(M(0, t), b.x, b.floor, b.z, b.wall); place(M(1, t), b.x, b.y - 0.05, b.z, b.wall).multiply(size.makeScale(1, b.floor - b.y - 0.36, 1));
  place(M(2, t), b.x + Math.cos(b.wall) * (R - 0.12), b.floor, b.z + Math.sin(b.wall) * (R - 0.12), b.wall + Math.PI).multiply(size.makeScale(1, 1, Math.max(0.3, b.link - R)));
  place(M(3, t), b.x, b.floor, b.z, way, pitch); M(4, t).copy(M(3, t)).multiply(move.makeTranslation(0, -DROP, -(len - 1)));
  place(M(5, t), b.x + ux * len, tip, b.z + uz * len, cab); M(6, t).copy(M(5, t)).multiply(move.makeTranslation(0, 0, -2.66 + 0.52 * (1 - e)));
  const under = line(on) - DROP - 0.46; place(M(7, t), bx, b.foot + 0.98, bz, way).multiply(size.makeScale(1, Math.max(0.15, under - b.foot - 0.98), 1)); place(M(8, t), bx, b.foot, bz, way + (k > 0 && k < 1 ? Math.PI / 2 : 0.2));
  const s = len - 3.12, sx = b.x + ux * s - uz * 2.02, sz = b.z + uz * s + ux * 2.02, rise = Math.max(0.4, line(s) - DROP - 0.06 - b.foot); place(M(9, t), sx, b.foot, sz, way).multiply(size.makeScale(1, rise, rise * 1.25));
  t.stale = true;
  return { way, len, line };
}
