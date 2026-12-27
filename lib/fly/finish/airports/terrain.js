import { BufferAttribute } from 'three';
import { isTerrainPreview } from '../../critical-terrain-prewarm.mjs';
import { airportRegistryRevision } from '../../operations-airports.js';
import { noteTileGround } from '../../terrain-ground-query.js';
import { gradeAt } from './grade.js';
import { LEVEL_ON } from './seams.js';

/**
 * Terrain tiles on an airport stand on the field's own height (grade.js). three-tile draws flat land with a few huge
 * triangles, so such a tile gets a regular grid of points instead, skirts included. Called for every tile that loads
 * and for the loaded ones when a field arrives.
 */
const at = { h: 0, w: 0 }, UNDER = 0.04; // m that the land lies under the paving drawn on it: the two are not cut into the same triangles, and in a low sun the land threw its shadow through the concrete, seen as black rock with white flakes from the lounge
export const over = (f, x0, z0, x1, z1) => { const g = f.grade; return x1 > f.x0 + g.x0 * f.k && x0 < f.x0 + (g.x0 + g.nx * g.step) * f.k && z1 > f.z0 + g.z0 * f.k && z0 < f.z0 + (g.z0 + g.nz * g.step) * f.k; };

/** The ground tiles under a field: their own meshes only. They are levelled one a frame, and what borrows a tile's shape may be gone by then. */
export function tilesUnder(engine, f) {
  const out = [];
  engine.object.traverse((m) => {
    if (!m.isMesh || m.geometry?.type !== 'TileGeometry' || isTerrainPreview(m)) return;
    m.updateWorldMatrix(true, false);
    const e = m.matrixWorld.elements, h = Math.abs(e[0]) / 2, v = Math.abs(e[6]) / 2 + Math.abs(e[2]) / 2, x = e[12] + engine._anchor.x, z = e[14] + engine._anchor.z;
    if (over(f, x - h, z - v, x + h, z + v)) out.push(m);
  });
  return out;
}

export function gradeTile(mesh, engine, fields) {
  const g = mesh.geometry, p = g?.attributes?.position;
  if (!mesh.isMesh || isTerrainPreview(mesh) || !p || g.type !== 'TileGeometry' || !g.index) return false;
  mesh.updateWorldMatrix(true, false);
  // Only while it hangs in the map. The preview of a tile (critical-terrain-prewarm.mjs) shares its shape: taken off between two frames it had no place
  // any more, every point of it stood at the world's anchor and got the airport's height on top of its own, and with it the tile: a block of land 250 m high.
  if (Math.abs(mesh.matrixWorld.elements[9]) < 0.5) return false;
  const e = mesh.matrixWorld.elements, a = engine._anchor, half = Math.abs(e[0]) / 2 + Math.abs(e[4]) / 2, deep = Math.abs(e[2]) / 2 + Math.abs(e[6]) / 2, cx = e[12] + a.x, cz = e[14] + a.z;
  const mine = fields.filter((f) => over(f, cx - half, cz - deep, cx + half, cz + deep)), key = mine.map((f) => f.ident).join();
  if (!mine.length || g.userData.airports === key) return false;

  // The drawn heights at the points of a grid: the highest of the old triangles over each.
  // The small ones near a runway are many and come one after the other: the field's own heights lie 14 m apart.
  const n = half > 2600 ? 65 : half > 700 ? 81 : half > 400 ? 65 : 33, pos = p.array, ids = g.index.array, h = new Float32Array(n * n).fill(NaN), level = new Float32Array(n * n), uv = g.attributes.uv.array;
  let low = Infinity, top = Infinity, u0 = 0, u1 = 1, v0 = 0, v1 = 1, ma = Infinity, mb = Infinity;
  for (let i = 0; i < p.count; i++) { const x = pos[i * 3], y = pos[i * 3 + 1]; low = Math.min(low, pos[i * 3 + 2]); const d = Math.hypot(x + 0.5, y + 0.5), q = Math.hypot(x - 0.5, y - 0.5); if (d < ma) { ma = d; u0 = uv[i * 2]; v0 = uv[i * 2 + 1]; } if (q < mb) { mb = q; u1 = uv[i * 2]; v1 = uv[i * 2 + 1]; } }
  if (ma > 0.01 || mb > 0.01) return false; // not a whole tile
  for (let t = 0; t < ids.length; t += 3) {
    const A = ids[t] * 3, B = ids[t + 1] * 3, C = ids[t + 2] * 3, ax = pos[A], ay = pos[A + 1], bx = pos[B], by = pos[B + 1], gx = pos[C], gy = pos[C + 1], det = (by - gy) * (ax - gx) + (gx - bx) * (ay - gy);
    if (Math.abs(det) < 1e-12) continue; // a skirt
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, gx) + 0.5) * (n - 1) - 1e-6)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx, gx) + 0.5) * (n - 1) + 1e-6)), j0 = Math.max(0, Math.ceil((Math.min(ay, by, gy) + 0.5) * (n - 1) - 1e-6)), j1 = Math.min(n - 1, Math.floor((Math.max(ay, by, gy) + 0.5) * (n - 1) + 1e-6));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i / (n - 1) - 0.5, y = j / (n - 1) - 0.5, r = ((by - gy) * (x - gx) + (gx - bx) * (y - gy)) / det, s = ((gy - ay) * (x - gx) + (ax - gx) * (y - gy)) / det;
      if (r < -1e-5 || s < -1e-5 || r + s > 1.00001) continue;
      h[j * n + i] = r * pos[A + 2] + s * pos[B + 2] + (1 - r - s) * pos[C + 2];
    }
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = i / (n - 1) - 0.5, y = j / (n - 1) - 0.5;
    if (!(h[k] === h[k])) h[k] = i ? h[k - 1] : j ? h[k - n] : 0;
    const raw = e[1] * x + e[5] * y + e[9] * h[k] + e[13] + a.y, X = e[0] * x + e[4] * y + e[12] + a.x, Z = e[2] * x + e[6] * y + e[14] + a.z;
    for (const f of mine) if (gradeAt(f.grade, (X - f.x0) / f.k, (Z - f.z0) / f.k, at) && at.w > 0) { h[k] += ((at.h - UNDER - raw) * at.w) / (e[9] || 1); if (LEVEL_ON) level[k] = Math.max(0, at.w * 10 - 9); break; }
    top = Math.min(top, h[k]);
  }
  const rim = 4 * (n - 1), count = n * n + rim, P = new Float32Array(count * 3), N = new Float32Array(count * 3), U = new Float32Array(count * 2), I = new Uint32Array((n - 1) * (n - 1) * 6 + rim * 12), drop = Math.max(20, top - low);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, at_ = (q, r) => h[Math.min(n - 1, Math.max(0, r)) * n + Math.min(n - 1, Math.max(0, q))], sx = ((at_(i + 1, j) - at_(i - 1, j)) * (n - 1)) / (i && i < n - 1 ? 2 : 1), sy = ((at_(i, j + 1) - at_(i, j - 1)) * (n - 1)) / (j && j < n - 1 ? 2 : 1), l = Math.hypot(sx, sy, 1) * (1 + level[k]); // half as long under a sheet: LEVEL in seams.js
    P[k * 3] = i / (n - 1) - 0.5; P[k * 3 + 1] = j / (n - 1) - 0.5; P[k * 3 + 2] = h[k];
    N[k * 3] = -sx / l; N[k * 3 + 1] = -sy / l; N[k * 3 + 2] = 1 / l;
    U[k * 2] = u0 + ((u1 - u0) * i) / (n - 1); U[k * 2 + 1] = v0 + ((v1 - v0) * j) / (n - 1);
  }
  let q = 0, c = n * n;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const k = j * n + i; I[q++] = k; I[q++] = k + 1; I[q++] = k + n + 1; I[q++] = k; I[q++] = k + n + 1; I[q++] = k + n; }
  const edge = []; // once round the tile
  for (let i = 0; i < n - 1; i++) edge.push(i); for (let j = 0; j < n - 1; j++) edge.push(j * n + n - 1); for (let i = n - 1; i > 0; i--) edge.push((n - 1) * n + i); for (let j = n - 1; j > 0; j--) edge.push(j * n);
  edge.forEach((k, i) => {
    for (let r = 0; r < 3; r++) { P[(c + i) * 3 + r] = P[k * 3 + r] - (r === 2 ? drop : 0); N[(c + i) * 3 + r] = N[k * 3 + r]; }
    U[(c + i) * 2] = U[k * 2]; U[(c + i) * 2 + 1] = U[k * 2 + 1];
    const k2 = edge[(i + 1) % rim], d = c + i, d2 = c + ((i + 1) % rim);
    for (const v of [k, d, d2, k, d2, k2, k, d2, d, k, k2, d2]) I[q++] = v;
  });
  g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('normal', new BufferAttribute(N, 3)); g.setAttribute('uv', new BufferAttribute(U, 2)); g.setIndex(new BufferAttribute(I, 1));
  delete g.userData.operationsOriginal;
  Object.assign(g.userData, { airports: key, operationsRevision: airportRegistryRevision(), surfaceMinZ: top });
  g.computeBoundingBox(); g.computeBoundingSphere();
  for (let t = mesh.parent; t?.isTile; t = t.parent) t._maxZ = Math.max(t._maxZ, g.boundingBox.max.z);
  if (g.boundingSphere.userData?.r24Bent) g.boundingSphere.userData.r24Bent = false;
  engine._bendSphereHandler?.({ tile: mesh });
  noteTileGround(mesh); // between three airports every levelled tile had all houses, towers and roads of the town ask for their ground again
  return true;
}
