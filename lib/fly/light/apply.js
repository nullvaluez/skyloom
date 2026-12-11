/**
 * ONE WORLD LIGHT: the implementation behind lib/fly/light/index.js, installed
 * only on the ONE WORLD light path (installOwLight(), called by the light rig
 * before any world material compiles on that path). With OW_LIGHT off nothing
 * here runs and index.js keeps its fallbacks.
 *
 * applyLightCore(material, kind) wraps the material's own onBeforeCompile:
 * the content's edit runs first, then the core edit (core-glsl.js), then the
 * shared LIGHT_UNIFORMS are bound by reference. The program-cache key keeps the
 * content's key and appends the core token, so two contents never share a
 * program and a core program never collides with a legacy one.
 */
import { installLightCore } from './index.js';
import { CORE_KEY, patchLightCore } from './core-glsl.js';
import { LIGHT_UNIFORMS, LIGHT_STATE } from './uniforms.js';
import { registerCasters } from './shadow-atlas.js';

const LIT = (m) => !!m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial);

export function applyLightCoreImpl(material, kind) {
  if (Array.isArray(material)) {
    for (const m of material) applyLightCoreImpl(m, kind);
    return material;
  }
  if (!LIT(material) || material.userData?.lightCore) return material;
  const prev = material.onBeforeCompile;
  const ownKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey') ? material.customProgramCacheKey : null;
  // three's default key is the onBeforeCompile text; keep the CONTENT's text
  // in the key, not this wrapper's (which every core material shares).
  const prevText = String(prev);
  // Later wrappers may call this without a receiver (a content patch that
  // wraps ours as a plain function): the material is the closure's, not this.
  material.onBeforeCompile = function owLightCore(shader, renderer) {
    prev?.call(this ?? material, shader, renderer);
    patchLightCore(shader, kind, `${material.type}:${material.name || kind}`);
    Object.assign(shader.uniforms, LIGHT_UNIFORMS);
  };
  material.customProgramCacheKey = function owLightCoreKey() {
    return `${ownKey ? ownKey.call(this ?? material) : prevText}|${CORE_KEY}-${kind}`;
  };
  material.userData.lightCore = kind;
  material.needsUpdate = true;
  LIGHT_STATE.coreMaterials++;
  return material;
}

// The legacy content's kind, read from what its program is: the program-cache
// key and the material name, never the object (a prewarm scene and the live
// world then agree). Airframes and glass first: "Canopy glass" is a cockpit.
const PROP = /airframe|hull|cockpit|glass|nozzle|intake|fleet|operator-archetype/;
const TERRAIN = /fade-hill|near-ground-terrain|earth-surface/;
const FOLIAGE = /canopy|leaves|leaf|tree|forest|foliage|veg|shrub|scrub/;
const WATER = /water-surface|sea-surface/;
const BUILT = /satbldg|satskyline|architecture|parcel|bridge|monument|landmark|building|facade|roof|pavement|clutter|stone|city|airfield|apron|terminal/;

export function inferLightKind(material) {
  let key = '';
  try {
    key = String(material.customProgramCacheKey?.() ?? '');
  } catch {
    key = '';
  }
  const s = `${key} ${material.name ?? ''}`.toLowerCase();
  if (PROP.test(s)) return 'prop';
  if (TERRAIN.test(s)) return 'terrain';
  if (FOLIAGE.test(s)) return 'foliage';
  if (WATER.test(s)) return 'water';
  if (BUILT.test(s)) return 'built';
  return 'prop';
}

// First draw: three calls material.onBeforeRender before it picks the program,
// so a lit material that reaches the renderer without the core gets it here
// and its FIRST program is the core one (no legacy compile, no relight a
// second later). An instance-level onBeforeRender shadows this; the rig's
// once-a-second sweep still catches those. Unlit materials are remembered and
// cost one WeakSet lookup per draw.
const seen = new WeakSet();
let hookPrev = null;
function firstDrawHook(renderer, scene, camera, geometry, object, group) {
  if (!seen.has(this)) {
    seen.add(this);
    if (LIT(this) && !this.userData?.lightCore && !object?.userData?.owNoCore) applyLightCoreImpl(this, inferLightKind(this));
  }
  hookPrev?.call(this, renderer, scene, camera, geometry, object, group);
}

let installed = false;
let MaterialProto = null;
/** Put the core behind the public contract (idempotent). */
export function installOwLight(MaterialClass) {
  if (!installed) {
    installed = true;
    installLightCore({ applyLightCore: applyLightCoreImpl, registerShadowCasters: registerCasters });
  }
  if (MaterialClass && !MaterialProto) {
    MaterialProto = MaterialClass.prototype;
    hookPrev = MaterialProto.onBeforeRender;
    MaterialProto.onBeforeRender = firstDrawHook;
  }
}

/** Remove the first-draw hook (the rig's unmount). The contract stays. */
export function uninstallOwLightHook() {
  if (MaterialProto && MaterialProto.onBeforeRender === firstDrawHook) MaterialProto.onBeforeRender = hookPrev;
  MaterialProto = null;
  hookPrev = null;
}
