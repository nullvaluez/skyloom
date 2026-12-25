import { gear, gearLights } from './gear.mjs';
import { hull } from './hull.mjs';
import { island, islandLights } from './island.mjs';
import { jet, PARKED } from './jets.mjs';
import { people } from './people.mjs';
import { Shape } from './shape.mjs';

/** The whole ship at one level of detail. jets: with the aircraft that stand on it, for shade and pictures; the file holds each kind once. */
export function ship(lod, { jets = true } = {}) {
  const s = new Shape(lod);
  hull(s); gear(s); island(s); people(s); islandLights(s); gearLights(s);
  s.own = s.P.length / 3; // vertices of the ship itself
  if (jets) for (const [type, x, y, z, yaw] of PARKED) {
    const j = jet(type), first = s.P.length / 3; if (!j) continue;
    s.at([x, y + j.clear, z], { yaw }, () => { for (let i = 0; i < j.P.length; i += 3) { s.P.push(...s.world(j.P.slice(i, i + 3))); s.N.push(...s.turned(j.N.slice(i, i + 3))); } });
    for (const v of j.U) s.U.push(v); for (const v of j.C) s.C.push(v); for (const v of j.K) s.K.push(v); for (const i of j.levels[lod]) s.I.push(i + first); (s.given ??= new Map()).set(first, j.open);
  }
  return s;
}
