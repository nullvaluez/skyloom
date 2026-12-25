import { Vector4 } from 'three';

/** The sky table and the air (air-glsl.js); they ride with CINEMA_UNIFORMS, so whoever calls cinemaSky has them. */
export const SKY_TABLE_UNIFORMS = {
  uSkyTable: { value: null }, uSkyTableAt: { value: new Vector4(1, 0, 0, 0) },
  uSkyHaze: { value: new Vector4() }, uSkyThin: { value: new Vector4() }, uSkyFar: { value: new Vector4(1e5, 5000, 0, 0) },
};

/**
 * What the sky gives other materials. SKY owns the file and keeps the names.
 *
 *   SKY_UNIFORMS       share the holders, never copy the values
 *   SKY_RADIANCE_GLSL  vec3 skyRadiance(vec3 dirTrue, float roughness)
 *     scene-linear light from a direction (true frame: x east, y up, z south), clouds included,
 *     blurred by roughness 0..1; below the horizon a lit-land tone. Needs CINEMA_GLSL before it
 *     and CINEMA_UNIFORMS + SKY_UNIFORMS on the material (lib/fly/cinema-frame.js).
 */
export const SKY_UNIFORMS = {
  uSkyWet: { value: 0 }, // 0 dry .. 1 standing water, for every surface under the sky
  uSkyLand: { value: new Vector4() }, // the light of the land below; 1 = the sky with its clouds is there too (pano.js)
};
export const SKY_RADIANCE_GLSL = /* glsl */ `
uniform vec4 uSkyLand;
vec3 skyRadiance(vec3 dirTrue, float roughness) {
  vec3 d = normalize(dirTrue), up = normalize(vec3(d.x, max(d.y, .004), d.z));
  vec3 sky = uSkyLand.w > 0. ? textureLod(uSkyTable, skyTableUv(up) * vec2(1., .5) + vec2(0., .5), roughness * 5.).rgb : cinemaSky(up);
  return mix(sky, uSkyLand.w > 0. ? uSkyLand.rgb : sky * .3, (1. - smoothstep(-.16 - roughness, .02, d.y)) * .9);
}
`;
