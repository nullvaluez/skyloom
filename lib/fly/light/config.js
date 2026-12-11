/**
 * ONE WORLD LIGHT: the numbers of the one lighting law (FLY_ONE_WORLD.md 4.1).
 *
 * No flag lives here and none is read here: the stream's switch is
 * `oneWorldOn('light')` in lib/fly/one-world.js, the per-tier sizes (shadow
 * atlas, cascade half-widths) are the LIGHT row of lib/fly/world/preset.js,
 * and a one-load tweak is `oneWorldTune('light')`. Everything below is the
 * law's own constants, argued in .graphics-review/overhaul/reports/light.md.
 *
 * Units are the physical sky's: radiance per unit of the scene's sun
 * illuminance (PHYS_SKY.sunIlluminance), so the ground, the buildings and the
 * sky the player sees are lit and drawn on one scale, and exposure resolves
 * the whole frame once, before the display curve.
 */
export const LIGHT_CONFIG = Object.freeze({
  law: Object.freeze({
    // Height of the sample the sun's transmittance and the sky irradiance are
    // read at: the local ground plus this (the law lights the ground, not the
    // camera). Without a ground reading, this absolute height (km).
    groundAboveM: 60,
    groundFallbackKm: 0.25,
    // Mean reflectance of the ground under the scene, for the light it throws
    // back up into overhangs, eaves and the undersides of things.
    bounceAlbedo: Object.freeze([0.15, 0.14, 0.12]),
    // The sky's irradiance on a surface of normal n:
    //   E_sky * (skyFloor + (1 - skyFloor) * (0.5 + 0.5 n.up))^skyCurve
    // reduces to 1 facing up and skyFloor facing down; a wall (n.up = 0)
    // receives about half, as a vertical surface does under a uniform sky.
    skyFloor: 0.08,
    // Weather: the share of the direct sun a full overcast / thick fog removes.
    overcastDirect: 0.9,
    fogDirect: 0.65,
    // Moon: the key a full moon gives a surface facing it (scene units). This
    // is the night convention the sky's own night floor shares (a readable
    // night, not a photometric one); the phase and the moon's height scale it.
    moonIlluminance: 0.3,
    moonColor: Object.freeze([0.62, 0.74, 1.0]),
    // Airglow and starlight: what is left on the ground with no moon.
    airglow: Object.freeze([0.0035, 0.0062, 0.012]),
  }),
  exposure: Object.freeze({
    // The scene illuminance (horizontal surface, luminance) that renders at
    // the base exposure: a clear sun 45 degrees up.
    refIlluminance: 3.2,
    baseStops: 0.35,
    // Partial adaptation: a dim scene opens by this share of the stops it is
    // darker by, so night stays night and golden hour stays warm and low.
    adapt: 0.45,
    minStops: -1.0,
    maxStops: 2.6,
    // Damping in log space (seconds); a jump bigger than snapStops (a warp, a
    // time pin) is taken at once.
    tauSec: 1.4,
    snapStops: 1.5,
    // Bloom sees the frame before exposure: its threshold is divided by the
    // exposure so what glows is decided on the displayed level.
    bloomThreshold: 1.35,
    bloomIntensity: 0.26,
  }),
  foliage: Object.freeze({
    // Wrapped diffuse: leaves lit through their own thickness.
    wrap: 0.4,
    // Light through the leaf toward a viewer looking into the sun.
    transmitColor: Object.freeze([1.15, 1.25, 0.4]),
    transmitGain: 0.22,
    transmitView: 1.5,
  }),
  shadow: Object.freeze({
    // Receiver offsets, in texels of the cascade sampled: along the normal and
    // toward the sun. The depth compare's own bias is in light-space depth.
    normalTexels: 1.8,
    sunTexels: 0.8,
    depthBias: 0.00003,
    // Cascade cross-fade width, as a share of the cascade's half-width.
    edgeFade: 0.07,
    // Light-space depth range around each cascade centre (metres): tall
    // casters and deep valleys inside it, precision kept.
    depthRangeM: 12000,
    // The cascade's centre leads the camera by this share of its half-width,
    // along the horizontal view direction: what is in front is covered first.
    leadShare: 0.55,
    // Visibility of a receiver past the last cascade (no shadow).
    farLit: 1,
  }),
});
