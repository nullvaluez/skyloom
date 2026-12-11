/**
 * ONE WORLD LIGHT: LIGHT_UNIFORMS, the one uniform block every lit program on
 * the ONE WORLD path shares by reference (FLY_ONE_WORLD.md 4.1).
 *
 * Written once per frame by the light rig (components/fly/light/OwLight.jsx)
 * from the law (law.js) and the shadow atlas (shadow-atlas.js); read by the
 * core GLSL (core-glsl.js) and by any stream that needs the light's state
 * (local solar time for night windows, the night factor, the sun).
 *
 * Frames: directions are TRUE world directions (lib/fly/true-scale.js), the
 * frame the sky and the sun live in. The core turns them into view space with
 * the view matrix it is drawn with, so a reflection camera lights correctly.
 * Irradiances are scene-linear, in the physical sky's units.
 */
import { Matrix4, Vector3, Vector4 } from 'three';

export const LIGHT_UNIFORMS = {
  // Sun: direction toward it, and the irradiance it gives a surface facing it
  // (transmittance at the ground, the disc below the horizon, weather).
  uLcSunDir: { value: new Vector3(0, 1, 0) },
  uLcSunE: { value: new Vector3() },
  // Moon: the same pair (the night key).
  uLcMoonDir: { value: new Vector3(0, 1, 0) },
  uLcMoonE: { value: new Vector3() },
  // Sky: irradiance on a horizontal surface from the sky the player sees.
  uLcSkyE: { value: new Vector3() },
  // Ground bounce: irradiance on a downward surface from the lit ground.
  uLcBounceE: { value: new Vector3() },
  // x skyFloor, y foliage wrap, z foliage transmit gain, w foliage view power.
  uLcParams: { value: new Vector4(0.08, 0.4, 0.22, 1.5) },
  // x local solar hours, y day (0..1), z night (0..1), w overcast (0..1).
  uLcTime: { value: new Vector4(12, 1, 0, 0) },
  // Foliage transmission tint (rgb); w unused (1).
  uLcFoliage: { value: new Vector4(1.15, 1.25, 0.4, 1) },
  // The cloud layer's shadow on the sun (lib/fly/light/cloud-pass.js): the
  // optical-depth map (null until drawn); x, z of its centre and 1 / its
  // width (metric metres), and the height of the plane it is taken in; and
  // x on, y the Mercator scale (scene X/Z -> metric), z the layer's top,
  // w the clouds' own fade-in (the cloud pass's mix).
  uLcCloudMap: { value: null },
  uLcCloudXf: { value: new Vector4(0, 0, 1 / 48000, 2000) },
  uLcCloudInfo: { value: new Vector4(0, 1, 1e9, 0) },
  // Shadow atlas: the depth texture (null until the atlas exists), three
  // cascade matrices (scene position -> tile [0,1]^3), and
  // x enabled, y 1/atlas size, z edge fade share, w signed depth bias.
  uLcShadowMap: { value: null },
  uLcShadowMat: { value: [new Matrix4(), new Matrix4(), new Matrix4()] },
  uLcShadowInfo: { value: new Vector4(0, 1 / 4096, 0.07, -0.00003) },
  // Per cascade: world size of one texel (scene metres), for receiver offsets.
  uLcShadowTexel: { value: new Vector3(0.25, 1.5, 8.3) },
  // Receiver offsets in texels: x along the normal, y toward the sun.
  uLcShadowOffset: { value: new Vector4(1.8, 0.8, 0, 0) },
};

/** The state behind the uniforms, for the device report and the gates. */
export const LIGHT_STATE = {
  frame: 0,
  sunEl: 90,
  exposure: 1,
  exposureStops: 0,
  targetStops: 0,
  sceneE: 0,
  cascades: [false, false, false],
  casters: 0,
  coreMaterials: 0,
  // LIGHT_STATE.frame when the cloud pass last drew its shadow map.
  cloudFrame: -1,
};
