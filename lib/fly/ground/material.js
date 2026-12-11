/**
 * ONE WORLD GROUND: the one ground material (main thread).
 *
 * The terrain tile's MeshStandardMaterial (three-tile's TileMaterial: the
 * satellite photo as `map`) gets the world bend and ONE onBeforeCompile. The
 * patch writes only the standard inputs (diffuseColor, normal, roughnessFactor,
 * metalnessFactor, totalEmissiveRadiance); three's lighting chunks and
 * everything after them (lights, outgoing light, fog, tone mapping, colour
 * space) stay exactly as three ships them. No light, ambient, haze, exposure or
 * baked shading of its own: the relief reads because the grid's vertex normals
 * are the DEM's real slope and three's scene lights (or the light core) light
 * them.
 *
 * Inputs per tile (per-material uniform holders, one shared program):
 *   uGroundMask    the tile's RGBA8 mask (lib/fly/ground/mask.js); a 1x1 "dry,
 *                  photo class" texel until the worker's mask arrives
 *   uGroundMaskOn  0 -> 1 when the mask is attached
 *
 * Water (mask R): the photo seen through a depth proxy's extinction (depth from
 * the shore distance in G), mixed back to the photo over the last metres of
 * shore, low roughness and the flat water normal. No light of its own: the sky
 * reflection and the sun glint are three's (or the light core's) specular.
 *
 * Program key: GROUND.material.key (+ '-lod' when the LOD crossfade slot is
 * attached), registered in lib/fly/toy-world/world-bend.js; the prewarm twin is
 * built by the same function (lib/fly/prewarm.js addTerrainWarmMeshes).
 */
import { DataTexture, RGBAFormat, UnsignedByteType, Vector3, Vector4 } from 'three';
import { applyBend } from '../toy-world/world-bend.js';
import { attachLodFade } from '../lod-crossfade.js';
import { GROUND } from './config.js';
import { editGroundShader, groundProgramKey } from './material-glsl.js';

export { editGroundShader, groundProgramKey };

/** The per-material uniform holders of a ground material (null if it is not one). */
export function groundTileUniforms(material) {
  return material?.userData?.__owGroundU ?? null;
}

export const groundMaterialStats = { patched: 0 };

/** The mask every tile reads until its own arrives: no water, photo class. */
let defaultMask = null;
function emptyMask() {
  if (!defaultMask) {
    defaultMask = new DataTexture(new Uint8Array([0, 63, 0, 0]), 1, 1, RGBAFormat, UnsignedByteType);
    defaultMask.needsUpdate = true;
  }
  return defaultMask;
}

/** Shared uniforms (one holder for every ground material). */
export const groundUniforms = {
  uGroundWater: { value: new Vector4(GROUND.water.roughness, GROUND.water.shoreMixM, GROUND.water.depthSlope, GROUND.water.depthMaxM) },
  uGroundSigma: { value: new Vector3(...GROUND.water.sigma) },
  uGroundShoreStep: { value: GROUND.mask.shoreStepM },
};

/**
 * Install the ground material on a terrain tile material. Idempotent (the tile
 * material hook fires on every tile-loaded for every resident mesh).
 * Returns true when the material is (now) the ground material.
 */
export function patchGroundMaterial(material) {
  if (!material || !material.isMeshStandardMaterial) return false;
  const ud = material.userData;
  if (ud.__owGround) return true;
  ud.__owGround = true;
  groundMaterialStats.patched++;
  material.roughness = GROUND.material.roughness;
  material.metalness = 0;
  material.flatShading = false;
  const u = (ud.__owGroundU = { mask: { value: emptyMask() }, maskOn: { value: 0 } });
  applyBend(material);
  const lod = attachLodFade(material);
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    prev?.(shader, renderer);
    if (lod) {
      shader.uniforms.uLodFadeMix = lod.mix;
      shader.uniforms.uLodFadeUV = lod.uv;
      shader.uniforms.uLodFadeMap = lod.map;
    }
    shader.uniforms.uGroundMask = u.mask;
    shader.uniforms.uGroundMaskOn = u.maskOn;
    for (const k in groundUniforms) shader.uniforms[k] = groundUniforms[k];
    editGroundShader(shader, lod);
  };
  const key = groundProgramKey(lod);
  material.customProgramCacheKey = () => key;
  material.needsUpdate = true;
  return true;
}
