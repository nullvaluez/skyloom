import { EARTH_SURFACE } from '../../stylized-earth.js';
import { factsOf, placeOf } from '../atlas/index.js';
import { SOUND } from '../atlas/sound.js';
import { massAt } from '../image/town.js';
import { zoneAt } from '../newyear/when.js';
import { smooth } from './core.js';

/** What lies round the ear: twelve places on two rings, one of them looked at a frame, and what the atlas says of the land they are in. */
const WAYS = 6;
const RINGS = [170, 560]; // m, more with height
const POINTS = WAYS * RINGS.length;
const MOVED = 1500; // m after which the atlas and the clock are asked again
const OPEN = new Set([EARTH_SURFACE.grass, EARTH_SURFACE.farmland, EARTH_SURFACE.scrub, EARTH_SURFACE.wetland]);
const wayOf = (j) => ((j % WAYS) + (j >= WAYS ? 0.5 : 0)) * ((2 * Math.PI) / WAYS);

export function createPlaceEar({ runtime, flight }) {
  const wet = new Float32Array(POINTS);
  const salt = new Float32Array(POINTS);
  const wood = new Float32Array(POINTS);
  const field = new Float32Array(POINTS);
  const mass = new Float32Array(POINTS);
  const last = { x: NaN, z: NaN };
  const spot = { x: 0, y: 0, z: 0 };
  let i = 0;
  let zone = 0;
  const here = {
    facts: null, hour: 12, // local time, 0..24
    water: 0, shore: 0, salt: 0, wood: 0, field: 0, town: 0, dense: 0, // 0..1: how much of it there is; shore: where land and water meet; town: homes, dense: towers
    waterSide: 0, townSide: 0, // -1 left to 1 right
    warm: 15, day: 1, wind: 0, // C near the ground; 0 at night; m/s
    known: false, near: null, // near: the breakers round the ear (../sea/bed-map.js, breakersNear)
    /** Once a frame. */
    update(s) {
      const { geo, origin, sky, engine } = runtime;
      here.near = runtime.breakersNear ?? null;
      if (!geo || !origin) return here;
      const { pos } = flight;
      const { k } = s;
      const moved = Math.hypot(pos.x - last.x, pos.z - last.z) / k;
      if (!(moved < MOVED)) {
        if (!(moved < 6000)) { // a jump: what was round here is not round there
          here.known = false;
          i = 0;
        }
        last.x = pos.x;
        last.z = pos.z;
        here.facts = factsOf(SOUND, placeOf(geo.y, geo.x));
        zone = zoneAt(geo.y, geo.x);
      }
      const now = (typeof window !== 'undefined' && window.__flySunOverride) || Date.now();
      here.hour = (((now / 3600000 + zone) % 24) + 24) % 24;
      here.warm = (sky?.air?.tempC ?? 15) + 0.0065 * Math.max(0, s.agl);
      here.day = smooth(-0.1, 0.05, runtime.sun?.sinEl ?? sky?.light?.sunDir?.[1] ?? 1);
      here.wind = Math.hypot(sky?.windX ?? 0, sky?.windZ ?? 0);

      const n = i++ % POINTS;
      const far = RINGS[Math.floor(n / WAYS)] * (1 + Math.max(0, s.agl) / 700) * k;
      spot.x = pos.x + Math.sin(wayOf(n)) * far;
      spot.z = pos.z - Math.cos(wayOf(n)) * far;
      const kind = runtime.landAt?.(spot.x, spot.z) ?? -1;
      wet[n] = kind === EARTH_SURFACE.water || runtime.waterAt?.(spot.x, spot.z) === true ? 1 : 0;
      if (wet[n]) {
        const at = engine?.worldToGeo?.(spot);
        salt[n] = at && (engine.getElevationAt(at.x, at.y) ?? 0) < 5 ? 1 : 0;
      }
      wood[n] = kind === EARTH_SURFACE.wood ? 1 : 0;
      field[n] = OPEN.has(kind) ? 1 : 0;
      mass[n] = wet[n] ? 0 : massAt(spot.x - origin.anchor.x, spot.z - origin.anchor.z);
      if (i < POINTS) return here;
      here.known = true;
      let w = 0;
      let salty = 0;
      let trees = 0;
      let open = 0;
      let built = 0;
      let waterSide = 0;
      let townSide = 0;
      for (let j = 0; j < POINTS; j++) {
        const side = Math.sin(wayOf(j) - s.heading);
        w += wet[j];
        salty += wet[j] * salt[j];
        trees += wood[j];
        open += field[j];
        built += mass[j];
        waterSide += wet[j] * side;
        townSide += mass[j] * side;
      }
      here.water = w / POINTS;
      here.shore = Math.min(1, 5 * here.water * (1 - here.water));
      here.salt = w ? salty / w : 0;
      here.wood = trees / POINTS;
      here.field = open / POINTS;
      here.town = smooth(0.06, 0.9, built / POINTS);
      here.dense = smooth(1.5, 11, built / POINTS);
      here.waterSide = w ? waterSide / w : 0;
      here.townSide = built > 0.1 ? townSide / built : 0;
      return here;
    },
  };
  return here;
}
