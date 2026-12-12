import { BufferAttribute } from 'three';
import { triangleBuckets } from './terrain-ground-query.js';
import { RIDGE_FLOW } from './fly-constants.js';

// Only a tile's visible geometry eases between resolutions. The authoritative
// DEM, airport surfaces, ground probes and collision buffers never move.
export const ridgeStats = { quads: 0, vertices: 0, skipped: 0, maxDeltaM: 0, peakMs: 0 };

// The parent is a decimated triangle mesh, not a bilinear height texture.
// Reuse the ground query's XY acceleration structure, including its rejection
// of vertical skirt faces. During a second split use the height actually on
// screen, even if the preceding blend has not finished yet.
export function parentSurface(geometry, mix = 0) {
  const position = geometry?.attributes?.position, index = geometry?.index;
  if (position?.itemSize !== 3 || !index?.count || position.count > RIDGE_FLOW.maxVertices) return null;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const pos = position.array, ids = index.array;
  const grid = triangleBuckets(geometry, pos, ids, index.count);
  const prior = mix > 0 && geometry.attributes.aRidgeOffset?.array;
  const height = i => pos[i+2] + (prior ? prior[i/3] * mix : 0);
  return (x,y) => {
    const cell = grid.cellOf(x,y);
    for (let k = grid.starts[cell]; k < grid.starts[cell+1]; k++) {
      const at = grid.items[k]*3;
      const a = ids[at]*3, b = ids[at+1]*3, c = ids[at+2]*3;
      const ax = pos[a]-pos[c], ay = pos[a+1]-pos[c+1];
      const bx = pos[b]-pos[c], by = pos[b+1]-pos[c+1];
      const dx = x-pos[c], dy = y-pos[c+1], det = ax*by-ay*bx;
      const u = (dx*by-dy*bx)/det, v = (dy*ax-dx*ay)/det;
      if (u >= -1e-6 && v >= -1e-6 && u+v <= 1.000001) {
        return u*height(a) + v*height(b) + (1-u-v)*height(c);
      }
    }
    return NaN;
  };
}

export function ridgeOffsets(geometry, uv, sample) {
  const p = geometry.attributes.position.array, idx = geometry.index.array;
  const offsets = new Float32Array(p.length/3);
  // Three-tile appends two skirt vertices and six indices per boundary
  // edge. Move each vertical pair together so the skirt keeps its full depth.
  let end = idx.length, n = offsets.length;
  while (end >= 6 && idx[end-1] === n-2 && idx[end-3] === n-1 &&
         idx[end-5] === n-1 && idx[end-6] === idx[end-2] &&
         idx[end-6] < n-2 && idx[end-4] < n-2) {
    end -= 6;
    n -= 2;
  }
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const x = (p[i*3]+.5)*uv[0]+uv[2]-.5, y = (p[i*3+1]+.5)*uv[1]+uv[3]-.5;
    const delta = sample(x,y)-p[i*3+2];
    if (!Number.isFinite(delta)) return null;
    offsets[i] = delta;
    peak = Math.max(peak,Math.abs(delta));
  }
  for (let i = end; i < idx.length; i += 6) {
    offsets[idx[i+5]] = offsets[idx[i]];
    offsets[idx[i+1]] = offsets[idx[i+2]];
  }
  return { offsets, peak };
}

// Prepare all siblings before publishing any. One float per vertex, no
// per-frame geometry uploads, additional textures or additional draw calls.
export function prepareRidge(parent, children, rect) {
  if (parent.z < RIDGE_FLOW.minZoom || parent.z > RIDGE_FLOW.maxZoom) return false;
  let vertices = 0;
  for (const c of children) {
    const g = c.model?.geometry;
    if (!g?.index || g.attributes.position?.itemSize !== 3) return false;
    vertices += g.attributes.position.count;
  }
  if (vertices > RIDGE_FLOW.maxVertices) { ridgeStats.skipped++; return false; }
  const start = performance.now();
  const mix = parent.model.material[0]?.userData?.__lodFade?.ridge?.value || 0;
  const sample = parentSurface(parent.model.geometry, mix);
  if (!sample) return false;
  const staged = [];
  let peak = 0;
  for (const c of children) {
    const uv = rect([parent.z,parent.x,parent.y],[c.z,c.x,c.y]);
    const result = uv && ridgeOffsets(c.model.geometry,uv,sample);
    if (!result) { ridgeStats.skipped++; return false; }
    staged.push(result.offsets);
    peak = Math.max(peak, result.peak);
  }
  ridgeStats.peakMs = Math.max(ridgeStats.peakMs, performance.now()-start);
  if (peak < .25) return false;
  for (let i = 0; i < children.length; i++) {
    children[i].model.geometry.setAttribute('aRidgeOffset', new BufferAttribute(staged[i],1));
  }
  ridgeStats.quads++;
  ridgeStats.vertices += vertices;
  ridgeStats.maxDeltaM = Math.max(ridgeStats.maxDeltaM,peak);
  return true;
}
