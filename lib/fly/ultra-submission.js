import { REVISION } from 'three';
import { terrainBindings } from './terrain-draw-batch.js';
import { isMobileGraphicsClass } from './device-class.js';
import { TERRAIN_BATCH } from './fly-constants.js';
import { pinned } from './fly-pins.js';
import { ultraActive, ultraEnabled, ultraLive, ultraPaths, selectUltraReview, setUltraReview } from './ultra-cpu.js';
import { installShadowList } from './ultra-shadow-list.js';
import { maskCounts } from './ultra-mask.js';
import { sourceCounts } from './ultra-shader-source.js';

// Only the owner of the current before/after pair may declare an empty
// submission. Ordinary zero-range objects still use Three's normal path.
const rejected = new WeakMap();
export function markRejectedArchitecture(mesh, geometry) {
  if (geometry) rejected.set(mesh, geometry);
  else rejected.delete(mesh);
}

// Only app-owned, pass-wide inputs. Never omit a sampler (its setter also
// allocates texture units), lights, matrices, arrays or per-tile bindings.
const shared = new WeakSet();
export function registerTerrainInputs(...groups) {
  if (!ultraPaths.terrain) return;
  for (const group of groups) for (const input of Object.values(group)) shared.add(input);
}

const plans = new WeakMap();
function planFor(full, values) {
  let plan = plans.get(full);
  if (plan && plan.values === values) return plan;
  const checks = [], tile = [];
  for (const u of full) {
    const type = u.type;
    const width = type === 0x1406 ? 1 : type >= 0x8b50 && type <= 0x8b52 ? type - 0x8b50 + 2 : 0;
    if (width && u.size === undefined && Array.isArray(u.cache) && shared.has(values[u.id])) {
      checks.push({ id: u.id, width, uniform: u });
    } else tile.push(u);
  }
  plan = { values, tile, checks };
  plans.set(full, plan);
  return plan;
}

// Use the current program's own cache, with exactly the scalar and VectorN
// equality checks in r185 WebGLUniforms. No assumptions about frame numbers,
// value identity, intervening cameras, program switches or in-place updates.
// A single changed value selects the original full list for this submission.
function alreadyBound(plan) {
  const { values, checks } = plan;
  for (let i = 0; i < checks.length; i++) {
    const { id, width, uniform } = checks[i];
    const v = values[id]?.value, cache = uniform.cache;
    if (width === 1) {
      if (typeof v !== 'number' || cache[0] !== v) return false;
    } else if (!v || v.x === undefined || cache[0] !== v.x || cache[1] !== v.y ||
        (width >= 3 && cache[2] !== v.z) || (width === 4 && cache[3] !== v.w)) return false;
  }
  return checks.length > 0;
}

const batchTerrain = pinned(TERRAIN_BATCH, '__flyTerrainBatchOverride').enabled &&
  REVISION === '185' && !isMobileGraphicsClass();

export function installUltraSubmission(renderer) {
  if (!ultraEnabled) return null;
  if (renderer.__flyUltraCPU) return renderer.__flyUltraCPU;
  const stats = { batched: 0, shared: 0, empty: 0, terrain: 0, reused: 0, uniforms: 0, shadowLists: 0, roots: 0, fallback: 0,
    trailFrames: 0, trailSlots: 0, checks: 0,
    get surfaces() { return sourceCounts.surfaces; }, get surfaceHits() { return sourceCounts.surfaceHits; },
    get includes() { return sourceCounts.includes; }, get includeHits() { return sourceCounts.includeHits; },
    get maskWrites() { return maskCounts.writes; }, get maskPixels() { return maskCounts.pixels; } };
  const api = { paths: ultraPaths, stats };
  renderer.__flyUltraCPU = api;
  if (ultraPaths.shadows) installShadowList(renderer, stats);
  const direct = renderer.renderBufferDirect;
  const terrain = ultraPaths.terrain && REVISION === '185';
  const batch = batchTerrain ? terrainBindings(renderer, stats) : null;
  if (!ultraPaths.city && !terrain && !batch) return api;
  renderer.renderBufferDirect = function ultraDirect(camera, scene, geometry, material, object, group) {
    if (batch) {
      if (ultraLive && ultraActive === ultraPaths && material.isMeshStandardMaterial &&
          material.userData.earthSurface && !object.isInstancedMesh && !object.isBatchedMesh && !object.isSkinnedMesh &&
          (group ? object.material[group.materialIndex] === material : object.material === material)) {
        const surface = batch.select(camera, scene, material);
        return direct.call(this, camera, scene, geometry, surface, object, group);
      }
      batch.reset();
    }
    if (ultraLive) {
      if (ultraActive.city && geometry.drawRange.count === 0 && rejected.get(object) === geometry &&
          object.geometry === geometry && group == null && !object.isBatchedMesh) {
        stats.empty++;
        return;
      }
      if (terrain && ultraActive.terrain && material.isMeshStandardMaterial && material.userData.earthSurface) {
        stats.terrain++;
        const props = renderer.properties.get(material);
        const full = props.uniformsList;
        if (Array.isArray(full) && props.uniforms && props.currentProgram && props.__version === material.version) {
          const plan = planFor(full, props.uniforms);
          stats.checks++;
          if (alreadyBound(plan)) {
            props.uniformsList = plan.tile;
            try {
              const result = direct.call(this, camera, scene, geometry, material, object, group);
              if (props.uniformsList === plan.tile) {
                stats.reused++;
                stats.uniforms += plan.checks.length;
              }
              return result;
            } finally {
              // setProgram may invalidate/rebuild the list during this call.
              if (props.uniformsList === plan.tile) props.uniformsList = full;
            }
          }
        }
      }
    }
    return direct.call(this, camera, scene, geometry, material, object, group);
  };
  return api;
}

export function ultraReviewControls(renderer) {
  return { ...renderer.__flyUltraCPU, set: setUltraReview, select: selectUltraReview, get: () => ultraLive };
}
