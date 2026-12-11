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
    // 0.35 read a third of a stop over the baseline at noon (ow-light-s1c);
    // 0.25 with the sun-facing meter below (noon then meters the sun, about
    // a quarter stop under the horizontal reading).
    baseStops: 0.25,
    // Partial adaptation: a dim scene opens by this share of the stops it is
    // darker by, so night stays night and golden hour stays warm and low.
    // The ceiling keeps dusk and night 4 to 5 stops under noon on screen: at
    // 2.6 the night read 3 stops under noon and golden hour washed out
    // (capture ow-light-s1b).
    adapt: 0.45,
    minStops: -1.0,
    maxStops: 1.4,
    // The meter's share of a sun-facing surface (exposure.js meterIlluminance).
    // 1: the meter reads what a surface facing the sun receives, so a low sun
    // still exposes like day (the reference holds day exposure until the sun
    // is near the horizon). At 0.5 golden hour exposed 0.67 stops over noon
    // and read as a grey veil (capture s2a, powell-sun 7 deg).
    sunFacingShare: 1.0,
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
  // The display look, inside the curve: AgX's own look slot, between the
  // sigmoid and the outset (lib/fly/light/post.js OwToneEffect). A fixed
  // S-curve pivoted on mid-grey and a saturation about the luma; no
  // time-of-day input (the grade it replaces on this path was keyed by the
  // clock). The reference's tone stage uses 0.45 and 1.2.
  display: Object.freeze({
    contrast: 0.45,
    saturation: 1.2,
  }),
  foliage: Object.freeze({
    // Wrapped diffuse: leaves lit through their own thickness. 0.4 (the
    // reference's) lit the top of every crown at 0.46 of the full sun under a
    // 7 degree sun, four times the ground beside it: at golden hour the
    // crowns glowed like lamps (s2b). 0.2 keeps a soft terminator.
    wrap: 0.2,
    // Light through the leaf toward a viewer looking into the sun.
    transmitColor: Object.freeze([1.15, 1.25, 0.4]),
    transmitGain: 0.22,
    transmitView: 1.0,
    // The crown shadows itself: the sun reaches the far side of a crown only
    // through the leaves in front of it, dimmed and greened to `through`. The
    // share that arrives directly runs from 0 to 1 as the leaf normal turns
    // from crownShadow[0] to crownShadow[1] against the sun (n.l). Without
    // it every backlit crown glowed yellow-green at golden hour (s2a).
    through: Object.freeze([0.1, 0.16, 0.03]),
    crownShadow: Object.freeze([-0.1, 0.4]),
  }),
  // The cloud layer's shadow on the sun (lib/fly/light/cloud-pass.js): one
  // map of optical depth along the sun's rays through the layer.
  cloudShadow: Object.freeze({
    // Texels a side and half-width (metric metres): 125 m texels, a little
    // past the cloud march's own 22 km reach.
    size: 384,
    halfM: 24000,
    // Density samples across the layer per texel.
    steps: 8,
    // Extinction per metre per unit density: the living clouds' key
    // extinction (lib/fly/living-clouds.js uLivLight.x), so the ground's
    // shadow and the cloud's own shading are one medium.
    sigma: 0.0031,
    // Frames between draws: the field drifts at the wind's speed.
    every: 2,
    // Below this sun height (about 2 degrees) the map is off: the direct sun
    // is all but gone and the plane crossing runs to the horizon.
    minSunY: 0.035,
    // The reference's light under cloud: transmittance plus a forward glow,
    // glow[0] / (1 + glow[1] od + glow[2] od^2) of what is not transmitted.
    glow: Object.freeze([0.22, 0.12, 0.01]),
    // The map fades to clear over its last 15 % of half-width.
    edgeFade: 0.85,
  }),
  // Temporal anti-aliasing (lib/fly/light/taa.js). On with the preset's
  // `taa` (oneWorldTune('light').taa === false keeps SMAA instead).
  taa: Object.freeze({
    // Halton(2,3) jitter, this many frames before it repeats.
    sequence: 8,
    // The current frame's share at rest, and its ceiling once the history
    // has moved motionPx pixels (a moving view keeps less of an old frame).
    blend: 0.1,
    motionPx: 8,
    // 0.3 kept 70 % of a history resampled at a new sub-pixel offset every
    // frame of a moving view (capture s2e at about 1 frame a second:
    // near-field sharpness 9.8 with TAA against 16.4 without).
    motionBlend: 0.5,
    // The displayed frame (never the history) is sharpened by this share of
    // its 5-tap Laplacian, clamped to its own neighbourhood's range.
    sharpen: 0.2,
    // History clip: the current 3x3 neighbourhood's mean +- clipGamma sigma.
    clipGamma: 1.25,
    // Nearer than this (scene units) a pixel rides with the camera: the
    // player's aircraft in the chase view (30 m behind it by default, times
    // the cinematic chase distance and the Mercator scale), the cockpit.
    attachedM: 150,
    // A camera that jumps further than this in one frame, or turns more than
    // cutDeg, is a cut: the history is dropped.
    cutM: 500,
    cutDeg: 25,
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
