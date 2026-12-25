import { Box3, BufferAttribute, Matrix4, Ray, Vector3 } from 'three';
import { preparedOffsets } from './contact-preparation.js';
import { LANDMARK_CONTACTS } from './fly-constants.js';
import { pinned } from './fly-pins.js';
import { ultraPaths } from './ultra-cpu.js';

// The resident grid holds bounding cylinders. A long, narrow building can
// share its cylinder with a whole street, so use the drawn triangles for
// the final test. Index offsets survive a terrain re-drape; vertex heights
// are read live (including the quantized geometry's metre accessors).
const triangles = new WeakMap();
const ray = new Ray(), point = new Vector3();
const a = new Vector3(), b = new Vector3(), c = new Vector3();
const end = new Vector3(), bounds = new Box3(), matrix = new Matrix4();
const layers = new WeakMap();
const indexPlaced = pinned(LANDMARK_CONTACTS, '__flyLandmarkContactsOverride').enabled;

// A placed landmark can have tens of thousands of faces. Keep the original
// triangle order, in small contiguous groups with conservative local bounds.
// Moving the instance or rebasing the world only changes the inverse transform.
const placedBounds = new WeakMap();
const groupSize = 16;
const groupStride = 3 * groupSize;
function fillGroups(state, groups) {
  const { boxes, count, ids, xyz } = state;
  const until = Math.min(count, state.next + groups * groupStride);
  for (let first = state.next; first < until; first += groupStride) {
    const j = first / groupStride * 6;
    const stop = Math.min(count, first + groupStride);
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = first; i < stop; i++) {
      const k = (ids ? ids[i] : i) * 3;
      const x = xyz[k], y = xyz[k + 1], z = xyz[k + 2];
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z);
      x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
    }
    boxes[j] = x0; boxes[j + 1] = y0; boxes[j + 2] = z0;
    boxes[j + 3] = x1; boxes[j + 4] = y1; boxes[j + 5] = z1;
  }
  state.next = until;
}

function contactGroups(geometry, prepare = false) {
  const pos = geometry.attributes.position, index = geometry.index;
  const count = index?.count ?? pos.count;
  if (count < 3 * 128) return null;
  if (pos.isInterleavedBufferAttribute || pos.normalized || pos.itemSize !== 3 ||
      !(pos.array instanceof Float32Array) || pos.getX !== BufferAttribute.prototype.getX ||
      pos.getY !== BufferAttribute.prototype.getY || pos.getZ !== BufferAttribute.prototype.getZ) return null;
  const version = pos.version, ids = index?.array, xyz = pos.array;
  let state = placedBounds.get(geometry);
  if (!state || state.pos !== pos || state.version !== version || state.index !== index ||
      state.iv !== index?.version || state.ids !== ids || state.xyz !== xyz || state.count !== count) {
    const boxes = new Float64Array(Math.ceil(count / groupStride) * 6);
    state = { pos, version, index, iv: index?.version, ids, xyz, count, boxes, next: 0 };
    placedBounds.set(geometry, state);
    // Keep the index scan off the frame which swaps in the detailed model.
    // A ray may arrive before preparation finishes. It completes the same
    // ordered ranges synchronously, never consulting incomplete bounds.
    if (prepare && typeof requestAnimationFrame === 'function') {
      const advance = () => {
        if (state.next === count || placedBounds.get(geometry) !== state) return;
        fillGroups(state, 128);
        if (state.next < count) requestAnimationFrame(advance);
      };
      requestAnimationFrame(advance);
      return null;
    }
  } else if (prepare) return null;
  if (state.next < count) fillGroups(state, Infinity);
  return state.boxes;
}

/** A rendered model in absolute map coordinates, independent of later rebases. */
export function placedBuilding(geometry, placement, anchorX, anchorZ) {
  if (indexPlaced) contactGroups(geometry, true);
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const world = placement.clone();
  world.elements[12] += anchorX;
  world.elements[14] += anchorZ;
  bounds.copy(geometry.boundingBox).applyMatrix4(world);
  const { min, max } = bounds;
  return { x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, topY: max.y, bottomY: min.y,
    r: Math.hypot(max.x - min.x, max.z - min.z) / 2, geometry, inverse: world.invert() };
}

export function registerBuildingLayer(runtime, collect) {
  if (!runtime) return;
  let list = layers.get(runtime);
  if (!list) layers.set(runtime, list = new Set());
  list.add(collect);
  return () => list.delete(collect);
}

export function nearbyBuildingSurfaces(runtime) {
  return { queryColumns(x, z, radius, limit = Infinity, surfaces = false, bottom = -Infinity) {
    const columns = runtime.satBuildings?.queryColumns?.(x, z, radius, limit, surfaces, bottom) ?? [];
    for (const collect of layers.get(runtime) ?? []) collect(columns, x, z, radius, bottom, surfaces);
    return columns;
  } };
}

export function collectPlaced(columns, placements, x, z, radius, bottom) {
  for (const p of placements) {
    if (p.topY >= bottom && Math.hypot(p.x - x, p.z - z) <= p.r + radius) columns.push(p);
  }
}

/** House centres change only on placement. Read the drawn instance matrix
 * for candidates so a roof follows its ground correction and scale animation. */
export class ParcelBuildingIndex {
  reset(mesh, reach) {
    this.mesh = mesh;
    this.reach = reach;
    this.bins = null;
  }
  collect(columns, x, z, radius, bottom) {
    const mesh = this.mesh;
    if (!mesh?.visible || !mesh.count) return;
    const size = 128, array = mesh.instanceMatrix.array;
    const lx = x - mesh.position.x, lz = z - mesh.position.z;
    if (!this.bins) {
      this.bins = new Map();
      for (let i = 0; i < mesh.count; i++) {
        const o = i * 16;
        const key = Math.floor(array[o + 12] / size) + ',' + Math.floor(array[o + 14] / size);
        if (!this.bins.has(key)) this.bins.set(key, []);
        this.bins.get(key).push(i);
      }
    }
    const reach = radius + this.reach;
    for (let bx = Math.floor((lx - reach) / size); bx <= Math.floor((lx + reach) / size); bx++) {
      for (let bz = Math.floor((lz - reach) / size); bz <= Math.floor((lz + reach) / size); bz++) {
        for (const i of this.bins.get(bx + ',' + bz) ?? []) {
          const o = i * 16;
          if (array[o + 13] + this.reach < bottom || Math.abs(lx - array[o + 12]) > reach ||
              Math.abs(lz - array[o + 14]) > reach || !array[o + 5]) continue;
          mesh.getMatrixAt(i, matrix);
          columns.push(placedBuilding(mesh.geometry, matrix, mesh.position.x, mesh.position.z));
        }
      }
    }
  }
}

function trianglesFor(geometry, first, last) {
  const index = geometry.index;
  let cached = triangles.get(index);
  if (!cached || cached.version !== index.version || cached.array !== index.array || cached.count !== index.count) {
    cached = { version: index.version, array: index.array, count: index.count, runs: new Map() };
    triangles.set(index, cached);
  }
  const saved = cached.runs.get(first);
  if (saved?.last === last) return saved.offsets;
  const offsets = [];
  for (let i = 0; i < index.count; i += 3) {
    const v = index.array[i];
    if (first <= v && v < last) offsets.push(i);
  }
  cached.runs.set(first, { last, offsets });
  return offsets;
}

/** First fraction of a swept probe inside the finite column, or Infinity. normal: gets that of the surface it met, in scene axes, either way round. */
export function buildingHit(from, to, column, normal = null) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const x = from.x - column.x, z = from.z - column.z;
  const aa = dx * dx + dz * dz, bb = x * dx + z * dz;
  const cc = x * x + z * z - column.r * column.r;
  let enter = 0, leave = 1;
  if (aa > 1e-12) {
    const disc = bb * bb - aa * cc;
    if (disc < 0) return Infinity;
    const root = Math.sqrt(disc);
    enter = Math.max(enter, (-bb - root) / aa);
    leave = Math.min(leave, (-bb + root) / aa);
  } else if (cc > 0) return Infinity;
  if (dy < 0) enter = Math.max(enter, (column.topY - from.y) / dy);
  else if (dy > 0) leave = Math.min(leave, (column.topY - from.y) / dy);
  else if (from.y > column.topY) return Infinity;
  if (enter > leave || Math.max(from.y, to.y) < column.bottomY) return Infinity;

  const { chunk, run } = column;
  const geometry = column.geometry ?? chunk?.mesh.geometry;
  if (!geometry) {
    if (normal && enter === (column.topY - from.y) / dy) normal.set(0, 1, 0);
    else normal?.set(x + dx * enter, 0, z + dz * enter);
    return enter;
  }
  if (column.inverse) {
    ray.origin.copy(from).applyMatrix4(column.inverse);
    end.copy(to).applyMatrix4(column.inverse);
    ray.direction.subVectors(end, ray.origin);
  } else {
    ray.origin.set(from.x - chunk.cx, from.y - chunk.mesh.position.y, from.z - chunk.cz);
    ray.direction.set(dx, dy, dz);
  }
  const distance = ray.direction.length();
  if (!distance) return Infinity;
  ray.direction.divideScalar(distance);
  let hit = Infinity;
  const pos = geometry.attributes.position, indices = geometry.index?.array;
  const offsets = run && indices
    ? ((ultraPaths.contacts && chunk && geometry === chunk.mesh?.geometry ? preparedOffsets(chunk, run) : null)
      ?? trianglesFor(geometry, run.start, run.end))
    : null;
  const count = offsets?.length ?? (indices?.length ?? pos.count) / 3;
  const groups = indexPlaced && column.inverse && !run ? contactGroups(geometry) : null;
  if (groups) {
    // Both endpoints are in model space. Allow for roundoff on grazing hits.
    bounds.makeEmpty().expandByPoint(ray.origin).expandByPoint(end).expandByScalar(1e-7 * Math.max(1, distance));
  }
  for (let n = 0; n < count; n++) {
    if (groups && n % groupSize === 0) {
      const j = n / groupSize * 6;
      if (bounds.max.x < groups[j] || bounds.max.y < groups[j + 1] || bounds.max.z < groups[j + 2] ||
          bounds.min.x > groups[j + 3] || bounds.min.y > groups[j + 4] || bounds.min.z > groups[j + 5]) {
        n += groupSize - 1;
        continue;
      }
    }
    const i = offsets ? offsets[n] : n * 3;
    a.fromBufferAttribute(pos, indices ? indices[i] : i);
    b.fromBufferAttribute(pos, indices ? indices[i + 1] : i + 1);
    c.fromBufferAttribute(pos, indices ? indices[i + 2] : i + 2);
    if (ray.intersectTriangle(a, b, c, false, point)) {
      const fraction = point.distanceTo(ray.origin) / distance;
      if (normal && fraction <= 1 && fraction < hit) {
        normal.subVectors(b, a).cross(end.subVectors(c, a));
        if (column.inverse) normal.transformDirection(matrix.copy(column.inverse).transpose());
      }
      if (fraction <= 1) hit = Math.min(hit, fraction);
    }
  }
  return hit;
}
