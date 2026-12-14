import { RUNWAY_FLIGHT } from './fly-constants.js';
import { pinned } from './fly-pins.js';
import { airportFrame, airportLocal, airportPavements, airportPoint, airportSurface, findAirportSurface } from './operations-airports.js';
import { AIRFIELD } from './observation-config.js';

export const runwayFlightOn = () => pinned(RUNWAY_FLIGHT, '__flyRunwayFlightOverride').enabled === true;
export const gradeBias = .02;
export const runwayLift = gradeBias + AIRFIELD.ground.lift.runway;
const pavementLift = gradeBias + AIRFIELD.ground.lift.pavement;
const mappedKinds = ['seg', 'poly'];

// The grade is an immutable plane through the pavement endpoints. Extend it
// through the last facet at each end, or the last few metres bend under load.
// Compile the affected nodes once. A new DEM cannot move the wheels.
export function runwayGrade(airport, site, grid) {
  const frame = airportFrame(airport);
  const slope = (airport.b.elevation - airport.a.elevation) / frame.length;
  const rects = airportPavements(airport);
  const margin = Math.SQRT2 * grid.step * site.k / frame.k + .25;
  const nodes = [];
  for (let j = 0; j < grid.nz; ++j) {
    const z = site.z + (grid.z0 + j * grid.step) * site.k;
    for (let i = 0; i < grid.nx; ++i) {
      const x = site.x + (grid.x0 + i * grid.step) * site.k;
      const dx = (x - frame.x) / frame.k, dz = (z - frame.z) / frame.k;
      const s = dx * frame.ux + dz * frame.uz, c = -dx * frame.uz + dz * frame.ux;
      let edge = Infinity;
      for (const r of rects) edge = Math.min(edge, Math.max(r.s0-s,s-r.s1,r.c0-c,c-r.c1));
      if (edge > margin + 55) continue;
      const t = Math.max(0, (edge-margin)/55);
      nodes.push(j * grid.nx + i, airport.a.elevation + s * slope + gradeBias, t*t*(3-2*t));
    }
  }
  return (data, zoom) => {
    for (let i = 0; i < nodes.length; i+=3) {
      const n = nodes[i], y = nodes[i+1], blend = nodes[i+2];
      if (!blend) { data[n] = y; zoom[n] = 18; }
      else if (data[n] > -9e4) data[n] = y + (data[n] - y) * blend;
    }
  };
}

// Preserve playable taxi corridors at the three authored airports even where
// the mapped centrelines differ or no vector tiles arrived. These polygons
// enter the same clipped pavement layer as all other taxiways.
export function includeTaxiPavement(model, airport, site) {
  if (airport.authored === false) return;
  for (const r of airportPavements(airport)) {
    if (r.kind === 'runway') continue;
    const ring = [];
    for (const [s,c] of [[r.s0,r.c0],[r.s0,r.c1],[r.s1,r.c1],[r.s1,r.c0]]) {
      const p = airportPoint(airport,s,c);
      const x=(p.x-site.x)/site.k, z=(p.z-site.z)/site.k;
      ring.push(x,z);
      const e = model.extent;
      e.minX=Math.min(e.minX,x-25); e.maxX=Math.max(e.maxX,x+25);
      e.minZ=Math.min(e.minZ,z-25); e.maxZ=Math.max(e.maxZ,z+25);
    }
    model.pavements.push({cls:r.kind,ref:'',rings:[ring]});
  }
}

// Priority at crossings goes to the selected runway. The authored height is
// also available before graphics arrive and while the field is out of range.
export function flightGround(ops, getField) {
  return {
    surfaceAt(x,z) {
      const a = ops.airport;
      const hit = (a && airportSurface(a,x,z)) || findAirportSurface(x,z);
      const field = getField();
      if (hit) {
        const runway = hit.kind === 'runway';
        const drawn = field?.state === 'ready' && field.runwayIds.has(hit.airport.id)
          ? field.surfaceY(x,z,runway?'runway':'pavement') : null;
        hit.height = drawn ?? hit.height + (runway ? runwayLift : pavementLift);
        return hit;
      }
      if (field?.state !== 'ready' || !a || field.flightAirport.id !== a.id) return null;
      const {site} = field;
      const lx=(x-site.x)/site.k, lz=(z-site.z)/site.k;
      if (!field.coverage.paved(lx,lz,-1,0,mappedKinds)) return null;
      const height = field.surfaceY(x,z,'pavement');
      return height == null ? null : {...airportLocal(a,x,z),kind:'taxiway',airport:a,height};
    },
    placementHeight(x,z) {
      return this.surfaceAt(x,z)?.height ?? null;
    },
  };
}
