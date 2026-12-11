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
 * Program key: GROUND.material.key (+ '-lod' when the LOD crossfade slot is
 * attached), registered in lib/fly/toy-world/world-bend.js; the prewarm twin is
 * built by the same function (lib/fly/prewarm.js addTerrainWarmMeshes).
 */
import { ShaderChunk } from 'three';
import { applyBend } from '../toy-world/world-bend.js';
import { attachLodFade } from '../lod-crossfade.js';
import { GROUND } from './config.js';

export const groundMaterialStats = { patched: 0 };

const VERT_HEAD = /* glsl */ `
varying vec2 vGroundUv;
varying vec3 vGroundW;
`;

const FRAG_HEAD = /* glsl */ `
varying vec2 vGroundUv;
varying vec3 vGroundW;
`;

/** three's own map chunk with the LOD crossfade blend on the sample (lib/fly/lod-crossfade.js). */
function mapChunk(lod) {
  if (!lod) return ShaderChunk.map_fragment;
  return lod.chunk.replace(
    'diffuseColor *= sampledDiffuseColor;',
    'if ( uLodFadeMix > 0.0 ) {\n' +
      '\t\tsampledDiffuseColor = mix( sampledDiffuseColor, texture2D( uLodFadeMap, vMapUv * uLodFadeUV.xy + uLodFadeUV.zw ), uLodFadeMix );\n' +
      '\t}\n' +
      '\tdiffuseColor *= sampledDiffuseColor;',
  );
}

/** The program key for a material with / without the LOD slot. */
export function groundProgramKey(lod) {
  return lod ? `${GROUND.material.key}-lod` : GROUND.material.key;
}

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
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvGroundUv = uv;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n\tvGroundW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${FRAG_HEAD}${lod ? 'uniform float uLodFadeMix;\nuniform vec4 uLodFadeUV;\nuniform sampler2D uLodFadeMap;\n' : ''}`,
      )
      .replace('#include <map_fragment>', mapChunk(lod));
  };
  const key = groundProgramKey(lod);
  material.customProgramCacheKey = () => key;
  material.needsUpdate = true;
  return true;
}
