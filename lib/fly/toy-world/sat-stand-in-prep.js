/** Resumable REACH assembly. Each step has at most BATCH buildings; the
 * engine grants a frame deadline and publishes only the completed result.
 * The synchronous helpers remain the byte-equivalence oracle for this path.
 */
import { NEIGHBORHOODS_ON, neighborhoodPolicy } from '../scenic-flags.js';
import { drapeStandIns } from './sat-stand-ins';
import { applyPhoto } from './sat-stand-in-photo-core';
import { HALL_BIT } from '../finish/homes/hall-kinds.js';
import { hallShare } from '../finish/homes/hall-cover.js';

const BATCH = 128;
const TAU = Math.PI * 2;
const quantize = (v, scale) => Math.max(0, Math.min(65535, Math.round((v / scale) * 65535)));

export function createStandInPreparation(parts, grid, gridN, gspan, photo = null, slot = -1, radiusPx = 1, trackBounds = false, trackHalls = false) {
  const job = { stage: 'allocate', bytes: 0, result: null, done: false, steps: 0 };
  job.iterator = prepare(job, parts, grid, gridN, gspan, photo, slot, radiusPx, trackBounds, trackHalls);
  return job;
}

function* prepare(job, parts, grid, gridN, gspan, photo, slot, radiusPx, trackBounds, trackHalls) {
  let n = 0;
  for (const p of parts) n += p.si.n;
  const m = { n, maxH: 0 };
  // Allocation is separate from each scan so a dense group's buffers cannot
  // all be zeroed in the same step before the deadline is consulted again.
  for (const [name, Type, count] of [
    ['ax', Float32Array, n], ['az', Float32Array, n],
    ['dim', Uint16Array, n * 4], ['wall', Uint8Array, n * 4],
    ['roof', Uint8Array, n * 4], ['gnd', Uint8Array, n * 4], ['size', Float32Array, n],
  ]) {
    m[name] = new Type(count); job.bytes += m[name].byteLength; yield;
  }
  const head = new Int32Array(parts.length);
  if (parts.some(p => p.si.bottom)) {
    m.bottom = new Uint16Array(n);
    job.bytes += m.bottom.byteLength;
    yield;
  }
  job.bytes += head.byteLength;
  job.stage = 'merge';
  for (let start = 0; start < n; start += BATCH) {
    const end = Math.min(n, start + BATCH);
    for (let o = start; o < end; o++) {
      // The original k-way merge's strict > comparison preserves part order
      // on equal size keys. Quantization and Float32 writes keep their order.
      let best = -1, bestS = -Infinity;
      for (let j = 0; j < parts.length; j++) {
        const h = head[j];
        if (h < parts[j].si.n && parts[j].si.size[h] > bestS) { bestS = parts[j].si.size[h]; best = j; }
      }
      const part = parts[best], si = part.si, i = head[best]++;
      if (si.parentOffsets?.[i]) (m.parent ??= new Map()).set(o,o-si.parentOffsets[i]);
      m.ax[o] = si.pos[i * 2] + part.dx;
      m.az[o] = si.pos[i * 2 + 1] + part.dz;
      const yaw = ((si.dim[i * 4 + 3] % TAU) + TAU) % TAU;
      m.dim[o * 4] = quantize(si.dim[i * 4], 1000);
      m.dim[o * 4 + 1] = quantize(si.dim[i * 4 + 1], 1000);
      m.dim[o * 4 + 2] = quantize(si.dim[i * 4 + 2], 1000);
      m.dim[o * 4 + 3] = quantize(yaw, TAU);
      if (si.dim[i * 4 + 2] > m.maxH) m.maxH = si.dim[i * 4 + 2];
      for (let c = 0; c < 4; c++) {
        m.wall[o * 4 + c] = si.col[i * 8 + c];
        m.roof[o * 4 + c] = si.col[i * 8 + 4 + c];
        m.gnd[o * 4 + c] = si.gnd ? si.gnd[i * 4 + c] : m.roof[o * 4 + c];
      }
      m.size[o] = si.size[i];
      if (m.bottom) m.bottom[o] = si.bottom?.[i] ?? 0;
    }
    yield;
  }
  if (photo) {
    job.stage = 'photo';
    for (let start = 0; start < n; start += BATCH) {
      const end = Math.min(n, start + BATCH);
      applyPhoto(photo, m.ax.subarray(start, end), m.az.subarray(start, end), end - start,
        gspan, m.gnd.subarray(start * 4, end * 4), slot, radiusPx);
      yield;
    }
  }
  job.stage = 'drape';
  const baseY = new Float32Array(n);
  job.bytes += baseY.byteLength; yield;
  for (let start = 0; start < n; start += BATCH) {
    const end = Math.min(n, start + BATCH);
    drapeStandIns({ n: end - start, ax: m.ax.subarray(start, end), az: m.az.subarray(start, end) },
      grid, gridN, gspan, baseY.subarray(start, end));
    if (m.parent) for (let i=start;i<end;i++) {
      const parent = m.parent.get(i);
      if (parent !== undefined) baseY[i] = baseY[parent];
    }
    yield;
  }
  job.stage = 'geometry';
  const anchor = new Float32Array(n * 2); job.bytes += anchor.byteLength; yield;
  const hx = new Float32Array(n); job.bytes += hx.byteLength; yield;
  const gz = new Uint8Array(n); job.bytes += gz.byteLength; yield;
  // Partition actual anchors, including buffered cross-tile footprints.
  // Each rectangle costs 16 bytes on the CPU. No new geometry attributes.
  const side = NEIGHBORHOODS_ON ? 8 : 4;
  const occupied = trackBounds ? new Float32Array(side * side * 4) : null;
  const radii = trackBounds && NEIGHBORHOODS_ON ? new Float32Array(side * side) : null;
  if (radii) job.bytes += radii.byteLength;
  const halls = trackBounds && trackHalls ? new Uint8Array(side * side) : null; // FINISH_HOMES: squares with a building that gives way to its hall, not to the detailed ring
  if (occupied) {
    for (let j=0;j<occupied.length;j+=4) {
      occupied[j]=occupied[j+1]=Infinity;
      occupied[j+2]=occupied[j+3]=-Infinity;
    }
    job.bytes+=occupied.byteLength;
  }
  let lo = Infinity, hi = -Infinity;
  for (let start = 0; start < n; start += BATCH) {
    const end = Math.min(n, start + BATCH);
    for (let i = start; i < end; i++) {
      anchor[i * 2] = m.ax[i]; anchor[i * 2 + 1] = m.az[i];
      hx[i] = (Math.hypot(m.dim[i * 4], m.dim[i * 4 + 1]) / 65535) * 1000;
      if (occupied) {
        const x=m.ax[i],z=m.az[i];
        const col=Math.min(side-1,Math.max(0,Math.floor(side*.5+side*x/gspan)));
        const row=Math.min(side-1,Math.max(0,Math.floor(side*.5+side*z/gspan)));
        const cell=row*side+col, p=cell*4;
        if (radii) radii[cell] = Math.max(radii[cell], hx[i]);
        if (halls && m.gnd[i * 4] & HALL_BIT) halls[cell] = 1;
        occupied[p]=Math.min(occupied[p],x);
        occupied[p+1]=Math.min(occupied[p+1],z);
        occupied[p+2]=Math.max(occupied[p+2],x);
        occupied[p+3]=Math.max(occupied[p+3],z);
      }
      if (baseY[i] < lo) lo = baseY[i];
      if (baseY[i] > hi) hi = baseY[i];
    }
    yield;
  }
  job.result = { m, baseY, anchor, hx, gz, lo, hi };
  if (occupied) job.result.occupied=occupied;
  if (radii) job.result.radii=radii;
  if (halls) job.result.halls=halls;
  job.stage = 'ready';
}

// Horizontal lower bound in true metres. A bin is excluded only when all
// its anchors lie inside ONE fully opaque detailed mesh. Sample the live
// uniforms each frame, even when the player has not moved. A single fading
// tile, a tier change or a replacement mesh can uncover them immediately.
// halls: bins with a building the detailed ring does not have. Until HOMES' own
// stands there whole (hall-cover.js, as in the shader) no tile hides it.
export function uncoveredDistance(bins,dx,dz,originX,originZ,k,coverage,view=null,halls=null) {
  const count=coverage?.uArchitectureNearFade?.value>=1 ? coverage.uArchitectureTileCount.value : 0;
  let best=Infinity;
  nextBin: for(let p=0;p<bins.length;p+=4) {
    const x0=bins[p],z0=bins[p+1],x1=bins[p+2],z1=bins[p+3];
    if(x0>x1)continue;
    const x=Math.max(0,x0+dx,-x1-dx), z=Math.max(0,z0+dz,-z1-dz);
    const d=x*x+z*z;
    if(d>=best)continue;
    const open=halls?.[p/4]===1&&hallShare(originX+(x0+x1)/2,originZ+(z0+z1)/2)<1;
    for(let j=0;j<count&&!open;j++){
      if(coverage.uArchitectureTileK.value[j]<1)continue;
      const b=coverage.uArchitectureTiles.value[j];
      // Guard rebased float arithmetic at tile edges.
      if(originX+x0>b.x+.125 && originZ+z0>b.y+.125 &&
        originX+x1<b.z-.125 && originZ+z1<b.w-.125)continue nextBin;
    }
    if (view) {
      const pad = view.radii[p/4] + 100;
      view.bounds.min.set(originX+x0-pad,view.bottom,originZ+z0-pad);
      view.bounds.max.set(originX+x1+pad,view.top,originZ+z1+pad);
      if (!view.frustum.intersectsBox(view.bounds)) continue;
    }
    best=d;
    if(!best)break;
  }
  return Math.sqrt(best)/k;
}

// The same monotone curve in the vertex shader means a submitted prefix
// covers every visible roof. Beyond the transition it is the original rank.
export function neighborhoodDistance(d) {
  const { nearM, farM, nearCost } = neighborhoodPolicy;
  const t = Math.min(1, Math.max(0, (d - nearM) / (farM - nearM)));
  return d * (nearCost + (1-nearCost)*t*t*(3-2*t));
}

/** Run bounded batches until the frame deadline; no clock read per building. */
export function advanceStandInPreparation(job, deadline, now = () => performance.now()) {
  while (!job.done && now() < deadline) {
    job.done = job.iterator.next().done;
    job.steps++;
  }
  return job.done;
}
