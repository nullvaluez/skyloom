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
    // 0.3 read as an overcast afternoon at +2.8 stops (capture ow-light-s1b).
    moonIlluminance: 0.15,
    moonColor: Object.freeze([0.62, 0.74, 1.0]),
    // Airglow and starlight: what is left on the ground with no moon.
    airglow: Object.freeze([0.0035, 0.0062, 0.012]),
    // Weather in the medium: the Mie extinction (per metre, at the ground,
    // scale height mieHeightM) a full overcast / thick fog adds to the clear
    // air the atmosphere's tables already hold. Its in-scatter is the sky in
    // that direction (lib/fly/light/post.js).
    weatherMie: Object.freeze([0.000051, 0.00024]),
    mieHeightM: 1200,
  }),
  exposure: Object.freeze({
    // The scene illuminance (horizontal surface, luminance) that renders at
    // the base exposure: a clear sun 45 degrees up.
    refIlluminance: 3.2,
    // 0.35 read a third of a stop over the baseline at noon (ow-light-s1c).
    baseStops: 0.15,
    // Partial adaptation: a dim scene opens by this share of the stops it is
    // darker by, so night stays night and golden hour stays warm and low.
    // The ceiling keeps dusk and night 4 to 5 stops under noon on screen: at
    // 2.6 the night read 3 stops under noon and golden hour washed out
    // (capture ow-light-s1b).
    adapt: 0.45,
    minStops: -1.0,
    maxStops: 1.4,
    // The meter's share of a sun-facing surface (exposure.js meterIlluminance).
    sunFacingShare: 0.5,
    // Damping in log space (seconds); a jump bigger than snapStops (a warp, a
    // time pin) is taken at once.
    tauSec: 1.4,
    // 0.75: a time pin from noon to night (1.1 stops) is a jump, not a fade;
    // weather and the sun's own motion change the target far more slowly.
    snapStops: 0.75,
    // Bloom sees the frame before exposure: its threshold is divided by the
    // exposure so what glows is decided on the displayed level.
    bloomThreshold: 1.35,
    bloomIntensity: 0.26,
  }),
  // The display finish after the curve: a fixed midtone contrast and a
  // vibrance on unsaturated colour. No time-of-day input (the grade it
  // replaces on this path was keyed by the clock).
  display: Object.freeze({
    contrast: 0.3,
    vibrance: 0.25,
  }),
  foliage: Object.freeze({
    // Wrapped diffuse: leaves lit through their own thickness.
    wrap: 0.4,
    // Light through the leaf toward a viewer looking into the sun.
    transmitColor: Object.freeze([1.15, 1.25, 0.4]),
    transmitGain: 0.22,
    transmitView: 1.5,
    // The whole transmitted term's share of the front-lit diffuse: at 1 a
    // backlit crown read twice as bright as a sunlit one (golden hour,
    // capture ow-light-s1b); at 0.3 it is a rim.
    transmitScale: 0.3,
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
