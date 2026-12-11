/**
 * ONE WORLD GROUND: the ground material's shader text (pure: three's ShaderChunk
 * only, so the node gate scripts/verify-ow-ground-shader.mjs runs the exact
 * edits on three's real program text). See material.js for the contract.
 */
import { ShaderChunk } from 'three';
import { GROUND } from './config.js';

const VERT_HEAD = /* glsl */ `
varying vec2 vGroundUv;
varying vec3 vGroundW;
`;

const FRAG_HEAD = /* glsl */ `
varying vec2 vGroundUv;
varying vec3 vGroundW;
uniform sampler2D uGroundMask;
uniform float uGroundMaskOn;
uniform vec4 uGroundWater;   // x water roughness, y shore mix metres, z depth per metre of shore distance, w max depth
uniform vec3 uGroundSigma;   // water extinction per metre (linear rgb)
uniform float uGroundShoreStep;
`;

// After three's map chunk: read the mask, and the water body.
const MASK_FRAGMENT = /* glsl */ `
	vec4 gMaskL = texture2D( uGroundMask, vGroundUv );
	ivec2 gMaskSize = textureSize( uGroundMask, 0 );
	vec4 gMaskN = texelFetch( uGroundMask, clamp( ivec2( vGroundUv * vec2( gMaskSize ) ), ivec2( 0 ), gMaskSize - 1 ), 0 );
	float gWater = gMaskL.r * uGroundMaskOn;
	float gG = floor( gMaskN.g * 255.0 + 0.5 );
	float gKind = floor( gG / 64.0 );
	float gShoreM = mod( gG, 64.0 ) * uGroundShoreStep;
	if ( gWater > 0.0 && gKind > 0.5 ) {
		float gDepth = min( gShoreM * uGroundWater.z, uGroundWater.w );
		float gShore = smoothstep( 0.0, uGroundWater.y, gShoreM );
		diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * exp( -uGroundSigma * gDepth ), gWater * gShore );
	}
`;

const ROUGHNESS_FRAGMENT = /* glsl */ `
	roughnessFactor = mix( roughnessFactor, uGroundWater.x, gWater );
`;

const NORMAL_FRAGMENT = /* glsl */ `
	normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), gWater ) );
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

/** The exact text edits, exported for the shader gate (scripts/verify-ow-ground-shader.mjs). */
export function editGroundShader(shader, lod) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
    .replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvGroundUv = uv;')
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n\tvGroundW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>\n${FRAG_HEAD}${lod ? 'uniform float uLodFadeMix;\nuniform vec4 uLodFadeUV;\nuniform sampler2D uLodFadeMap;\n' : ''}`,
    )
    .replace('#include <map_fragment>', `${mapChunk(lod)}\n${MASK_FRAGMENT}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${ROUGHNESS_FRAGMENT}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL_FRAGMENT}`);
  return shader;
}

