import { Vector3 } from 'three';
import { buildingHit, nearbyBuildingSurfaces } from '../../building-contact.js';
import { EARTH_SURFACE } from '../../stylized-earth.js';
import { clamp } from './core.js';

const REACH = 160; // m a wall is felt from
const point = new Vector3();
const wayFrom = new Vector3();
const wayTo = new Vector3();

/** What stands round the aircraft: the closest wall and its side, and water below. One question a frame, in turn. */
export function createSurroundings({ runtime, engine, flight }) {
  const buildings = nearbyBuildingSurfaces(runtime);
  let turn = 0;
  const cliff = [Infinity, Infinity]; // left, right
  let tower = Infinity;
  let towerSide = 0;
  const seen = new Vector3();
  const around = {
    near: Infinity, nearSide: 0, overWater: false, // m; -1 left to 1 right
    passed: null, // { side, distM }: a tower that went by since the last look, once
    /** Height of the ground at a scene position, or null while nothing is loaded there. */
    groundAt(x, z) {
      const geo = engine.worldToGeo(point.set(x, 0, z));
      return engine.getElevationAt(geo.x, geo.y);
    },
    /** What the ground at a scene position is, for a picture: 'water', 'city', 'land'. ground: its height, where it is known. */
    kindAt(x, z, ground) {
      const kind = runtime.landAt?.(x, z) ?? -1;
      if (kind === EARTH_SURFACE.water) return 'water';
      if (kind > 0) return kind === EARTH_SURFACE.developed ? 'city' : 'land';
      return ground != null && ground < 2 && kind < 0 ? 'water' : 'land'; // beyond the map: the sea lies at nought
    },
    /** Height of the ground or of the highest roof within r metres of a scene position. */
    topAt(x, z, r) {
      const ground = around.groundAt(x, z);
      return buildings.queryColumns(x, z, r / Math.cos((flight.latDeg * Math.PI) / 180), Infinity, false, ground ?? -Infinity).reduce((top, c) => Math.max(top, c.topY), ground ?? -Infinity);
    },
    /** The highest roof of what stands in the level way from a to b (scene points), `half` metres to either side of it. */
    roofAlong(a, b, half) {
      const long = Math.max(1e-6, Math.hypot(b.x - a.x, b.z - a.z));
      const w = half / Math.cos((flight.latDeg * Math.PI) / 180) / long;
      let top = -Infinity;
      for (const c of buildings.queryColumns((a.x + b.x) / 2, (a.z + b.z) / 2, long * (0.5 + w), Infinity, true, a.y)) {
        if (c.topY <= top || c.part === 'cable') continue;
        for (const side of [0, -w, w]) {
          const x = side * (a.z - b.z);
          const z = side * (b.x - a.x);
          if (buildingHit(wayFrom.set(a.x + x, a.y, a.z + z), wayTo.set(b.x + x, a.y, b.z + z), c) <= 1) {
            top = c.topY;
            break;
          }
        }
      }
      return top;
    },
    /** The share of the straight line between two scene points that no building stands in, 0..1. */
    freeLine(a, b) {
      const bottom = Math.min(a.y, b.y);
      let free = 1;
      for (const c of buildings.queryColumns((a.x + b.x) / 2, (a.z + b.z) / 2, Math.hypot(b.x - a.x, b.z - a.z) / 2, Infinity, true, bottom)) {
        if (c.topY >= bottom && c.part !== 'cable') free = Math.min(free, buildingHit(a, b, c)); // one sees through a net of hangers
      }
      return free;
    },
    update() {
      const { pos } = flight;
      const k = 1 / Math.cos((flight.latDeg * Math.PI) / 180);
      const c = Math.cos(flight.heading);
      const s = Math.sin(flight.heading);
      const low = flight.agl < 600; // nothing on Earth stands taller, but for a handful
      turn = (turn + 1) % 4;
      if (turn < 2) {
        // Ground 120 m to one side that rises past the aircraft: how far off does it stand?
        const side = turn ? 1 : -1;
        const g = low ? around.groundAt(pos.x + c * 120 * side * k, pos.z + s * 120 * side * k) : null;
        const rise = g == null ? 0 : g - flight.groundElev;
        const up = Math.max(0, flight.agl); // finer ground can come in above an aircraft that stands on it
        cliff[turn] = rise > up ? (120 * up) / rise : Infinity;
      } else if (turn === 2) {
        tower = Infinity;
        around.passed = null;
        const step = (seen.distanceTo(pos) / k) * 1.02; // flown since the last look
        seen.copy(pos);
        if (low) {
          for (const b of buildings.queryColumns(pos.x, pos.z, REACH * k, Infinity, false, pos.y - 15)) {
            const dx = (b.x - pos.x) / k;
            const dz = (b.z - pos.z) / k;
            const d = Math.max(1, Math.hypot(dx, dz) - b.r / k);
            if (b.topY > pos.y - 15 && d < tower) {
              tower = d;
              towerSide = clamp((dx * c + dz * s) / Math.max(1, Math.hypot(dx, dz)), -1, 1);
            }
            // Its middle has just fallen behind the wing.
            const along = dx * s - dz * c;
            if (along <= 0 && along > -step && d < 75 && b.topY > pos.y && d < (around.passed?.distM ?? Infinity)) around.passed = { side: Math.sign(dx * c + dz * s), distM: d };
          }
        }
      } else {
        around.passed = null;
        around.overWater = runtime.waterAt?.(pos.x, pos.z) === true;
      }
      around.near = Math.min(tower, cliff[0], cliff[1]);
      around.nearSide = around.near === Infinity ? 0 : around.near === tower ? towerSide : cliff[1] < cliff[0] ? 1 : -1;
    },
  };
  return around;
}
