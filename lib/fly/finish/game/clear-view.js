import { nearbyBuildingSurfaces } from '../../building-contact.js';
import { aboveLand } from '../physics/arrival.js';
import { toGeo } from './line.js';

/**
 * A start inside a cloud shows nobody the place. clearView() knows where it can be SEEN under the sky there is tonight:
 * every start asks it (service.js), and so may a camera of a replay or a stop of the title.
 */
const ROOM = 250; // m between the highest roof or ridge and the clouds, for a start below them
const RAGS = 90; // m kept from a base, and from the tops
const AHEAD = [0, 400, 900, 1500, 2200, 3000]; // m along the heading that must be free of cloud
const THIN = 0.2; // cloud one still sees through (runtime.sky.cloudAt)
const STEP = 120; // m between two heights that are tried above a base

/**
 * x, z: absolute scene position, heading: where one looks and flies from there, wish: the height one would like, m above the sea.
 * wide: a camera that shows the place asks as far as its picture reaches to both sides, not only straight ahead.
 * Returns { y, below }: the height nearest to the wish with the clouds out of the way. below: true under them, false above
 * them, null where the wish could stay.
 */
export function clearView(runtime, { x, z, heading = 0, wish, wide = false }) {
  const { sky, engine } = runtime;
  const here = toGeo(x, z);
  wish = aboveLand(wish, engine?.getElevationAt(here.lon, here.lat));
  if (!sky) return { y: wish, below: null };
  const k = 1 / Math.cos((here.lat * Math.PI) / 180);
  const at = (d, side = 0) => [x + (Math.sin(heading) * d + Math.cos(heading) * side) * k, z - (Math.cos(heading) * d - Math.sin(heading) * side) * k];
  const open = (y, d, side = 0) => { const [a, b] = at(d, side); return sky.cloudAt(a, y, b) < THIN; };
  const free = (y) => AHEAD.every((d) => open(y, d)) && (!wide || AHEAD.slice(1, 5).every((d) => [-1.3, -0.6, 0.6, 1.3].every((s) => open(y, d, s * d))));
  const under = sky.cloudBaseM - RAGS;
  if (wish <= under || (sky.cover < 0.5 && free(wish))) return { y: wish, below: null };
  let top = -Infinity; // the highest thing on the way
  for (const d of AHEAD) for (const side of [-250, 0, 250]) {
    const [a, b] = at(d, side);
    const g = toGeo(a, b);
    top = Math.max(top, engine?.getElevationAt(g.lon, g.lat) ?? -Infinity);
  }
  const roofs = nearbyBuildingSurfaces(runtime);
  for (const d of [0, 700, 1400, 2100, 2800]) for (const c of roofs.queryColumns(...at(d), 400 * k)) top = Math.max(top, c.topY);
  if (sky.cloudBaseM - top >= ROOM) return { y: under, below: true };
  let y = Math.max(wish, sky.cloudBaseM + 300);
  while (y < sky.cloudTopM + RAGS && !free(y)) y += STEP;
  return { y, below: false };
}
