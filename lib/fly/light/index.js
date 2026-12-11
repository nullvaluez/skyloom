/**
 * ONE WORLD LIGHT (FLY_ONE_WORLD.md, "Contracts"): the two calls every other
 * stream makes into the lighting stream. This file is the stable surface; the
 * light stream implements it in lib/fly/light/*.
 *
 *   applyLightCore(material, kind)
 *     Call ONCE on a world material after its own onBeforeCompile patch is
 *     installed. The material stays a three MeshStandardMaterial (or
 *     MeshPhysicalMaterial) and keeps writing the standard inputs: diffuseColor,
 *     normal, roughnessFactor, metalnessFactor, totalEmissiveRadiance. The light
 *     core replaces how those inputs are LIT (sun, sky, shadow, cloud shadow,
 *     bounce). A surface adds no light, ambient, haze or exposure term of its own.
 *     kind: 'terrain' | 'built' | 'foliage' | 'prop' | 'water'.
 *     With OW_LIGHT off this returns the material untouched and three lights it
 *     as before, so a stream can land before or without the light stream.
 *
 *   registerShadowCasters(owner, objects, { maxCascade })
 *     Tell the shadow atlas what casts. owner is a stable string
 *     ('city/14/4823/6160'); objects are Mesh / InstancedMesh; maxCascade is the
 *     farthest cascade the objects may be drawn into (0 near, 1 mid, 2 far).
 *     Returns a handle: update(objects) and dispose(). With OW_LIGHT off the
 *     objects just get castShadow = true (the previous shadow rig finds them).
 *
 * Optional per-surface inputs the core reads when a material defines them
 * before the lighting chunk (GLSL, fragment stage):
 *   float lcSkyVis    0..1 sky visibility (ambient occlusion on the sky term only)
 *   float lcShadowBias extra receiver bias in metres
 */
export const LIGHT_KINDS = Object.freeze(['terrain', 'built', 'foliage', 'prop', 'water']);

let impl = null;

/** The light stream installs its implementation here (lib/fly/light/apply.js). */
export function installLightCore(next) {
  impl = next;
}

export function applyLightCore(material, kind) {
  if (!LIGHT_KINDS.includes(kind)) throw new Error(`light: unknown kind "${kind}"`);
  return impl?.applyLightCore ? impl.applyLightCore(material, kind) : material;
}

export function registerShadowCasters(owner, objects, opts = {}) {
  if (impl?.registerShadowCasters) return impl.registerShadowCasters(owner, objects, opts);
  const mark = (list) => {
    for (const o of list ?? []) if (o) o.castShadow = true;
  };
  mark(objects);
  return { update: mark, dispose() {} };
}
