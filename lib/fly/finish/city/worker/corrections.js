// Where the map says something that is not there: the most that may be drawn, in metres.
const CORRECTIONS = [
  { lat: 40.71213, lon: -74.01105, radiusM: 45, maxM: 20 }, // 2 World Trade Center: only its podium has been built
];

/** Applied to the admitted footprints, so the detailed ring and the far ring agree. */
export function correctMap(items, { z, x, y, extent, tileSpan, k }) {
  const n = 2 ** z, unit = extent / (tileSpan / k);
  for (const c of CORRECTIONS) {
    const px = ((c.lon + 180) / 360 * n - x) * extent;
    const py = ((1 - Math.asinh(Math.tan(c.lat * Math.PI / 180)) / Math.PI) / 2 * n - y) * extent;
    if (px < 0 || py < 0 || px >= extent || py >= extent) continue;
    for (const item of items) {
      const ring = item.polys[0].outer;
      const cx = ring.reduce((s, p) => s + p.x, 0) / ring.length, cy = ring.reduce((s, p) => s + p.y, 0) / ring.length;
      if (Math.hypot(cx - px, cy - py) < c.radiusM * unit && item.rawH > c.maxM) item.rawH = c.maxM;
    }
  }
}
