/**
 * ONE WORLD GROUND: the regular grid a terrain tile is drawn with (worker-safe, pure).
 *
 * Port of the reference's build_tile geometry (fableflight src/sources.rs
 * 1252-1409): a regular (N+1) x (N+1) vertex grid per tile with a one-cell
 * border taken from the neighbouring DEM tiles, so the central-difference
 * normals are continuous across tile edges, and a skirt that drops
 * max(4 m, 4 % of the tile width) along the four edges.
 *
 * Coordinates are three-tile's tile-local frame (lib/fly/vendor/three-tile,
 * TileGeometry): x in [-0.5, 0.5] west to east, y in [-0.5, 0.5] south to north,
 * z = height in metres; uv = (x + 0.5, y + 0.5). The tile's own transform scales
 * x and y to world units and leaves z alone, so the per-vertex normal is the
 * height gradient in THESE units, normalised here; three's normal matrix (the
 * inverse transpose of that scale) turns it into the true world normal.
 */
import { GROUND, gridCellsFor } from './config.js';
import { DEM_SPAN, demLevelFor, demWindow } from './dem.js';
import { blendFineHeights } from './fine.js';

const EARTH_CIRC = 40075016.68557849;

/** Tile width in true metres at the tile's centre latitude. */
export function tileWidthM(z, y) {
  const n = 2 ** z;
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)));
  return (EARTH_CIRC / n) * Math.cos(lat);
}

/** The terrain tile's window on the DEM lattice of level L. */
function latticeWindow(z, x, y, L) {
  const span = DEM_SPAN / 2 ** (z - L); // lattice samples across the tile
  return { gx0: x * span, gy0: y * span, span };
}

/**
 * Heights of the tile's grid with a one-vertex border: (N+3)^2 floats, row-major
 * from the north-west, index (j + 1) * (N + 3) + (i + 1) for vertex (i, j),
 * i, j in [-1, N + 1]. Resolves null when the DEM has no data at any level.
 * `fine` (a loaded regional pack, lib/fly/ground/fine.js) is blended in where it
 * covers the tile, at the same vertices; `fine: true` in the result says so.
 */
export async function gridHeights(store, z, x, y, cells = gridCellsFor(z), fine = null) {
  if (z < GROUND.grid.minZ) return { cells, level: -1, h: new Float32Array((cells + 3) ** 2) };
  for (let L = demLevelFor(z, cells); L >= GROUND.dem.minZ; L--) {
    const { gx0, gy0, span } = latticeWindow(z, x, y, L);
    const step = span / cells;
    const win = await demWindow(store, L, gx0 - step, gy0 - step, gx0 + span + step, gy0 + span + step);
    if (!win) continue;
    const w = cells + 3;
    const h = new Float32Array(w * w);
    for (let j = -1; j <= cells + 1; j++) {
      for (let i = -1; i <= cells + 1; i++) h[(j + 1) * w + (i + 1)] = win.sample(gx0 + i * step, gy0 + j * step);
    }
    const blended = fine ? blendFineHeights(fine, z, x, y, cells, h) : false;
    return { cells, level: L, h, fine: blended };
  }
  return null;
}

/**
 * The tile's vertex and index arrays from gridHeights().
 * Returns { position: Float32Array(3V), normal: Float32Array(3V), uv: Float32Array(2V),
 *           index: Uint16Array, surfaceMinZ, surfaceMaxZ, vertices, triangles, skirtM }.
 */
export function buildGridGeometry(grid, z, y) {
  const N = grid.cells, w = N + 3, H = grid.h;
  const GV = N + 1;
  const skirtM = Math.max(GROUND.grid.skirtMinM, GROUND.grid.skirtK * tileWidthM(z, y));
  const V = GV * GV + 4 * N;
  const position = new Float32Array(V * 3);
  const normal = new Float32Array(V * 3);
  const uv = new Float32Array(V * 2);
  const hAt = (i, j) => H[(j + 1) * w + (i + 1)];
  let minZ = Infinity, maxZ = -Infinity;
  const k = N / 2; // central difference over two cells of 1/N local units each
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const v = j * GV + i;
      const hz = hAt(i, j);
      position[v * 3] = i / N - 0.5;
      position[v * 3 + 1] = 0.5 - j / N;
      position[v * 3 + 2] = hz;
      if (hz < minZ) minZ = hz;
      if (hz > maxZ) maxZ = hz;
      // dh/dx (east) and dh/dy (north) in tile-local units.
      const hx = (hAt(i + 1, j) - hAt(i - 1, j)) * k;
      const hy = (hAt(i, j - 1) - hAt(i, j + 1)) * k;
      const len = Math.hypot(hx, hy, 1);
      normal[v * 3] = -hx / len;
      normal[v * 3 + 1] = -hy / len;
      normal[v * 3 + 2] = 1 / len;
      uv[v * 2] = i / N;
      uv[v * 2 + 1] = 1 - j / N;
    }
  }
  // Skirts: one dropped copy of every edge vertex, in counter-clockwise boundary order.
  const ring = boundaryRing(N);
  const base = GV * GV;
  for (let r = 0; r < ring.length; r++) {
    const s = ring[r], d = base + r;
    position[d * 3] = position[s * 3];
    position[d * 3 + 1] = position[s * 3 + 1];
    position[d * 3 + 2] = position[s * 3 + 2] - skirtM;
    normal[d * 3] = normal[s * 3];
    normal[d * 3 + 1] = normal[s * 3 + 1];
    normal[d * 3 + 2] = normal[s * 3 + 2];
    uv[d * 2] = uv[s * 2];
    uv[d * 2 + 1] = uv[s * 2 + 1];
  }
  return {
    position, normal, uv, index: gridIndex(N),
    surfaceMinZ: minZ, surfaceMaxZ: maxZ, vertices: V, triangles: 2 * N * N + 2 * ring.length, skirtM,
  };
}

/**
 * The tile's shading normal map: the DEM at the tile's own level (and the fine
 * pack where it covers the tile), (res + 1)^2 vertex-registered normals in world
 * units (east and north components; up is reconstructed), RG8 with square-root
 * companding (gentle slopes keep their precision), rows south-first like the
 * mask. Null without DEM data.
 */
export async function gridNormalMap(store, z, x, y, res, fine = null) {
  const g = await gridHeights(store, z, x, y, res, fine);
  if (!g) return null;
  const w = res + 3, H = g.h;
  const cell = EARTH_CIRC / 2 ** z / res; // world units (mercator metres) per cell
  const out = new Uint8Array((res + 1) * (res + 1) * 2);
  const enc = (v) => Math.max(0, Math.min(255, Math.round((Math.sign(v) * Math.sqrt(Math.abs(v)) * 0.5 + 0.5) * 255)));
  for (let j = 0; j <= res; j++) {
    for (let i = 0; i <= res; i++) {
      const hx = (H[(j + 1) * w + (i + 2)] - H[(j + 1) * w + i]) / (2 * cell);
      const hy = (H[j * w + (i + 1)] - H[(j + 2) * w + (i + 1)]) / (2 * cell);
      const l = Math.hypot(hx, hy, 1);
      const o = ((res - j) * (res + 1) + i) * 2;
      out[o] = enc(-hx / l);
      out[o + 1] = enc(-hy / l);
    }
  }
  return { res, level: g.level, data: out };
}

/** Edge vertex indices in counter-clockwise order (seen from above), each once. */
function boundaryRing(N) {
  const GV = N + 1, out = [];
  for (let i = 0; i < N; i++) out.push(N * GV + i); // south edge, west -> east
  for (let j = N; j > 0; j--) out.push(j * GV + N); // east edge, south -> north
  for (let i = N; i > 0; i--) out.push(i); // north edge, east -> west
  for (let j = 0; j < N; j++) out.push(j * GV); // west edge, north -> south
  return out;
}

const INDEX_CACHE = new Map();

/** The index buffer for an N-cell grid plus its skirt (copied per call: the caller owns it). */
export function gridIndex(N) {
  let t = INDEX_CACHE.get(N);
  if (!t) {
    const GV = N + 1, ring = boundaryRing(N), base = GV * GV;
    t = new Uint16Array(6 * N * N + 6 * ring.length);
    let o = 0;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = j * GV + i, b = a + 1, c = a + GV, d = c + 1;
        t[o++] = a; t[o++] = c; t[o++] = b;
        t[o++] = b; t[o++] = c; t[o++] = d;
      }
    }
    // Ring edge p -> q (counter-clockwise): faces (q, p, q') and (p, p', q') face outward.
    for (let r = 0; r < ring.length; r++) {
      const p = ring[r], q = ring[(r + 1) % ring.length];
      const ps = base + r, qs = base + ((r + 1) % ring.length);
      t[o++] = q; t[o++] = p; t[o++] = qs;
      t[o++] = p; t[o++] = ps; t[o++] = qs;
    }
    INDEX_CACHE.set(N, t);
  }
  return t.slice();
}

/**
 * Height on the drawn surface at tile fraction (u east, v south, both 0..1):
 * the grid's own triangles (split along the north-east to south-west diagonal,
 * as gridIndex draws them), so a point placed with it sits on the drawn ground.
 */
export function gridHeightAt(grid, u, v) {
  const N = grid.cells, w = N + 3, H = grid.h;
  const x = Math.max(0, Math.min(N, u * N)), y = Math.max(0, Math.min(N, v * N));
  let i = Math.floor(x), j = Math.floor(y);
  if (i >= N) i = N - 1;
  if (j >= N) j = N - 1;
  const fu = x - i, fv = y - j;
  const a = H[(j + 1) * w + i + 1], b = H[(j + 1) * w + i + 2], c = H[(j + 2) * w + i + 1], d = H[(j + 2) * w + i + 2];
  return fu + fv <= 1 ? a + (b - a) * fu + (c - a) * fv : d + (c - d) * (1 - fu) + (b - d) * (1 - fv);
}
