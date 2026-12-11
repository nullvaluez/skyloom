/**
 * ONE WORLD GROUND: the terrain tile geometry loader (main thread).
 *
 * Registered with three-tile's LoaderFactory under GROUND_GRID_TYPE (the same
 * idiom as lib/fly/showcase-elevation.js). The DEM source keeps its object and
 * its zoom range; only its dataType points here, so three-tile's tree, LOD and
 * tile lifecycle are unchanged and every tile it loads is built by the world
 * worker ('ground-grid', lib/fly/world/handlers/ground.js) as a regular grid
 * with border-continuous normals and skirts (lib/fly/ground/grid.js).
 *
 * Main-thread work: wrapping the transferred arrays in a TileGeometry, run as
 * a world scheduler task (worldScheduler().post) so a tile's GPU upload bytes
 * are paced by the one pipeline allowance. No private queue, no private budget.
 *
 * The geometry carries `userData.owGround = { z, x, y, cells, level, heights }`
 * (heights with their one-vertex border; lib/fly/ground/grid.js layout) and
 * `userData.surfaceMinZ` (read by the airfield ground and the operations
 * terrain code, as for the previous loader).
 */
import { BufferAttribute } from 'three';
import { LoaderFactory, TileGeometry, TileGeometryLoader } from '../vendor/three-tile/index.js';
import { worldScheduler } from '../world/world-pump.js';
import { worldPreset } from '../world/preset.js';
import { GROUND, gridCellsFor } from './config.js';
import { tileWidthM } from './grid.js';
import { fineOverlaps } from './fine.js';
// The showcase pack's coverage (the same import as lib/fly/showcase-elevation.js).
import fineCoverage from '../../../public/regions/yosemite-v1/manifest.json' with { type: 'json' };

export const GROUND_GRID_TYPE = 'ow-ground-grid-v1';

export const groundGridStats = { requested: 0, built: 0, flat: 0, failed: 0, fine: 0, vertices: 0, triangles: 0, bytes: 0 };

// The finer regional elevation pack the grid blends in where it covers a tile
// (set by the mount from what the previous world would have streamed there).
let fineSource = null;

/** { root, size } or null. The height sampler takes the same object (height.js). */
export function setGroundFine(next) {
  fineSource = next && next.root && next.size ? { root: next.root, size: next.size, bounds: fineCoverage.bounds } : null;
}

/** The fine pack payload for tile z/x/y, or null when none covers it. */
export function groundFineFor(z, x, y) {
  if (!fineSource || !fineOverlaps(fineSource.bounds, z, x, y)) return null;
  return { root: fineSource.root, size: fineSource.size };
}

/** Grid cells for a tile at zoom z on the latched preset row (config defaults otherwise). */
export function groundCellsFor(z) {
  const row = worldPreset()?.ground;
  if (!row) return gridCellsFor(z);
  return z >= GROUND.grid.nearZ ? row.gridNear : row.gridFar;
}

function geometryFrom(res) {
  const g = new TileGeometry();
  g.setIndex(new BufferAttribute(res.index, 1));
  g.setAttribute('position', new BufferAttribute(res.position, 3));
  g.setAttribute('normal', new BufferAttribute(res.normal, 3));
  g.setAttribute('uv', new BufferAttribute(res.uv, 2));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  g.userData.surfaceMinZ = res.surfaceMinZ;
  g.userData.owGround = { z: res.z, x: res.x, y: res.y, cells: res.cells, level: res.level, fine: !!res.fine, heights: res.heights, skirtM: res.skirtM, nmap: res.nmap ?? null };
  return g;
}

class GroundGridLoader extends TileGeometryLoader {
  constructor() {
    super();
    this.dataType = GROUND_GRID_TYPE;
    this.info.description = 'ONE WORLD ground grid';
  }

  async load(params) {
    const { z, y } = params;
    const n = 2 ** z;
    const x = ((params.x % n) + n) % n;
    const s = worldScheduler();
    if (!s) return new TileGeometry();
    const key = `ground/grid/${z}/${x}/${y}`;
    // Priority law of the world pipeline is metres from the camera. A terrain
    // tile is chosen by the LOD so that its width tracks its distance, so the
    // width is the distance proxy available inside the loader.
    const priority = tileWidthM(z, y);
    const cells = groundCellsFor(z);
    groundGridStats.requested++;
    const res = await s.request(
      key,
      'ground-grid',
      { z, x, y, cells, dem: { url: GROUND.dem.url, cacheName: GROUND.dem.cacheName, timeoutMs: GROUND.dem.timeoutMs }, fine: groundFineFor(z, x, y) },
      { priority, meta: { stream: 'ground', z, x, y } },
    );
    if (!res || !res.position) {
      groundGridStats.failed++;
      // Transport failure or no DEM at any level: a failed load (three-tile
      // retries with back-off), never a flat plane over real terrain.
      throw new Error(`ground-grid ${key}: no elevation`);
    }
    const bytes = res.position.byteLength + res.normal.byteLength + res.uv.byteLength + res.index.byteLength + (res.nmap?.data.byteLength ?? 0);
    // A unique task key: a second load of the same tile (a reload, the relief
    // probe) must not replace this one's waiting task and strand its promise.
    const geometry = await new Promise((resolve) => {
      s.post(`${key}#${++attachSerial}`, {
        kind: 'ground-grid-attach',
        priority,
        estMs: 0.15,
        bytes,
        meta: { stream: 'ground', z, x, y },
        run: (budget) => {
          const g = geometryFrom(res);
          budget.spend(bytes);
          resolve(g);
        },
      });
    });
    groundGridStats.built++;
    if (res.level === -1) groundGridStats.flat++;
    if (res.fine) groundGridStats.fine++;
    groundGridStats.vertices += res.position.length / 3;
    groundGridStats.triangles += res.index.length / 3;
    groundGridStats.bytes += bytes;
    LoaderFactory.manager.parseEnd(geometry);
    return geometry;
  }
}

let registered = false;
let attachSerial = 0;

/** Register the loader (idempotent) and return its dataType. */
export function registerGroundGrid() {
  if (!registered) {
    LoaderFactory.registerGeometryLoader(new GroundGridLoader());
    registered = true;
  }
  return GROUND_GRID_TYPE;
}
