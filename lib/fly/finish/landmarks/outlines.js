import { PLACES, SITES } from './sites.js';

/**
 * The mapped outlines a landmark replaces: its own tower, or the piers and towers of a bridge, which the building
 * worker would raise as office blocks in the river. Applied to the admitted footprints (admission.js), so the
 * detailed ring and the far ring agree. Pure, in workers.
 */
const R = 6378137, RAD = Math.PI / 180;
let us = false;
/** The sites of FINISH_US count as well. A worker reads no switch: every order of a page that has it on says so. */
export const withUS = () => { us = true; };
const counts = (site) => site.enabled !== false && (us || !site.us);
const onLine = (line, x, z) => {
  for (let i = 0; i + 1 < line.points.length; i++) {
    const [ax, az] = line.points[i], dx = line.points[i + 1][0] - ax, dz = line.points[i + 1][1] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - ax - t * dx, z - az - t * dz) < line.half) return true;
  }
  return false;
};
/** Does the landmark take over an outline whose centre lies `east`, `south` metres from its point? */
export const replaces = (site, east, south) => !!(site.drop?.some(([x, z, r]) => Math.hypot(east - x, south - z) < r) || (site.line && onLine(site.line, east, south)));

/** For whoever reads the map's buildings himself (homes/build.js): does a landmark take what has its middle at px, py, in units of the tile? Null where none is near. */
export function landmarkTakes(z, x, y, extent = 4096) {
  const size = (2 * Math.PI * R) / 2 ** z, x0 = x * size - Math.PI * R, z0 = y * size - Math.PI * R, near = [], reach = 3000;
  for (const site of SITES) {
    if (!counts(site) || !(site.drop || site.line)) continue;
    const k = 1 / Math.cos(site.lat * RAD), sx = (R * site.lon * RAD - x0) / k, sz = (-R * Math.asinh(Math.tan(site.lat * RAD)) - z0) / k, metre = size / k / extent;
    if (sx > -reach && sz > -reach && sx < size / k + reach && sz < size / k + reach) near.push((px, py) => replaces(site, px * metre - sx, py * metre - sz));
  }
  return near.length ? (px, py) => near.some((takes) => takes(px, py)) : null;
}

/** The same for whoever raises towers of his own by the map (homes/towers/which.js). Only with FINISH_US: before it a water tower stood inside the Statue of Liberty and a belfry inside El Castillo, thirteen such in eleven landmarks. */
export const takesTowers = (x, y) => (us ? landmarkTakes(14, x, y) : null);

export function dropOutlines(items, { z, x, y, extent }) {
  const n = 2 ** z, size = (2 * Math.PI * R) / n, x0 = x * size - Math.PI * R, z0 = y * size - Math.PI * R;
  for (const site of SITES) {
    if (!counts(site) || !(site.drop || site.line)) continue;
    const k = 1 / Math.cos(site.lat * RAD), sx = (R * site.lon * RAD - x0) / k, sz = (-R * Math.asinh(Math.tan(site.lat * RAD)) - z0) / k, reach = 3000;
    if (sx < -reach || sz < -reach || sx > size / k + reach || sz > size / k + reach) continue;
    const metre = size / k / extent;
    let kept = 0;
    for (const item of items) {
      const ring = item.polys[0].outer;
      let cx = 0, cy = 0;
      for (const p of ring) { cx += p.x / ring.length; cy += p.y / ring.length; }
      if (!replaces(site, cx * metre - sx, cy * metre - sz)) items[kept++] = item;
    }
    items.length = kept;
  }
}

/**
 * Piers and towers of all the bridges without a recipe. The map draws them as buildings, and a building is what the
 * worker would raise: a glass tower in the river. Returns a test for one outline of a tile: 0 a house, 1 a pier (its
 * deck brings its own), 2 a tower that stands over the road. Null where the tile has no bridge.
 */
/** Is a point of a tile on water? Its rings are read at the first question. */
function onWater(vt, extent) {
  let water = null;
  return (x, y) => {
    if (!water) {
      water = [];
      const layer = vt.layers.water;
      for (let i = 0; i < (layer?.length ?? 0); i++) { const f = layer.feature(i); if (f.type === 3 && f.properties.class !== 'swimming_pool') water.push(f.loadGeometry().map((r) => r.map((p) => [(p.x * extent) / layer.extent, (p.y * extent) / layer.extent]))); }
    }
    return water.some((rings) => { let inside = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside; return inside; });
  };
}
const HALF_M = { motorway: 13, trunk: 11, primary: 10, secondary: 8, tertiary: 7, minor: 6, rail: 7, transit: 7, busway: 7 }, BESIDE_M = 7;
export function bridgePiers(vt, extent, unitsPerMetre) {
  const roads = vt.layers.transportation, lines = [];
  for (let i = 0; i < (roads?.length ?? 0); i++) {
    const f = roads.feature(i), half = HALF_M[f.properties.class];
    if (f.type !== 2 || f.properties.brunnel !== 'bridge' || !half) continue;
    const s = extent / roads.extent;
    for (const line of f.loadGeometry()) for (let j = 0; j + 1 < line.length; j++) {
      const ax = line[j].x * s, ay = line[j].y * s, bx = line[j + 1].x * s, by = line[j + 1].y * s, reach = (half + BESIDE_M) * unitsPerMetre;
      lines.push({ ax, ay, bx, by, reach, big: half > 7, x0: Math.min(ax, bx) - reach, x1: Math.max(ax, bx) + reach, y0: Math.min(ay, by) - reach, y1: Math.max(ay, by) + reach });
    }
  }
  if (!lines.length) return null;
  const wet = onWater(vt, extent);
  return (x, y, heightM, areaM2) => {
    if (areaM2 > 2500) return 0;
    let near = Infinity, large = false;
    for (const l of lines) {
      if (x < l.x0 || x > l.x1 || y < l.y0 || y > l.y1) continue; // Tokyo has hundreds of these and thousands of houses
      const { ax, ay, bx, by, reach, big } = l;
      const dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(x - ax - t * dx, y - ay - t * dy) / reach;
      if (d < near) { near = d; large = big; }
    }
    if (near > 1) return 0;
    const tower = heightM > 30 && areaM2 > 25;
    if (wet(x, y)) return tower ? 2 : 1;
    return tower && large && near < 0.6 && heightM * heightM > 1.6 * areaM2 ? 2 : 0; // on land only what is slender and stands on the road's own line
  };
}
/** Houseboats, pontoons and museum ships are buildings to the map, houses of brick in the river: in the places marked for it nothing stands on water. */
function moored(z, x, y) {
  const n = 2 ** z, lon = ((x + 0.5) / n) * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n))) / RAD;
  return Object.values(PLACES).some((p) => p.moored && !p.off && Math.hypot((lon - p.lon) * Math.cos(lat * RAD), lat - p.lat) * 111195 < p.radiusM + 6000);
}
/** Applied to the admitted footprints, like dropOutlines. */
export function dropPiers(items, { vt, extent, tileSpan, k, z, x, y }) {
  if (!items.length) return;
  const units = extent / (tileSpan / k), piers = bridgePiers(vt, extent, units), wet = moored(z, x, y) ? onWater(vt, extent) : null;
  if (!piers && !wet) return;
  const test = (cx, cy, heightM, areaM2) => (wet && areaM2 < 5000 && wet(cx, cy)) || piers?.(cx, cy, heightM, areaM2);
  let kept = 0;
  for (const item of items) {
    const ring = item.polys[0].outer;
    let cx = 0, cy = 0;
    for (const p of ring) { cx += p.x / ring.length; cy += p.y / ring.length; }
    if (!test(cx, cy, item.rawH, item.area / 2 / (units * units))) items[kept++] = item;
  }
  items.length = kept;
}

// What every landmark keeps free of trees: strips from a to b with a radius, in scene coordinates. Discs of its own, and the ground under a bridge, whose deck comes down to the crowns at its ends.
const CLEAR = SITES.filter((s) => s.enabled !== false).flatMap((site) => {
  const k = 1 / Math.cos(site.lat * RAD), cx = R * site.lon * RAD, cz = -R * Math.asinh(Math.tan(site.lat * RAD)), at = ([ax, az], [bx, bz], r) => ({ ax: cx + ax * k, az: cz + az * k, dx: (bx - ax) * k, dz: (bz - az) * k, r: r * k, us: site.us });
  return [...(site.clear ?? site.drop ?? []).map(([x, z, r]) => at([x, z], [x, z], r)), ...(site.line?.points.slice(1).map((p, i) => at(site.line.points[i], p, site.line.half - 4)) ?? [])];
});
const away = ({ ax, az, dx, dz, r }, x, z) => { const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - t * dx, z - az - t * dz) - r; };
/** For the forest's worker: does a landmark stand at scene x, z? Null where none is near the tile (its middle and width). */
export function landmarkGround(x, z, span) {
  const near = CLEAR.filter((c) => (us || !c.us) && away(c, x, z) < span * Math.SQRT1_2);
  return near.length ? (px, pz) => near.some((c) => away(c, px, pz) < 0) : null;
}

/** The bridges with a recipe as capsules in scene coordinates, { ax, az, bx, bz, r }. */
export const BRIDGE_LINES = SITES.filter((s) => s.line && s.enabled !== false).flatMap((site) => {
  const k = 1 / Math.cos(site.lat * RAD), cx = R * site.lon * RAD, cz = -R * Math.asinh(Math.tan(site.lat * RAD)), { points, half, loose = [] } = site.line;
  return [...points.slice(1).map(([x, z], i) => ({ ax: cx + points[i][0] * k, az: cz + points[i][1] * k, bx: cx + x * k, bz: cz + z * k, r: half * k, k, on: i === points.length - 2 ? site.line.on ?? 0 : 0 })),
    ...loose.map(([x, z, r]) => ({ ax: cx + x * k, az: cz + z * k, bx: cx + x * k, bz: cz + z * k, r: r * k, k, loose: true }))];
});
/** Names of old models that stand no more, for lists that still carry them. */
export const REPLACED = new Set(SITES.filter((s) => s.enabled !== false && !s.us).flatMap((s) => s.poi ?? []));
/** And those that go with FINISH_US. */
export const REPLACED_US = new Set(SITES.filter((s) => s.us).flatMap((s) => s.poi ?? []));

/** Stations along those bridges, [scene x, scene z, half width] one after another: their roads are not on the water. */
export function deckStations() {
  const out = [];
  for (const { ax, az, bx, bz, r, k, on, loose } of BRIDGE_LINES) {
    if (loose) continue;
    const long = Math.hypot(bx - ax, bz - az) / k, steps = Math.ceil((long + on) / 20), whole = 1 + on / long;
    for (let s = 0; s <= steps; s++) out.push(ax + ((bx - ax) * whole * s) / steps, az + ((bz - az) * whole * s) / steps, r);
  }
  return out;
}
