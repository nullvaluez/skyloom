import { nearbyBuildingSurfaces } from '../../../building-contact.js';
import { EARTH_SURFACE } from '../../../stylized-earth.js';
import { frameData } from '../../image/frame-block.js';
import { massAt } from '../../image/town.js';
import { zoneAt } from '../../newyear/when.js';
import { clamp, lag, smooth } from '../calc.js';

/**
 * What is round whoever stands there, in the words heard.js and the living things ask in: hour, season, weather, trees, houses, walls. Asked twice a
 * second of those who know it (the land, the town, the sky, the season); between two looks the numbers glide.
 */
const EVERY = 0.5, WALLS_M = 38, RINGS = [45, 170], WAYS = 8; // s; m; how far off it looks at the land, in so many directions
const OPEN = new Set([EARTH_SURFACE.grass, EARTH_SURFACE.farmland, EARTH_SURFACE.scrub, EARTH_SURFACE.wetland]);
export const dayOfYear = (ms) => { const d = new Date(ms); return (ms - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5; };

export function createPlace({ runtime, foot }) {
  const buildings = nearbyBuildingSurfaces(runtime), want = {}, spot = { x: 0, y: 0, z: 0 };
  const place = {
    lat: 40, lon: 0, day: 1, hour: 12, date: 1, weekday: 3, airC: 10, wind: 0, gust: 0, rain: 0, snows: 0, snow: 0, wet: 0, wood: 0, field: 0, town: 0, dense: 0, shore: 0, high: 0, trees: 0, roof: 0, walls: 0, known: false,
    land(x, z) { spot.x = x; spot.z = z; const g = runtime.engine?.worldToGeo(spot); return g ? runtime.engine.getElevationAt(g.x, g.y) ?? null : null; },
  };
  let since = 9;
  function look() {
    const { geo, sky, season, origin } = runtime, ms = globalThis.window?.__flySunOverride ?? Date.now(), { pos } = foot, k = foot.k ?? 1;
    place.lat = geo?.y ?? runtime.flight?.latDeg ?? place.lat; place.lon = geo?.x ?? place.lon;
    const zone = zoneAt(place.lat, place.lon), local = ms + zone * 36e5; place.hour = (((ms / 36e5 + zone) % 24) + 24) % 24; place.date = dayOfYear(local); place.weekday = new Date(local).getUTCDay(); place.high = pos.y;
    place.day = smooth(-0.1, 0.05, runtime.sun?.sinEl ?? 1);
    const n = RINGS.length * WAYS; let trees = 0, wood = 0, field = 0, wet = 0, built = 0;
    RINGS.forEach((m, r) => { for (let i = 0; i < WAYS; i++) {
      const a = ((i + r / 2) / WAYS) * 2 * Math.PI, x = pos.x + Math.sin(a) * m * k, z = pos.z - Math.cos(a) * m * k, kind = runtime.landAt?.(x, z);
      if (kind === EARTH_SURFACE.water || runtime.waterAt?.(x, z)) { wet += 1 / n; continue; } if (kind === EARTH_SURFACE.wood) { wood += 1 / n; if (!r) trees += 1 / WAYS; } if (OPEN.has(kind)) field += 1 / n; built += massAt(x - origin.anchor.x, z - origin.anchor.z) / n;
    } });
    let walls = 0; try { walls = buildings.queryColumns(pos.x, pos.z, WALLS_M * k, 12, false, pos.y + 2.2).length; } catch { /* the town is not there yet */ }
    want.wood = wood; want.field = field; want.town = smooth(0.06, 0.9, built); want.dense = smooth(1.5, 11, built); want.shore = Math.min(1, 5 * wet * (1 - wet));
    want.airC = sky?.air?.tempC ?? 15; want.rain = sky?.field?.rain ?? 0; want.snows = sky?.field?.snow ?? 0; want.snow = season?.snow ?? 0; want.wet = frameData.wet[1];
    want.roof = foot.surface === 'roof' ? 1 : 0; want.trees = clamp(Math.max(trees, 0.85 * want.wood, 0.6 * want.town * (1 - want.dense)), 0, 1) * (1 - want.roof); want.walls = clamp(walls / 6, 0, 1) * (1 - 0.7 * want.roof);
    if (!place.known) for (const key in want) place[key] = want[key]; place.known = true;
  }
  return {
    place,
    update(dt, wind) { since += dt; if (since > EVERY) { since = 0; look(); } for (const key in want) place[key] = lag(place[key], want[key], 1.4, dt); place.wind = wind.mean; place.gust = wind.gust; },
    forget() { place.known = false; since = 9; },
  };
}
