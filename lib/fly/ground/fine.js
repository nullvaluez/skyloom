/**
 * ONE WORLD GROUND: a finer regional elevation source blended into the grid
 * (worker-safe, pure but for the fetch it is handed).
 *
 * Where a showcase elevation pack exists (public/regions/<id>/manifest.json,
 * the USGS 3DEP pack the legacy showcase loader uses: lib/fly/showcase-elevation.js),
 * the ground grid takes its heights from it, with the SAME lattice law (the grid
 * vertices do not move) and the same feather to the world DEM at the pack edge
 * (showcase-elevation-core.js elevationBlendWeight over manifest.edgeBlendM).
 * The height sampler (height.js) reads the same blend, so a building or a tree
 * placed in a worker sits on the drawn ground.
 */
import { elevationBlendWeight, elevationOverlap, elevationTileBounds, sampleElevation } from '../showcase-elevation-core.js';

const fields = new Map();

/**
 * Load a pack variant once per worker: { root, size } -> Promise<field | null>.
 * field = { width, height, bounds, data: Uint16Array, edgeM }.
 * A failure resolves null (the grid then uses the world DEM alone) and is retried
 * on the next request.
 */
export function loadFineField({ root, size }, fetchImpl = fetch) {
  const key = `${root}|${size}`;
  let p = fields.get(key);
  if (p) return p;
  p = (async () => {
    const r = await fetchImpl(`${root}/manifest.json`);
    if (!r.ok) throw new Error(`fine manifest ${r.status}`);
    const manifest = await r.json();
    const v = manifest.variants?.[size];
    if (!v) throw new Error(`fine variant ${size} missing`);
    const b = await fetchImpl(`${root}/${v.file}`);
    if (!b.ok) throw new Error(`fine raster ${b.status}`);
    const buf = await b.arrayBuffer();
    if (buf.byteLength !== v.bytes) throw new Error('fine raster truncated');
    return { width: v.width, height: v.height, bounds: manifest.bounds, data: new Uint16Array(buf), edgeM: manifest.edgeBlendM ?? 1200 };
  })().catch((e) => {
    fields.delete(key);
    fineStats.failed++;
    fineStats.lastError = String(e?.message ?? e);
    return null;
  });
  fields.set(key, p);
  return p;
}

export const fineStats = { blended: 0, failed: 0, lastError: null };

/** Does tile z/x/y overlap the pack's bounds (EPSG:3857 metres)? */
export function fineOverlaps(bounds, z, x, y) {
  return !!bounds && elevationOverlap(elevationTileBounds(x, y, z), bounds);
}

/**
 * Blend the pack into a grid's heights in place. `h` is gridHeights' (N+3)^2
 * array with its one-vertex border (row-major from the north-west), so the
 * border (the normals' neighbours) is blended by the same law as the interior.
 */
export function blendFineHeights(field, z, x, y, cells, h) {
  if (!field || !fineOverlaps(field.bounds, z, x, y)) return false;
  const [mx0, , mx1, my1] = elevationTileBounds(x, y, z);
  const span = mx1 - mx0;
  const w = cells + 3;
  let n = 0;
  for (let j = -1; j <= cells + 1; j++) {
    const my = my1 - (j / cells) * span;
    for (let i = -1; i <= cells + 1; i++) {
      const mx = mx0 + (i / cells) * span;
      const s = sampleElevation(field, mx, my);
      if (s == null) continue;
      const k = elevationBlendWeight(field.bounds, mx, my, field.edgeM);
      if (k <= 0) continue;
      const idx = (j + 1) * w + (i + 1);
      h[idx] += (s - h[idx]) * k;
      n++;
    }
  }
  if (n) fineStats.blended++;
  return n > 0;
}
