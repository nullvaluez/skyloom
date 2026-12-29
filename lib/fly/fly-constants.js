/**
 * Every Fly-mode tunable in one place. Units are SI (meters, seconds,
 * radians unless a name says otherwise). Lambdas are exponential-smoothing
 * rates used as: x += (target - x) * (1 - Math.exp(-lambda * dt)).
 */

// ---------------------------------------------------------------------------
// Rendering / canvas
// ---------------------------------------------------------------------------

export const CANVAS = {
  fov: 62, // base FOV in degrees; widens with speed (see CAMERA.fovBoost)
  near: 2.5,
  far: 600000, // 600 km — requires reversed depth buffer (three r184+)
  dprMax: 1.5, // DPR cap is the single biggest iGPU lever
  // The Ultra preset on desktop renders native up to 2x (Retina / 200 % scaled
  // displays). Ultra only starts on a high-class GPU, and the governor still
  // sheds render scale (after Ultra's cloud rung) if frame time slips.
  ultraDprMax: 2,
  dprMin: 1,
  dprStep: 0.25,
};

// Performance budgets for Fly-mode quality targets (see PerformanceMonitor DPR).
// Round 8 (P7): raised for the stylized-premium night city. Draw accounting:
// round-7 measured 312–350 + ~50 shadow-pass draws + 9 landmark monuments + 1
// hero halo + 1 player nav-light draw ≈ ~410 worst case vs the 450 gate. The
// roof-detail geometry (P2) drives triangles 1.5M → 2.2M. Low tier holds ~350
// (shadows off ≈ −50, halo off, DOF off). Baked geometry is tier-INDEPENDENT
// (no worker detail flag); the documented fallback if the low-tier soak
// regresses is halving ROOFS.*.maxPerChunk globally, not a tier-forked worker.
export const PERF_BUDGET = {
  // R8 fix round: 450 → 470 — measured 461 (verify-roofs, Levittown, high
  // tier, shadows armed): the design's +50 shadow-pass estimate was low.
  // The soak's gpuFrameMs stays the real perf gate; this only sizes the
  // harness draw ceilings (gated at budget+10 composer slack = 480).
  drawCalls: 470, // medium/high (shadow pass + monuments + fleet lights)
  drawCallsLow: 350, // low tier: shadows off, halo off, DOF off
  triangles: 2_200_000, // roof-detail growth (P2); worker geometry tier-independent
  textureBytes: 300 * 1024 * 1024,
  gpuFrameMs: 12,
};

// ---------------------------------------------------------------------------
// Flight model (arcade kinematic)
// ---------------------------------------------------------------------------

export const FLIGHT = {
  // Max commanded rates (deg/s — converted at use site)
  maxPitchRateDeg: 45,
  maxRollRateDeg: 110,
  maxYawRateDeg: 20,
  rateLambda: 5, // input → rate easing
  bankLambda: 3, // auto-bank blend
  maxBankDeg: 70,

  // Speed presets (m/s): slow ~117kt sightseeing, cruise, boost (intercept)
  speeds: { slow: 60, cruise: 180, boost: 750 },
  accel: 40, // m/s^2 toward preset
  highSpeedTurnCutover: 400, // m/s — above this, turn rates halve

  // Vertical envelope
  floorClearance: 50, // never below terrain + this
  floorSoftZone: 150, // descent rate scales to 0 across this band above floor
  ceiling: 15000,
  ceilingSoftZone: 1000, // thrust fades above ceiling - softZone

  // Assists
  autoLevelIdleSec: 1.5,
  autoLevelMaxBankDeg: 30, // never auto-level past intentional banks
  autoLevelRateDeg: 25, // deg/s roll toward level

  // Input shaping
  mouseDeadzone: 0.025, // fraction of screen radius
  mouseExpo: 1.8,
};

// ---------------------------------------------------------------------------
// Chase camera
// ---------------------------------------------------------------------------

export const CAMERA = {
  offset: { x: 0, y: 8, z: 30 }, // behind + above, plane-local
  boostOffsetScale: 1.18, // lengthen follow distance at boost
  posLambda: 4,
  lookLambda: 9,
  lookAheadM: 50,
  bankShare: 0.42, // camera takes this fraction of plane bank
  fovBoost: 16, // fov = base + boost * (speed/boostMax)^1.5
  fovLambda: 2,
  freeLookLambda: 10,
  freeLookSnapbackSec: 0.7,
  // Round 7: RMB free-look is a true orbit around the plane (full 360° yaw,
  // camera AIMS AT the plane — the old rig kept the look-ahead target, so a
  // 180° drag faced away from your own aircraft).
  freeLook: {
    yawRate: 7, // rad per screen-width of drag — one cross-screen drag ≈ 400°
    pitchRate: 3.5, // rad per screen-height
    maxPitchRad: 1.5, // upward orbit clamp (~86° — near top-down)
    minPitchRad: -0.35, // downward: enough to see the belly against the sky
    orbitAimUpFrac: 0.5, // look target = plane + offset.y * this
    blendLambda: 10, // chase↔orbit pose blend rate (1/s)
  },
  shakeSpeedFraction: 0.8, // shake only above this fraction of boost
  shakeMaxDeg: 0.2,
  // Round 6 cinema cam (C while intercept/formation is flying): wing view
  // abeam the player↔target midpoint with a slow orbital drift.
  cinema: {
    rangeK: 1.6, // camera range = pair separation × this…
    minRangeM: 120, // …never closer than this
    aboveM: 25, // camera height over the pair midpoint
    groundClearM: 40, // hard floor over terrain
    orbitRate: 0.05, // rad/s drift around the pair
    posLambda: 2.2,
    lookLambda: 5,
  },
};

// ---------------------------------------------------------------------------
// World / coordinates
// ---------------------------------------------------------------------------

export const WORLD = {
  rebaseDistance: 10000, // floating-origin rebase threshold (m)
  trafficDisplayScale: 1.75, // models drawn oversized; positions exact
};

// ---------------------------------------------------------------------------
// Live traffic (polling + dead reckoning)
// ---------------------------------------------------------------------------

export const TRAFFIC = {
  // 3s keeps dead-reckoning smooth while cutting upstream pressure vs 2s
  // (community aggregators 420/429 under sustained 2s load).
  pollIntervalMs: 3000,
  // 100nm ≈ 185km — 7× the model LOD radius. 200nm payloads around NYC
  // (~1000 aircraft) proved heavy enough to trip adsb.lol timeouts/limits.
  pollDistNm: 100,

  // Dead-reckoning correction blending
  blendMaxErrorM: 400, // beyond this, snap instead of blend
  blendDurationSec: 1,
  altBlendDurationSec: 2,
  arcTrackThresholdDeg: 2, // Δtrack above this → arc extrapolation
  snapOpacityDipMs: 300,

  // Stale ladder (seconds since last position fix)
  staleDimSec: 15,
  staleFreezeSec: 30,
  staleRemoveSec: 60,
  // When no feed answers at all, everybody flies on as last seen: from so many
  // seconds after the last answer, for so many at most.
  quietAfterSec: 6,
  quietMaxSec: 300,
  // Skew samples further than this from the estimate = the multi-source
  // proxy rotated to an upstream with a different clock → re-baseline
  // (shift stored timestamps) instead of letting every track age 60s in
  // one frame and mass-delete the sky.
  clockJumpSec: 10,

  // LOD
  modelLodDistanceM: 25000, // full 3D model inside; billboard beyond
  maxLabels: 15,
  pickPoolSize: 64, // hover/inspect hit-tests cover this many nearest (labels stay 15)

  // Rendering (instanced meshes)
  maxPerArchetype: 224, // instance pool per archetype InstancedMesh
  maxBillboards: 512, // shared far-LOD billboard pool
  billboardSizeM: 90, // far-LOD sprite edge, world meters (pre display scale)
  fakeBankMaxDeg: 30, // bank inferred from turn rate, clamped
  yawLambda: 4, // render-yaw slerp toward velocity heading
  removeFadeSec: 1, // shrink-out duration past staleRemoveSec

  // Round 13 Phase 2 — traffic PRESENCE over dark ground. Low traffic over the
  // toy ink world / night satellite read as black cutouts (lit hulls × dim
  // moonlight ≈ 0). This over-drives the EXISTING per-instance tint channel
  // (instanceColor, no new uniform) so the hull's diffuse multiply lands above
  // black — a brightness FLOOR. Toy is always dark; satellite ramps the lift in
  // only as the sun sets (sun.frac → 0), so bright daylight imagery is untouched
  // (gain 1 at/above satDayFrac keeps the certified day look byte-identical).
  hullPresence: { toy: 1.75, satelliteNight: 1.55, satDayFrac: 0.35 },
  // Round 13 Phase 2 — far-LOD billboard sprite. The shared billboard pool drew
  // untextured 1×1 quads (colored squares at range, review gap A1#9). A
  // procedural soft-glow sprite with a faint wing/fuselage cross is generated to
  // a CanvasTexture at startup and set as the material map — SAME instanced draw,
  // now reading as a distant aircraft glint instead of a pixel block.
  billboardSprite: true,

  // Round 8.5 (H1): drawn-frame render lift (track.ryd — see
  // TOY_WORLD.airFrameFollowsDrawnGround). The ground under each airborne
  // track is re-sampled at most this often (also the retry cadence while
  // DEM hasn't streamed), and the applied lift eases toward the sampled
  // target at this per-second rate so terrain-relief changes under a
  // moving plane never pop its render altitude.
  renderLiftRefreshSec: 2,
  renderLiftLambda: 1.2,
};

// Round 8 (P6): aircraft navigation lights. Traffic models get emissive
// octahedra BAKED into the merged geometry at load (aEmissive vec4, rgb +
// mode in w — model-loader.js) and animated by the applyNavLights shader
// layer (world-bend.js, uNavT clock); the player gets the same colors as an
// additive Points strobe (PlayerPlane). Phases are hashed per model+light
// so the fleet never blinks in unison.
export const NAV_LIGHTS = {
  sizeM: 0.35, // octahedron half-extent, real meters (pre display scale)
  strobeHz: 1.2, // wingtip white strobe rate
  strobeDuty: 0.06, // strobe on-fraction (short camera-flash pop)
  beaconHz: 0.9, // belly beacon blink rate (slower, longer duty)
  port: '#ff3b30', // left wingtip, steady red
  starboard: '#2eff6a', // right wingtip, steady green
  tail: '#ffffff', // tail logo light, steady white (also the strobe color)
  beacon: '#ff2d55', // belly anti-collision beacon, blinking
};

// Round 13 Phase 2 — the HERO jet. All four review agents flagged the player
// plane as the flattest object on screen in BOTH styles. Everything here is a
// load/clone-time or PLANE-LOCAL effect: the GLB on disk is untouched, and the
// player renders near the rebased origin (bend negligible) so NONE of it needs
// a world-bend patch. Live-tunable; USER sign-off pending (FLY_ROUND13 §Phase2).
export const PLAYER = {
  // Hull material grade on the mounted CLONE (PlayerPlane): every hull mesh
  // becomes MeshPhysical (clearcoat + lower roughness so the sun/HDRI carve a
  // real specular instead of the matte GLB), PLUS a per-style FRESNEL rim added
  // as emissive — sun-white in satellite (a hot daylight edge), moon-cool in toy
  // (a cold edge that clears TOY.bloomThreshold at the silhouette). The canopy
  // keeps the round-8 glossy swap (glassier still). rimPower shapes the falloff.
  hull: {
    roughness: 0.42, // was the GLB's ~0.5–0.8 matte
    metalness: 0.32,
    clearcoat: 0.65,
    clearcoatRoughness: 0.28,
    envMapIntensity: 1.25,
    canopy: { roughness: 0.08, metalness: 0.0, envMapIntensity: 1.6, clearcoat: 1.0 },
    rimPower: 2.6,
    byStyle: {
      satellite: { rim: '#ffffff', rimStrength: 0.4 }, // hot sun-white edge
      toy: { rim: '#bcd4ff', rimStrength: 1.25 }, // cold moonlit edge, clears bloom
    },
  },
  // TRUE on-model nav/strobe lights — the ONE additive Points draw (+1). Per-
  // style emit so the colored lights clear the bloom threshold and GLOW at
  // night/toy (red/green luma is low; ×emit pushes them over; satellite daylight
  // keeps them modest). Double-flash strobes: two quick pops (gap apart) then a
  // long dark gap — the real-world airliner strobe cadence.
  navLights: {
    sizeM: 1.15, // additive point size, world m (was 0.8) — reads at chase range
    steadyEmit: { satellite: 1.5, toy: 2.6 }, // port/starboard steady brightness
    strobeEmit: { satellite: 2.4, toy: 3.6 }, // white tail/wingtip strobe peak
    beaconEmit: { satellite: 1.4, toy: 2.4 }, // belly anti-collision beacon
    strobeHz: 0.7, // full double-flash cycles per second (~1.4s period)
    strobeGap: 0.11, // cycle fraction between the two pops of a double-flash
    strobeDuty: 0.05, // each pop's on-fraction
    beaconHz: 0.85,
    beaconEmber: 0.28, // dim floor between beacon blinks (matches traffic)
  },
  // Throttle-driven afterburner: a 2-tone toon flame (hot core + orange sheath)
  // child of the plane group behind the tail, +2 draws WHEN LIT (visible=false
  // → 0 draws at cruise, so the draw-gated harness scenes — which never boost —
  // are unaffected). Throttle is read from flight.speed (the HUD's own speed
  // source, not a per-frame store subscription): OFF at cruise (180), ramping to
  // a FULL bloom-clearing flame near boost (750). Plane-local, no world-bend.
  afterburner: {
    startMps: 250, // flame begins just above cruise
    fullMps: 720, // full flame near the 750 boost preset
    lengthM: 15, // core cone length at full throttle (world m, pre model scale)
    coreRadiusM: 1.05,
    sheathRadiusM: 1.9,
    coreColor: '#cfe8ff', // hot blue-white core (clears both bloom thresholds)
    sheathColor: '#ff7a24', // orange toon sheath
    coreOpacity: 0.95,
    sheathOpacity: 0.55,
    idleFrac: 0.14, // minimum lit length fraction once forming (subtle stub)
    flickerHz: 34, // length jitter for a live flame
    flickerAmp: 0.12,
  },
  // Satellite player ground-contact shadow. The plan's first choice was to flip
  // the EXISTING toy ortho shadow rig on for satellite, but that needs every
  // streaming satellite TILE set receiveShadow=true — per-fragment shadow
  // sampling across the whole terrain in the perf-sensitive DEFAULT style (a
  // fill-rate cost the draw gate can't see, exactly what the R11 satellite
  // perf-floor guards) plus a recompile on the hot tile path. Instead: a 1-draw
  // soft contact blob under the player (the cloud-shadow disc technique), bend-
  // anchored, faded out with AGL. Player castShadow is still enabled on the
  // clone so the TOY rig — whose receiver plane already exists — finally casts
  // the hero's own shadow for free. See FLY_ROUND13 §Phase2 for the measurement.
  groundShadow: {
    blobColor: '#0a0f16',
    blobOpacity: 0.34, // peak (low AGL)
    blobRadiusM: 26, // disc radius, world m (≈ the fighter's footprint ×~1.3)
    aglFadeStartM: 900, // full blob below this
    aglFadeEndM: 2200, // gone above this (mesh hidden → 0 draws)
    minTier: 'medium', // low tier: no blob (perf floor, mirrors the toy rig)
  },
};

// ---------------------------------------------------------------------------
// Round 17 "Your Wings" — THE PLAYER HANGAR
// ---------------------------------------------------------------------------

/**
 * Per-aircraft tuning for the selectable fleet. The manifest (ids, names,
 * GLB urls, measured targetLenM/yawFixRad) lives in lib/fly/player-aircraft.js;
 * resolveAircraft merges the base speeds, limits and camera settings with
 * each aircraft's handling, roll authority and recording profile. The fighter
 * inherits the base FLIGHT envelope without a separate byId entry.
 *
 * `enabled: false` is the one-line rollback: the PauseMenu button disappears
 * and resolveInitialAircraft() becomes a no-op, so every player flies the
 * fighter again and nothing else in the round changes shape.
 */
export const HANGAR = {
  enabled: true,

  // Fighter-equivalent fallbacks for the fields that have no home in the
  // round-16 constants (the fighter's own values, so they ARE the defaults).
  defaults: {
    cameraOffsetScale: 1, // chase rig standoff multiplier (20 m airframe = 1×)
    afterburnerScale: 1, // afterburner cone size multiplier
  },
  audioDefaults: {
    thrumHz: 26, // 'prop' tremolo rate when a profile omits it
    thrumDepth: 0.55, // LFO swing as a fraction of AUDIO.engineMaxGain
  },

  // Stat-bar normalizers for the hangar UI (bars are value/max, clamped 0..1).
  bars: {
    maxSpeedMps: 750, // the fastest airframe in the fleet
    maxAgilityDeg: 50, // max of the pitch-rate column
    maxLenM: 70, // the longest airframe (cargo)
  },

  byId: {
    bane: {
      flight: {
        speeds: { slow: 76, cruise: 210, boost: 530 }, accel: 28,
        maxPitchRateDeg: 28, maxYawRateDeg: 13, maxBankDeg: 56, ceiling: 18500, cameraOffsetScale: 2,
      },
      afterburner: { enabled: false },
      contrail: { enabled: true, twin: true, engineSpanM: 8.46, backM: 6.1 },
      shadowRadiusM: 46,
      audio: { mode: 'jet', hzMul: 0.72, gainMul: 0.75, subMul: 1.25 },
    },
    shrike: {
      flight: {
        speeds: { slow: 68, cruise: 217, boost: 785 }, accel: 49,
        maxPitchRateDeg: 53, maxYawRateDeg: 23, maxBankDeg: 79, ceiling: 18200, cameraOffsetScale: 1.06,
      },
      afterburner: { enabled: true, startMps: 257, fullMps: 730, scale: 1.08, radius: 0.49 },
      contrail: { enabled: true, twin: true, engineSpanM: 3.02, backM: 9.4 },
      shadowRadiusM: 25,
      audio: { mode: 'jet', hzMul: 1.02 },
    },
    military: {
      flight: {
        speeds: { slow: 65, cruise: 200, boost: 750 },
        accel: 45,
        maxPitchRateDeg: 50,
        maxYawRateDeg: 22,
        maxBankDeg: 75,
        ceiling: 16500,
        cameraOffsetScale: 0.95,
      },
      afterburner: { enabled: true, startMps: 260, fullMps: 720, scale: 1 },
      contrail: { enabled: true, twin: false, engineSpanM: 0, backM: 10 },
      shadowRadiusM: 24,
      audio: { mode: 'jet', hzMul: 1.06 },
    },
    'warbird-jet': {
      flight: {
        speeds: { slow: 55, cruise: 160, boost: 420 },
        accel: 32,
        maxPitchRateDeg: 42,
        maxYawRateDeg: 22,
        maxBankDeg: 70,
        ceiling: 12000,
        cameraOffsetScale: 0.85,
      },
      afterburner: { enabled: true, startMps: 200, fullMps: 400, scale: 0.7 },
      contrail: { enabled: true, twin: false, engineSpanM: 0, backM: 8 },
      shadowRadiusM: 16,
      audio: { mode: 'jet', hzMul: 1.12, gainMul: 0.9 },
    },
    'warbird-prop': {
      flight: {
        speeds: { slow: 45, cruise: 115, boost: 165 },
        accel: 18,
        maxPitchRateDeg: 40,
        maxYawRateDeg: 24,
        maxBankDeg: 70,
        ceiling: 8500,
        cameraOffsetScale: 0.8,
      },
      afterburner: { enabled: false },
      contrail: { enabled: false },
      shadowRadiusM: 14,
      audio: { mode: 'prop', thrumHz: 24, hzMul: 0.85 },
    },
    prop: {
      flight: {
        speeds: { slow: 30, cruise: 60, boost: 95 },
        accel: 10,
        maxPitchRateDeg: 30,
        maxYawRateDeg: 16,
        maxBankDeg: 55,
        ceiling: 5500,
        cameraOffsetScale: 0.75,
      },
      afterburner: { enabled: false },
      contrail: { enabled: false },
      shadowRadiusM: 13,
      audio: { mode: 'prop', thrumHz: 30 },
    },
    glider: {
      flight: {
        speeds: { slow: 22, cruise: 38, boost: 58 },
        accel: 5,
        maxPitchRateDeg: 26,
        maxYawRateDeg: 13,
        maxBankDeg: 60,
        ceiling: 11000,
        cameraOffsetScale: 0.75,
      },
      afterburner: { enabled: false },
      contrail: { enabled: false },
      shadowRadiusM: 12,
      audio: { mode: 'wind' }, // engine gain forced to 0 — pure airflow
    },
    bizjet: {
      flight: {
        speeds: { slow: 55, cruise: 150, boost: 255 },
        accel: 24,
        maxPitchRateDeg: 35,
        maxYawRateDeg: 15,
        maxBankDeg: 60,
        ceiling: 14000,
        cameraOffsetScale: 1,
      },
      afterburner: { enabled: false },
      contrail: { enabled: true, twin: true, engineSpanM: 3, backM: 11 },
      shadowRadiusM: 24,
      audio: { mode: 'jet', hzMul: 1.1, gainMul: 0.85 },
    },
    airliner: {
      flight: {
        speeds: { slow: 75, cruise: 240, boost: 310 },
        accel: 14,
        maxPitchRateDeg: 20,
        maxYawRateDeg: 8,
        maxBankDeg: 35,
        ceiling: 13000,
        cameraOffsetScale: 2.4,
      },
      afterburner: { enabled: false },
      contrail: { enabled: true, twin: true, engineSpanM: 22, backM: 34 },
      shadowRadiusM: 62,
      audio: { mode: 'heavy', hzMul: 0.7, subMul: 1.3 },
    },
    cargo: {
      flight: {
        speeds: { slow: 75, cruise: 250, boost: 310 },
        accel: 12,
        maxPitchRateDeg: 18,
        maxYawRateDeg: 7,
        maxBankDeg: 30,
        ceiling: 13500,
        cameraOffsetScale: 2.8,
      },
      afterburner: { enabled: false },
      contrail: { enabled: true, twin: true, engineSpanM: 30, backM: 42 },
      shadowRadiusM: 78,
      audio: { mode: 'heavy', hzMul: 0.62, subMul: 1.4 },
    },
    // Aircraft-specific game envelopes, not flight-manual performance.
    f35: {
      flight: { speeds: { slow: 65, cruise: 200, boost: 545 }, accel: 44,
        maxPitchRateDeg: 48, maxYawRateDeg: 22, maxBankDeg: 75,
        ceiling: 16000, cameraOffsetScale: 0.9 },
      afterburner: { enabled: true, startMps: 255, fullMps: 520, scale: 0.9, radius: 0.59 },
      contrail: { enabled: true, twin: false, engineSpanM: 0, backM: 8 },
      shadowRadiusM: 20,
      audio: { mode: 'jet', recording: {
        url: '/audio/immersive/f35a-engine-states.flac', coreStart: 6.25, exhaustStart: 12.75,
      } },
    },
    c17: {
      flight: { speeds: { slow: 68, cruise: 220, boost: 265 }, accel: 14,
        maxPitchRateDeg: 22, maxYawRateDeg: 9, maxBankDeg: 38,
        ceiling: 13700, cameraOffsetScale: 2.3 },
      afterburner: { enabled: false },
      contrail: { enabled: true, twin: true, engineSpanM: 25, backM: 12 },
      shadowRadiusM: 60,
      audio: { mode: 'heavy', hzMul: 0.65, subMul: 1.4 },
    },
    concorde: {
      flight: { speeds: { slow: 85, cruise: 250, boost: 605 }, accel: 21,
        maxPitchRateDeg: 24, maxYawRateDeg: 10, maxBankDeg: 45,
        ceiling: 18300, cameraOffsetScale: 2.4 },
      afterburner: { enabled: true, startMps: 290, fullMps: 560, scale: 0.72 },
      contrail: { enabled: true, twin: true, engineSpanM: 12, backM: 17 },
      shadowRadiusM: 54,
      audio: { mode: 'jet', hzMul: 0.85, gainMul: 1.05, subMul: 1.2 },
    },
    // Umbra, the original stealth flying wing: a 44 m span that glides through
    // turns, steady in pitch and roll, yet quick in a straight line. No burner
    // (stealth), twin contrails from the two buried exhaust slots, low hum.
    'flying-wing': {
      flight: {
        speeds: { slow: 70, cruise: 215, boost: 560 },
        accel: 30,
        maxPitchRateDeg: 32,
        maxYawRateDeg: 14,
        maxBankDeg: 62,
        ceiling: 16000,
        // Height/lift of the chase rig. Distance is fitted to the measured span
        // (camera-framing.js); between the Meridian (21 m span) and the
        // Stratoliner (59 m) rigs.
        cameraOffsetScale: 1.8,
      },
      afterburner: { enabled: false },
      contrail: { enabled: true, twin: true, engineSpanM: 10.2, backM: 5 },
      shadowRadiusM: 40,
      audio: { mode: 'jet', hzMul: 0.8, gainMul: 0.75, subMul: 1.25 },
    },
  },
};

// ---------------------------------------------------------------------------
// HUD overlays (labels + minimap)
// ---------------------------------------------------------------------------

export const LABELS = {
  minDistM: 350, // suppress label when practically on top of it
  occlusionMinDistM: 2500, // nearer targets skip the terrain LOS check
  occlusionMarginM: 15, // terrain must top the sightline by this to dim
  cellW: 96, // declutter grid (px)
  cellH: 48,
  offsetY: 16, // label offset below the projected point (px)
  poiHoverRadiusPx: 70, // cursor pick radius around a projected POI letter
};

export const MINIMAP = {
  sizePx: 168,
  rangeM: 60000, // radius shown (true meters)
  updateHz: 5,
  ringStepM: 20000,
};

// ---------------------------------------------------------------------------
// Warp (teleport to an inspected aircraft) + inspect modal
// ---------------------------------------------------------------------------

export const WARP = {
  behindM: 650, // arrive this far behind the target, along its track
  aboveM: 60,
  speedPadMps: 25, // arrive at target groundspeed + this
  flashMs: 900, // DOM white-flash duration masking tile stream-in
  hoverRadiusPx: 56, // pointer pick radius around a projected aircraft
  hoverStickiness: 0.55, // current hover's distance is scaled by this (hysteresis)
  // Round 6 far-warp cinematic: warps beyond farKmThreshold get a held
  // streak→hold→reveal treatment instead of the bare 900ms flash — the
  // hold polls world readiness (toy chunk count / tile downloads) and
  // reveals when the destination has streamed in, capped so a slow network
  // can't trap the player behind the overlay.
  farKmThreshold: 100,
  far: {
    holdMinMs: 2200,
    holdMaxMs: 3500,
    revealMs: 180,
    readyChunks: 12, // toy: reveal once this many chunks are ready…
    readyFrac: 0.35, // …or this fraction of desired chunks
    readyDownloads: 3, // raster styles: reveal when tile downloads fall below
  },
};

// ---------------------------------------------------------------------------
// Procedural audio (WebAudio — no asset files)
// ---------------------------------------------------------------------------

export const AUDIO = {
  masterGain: 0.32,
  windMaxGain: 0.5, // filtered-noise wind bed at full speed
  engineMaxGain: 0.22, // sawtooth+sub engine hum
  uiGain: 0.5, // lock blips / clicks / warp sweep
  updateHz: 15, // how often gains/filters chase flight speed
};

// ---------------------------------------------------------------------------
// Targeting / gameplay
// ---------------------------------------------------------------------------

export const TARGETING = {
  acquireRangeM: 10000,
  acquireConeDeg: 10,
  releaseRangeM: 12000,
  releaseConeDeg: 15,
  minHoldSec: 0.5,
  infoCardRangeM: 2000,
  infoCardReleaseM: 3000,
  infoCardSuppressSec: 30,

  // Intercept autopilot
  interceptDecelStartM: 1000,
  interceptHandoffM: 400,
  interceptOverspeedMps: 15, // arrive at targetGS + this

  // Formation slot (plane-local to target: right, up, back)
  formationSlot: { right: 80, up: 20, back: 60 },
  formationLambda: 1.8,
  formationBreakDeflection: 0.5, // stick fraction that breaks formation
  formationBreakHoldSec: 0.3,
};

// ---------------------------------------------------------------------------
// Inspect card (round 8.5 §B — right-docked holo panel;
//               round 15 §A3 — registry identity + real bottom sheet)
// ---------------------------------------------------------------------------

export const INSPECT = {
  // One silent auto-retry after a failed WARP/CHASE click — covers the
  // scene-remount dead window (the bus usually re-registers within a frame
  // or two; 400ms is generous without feeling like a second click).
  actionRetryMs: 400,

  // Desktop right dock. R15: 420 → 440 to carry the registry identity block
  // (manufacturer + model + owner + country) without wrapping every line.
  // verify-inspect-actions gates the docked column at 380–460px — stay inside.
  panelW: 440,

  heroH: 210, // planespotters hero photo height (px), desktop
  heroHMobile: 170, // …and in the phone bottom sheet (vertical room is scarce)
  turntableH: 150, // secondary 3D-model section height when the photo leads

  // Phone bottom sheet: cap the sheet so the world stays visible above it.
  // svh (not vh) so a collapsing mobile URL bar doesn't jump the layout.
  sheetMaxSvh: 88,
  // Touch targets for WARP/CHASE in the sheet (px). 48 = the usual floor.
  sheetActionH: 50,
};

// ---------------------------------------------------------------------------
// Pilot Logbook (round 16 §A3 — the Spotter's Passport finally gets a surface)
// ---------------------------------------------------------------------------

export const LOGBOOK = {
  // Desktop panel width cap (px). The panel is min(94%, this) × min(92%, 720px)
  // over an Atlas-style scrim that stops short of the attribution strip. Wider
  // than the Atlas card would push the LOG rows past a comfortable scan width;
  // narrower wraps the type names.
  panelW: 980,
  // LOG tab window size. The passport persists up to 1000 spots; rendering all
  // of them is a 1000-node DOM churn on a machine that is also flying. One
  // page renders, an IntersectionObserver sentinel grows the window — no
  // virtualization dependency, no scroll handler, no per-frame work.
  pageSize: 80,
  // STATS activity strip length (days, UTC buckets — the same day key logSpot
  // writes). 4 weeks reads as a habit without needing a year of history.
  activityDays: 28,
};

// ---------------------------------------------------------------------------
// Sky / atmosphere (Phase 3)
// ---------------------------------------------------------------------------

export const SKY = {
  hdri: '/hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr', // CC0, Poly Haven
  // Brightest texel of the HDRI (scripts/hdr-sun.mjs): elevation 47.9° —
  // keeps the DirectionalLight aligned with the baked-in sun
  sunDirection: [0.555, 0.742, 0.377],
  sunIntensity: 2.2,
  hemiIntensity: 0.25, // HDRI supplies most ambient; hemi lifts terrain shadows
  envIntensity: 0.85,
  fogColor: '#c6d7e8', // blends distant terrain into the HDRI horizon band
  fogDensity: 0.0000075,
  bloomIntensity: 0.7, // daylight: bloom only for tracers/very bright specks
  bloomThreshold: 0.85,
  // Round 13 Phase 0 — filmic tone mapping (the app shipped with NO tone map:
  // the composer forced NoToneMapping and Effects.jsx never re-added one, so
  // every color/luma gate was calibrated on the linear→sRGB image). A/B'd
  // AgX vs ACES vs None with fixed-scene captures (scripts/r13-tonemap-*.png).
  // Mode is per style so the loser is one edit away; 'None' restores the
  // pre-R13 look. VERDICT (2026-07-19): ACES for BOTH styles — see below.
  toneMapping: {
    // A/B, quantitative + EYEBALL (the pixel metrics alone mislead here):
    //   None — punchy but CLIPS satellite highlights hard (noon Sierra 11%
    //          pure-white snow, 25% >220); the pre-R13 baseline.
    //   AgX  — kills clipping numerically (0%) but VISUALLY fogs BOTH styles:
    //          satellite imagery goes milky/low-contrast, the toy ink world
    //          lifts to a washed grey-navy with dull neon. AgX is built for
    //          scene-referred HDR renders; this app's content is display-
    //          referred (LDR Esri photos + a curated ink palette), so AgX
    //          over-desaturates and lifts blacks. Rejected on the eyeball.
    //   ACES — recovers the clipped snow/cloud highlight DETAIL (clip 11%→0)
    //          WITHOUT the milkiness, keeps the blue-sky punch and mid-tone
    //          contrast (midStd 40→42); over the toy world it deepens the
    //          ink-blacks a touch and reads slightly crisper/more electric —
    //          the certified neon intent preserved (nearly identical to None).
    // Pick: ACES both. It fixes satellite's real defect (highlight clipping)
    // and leaves/enhances the certified Neon look; AgX regressed both.
    byStyle: { satellite: 'ACES', toy: 'ACES', night: 'ACES' },
  },
  // Round 13 Phase 0 — satellite color grade (satellite had NO grade; toy has
  // four passes). HueSaturation + BrightnessContrast are static; the warm/cool
  // white balance rides runtime.sun.frac (sampled ~5s in Effects.jsx, never
  // per frame — the CloudField cadence). frac: 1 = local noon, ~golden = warm
  // peak, ~0 = deep-night cool. All three effects MERGE into one EffectPass
  // (0 extra draws). Live-tunable — USER CHECKPOINT #1.
  grade: {
    saturation: 0.08, // HueSaturation lift — imagery reads a touch richer
    brightness: 0.0, // BrightnessContrast brightness (kept neutral)
    contrast: 0.05, // gentle S-curve on top of the tone map
    goldenFrac: 0.32, // sun-frac of peak warmth (golden hour)
    warm: [1.05, 1.0, 0.93], // multiply at golden hour (warm the imagery)
    neutral: [1.0, 1.0, 1.0], // multiply at local noon
    cool: [0.96, 0.99, 1.05], // multiply at deep night (cool blue)
  },
  // Round 6 (Phase G): Day style dims toward the destination's LOCAL time
  // (coarse solar elevation from UTC + lon/15 — same "exactness doesn't
  // matter" stance as the atlas tz hints). Intensity-only: the authored
  // colors/fog stay untouched; night/toy styles are unaffected.
  dayCycle: {
    minSunFrac: 0.35, // floor: local midnight keeps 35% of the sun/hemi
    refreshSec: 60,
  },
  // Round 13 Phase 1 — satellite aerial DEPTH HAZE (aerial perspective). The
  // uHaze* channel already runs in every tile shader (world-bend.js) but was
  // hard-gated to max 0 outside toy (FlyScene ~424). Distant satellite ground
  // now recedes toward the LIVE atmosphere color across [startM, endM] of XZ
  // distance BEFORE the edge fade. The COLOR is driven per-frame from
  // SKY.altAtmo (the rim triple) so haze, fog, edge-fade AND the SkyDome band
  // all share ONE tone. startM sits past the near field so hillshade relief
  // still reads there (verify-sat-depth mean-Δ gate); endM sits under the 60km
  // fade start so the round-6 rim gates hold. `color` is only the boot fallback
  // (the -50 block overrides it with the live rim color each frame).
  haze: { startM: 16000, endM: 55000, max: 0.5, color: '#c6d7e8' },
  // Round 13 Phase 1 — satellite time-of-day + altitude ATMOSPHERE: the SINGLE
  // source for the rim triple (scene fog color = tile edge-fade + haze target =
  // SkyDome band) so all move TOGETHER per the round-6 rim rule. Driven
  // per-frame in FlyScene's -50 block (uniforms only, NO React state; only the
  // altitude term is expApproach-smoothed). `tod` = time-of-day keyframes
  // [frac, rim, void] interpolated by runtime.sun.frac; the rim colors track
  // the swapped puresky HDRIs at the horizon so the rimOnly dome band meets the
  // sky with no hard seam (verify-rim). The altitude cool-shift (× dayness so
  // night stays dark) cools/thins the rim toward highAlt* as eye AGL climbs and
  // FALLS fog density base→high — together this kills the FL300 "wet mirror"
  // horizon band (scripts/edge-08-day-fl300.png). Low-AGL DAY output IS the
  // certified round-11 look (rim #c6d7e8, void #33465c, fog 0.0000075).
  altAtmo: {
    tod: [
      { frac: 0.0, rim: '#101a30', void: '#0a1120' }, // deep night
      { frac: 0.14, rim: '#4a4258', void: '#221f30' }, // twilight
      { frac: 0.3, rim: '#d8b48a', void: '#5c4a4e' }, // golden hour (warm)
      { frac: 0.5, rim: '#c6d7e8', void: '#33465c' }, // day (round-11 certified)
      { frac: 1.0, rim: '#c6d7e8', void: '#33465c' }, // noon
    ],
    highAltRim: '#a7c3e0', // thinner high-atmosphere blue (gentle — seam-safe)
    highAltVoid: '#26405a',
    aglStartM: 2500, // below this = round-11 look (clamp)
    aglFullM: 9000, // fully cooled/thinned by cruise
    fogDensityBase: 0.0000075, // = fogDensity at low AGL (round-11)
    fogDensityHigh: 0.000003, // thinned at cruise (clears the murk band)
    daynessFrac: 0.5, // cool-shift authority ramps to full by this sun.frac
    smoothSec: 2.0, // expApproach time constant on the altitude term
  },
  // Round 13 Phase 1 — satellite time-of-day HDRI sky (satellite's first real
  // night since the Night style retired in R7). The visible sky is the drei
  // <Environment> HDRI; FlyScene swaps it on DISCRETE runtime.sun.frac buckets
  // (never per frame — each swap is a PMREM re-bake). dawn vs dusk splits on
  // runtime.sun.az (< 0 = morning). TOY stays UNCONDITIONAL noon (its moonlit
  // identity is certified). Files are 1K puresky (CC0, Poly Haven) except the
  // certified 2K day sky.
  hdriCycle: {
    dayFrac: 0.5, // frac ≥ this → day (kloofendal noon)
    nightFrac: 0.06, // frac < this → night
    day: '/hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr',
    dawn: '/hdri/qwantani_dawn_puresky_1k.hdr',
    dusk: '/hdri/qwantani_dusk_1_puresky_1k.hdr',
    night: '/hdri/qwantani_night_puresky_1k.hdr',
    // Per-bucket <Environment> intensities. env = IBL ambient (scene.
    // environmentIntensity), bg = visible-sky brightness (scene.
    // backgroundIntensity). The puresky HDRIs are bright in HDR (the moonlit
    // night sky reads as grey OVERCAST at full intensity), so dawn/dusk/night
    // dim BOTH — the ground darkens (env down) and the sky darkens (bg down)
    // so night reads as night, coherent with the dark fog rim. Day = 0.85/1.0
    // is the certified round-11 value (byte-identical day). NOTE: the
    // directional KEY light is only DIMMED by the day cycle (not re-colored) —
    // a cooler moonlit key is a Phase 2 follow-up.
    intensity: {
      day: { env: 0.85, bg: 1.0 },
      dawn: { env: 0.5, bg: 0.7 },
      dusk: { env: 0.5, bg: 0.7 },
      night: { env: 0.16, bg: 0.26 },
    },
    // Round 13 Phase 2 (P1 handoff): the directional KEY light was only DIMMED
    // by the day cycle at night, so night ground read as "dimmed daylight". Cool
    // the key COLOR per bucket at the SAME discrete cadence as the bucket swap —
    // moonlit blue at night, warm at dawn/dusk, white by day. This is a COLOR
    // move only (intensity stays on the day cycle, so verify-sun's noon/midnight
    // intensity gates are untouched). hemiSky cools alongside so shadowed faces
    // aren't lit warm-white under a blue key.
    keyColor: {
      day: '#ffffff',
      dawn: '#ffd7ad',
      dusk: '#ffc79a',
      night: '#9bb4e6', // cool moonlit blue
    },
    hemiSky: {
      day: '#cfe5ff',
      dawn: '#d9c3d6',
      dusk: '#d8bfae',
      night: '#5a6f9e', // dim cool sky fill at night
    },
  },
};

// "Night ops" scene mood for the CARTO dark map style — the airloom-exact
// look: a dark globe floating in a near-black navy void, neon tracers on top.
export const NIGHT = {
  background: '#070b18',
  fogColor: '#0e1630', // matches the sky dome's horizon band → seamless rim
  fogDensity: 0.0000058,
  // The CARTO tiles carry the darkness — but over-lighting them washes the
  // globe grey (1.5 read as fog) while starving them buries the street grid
  // (1.15 read as a black slab). This keeps the grid faintly alive while
  // the ground stays a dark mass against the void (airloom read).
  sunIntensity: 1.35,
  sunColor: '#c3cef0',
  hemiSky: '#4a5d8f',
  hemiGround: '#141721',
  hemiIntensity: 0.32,
  envIntensity: 0.2,
  bloomIntensity: 1.0, // tracers + white letters glow against the dark globe
  bloomThreshold: 0.62,
};

// "Toy World" scene mood — INK + ICE (FLY_GLOBE_REWORK §1.4, revised after
// user review: the synthwave cyan/magenta pass read "retro" and clashed
// with the red player jet). Near-black ink globe, ice-white street glow —
// the tracers and the plane carry all the color. Lighting stays near-full
// cool white so the toy-palette vertex colors read true (dark colors stay
// dark; the glowing values sit above the bloom threshold).
export const TOY = {
  background: '#070a14', // pre-dome fallback; the SkyDome is the real sky
  // Round 8 fix round: lifted to the DEPTH-HAZE color — city → haze → fog →
  // rim is now one monotone family (the old #131832 sat below the haze tone,
  // so the handoff dipped dark right where the rim glow should carry it).
  // Round-6 rim rule: this, GLOBE.rim.toy and PALETTE.fog move TOGETHER.
  fogColor: '#1a2246', // sits between ground and sky-horizon for a soft rim
  // Round 8 (P4): a touch denser to seat the new depth haze. ONLY the density
  // moves — fogColor stays unified with GLOBE.rim.toy and the edge-fade color
  // (round-6 rim lesson: the rim triple must shift together IF the color does).
  fogDensity: 0.00002, // was 0.000016
  // Round 8 (P4) "moonlit" key light: a cool high moon replaces the round-7
  // neutral fill. moonDirection is a high NW moon (long NE shadows); the
  // <directionalLight> AND the shadow-follow rig read it for toy via
  // MOODS.toy.lightDir instead of SKY.sunDirection. Essentially unit length
  // already (|v| ≈ 0.9994); the rig scales it ×2500 so the tiny slack is moot.
  moonDirection: [0.42, 0.6, -0.68],
  sunIntensity: 1.25, // moonlight key (round 7 was 1.05, flat neutral fill)
  sunColor: '#c8d4ff', // cool moonlight (was #e8edff)
  hemiSky: '#3d4670',
  hemiGround: '#1a1f38',
  hemiIntensity: 0.42, // lowered (was 0.55) so the directional moon shapes read
  envIntensity: 0.12,
  saturation: 0.05, // HueSaturation boost (0 = neutral)
  contrast: 0.08, // BrightnessContrast boost
  // Round 8 (P4): eased down — the city now EMITS far more (roof crowns,
  // window grids, monuments), so a lower bloom avoids blowing out to white.
  bloomIntensity: 0.9, // was 1.05
  bloomThreshold: 0.56, // was 0.52 — neon values still clear it; ground never does
  // Diorama camera (toy only): shallow tilt-shift band around the player
  dofFocusM: 700, // world units to the sharp band
  dofRangeM: 2600, // sharp band depth; blur grows beyond
  dofBokeh: 2.6,
  grainOpacity: 0.06,
  // Round 8 (P4): the player-following toon shadow is now ON — the moonlit key
  // casts readable long shadows over the neon city (the near-black ground
  // reads them against the lit facades; a new camera surface exposed how flat
  // the shadowless look was). The castShadow gate at FlyScene already carries
  // `qualityTier !== 'low'`, so LOW auto-disables the ~50-draw shadow pass with
  // no extra code. shadowMapSize is tier-gated: 2048 high-only (P7), 1024 on
  // medium (low = shadows off, so its size is moot).
  shadows: true,
  shadowMapSize: { medium: 1024, high: 2048 },
  shadowRadiusM: 800, // ortho half-extent around the player
  // Round 8 (P4) depth haze (aerial perspective): distant ground mixes toward
  // this cool haze color across [startM, endM] in the SHARED base fade patch
  // (world-bend.js), BEFORE the rim edge-fade. endM (13km) sits UNDER the toy
  // 14km fade band so the rim gates still hold. Off (max 0) outside toy.
  haze: { startM: 4000, endM: 13000, color: '#1a2246', max: 0.45 },
};

// Toy World vector chunks (FLY_TOYWORLD_REWORK §4) — quadtree rings around
// the player, radii in WORLD (mercator) units (≈ true m × 1/cos(lat); at NYC
// 8000u ≈ 6km true). Finer rings replace coarser ones with no gaps/overlap.
export const TOY_WORLD = {
  // Radii trimmed for the ≤350 draw budget (globe rework): the mini-planet
  // curvature drops the far edge below the horizon anyway.
  rings: [
    { z: 14, r: 8000, detail: 'full' },
    { z: 13, r: 18000, detail: 'mid' },
    { z: 12, r: 30000, detail: 'far' },
  ],
  // Round 12 "Neon Planet": 4th ring — ultra-far real geography (water/
  // landuse/major roads, NO buildings; the worker aliases 'ultra'→'far') so
  // the altitude-extended fade band (WORLD_EDGE.altHorizon) fades over real
  // world instead of exposing the void grid. Radius is DYNAMIC:
  // max(rings[2].r, liveBandEnd × slack) — at low altitude every z10 seed
  // tile descends into ring 3 and the desired set is byte-identical to
  // round 11. ONE hysteresis switch (on/offEndM vs the SMOOTHED band end)
  // flips BOTH this ring on and the z14 'full' ring down to fullShrinkR —
  // they pay for each other in the draw budget (you can't see building
  // detail from 4km+ AGL; the freed ~130 draws fund ~40-72 ultra draws).
  // slack ≥1.1 is a CORRECTNESS knob: it keeps the toy-chunk (elev×1.7)
  // → base-tile (true DEM) relief seam inside the 100%-faded zone.
  ultraRing: {
    enabled: true,
    z: 10,
    slack: 1.1,
    onEndM: 40000, // arm when the smoothed band end exceeds this (~13k ft)
    offEndM: 34000, // …disarm below this (6km hysteresis; no flapping)
    fullShrinkR: 4000, // z14 'full' ring radius while armed (8000 disarmed)
  },
  gridSegments: 12, // per-chunk elevation drape grid (12 → 13×13 samples)
  groundLift: 2.5, // toy ground plane rides this far above the tile mesh
  terrainExaggeration: 1.7, // toy relief drama (flight floor uses TRUE DEM)
  // Round 8.5 (H1): toy draws terrain at elev×1.7+2.5 but airborne traffic
  // flies at TRUE altitude — over relief planes read up to 0.7×elev too low
  // against the drawn ground (at a 600m-elevation field: ~420m). When true,
  // FlyScene feeds the traffic engine a render-lift sampler
  // (drawnGround − trueGround under each track) and every VISUAL consumer
  // reads the lifted track.ryd instead of the true track.ry — see
  // TRAFFIC.renderLiftRefreshSec. Player flight model / HUD AGL / data
  // readouts (alt ft, geo) stay TRUE-DEM. Satellite path is byte-identical
  // (lift 0). Flip false for a one-reload A/B.
  airFrameFollowsDrawnGround: true,
  buildings: {
    maxPerChunk: 700,
    maxPerChunkMid: 180,
    // Round 8 (P1) height mapping — real spread instead of a flat [9,90] clamp
    // that squashed a 541 m supertall to 90 m and made everything one height.
    minH: 9,
    smallBoostH: 15, // only true low-rises get the boost (was h<20 × 1.6)
    smallBoost: 1.35, // gentler than 1.6 — the old value inflated whole blocks
    kneeM: 110, // above the knee, height compresses instead of hard-clamping
    kneeSlope: 0.75, // supertalls read AS supertalls (541 m WTC → ~330 m)
    maxH: 330, // hard ceiling after the soft knee
    maxFootprintM2: 60000, // merged city blocks above this stay flat ground
    baseSinkM: 2.5, // walls extend below ground — no hover on draped slopes
    // Round 8 fix round (review A): the district-inference knobs, promoted
    // from vector-tile.worker.js literals so taste checkpoint 1 (height
    // knee + inferred downtown heights) is fully live-tunable. Per chunk:
    //   districtK = clamp(count(rawH ≥ tallMinH) / tallDiv, 0, 1) × 0.6
    //             + clamp(footprintCover / coverDiv, 0, 1) × 0.4
    // Missing-height inference (rawH 0 — note the worker treats the
    // tileset's synthesized render_height 5-with-no-height-tag as missing):
    //   lo = loBase + hash × loJit   (suburb jittered houses)
    //   hi = hiBase + hash × hiJit   (downtown inferred mid-rises)
    //   h  = lo + (hi − lo) × districtK × clamp(areaM2 / areaDiv, 0, 1)
    district: {
      tallDiv: 25, // tagged-tall count that saturates the "downtown" read
      coverDiv: 0.25, // footprint-cover fraction that saturates it
      tallMinH: 40, // tagged height (m) that counts as "tall"
      areaDiv: 1200, // footprint m² that saturates the big-lot inference
      loBase: 9,
      loJit: 6,
      hiBase: 18,
      hiJit: 46,
    },
  },
  trees: { maxPerChunk: 220, areaPerTreeM2: 2400, minR: 3.5, maxR: 7.5 },
  grass: { maxPerChunk: 320, areaPerM2: 900, minR: 1.4, maxR: 3.2 },
  maxBuilds: 6, // concurrent worker builds (fetch RTT dominates, not parse)
  finalizePerFrame: 2, // chunk GPU uploads per frame (spike guard)
  drapeBudgetMs: 1.5, // ms/frame spent sampling DEM for pending chunks
  // Minimum DEM tile zoom that must answer before a chunk's drape commits —
  // coarse fallback tiles produce wrong-height slab chunks otherwise.
  // Round 12: ultra chunks (z10, 40-120km out) accept the coarse DEM the
  // three-tile quadtree actually holds at that range — requiring z8 would
  // hold them ~30s (drapeMaxTries) for tiles that never stream.
  demZByDetail: { full: 11, mid: 9, far: 8, ultra: 7 },
  drapeMaxTries: 20, // ~30s of holding before accepting a coarse drape
  // Round 6: right after a long warp, accept a coarse drape after ~4.5s
  // instead of 30 — the world appears fast and the existing heal path
  // re-drapes chunks once real DEM streams in.
  warpCoarseTries: 3,
  warpCoarseWindowSec: 20,
  refreshMoveM: 600, // recompute the desired chunk set after moving this far
  refreshSec: 2, // …or at least this often
  // Round 12: 120→160 — the climb transient (full ring not yet shrunk +
  // ultra ring filling ≈ 113 desired) must not let the nearest-win cap trim
  // exactly the ultra ring's outer tiles (they sort last by distSq).
  maxChunks: 160, // hard cap; nearest win
};

// Round 13 Phase 3 — CENTERPIECE: 3D extruded buildings in SATELLITE. The toy
// vector worker already fetches OpenFreeMap building polygons WITH heights,
// tessellates + extrudes + roofs them; satellite simply never mounted that
// layer (cities are flat photo-decals at the altitudes the user flies). A new
// worker `detail: 'sat-buildings'` mode runs ONLY the building extrusion (no
// roads/land/water/neon attrs → lean, merged, one draw per chunk) and a
// purpose-built lean streaming manager (SatBuildingEngine — NOT ToyWorldEngine,
// so window.__toyWorld is never defined in satellite: verify-round11 gate A) drapes
// them on RAW DEM (LandmarkMonuments R11 pattern, no ×1.7 toy exaggeration).
// Materials are neutral daylight concrete/tan tones (NOT toy neon) on a
// MeshLambert lit by the SCENE's single day sun + hemi + env — the proven
// LandmarkMonuments-satellite model, so buildings read as daylight stone, not
// glow. That single directional is the ONLY sun on the geometry (no ADDED
// hillshade term), so there is no "double-sun" over the already-lit imagery —
// the plan's cap-0.6 warning is honored by construction, and DoubleSide lets
// three flip back-face normals via gl_FrontFacing so every wall shades correctly
// despite the worker's inconsistent ring winding (a custom dot(normal,uHillDir)
// term can't: the geometric normal is unreliable there). Rigid geometry ⇒ a NEW
// anchor-bend variant (per-building drop from a footprint-centroid attribute;
// per-vertex bend would SHEAR each box — R6 lesson).
//
// BYTE-NOOP when enabled:false — no worker request, no engine, no draws, no
// globals (verify-sat-buildings asserts it). enabled:false is the one-line
// revert for USER CHECKPOINT #2 (prototype flight sign-off; see FLY_ROUND13).
export const SAT_BUILDINGS = {
  enabled: true, // shipped default (tier-gated high/medium); flip false = full revert
  minTier: 'medium', // low tier: no buildings (perf floor — mirrors the toy shadow rig)
  // Single z14-class ring around the player. r in WORLD (mercator) units
  // (≈ true m × 1/cos lat; at NYC 3600u ≈ 2.7km). maxChunks hard-bounds the
  // building draw count (one merged draw per non-empty tile) regardless of city
  // density — measured worst case = Manhattan 2.6k ft (FLY_ROUND13 §Phase3).
  ring: { z: 14, r: 3600 },
  maxChunks: 12, // hard nearest-win cap → ≤12 building draws over dense downtown
  maxBuilds: 4, // concurrent worker builds
  finalizePerFrame: 1, // chunk GPU uploads per frame (spike guard)
  drapeBudgetMs: 1.0, // ms/frame drape sampling (one getGroundAt per building)
  demZ: 12, // min DEM tile zoom before a building's drape commits; below it the
  // chunk holds + retries (a coarse tile draping a hilly city floats/sinks buildings)
  drapeMaxTries: 60, // ~30s holding before accepting a coarse drape (60 × drapeRetrySec)
  // Seconds between re-samples of a held chunk. 1.5 → 0.5 (2026-10-17): with
  // the bucketed ground query a full re-sample costs about a millisecond, so a
  // chunk commits within half a second of its fine terrain arriving instead
  // of up to 1.5 s later. drapeMaxTries scales with it: the hold is still ~30 s.
  drapeRetrySec: 0.5,
  warpCoarseTries: 9, // right after a warp, accept a coarse drape fast (~4.5 s, as before)
  warpCoarseWindowSec: 20,
  // Kept at 600 m / 2 s: r24-b-ringhold measured a 300 m / 1 s re-plan
  // raising ring-edge thrash 69 → 82 (more chunks blinking at the far edge).
  refreshMoveM: 600, // recompute the desired chunk set after moving this far
  refreshSec: 2, // …or at least this often
  baseSinkM: 6, // walls extrude BELOW the anchor ground so slope/hill gaps hide
  maxPerChunk: 500, // per-tile building cap (nearest-by-area kept)
  minH: 6, // floor height (m) — daylight low-rises sit a touch lower than toy's 9
  // Roof detail (daylight realism): geometric gables/parapets/HVAC read as real
  // rooftops. Emissive crowns/spires + rooftop beacons are NEON-night only —
  // skipped here (they'd look wrong on daytime imagery + need the neon attrs).
  roofDetail: true,
  // Altitude gate (buildings are invisible from cruise — do not stream them at
  // FL300; mirrors the toy ultra-ring hysteresis). Below cullAglOnM the ring is
  // live; above cullAglOffM every chunk evicts → 0 building draws. Hysteresis so
  // a hover near the boundary never flaps the desired set.
  // 2200 → 3000 (2026-10-17): SAT_BLDG_FADE starts revealing at 3000 m, so a
  // descent from cruise used to reach the visible band with nothing streamed
  // (a climb kept its chunks to 3200 m). Arming at the fade's top makes the
  // descent match the climb. Must stay below SAT_BLDG_FADE.evictAglM.
  cullAglOnM: 3000, // stream buildings below this eye-AGL (~9,800 ft)…
  cullAglOffM: 2800, // …evict above (600m hysteresis)
  // Neutral daylight tones (hash-picked per building so blocks don't read as one
  // extruded slab). Concrete/tan/glass GRAYS only — a toy-neon tint on real Esri
  // imagery reads as a bug, not a look (the monument-satellite lesson).
  // Round 15: 6 → 10 entries (warmer brick + cooler glass ends) — still all
  // believable daylight masonry/concrete/curtain-wall.
  // ROUND 18 (A1) — MEASURED re-tune. R13 §8 flagged "wallTones reads dark/
  // charcoal against the bright imagery" and nobody ever moved the knob: a
  // downtown block read as a charcoal cut-out punched into pale Esri photo.
  // Each entry is lifted ≈ +18% in luma with a WARM tilt (×1.205 R, ×1.180 G,
  // ×1.145 B) — mean luma 137.5 → 162.8 — so masonry sits IN the imagery's
  // exposure instead of under it. The hue relationships (brick end ↔ glass
  // end) are preserved; only value and a touch of warmth moved.
  // OLD (R15) VALUES, for the record — and live, verbatim, in
  // ROOFS_SAT.legacyTone (the enabled:false revert reads them from there):
  //   '#8f8b82', '#83807a', '#98948a', '#7c7f83', '#8a867d',
  //   '#909499', '#a1968b', '#6f7276', '#9aa0a6', '#8b7d70',
  wallTones: [
    '#aca495', '#9e978c', '#b7af9e', '#959696', '#a69e8f',
    '#aeafaf', '#c2b19f', '#868787', '#babdbe', '#a79480',
  ],
  wallJitter: 0.1, // ± per-building brightness jitter on the picked tone (breaks repeats)
  // Round 15 fake AO, baked into the EXISTING wall verts (zero new geometry):
  // the bottom ring darkens (street grime / ambient occlusion at the ground
  // contact) and the top ring lifts a hair (sky bounce on the roofline). A
  // SHORT building gets the strong gradient over its whole face; a tower would
  // read as one huge vertical ramp, so the base multiplier eases toward
  // wallBaseMul[1] as height → wallBaseRefM.
  // Round 18 (A1): [0] 0.5 → 0.62. Halving a house's base tone was the other
  // half of the "dark blocks" read — a 2-story suburban house is base-heavy
  // (the ramp covers its whole face), so at 0.5 the entire house went dim.
  // 0.62 keeps a legible grime gradient without dragging the mean down.
  wallBaseMul: [0.62, 0.8], // [short building, tall building] bottom-vertex multiplier (R15: [0.5, 0.8])
  wallBaseRefM: 55, // height (m) at which the base darkening reaches the weak end
  wallTopGain: 1.06, // top-vertex lift (sky bounce along the roofline)
  // Round 15 — ROOFS THAT READ. R13 painted every roof `wall × 0.82`, so from
  // any airborne view a downtown block was one extruded slab (user: "no ROOFS
  // even"). Roofs now own their palette, hash-picked per building on a SEPARATE
  // seed from the walls and BANDED by height: houses wear shingle/terracotta/
  // tile, mid-rises tar + gravel + the odd green (garden/patina), towers dark
  // membrane or a white cap. Daylight-believable only — same no-neon rule.
  roofTones: {
    lowMaxH: 16, // ≤ this = house band (matches ROOFS.gable.maxH — the pitched ones)
    tallMinH: 45, // ≥ this = tower band
    // Spread ≈ 6× in albedo (dark tar → pale membrane) — the CONTRAST between
    // neighbours is what makes a block read as individual roofs. Deliberately
    // stops short of near-black: an 0.04-albedo roof punches a hole in bright
    // Esri imagery (the R13 "dark reads as a cutout" lesson, inverted).
    // Round 18 (A1): `low` (the house band) is UNCHANGED — shingle/terracotta
    // already read warm and bright. `mid`/`tall` take a modest ≈ +10% value
    // lift (×1.11 R, ×1.10 G, ×1.09 B; mean luma 102.6 → 113.2 and 102.5 →
    // 112.9): flat commercial/tower caps are the largest UP-FACING area an
    // airborne player sees, and at R15 values they were the darkest thing in
    // frame. Verbatim old values live in ROOFS_SAT.legacyTone.
    //   mid  (R15): '#4e4b47', '#5f5a52', '#6e6a60', '#8e897c', '#4f6153', '#7b7166'
    //   tall (R15): '#454341', '#565350', '#68645c', '#9a968b', '#736f68'
    low: ['#8c5a42', '#7a4c3a', '#a4694b', '#6d675c', '#9c9384', '#5c6552'],
    mid: ['#57534d', '#696359', '#7a7569', '#9e9787', '#586b5a', '#897c6f'],
    tall: ['#4d4a47', '#5f5b57', '#736e64', '#aba598', '#807a71'],
  },
  roofJitter: 0.14, // ± per-building brightness jitter on the picked roof tone
  parapetGain: 1.16, // the raised lip catches sun — brighter than the roof field it rings
  hvacTone: '#6f7479', // galvanized clutter; reads against tar AND against a white cap
  hvacGain: 1.15, // …plus this lift (R13 used PALETTE.roofHvac ×1.6, a blue-gray)
  // Round 15 — FACADE WINDOWS. The worker emits a `uv` attribute in FACADE
  // METERS (u = run along the wall / uPeriod, centered per wall so both corners
  // cut symmetrically; v = height above the anchor ground / vPeriod, so floors
  // line up across neighbours) and the engine builds ONE procedural CanvasTexture
  // window atlas as the shared Lambert `map`. Roof + roof-detail verts ALL carry
  // the same constant uv (0.25, 0.25): a constant uv over a triangle has zero
  // screen-space derivative → those fragments always sample mip 0, and (0.25,
  // 0.25) is the middle of a solid-WHITE pier crossing → roofs come out of the
  // texture EXACTLY unchanged at every distance. ZERO extra draws (same merged
  // mesh, same material); the cost is one extra texture fetch per building
  // fragment, which is why it is tier-gated.
  facade: {
    enabled: true,
    minTier: 'medium', // ≥ medium (the layer itself already needs medium+)
    texSize: 512, // atlas px, square + mipmapped
    cols: 8, // window columns per atlas tile → u period = cols × colPitchM
    rows: 8, // floors per atlas tile → v period = rows × floorHM
    colPitchM: 3.3, // facade meters per window column
    floorHM: 3.4, // meters per floor
    // Shared worker↔engine contract: the uv every roof/detail vert carries. MUST
    // land on a cell boundary (neutralUV × cols and × rows both integral) so it
    // sits in the middle of a pier crossing, paneInset × cell px clear of any
    // pane in BOTH atlas paintings (white by day, ambientFloor by night).
    neutralUV: 0.25,
    paneInset: 0.18, // pane inset inside its cell (frac) = pier/spandrel width
    paneDark: '#727d8a', // darkest glazing (multiplies the wall tone — never brightens)
    paneLight: '#bcc5d0', // lightest glazing (sky-reflecting pane)
    mullion: '#8e8981', // frame/divider lines drawn inside each pane
    skyGrad: 0.12, // top-of-pane sky-reflection lift (frac)
    anisotropy: 4, // matches the R11 satellite imagery perf floor
    seed: 20260724,
  },
  // Round 15 — NIGHT WINDOWS (high tier only). The SAME atlas layout, painted
  // emissive: lit panes on a near-black ground, structured as whole lit/dark
  // FLOORS × per-cell runs (the R8 window-grid lesson: a uniform grid reads
  // fake). It rides the existing material as `emissiveMap`; the layer drives
  // `emissiveIntensity` per frame off runtime.sun.frac (satellite's R13 day
  // cycle) so cities light up as the sun goes down and cost literally nothing
  // at noon (intensity 0). The roof neutral texel is the ambientFloor gray, so
  // roofs never grow windows — they just stop being pure black at midnight.
  night: {
    enabled: true,
    minTier: 'high', // strict — the second texture fetch is a top-tier flourish
    dayFrac: 0.3, // sun.frac at/above which windows are fully dark
    gamma: 1.5, // ramp shape (>1 = stays dark through dusk, then comes up)
    intensity: 1.3, // emissiveIntensity at full night
    color: '#ffd9a3', // interior-light tint (multiplies the atlas)
    litFloorFrac: 0.7, // fraction of FLOORS that are lit at all
    litCellFrac: 0.55, // within a lit floor, fraction of panes lit
    coolFrac: 0.22, // of the lit panes, this fraction is fluorescent-cool
    ambientFloor: 0.1, // atlas background (0-1) — lifts night roofs/piers off pure black
    seed: 71441, // separate seed from the daylight atlas (different lit pattern)
  },
};

// Round 13 Phase 4 — SATELLITE water glint. Dead water (rivers/harbors read as
// concrete) gets a specular-only sparkle overlay: worker-extracted water polygons
// (WORKER_PROTOCOL 11, out.satWater — sentinel-safe: a stale worker returns no
// satWater key → no water mesh, no crash) streamed on the SAME SatBuildingEngine
// z14 ring, one merged additive MeshPhong mesh per water chunk. The three.js
// waternormals.jpg (MIT, downscaled 512) ripples the surface normal; the scene
// day sun drives Blinn-Phong specular so glints track the sun; additive blending
// keeps it specular-only (near-black diffuse adds nothing over the imagery). Per-
// vertex bend (world-bend applyBendWaterSat). STRICT tier gate — high only (a
// flourish, not a base-cost). enabled:false = byte-noop (engine never builds it).
export const SAT_WATER = {
  enabled: true,
  minTier: 'high', // strict — glint streams only at the top quality tier
  normalMap: '/textures/waternormals.jpg', // three.js (MIT); downscaled to 512
  rippleM: 55, // world-meter period of one normal-map tile (swell size from altitude)
  specular: '#bcd6ff', // cool daylight sun-glint tint (specular color = glint brightness)
  shininess: 210, // tight highlights (sparkle, not a broad sheen)
  normalScale: 0.55, // ripple normal perturbation strength
  opacity: 0.9, // additive glint strength (× the specular term)
  scrollMps: 0.018, // normal-map uv scroll (uv/sec) — gentle shimmer
  liftM: 2.5, // sit just above the imagery water surface (depthWrite off anyway)
  maxWaterChunks: 12, // hard bound on water draws (mirrors SAT_BUILDINGS.maxChunks)
  // Round 18 (A1) — the SAWTOOTH FIX (R13 §5 / R18 plan §0.4). OpenFreeMap
  // 404s tiles that are nothing but open water, so over the Hudson/NY Bight
  // the glint stopped dead at a straight tile boundary and resumed at the
  // next one: a hard sawtooth edge running across the harbour. A 404 tile is
  // now recorded as an OCEAN CANDIDATE rather than plain-empty, and if at
  // least `neighborMin` of its 4 ring-neighbours reported `waterCoverage ≥
  // coverageMin` (the worker's new per-tile water-area ratio) the engine
  // synthesizes ONE full-tile quad (2 tris, tiled uv, the SAME shared glint
  // material) at the neighbours' average water Y. Two independent guards keep
  // this honest: it needs REAL neighbouring water data to fire (a desert tile
  // that 404s has no wet neighbours), and it is counted inside
  // maxWaterChunks, so it can never add a draw beyond the existing bound.
  // High tier only (it rides SAT_WATER.minTier) ⇒ zero effect on Owens
  // Valley, phones or toy. enabled:false = the R13 behaviour exactly.
  oceanFill: { enabled: true, neighborMin: 2, coverageMin: 0.6 },
};

// Round 16 (A2 "GND-W") — the SATELLITE GROUND-LIGHT NETWORK. Diagnosis: the
// worker's satellite path parsed ONLY `building` + `water`; the OMT
// `transportation`/`aeroway` layers in the SAME tiles were discarded, so every
// ground-light system (ROAD_PULSE / RUNWAY_LIGHTS / TOWN_GLOW / BEACONS) was
// toy-only and night satellite was a black void under the (hard-culled)
// building windows. A NEW worker detail `'sat-roads'` (WORKER_PROTOCOL 13)
// ribbon-extrudes the road network flat at y=0 with a per-vertex CLASS code +
// cumulative TRUE-METER arc; SatRoadEngine drapes each chunk on a bilinear RAW-
// DEM grid (no toy exaggeration) and draws it as ONE additive merged mesh per
// chunk. Every light is a FRAGMENT term on that one draw (world-bend
// `applyBendRoadSat`) — the sun drives UNIFORMS ONLY, so the draw count is
// identical at noon and midnight (what verify-sat-depth measures cannot move
// with the clock).
//
// DRAW BUDGET: ≤ maxChunks draws, and a chunk under `minFeatures` returns EMPTY
// from the worker (0 draws, no tessellation). `minFeatures` / `ring.r` /
// `maxChunks` are THE shed levers for verify-sat-depth's ≤261 at Owens Valley
// (US-395 + CA-136 + the Lone Pine grid are in that scene). enabled:false =
// byte-noop (the component never mounts: no worker, no engine, no draws).
export const SAT_ROADS = {
  enabled: true, // flip false = full revert (no mount, no worker detail request)
  minTier: 'medium', // low tier: no road network (perf floor — mirrors SAT_BUILDINGS)
  // z13 ring — deliberately NOT the z14 building ring: no tile-URL overlap (the
  // two layers stream disjoint zoom levels, so neither competes for the other's
  // fetches) and one z13 tile carries the whole local road web. r is in WORLD
  // (mercator) units ≈ true m × 1/cos lat (at Owens Valley 12000u ≈ 9.6 km).
  ring: { z: 13, r: 12000 },
  maxChunks: 16, // hard nearest-win cap → ≤16 road draws (SHED LEVER)
  maxBuilds: 2, // concurrent worker builds (roads share the layer's own worker)
  gridSegments: 16, // per-chunk bilinear drape grid → 289 getGroundAt samples
  drapeBudgetMs: 1.0, // ms/frame drape sampling
  demZ: 12, // min DEM tile zoom before a drape commits (below it: hold + retry)
  drapeMaxTries: 20,
  warpCoarseTries: 3, // right after a warp, accept a coarse drape fast
  warpCoarseWindowSec: 20,
  refreshMoveM: 900, // recompute the desired chunk set after moving this far…
  refreshSec: 2, // …or at least this often
  liftM: 5, // ribbons sit this far over the draped DEM (additive, depthWrite off)
  // Altitude gate with hysteresis — the network is a low/mid-AGL read (from
  // cruise it is sub-pixel noise). Higher than the building ring on purpose: a
  // city's light NETWORK stays legible far above the altitude its individual
  // buildings stop reading at.
  cullAglOnM: 4200,
  cullAglOffM: 5200,
  // Decimation (TRUE meters — the worker divides local mercator lengths by k):
  // OMT polylines carry far more vertices than a 6 m-wide glowing ribbon needs.
  minSegM: 20, // drop points closer than this to the last KEPT point
  maxSegM: 250, // …but subdivide longer runs, or the drape can't follow relief
  maxVertsPerChunk: 24000, // class-priority fill: motorways first, minor dropped first
  minFeatures: 0, // chunks with fewer accepted chains return EMPTY (SHED LEVER)
  // Ribbon width (true m) + the per-vertex class CODE. Code 0 is RESERVED and
  // never emitted: a missing aRoadCls attribute reads 0 on the GPU → LUT index
  // 0 → class weight 0 → black → invisible under additive blending (fail dark).
  // R16 sweep calibration (Fable): street classes widened from 13/9/6.5 —
  // at the certified 2.6k ft eyeball pose the thin ribbons vanished behind
  // building occlusion and ACES compression (measured A/B Δ 0.70/255; the
  // design intent is "glowing arteries + lit blocks", and only the blocks
  // read). Arteries were already wide enough.
  classes: {
    motorway: { w: 26, cls: 1 },
    trunk: { w: 22, cls: 2 },
    primary: { w: 18, cls: 3 },
    secondary: { w: 16, cls: 4 },
    tertiary: { w: 12, cls: 5 },
    minor: { w: 9, cls: 6 },
  },
  // Baked vertex hues: cool halide arteries, warm sodium streets, the classic
  // warm-white runway edge. (cls 1-3 = artery, 4-6 = street, 7 = runway.)
  colors: { artery: '#dfe9ff', street: '#ffb066', runway: '#ffe9c4' },
  // NIGHT terms. dayFrac/gamma are the EXACT SAT_BUILDINGS.night ramp shape, so
  // the road network and the building windows come up together at dusk.
  night: {
    dayFrac: 0.3, // sun.frac at/above which the network is fully dark
    gamma: 1.5, // >1 = holds dark through late afternoon, arrives at dusk
    // 1.15 → 2.4 (R16 sweep, Fable): at 1.15 the network was invisible at the
    // certified pose — window emissive carried the whole city. Live-tunable;
    // the night look is a user checkpoint.
    intensity: 2.4, // steady network glow at full night
    streetSpacingM: 42, // lamp-post period on cls 4-6 (exp dots, not a solid tube)
    dashLenM: 420, // headlight dash-train wavelength on cls 1-3
    dashDuty: 0.3, // fraction of the wavelength that is lit
    dashSpeed: 0.1, // wavelengths per second (traffic streaming)
    streamBoost: 2.4, // dash brightness over the steady glow (1.8 → 2.4, same pass)
  },
  // DAY: the network is otherwise invisible over daylight imagery — a faint,
  // fast glint dash on the two biggest classes is the only daytime motion.
  day: { glintIntensity: 0.35, dashLenM: 160, dashDuty: 0.05, dashSpeed: 0.15 },
  // Runway edge lights (cls 7) — the worker walks the aeroway centerline and
  // bakes paired light quads + threshold bars into the SAME arrays (0 extra
  // draws), the satellite port of the round-7 toy pushRunwayLights.
  // sizeM 1.9 → 2.6, boost 2.2 → 3.4 (R16 sweep, Fable): the paired edge
  // quads are sub-pixel sparks at approach height — they must READ as a lit
  // runway from a 700 m pattern.
  runway: { spacingM: 60, sizeM: 2.6, offsetM: 3, boost: 3.4, chase: 0 },
};

// Round 16 (A2) — SATELLITE BUILDING CULL FADE. R13 hard-evicted the building
// ring at SAT_BUILDINGS.cullAglOffM, so a climb through ~2.8 km POPPED a whole
// downtown out of existence in one frame (FLY_ROUND13.md CP#2). The ring now
// stays live to `evictAglM` while a Bayer-4 SCREEN-DOOR dither (a `discard` in
// the existing anchor-bend fragment — no new draws, no new material, no
// transparency sort) thins the buildings to nothing across
// [fadeStartAglM, fadeEndAglM]; eviction happens only AFTER they are already
// invisible. Re-arm on descent is unchanged (SAT_BUILDINGS.cullAglOnM).
// enabled:false → legacy hard evict, uniform pinned 1 = byte-identical R15.
export const SAT_BLDG_FADE = {
  enabled: true,
  fadeStartAglM: 2400, // fully solid below this eye-AGL
  fadeEndAglM: 3000, // fully dithered away by here
  evictAglM: 3200, // …and only THEN does the ring drop the chunks
};

// ---------------------------------------------------------------------------
// The Globe (FLY_GLOBE_REWORK): every map style is a curved mini-planet
// floating in a per-style sky. drop = d²/2R from the player outward.
// 80km reads clearly as a dome; 260km was invisible under fog.
// ---------------------------------------------------------------------------

export const GLOBE = {
  bendRadiusM: {
    satellite: 100000, // daylight imagery: slightly gentler curve
    night: 80000, // airloom-exact dark globe
    // Round 8.5 (H2): match satellite. Toy's 80km curve was 25% stronger —
    // low/mid-band traffic (AGL 150–900m keeps the FULL d²k drop) and
    // contrail far-tails curved down visibly harder than satellite, part of
    // the "satellite feels better with the height of planes" gap.
    toy: 100000,
  },
  // The mini-globe is a LOW-altitude experience: at cruise altitudes the
  // full bend drops terrain so fast that a huge void band opens between
  // the rim and the sky (glaring in Day). Flatten k smoothly with player
  // altitude — full toy curvature below startAltM, halving every halfAltM
  // above it, never flatter than minKFrac of the style's k. Every CPU
  // consumer (letters, labels, clouds, harness aim) reads the live
  // uniform, so the whole world stays glued while it breathes.
  altFlatten: {
    startAltM: 2500,
    halfAltM: 3500,
    minKFrac: 0.1,
  },
  // TRAFFIC bend (user report, 2026-07-17): the raw d²k drop crushed
  // distant HIGH traffic below the horizon — a jet at FL210 25nm out
  // dropped ~13km and rendered "lower than us at 3k feet". Aircraft well
  // above the ground now cap their drop so anything above the player can
  // never sink below eye level (it hugs the horizon at range instead,
  // like real distant traffic); aircraft near the ground keep the FULL
  // drop so taxiing/landing planes stay glued to the drawn terrain.
  // aglLo→aglHi (proxy AGL vs the player's ground) blends between the two.
  // keepFrac = fraction of the height-above-eye retained at range.
  trafficBend: {
    aglLoM: 150,
    aglHiM: 900,
    keepFrac: 0.2,
    // Round 7 (user report: "aircraft ABOVE our altitude appear below/at the
    // horizon"): perspective compresses altitude at range — FL300 at 30nm is
    // only ~2° above the horizon even with no bend. Arcade fix: the cap
    // ramps into a LIFT with distance, so far traffic EXAGGERATES its height
    // above the player (× farLiftBoost at/past liftFarM). Near traffic
    // (formation, warp arrivals) stays physically true below liftNearM.
    // Contrails/labels/models all ride the same formula (GPU + CPU mirror).
    liftNearM: 3000, // world-m distance where the lift starts ramping in
    liftFarM: 20000, // …fully in past this
    farLiftBoost: 2.5, // far height-above-eye multiple (1 = true altitude)
  },
  // Per-style sky dome. rimOnly (satellite): transparent above the horizon —
  // the HDRI day sky carries the upper hemisphere; the dome only supplies
  // the atmosphere band at the rim and the void below it (Day's void is an
  // atmospheric slate, NOT near-black — black read as "space" at altitude).
  sky: {
    satellite: { horizon: '#c6d7e8', zenith: '#c6d7e8', void: '#33465c', rimOnly: true },
    night: { horizon: '#16224a', zenith: '#04060f', void: '#02030a', rimOnly: false },
    // toy reads PALETTE.skyHorizon / skyZenith / voidFloor (user-tuned)
  },
  // ONE rim color per style (round 6): scene fog, the ground edge-fade
  // target AND the sky dome's below-horizon band all read THIS color, so
  // the bent terrain melts into the same tone the sky presents at the rim.
  // (Pre-round-6 the three diverged in night/toy — fog #0e1630 / fade
  // #02030a / dome #16224a — leaving a hard black band where ground met
  // sky. Satellite was already unified, which is why Day looked right.)
  rim: {
    satellite: '#c6d7e8', // = SKY.fogColor
    night: '#0e1630', // = NIGHT.fogColor
    toy: '#1a2246', // = TOY.fogColor (= TOY.haze.color — round-8 fix round)
  },
};

// Round 11: per-aircraft horizon fade (user: low far traffic read as BURIED
// once satellite's far-visible terrain became the default — a 2,000ft GA at
// 28nm is realistically beyond the horizon, but it was drawn ON the distant
// farmland). A plane stays visible while its world-XZ distance is inside the
// COMBINED horizon D = sqrt(eyeAlt/k)·playerFrac + sqrt(planeAlt/k)·planeMul
// (k = the live altitude-flattened bend uniform — same sqrt(alt/k) family as
// LETTERS' horizon cull, so the fade radius grows with cruise altitude for
// free). planeMul mirrors GLOBE.trafficBend.farLiftBoost: far HIGH traffic is
// deliberately lifted above the rim, so its own horizon term gets the same
// boost (FL370 at 42nm stays visible; the low GA melts out). Computed ONCE
// per aircraft CPU-side (TrafficLayer) and folded into the EXISTING fade
// channels of sprites, models, tracers and DOM labels — no new shader
// uniform, so there is no GPU/CPU mirror to keep in sync.
export const TRAFFIC_HORIZON = {
  enabled: true,
  playerFrac: 1.0, // × the player's own horizon distance
  planeMul: 2.5, // × the plane's horizon term (= trafficBend.farLiftBoost)
  fadeStartFrac: 0.95, // fade band: [D·start, D·end] of the combined horizon
  fadeEndFrac: 1.2,
  minVisM: 30000, // never fade inside this range (matches LETTERS.minVisM)
};

// World edge (FLY_GLOBE_REWORK §4.3, built at last): beyond the toy-chunk
// rings the coarse three-tile base tiles have too few vertices for the
// quadratic bend and facet into giant flat polygons. Two-part fix:
// (1) fade: every GROUND material (world-bend.js applyBendFade) melts into
//     the style's void/fog color across this radial band — facets vanish
//     before they can read as geometry. Interacts with TOY/NIGHT fogDensity
//     (the mood knobs): fade start should sit near the fog bubble's edge.
// (2) floor: a huge void-colored disc far below the rim with a faint
//     world-anchored cross grid that parallaxes as you fly (dark styles
//     only — Day keeps its HDRI + rim-void read). floorY is DERIVED as the
//     bend drop at fade.endM plus marginM, so terrain is already painted
//     pure void before its geometry can cross the floor (no visible seam,
//     no z-fighting) — deepens automatically if fade.endM is tuned up.
export const WORLD_EDGE = {
  fade: {
    satellite: { startM: 60000, endM: 120000 }, // subtle facet cleanup; keeps Day's haze
    night: { startM: 20000, endM: 34000 },
    toy: { startM: 14000, endM: 26000 },
  },
  // Round 12 "Neon Planet" (user, 2026-07-18): at cruise the static toy band
  // above painted REAL streamed world into the rim by 26km while the letters,
  // traffic and curvature all already scale with altitude — everything past a
  // small disc was the void grid ("toy plane over graph paper"). The band now
  // BREATHES with altitude in toy: END = max(fade.toy.endM, min(maxM,
  // sqrt(eyeAGL / liveK) · frac)) — the LETTERS/TRAFFIC_HORIZON sqrt(alt/k)
  // family, so the visible world grows exactly as altFlatten flattens the
  // globe. START tracks at fade.toy.startM + (END − fade.toy.endM) ·
  // startGrow, and the round-8 haze end rides START × (haze.endM /
  // fade.toy.startM) so "haze end < fade start" holds at every altitude.
  // Below ~7,900ft the floor clamps END to exactly fade.toy.endM — the
  // low-altitude Neon look is byte-identical (verify-neon-city's contract).
  // FlyScene damps the target (expApproach, smoothSec) and writes it into
  // the LIVE uEdgeFade uniform; getEdgeFade() (world-bend.js) is the single
  // source of truth every consumer reads (sky dip, ultra ring, VoidFloor,
  // TownGlow, clouds, harness stats) — round-11 lesson: never let three
  // consumers pin three different constants.
  altHorizon: {
    enabled: true,
    // Round 13 Phase 1: satellite flipped ON — the -50 per-frame band writer
    // now runs for satellite too, driving the SKY.altAtmo rim triple + aerial
    // haze + fog-density falloff (the toy branch of that block is unchanged and
    // byte-stable; satellite takes its own SKY-based branch). Was `satellite:
    // false // sat = round-11 certified` through R12.
    byStyle: { toy: true, satellite: true, night: false },
    frac: 1.2, // band END = sqrt(eyeAGL / liveK) × this
    startGrow: 0.6, // band START grows at this fraction of the END extension
    maxM: 110000, // ceiling: inside the floor's gridFadeEndM / disc melt
    smoothSec: 1.5, // expApproach time constant — no band pops in a dive
  },
  floor: {
    byStyle: { satellite: false, night: true, toy: true },
    radiusM: 250000,
    cellM: 2600, // grid cell (world meters)
    lineWidthPx: 1.4, // fwidth-scaled AA line width
    gridAlpha: { night: 0.3, toy: 0.42 },
    gridColorNight: '#39456e', // toy reads PALETTE.voidGrid (user-tuned)
    gridFadeStartM: 30000, // grid lines fade out radially…
    gridFadeEndM: 110000,
    edgeFadeStartM: 130000, // …then the whole disc melts into the dome void
    edgeFadeEndM: 235000,
    marginM: 900,
    // Round 8 fix round (dark horizon band): at typical flying altitudes the
    // line of sight passes OVER the terrain's apparent silhouette (~10km at
    // 2000ft) and the huge stretch of floor beyond it (45–235km) filled the
    // whole gap between city and sky with fog-free near-black — a hard dead
    // band that buried the rim glow. The floor now converges toward the
    // style's RIM color with the SAME exp2 falloff scene fog uses (radial
    // distance from the player), so the far floor reads as the luminous
    // horizon haze the terrain and dome already share. Multiplier on the
    // style's fogDensity; 0 restores the round-7 black-void floor.
    rimFogScale: 1.0,
    // Round 12: the grid is the low-altitude void signature — at cruise the
    // altitude-extended band covers the world with real ground and the grid
    // must not read through it. Grid alpha fades on the band's EXTENSION
    // (liveEnd − staticEnd), not an absolute distance — night's static 34km
    // band extends by 0 and stays untouched. Full grid at ≤ +extStartM of
    // extension (~below 9k ft), gone by +extEndM (~18k ft).
    gridAltFade: { extStartM: 4000, extEndM: 34000 },
  },
};

// Clean airloom 3D letters standing on the terrain (all styles) — white,
// bold, no outline/pegs/sparkles. Sizes are letter heights in meters.
// Military/hotspot letters stay the same clean white (taste rule §3.8);
// their kind reads through the hover tooltip, minimap and atlas instead.
export const LETTERS = {
  // Round 10 "area feel" (user 2026-07-18, high-altitude over Ohio): a metro
  // should POPULATE around you — its suburbs and satellite towns readable near
  // AND far — so a warped mini-planet reads as "its own little area you're
  // inside of", not one lonely CITY letter. Candidacy is now generous (higher
  // max, more range, tighter separation); the per-frame HORIZON CULL in
  // PoiLetters hides only the letters that have sunk past the rim into the
  // void. Because the world FLATTENS with altitude (GLOBE.altFlatten), fewer
  // letters sink the higher you fly → more of the area appears, for free.
  // Only CITIES (and airport REACH) get the round-10 area-feel boost. The
  // other kinds stay at their round-6/8 tuning: landmark/military/hotspot
  // range, max and minDistM feed the round-6 stability contract, and bumping
  // them churned the dense NYC landmark cluster (EMPIRE STATE sub-4s blink,
  // verify-poi). The global horizon cull + farScale below still apply to every
  // kind (they are VISUAL, not selection), so far airports/landmarks stay
  // legible without destabilizing the slot picker.
  airport: { sizeM: 165, rangeM: 110000, max: 4 },
  city: { sizeM: 250, rangeM: 150000, max: 6 },
  landmark: { sizeM: 95, rangeM: 40000, max: 2 },
  military: { sizeM: 120, rangeM: 60000, max: 2 },
  hotspot: { sizeM: 85, rangeM: 35000, max: 2 },
  minDistM: 2600, // suppress a letter when practically overhead
  // Round 8 fix round: monument-bearing landmark letters (toy) float
  // letterLiftM above their monument, so they stay readable much closer in
  // — the flat 2600m floor kept STATUE OF LIBERTY unmounted at its own
  // ~1.7km hero framing (verify-monuments). Scales minDistM for them only.
  monumentMinDistK: 0.5,
  // Per-kind declutter radius (round 10): two names closer than the LARGER of
  // their two radii collide (bigger kind wins). Only CITIES pack tight (3000)
  // so a metro's suburbs coexist; every other kind keeps the round-6 4500 so
  // dense clusters (NYC monuments) stay slot-stable — a global 3000 blinked
  // EMPIRE STATE in/out (verify-poi).
  separationM: { city: 3000, airport: 4500, military: 4500, landmark: 4500, hotspot: 4500 },
  // Shown-letter sticky-sort factor: a displayed letter competes at this ×
  // distance, so a challenger must be clearly nearer (not marginally) to steal
  // its slot. Round 10 lowered 0.8→0.68 to damp the denser field's 3-way
  // landmark boundary crossings into clean one-way handoffs (verify-poi).
  stickyK: 0.68,
  popInSec: 0.55, // spring scale-in when a name appears/changes
  // Horizon cull (round 10): a letter is only DRAWN out to the visible rim —
  // horizonD = sqrt(altM / k) is the distance where the bent ground drops to
  // eye level (k = the live, altitude-flattened bend). Past horizonD·frac the
  // letter would float in the void below the world, so it is hidden (it stays
  // in its slot + runtime.poiSlots — this is purely visual, selection is
  // untouched, so letter stability is preserved). minVisM is a floor so low
  // passes still show the nearby town set (and the flicker harness stays fair).
  horizonFrac: 1.1,
  minVisM: 30000, // always draw letters at least this far (m), regardless of alt
  // Distance up-scale (round 10): grow a letter with distance toward ~constant
  // ON-SCREEN size, so a town near the (flattened) horizon stays legible
  // instead of shrinking to a speck — "clearly see the ones in the distance".
  // Ramps in early (8km) so the mid-field metro spread you see at cruise reads
  // boldly, not just the horizon fringe.
  farScale: { startM: 8000, endM: 90000, mul: 2.4 },
  // Round 13 (P4) satellite atmosphere fade: full-contrast white letters punched
  // through the aerial haze like UI stickers. In SATELLITE (only) each letter's
  // fillOpacity is multiplied by (1 − hazeCover)·horizonRamp so far names recede
  // into the same haze veil the tiles get (SKY.haze) and dissolve softly as they
  // near the horizon cull instead of hard-cutting. Toy keeps full-opacity letters
  // (certified) — no change there, so verify-poi (toy) is untouched. horizonFadeFrac
  // = the fraction of the live cull distance where the horizon dissolve begins
  // (kept high so typical near/mid letters stay fully readable).
  satAtmoFade: { horizonFadeFrac: 0.7 },
};

export const CLOUDS = {
  texture: '/textures/cloud.png', // CC0 (WickedInsignia, OpenGameArt) — self-hosted
  // Round 13 Phase 1: a distinct softer cumulus puff for the SATELLITE deck
  // (toy keeps cloud.png — pixel-stable). CC0, Kenney Particle Pack. Same
  // single <Clouds> instancer per style, so ZERO extra draws (< the +1 budget).
  textureSat: '/textures/cloud-cumulus.png',
  // Round 13 Phase 5: a 2–3-step TOON puff for the toy deck (matches the toy
  // ramp aesthetic — hard-banded alpha edges vs cloud.png's soft gradient).
  // Self-made (CC0). Same single <Clouds> instancer, so ZERO extra draws. Night
  // keeps cloud.png (pixel-stable); satellite keeps textureSat.
  textureToy: '/textures/cloud-toon.png',
  // Cell sized so the farthest puff (~17km) dissolves BEFORE the globe rim
  // can slice it; the same 40 puffs in a smaller cell = a denser, present
  // sky (the 36km cell left most puffs sunk below the mini-planet horizon).
  cellSize: 24000, // toroidal wrap cell around the player (world units)
  driftMps: 5, // slow wind along +X
  fade: 2000, // drei near-fade: puffs turn transparent as you fly through
  // Distance dissolve (wrapper scale → drei re-reads matrixWorld per frame):
  // puffs shrink away between these radii instead of depth-clipping at the rim
  fadeStartM: 9000,
  fadeEndM: 13500,
  puffsByTier: { high: 54, medium: 30, low: 10 },
  segments: 8, // billboard segments per puff
  limit: 512, // instanced segment pool (>= max puffs * segments)
  // Terrain clearance: puff bases ride at least this far above the DRAWN
  // ground (toy = elev × exaggeration + lift) — hills can no longer punch
  // through cloud bases. Ground is sampled on toroidal wrap + round-robin
  // healing, smoothed so DEM stream-in never pops a puff.
  clearanceM: 450,
  clearanceJitterM: 300, // + hash·this, so clamped puffs don't form a flat sheet
  groundLerpLambda: 0.7, // groundY healing rate (expApproach)
  resamplePerFrame: 2, // round-robin ground re-samples per frame (54 puffs ≈ 0.45s)
  // Per-style presentation (moody dark ink wisps in the dark styles — they
  // must never compete with the tracers; Day keeps bright white cumulus).
  // enabled:false is the whole "no clouds in this style" switch.
  byStyle: {
    // Round 11: satellite band raised 900→1500 (the old low band sank distant
    // puffs under the mini-globe rim — read as "fewer, random" once satellite
    // became the default) and stretched to 4200 for a taller cumulus deck.
    // Round 13 Phase 1: satellite deck is LIT (MeshLambert — sun/hemi/env
    // shape it) with a flatter cumulus base (boundsYFrac 0.28→0.18 reads
    // flat-based, not cotton-ball). lit:true selects the material in CloudField;
    // toy/night stay unlit MeshBasic (pixel-stable).
    satellite: { enabled: true, color: '#ffffff', opacity: 0.55, altMin: 1500, altMax: 4200, countScale: 1, shadows: true, lit: true, boundsYFrac: 0.18 },
    night: { enabled: true, color: '#3c4870', opacity: 0.3, altMin: 1300, altMax: 3800, countScale: 0.6, shadows: false },
    toy: { enabled: true, color: '#333e63', opacity: 0.26, altMin: 1400, altMax: 3800, countScale: 0.5, shadows: false },
  },
  // Round 11: deterministic cumulus CLUSTERS — N hashed centers inside the
  // toroidal cell, puffs grouped on discs around them (round-robin, so the
  // quality-tier count cut thins every cluster instead of deleting whole
  // ones). Uniform hash scatter read as a fog of specks on bright imagery;
  // grouped puffs read as weather. Same hash() family — harness-stable.
  clusters: { enabled: true, count: 6, radiusM: 3200 },
  // Round 12 (toy only): at cruise the player sits far ABOVE the 1400-3800m
  // deck, but the 24km toroidal cell + 9-13.5km dissolve kept every puff
  // inside a bubble that vanished under the extended fade band — the air at
  // altitude was empty. Spread factor f = clamp(bandEnd / fade.toy.endM,
  // 1, maxF) scales the CLUSTER CENTERS, the wrap cell AND the distance
  // dissolve together (same puff count — the instanced-segment pool is the
  // budget; fading farther without scaling the wrap cell is meaningless
  // because wrap keeps puffs within ±cell/2). Puff scale rides f^sizeExp so
  // spread puffs read from altitude instead of shrinking to specks. f = 1
  // exactly at low altitude — positions numerically identical to round 11.
  // Round 13 Phase 1: satellite gets an equivalent AGL-driven spread so at
  // cruise the deck spreads out and reads as weather you are ABOVE (toy keys
  // the live band end; satellite's band is static, so it keys eye AGL directly).
  // f = clamp(1 + (eyeAGL − satStartAglM)/satPerAglM, 1, maxF); f = 1 at/below
  // satStartAglM keeps the round-11 low-AGL deck byte-identical (verify-round11
  // clouds at 1800m stay f = 1). satSmoothSec (Round 13 live fix): the raw
  // per-frame pos.y input made post-warp altitude transients whip the whole
  // deck back and forth (cluster centers multiply by f — a swing amplifies by
  // up to ±cell/2); CloudField damps the target through expApproach with this
  // time constant, mirroring the toy path's already-damped band-end input
  // (WORLD_EDGE.altHorizon.smoothSec — same value, same feel).
  altSpread: { enabled: true, maxF: 3.2, sizeExp: 0.6, satEnabled: true, satStartAglM: 4000, satPerAglM: 4000, satSmoothSec: 1.5 },
  // Round 11: sun-driven tint for the cloud material. Round 13 Phase 1: the
  // satellite deck is now MeshLambert (lit by sun/hemi/env), so this is a
  // SUBTLE chromatic bias multiplied onto the LIT result — NOT a brightness
  // ramp (the lighting carries day/night luminance now, ending the R11
  // double-apply). frac = the day cycle's 0..1 sun factor: cool (night) → warm
  // (golden hour, below warmBand) → neutral white (day). warmBand 0.45→0.25
  // fixes the live-caught salmon deck at sun frac 0.55. NOTE: warmBand overlaps
  // R11 §4 pending sign-off — surfaced to the user by the orchestrator.
  dayTint: { bright: '#ffffff', warm: '#ffe9d2', dim: '#cdd8e8', warmBand: 0.25 },
  // Day-only cloud shadows (§4.3c): one instanced pool of soft dark discs
  // riding the drawn ground under each puff (+1 draw, Day only — dark
  // styles' ground is already ink).
  shadow: {
    // R19 SANCTIONED (plan §1 decision 2 — spend the high-tier headroom):
    // 0.12 → 0.28. At 0.12 the discs were below the noise floor of Esri
    // imagery: the field study never saw a cloud shadow on the ground in
    // fifteen minutes of flight. Cost is unchanged (one material.opacity —
    // same pool, same +1 draw). minTier STAYS 'high': medium/low are
    // byte-frozen this round (decision 2), and this value is only ever read
    // when wantShadows is true, which is high-tier + style.shadows only.
    opacity: 0.28,
    scale: 0.85, // disc radius ≈ puff size × this
    liftM: 3, // above the sampled ground (slope clipping reads as hugging)
    minTier: 'high', // round 11: shadows are a high-tier luxury (perf floor)
  },
};

// Traffic tracers ("contrails"): the neon altitude-colored trails behind
// every live aircraft — the airloom signature. mode 'ribbon' = persistent
// tapered trails of each plane's actual recent path (default); 'streak' =
// the original instantaneous velocity lines. Both share the reliability
// fixes: alpha floor while the track is alive (poll starvation and the
// 300ms snap-dip can no longer wink trails out), head brightness floor
// that clears every style's bloom threshold, speed-gate hysteresis, and a
// cap that never binds in NYC airspace (~395 tracked).
export const TRACERS = {
  max: 512, // matches TRAFFIC.maxBillboards; > any realistic tracked count
  alphaFloor: 0.35, // visible while the track exists; removal window fades below
  headMinBrightness: 0.62, // × headBoost 1.5 = 0.93 (legacy look; satellite bloom now 1.08/0.91 — see spot)
  headBoost: 1.5, // heads ride above 1.0 so bloom grabs them in daylight too
  speedOnMps: 18, // hysteresis: arm above this…
  speedOffMps: 12, // …disarm below this (hoverers stop strobing)
  // Round 8 fix (F5): additive ribbons fade toward black along the tail —
  // over satellite's bright imagery the backdrop carries them, but over the
  // toy world's near-black ink they vanished once the round-8 bloom retune
  // (0.9 @ 0.56) removed the amplifier that used to save them. Per-style
  // brightness gain multiplied into the vertex colors at WRITE time
  // (TrafficTracers) — zero per-frame allocation; live-tunable.
  styleGain: { satellite: 1.0, toy: 2.0 },
  // Toy also keeps a LONGER bright section behind the head: ribbon points in
  // the top fraction of the trail are floored at half→full head brightness
  // instead of the raw pow(t,1.4) taper. 0 disables (satellite unchanged).
  headSectionFrac: { satellite: 0, toy: 0.3 },
  // Round 16 "Living World": TIME-OF-DAY tracer gain — SATELLITE ONLY.
  // Full-strength neon ribbons over daylight photography read as a toy
  // overlay on a realistic world (the round-15 live complaint); at night the
  // same ribbons ARE the sky's traffic and should carry. nightT =
  // clamp01(1 − sun.frac / dayFrac) (the same ramp shape TrafficLayer's hull
  // presence and the sat-building night mix use), the gain lerps
  // dayGain → nightGain, and the ribbon half-width narrows by dayWidthK in
  // full daylight so a dimmed trail also gets thinner instead of turning into
  // a wide grey smear.
  //
  // TOY resolves to ×1 EXACTLY (the target is a literal 1 there, and the
  // damped scalar is not even consulted) — Neon is byte-unchanged.
  //
  // HARD RULE: this is a BRIGHTNESS multiplier and nothing else. It must
  // never enter TrafficTracers' `displayAlpha * hFade <= 0.02` skip
  // predicate — the tracer gates are COUNTS (__flyStats.tracers), so dimming
  // is free but culling would silently fail them. Dim, never cull.
  sun: {
    dayFrac: 0.3, // sun.frac at/above which it is fully "day" (nightT = 0)
    dayGain: 0.38, // satellite daylight multiplier on styleGain.satellite
    nightGain: 1.45, // …and once the sun is fully down
    dayWidthK: 0.6, // ribbon half-width multiplier at full day (1 at night)
    lerpPerSec: 0.6, // exp damping — crossing the terminator eases, never steps
    // Round 18 live fix (Fable, user-reported at CMH dusk): the night ramp
    // keys off EFFECTIVE light, not solar elevation alone — under heavy
    // overcast the whole scene darkens (SKY_LIVE.weatherDim + the lid) while
    // tracers stayed pinned at dayGain 0.38, and additive ribbons calibrated
    // to bloom against SUNLIT ground read as nothing against a dim tan dome
    // ("ALL trails are gone"). overcastNightK scales sun.frac down by up to
    // this fraction at full overcast before the nightT inverse-lerp, so a
    // fully-overcast noon behaves like late dusk (~0.74 gain) and a clear
    // noon is BYTE-IDENTICAL (overcastT 0 ⇒ identity — which is also why
    // every weather-baseline harness gate is untouched). 0 = R16 behavior.
    overcastNightK: 0.65,
  },
  mode: 'ribbon', // 'ribbon' | 'streak' — one-flip A/B
  streakLenSecMax: 50, // streak mode look, unchanged (~5-12km lines)
  ribbon: {
    points: 24, // ring-buffer capacity per track (≈ 24 × 160m ≈ 3.8km trails)
    minSpacingM: 160, // record a point every this many meters of HORIZONTAL travel
    warpResetM: 2500, // fix jump > this = hard-cut that track's buffer
    widthHeadM: 24, // camera-facing width taper (wide at the plane…)
    widthTailM: 3, // …thin at the tail)
    sweepFrames: 90, // free dead-track buffers every N frames
    // Chasing a plane puts the camera INSIDE its ribbon — collapse width
    // for points near the camera so the trail never smears the screen.
    // Round 6: end raised past minSpacingM (a segment could straddle the
    // camera with BOTH endpoints outside the old 120m window = the
    // formation "slab"), and nearK now takes the min over neighbors.
    nearFadeStartM: 60,
    nearFadeEndM: 600, // full width only beyond ~0.3nm — close trails slim down

    // Round 6: instant trails. On first sighting (and after a hard cut) the
    // full ring is synthesized backwards along the track's velocity — an
    // arcade fake (user-approved) that beats 15-20s of stub grow-in.
    backfill: true,
    // A recorded step this vertical is an altitude correction, not flight —
    // hard-cut + re-backfill instead of drawing a vertical column.
    vertCutM: 400,
  },
  // SPOTTER TRAILS (September 2026) — SATELLITE ONLY. The user: "we used to see
  // contrails of other planes as indicators with long lines … spot other
  // crafts in the distance". Four independent erasers had removed them in the
  // default satellite view: a ×0.18 brightness / ×0.25 width presentation
  // squeeze (be711f2), the cloud composite painting the analytic sky over every
  // depth-less mark (f0cd81e, fixed by lib/fly/sky-overlay-pass.js), world-metre
  // widths that go sub-pixel past a few km, and the ground rim fade killing
  // everything past ~91 km. TrafficTracers mounts <SpotTracers> (one draw:
  // ribbons + head glints) when spot.enabled && spot.styles[style]; toy,
  // streak mode and enabled:false keep the legacy RibbonTracers byte-for-byte.
  //
  // Still read here from the legacy keys above: max, alphaFloor, speedOn/Off,
  // sun.lerpPerSec, ribbon.warpResetM/vertCutM/nearFadeStartM/nearFadeEndM/
  // sweepFrames. NOT read by the spot path: styleGain, headSectionFrac,
  // sun.dayGain/nightGain/dayWidthK and SATELLITE_VISUALS.presentation.trail*
  // (they remain the rollback look).
  //
  // Every brightness is LINEAR in the post-cloud HDR buffer (after the
  // Enhanced pre-curve exposure, before bloom), so it compares directly with
  // the satellite bloom thresholds in force: 1.08 day → 0.91 night, smoothing
  // 0.2, and NO bloom on tier low. Visibility never depends on bloom.
  //
  // R16 taste rule (full neon ribbons over daylight photography read as a toy
  // overlay): by day the body is near-white VAPOUR drawn with a premultiplied
  // optical blend (out = vapour·a + dst·(1−a) + emission), so a day pixel is
  // ≤ max(sky, 0.95) + 0.12 and can never bloom into a tube; only the head
  // glint (a small white sun glint) blooms by day. Night is the airloom neon.
  spot: {
    // false = the legacy satellite ribbon: still drawn after the cloud
    // composite but WITHOUT the cloud gate (it paints over a deck in front) —
    // a rollback, not a look.
    enabled: true,
    styles: { satellite: true, toy: false },

    // ---- ONE draw, two fixed regions filled strictly by RANK (A before B,
    // so the draw range is contiguous). 96·70 + 416·30 = 19,200 verts: Uint16.
    nearSlots: 96, // ranks 0..95: 33 pairs (32 recorded + live head) + 4 glint verts
    farSlots: 416, // ranks 96..511: 13 pairs + 4 glint verts; 96 + 416 === TRACERS.max
    points: 32, // absolute float64 ring per ARMED track (slotted or not)
    farStride: 3, // far tier: recorded points with absSeq % 3 === 0, + the oldest, + the live head
    farPairs: 13, // must be ≥ 2 + ceil(points / farStride)

    // ---- priority (lower score wins): in view first, then distance. The
    // inspected/locked target scores 0. keep* = hysteresis so ranks don't flap.
    priority: { viewPadDeg: 6, offViewMul: 3.5, keepSlotMul: 0.85, keepNearMul: 0.8 },

    // ---- length in TRUE metres: L(D) = clamp(4000·(D/8000)^0.55, 4000, 14000)
    // × clamp(speed/220, 0.45, 1). Record spacing (world) = min(1500, L/32·k).
    // Jet: 4.0 km ≤8 km, 5.9 @16, 7.6 @26, 9.7 @40, 12.1 @60, 14 km ≥78 km —
    // long lines near you, shorter (and fainter — see prominence) far away.
    length: { nearM: 4000, refDistM: 8000, exp: 0.55, maxM: 14000, speedRefMps: 220, speedMinK: 0.45,
      maxSpacingWorldM: 1500 }, // every step < 0.6·warpResetM, even at 70°N

    vertSlope: 2.5, // cut when vStep > ribbon.vertCutM (400) AND vStep > 2.5·hStep
    backfillVertM: 600, // synthetic tail slope clamp = min(0.12, 600 / L_true)

    // ---- width (FULL widths). World metres near; a drawing-buffer PIXEL
    // floor far away (× H/1080, never below min*), corrected for the air
    // bend's vertical far-lift, so lines never break into dots.
    width: {
      headM: 18, tailDayM: 48, tailNightM: 5, // day vapour spreads with age, night neon tapers
      floorHeadPx: 1.6, floorTailPx: 1.1, minHeadPx: 1.3, minTailPx: 1.0, refHeightPx: 1080,
      energyMin: 0.5, // floored points: alpha & emission × max(0.5, sqrt(worldW / floorW)) — thin light, not tubes
      profileEdge: 0.3, // GPU soft edge on WIDE ribbons only (hairlines stay flat)
      coreK: 10, // white core exp(−10u²) on wide ribbons
      vScaleProbeM: 30, vScaleClamp: [0.4, 4], distScaleClamp: [0.5, 4],
    },

    // ---- body ----
    body: {
      vaporAlpha: 0.42, // day vapour opacity at the head end (× (1 − night))
      nearVapor: { minK: 0.35, startM: 4000, endM: 12000 }, // near: hull + engine plume carry the read
      emitDay: 0.06, emitNight: 0.55, // additive emission at the head end
      whiteDay: 0.5, // day emission colour = mix(band, white, 0.5·day)
      headFrac: 0.15, headBoostNight: 0.45, coreWhiteNight: 0.35, // night head 1.0: a soft glow, not a flare
      tailFloor: 0.18, tailFadeTT: 0.12, // taper = smoothstep(0,.12,tt)·(0.18 + 0.82·tt)
      goldGlow: 0.3, goldAltM: [4000, 9000], // dusk: sunlit high contrails catch gold
      hazeDay: 0.45, hazeNearM: 35000, hazeFarM: 140000, // deferred marks skip the aerial pass
      lockPresence: 1.15,
    },

    // ---- head glint: 4 verts in the SAME draw, a post-projection pixel
    // diamond (exempt from the edge-on collapse, so head-on traffic pops).
    // A SOFT DOT, not a star (user, live review: far glints read as a
    // starfield). Only traffic within reach — pickable/lockable — carries it;
    // it is gone by prominence.glintFarM.
    glint: {
      radiusPx: 3.5, minRadiusPx: 2.5, // r = max(2.5, 3.5·H/1080) buffer px; tips at 1.6 r
      farScale: 0.75, farMinPx: 2.0, bandNearM: 20000, bandFarM: 120000,
      dayGain: 0.8, nightGain: 1.3, // luma of the dot (tints are luma-normalised): barely blooms
      satDay: 0.3, goldMix: 0.5, // tint: white → band colour with night, → gold at dusk
      halo: 0.4, spikeNight: 0, // no 4-point spikes (the star read)
      nearFadeM: [3000, 8000], // WORLD distance: the hull carries up close (chase/cinema see none)
      pullM: 90, pullFrac: 0.25, // view-space pull so it composites over its own hull
      hazeDay: 0.4, hazeNearM: 40000, hazeFarM: 160000,
      pulse: { depth: 0, hz: 0.4 }, // still: a steady mark, never a blink (R8 BEACONS)
      lockBoost: 1.4,
    },

    // ---- prominence follows REACH (TRUE metres). Traffic you can act on —
    // lock-on acquires inside 10 km, hover picks the nearest — keeps the full
    // read; beyond, trails recede to faint hairlines and lose their glint, so
    // a busy sky reads as depth, not as a starfield of equal marks.
    // NIGHT: additive light over a black sky reads at any level, so past
    // reach every emissive mark (body, head, glint) also dims to nightFloor
    // by nightFarM (measured on the offline fixture, isolated targets: the
    // day law alone left 32 km at Δ120 and 48–64 km at Δ50–65 — a sky of
    // equal lines). Day keeps the gentle ramp (vapour recedes into a bright
    // sky on its own).
    prominence: { fullM: 15000, farM: 34000, bodyFar: 0.25, glintFullM: 15000, glintFarM: 30000, nightFarM: 32000, nightFloor: 0.22 },

    // ---- look: TRUE sun elevation, damped with TRACERS.sun.lerpPerSec ----
    look: {
      nightElDeg: -6, dayElDeg: 3, // night n = 1 − smoothstep(−6, 3, el)
      vapor: [0.78, 0.8, 0.84], // lum 0.80 (headroom for the forward sheen under the cap)
      gold: [1.0, 0.64, 0.38],
      goldVapor: 0.75, // vapour → gold by immersiveLighting().golden
      vaporMaxLum: 0.95, // < 1.08: optical vapour never blooms
      sunForward: 0.45, // vapour × (1 + 0.45·day·max(0, view·sun)^6)
      overcastVaporDim: 0.2, overcastGlow: 0.2, // R18: overcast dims vapour, ADDS white emission
    },

    // ---- tracer-owned GPU range fade (TRUE m × mercatorScale → world XZ).
    // Replaces the ground rim's ~45–91 km kill for sky-backed traffic only:
    // traffic well below the eye keeps the ground band (R11: no ghosts over
    // farmland). uEdgeFade itself is untouched.
    fade: { skyStartM: 150000, skyEndM: 185000, groundBelowEyeM: [2000, 500] },
  },
};

// Depth-less airborne overlays drawn after the cloud composite
// (lib/fly/sky-overlay-pass.js). cloudGate = analytic cloud-slab occlusion:
// this frame's cloud-march transmittance raised to the fraction of the
// marched slab in front of the mark, so trails never paint over cloud
// undersides. Point marks (glints, billboards) keep markFloor — a light
// glowing through cloud; lines (trail bodies, plumes) are fully occluded.
// enabled:false → billboards/wakes keep their pre-gate program keys.
export const SKY_OVERLAYS = {
  cloudGate: { enabled: true, markFloor: 0.2, billboards: true, wakes: true },
};

// Shoreline foam animation (toy water): a bright dash train scrolling
// along the baked foam ribbons. lenM = dash wavelength along the coast;
// speed = wavelengths per second (0.25 → one dash length every 4s).
export const FOAM = {
  lenM: 180,
  speed: 0.25,
};

// Round 13 Phase 5 (NEW — Checkpoint #3 scope, additive only): toy water
// MOONLIGHT streak. Dead-black toy water gets a moonglade — a shimmering bright
// band on the water running through the player along TOY.moonDirection's
// azimuth, brightest near the player and fading out. VALUE-ONLY (a brightness
// multiply on the existing dark ink-teal water — NO hue shift), shimmering on
// the existing foam clock. Rides applyFoamLayer (toy water material only; the
// foam key bumps foam-r8 → foam-r13). enabled:false = byte-noop.
export const WATER_MOON = {
  enabled: true,
  halfWidthM: 260, // perpendicular half-width of the moonglade band (world m)
  nearM: 400, // full brightness within this radius of the player…
  farM: 9000, // …faded out by here
  boost: 0.85, // peak brightness multiply on the water (value-only)
  shimmer: 0.006, // spatial frequency of the shimmer ripple (1/m)
};

// Road traffic pulses (toy, FLY_ATLAS_REWORK §4.3a): bright dash trains
// scrolling along motorway/trunk/primary arteries — data packets in the
// neon city. Same worker-baked arc technique as the foam; zero extra draws.
// Direction alternates per feature (worker flips the arc). Minor roads
// stay quiet on purpose (taste rule: quiet grid, loud arteries).
export const ROAD_PULSE = {
  lenM: 420, // dash wavelength along the artery (m)
  speed: 0.5, // wavelengths per second
  // Round 7 (Electric Night City): arteries read as light-strands — longer,
  // brighter dashes. Pre-round-7 values were duty 0.12 / boost 1.35.
  duty: 0.18, // lit fraction of each wavelength
  boost: 1.6, // diffuse multiplier at the dash head (clears bloom)
};

// Rooftop obstruction beacons (toy). Round 8 (decision 5): kept but SUBTLE.
// The round-7 heightFrac 0.8 threshold (× maxH 330 = 264m) left beacons
// near-extinct against the new height mapping; an ABSOLUTE 150m threshold
// restores them while smaller/slower/dimmer values calm the "blinking-dot"
// read the user disliked. Baked into the building geometry — zero draws;
// the quad rides the spire tip when a building has one (P2).
export const BEACONS = {
  minHeightM: 150, // absolute tall-building threshold (was heightFrac × maxH)
  sizeM: 1.1, // beacon quad edge (m) — smaller than the round-7 1.6
  color: '#ff6b6b', // aviation-red family (hero-accent exception: skyline dots)
  rate: 0.18, // blink cycles per second (slower)
  duty: 0.25, // lit fraction of each cycle
  dim: 0.15, // brightness while off (near-black embers)
  boost: 1.3, // brightness at full on (still clears bloom, gently)
};

// Round 8 (P2) roof detail system — worker-baked geometry into the building
// draw (zero extra draws). Per-building dispatch by (height, footprint area,
// edge count, hash); per-chunk caps throttle the triangle budget. Gables cap
// small houses, parapets give flat mid/high-rises a real lip, HVAC boxes add
// rooftop clutter, crowns/spires give the skyline emissive tops. Emissive
// crowns/spire-tips encode via the aFacade role (x ≤ -1.5) — no new attrs.
export const ROOFS = {
  parapet: { minH: 18, minAreaM2: 250, heightM: 1.1, insetFrac: 0.12, maxPerChunk: 240 },
  hvac: { minH: 18, maxH: 120, maxBoxes: 3, sizeM: [2, 5.5], hM: [1.4, 3.2], frac: 0.6, maxPerChunk: 160 },
  gable: { maxH: 16, maxAreaM2: 400, riseM: [2.2, 3.6], maxPerChunk: 320 },
  crown: { minH: 90, bandM: 3.5, insetFrac: 0.1, emit: 1.6 },
  spire: { minH: 120, hFrac: [0.08, 0.18], baseR: 1.6, emitTip: 2.2 },
  // Dark contact "skirt" per building (h ≥ 20): a footprint ×1.15 dark polygon
  // baked into the LAND group at a very LOW lift (0.15 — deliberately BELOW
  // the road liftEps stack; inverse of the runway-light lesson) so towers read
  // as grounded, not floating. aArc/aGlow sentinels pushed; capped per chunk.
  skirtMaxPerChunk: 200,
};

// Round 8 (P3) "Stylized-Premium" facade window GRIDS (replaces round-7
// WINDOWS random-dot lighting the user called "horrible"). Real window
// columns are centered per facade off the EDGE-LOCAL arc; rows are 3m
// floors. Lighting is STRUCTURED: whole contiguous lit/dark FLOORS ×
// office RUNS of adjacent windows × corner-office boost, and even UNLIT
// windows darken 25% so the dark-glass grid reads everywhere. Adds a
// per-fragment street-level AO foot-darkening. Colors live in toy-palette
// (windowWarm/windowCool/windowEdge — user-tuned). Zero extra draws.
export const WINDOW_GRID = {
  colPitchM: 2.6, // window column pitch along a facade (true m, edge-centered)
  floorHM: 3.0, // one floor (row) height (m)
  litFloorFrac: 0.72, // fraction of floors that are lit (× per-building litBias)
  litCellFrac: 0.55, // within a lit floor, fraction of office-runs lit
  runLen: 3, // adjacent windows sharing one lit/dark decision (office suite)
  cornerBoost: 0.35, // brightness bump on the two corner columns
  boost: 1.7, // lit-cell brightness multiplier (clears TOY.bloomThreshold)
  groundRows: 1, // dark floors at street level (storefronts read via roads)
  flickerFrac: 0.015, // fraction of cells slowly toggling on the beacon clock
  edgeStartFrac: 0.9, // parapet edge glow starts at this fraction of wall height
  // Round 8 fix (F5): 0.5 → 0.85 — the rim accent is what makes roof PLATES
  // read from above now that caps are mid-slate (roof-3500 user repro).
  edgeBoost: 0.85,
  footAO: 0.45, // street-level ambient-occlusion darkening at the foot
  footAOFalloffM: 12, // exponential AO falloff height (m)
  // Round 8 fix (F5): crown/spire-tip emissive floor — fraction of the
  // crown's (already boost-multiplied) color written as TRUE emissive after
  // lighting, so skyline crowns clear TOY.bloomThreshold (0.56) at range
  // instead of multiplying near-black moonlit diffuse (~26 × 2 ≈ 68 luma).
  crownFloor: 0.7,
};

// Round 13 Phase 5 (NEW — Checkpoint #3 scope, additive only): roof CONTENT.
// The 3rd recurrence of "hollow rooftops at ~1,100 ft" — from above, toy roof
// caps read dark/empty. This is a SHADER-ONLY treatment (no worker change): the
// facade-grid fragment gives UP-FACING roof caps/details (vFacade.x == -1 &&
// world-normal.y > upMin) a dim skylight LATTICE (world-XZ grid of lit panes)
// plus a crownFloor-pattern luminance FLOOR so caps clear near-black and read as
// lit-from-within panels. Value-only, INK+ICE (the lattice rides the existing
// roof diffuse tone; the floor is a fraction of it — no hue). Conservative
// defaults so verify-neon-city's white-out gate (luma>170 ≤14%) holds; the
// top-down variance gate (verify-roofs) only rises. All live-tunable with the
// user in the Checkpoint #3 session.
export const ROOF_CONTENT = {
  enabled: true,
  roofUpMin: 0.6, // world-normal.y above this = an up-facing roof surface
  roofCellM: 6.5, // skylight lattice cell period (world m)
  roofPaneEdge: 0.4, // half-cell fraction the lit pane fills (grid lines between)
  roofGridBoost: 0.5, // pane brightness bump over the roof diffuse
  roofFloor: 0.22, // emissive luminance floor (fraction of the lit roof color)
};

// Round 7: runway edge lights — small bright quads baked along aeroway
// runway lines into the LAND group (aGlow arc attribute), plus threshold
// crossbars at both ends. Zero extra draws; chase rides the pulse clock.
export const RUNWAY_LIGHTS = {
  spacingM: 60, // edge-light spacing along the runway
  sizeM: 1.9, // light quad half-size feel (edge length ≈ 2×)
  offsetM: 3, // outboard of the runway ribbon edge
  boost: 2.0, // brightness multiplier (well past bloom)
  chase: 0.35, // 0 = steady lights; >0 = slow "rabbit" chase speed factor
};

// Round 7: distant town glow-domes (toy only) — ONE instanced additive
// dome mesh at nearby POI cities, faded in past the detailed rings and
// dissolved at the rim with the shared edge-fade band. +1 draw total.
export const TOWN_GLOW = {
  // Round 12: pool doubled — at cruise the placement radius follows the
  // altitude-extended fade band (getEdgeFade().endM), so a metro area can
  // legitimately field >48 towns. Still ONE draw (instances are ~free);
  // low tier keeps the round-7 pool. Placement now sorts by distance and
  // keeps the NEAREST maxByTier[tier] (the round-7 loop took the FIRST N in
  // POI-list order — invisible at 30km, arbitrary at 90km).
  max: 96, // instance pool (mount-time mesh size; = maxByTier ceiling)
  maxByTier: { high: 96, medium: 96, low: 48 },
  radiusM: 1400, // dome ground radius
  heightFrac: 0.3, // dome height = radius × this
  fadeInStartM: 9000, // beyond the full-detail ring…
  fadeInEndM: 14000, // …fully present before the rim fade starts (toy 14km)
  maxRangeM: 30000, // placement floor; live range = max(this, band end)
  opacity: 0.35,
  refreshSec: 2, // city-set recompute cadence (never per frame)
  // Round 12: horizon towns must read as glow POOLS, not sub-pixel dots —
  // dome radius × 1 + (mul−1)·smoothstep(startM, endM, d). Inert below
  // startM (= the round-7 maxRangeM), so the low-altitude look is identical.
  // Same shape as LETTERS.farScale.
  farScale: { startM: 30000, endM: 110000, mul: 2.5 },
};

// Round 13 Phase 5 (NEW — Checkpoint #3 scope, additive only; does NOT touch any
// TOWN_GLOW value listed in R12 §7): TownGlow warm CORES. R12's cruise planet
// "has geography but no LIGHT" — the dome halos are a diffuse blue wash. Each
// town gets a SECOND, smaller additive instance at its center in a WARM off-
// white that clears TOY.bloomThreshold (0.56) so the metro core reads as a hot
// glow point under bloom (city warmth — a WARMTH move, within the INK+ICE taste
// lock; no hue jump). Rides the SAME nearest-N town set as the domes (one extra
// instanced draw, +1 total). enabled:false = the core mesh never mounts.
export const TOWN_CORES = {
  enabled: true,
  color: '#f4e6cf', // warm off-white (low-saturation; a warmth move, not a hue move)
  radiusFrac: 0.34, // core radius = dome radius × this
  heightFrac: 0.55, // core dome height = core radius × this (a taller hot bump)
  opacity: 0.6, // additive strength (× fade); clears bloom at the center
  minTier: 'medium', // low tier keeps the round-7 single-dome look (skip cores)
};

// Round 8 (P5): procedural landmark monuments (toy only) — one InstancedMesh
// per archetype (9 archetypes since the round-8.5 'church' × poolPerArchetype
// instances) plus ONE shared additive hero-halo mesh under each placed
// monument (medium/high tiers only). +10 draws total. Monument heights are REAL-WORLD meters authored in
// the POI DB (poi.hM) × scaleBoost; placement runs on the same 2s cadence +
// immediate rebase re-place as TOWN_GLOW. Landmark POI letters lift by
// hM × scaleBoost + 30 so the name floats above the monument, not inside it.
export const LANDMARKS_3D = {
  poolPerArchetype: 8, // instances per archetype InstancedMesh
  // Round 8 fix round: capped at the toy fade band's END (was 45000). The
  // anchor-bend rim dissolve MULTIPLIES rgb toward 0 — additive halos read
  // that as transparency, but the OPAQUE monument bodies past the fade band
  // rendered as pure-black silhouettes against the sky (reviewer-confirmed).
  // Round 11 note: in satellite the fade band starts at 60km, so 26000 is
  // no longer a silhouette clamp there — it's a plain range/perf knob.
  maxRangeM: 26000, // = WORLD_EDGE.fade.toy.endM — monuments dissolve WITH the terrain
  scaleBoost: 1.35, // monuments read at range without dwarfing the city
  refreshSec: 2, // placement recompute cadence (never per frame)
  haloOpacity: 0.42, // additive hero-halo strength (medium/high only; fix-round lift)
  // Round 11: monuments mount in SATELLITE too (they were toy-only — the
  // Day default had zero landmarks). Daylight restyle: no neon vertex
  // palette, one sun-lit stone tint (the scene's day sun/hemi light it).
  // Round 13 (P4) satStyle v2 — the flat Lambert #cfc8ba was nearly invisible
  // against imagery (monuments-sat-01-redeemer-gl.png). Now a two-tone STONE
  // toon ramp (MeshToon + a 3-step grey gradient) gives the day sun real
  // sculpted banding — sunlit faces read bright, shaded faces read dark — so
  // the form pops as daylight stone (NOT neon; the toy monument keeps its own
  // colored ramp). The halo also strengthens to a warm daylight rim-glow (a
  // soft white/gold, not the toy's blue) so the monument reads as "present" on
  // the ground. NOTE: this satStyle block OVERLAPS the R11 §4 pending sign-off
  // table — FLY_ROUND13_PLAN §7 explicitly sanctions tuning it here; the
  // orchestrator surfaces the overlap to the user.
  satStyle: {
    color: '#d7d0c2', // weathered stone base (lifted a touch — the ramp darkens shade)
    ramp: [120, 196, 255], // 3-step grey toon gradient: deep shade → mid → sunlit
    haloOpacity: 0.16, // up from 0.1 — a readable daylight presence glow
    haloColor: '#ffe9c8', // warm daylight rim (replaces the toy blue monumentHalo)
    // Round 18 (A2) — the "blank clay prism" fix, VALUE ONLY (satellite taste
    // lock: no toy tint on Esri imagery). Two halves:
    //  (1) a `variant:'sat'` GEOMETRY set (landmarks-3d.js) adds setback
    //      ledges / cornice steps / a chamfered tower shaft / buttress hints /
    //      a drum step — silhouette, which is what actually reads at range.
    //      The TOY geometry is untouched (verify-monuments guards its pixels).
    //  (2) those sat parts carry value-only GREY vertex colours (zero hue) and
    //      the satellite MeshToon flips vertexColors:true, so the flat stone
    //      tint above gains contact-darkening at the base, sky bounce at the
    //      top and light-catching cornices. Every number multiplies the tone —
    //      1.0 everywhere would be the R13 look byte-for-byte.
    value: {
      baseMul: 0.84, // vertex multiplier at the monument's base (y = 0)
      topMul: 1.06, // …at its top (y = 1): ground grime → sky bounce
      // Role tone = the toy palette hex's LUMA ÷ monumentBody's, clamped here.
      // One number carries every part's role across both styles: a monumentTrim
      // cornice lands at roleMax, a monumentDark plinth at roleMin, a body face
      // at 1 — value only, the neon hue discarded entirely.
      roleMin: 0.8,
      roleMax: 1.16,
      accentTone: 1.18, // tips/crowns — the toy EMIT ×3.2 would blow out on imagery
    },
  },
  // Round 13 Phase 5 (NEW — Checkpoint #3 scope, additive only): toy monument
  // FLOODLIGHT. Monuments read as dark stacks over a crude halo puddle at night.
  // A bottom-up vertex-baked brightness gradient (baked into the geometry vertex
  // colors — TOY only; the satellite material has vertexColors OFF so it ignores
  // this, staying byte-identical) reads as "floodlit from the ground". Applied to
  // the STONE parts only (emissive accent tips keep their glow). Value-only, no
  // hue. enabled:false = byte-identical monument (the round-8 look).
  floodlight: {
    enabled: true,
    baseBoost: 1.35, // vertex-color multiply at the monument's base (y = 0)
    topMul: 0.82, // …fading to this at the top (y = 1) — floodlit-from-below read
  },
  // Round 13 Phase 5 (NEW): the toy hero halo is a soft radial-gradient GROUND
  // pool (a CircleGeometry disc + generated radial alpha) replacing the crude
  // flat hemisphere "puddle". Satellite keeps its hemisphere (P4). Value/size only.
  toyHalo: {
    radiusFrac: 1.6, // pool radius = monument base radius (sy·0.55) × this
    opacity: 0.5, // additive (the soft gradient tapers it — reads dimmer than the disc)
  },
};

// Round 13 Phase 5 (NEW — Checkpoint #3 scope, additive only): toy MOON disc +
// richer stars on the SkyDome (bespoke ShaderMaterial, outside the cache-key
// registry). The moon sits on TOY.moonDirection; stars gain per-star size +
// brightness variation (the old field was uniform pinpricks). Cool white (ICE
// family — value only). enabled via the SkyDome `moon` prop (toy only).
export const MOON = {
  color: '#dfe6ff', // cool moonlight white (ICE family)
  angularR: 0.052, // moon disc angular radius (dome-direction units)
  glowR: 0.16, // soft halo radius around the disc
  brightness: 0.62, // additive disc brightness (clears bloom gently)
  glowStrength: 0.18, // soft halo additive strength
};

export const CONTRAIL = {
  minAltM: 6000, // contrails only form in the cold air above this altitude
  width: 22, // meshline lineWidth = 0.1 × width, world units (≈2.2m ribbon)
  length: 20, // ×10 = point history frames
  opacity: 0.55,
  color: '#eef4fb',
  // Round 13 Phase 2 — altitude-scaled presence (user's stated satellite joy:
  // "contrails always look sharp"). Just above minAltM the ribbon is thin/faint
  // (thin cold air); by fullAltM (cruise) it is wide + sharp. width & opacity
  // lerp *Lo→*Hi across [minAltM, fullAltM]; the FADE_BAND still owns the
  // on/off ramp at minAltM. opacity is clamped ≤1 by the material.
  altScale: {
    fullAltM: 11000,
    widthLo: 0.55,
    widthHi: 1.4,
    opacityLo: 0.65,
    opacityHi: 1.35, // × base 0.55 ⇒ ~0.74 at cruise
  },
  // Twin per-engine ribbons: the fighter has twin exhausts, so emit TWO ribbons
  // offset ±engineSpanM/2 perpendicular to the heading (doubles the player's
  // ribbon draws 1→2 at most). twin:false = the round-6 single centerline ribbon.
  twin: true,
  engineSpanM: 3.4, // lateral separation between the two emitters (world m)
  // Round 17: how far behind the aircraft's own position the ribbon is emitted
  // (world m, absolute frame). Was a bare literal in Contrail.jsx; the hangar's
  // 70 m cargo needs ~42 m or its trail starts inside the fuselage. This value
  // IS the fighter's, so the default path is unchanged.
  backM: 12,
  // Camera-facing ribbons turn their full width toward the camera — with
  // the chase cam sitting basically INSIDE the player's own trail, even a
  // 2m ribbon filled a giant white wedge at altitude. Collapse the width
  // for points near the camera (zero at start, full by end). Round 6: the
  // chase cam trails ~100m back, so the window must clear the whole
  // camera-to-plane gap — the old 25/80 left the last two segments at
  // ~0.5m width 35m from the lens = the FL300 "white spear".
  nearFadeStartM: 60,
  nearFadeEndM: 180,
};

// ---------------------------------------------------------------------------
// Terrain tiles (tokenless sources — no API keys anywhere)
//   imagery: Esri World Imagery (attribution required, see tile-sources.js)
//   elevation: AWS Open Data Terrarium tiles (Mapzen dataset, z0-15)
// ---------------------------------------------------------------------------

// Round 7: airport interaction — buzz-the-tower / touch-and-go detection
// (lib/fly/airport-buzz.js, fed at 1Hz from the Contracts interval). AGL is
// judged against the airport's sampled elevation; the flight model's hard
// floor is 50m, so touch-and-go is a dip-below + prompt climb, not
// wheels-on. Arcade generosity over realism — tune freely.
export const AIRPORT_BUZZ = {
  radiusM: 2500, // detection radius around the airport POI (true m)
  buzzAglM: 140, // below this (sustained 2 ticks, fast) = buzzed the tower
  minSpeedMps: 70, // no credit for hovering onto the field
  touchAglM: 75, // dip below this arms a touch-and-go…
  climbDeltaM: 40, // …climb this much above the dip floor…
  climbWindowSec: 8, // …within this window = touch-and-go
  cooldownSec: 120, // per-airport per-type quiet period
};

// Round 7: satellite depth pass — DEM-normal hillshade multiplied over the
// Esri imagery (fragment-side; the tile material's real lighting stays
// authored), sun-direction driven by the day cycle. strength 0..1 is the
// master knob; ambient = brightness of fully shaded slopes; lift = extra
// pop on sun-facing slopes. anisotropy fixes low-pass texture smearing.
export const HILLSHADE = {
  strength: 0.55,
  // Round 11: hillshade is a live uniform, so it can degrade with the
  // quality tier for free (low tier trades relief pop for fill rate).
  strengthByTier: { high: 0.55, medium: 0.55, low: 0.35 },
  ambient: 0.55,
  lift: 0.15,
  // Round 13 (P4) hillshade v2 — two cheap DEM-shading terms folded into the
  // SAME tile fragment patch and enveloped by the SAME uHillStrength master
  // (so verify-sat-depth's strength-0 A/B toggle captures ALL of it, and toy
  // tiles — uHillStrength 0 — stay byte-identical): (1) slope-driven ambient
  // occlusion, valley/canyon walls deepen with the normal's tilt from world-up
  // (1 − aoStrength·slope); (2) a slope saturation nudge so rocky relief gains
  // a touch of chroma. Both tier-gated (low tier gets less/none).
  aoByTier: { high: 0.34, medium: 0.28, low: 0.14 },
  satByTier: { high: 0.22, medium: 0.18, low: 0.0 },
  // Round 13 (P4) low-AGL procedural micro-detail — breaks the "photo taped to
  // a table" read of z16 imagery mush (scripts/satdepth-04-valley-low.png).
  // A high-frequency value-noise LUMA grain (content-agnostic — a tiling grass
  // texture on real imagery reads fake past its own footprint, the A4 lesson),
  // faded IN below inAglM and OUT by outAglM (the SKY.altAtmo eyeAgl pattern —
  // driven per-frame from FlyScene's -50 block via setMicroDetail). Satellite-
  // only (style-gated to 0 → toy pixel-stable). scaleM = noise cell period in
  // world meters; amp = ± luma fraction at full strength; tier-gated (low off).
  micro: {
    strengthByTier: { high: 1.0, medium: 0.85, low: 0.0 },
    scaleM: 5.5,
    amp: 0.1,
    inAglM: 1500,
    outAglM: 2500,
  },
  minElRad: 0.15, // graze floor (night/dawn) — relief stays readable
  maxElRad: 0.9, // noon cap — a zenith sun would flatten every slope
  // Round 11: 8 → 4 — satellite is the DEFAULT view now and was never
  // perf-certified; aniso is pure sampler bandwidth (after DPR, the biggest
  // iGPU tile lever, and this camera lives at the grazing angles where it
  // costs the most). The tier map applies to NEW tile textures only, so a
  // mid-flight degrade never forces a re-upload hitch — the field converges
  // as tiles stream.
  // Round 19 (B, decision 2 — SANCTIONED by-tier restructure): high goes
  // 4 → 8, medium/low BYTE-IDENTICAL (4 / 2). This camera lives at grazing
  // angles, which is exactly where aniso buys the most; R11 dropped it to 4
  // as a blanket perf floor when satellite became the default and was never
  // re-certified per tier. `anisotropy` (the un-tiered fallback) stays 4 so
  // nothing that misses the tier map changes behaviour.
  anisotropy: 4,
  anisotropyByTier: { high: 8, medium: 4, low: 2 },
};

export const TILES = {
  // Round 11: 17 → 16 — z17 quadrupled low-AGL texture churn and satellite
  // is the default now; revert-knob, evaluate live (round 7 raised it).
  // Round 19 (B, decision 2 — SANCTIONED by-tier restructure): z17 comes BACK
  // on the high tier only. R11's objection was churn, not budget: the LRU
  // (lruBudgetBytes — R22 CORRECTION: that key was already DEAD when this was
  // written; nothing reads it, three-tile 0.12.1 has no such budget, and what
  // actually bounds resident texture memory is the quadtree's own unload of
  // non-visible subtrees. verify-aerial's texture-bytes gate is the real
  // instrument — see the R22 deletion note below),
  // and the quadtree descends to z17 only where screen-space error demands it
  // (low AGL), so the extra level is paid exactly where the field study found
  // the "magnified blur" (P5) and nowhere else. `satMaxZoom` stays as the
  // by-tier fallback so any un-tiered reader keeps the R11 value.
  // Consumed in lib/fly/tile-sources.js; verify-aerial gates boot ≤ +20% and
  // texture bytes ≤ 300 MB, with an LODThreshold clamp as the named fallback.
  satMaxZoom: 16,
  satMaxZoomByTier: { high: 17, medium: 16, low: 16 },
  // Round 19 (B) — THE z17 DRAW CLAMP, and the reason z17 is affordable.
  // MEASURED: turning z17 on alone took the verify-sat-depth Owens pose from
  // 255 to 270 draws against a gate of 261 that is explicitly not
  // re-baselineable (plan §2). One extra level quadruples the tiles in the
  // near ring, and those are real draws.
  //
  // three-tile subdivides a tile when `distance / tileSize` (×0.8 in frustum)
  // is <= LODThreshold, so LOWERING the threshold makes every level subdivide
  // CLOSER IN. That is exactly the trade the field study asked for: z17 texels
  // directly under and ahead of the aeroplane (P5 "magnified blur"), paid for
  // by a tighter mid-field ring that was over-tessellated for its screen size
  // anyway. It is the plan's named fallback ("clamp the z17 descent via
  // LODThreshold rather than ship the regression") applied to draws.
  // MEASURED at the verify-sat-depth Owens pose (draws, high tier):
  //   z16 + threshold 1  (R18 baseline) ....... 255
  //   z17 + threshold 1  (naive)  ............. 270   ← breaks the 261 gate
  //   z17 + threshold 0.86 (shipped) .......... 209   ← sharper AND cheaper
  // The last row is not a compromise: the A/B screenshots
  // (scripts/r19-b-lod-baseline-r18.png vs r19-b-lod-cand-086.png) show MORE
  // ground and ridge detail than the R18 baseline. z17 buys texel resolution
  // where the eye is; the tighter threshold sheds mid-field GEOMETRY that was
  // subdivided far below its screen footprint and was costing draws for
  // silhouette nobody could resolve.
  // High only; medium/low keep three-tile's default 1 byte-identical.
  lodThresholdByTier: { high: 0.86, medium: 1, low: 1 },
  // Round 22 (A TERRA, debris): the comment here read "Terrarium data ceiling"
  // — a leftover from the AWS Terrarium provider that R7 replaced with Esri
  // WorldElevation3D/Terrain3D LERC (lib/fly/tile-sources.js has been Esri-only
  // for fifteen rounds). The ceiling is now a MEASURED property of Esri's
  // service: probed 2026-08-07 at all six R22 poses
  // (scripts/r22-a-esri-probe.json), Terrain3D serves real LERC through z16
  // (20–68 KB) and a degenerate 67-byte constant-surface tile at z17. 15 stays
  // the shipped value for every tier; TERRA_SHARP.demMaxZoom raises the HIGH
  // tier to 16 behind the flag (plan §5.5) via tile-sources.demMaxZoomFor().
  demMaxZoom: 15,
  // Round 22 (A TERRA, debris, 2026-08-07): `lruBudgetBytes: 140MB` and
  // `viewDistanceM: 250000` were DELETED. Both were dead — grep-proven: the
  // only surviving references in the whole tree were the R19 comment above and
  // these two lines. Neither was ever read by three-tile, terrain-engine or
  // tile-sources, so neither ever bounded anything; keeping them invited the
  // exact mistake R19 made, which was to argue z17 was affordable because "the
  // LRU is unchanged".
  // Round 6: three-tile's default loader concurrency (5) throttled the
  // z2→z14 LOD descent after long warps — the dominant cost of the 10-25s
  // cross-continent stream-in. Browser still caps per-host connections.
  maxThreads: 10,
};

// SPICY traffic pings (FLY_ATLAS_REWORK §4.4a): first sighting of military
// or epic+ rarity traffic in range → arcade toast + minimap ring + blip.
// Session-scoped dedup (a hex pings once per Fly session); scanned on the
// discrete 2s cadence, never per frame.
export const SPICY = {
  scanIntervalMs: 2000,
  maxRangeNm: 50, // don't ping about contacts half a poll-radius away
  // Round 6: raised epic → legendary. Rarity bonuses let ordinary GA
  // (C172s!) clear the epic gate, flooding the stack — military contacts
  // always ping regardless of this tier. Live-tune to taste.
  minTier: 'legendary', // non-military traffic must be at/above this tier
  // Trivial GA types that carry MILITARY hex codes (Civil Air Patrol
  // Cessnas etc.) — these do NOT get the military auto-ping; they must
  // clear minTier like civilians. This was the "SPICY Cessna 172" flood.
  gaTypes: ['C172', 'C152', 'C182', 'C206', 'C210', 'P28A', 'PA28', 'SR20', 'SR22', 'DA40', 'DA42', 'BE36', 'C177', 'C72R'],
  pulseSec: 6, // minimap attention-ring duration
};

// ---------------------------------------------------------------------------
// Round 17 "Your Wings" — LIVING-WORLD CONTRACTS
// ---------------------------------------------------------------------------
//
// R16 built real weather, a real sun and 1,900+ tagged POIs; none of it fed
// gameplay. These are the thresholds for the nine contracts that read them.
//
// TWO TIERS ON PURPOSE. `offer` decides whether a contract may be HANDED to
// the player (rotated in); `progress` decides whether it TICKS. Offer is the
// looser of the two so a storm contract arrives as the front rolls in and
// survives a lull mid-shower instead of appearing and instantly rotating out.
//
// Weather and night contracts are SATELLITE-ONLY by construction: toy never
// fetches weather (use-fly-weather bails on style) and has no live
// `runtime.sun` at all — FlyScene's day cycle returns early in toy, so the
// value is undefined at boot and STALE after a satellite→toy switch. A night
// objective judged on a stale sun would be a lie, so `contractEligible`
// refuses both classes outside satellite rather than guessing.
export const CONTRACTS_LIVING = {
  // Consecutive 1 Hz ticks an ACTIVE weather/night contract may spend
  // ineligible before it silently rotates out (no stamp, no points). The
  // weather moved on; the objective should too.
  staleSwapSec: 30,

  // "Is there enough weather/darkness to OFFER this?"
  offer: {
    precipT: 0.15, // wx.precipT — any real precipitation
    fogT: 0.2, // wx.fogT — visibility is starting to close in
    windMps: 10, // |wind| — breezy
    overcastT: 0.4, // wx.overcastT — a deck is forming
  },

  // "Does the objective actually tick right now?"
  progress: {
    precipT: 0.35, // storm-chaser: in the weather, not near it
    fogT: 0.45, // ifr-legs: genuinely IMC
    windMps: 15, // wind-rider: a real blow
    windAglM: 200, // …and actually aloft (no taxiway credit)
    overcastT: 0.6, // above-weather: there IS a deck to be above
    overcastAltM: 6096, // FL200 in meters
  },

  // Sun fraction at/below which the world counts as night. Mirrors
  // SKY_LIVE.nightSky.starZeroFrac — the frac at which the satellite dome
  // starts showing stars, i.e. the first moment it LOOKS like night. Kept as
  // its own number so the gameplay definition can be tuned without moving the
  // sky (and vice versa).
  nightFrac: 0.16,

  fogStepM: 1000, // ifr-legs counts progress per kilometre flown in fog
  overflyRangeM: 2500, // overfly-kind (hotspot) pass radius — = the landmark one

  // The daily set: N picks from the MECHANICAL templates only, seeded on the
  // UTC day number, so every player in the world gets the same two objectives
  // and both are completable in any weather, anywhere.
  daily: {
    count: 2,
    mult: 2, // a daily pays double
  },

  saveDebounceMs: 800, // trailing debounce on the localStorage snapshot
};

// Round 9 (R9-1): the boot loading screen. Fly-only pivot — app/page.js
// mounts FlyMode directly and this overlay covers the canvas until the world
// is actually ready. Progress is REAL (no fake timers): three weighted gates
// polled from runtime signals. window.__flyBoot = { phase, pct } is the
// harness contract (pct hits 100 exactly at reveal and stays).
export const BOOT = {
  pollMs: 150, // gate poll cadence (DOM overlay, never per-frame React)
  weights: { world: 0.6, models: 0.25, frames: 0.15 },
  // Gate (a), toy: every ring-0 ("full" detail) chunk finalized AND the
  // drape queue empty, held this long (a refresh can requeue chunks).
  worldHoldMs: 1000,
  // Gate (a), satellite: the tile layer exposes no per-tile "ready" event,
  // so we use the download-queue heuristic — engine.downloading === 0 held
  // worldHoldMs after at least one in-flight download was observed. A fully
  // browser-cached session may never show downloading > 0, so after
  // satGraceMs with the engine live + frames rendering we accept the drain.
  satGraceMs: 4000,
  minFrames: 2, // gate (c): rendered frames post-Suspense (shader warm)
  geoTimeoutMs: 2500, // spawn: geolocation quick-timeout before fallbacks
  lastPosSaveMs: 10000, // persist 'fly-last-pos' cadence (plus pagehide)
  maxBootMs: 45000, // absolute ceiling — a dead tile CDN can't trap the boot
  readyHoldMs: 300, // Two stable polls after all satellite reveal terms pass.
  revealMs: 180, // In sync with the title photo fade.
};

// Round 16 "Living World" — REAL weather at the player's position (satellite
// only; toy never fetches and never reads this block). `/api/weather` proxies
// two keyless sources (open-meteo → aviationweather METAR) and
// lib/fly/weather-model.js turns the payload into the numbers below.
//
// THE INVARIANT: with no data — or `window.__flyWeatherOverride = 'baseline'`,
// which scripts/_boot.js pins for the whole harness fleet — every multiplier
// here is the EXACT identity, so the deck, the atmosphere and the drift are
// bit-for-bit the R15 look. `enabled: false` is the one-line whole-feature
// revert (the hook stops fetching, runtime.weather is never created, and every
// consumer takes its no-weather branch).
export const WEATHER = {
  enabled: true,
  cellDeg: 0.25, // position → weather cell (query key AND upstream coords)
  // 'baseline' = a total upstream miss shows NO weather (honest: the round's
  // premise is real weather). 'procedural' switches on the designed seeded
  // fallback in weather-model.js — a USER decision, not an agent's.
  // Explorer owner correction (2026-10-07) supersedes the R19 procedural
  // fallback: weather must come from the feed. An upstream miss renders the
  // neutral baseline and remains unavailable in the data-status indicator.
  fallback: 'baseline',
  // Cover % → deck state (weather-model classifyCover: <12/<35/<60/<88/≥88;
  // no data → 'baseline'). presence = fraction of puffs kept (per-puff by a
  // stable hashed rank, so thinning is deterministic and harness-stable),
  // size/opacity multiply the certified puff scale + material opacity, and
  // overcast drives the grey lid / fog / bloom / sun-dimming authority.
  coverage: {
    feather: 0.12, // presence cut softness — puffs dissolve, never pop
    baseline: { presence: 1, size: 1, opacity: 1, overcast: 0 },
    clear: { presence: 0.05, size: 0.9, opacity: 0.9, overcast: 0 },
    few: { presence: 0.3, size: 0.95, opacity: 1, overcast: 0 },
    scattered: { presence: 0.65, size: 1, opacity: 1, overcast: 0 },
    broken: { presence: 1, size: 1.15, opacity: 1.1, overcast: 0.45 },
    overcast: { presence: 1, size: 1.35, opacity: 1.25, overcast: 1 },
  },
  // The overcast LOOK. cloudGrey/tintK ride CloudField's existing ~10s tint
  // cadence (lerp the lit-deck tint toward grey by overcastT·tintK); rimGrey/
  // voidGrey are how far applyWeatherAtmo desaturates the rim triple toward
  // its own luma, and lumaK darkens that grey a touch (a real overcast lid is
  // dimmer than the blue sky it replaced). All four are pure live-tune knobs.
  overcast: {
    cloudGrey: '#aab4c4',
    tintK: 0.7,
    rimGrey: 0.55,
    voidGrey: 0.35,
    rimLumaK: 0.82,
    voidLumaK: 0.9,
  },
  // Visibility → fog. refM is "as good as it gets" (a METAR '10+' is a
  // reporting ceiling, not a measurement — weather-model ignores those);
  // below it the scene fog density is multiplied up to maxMul and HARD-capped
  // at densityCap so a 200m-vis report can never white the world out.
  vis: { refM: 15000, minM: 800, maxMul: 8, densityCap: 5.2e-5, hazeAdd: 0.28 },
  // Wind. baseMps MUST equal CLOUDS.driftMps: the cloud integrator accumulates
  // only the DEVIATION from it, so a baseline session reproduces today's
  // `driftMps * t` exactly (see CloudField).
  wind: { baseMps: 5, maxMps: 22 },
  // Precipitation (PrecipLayer — one instanced quad, GPU-only animation).
  // countByTier low:0 means the layer never mounts on the low tier at all.
  precip: {
    minT: 0.35, // any reported precip is at least this heavy (reads as rain)
    mmFull: 2.5, // mm in the report interval that counts as full intensity
    snowTempC: 1, // tie-break: precip below this is snow whatever it claims
    countByTier: { high: 900, medium: 420, low: 0 },
    radiusM: 150, // camera-following cylinder
    heightM: 90,
    showAbove: 0.02, // precipT below this = parked (0 draws)
    fadeOutAglM: 3500, // you fly out of the top of the weather…
    fadeSpanM: 900, // …over this band
    rain: { fallMps: 11, lenM: 3.2, widthM: 0.12, opacity: 0.5, color: '#d7e6f7', leanK: 0.09, sway: 0 },
    snow: { fallMps: 1.6, lenM: 0.32, widthM: 0.32, opacity: 0.8, color: '#ffffff', leanK: 0.35, sway: 1.5 },
  },
  // Damping (expApproach time constants, seconds). Weather must ARRIVE, never
  // cut: the deck thickens over ~8s, ambience over ~5s, wind veers over ~12s
  // (an undamped wind change teleports the deck — the R13 satSmooth lesson),
  // and precipitation starts/stops in ~2s. tint/target/cell are the discrete
  // cadences: tintMs is CloudField's existing 10s sun-tint interval (changing
  // it changes certified behaviour), targetMs recomputes targets (and picks up
  // __flyWeatherOverride), cellMs re-keys the query from runtime.geo.
  smooth: {
    deckSec: 8,
    ambienceSec: 5,
    windSec: 12,
    precipSec: 2,
    tintMs: 10000,
    targetMs: 1000,
    cellMs: 15000,
  },
  // Upstream cadence: weather moves in tens of minutes, not seconds.
  poll: { refetchMs: 600000, againMs: 30000, staleMs: 300000 }, // againMs: while nobody has an answer
};

// Round 16 (A4 "GND-C") — SATELLITE DISTANT CITY GLOW. The road network is a
// LOCAL read (z13 ring, ~9km, culled by 5.2km AGL); past it a night satellite
// city still fell off a cliff into black. This is TownGlow's satellite sibling:
// ONE additive hemisphere + ONE warm core at every POI city inside the band
// (2 instanced draws TOTAL, both ALWAYS issued so the draw count never moves
// with the clock — the sun drives per-instance COLOR only, and black on an
// additive material is invisible). Three deliberate differences from TOWN_GLOW:
//   • ground = RAW DEM elevation, no TOY_WORLD.terrainExaggeration/groundLift
//     (the R11 monuments lesson — satellite ground is raw);
//   • a SODIUM palette (real cities glow warm-orange from sodium/LED street
//     lighting) instead of the toy's cool PALETTE.townGlow;
//   • night-gated: instance colors are multiplied by the γ ramp below, which is
//     the EXACT SAT_BUILDINGS.night / SAT_ROADS.night ramp shape, so the domes,
//     the road web and the building windows all come up together at dusk.
// Placement runs on the same 2s cadence + immediate rebase re-place as TownGlow.
// enabled:false = the component never mounts (0 draws, no globals).
export const SAT_CITY_GLOW = {
  enabled: true,
  // Instance pool per quality tier (the mesh is sized to the ceiling once at
  // mount; instances themselves are ~free — this only caps the placement scan).
  maxByTier: { high: 96, medium: 96, low: 48 },
  radiusM: 1600, // dome ground radius (a metro halo, slightly wider than toy's)
  heightFrac: 0.28, // dome height = radius × this (flatter than toy: real haze)
  coreRadiusFrac: 0.34, // warm core radius = dome radius × this
  coreHeightFrac: 0.55, // core height = core radius × this (a hot bump)
  color: '#ffb066', // sodium halo (= SAT_ROADS.colors.street — one night palette)
  coreColor: '#ffd9a3', // hotter core (clears bloom without going white)
  opacity: 0.3, // dome additive strength (× fade × night ramp)
  coreOpacity: 0.55, // core additive strength (× fade × night ramp)
  dayFrac: 0.3, // sun.frac at/above which the glow is fully dark (= SAT_ROADS.night)
  gamma: 1.5, // >1 holds it dark through late afternoon, arrives at dusk
  fadeInStartM: 8000, // inside this the local road/building detail IS the city…
  fadeInEndM: 14000, // …fully present past here
  maxRangeM: 90000, // placement range (the satellite rim band ends at 120km)
  // Horizon cities must read as glow POOLS, not sub-pixel dots (the R12
  // TOWN_GLOW.farScale move, same shape).
  farScale: { startM: 30000, endM: 110000, mul: 2.5 },
  refreshSec: 2, // city-set recompute cadence (never per frame)
};

// Round 16 (A4) — SATELLITE AIRPORT BEACONS. An airport rotating beacon is the
// single most recognizable night-aviation light there is, and it costs ONE
// instanced draw for the whole pool. Hosted by SatRoadLayer (it already runs the
// 2s POI-placement cadence and dies with the same style gate). Placement is
// RANGE-only — never sun-gated — so the draw count is identical at noon and
// midnight; the sun only scales the flash envelope. count = 0 (no airport in
// range) parks the draw.
//
// The real thing alternates WHITE and GREEN (civil land airport). That is one
// `material.opacity` write per frame (the flash envelope) plus a `material.color`
// write only on the discrete half-period FLIP (~0.6 Hz) — no matrix churn, no
// re-placement, no per-frame React.
export const SAT_AIRPORT_BEACONS = {
  enabled: true,
  minTier: 'high', // strict — a top-tier flourish (mirrors SAT_WATER's stance)
  pool: 12, // instance pool = hard cap on placed beacons (nearest win)
  rangeM: 25000, // placement radius around the player
  sizeM: 14, // beacon glow radius at close range…
  // …scaled up with distance so a 25km-away field is still a legible point
  // rather than a sub-pixel speck (the TOWN_GLOW.farScale idiom). [A4 addition]
  farScale: { startM: 6000, endM: 25000, mul: 5 },
  liftM: 25, // sit above the field so hangars/terrain never bury it [A4 addition]
  white: '#fff6e0', // the white flash (warm-white, like a real beacon lens)
  green: '#7dffb0', // the green flash (civil land airport)
  periodSec: 3.2, // one full white→green cycle
  flashFrac: 0.14, // lit fraction of each half-period (a FLASH, not a pulse) [A4 addition]
  dayFrac: 0.3, // sun.frac at/above which beacons are dark (= SAT_ROADS.night)
  gamma: 1.5, // same γ ramp shape as the roads/windows/city glow [A4 addition]
};

// Round 16 (A5 "WX-B") — THE LIVING SKY. Everything here is new behaviour that
// switches ON as the sun goes down; every default is chosen so a DAYLIGHT or
// TOY frame is bit-for-bit the R15 image (the night terms multiply by a weight
// that is exactly 0 in daylight, and the toy dome never leaves its defaults).
// Companion module: lib/fly/sun-model.js.
export const SKY_LIVE = {
  // The real sun (sun-model.js). `frac` = sin(elevation) / sin(elRefDeg), so
  // "full daylight" arrives at a realistic sun height instead of only at the
  // zenith. 50° is a touch under NYC's midsummer noon (70°) and comfortably
  // above its winter noon (26°): summer noon pins at 1 everywhere temperate,
  // winter noon reads ~0.55 ("bright but low"), which is the truth. LOWER it
  // and winter days brighten; RAISE it and the world lives in perpetual
  // golden hour. Live-tune candidate #1.
  sun: { elRefDeg: 50 },
  // Satellite night sky. The SkyDome star/moon terms have existed since R13
  // but were force-zeroed in satellite; they now ride `nightT`, an INVERSE
  // smoothstep of sun.frac (see sun-model.nightWeight). Stars begin to appear
  // as frac falls under starZeroFrac and are full by starFullFrac.
  nightSky: {
    starZeroFrac: 0.16, // above this frac: no stars at all (exact 0)
    starFullFrac: 0.05, // at/below this frac: full night sky
    moonElRad: 0.6, // fixed, gentle moon elevation (~34°)
    moonBrightness: 0.5, // dimmer than TOY's 0.62 — satellite has a real HDRI
    moonGlowStrength: 0.14, // …and a softer halo than toy's 0.18
    moonAngularR: 0.035, // smaller disc than toy's 0.052 (photographic scale)
    moonGlowR: 0.12,
    moonColor: '#dfe6ff', // = MOON.color (cool ICE white), kept independent
  },
  // Bloom breathes with the clock in SATELLITE. By day the grade is the
  // certified daylight one (SKY.bloomIntensity/Threshold); as the sun sets the
  // threshold drops and the intensity rises so city lights, runway lights and
  // tracers actually glow. EQUAL to the SKY constants at frac ≥ dayFrac, so
  // every sun-pinned daylight gate is byte-stable.
  bloomNight: { dayFrac: 0.35, intensity: 1.0, threshold: 0.62 },
  // HDRI cross-fade (components/fly/SatEnvironment.jsx). R13 swapped the sky
  // by REMOUNTING drei's <Environment> on a bucket crossing — a hard cut with
  // a one-frame gap. SatEnvironment keeps one PMREM generator, prefetches the
  // neighbour HDR before the crossing, assigns the new cubemap in the same
  // frame it is baked, and masks the chroma cut with a short background dip.
  hdriFade: {
    preloadFracMargin: 0.04, // start fetching the neighbour this close to it
    rampSec: 1.5, // exp-damp time constant on env/bg intensity
    dipSec: 0.6, // background dip-and-recover across a swap
    dipDepth: 0.45, // how far down the dip goes (0 = no dip)
    // Intensity is CONTINUOUS in sun.frac now (R13's four hard steps made the
    // sky flicker brightness at every crossing). Piecewise-linear through
    // three anchors whose VALUES are exactly SKY.hdriCycle.intensity's — so
    // noon still resolves to 0.85/1.0 and midnight to 0.16/0.26, unchanged.
    anchors: { day: 0.75, dawnDusk: 0.28, night: 0.03 },
    // R16 sweep (Fable): linear-space highlight caps applied ONCE per .hdr at
    // load, PER ROLE. texelCap ships OFF (0): the day/dawn/dusk suns are the
    // IBL's warm KEY LIGHT — capping them at 12 cooled the certified noon
    // cloud tint to #c9ced8 and failed verify-round11 (measured); their bloom
    // behavior has been certified since R13. nightTexelCap stays ON and LOW:
    // the qwantani "night" purseky carries a bright twilight band (linear
    // ~2-4) on one azimuth — facing it, night rendered luma 225/255 (facing
    // away: the certified dark). Flattening it makes night read as night from
    // every heading. 0 = cap off. Live-tunable; user checkpoint = night feel.
    texelCap: 0,
    nightTexelCap: 0.35,
  },
  // The overcast lid (SkyDome). A real overcast sky is a dim grey CEILING, not
  // a blue sky with clouds in front of it: at overcastT 1 the dome goes opaque
  // above the horizon and paints the (already grey-mixed) rim tone, darkened
  // toward the zenith by zenithK. At overcastT 0 every term is an exact no-op.
  // R19 SANCTIONED (plan §1 decision 4 / R18 §6 checkpoint #17): zenithK
  // 0.82 → 0.66. The lid v2 rework needs a real top-to-bottom value spread;
  // 0.82 was an 18% drop across the whole sky, which is why an overcast dusk
  // read as one flat tan field. The remaining shaping is OVERCAST_V2's
  // (horizonKeep / zenithRamp / duskChroma). Still an exact no-op at
  // overcastT 0 — this value only ever reaches the shader through the
  // `uOvercast` mix.
  overcastLid: { zenithK: 0.66, alphaFeather: 0.06 },
  // How far weather dims the light. All four multiply a STASHED base (never
  // compound) and are exactly 1.0 at baseline/clear.
  weatherDim: {
    sun: 0.45, // directional key × (1 − this·overcastT)
    env: 0.4, // HDRI ambient × (1 − this·overcastT)
    bg: 0.35, // visible sky × (1 − this·overcastT)
    bgFog: 0.3, // visible sky × (1 − this·fogT) — murk swallows the sky too
  },
};

// ---------------------------------------------------------------------------
// Round 17 — Photo mode
// ---------------------------------------------------------------------------

/**
 * PHOTO MODE (round 17). `P` parks the camera in a free orbit around your
 * aircraft while the plane KEEPS FLYING (the stick is neutralized, so the
 * instructor auto-levels it — this is not a pause). The HUD hides, the
 * shutter reads the fully-graded frame straight off the GL canvas, and the
 * data attribution is baked into the exported PNG.
 *
 * Camera feel deliberately mirrors the RMB free-look orbit (CAMERA.freeLook)
 * — the same drag rates, the same pitch clamps — but the pose is PERSISTENT:
 * releasing the mouse must not snap the framing you just composed back to the
 * chase pose.
 */
export const PHOTO = {
  // Orbit distance (true metres, scaled to world units by the mercator k on
  // the horizontal axes exactly as the chase rig does).
  minDistM: 25,
  maxDistM: 600,
  startDistM: 55, // opening framing — a shade wider than the chase offset
  zoomRate: 0.0016, // distance fraction per wheel pixel (deltaY)
  zoomLambda: 12, // distance damping (1/s)
  posLambda: 6, // orbit-offset damping (1/s) — snappier than chase (4)
  lookLambda: 9, // aim damping (1/s) — matches CAMERA.lookLambda
  aimUpFrac: 0.35, // look target = plane + CAMERA.offset.y * this
  startPitchRad: 0.12, // opening elevation (slightly above the wing line)
  // Drag rates. Kept separate from CAMERA.freeLook so composing a shot can be
  // tuned slower than a combat glance without touching the chase rig.
  yawRate: 6,
  pitchRate: 3,
  maxPitchRad: 1.45,
  minPitchRad: -1.2, // photo mode may go BELOW the plane (chase can't)
  groundClearM: 6, // hard floor over terrain (a belly shot must not go under it)
  fov: 42, // slightly longer lens than CANVAS.fov — flatters the subject

  // Capture. The composer owns rendering (Effects.jsx renders at priority 1
  // with auto-render off) and the canvas has NO preserveDrawingBuffer, so the
  // read must happen in a useFrame subscriber at a HIGHER priority, in the
  // same task, before the frame is composited away.
  capturePriority: 100,

  // Baked-in attribution (the Esri terms follow the exported pixels).
  watermark: {
    padPx: 18, // inset from the bottom-left corner
    fontPx: 15, // scaled by min(1, width / 1600)
    minFontPx: 11,
    lineGapPx: 4,
    scrimAlpha: 0.42, // rounded dark plate behind the text
    scrimPadPx: 8,
    color: 'rgba(238, 245, 255, 0.92)',
    brand: 'SKYLOOM',
    brandColor: 'rgba(207, 238, 248, 0.55)',
  },
};

// ---------------------------------------------------------------------------
// Round 17 — Mobile UI (zones, targets, per-device layout)
// ---------------------------------------------------------------------------

/**
 * MOBILE_UI — the single description of WHERE the flying HUD's overlays live,
 * per device class, plus the touch-ergonomics numbers the round introduced.
 *
 * WHY IT EXISTS. Before round 17 the HUD was fifteen sibling overlays, each
 * hard-coding its own corner (`absolute bottom-10 left-4 z-10` and friends)
 * and, if it had a phone story at all, its own `max-sm:` re-position. Nothing
 * could see anything else, so nothing could be guaranteed disjoint: on a phone
 * the InfoCard sat exactly on top of the joystick and ate the steering touch.
 * The offsets now live HERE, `components/fly/LayoutRoot.jsx` renders them as
 * named zone containers, and the overlays render as zone CONTENT.
 *
 * DESKTOP IS BYTE-IDENTICAL BY CONSTRUCTION, and that is the whole design of
 * the `desktop` strings below: every one was transcribed VERBATIM off the
 * component that hard-codes it today (file + line noted per zone). A zone is a
 * pure re-parenting — the same offsets, on a container instead of on the leaf.
 * If you are tempted to "clean up" a desktop value here, don't: the harness
 * suite and the user's daily driver are both calibrated on these pixels.
 *
 * VARIANT COMPOSITION. `phonePort` / `phoneLand` are ADDITIVE — they are
 * appended after `desktop`, never substituted for it, so a phone rule only has
 * to override the properties it actually changes. They use the `phone-port:` /
 * `phone-land:` custom variants declared in app/globals.css, which key off the
 * `data-device` / `data-orient` attributes the Fly root stamps. Components that
 * already carry `max-sm:` classes KEEP them: `max-sm:` is a width rule and
 * still fires on a narrow desktop window, where `phone:` deliberately does not.
 *
 * STACKING. Zone containers carry the SAME `z-*` their content carries today.
 * Every migrated zone member sits at z-10, none of them overlap on desktop
 * (top-centre strip, top-right toasts, left contracts, bottom-left card,
 * bottom-right dial, bottom-left credit), so re-parenting cannot change what
 * paints over what — among equal z-indices DOM order decides, and there is
 * nothing to decide between.
 */
export const MOBILE_UI = {
  /**
   * Named zones. Each is `{ desktop, phonePort, phoneLand, style? }`:
   *   desktop   position/stacking classes, verbatim from today's component
   *   phonePort additive overrides for a phone held upright
   *   phoneLand additive overrides for a phone held sideways
   *   style     inline positioning that cannot be expressed as a utility
   *             (the `max(env(safe-area-inset-*), Npx)` control anchors)
   *
   * Sizing, flex layout and transforms stay on the COMPONENT — a zone owns
   * where a thing is, never what it looks like.
   */
  zones: {
    // SpotToast.jsx:271 — `pointer-events-none absolute right-4 top-16 z-10`.
    // Phone portrait: a 390 px screen cannot hold a right-anchored row of
    // label + callsign + type + tier chip, so the stack goes wide and the card
    // itself wraps to two lines (that is card markup, not a zone).
    //
    // `right-[7.5rem]`, NOT `inset-x-2`, and verify-mobile-layout is why: a
    // full-width stack ran straight through the top-right minimap dial (which
    // sits at 278–382 px on a 390 px screen) and covered a tap target. The
    // stack now stops 8 px short of the dial's left edge, which is the whole
    // point of putting these numbers where two components can see them.
    toasts: {
      desktop: 'absolute right-4 top-16 z-10',
      // 8rem (128 px), arrived at by measuring rather than guessing. The
      // portrait centre column stacks THREE things above the toasts — stats
      // strip (6–58), nearest-POI line (76–92), chase chip (104–120) — and
      // each earlier attempt collided with the next one down: 3.4rem hit the
      // strip, 3.9rem hit the POI line. 128 px clears all three, and the two
      // toast cards then occupy roughly 128–222.
      phonePort:
        'phone-port:left-2 phone-port:right-[7.5rem] phone-port:top-[calc(env(safe-area-inset-top)+8rem)]',
      // Landscape has width but almost no height: centre a bounded stack in
      // the middle column instead of hugging the right edge. 5.8 rem is not
      // arbitrary — that column already stacks three things above it (stats
      // strip -> 44 px, nearest-POI line -> 66 px, chase chip -> 86 px), and
      // the toasts sit under the last of them. 2.6 rem overlapped the strip
      // and 3.6 rem overlapped the POI line; both were found by measuring.
      phoneLand:
        'phone-land:left-1/2 phone-land:right-auto phone-land:top-[calc(env(safe-area-inset-top)+5.8rem)] phone-land:-translate-x-1/2 phone-land:items-center',
    },

    // Contracts.jsx:456 — `pointer-events-none absolute left-4 top-24 z-10`
    // plus the R16 phone offsets.
    //
    // The portrait TOP moved 8.25rem → 10.5rem, and that is a deliberate
    // change to an R16 value: the phone toast band now occupies roughly
    // 54–150 px, and 8.25rem put the panel's first row at 132 px, inside it.
    // Contracts is permanent and toasts are transient, so the permanent thing
    // yields — 36 px lower, still above the fold, and provably clear of both
    // the toast stack and the minimap dial (bottom 156 px).
    //
    // The component's own `max-sm:` rule KEEPS 8.25rem on purpose. `max-sm:`
    // means "narrow desktop window", where there is no touch HUD and the
    // toasts stay in their desktop corner, so there is nothing to yield to.
    // Both rules match on a portrait phone and the phone one wins on
    // SPECIFICITY, not source order: the `phone-port:` variant compiles to
    // class + two attribute selectors (0,3,0) against `max-sm:`'s bare class
    // inside a media query (0,1,0). That is what "compose with, never replace"
    // buys — one surface can hold two different correct answers.
    contracts: {
      desktop: 'absolute left-4 top-24 z-10',
      phonePort: 'phone-port:left-2 phone-port:top-[calc(env(safe-area-inset-top)+15rem)]',
      // Landscape: the panel becomes a tap-to-expand chip (see Contracts.jsx),
      // tucked under the strip on the left where nothing else lives.
      phoneLand: 'phone-land:left-[max(env(safe-area-inset-left),0.5rem)] phone-land:top-[2.9rem]',
    },

    // Minimap.jsx:151 — `pointer-events-none absolute bottom-10 right-4 z-10`
    // plus the R7 phone offsets.
    //
    // The portrait TOP moved 3.25rem → 3.9rem, matching the toast band, and
    // that also fixes a small pre-existing bug: at 3.25rem the dial's top-left
    // corner clipped the stats strip by 22x6 px (strip 90–300 x 6–58, dial
    // 278–382 x 52–156 — measured, not estimated). The component's `max-sm:`
    // rule keeps 3.25rem for narrow desktop windows, where the strip is a
    // different size and there is no overlap to fix; `phone-port:` wins on a
    // phone by specificity.
    minimap: {
      desktop: 'absolute bottom-10 right-4 z-10',
      phonePort:
        'phone-port:bottom-auto phone-port:right-2 phone-port:top-[calc(env(safe-area-inset-top)+8rem)]',
      phoneLand:
        'phone-land:bottom-auto phone-land:right-[max(env(safe-area-inset-right),0.5rem)] phone-land:top-[2.6rem]',
    },

    // InfoCard.jsx:115 — `pointer-events-auto absolute bottom-10 left-4 z-10`.
    // The phone bottom offset is the load-bearing one — see
    // `infoChip.dockBottomRem` for how it is derived and from what.
    'info-dock': {
      desktop: 'absolute bottom-10 left-4 z-10',
      phonePort:
        'phone-port:inset-x-2 phone-port:bottom-[calc(env(safe-area-inset-bottom)+24.5rem)]',
      // Landscape: centred in the gap BETWEEN the stick (left, ~18–146 px)
      // and the action cluster (right, from ~760 px). The width is bounded so
      // the chip can never grow into either — an unbounded centred chip that
      // happens to hold a long callsign reaches both.
      // 2.5rem, not 0.5: at 0.5rem the chip's bottom edge landed on the Esri
      // attribution bar (measured 360–382 px on a 390 px-tall viewport), and
      // that credit has to stay readable in every UI state.
      phoneLand:
        'phone-land:left-1/2 phone-land:right-auto phone-land:w-[min(46vw,340px)] phone-land:bottom-[calc(env(safe-area-inset-bottom)+2.5rem)] phone-land:-translate-x-1/2',
    },

    // TouchControls.jsx:244 — the thumbstick anchor, transcribed exactly.
    // Touch-only, so there is no desktop geometry to preserve; `style` is the
    // authority because `max(env(...), 18px)` has no utility spelling.
    'controls-left': {
      desktop: 'absolute z-20',
      phonePort: '',
      phoneLand: '',
      style: {
        left: 'max(env(safe-area-inset-left), 18px)',
        bottom: 'calc(env(safe-area-inset-bottom) + 3.25rem)',
      },
    },

    // TouchControls.jsx:255 — the action cluster + throttle rail anchor.
    'controls-right': {
      desktop: 'absolute z-20',
      phonePort: '',
      phoneLand: '',
      style: {
        right: 'max(env(safe-area-inset-right), 16px)',
        bottom: 'calc(env(safe-area-inset-bottom) + 3.25rem)',
      },
    },

    // A full-bleed PASSTHROUGH, deliberately: AttributionBar's own
    // `.bottom-2.left-2` class pair is a FROZEN contract (verify-fly-style
    // selects the Esri credit by it), so the bar keeps its offsets and the
    // zone only has to not move the containing block. `inset-0` makes the
    // zone's box identical to the fly root's, so the bar lands on the same
    // pixels it always has.
    attribution: {
      desktop: 'absolute inset-0 z-10',
      phonePort: '',
      phoneLand: '',
    },

    // FlyMode.jsx — the desktop quick-exit X (`absolute right-4 top-4 z-10`).
    // Never rendered on touch (the Pause button's menu carries Exit).
    exit: {
      desktop: 'absolute right-4 top-4 z-10',
      phonePort: '',
      phoneLand: '',
    },
  },

  /**
   * The touch action cluster, IN ORDER. `photo` is an entry like any other —
   * round 17's photo mode plugs into the cluster instead of bolting a second
   * button rail onto the screen. Persistent entries are always shown;
   * `contextual: true` entries only mount when a contact is locked, so the
   * cluster stays four wide at rest on a 390 px screen.
   * (Owned by TouchControls — this array is the ORDER contract between the
   * layout half of the round and the input half.)
   */
  cluster: [
    { id: 'look', label: 'Free look', testid: 'touch-look' },
    { id: 'atlas', label: 'Open Atlas', testid: 'touch-atlas' },
    { id: 'logbook', label: 'Open logbook', testid: 'touch-logbook' },
    { id: 'photo', label: 'Photo mode', testid: 'touch-photo' },
    { id: 'pause', label: 'Pause', testid: 'touch-pause' },
    { id: 'inspect', label: 'Inspect contact', testid: 'touch-inspect', contextual: true },
    { id: 'intercept', label: 'Intercept', testid: 'touch-intercept', contextual: true },
    { id: 'cinema', label: 'Cinema cam', testid: 'touch-cinema', contextual: true },
  ],

  /**
   * Minimum interactive size on touch, in CSS px. 44 is the number both
   * platform HIGs land on and the number verify-mobile-layout gates every
   * visible pointer-events-auto control against (allow-list: the attribution
   * links and the photo-credit link, which are text, not controls).
   */
  minTargetPx: 44,

  /**
   * Toast stack LAYOUT. The stack DISCIPLINE (queueing, eviction, dwell) stays
   * in SpotToast.jsx and is byte-preserved — `maxStack` here is a documented
   * MIRROR of its MAX_STACK, used by the layout math and the harness so they
   * cannot silently disagree with the component. Change MAX_STACK and change
   * this in the same commit.
   */
  toast: {
    maxStack: 2, // MIRROR of SpotToast.MAX_STACK
    gapRem: 0.5, // desktop `gap-2`, restated for the phone card math
    // Phone cards are full-bleed within the zone's `inset-x-2`; landscape
    // bounds them so a 844 px-wide phone does not get a 6 cm-wide banner.
    landWidth: 'min(92vw, 430px)',
    // Two-line phone card: line 1 = label + callsign, line 2 = type + tier.
    // A single line of that content measures ~430 px and overflowed a 375 px
    // screen by ~55 px, which is the "things even overflow" the user saw.
    phoneTwoLine: true,
  },

  /**
   * The phone InfoCard is a CHIP, not a card: a 320 px-wide, 200 px-tall photo
   * card cannot coexist with a joystick, a throttle rail and a HUD strip on a
   * 390x844 screen. The chip shows callsign + distance + type and opens the
   * existing full inspect sheet on tap.
   */
  infoChip: {
    heightRem: 3, // 48 px — comfortably over minTargetPx
    closeRem: 2.75, // 44 px dismiss target
    // DERIVED, and derived from the RIGHT thing, which took two tries.
    //
    // First attempt used the thumbstick: 8rem tall (h-32), anchored at
    // `env(bottom) + 3.25rem`, so its top edge is 11.25rem up — dock at
    // 11.75rem and the chip clears it. The gate agreed. The SCREENSHOT did
    // not: the chip is full-width in portrait, and the taller stack it
    // actually has to clear is the RIGHT cluster, not the left stick.
    //
    // Right cluster, bottom-up: anchor 3.25rem + throttle rail (3 segments,
    // ~7.4rem) + gap-3 (0.75rem) + action row (h-12 = 3rem) = 14.4rem, so its
    // top edge sits ~14.4rem above the bottom. 15.5rem docks the chip's BOTTOM
    // about 1rem above that — measured 596 px vs a cluster top of 613 px on a
    // 390x844 screen.
    //
    // A5 LANDED (integration recompute, Fable): the portrait column is now
    // anchor 3.25 + rail 8.25 (min-h-11 detents) + gap 0.75 + BOOST pad 4.25 +
    // gap 0.75 + persistent row 3 = 20.25rem, and the CONTEXTUAL row (2.75rem
    // + gap) tops out at ~23.5rem whenever a lock exists — which is exactly
    // when the chip shows, so the worst case IS the common case. 24.5rem docks
    // the chip's bottom ~1rem above that; verify-mobile-layout's zone-overlap
    // gate measured the 15.5 value colliding with all five persistent buttons.
    dockBottomRem: 24.5,
  },

  /**
   * LabelCanvas redraw rate on phones. The overlay canvas redraws per rAF;
   * at 30 Hz the labels still track smoothly while giving the GL frame back
   * half of the 2D compositing cost.
   */
  label: { phoneHz: 30 },

  /**
   * Atlas pick tolerance on touch. A fingertip is ~9 mm; the desktop pick
   * radius assumes a 1 px cursor hotspot, which is why POI cards were
   * essentially untappable.
   */
  atlas: { touchPickRadiusPx: 22 },

  // -------------------------------------------------------------------------
  // A5: input & interaction (round 17). Appended block — nothing above this
  // line was edited. Every value here is touch-gated at its read site, so a
  // desktop frame never sees any of it.
  // -------------------------------------------------------------------------

  /**
   * POI TAP tooltip (LabelCanvas). Desktop reveals a POI's name by HOVERING
   * near its 3D letter; touch has no hover at all, so the same tooltip is
   * driven by a tap and then has to persist on its own for a readable dwell.
   *   radiusPx  fat-finger pick radius around a projected letter. Deliberately
   *             SMALLER than the desktop `LABELS.poiHoverRadiusPx` (70): a
   *             hover ring follows the cursor continuously and can afford to
   *             be generous, while a tap is a one-shot commitment and a 70 px
   *             grab would steal taps meant for the world.
   *   dwellMs   how long the tapped tooltip stays up. A second tap on the same
   *             letter dismisses it early.
   */
  poiTap: { radiusPx: 48, dwellMs: 4000 },

  /**
   * Touch cluster geometry, in px. `buttonPx` is the persistent LOOK / ATLAS /
   * LOGBOOK / PHOTO / PAUSE circle (48 — comfortably over `minTargetPx` 44 and
   * the size the round-7 cluster already used); `contextualPx` is the
   * INSPECT / INTERCEPT / CINEMA row that only mounts on a lock, held at the
   * 44 px floor so three of them plus the five persistent buttons still fit
   * the 390 px portrait width; `boostPx` is the momentary BOOST pad under the
   * throttle rail, matched to the rail's own 68 px width.
   */
  clusterSize: { buttonPx: 48, contextualPx: 44, boostPx: 68 },
};

// ---------------------------------------------------------------------------
// Unit conversions
// ---------------------------------------------------------------------------

export const KT_TO_MPS = 0.514444;
export const FPM_TO_MPS = 0.00508;
export const FT_TO_M = 0.3048;

// ===========================================================================
// ROUND 18 "Alive & Dangerous" — pre-seeded blocks (Fable scaffolding commit).
// Each block is OWNED by exactly one R18 charter agent, named in its header;
// agents edit ONLY the interior of blocks they own (disjoint ranges = clean
// merges). Every block lands `enabled: false` and every read site must treat
// that as a byte-noop — flipping the flag back off after the round must
// restore pre-R18 pixels/behavior exactly. Values below are the plan's
// defaults; the owning agent measures, tunes, and documents deltas inline.
// ===========================================================================

/**
 * A1 BLOCKSMITH — satellite-only roof dispatch (replaces the three-way
 * gable/parapet/HVAC dispatch in buildSatBuildings; the shared toy `ROOFS`
 * block above is FROZEN — toy output stays byte-identical). Bands are
 * height-ordered, first match wins on form; clutter is additive and capped.
 * All new worker helpers call pushV with EXACTLY 4 args (NEUTRAL_UV — the
 * window-free roof contract).
 */
export const ROOFS_SAT = {
  // ONE-LINE REVERT. This flag gates EVERY R18 change on the satellite
  // building path — roof dispatch, the volume-stratified selection, the
  // house-height inference AND the tone re-tune (via `legacyTone` below).
  // false ⇒ buildSatBuildings runs the R15 code exactly, so the flag really
  // is a byte-noop revert and not a partial one.
  enabled: true,
  // Ring simplification tolerance (TILE units) used to decide a footprint's
  // TRUE corner count. Promoted from the R15 literal `simplifyRing(outer, 2)`
  // so the small-band form split has a tunable — a gable ridge only makes
  // sense on a genuine 4-corner ring.
  simplifyTolTile: 2,
  // Small band: houses/low commercial. gable|hip|shed split by hash for
  // rings that simplify to 4 corners; 3/5/6-corner rings take an inset-peak
  // pyramid; >6 stay flat but earn a chimney.
  small: {
    maxH: 16,
    maxAreaM2: 600, // widened from ROOFS.gable.maxAreaM2 400
    gableFrac: 0.4, // hash < .40 → gable
    hipFrac: 0.72, // .40–.72 → hip (insetFrac ~0.42), else shed
    pyramidInsetFrac: 0.55,
    hipInsetFrac: 0.42,
    riseM: [2.2, 3.6], // shared with ROOFS.gable.riseM semantics
    chimneyFrac: 0.5, // gable/hip roofs that also get a chimney
    // Brick stack near the ridge. halfM = the AABB half-extent (so a 0.7 m
    // flue), riseM = how far it pokes ABOVE the ridge line.
    chimney: { halfM: 0.35, riseM: [0.9, 1.6], tone: '#7d5548' },
  },
  // Mid band 16–45 m: parapet default + ONE clutter pick.
  mid: {
    parapetMinAreaM2: 150, // eased from ROOFS.parapet.minAreaM2 250
    mansardFrac: 0.2, // simp-4 rings under mansardMaxH only
    mansardMaxH: 24,
    mansardInsetFrac: 0.25,
    penthouseFrac: 0.35, // hash < .35 → penthouse
    tankFrac: 0.6, // .35–.60 → water tank (needs area ≥ tankMinAreaM2)
    tankMinAreaM2: 300,
    tankRM: [1.6, 2.4],
    tankHM: [3.0, 4.5],
    tankTone: '#5a4a3c', // dark timber (the NYC rooftop-tank read)
    // Stair/lift head-house: a centered box at this fraction of the SHORT
    // footprint span. Pale mechanical gray so it reads against dark tar AND
    // against a white membrane cap.
    penthouse: { spanFrac: [0.18, 0.3], hM: [3, 4.5], tone: '#9aa0a4' },
  },
  // Tall band 45–120 m: parapet + penthouse/HVAC + antenna farms.
  tall: {
    antennaFrac: 0.25,
    antennaCount: [2, 4],
    // Galvanized 4-sided tapered masts (NO emissive tip — this is daylight
    // geometry; an emissive vert here would also need the neon attrs the
    // satellite path deliberately does not carry).
    antenna: { hM: [4, 9], baseRM: [0.5, 0.9], tone: '#8d9297' },
  },
  // Supertall ≥120 m: crown band or spire mast (geometry-only, photo-
  // plausible, NO emissive — night windows can't leak onto NEUTRAL_UV).
  super: {
    minH: 120,
    crownFrac: 0.55,
    crownGain: 1.22,
    // Two stacked setback steps ABOVE the roofline (an inset band BELOW it
    // would be buried inside the solid wall box and invisible — the toy
    // crown only reads because it is emissive).
    crownStepM: [5, 3.5],
    crownStepInset: [0.14, 0.32],
    // Mast + PAINTED (not glowing) white tip. hFrac is of building height.
    spire: { hFrac: [0.1, 0.2], baseRM: 1.8, tone: '#8d9297', tipTone: '#d8d8d4' },
  },
  // Per-chunk caps (counted per building). Sized so <5% of extruded
  // buildings exhaust a cap (verify-roof-variety gates the flat-only share).
  // MEASURED re-size: the plan's 380/260/200/200 were authored against the
  // PRE-coverage-fix world, where a Manhattan chunk actually carried ~18
  // buildings. With classifyRingsSat landing the real footprints, a dense
  // chunk carries the full maxPerChunk 500 and those caps left 21% of
  // Manhattan flat (measured). The form caps now MATCH maxPerChunk so the
  // "always-something" guarantee can hold on the densest tile in the world;
  // the two clutter caps stay below it on purpose — clutter is the expensive,
  // optional layer, and thinning it on a 500-building chunk is invisible.
  caps: { smallForm: 500, parapet: 500, clutter: 320, chimney: 320 },
  // Volume-stratified selection replacing sort-by-area + slice: keep the
  // top anchorCount by areaM2*h (skyline anchors), then fill maxPerChunk by
  // sampling the remainder over a HASH-SHUFFLED order (MVT feature order is
  // often spatially clustered — raw-array stride would keep one corner of
  // the tile; Math.imul-hash the ids first).
  select: { anchorCount: 180 },
  // Untagged-house height inference band: footprints under maxAreaM2 read
  // as 1–2-story houses, not the 13–17 m mid-rises the √area curve gave.
  // NOTE the inferred height deliberately bypasses SAT_BUILDINGS.minH (6) —
  // clamping to it would compress this band to [6, 8] and undo half the fix.
  houseInfer: { maxAreaM2: 220, hM: [5, 8] },
  // The R15 tone values, VERBATIM. Duplicated on purpose: `enabled:false`
  // has to restore pre-R18 pixels EXACTLY, and a revert that depends on a
  // human retyping numbers out of a comment is not a revert. Frozen
  // historical data (the R7 "documented dead values" precedent) — never
  // edit these; tune the live ones in SAT_BUILDINGS.
  legacyTone: {
    wallTones: [
      '#8f8b82', '#83807a', '#98948a', '#7c7f83', '#8a867d',
      '#909499', '#a1968b', '#6f7276', '#9aa0a6', '#8b7d70',
    ],
    wallBaseMul: [0.5, 0.8],
    roofMid: ['#4e4b47', '#5f5a52', '#6e6a60', '#8e897c', '#4f6153', '#7b7166'],
    roofTall: ['#454341', '#565350', '#68645c', '#9a968b', '#736f68'],
  },
};

/**
 * A2 SKYLINE — distant block-mass ring (worker detail 'sat-skyline', z13,
 * lean fork of buildSatBuildings: mapped h ≥ minH OR area ≥ minAreaM2, no
 * roof detail, no uv; colors pre-hazed toward hazeColor). Near-field hole =
 * Bayer-dither discard inside hole.radiusM (feather hole.featherM) so the
 * mass only shows beyond the detail bubble; as SAT_BLDG_FADE dithers the
 * detail ring out (2400→3000 m AGL) the hole eases to 0 — the city BECOMES
 * mass instead of vanishing. EMPTY CHUNKS ISSUE NO MESH (Owens ≤261 holds
 * by construction). Bend variant 'world-bend-anchor-satskyline-r18'.
 */
export const SAT_SKYLINE = {
  enabled: true, // flip false = byte-noop revert (the layer never mounts)
  // RING ZOOM — 14, NOT the plan's 13. A1 measured the live tileset: at z13 the
  // OMT `building` layer is pre-merged, so 13/2412/3078 (all of Manhattan) is
  // ONE 9.9M m² blob that the shared mega-block guard correctly discards — a
  // z13 ring emits NOTHING, anywhere. z14 4824/6157 (same ground) ships 1469
  // buildings, 1066 of which pass this block's filter. `r` is the OUTER clamp
  // in WORLD (mercator) units; in practice maxChunksByTier binds first (see
  // the group arithmetic below).
  ring: { z: 14, r: 14000 },
  // GROUPING — the reach fix. One z14 tile is 2446 world units across, so a
  // 10-DRAW ring of single tiles reaches only sqrt(10/π)·2446 ≈ 4.4 km: barely
  // past the 3.6 km detail ring, i.e. the "city ends at the bubble" bug with a
  // longer bubble. A chunk here is therefore a groupN×groupN BLOCK of z14
  // tiles MERGED into one geometry — same draw budget, groupN× the linear
  // reach: at 2 the 10 high-tier chunks cover 40 tiles ⇒ sqrt(40/π)·2446 ≈
  // 8.7 km (≈6.6 km true ground at NYC latitude), 3.2× the detail bubble.
  // Raising it to 3 reaches ≈13 km but costs 90 tile fetches per ring fill —
  // measure the tri/fetch budget before moving it.
  groupN: 2,
  maxChunksByTier: { low: 0, medium: 6, high: 10 }, // GROUPS = draws (one merged mesh each)
  // Selection filter (read by the worker's buildSatSkyline). MEASURED on the
  // densest tile on earth, 14/4824/6157 Manhattan Midtown: 1469 buildings
  // parsed, 1066 pass `h ≥ minH || area ≥ minAreaM2`, and the maxPerChunk 300
  // volume-sort cap yields 33,825 verts / 16,725 tris (≈56 tris per block).
  // Worst-case NYC ring (40 tiles, ~4 of them Manhattan-dense) measures well
  // under the 250k-tri budget — see FLY_ROUND18.md. maxPerChunk is PER SOURCE
  // z14 TILE, so a group's cap is maxPerChunk × groupN².
  minH: 35,
  // THE AREA-ONLY ESCAPE HATCH IS OFF (any value the mega-block guard already
  // rejects disables it; this one says so out loud). The worker's rule is
  // `rawH >= minH || areaM2 >= minAreaM2`, and for the second half it INVENTS a
  // height — 12 + √area·0.6, clamped 18–60. MEASURED over 3×3 z14 blocks, that
  // clamp saturates: every single area-only pick at 2500 m² and above comes out
  // at exactly 60 m, a 20-storey tower.
  //     buildings parsed / by height ≥35 / by area (all invented at 60 m)
  //     Manhattan 7493 / 5004 / 208    Chicago Loop 932 / 631 / 68
  //     Denver    2339 /  530 / 229    Boise         99 /  24 / 26
  //     Naperville  44 /    1 /  20    Owens Valley   7 /   0 /  3
  // So the hatch grows a fake downtown over every suburban big-box strip and
  // three 60 m towers over an empty desert, while a dense core (where
  // maxPerChunk binds long before) loses ~4% of its blocks by dropping it.
  // A distant skyline is made of things that are actually tall.
  minAreaM2: 1e9,
  simplifyTol: 6, // ≈1 screen px at 8 km — corners past this are aliasing noise
  maxPerChunk: 300,
  hazeMix: 0.35,
  hazeColor: '#b8c0c8',
  // NEAR-FIELD HOLE — the mass draws only BEYOND the detail bubble (Bayer
  // dither on the block's ANCHOR distance, feathered over featherM), so the
  // two rings never double-draw the same downtown and never z-fight. radiusM
  // sits comfortably outside SAT_BUILDINGS.ring.r (3600).
  hole: { radiusM: 4000, featherM: 900 },
  // …and it EASES TO 0 across SAT_BLDG_FADE's own dissolve band (2400→3000 m
  // eye-AGL): as the detail ring screen-doors away the hole closes underneath
  // it, so the city BECOMES block mass instead of vanishing. The band is read
  // live from SAT_BLDG_FADE (single source of truth — never mirrored here).
  fade: { startM: 7500, endM: 9000, evictM: 9500, rearmM: 9200 }, // own AGL cull (city to ~30k ft)
  // --- streaming (the SAT_BUILDINGS skeleton, minus water/facade/night) -----
  maxBuilds: 8, // concurrent worker tile builds (I/O bound — its OWN worker instance)
  finalizePerFrame: 1, // merged-group GPU uploads per frame (spike guard)
  // Frustum-cull margin. The d²k drop happens in the SHADER, so three's
  // bounding sphere is the UNBENT one; at the ring's outer edge the drop is
  // 14000²·k ≈ 980 m, which could false-cull a group at the screen edge (the
  // near ring never hits this — 2.4 km out the drop is 29 m). Inflate rather
  // than disable culling: off-screen groups must still cost nothing.
  cullMarginM: 1200,
  drapeGridN: 12, // (n+1)² DEM samples per GROUP → bilinear per-block drape
  drapeBudgetMs: 0.8, // ms/frame spent filling those grids
  demZ: 10, // coarse DEM is fine at range (the near ring demands 12)
  drapeMaxTries: 12,
  warpCoarseTries: 2, // right after a warp, accept a coarse drape fast
  warpCoarseWindowSec: 20,
  refreshMoveM: 1200, // recompute the desired group set after moving this far…
  refreshSec: 3, // …or at least this often (groups are 4.9 km wide — slow is fine)
};

/**
 * A3 GROUNDSKEEPER — satellite vegetation. Worker detail 'sat-veg' (z14)
 * ports the toy scatter recipe over park/landcover polys → satVeg
 * Float32Array [x, z, r, kind]; ONE pooled global InstancedMesh canopy
 * (squashed low-poly blob, MeshLambert, desaturated palette — no toy green,
 * no additive). mesh.visible = false whenever placed count is 0 (a
 * zero-count InstancedMesh still issues a draw — Owens must stay flat).
 */
export const SAT_VEG = {
  enabled: true, // flip false = full revert (no mount, no worker, no draws)
  // Own z14 ring at the building ring's radius: trees are the carpet those
  // buildings stand on, so the two bubbles should arrive and leave together.
  // r is in WORLD (mercator) units ≈ true m × 1/cos lat (at NYC 3600u ≈ 2.7km).
  ring: { z: 14, r: 3600 },
  // The 3×3 block around the player at high tier (guaranteed coverage ≥ one
  // tile span in EVERY direction even with the player on a tile corner, which
  // is what distFade below is sized against). SHED LEVER.
  maxChunksByTier: { low: 0, medium: 6, high: 9 },
  maxBuilds: 2, // concurrent worker builds (veg shares the layer's own worker)
  refreshMoveM: 600, // recompute the desired chunk set after moving this far…
  refreshSec: 2, // …or at least this often
  // Per-chunk bilinear ground grid. The plan sketched 3×3; 4 segments (25
  // samples, ≈460 m spacing at z14) is the DELIBERATE deviation — a 3×3 grid
  // interpolates a 1.8 km tile from 930 m spacing, and on Alpine/Sierra slopes
  // that buries or floats a 5 m canopy outright. 25 amortized getGroundAt per
  // chunk is still an order of magnitude under the building engine's
  // one-per-building drape.
  gridSegments: 4,
  sampleBudgetMs: 0.8, // ms/frame spent sampling DEM for pending chunks
  // MEASURED, and the reason this engine does NOT copy the road/building hold:
  // at Owens Valley the outer ring never reaches demZ at all, and holding for
  // it left 3 of 9 chunks treeless 26 s after arrival — at cruise a player
  // crosses a z14 tile in ~18 s, so the carpet would permanently lag behind.
  // A canopy only needs to stand on the RIGHT HILL, not on the right storey.
  // So: hold ONLY while the DEM is genuinely absent (a null sample would park
  // trees at sea level — the one unacceptable artifact), commit on the first
  // full pass otherwise, and RE-GRID in place, without evicting or refetching,
  // the moment a finer DEM tile answers under the chunk.
  demZ: 12, // …below this the grid is 'coarse' — good enough to show, worth healing
  missMaxTries: 8, // ~12s of holding for a chunk with NO dem coverage at all
  missRetrySec: 1.5,
  healPerRefresh: 2, // coarse chunks re-gridded per desired-set pass
  // Altitude gate with hysteresis. cullAglOnM sits BELOW altFade.offM on
  // purpose: by the time the ring evicts, every canopy has already scaled to
  // zero, so eviction acts on invisible geometry (the SAT_BLDG_FADE lesson).
  cullAglOnM: 2000,
  cullAglOffM: 2600,
  maxPerChunk: 400, // = the worker's frozen per-tile cap (A1) — mirrored here
  poolByTier: { low: 0, medium: 1500, high: 3000 },
  // Per-chunk placement cap = floor(pool / maxChunks) is computed by the layer,
  // NOT stored: maxChunks × cap ≤ pool is what makes the pool cut impossible,
  // and a pool cut is a hard radius that pops as the player moves. Chunks over
  // the cap are decimated by a STABLE index stride (never a distance sort), so
  // a tree never blinks because the player drove past it.
  palette: ['#3f5233', '#4a5c38', '#55603f', '#5b6844'],
  lumaJitter: 0.12,
  radiusMul: 1.6, // canopy radius trim (worker radii come from TOY_WORLD.trees)
  crownFrac: 0.62, // broadleaf: instance scale (r, r·this, r) — a squashed blob
  crownLiftFrac: 0.5, // …centred this × r above ground, so the base tucks under
  // Conifers (worker kind 1, the `wood` landcover mix): taller + narrower + a
  // touch darker. Same ONE geometry — kind only moves scale and tint, because
  // a second geometry would be a second draw.
  conifer: { widthFrac: 0.7, heightFrac: 1.15, liftFrac: 0.95, tint: 0.86 },
  // Ring-edge ramp (scale, not color): a chunk streaming in or evicting at the
  // ring edge must be a non-event. endM is inside the guaranteed-coverage
  // radius above, so canopies always die of THIS and never of a missing chunk.
  distFade: { startM: 1800, endM: 2400 },
  // Altitude fade. SCALE-to-zero, not color-to-ground-blend: the canopy
  // material is OPAQUE Lambert, and fading an opaque instance by darkening its
  // color paints black trees, not absent ones. Scale is also free — it folds
  // into the matrix the cadence pass already writes (zero per-frame work).
  altFade: { onM: 1800, offM: 2400 },
  placeCadenceSec: 2, // SatCityGlow idiom — never per frame
};

/**
 * A3 GROUNDSKEEPER — ambient movers (high tier only; phones never see
 * these by static gate). Anchored to worker-emitted real-data points
 * (satPts.water / satPts.ind). +1 draw each, day-visible motion.
 */
export const SAT_AMBIENT = {
  enabled: true, // flip false = full revert (no meshes, no placement, no draws)
  boats: {
    minTier: 'high',
    max: 48,
    speedMps: 1.5,
    hullM: [2, 8], // beam × length of the hull box (a cabin box rides on top)
    // The LEASH is the on-water proof. The worker samples every anchor
    // STRICTLY inside a water polygon with a 60-unit clearance box, so a
    // CLOSED path of radius < 60 around that anchor cannot beach. Boats trace
    // that path at speedMps (period = 2πr/v ≈ 142 s) instead of integrating a
    // free heading — a drifting integrator would leave the clearance in a
    // minute and read as a beached bug.
    wanderM: 34,
    liftM: 0.6, // hull centre above the sampled water surface
    sizeJitter: 0.35, // ±this fraction of hull size, hashed per anchor
    colors: ['#eceff1', '#cfd5da', '#9aa3ab', '#d9d3c4'],
    rangeM: 3000, // cull anchors past this (a boat at 3 km is 2 px)
  },
  plumes: {
    minTier: 'high',
    max: 12,
    quadsPerStack: 3,
    riseSec: 7,
    // MEASURED across three passes. 16 → 46 over 160 m read as a dust storm at
    // 260 m AGL; 7 → 20 over 120 m disappeared. A column has to stay narrow
    // relative to its HEIGHT (three 50 m puffs over a 150 m rise overlap into
    // one blob) while still subtending something at the 1–3 km an industrial
    // site is normally seen from. This is the middle, and it is the knob to
    // turn first if the user wants stacks louder or quieter.
    baseRM: 9, // puff radius at the stack…
    topRM: 26, // …and at the top of the rise (it billows out)
    riseM: 140,
    liftM: 8, // stack base above the sampled ground
    color: '#f4f8fb', // at the stack mouth…
    disperseColor: '#b9c4cd', // …lerped to this by the top of the rise
    opacity: 0.62, // material opacity (normal blending — see SatAmbientLife)
    edgeK: 5, // scale envelope steepness: a puff grows out of nothing at the
    // mouth and collapses back into it at the top, over 1/edgeK of the cycle
    // each. The ENVELOPE IS SCALE because an InstancedMesh has no per-instance
    // alpha and dimming a normal-blended puff paints grey, not absence.
    rangeM: 3000,
  },
};

/**
 * A4 SHOWTIME — screen shake, implemented INSIDE chase-camera.update after
 * the quaternion slerp (3 incommensurate sines × (speedShake + trauma²)).
 * Wires the two dead CAMERA.shakeSpeedFraction/shakeMaxDeg semantics: the
 * speed term is zero below speedFrac × boost — probes at cruise see
 * literally no motion (verify-chase-cam safe by construction). Trauma is a
 * module accumulator in lib/fly/juice.js (addTrauma), decaying to 0.
 */
export const SHAKE = {
  enabled: true,
  speedFrac: 0.8,
  maxDeg: 0.2,
  traumaMaxDeg: 1.4,
  traumaDecayPerSec: 1.4,
  noiseHz: 11,
  sources: { nearMiss: 0.35, buzz: 0.25, boostEngage: 0.15, crash: 1.0 },
};

/**
 * A4 SHOWTIME — near-miss bonus off real ADS-B traffic: closest-approach
 * inflection on runtime.traffic.items .distM below distM with closing speed
 * above closingMps. Hex-keyed cooldown + global rate cap; prev-dist Map is
 * bounded to tracks inside trackRangeM.
 */
export const NEARMISS = {
  enabled: true,
  distM: 120,
  closingMps: 80,
  cooldownSec: 20,
  maxPerMin: 6,
  basePts: 50,
  trackRangeM: 2000,
  toastMs: 4200, // dwell in SpotToast's deferred queue (contract-toast pacing)
  accent: '#fbbf24', // amber — distinct from spot/spicy red and contract green
};

/**
 * A4 SHOWTIME — combo chain. Scoring events (near-miss, buzz, touch-go,
 * contract complete, rare+ spot) refresh the window; points bank AT EVENT
 * TIME × (1 + multStep·(combo−1)) capped at multCap; expiry or crash → 0.
 * Store writes on transitions only.
 */
export const COMBO = { enabled: true, windowSec: 8, max: 8, multStep: 0.25, multCap: 3 };

/**
 * A4 SHOWTIME — session score + per-run stats. A run ends at crash
 * (RunSummary overlay, auto-dismiss) and is inspectable from the pause
 * menu. Session-only — nothing persists (economy is a future round).
 */
export const SESSION = {
  enabled: true,
  summaryAutoDismissSec: 6,
  // Base points per scoring event BEFORE the combo multiplier. The near-miss
  // keeps its own knob in NEARMISS.basePts (it is the headline event and gets
  // tuned against the detector, not against this table). Values are sized so
  // a contract still out-scores a lucky fly-by chain.
  pts: { buzz: 60, touchGo: 140, contract: 200, spot: 90 },
  // Minimum rarity score a spot must reach to feed the chain — RARITY_TIERS
  // .rare.min. Anything below is the ambient sky, not an arcade moment.
  spotMinRarity: 50,
};

/**
 * A4 SHOWTIME — procedural music director (lib/fly/music-director.js), own
 * nodes on the SAME AudioContext via audio.bus(). Four layers: AGL air bed,
 * speed-keyed pentatonic pulse, proximity tension swell, night pad
 * (satellite runtime.sun.frac < 0.3). D-dorian, root walk by crossfade,
 * driven at updateHz (never per frame), setTargetAtTime everywhere.
 * enabled:false ⇒ ZERO nodes created.
 */
export const MUSIC = {
  enabled: true,
  gain: 0.16, // understated on purpose — this sits UNDER the wind/engine bed
  updateHz: 2,
  rootWalkSec: 60,
  fadeSec: 1.6, // setTargetAtTime time-constant for every layer gain
  glideSec: 6, // root-walk pitch blend — long enough to never read as a cut
  // D dorian, walking D → F → C → G. Octave 2 so the bed sits under the
  // engine fundamental (45–130 Hz) instead of fighting it.
  roots: [73.42, 87.31, 65.41, 98.0],
  bed: { gain: 0.55, aglRefM: 3000, cutoff: [220, 900] },
  pulse: {
    gain: 0.3,
    rateBySpeed: { slow: 0, cruise: 0.7, boost: 2.2 }, // notes/sec
    steps: [0, 3, 5, 7], // D F G A — minor pentatonic inside dorian
    octave: 4, // two octaves over the bed root
    noteSec: 0.18,
  },
  tension: { gain: 0.42, nearDistM: 400, lowAglM: 150, fastMps: 300 },
  night: { gain: 0.36, sunFrac: 0.3 }, // opens as runtime.sun.frac falls below
};

/**
 * A5 GRAVITY — boost as a meter: drains while boosting, regenerates
 * otherwise; empty coerces cmd.boost false until the meter refills past
 * rearmFrac. Autopilot speedOverride is EXEMPT (intercepts unaffected —
 * verify-fly-formation/inspect-actions hold). runtime.boost = {frac, armed}.
 *
 * SCOPE (deliberate, R18): the meter governs the HELD boost — `cmd.boost`,
 * i.e. Shift on desktop and the BOOST pad on touch. The `3` SPEED PRESET is
 * NOT metered. Two reasons, in order:
 *   1. It is what the charter says ("while cmd.boost effective"), and the
 *      model coercion it specifies (`boostBlocked` ⇒ treat cmd.boost as
 *      false) falls back to `F.speeds[cmd.speedPreset]` — which IS cruise
 *      for a Shift-holder. "Speed drops to cruise while the HUD legend still
 *      reads BOOST" is exactly that fallback (FlyHUD prints BOOST off
 *      `cmd.boost`, which is the raw input and is never coerced).
 *   2. Harness safety by construction: verify-edge-fx presses `3` and gates
 *      "boost crossed >= 3 rebases" over a 40 s run — 3 rebases at 10 km is
 *      ~40 s of sustained 750 m/s, i.e. the gate has NO slack. Metering the
 *      preset would have forced a re-baseline, and none is sanctioned this
 *      round.
 * If a later round wants EVERY boost metered, it is one predicate in
 * FlyScene's meter block plus a MEASURED verify-edge-fx re-baseline.
 *
 * Held-while-empty behavior: the meter regenerates even while the button is
 * still down, so holding forever settles into a rearmFrac duty cycle
 * (1.5 s of boost per 3 s of regen at these numbers). That sputter IS the
 * feedback — releasing is strictly better than holding.
 */
export const BOOST_METER = {
  enabled: true,
  capacitySec: 6, // seconds of held boost from full
  regenSec: 12, // seconds from empty to full while not boosting
  rearmFrac: 0.25, // hysteresis: empty stays blocked until the meter refills here
};

/** Airborne hull contact in Free Flight. Forgiving flight and auto-intercept
 * keep terrain clearance. Runway touchdown is owned by FlightOperations. */
export const CRASH = {
  enabled: true,
  // THE FLEET-SAFETY INVARIANT. Nothing can crash inside this many seconds of
  // (a) FlyScene mount, (b) any warpEpoch bump, (c) a respawn. Every harness
  // pose in scripts/ arrives by warpToGeo/warpTo or a pinScene built on one,
  // so the whole browser fleet is immune by construction. verify-crash gate 1
  // SOURCE-asserts this is >= 5 before it ever opens a browser — treat it as
  // a floor, not a knob.
  armDelaySec: 5,
  terrain: {
    probeSpacingM: 8,
    fullHullAglM: 1200,
  },
  sequence: {
    tumbleSec: 1.2, // ballistic spin/plunge before the cut
    totalSec: 1.8, // stick stays neutralized until here (flash covers the cut)
    spinDegPerSec: 200, // yaw rate at t=0, decaying linearly to 0 at tumbleSec
    pitchDeg: -60, // nose falls toward this
    speedBleedFrac: 0.4, // ...and 40% of the speed goes with it
    flashMs: 900, // CrashFlash overlay lifetime (WarpFlash.flashMs sibling)
  },
  respawn: { backM: 2000, aglM: 400 },
};

// =========================================================================
// ROUND 19 "Honest World" — pre-seeded blocks (Fable scaffolding commit).
// Each block is OWNED by exactly one R19 charter agent, named in its header;
// agents edit ONLY the interior of blocks they own (disjoint ranges = clean
// merges), never append past the end of this file, never reorder blocks.
// Every block lands `enabled: false` and every read site must treat that as
// a byte-noop — `enabled: false` on the FINISHED feature must restore
// pre-R19 pixels/behavior exactly (it is the feature's one-flag rollback).
// Values are the plan's defaults; the owning agent tunes its interiors and
// documents every move in its report. FLY_ROUND19_PLAN.md §4 is the contract.
// =========================================================================

/**
 * A HOMESTEAD — typology-aware height inference for UNTAGGED footprints past
 * ROOFS_SAT.houseInfer.maxAreaM2 (220). Replaces the bare sqrt-area mid-rise
 * curve ONLY inside suburban-context chunks (guard below); downtown-context
 * chunks keep the legacy curve VERBATIM — wrong typology is worse than
 * empty, and the conservative direction is DOWN. Inferred-suburban walls
 * emit NEUTRAL_UV (window-free): a school at night goes dark instead of
 * blazing with the office facade atlas (the field study's P1).
 */
export const ROOF_TYPOLOGY = {
  enabled: true,
  // Suburban-context guard: a chunk qualifies iff BOTH hold. Any tagged
  // building >= tallM present, or dense footprint cover, reads as downtown
  // → legacy curve, untouched.
  //
  // MEASURED on the live z14 tileset (see FLY_ROUND19.md / A's report): the
  // guard is evaluated per SOURCE TILE over the post-filter footprint set
  // (hide_3d and the 60,000 m² mega-block guard already applied). Cover is
  // sum(areaM2) / tileArea in the SAME mercator units, so it is ratio-safe
  // at every latitude. Downtown chunks fail on the tagged-tall clause long
  // before cover matters — cover is the second lock for generalised cores
  // that ship footprints with no heights at all.
  context: { maxTallTagged: 2, tallM: 40, maxFootprintCover: 0.12 },
  // Bands are checked in order; first match wins. aspectMin is the bbox
  // long/short ratio that promotes a mid-size footprint to 'strip'.
  //
  // `roofBand` selects the ROOF PALETTE (SAT_BUILDINGS.roofTones) instead of
  // letting the height band pick it. Without this every typology building —
  // now 6-14 m — would drop under roofTones.lowMaxH (16) and wear the HOUSE
  // palette, i.e. terracotta/brick-red big-box stores and warehouses. The
  // palettes themselves are R15/R18 checkpointed values and are NOT touched;
  // only which one a typology-inferred building reads from.
  //
  // `warehouse` is the ONE deviation from the plan's sketch: hM [10,16] →
  // [10,14]. The plan's own verify-suburbia contract is "zero untagged
  // buildings > 14 m in suburban-context chunks", and a [10,16] band breaks
  // it by construction. 14 m is still an honest distribution centre (46 ft)
  // and the charter's stated direction is DOWN. With every band ceiling at
  // or below 14 and hash < 1, the gate now holds BY CONSTRUCTION rather than
  // by luck of the hash draw.
  bands: [
    { maxAreaM2: 600, hM: [6, 9], form: 'house', roofBand: 'low' },
    { maxAreaM2: 2500, aspectMin: 3, hM: [6, 8], form: 'strip', roofBand: 'mid' },
    { maxAreaM2: 2500, hM: [7, 12], form: 'school', roofBand: 'mid' },
    { maxAreaM2: 10000, hM: [8, 14], form: 'bigbox', roofBand: 'mid' },
    { maxAreaM2: Infinity, hM: [10, 14], form: 'warehouse', roofBand: 'mid' },
  ],
  neutralWalls: true, // inferred-suburban walls carry NEUTRAL_UV (no windows)
};

/**
 * A HOMESTEAD — SAT_SKYLINE area-hatch v2 (the SAFE re-arm of the disabled
 * minAreaM2 1e9). The R18 candidate invented 18–60 m heights and SATURATED
 * (fake downtowns over big-box strips — measured, killed). v2 hard-caps
 * invented height far below skyline territory: Powell reads as low mass at
 * 8 km, never a fake city. Owens empty-issuance is untouched.
 */
export const SAT_FAR_SUBURB = {
  enabled: true,
  minAreaM2: 900, // area-only candidates at/above this footprint...
  hM: [10, 22], // ...get an invented height in this band (hash-jittered)
  // Absolute ceiling, and an ADMISSION rule rather than only a clamp: the
  // hatch takes nothing above this from either source, so a mapped 30 m
  // building is left to the detail ring. That makes "never a fake downtown"
  // a measurable invariant instead of a hope — no skyline block may land in
  // (hardCapM, SAT_SKYLINE.minH) = (25, 35). verify-suburbia gates it off the
  // rendered geometry.
  hardCapM: 25,
  areaMaxPerChunk: 120, // per-skyline-chunk cap (holds the tris ledger ~90k)
  // THE OWENS LOCK (A HOMESTEAD, R19). The R18 note in SAT_SKYLINE.minAreaM2
  // measured the old hatch putting THREE 60 m towers over an empty desert —
  // and the height cap above does not fix that half of the defect: three
  // 10-22 m blocks over Owens Valley still make the skyline chunk NON-EMPTY,
  // which breaks verify-skyline's "EMPTY SCENE ISSUES NO MESH (Owens skyline
  // ready === 0)" gate and spends Owens draws the §5 ledger does not have.
  //
  // A suburb is not "a few big footprints", it is MANY of them. So the hatch
  // only arms on a tile that has at least this many candidates — DENSITY, not
  // size, is what separates Powell from a desert. Below the threshold the tile
  // contributes ZERO hatch blocks, so an empty scene stays empty by
  // construction rather than by winning a draw-count race.
  //
  // MEASURED candidates per z14 tile over a live 3x3 (footprint >= minAreaM2,
  // mapped height < hardCapM):
  //     Owens Valley   [0,0,1,0,0,1,1,0,1]   max 1
  //     Powell OH      [1,2,1,2,1,1,0,1,1]   max 2
  //     Dublin OH      [0,0,2,7,12,10,4,3,4] max 12
  //     Columbus OH    [4,5,2,4,16,6,2,10,6] max 16
  //     Chicago Loop   [13,15,27,22,46,33,5,5,9] max 46
  // 5 sits in a clean gap: 5x Owens' busiest tile and 2.5x Powell's, while
  // still arming over a REAL suburb (Dublin) and every city core.
  minCountPerTile: 5,
};

/**
 * A HOMESTEAD — high-tier-only building-ring widen (P2: coverage ~zero
 * outside downtowns). Medium/low keep the R18 ring byte-identical (user
 * decision 2). +4 draws / ~+0.3 M tris worst case, ledger §5.
 */
export const SAT_COVERAGE = {
  enabled: true,
  // HIGH TIER ONLY. Medium/low resolve to `null` in SatBuildingLayer, which
  // makes SatBuildingEngine fall back to SAT_BUILDINGS.ring.r / .maxChunks —
  // i.e. medium/low are byte-identical to R18 (user decision 2), and
  // enabled:false does the same for high.
  high: { ringM: 4400, maxChunks: 16 }, // R18 base: 3600 / 12
};

/**
 * B DEEPFIELD — depth-based aerial perspective: a post Effect MERGED into
 * the existing satellite EffectPass (0 extra draws; the composer gains its
 * depth buffer here). Mixes toward the live _atmoRim triple from startM with
 * a height falloff (valleys fill first). The 16 km tile uHaze band stays the
 * all-tier base — this AUGMENTS it, high tier + satellite only. Runtime
 * strength is multiplied by window.__flyAerialOverride (fleet-pinned 0 in
 * _boot.js; verify-aerial is the ONE un-pinner).
 */
export const AERIAL_PERSPECTIVE = {
  enabled: true, // R19 B: ON (high tier + satellite; fleet-pinned 0 in _boot.js)
  minTier: 'high',
  startM: 800, // the near field UNDER this is untouched (sat-depth contract)
  endM: 14000, // full mix by here (the tile band takes over at 16 km)
  heightFalloffM: 1200, // e-fold height of the fog integral
  maxMix: 0.55, // never fully swallows the mid-band
  /**
   * The IN-SHADER content haze (sat-building + sat-skyline fragments), which
   * exists so extruded content is not an un-atmosphered cut-out against the
   * hazed ground it stands on (field study P1/P6).
   *
   * SHIPS BUILT-BUT-OFF — the catcher-disc precedent — because at the ONLY
   * tier R19 lets it run it is REDUNDANT: the depth post pass above reads the
   * same depth buffer these meshes write, so it already hazes buildings and
   * the ground beneath them by the SAME distance law. Enabling both
   * double-hazes the mid band.
   *
   * The term is real, 0-gated and key-bumped (registry: satbldg -r16→-r19,
   * satskyline -r18→-r19) because it is the RIGHT fix for medium/low, where
   * no post pass runs and content genuinely is a cut-out today — it costs 0
   * draws and 0 tris. Turning it on there is a one-flag change, but it would
   * move medium/low pixels, which R19 decision 2 freezes byte-identical to
   * R18. Fable/R20 call: see the report + FLY_ROUND19.md §5b.
   */
  content: {
    enabled: true, // R22 W3 FLIP (sanction 5.4: the W2 arbitration gate makes minTier real; verify-sat-mobile re-run MANDATORY in cert)
    minTier: 'medium', // R22 SANCTIONED 5.4: the R19 5b-named right fix for medium/low; high stays excluded (double-haze)
    startM: 800, // mirrors the post pass so the two agree if ever co-run
    endM: 14000,
    max: 0.55,
  },
};

/**
 * B DEEPFIELD — satellite content shadows (high only): sun-follow
 * directional on a small ortho frustum; casters/receivers = sat building
 * chunk meshes + veg canopy instancer ONLY (tiles never receive; the player
 * keeps its R13 contact disc). Gated at runtime by
 * window.__flySatShadowOverride (fleet-pinned 0). The ground-catcher disc
 * ships BUILT-BUT-OFF (Fable ruling: Owens ≤261 worst-case headroom — §5).
 */
export const SAT_SHADOWS = {
  enabled: true, // R19 B: ON (high tier + satellite; fleet-pinned 0 in _boot.js)
  minTier: 'high',
  orthoRadiusM: 1500,
  mapSize: 2048,
  bias: -0.0004,
  normalBias: 2,
  // Distance the light is pulled back along the sun vector, and the ortho
  // far plane that must cover it. distM sits at 2× the frustum radius so a
  // 250 m tower is never behind the near plane; farM covers distM + the
  // deepest content column with room to spare.
  distM: 3000,
  farM: 8000,
  // Sun-elevation floor for the SHADOW rig only (the hillshade keeps its own
  // HILLSHADE.minElRad). At el→0 the light goes parallel to the ground and
  // shadow length → ∞, which both smears the 1500 m frustum into uselessness
  // and maximises acne. 0.15 rad ≈ 8.6°, the same floor the hillshade uses.
  minElRad: 0.15,
  // ShadowMaterial disc under the player (+1 draw when opted in). OFF by
  // Fable ruling; user checkpoint row decides opt-in.
  catcher: { enabled: false, radiusM: 900, opacity: 0.35 },
};

/**
 * B DEEPFIELD — Esri capture-date quilt masking: altitude-keyed
 * desaturation + luma flattening in the tile fragment (the setMicroDetail
 * uniform idiom), 0-gated to IEEE identity at rest, high tier only. Fades IN
 * with eye AGL — the quilt is a cruise artifact; low AGL keeps full imagery
 * color (and the hillshade/micro contracts).
 */
export const SAT_QUILT = {
  enabled: true, // R19 B: ON (high tier + satellite; rides __flyAerialOverride)
  minTier: 'high',
  desatMax: 0.22, // R22 SANCTIONED 5.7 (A, measured): 0.35 -> 0.22 - shipped strength removed 53% of ground colour at the P-DUBLIN arrival; checkpoint #6 reviews
  lumaFlatten: 0.25,
  inAglM: 4000, // starts blending in here...
  outAglM: 12000, // R22 SANCTIONED 5.7 (A, measured): 9000 -> 12000 - the FL300 arrival (~8870 AGL) sat at 97% of the ramp; now ~61%, full strength reserved for genuine high cruise
};

/**
 * D GOLDENHOUR — elevation-keyed sky buckets + the SkyDome golden-hour
 * lobe. Today hdriCycle picks "night" at sun el ≈ +1.7° (nightFrac 0.06 on
 * frac = sin(el)/sin 50°) — dusk does not exist (field study P9). Re-keys
 * bucket selection on solar ELEVATION; the legacy frac path runs VERBATIM
 * when disabled. Pinned-noon harnesses are unaffected either way (el high ⇒
 * day in both systems).
 */
export const SKY_DUSK = {
  enabled: true,
  // THE ELEVATION IS NOT runtime.sun.el. computeSun CLAMPS `el` into the
  // hillshade band [HILLSHADE.minElRad, maxElRad] = [8.6°, 51.6°] and takes
  // asin(max(0, sinEl)) — it can never be low, let alone negative. The
  // unclamped truth is `runtime.sun.sinEl`, so every consumer of these
  // thresholds derives elevation as asin(sinEl) (SatEnvironment.trueElDeg).
  elNightDeg: -8, // civil twilight: below this = night bucket
  elDayDeg: 10, // above this = day; between = the dawn/dusk window
  // Legacy for reference (frac = sin(el)/sin 50°, clamped): dayFrac 0.5 =
  // el 22.5°, nightFrac 0.06 = el 2.6°. So R18 called a +2.6° sun NIGHT —
  // 8:40 pm July Ohio, ten minutes before real sunset, rendered a starfield.
  blendSteps: 8, // stepped HDRI cross-bakes across the window (dip-masked)
  // THE STARFIELD IS THE OTHER HALF OF P9. sun-model.nightWeight keys on
  // `frac`, and frac is clamp01(sinEl/…) — so it hits 0 the instant the sun
  // touches the horizon and the star field snaps to FULL while the sky is
  // still bright twilight. That is literally what the field study photographed
  // at 8:40 pm. Re-keyed on elevation with the same inverse-smoothstep shape:
  // exactly 0 at and above elStarZeroDeg, full by nautical twilight. A deep
  // night pose (el ≈ −25°) still resolves to exactly 1, which is what keeps
  // verify-sat-night's contract intact.
  elStarZeroDeg: -4, // at/above this: no stars at all (exact 0)
  elStarFullDeg: -12, // at/below this: full star field (nautical twilight)
  // Equirect scratch target the cross-blend bakes into (width; height = w/2).
  // 1024 matches the three 1K dawn/dusk/night files; the 2K day file is only
  // resampled while a blend is actually running (s strictly inside 0..1) and
  // the pure endpoints bypass the blend entirely on the raw source texture.
  blendSize: 1024,
  // Dip depth scale for an INTRA-PAIR blend step. A 1/8 step is a small
  // change; masking it with the full 0.45 bucket-cut dip would be more
  // visible than the step itself. A pair CHANGE still dips at full depth.
  blendDipK: 0.25,
  glow: {
    // SkyDome horizon lobe around the sun azimuth — active ONLY for el in
    // [elMinDeg, elMaxDeg], exactly 0 outside (IEEE-identity discipline).
    elMinDeg: -8,
    elMaxDeg: 12,
    strength: 0.85,
    radius: 0.35, // angular falloff of the lobe
    bandK: 4.5, // vertical decay rate away from the horizon (e-fold ≈ 12.7°)
    color: '#d8b48a', // the altAtmo golden keyframe family
  },
};

/**
 * D GOLDENHOUR — high cirrus deck: a SECOND drei <Clouds> instancer in
 * CloudField (+1 draw), satellite-only, high tier only. Texture is
 * procedural (scripts/gen-cirrus.mjs, self-made, FLY_ASSETS-registered).
 * Toy sky is certified — untouched.
 */
export const SKY_CIRRUS = {
  enabled: true,
  minTier: 'high',
  altM: [7000, 11000],
  count: 10,
  opacity: 0.28,
  texture: '/textures/cloud-cirrus.png', // self-made, scripts/gen-cirrus.mjs
  // Wisps are WIDE and THIN — that shape is the whole read of a cirrus deck.
  sizeM: [5200, 9000], // bounds X/Z span per wisp
  boundsYFrac: 0.05, // vertical thickness as a fraction of the span
  cellSizeM: 46000, // toroidal re-tile cell (wider than the cumulus cell)
  segments: 3, // drei Cloud segments per wisp (cheap: they are flat sheets)
  driftMps: 11, // cirrus rides the jet stream — faster than the cumulus deck
  fadeM: [22000, 40000], // distance dissolve band
  color: '#eef4ff', // cool white; the sun tint multiplies onto it
};

/**
 * D GOLDENHOUR — overcast lid v2 (R18 §5b#3 / checkpoint #17): the lid
 * keeps a vertical gradient + a residual warm horizon band instead of
 * degenerating to a featureless tan dome at dusk. Exact no-op at
 * overcastT 0.
 */
export const OVERCAST_V2 = {
  enabled: true,
  // The R18 lid was `mix(up, mix(uOverH, uOverZ, yy), uOvercast)` where
  // FlyScene feeds uOverH = the grey-mixed rim and uOverZ = that × 0.82. At
  // dusk the rim is already a desaturated tan, 0.82 is a barely-visible ramp
  // and the lid is fully opaque — hence one featureless tan dome (R18 §5b#3).
  // Three terms fix it, all inside the existing `uOvercast` mix, so every one
  // of them is an EXACT no-op at overcastT 0 whatever its value.
  //
  // horizonKeep: the lid's OPACITY is reduced near the rim, so the dome's own
  //   horizon→zenith gradient (uZenith is the authored per-style color, NOT
  //   grey-mixed) still reads through at the bottom. 0 = the R18 flat lid.
  horizonKeep: 0.35,
  // zenithRamp: a real multiplicative vertical ramp on the lid — a ceiling is
  //   dimmest overhead. This is the term the featureless-tan tripwire gates.
  zenithRamp: 0.6,
  // duskChroma: fraction of the golden-hour lobe admitted THROUGH the lid.
  //   Stars/moon are hidden by a lid (× (1 − uOvercast)); a sunset is not —
  //   an overcast dusk keeps a warm band low on the sun's azimuth. 0 here
  //   reproduces the stars/moon behaviour (glow fully occluded).
  duskChroma: 0.25,
};

/**
 * C GROUNDTRUTH — per-landuse veg scatter + pool raise (consumes A's frozen
 * worker emissions). areaPerTreeM2 per class: residential gets a real canopy
 * carpet, farmland sparse hedgerows. houseAvoidM is enforced WORKER-side by
 * A (scatter samples reject near building footprints); C asserts it.
 * Medium tier keeps the R18 pool byte-identical (decision 2).
 */
export const SAT_GROUND_LIFE = {
  enabled: true, // R19 C: ON (flag-off restores R18 byte-for-byte — proven)
  // MEASURED, and the reason residential is far denser than the scaffolded
  // 3500: the worker's per-tile cap (SAT_VEG.maxPerChunk 400, frozen, not
  // C's) is spent in EMISSION ORDER, and the R18 park/wood/grass passes run
  // first — at Powell they alone stream 1,911 rows across 8 chunks, so the
  // appended residential pass only ever sees the leftovers. At 3500 m²/stand
  // residential streamed 209 rows and PLACED 115 canopies; the suburb the
  // whole feature exists for was still nearly bare. Density is the only lever
  // C owns here, and it is also the honest one: 1 stand per ~1300 m² is a
  // 36 m grid, which is what a leafy Ohio subdivision actually looks like from
  // 600 m (these are STANDS, not individual trees — the R18 semantics).
  // Farmland stays sparse on purpose: hedgerows and field corners, not an
  // orchard. Orchard is genuinely dense — that is what an orchard is.
  areaPerTreeM2: { residential: 800, farmland: 8000, orchard: 1800 },
  houseAvoidM: 14,
  poolHigh: 5000, // R18: 3000. High tier only — same ONE instanced draw.
  // VEG HAZE (C, zero-shader). Trees were the last content in the frame with
  // NO atmosphere at all: the tiles under them recede through uHaze/uEdgeColor
  // and B's depth pass hazes buildings, so a 2 km canopy read as a crisp
  // cut-out pasted onto a receding ground. The fix costs no GLSL and no cache
  // key — the placement cadence already writes an instance COLOUR, so it lerps
  // that colour toward the live rim tone (world-bend's uEdgeColor, i.e. the
  // exact triple the tiles fade toward) by distance. Per-instance, resolved on
  // the existing 2 s pass, zero per-frame cost.
  //   max 0 ⇒ the lerp is skipped outright (IEEE identity, R18 colours).
  // Band sits INSIDE distFade [1800, 2400] so a canopy is already atmospheric
  // by the time it starts scaling away.
  haze: { startM: 700, endM: 2400, max: 0.5 },
};

/**
 * C GROUNDTRUTH — landcover albedo tint: ONE pooled merged mesh (+1 draw),
 * MultiplyBlending at low alpha, draped on the veg chunk grid, reusing the
 * EXISTING world-bend-fade-r8 base variant (no GLSL change, no key move).
 * visible=false below minPolys — that is the Owens shed lever (§5).
 */
export const SAT_TINT = {
  enabled: true, // R19 C: ON (flag-off = no worker emission, no mesh, no draw)
  alpha: 0.1,
  minPolys: 12, // below this the pooled mesh stays invisible (0 draws)
  palette: {
    wood: '#2e4d2f',
    grass: '#57683b',
    farmland: '#8a844f',
    // `park` IS DROPPED, DELIBERATELY (A HOMESTEAD's measured warning, C's
    // call). The OMT `park` layer is ADMINISTRATIVE, not landcover: Owens
    // Valley ships 29.87 km² of park:national_scenic_area over a 3×3, which is
    // Mojave desert, and Ohio's township parks routinely enclose parking lots
    // and ball diamonds. The worker's 40%-of-tile cap kills the region-scale
    // polygons but not their EDGE tiles, and a green wash over desert is
    // exactly the "rendering bug" read this whole feature exists to avoid.
    // A null hex makes the worker skip the layer at source (`!hex` ⇒ continue),
    // so this costs nothing to stream and nothing to draw. Park VEGETATION is
    // unaffected — the canopy scatter still reads class 1.
    park: null,
  },
  // The pooled mesh is sized ONCE at mount (a BufferGeometry cannot grow) and
  // refilled on the veg placement cadence. Measured worst case (Manhattan 3×3,
  // 60 polys/tile × 9): ~4.5 k verts / 13 k indices. 4× headroom, ~0.6 MB.
  maxVerts: 20000,
  maxIndex: 60000,
  liftM: 1.4, // over the draped tile (depthWrite off + polygonOffset as well)
  // Multiply blending has no alpha channel of its own (result = src × dst), so
  // the α-lerp is baked into the vertex colour on the CPU: mult = 1 + α(c − 1).
  // That also means `alpha` is live-tunable WITHOUT a re-stream — the merge
  // pass re-derives every multiplier from the worker's raw `col` each cadence.
};

/**
 * C GROUNDTRUTH — suburban night: warm house-light sprites on A's housePts
 * (+1 draw, parked at count 0 and by day) + a streetlight envelope for road
 * classes 5–6. Envelope terms only — the R16-swept SAT_ROADS.night.intensity
 * is NOT retuned (pending checkpoint). dayFrac/gamma follow the
 * SAT_CITY_GLOW night-ramp family shape.
 */
export const SUBURB_NIGHT = {
  enabled: true, // R19 C: ON (flag-off = no mesh, no uniforms, R18 exactly)
  houseLights: {
    litFrac: 0.5, // fraction of anchors lit (hash-stable per anchor)
    // MEASURED, and the reason this is not the scaffolded 600: one light per
    // anchor put 82 lights over a 2.6 km disc — FOUR PER SQUARE KILOMETRE, so
    // the visible near-field wedge contained about one, and an A/B of the
    // whole feature moved the night crop by 0.008 luma. The anchors are as
    // dense as the worker's frozen per-tile cap allows (see areaPerTreeM2), so
    // the density has to come from the consumer: each lit anchor emits a
    // hash-stable CLUSTER, which is also what a subdivision looks like from
    // 600 m — houses come in streets, not in a Poisson field.
    // Sized from the REAL number, not from taste: American suburbia runs
    // ~600 dwellings/km², and at 1 a.m. roughly a third show a light, so an
    // honest field over the 2.6 km placement disc is a few thousand points.
    // 16 per lit anchor × ~225 anchors in range ≈ 3.6 k lights ≈ 170/km².
    // Measured stages on the way here, all on the same pinned Powell pose:
    //   1 per anchor  →   82 lights ≈ 4/km²  → ~1 in the visible wedge, A/B
    //                     moved the crop by 0.008 luma (i.e. nothing);
    //   5 per anchor  →  665 lights ≈ 32/km² → ~20 in frame, 940 lit pixels;
    //   16 per anchor → the field below.
    // It is still ONE draw either way — instances are the cheap axis, and
    // this is exactly the axis the pain was on.
    perAnchor: 16,
    // Cluster radius. 16 points in a 110 m circle is one per ~2,400 m², a 49 m
    // lot pitch — a subdivision, not a clump.
    spreadM: 110,
    pool: 4000,
    // MEASURED, and much smaller than it looks like it should be: at 320 m AGL
    // a 7 m sphere is ~40 px of RESOLVED, faceted geometry — the first pass
    // over a real subdivision photographed a field of glowing white boulders.
    // A porch light is a POINT; the job of the radius is only to keep it above
    // a pixel or two, and farScale does the rest with range.
    sizeM: 1.3,
    // …and grown with distance so a 2 km light stays a legible point instead
    // of a sub-pixel speck that CRAWLS as the camera moves (the TOWN_GLOW /
    // SAT_AIRPORT_BEACONS farScale idiom, and the same reason).
    farScale: { startM: 350, endM: 2600, mul: 3.2 },
    color: '#ffd9a0',
    dayFrac: 0.3,
    gamma: 1.5,
    // Additive strength at full night (× the γ ramp). 0.85 clipped to pure
    // white and dragged the bloom with it; a porch light seen from a
    // thousand feet is warm and modest, and the colour has to survive.
    opacity: 0.38,
    // MEASURED, and the reason this is not a porch-light-realistic 3 m: the
    // anchor's ground comes from SatVegEngine's per-chunk bilinear grid, which
    // is 4 segments over a z14 tile = ~460 m spacing (SAT_VEG.gridSegments,
    // frozen, not C's). Against the terrain mesh that is actually RENDERED
    // that interpolation runs several metres low over any relief at all, and a
    // 3 m lift left the whole pool depth-culled: an A/B with depthTest forced
    // off lifted the night crop's lit mass 4.5x. The canopies never showed the
    // bug because they are 5-13 m spheres. 14 m clears the interpolation
    // without ever reading as floating — at the altitude night suburbia is
    // seen from, 14 m is a third of a pixel. Terrain that genuinely stands in
    // front (a ridge between you and the houses) still occludes, which is
    // correct.
    liftM: 14,
    rangeM: 2600, // placement radius (≈ the veg ring's guaranteed coverage)
    // THE ANCHOR SPLIT (A HOMESTEAD's measured finding, and the reason this is
    // not simply "housePts"): OpenFreeMap's z14 `building` layer GENERALISES
    // individual houses away outside dense cores. Powell OH streams 15
    // footprints across 12 chunks, not one of them under 600 m² — housePts
    // there is literally 0 (measured, both by A and again by C's own probe).
    // So the primary source is used where it exists (Manhattan 387, Columbus
    // 19) and residential-landcover scatter points carry the suburbs.
    //
    // Those points are PARCEL points, not footprints — they are the same
    // deterministic samples the canopy stands on, with the worker's building
    // avoidance already applied. Two consequences, both handled here:
    //   * an unoffset light would sit INSIDE its own canopy blob (opaque
    //     Lambert, additive light behind it) — hence vegOffsetM, a hash-stable
    //     planar step that stays well inside the parcel;
    //   * the read is "a lit suburban parcel", which is what a porch light is
    //     from 600 m. Honest about what the data can support.
    vegOffsetM: 18,
  },
  // STREETLIGHT ENVELOPE (cls 5–6). The Powell dark-roads diagnosis: the road
  // fragment ends in `diffuseColor.rgb *= rw * gain`, where rw is the class
  // WEIGHT = ribbon width / widest ribbon. A suburb is tertiary (12 m) and
  // minor (9 m) against a 26 m motorway, so every lamp in Powell is rendered
  // at 0.46 / 0.35 of the gain the R16 sweep was calibrated on downtown
  // arteries — the network is there, it is just multiplied into the floor.
  // These two terms ADD to the weight for exactly those classes and nothing
  // else; SAT_ROADS.night.intensity (R16-swept, a pending user checkpoint) is
  // NOT touched. Both 0 ⇒ rwEff === rw ⇒ IEEE identity.
  // Sized so cls 5/6 land at ~0.70 effective weight — PARITY WITH PRIMARY per
  // pixel, not above the arteries. rw does double duty in the R16 design: it
  // is the per-pixel brightness AND it correlates with the ribbon's pixel
  // COUNT, so a 9 m street was being dimmed twice for being narrow. Lifting
  // the per-pixel term to parity leaves the width to do the differentiating —
  // a minor road is still a third of a motorway's lit AREA.
  streetGain: { c5: 0.24, c6: 0.34 },
  // DAYLIGHT ROAD READ. By day the network carries only a fast glint dash on
  // cls 1–2 (SAT_ROADS.day), so a suburb's roads are invisible over imagery
  // that is itself washed out — the field study's "no seams anywhere" note.
  // This is a pale STEADY term on cls 1–4: concrete catching the sun, not
  // paint. The material is additive, so it can only ever ADD light — there is
  // no way for this to darken a daylight frame. 0 ⇒ IEEE identity.
  daySeam: 0.14,
};

/**
 * E SLIPSTREAM — speed feel: ONE screen-space Effect (streaks + ground-rush
 * + boost heat-haze) merged into the existing EffectPass (0 draws), plus a
 * boost-engage FOV punch in chase-camera. Intensity is smoothstep from
 * onFrac ⇒ EXACTLY 0 at probe cruise speedFrac 0.24 (the SHAKE probe-safety
 * construction — no fleet pin needed).
 */
export const SPEED_FEEL = {
  enabled: true,
  onFrac: 0.55, // speedFrac where streaks begin (cruise 0.24 ⇒ literal zero)
  maxStrength: 0.6, // streak intensity at full boost
  groundRush: { aglBandM: 120, boost: 1.6 }, // extra gain in the low band
  heatHaze: { strength: 0.25 }, // boost-only UV wobble
  fovPunch: { deg: 4, decaySec: 0.5 }, // transient on boost ENGAGE
  // Radial smear = the honest speed cue: it drags the ACTUAL frame content
  // outward from the focus of expansion, so it reads on a white overcast and a
  // night city alike (an additive overlay reads on neither — R18's steam-plume
  // lesson). maxUv is the outermost tap offset in UV at full strength; taps is
  // the sample count (cost is taps+1 texture reads, and ONLY above onFrac).
  // `taps` is DOCUMENTATION, not a live knob: a GLSL ES 1.0 loop bound has to
  // be a compile-time constant, so the shader's `i <= 4` IS the number, and
  // moving this alone changes nothing.
  smear: { maxUv: 0.022, taps: 4 },
  // Wind streaks: `lines` wedges around the screen centre, each carrying a
  // dash that scrolls outward. `gain` is how far a streak pushes the pixel
  // toward bright-desaturated — kept modest because this lands BEFORE the tone
  // map, where >1 values roll off filmically instead of clipping.
  streaks: { lines: 44, gain: 0.34, scrollHz: 1.15 },
  // Where the effect starts in screen radius: nothing at the crosshair (that
  // is the one part of the frame the player is reading), full past r1.
  radius: { r0: 0.16, r1: 0.72 },
};

/**
 * E SLIPSTREAM — cinema-camera far-target fix (P11): clamp the orbit range
 * and refuse engagement on absurd separations (fall back to chase + toast).
 */
export const CINEMA_FIX = {
  enabled: true,
  // The PREFERRED standoff. It is a preference and not a hard cap because a
  // hard 900 m cap breaks the rig's only real job: at the 2,400 m separation
  // verify-chase-cam's (frozen) precondition allows, a 900 m abeam camera puts
  // each aircraft 53° off axis — outside the 47° half-FOV — and the frozen
  // "both aircraft on-screen" gate would fail. `frameSafety` below is what
  // reconciles the two: the clamp never pulls in closer than the range that
  // still frames the pair, so the shot gets TIGHTER (2,400 m sep measured
  // 3,840 m standoff before, ~1,430 m now) while framing stays guaranteed.
  maxRangeM: 900, // rangeM = clamp(sep * rangeK, minRangeM, max(this, framing))
  minRangeM: 120, // hard floor (matches CAMERA.cinema.minRangeM)
  // Fraction of the live half-FOV the pair is allowed to occupy. 0.85 leaves a
  // visible margin of sky outside the two aircraft instead of pinning them to
  // the frame edge. Computed from the LIVE camera fov/aspect, so it stays
  // correct on a phone's aspect and while any FOV kick is animating.
  frameSafety: 0.85,
  engageMaxM: 8000, // beyond this, C falls back to chase (a 21 nm pair is sky)
};

/**
 * E SLIPSTREAM — altitude-keyed POI label budget (P11): above aglOnM keep
 * the top-N letters by kind rank/distance; below, today's behavior
 * byte-identical (verify-poi's letters-continuously-present contract).
 */
export const LABEL_DECLUTTER = {
  enabled: true,
  aglOnM: 3000,
  topN: 6,
};

/**
 * E SLIPSTREAM — post-warp altitude trim (P12: warps bleed 2300 → ~650 m in
 * ~15 s). For holdSec after a warpEpoch bump, the nose is servoed toward the
 * pitch that HOLDS the arrival altitude unless the player pitches (input
 * cancels instantly). The verify-feel OUTCOME gate is the contract: warp to
 * 2300 m at cruise, hands-off 30 s ⇒ altitude within ±toleranceM.
 *
 * MEASURED DIAGNOSIS (R19 E, two control experiments on the W1 tree — the
 * plan's "nothing holds altitude" is true but is not the trigger):
 *  * HANDS-OFF, the model already holds PERFECTLY: warp to 2,300 m, 31 s, Δ
 *    altitude 0.0 m (pitch stays exactly 0, vy = sin(0)·speed = 0). So the
 *    bleed is not drift, and a vy servo aimed at a model that does not drift
 *    would have shipped as a no-op.
 *  * THE TRIGGER IS A STALE STICK. Mouse-steer is ABSOLUTE (input-controller
 *    read(): `pitch += _shape(-mouse.y)`, cursor offset from viewport centre).
 *    A warp arrives level with the stick neutralized — but the cursor is still
 *    parked wherever the player clicked (an Atlas destination card / GO sits
 *    well below centre), and the FIRST pointer move re-arms a large, SUSTAINED
 *    nose-down command. Measured: cursor at 0.67 screen-height ⇒ cmd.pitch
 *    −0.471 forever, pitch pinned at the −80° clamp, 2,300 m → 443 m in 16 s
 *    (≈650 m at t=12 s — the field study's number, reproduced).
 * Hence `cancelPitch`: the trim yields to a DELIBERATE deflection but not to a
 * parked cursor. It is set ABOVE the −0.471 the measurement produced, which is
 * the whole reason the fix works; a player who genuinely wants to descend in
 * the first 10 s pushes past it (or waits it out).
 *
 * It servos PITCH, not vy: at −80° of commanded nose-down, holding vy alone
 * would fly the aircraft level with its nose in the dirt and the chase camera
 * staring at the ground. Trajectory and attitude have to agree.
 */
export const WARP_TRIM = {
  enabled: true,
  holdSec: 10,
  toleranceM: 60,
  cancelPitch: 0.55, // |cmd.pitch| at/above this = the player is flying, hands off
  releaseSec: 1.5, // the stick fades back in over the tail of the window
  lambda: 1.6, // 1/s — how hard the instructor pulls the nose back to level
  // Altitude error → hold pitch: sin(pitch) = clamp(errM * this / speed).
  // Small on purpose; this trims, it does not zoom-climb.
  errGain: 0.35,
  maxHoldPitchDeg: 12,
};

/**
 * F REWIND — the Neon winding fix (R18 §5b#1, THE headline): dispatch
 * classifyRingsSat (winding-agnostic, the proven R18 satellite pattern) at
 * the three frozen toy call sites (polygonPass land/water, toy buildings,
 * toy scatter). Function BODIES untouched; enabled:false = byte-identical
 * toy output (the one-flag revert). The caps below contain the ~100×
 * polygon influx: tris ≤ 2.0 M measured at NYC cruise, toy draws ≤ 480.
 */
export const NEON_COVER = {
  enabled: true,
  // Every cap below is keyed by the REQUESTED ring ('ultra' is captured before
  // the worker aliases it to 'far' — a z10 ultra tile is 16× the ground area
  // of a z12 far tile and must not share its thresholds).
  //
  // The thresholds are per-RING because "too small to draw" is a function of
  // viewing distance, and the ring IS the distance band: the z14 'full' ring
  // reaches 8 km, 'mid' 18 km, 'far' 30 km, 'ultra' past 80 km. A 120 m² pond
  // is honest detail underfoot and a sub-pixel draw call at 20 km. Measured:
  // the mid+far rings alone were issuing 77 water draws at Powell for water
  // nobody can resolve.
  maxFeaturesPerLayer: { full: 400, mid: 200, far: 120, ultra: 100 },
  minAreaM2: { full: 120, mid: 4000, far: 25000, ultra: 60000 },
  // Building pick mirrors ROOFS_SAT.select. anchorCount = the top-by-volume
  // skyline keep; the rest of maxPerChunk is filled by striding a hash-shuffled
  // remainder. NOTE maxPerChunk is a POLYGON cap under this flag — multipolygon
  // features explode per polygon in the worker (which is what makes the
  // footprint test per-building). It overrides TOY_WORLD.buildings.maxPerChunk
  // (700, a per-FEATURE cap that never bound while the winding bug starved the
  // pipeline); TOY_WORLD's own values are untouched and rule when flag is off.
  select: { volumeStratified: true, anchorCount: 180 },
  maxPerChunk: 500,
  // Set dressing was starved by the SAME bug (park/landcover classified to
  // nothing, so ~no trees anywhere). Restored, it hits TOY_WORLD's 220/320
  // ceilings in every green chunk — measured 944k tris of trees at NYC alone.
  // These clamp it; minInstances refuses to spend a whole draw call on a
  // handful of blobs.
  // treeRangeM/grassRangeM are ENGINE-side (ToyWorldEngine._gateScatter): the
  // instancers set frustumCulled=false, so without a distance gate a chunk of
  // trees 8 km behind the player draws forever. Visibility only — geometry
  // stays built, so returning pops nothing.
  scatter: {
    treeMaxPerChunk: 90,
    grassMaxPerChunk: 140,
    minInstances: 24,
    treeRangeM: 5000,
    grassRangeM: 2500,
  },
};

/**
 * ============================ ROUND 20 BLOCKS =============================
 * R20 "Icons & Sprawl" scaffolding (Fable-seeded, ALL enabled:false).
 * Each block is OWNED by exactly one R20 agent; other agents must not edit
 * inside a block they do not own. Flipping `enabled` to false must restore
 * byte-identical R19 output for that block's owner system (the one-flag
 * revert contract, per the R18/R19 idiom).
 */

/**
 * R20 A SPRAWL-SAT — port the R19 toy multipolygon fix to SATELLITE.
 * buildSatBuildings/buildSatSkyline currently test maxFootprintM2 against the
 * SUM of a feature's polygons and share ONE drape anchor per feature
 * (vector-tile.worker.js:1198-1201, 1482-1491, 2311). Behind this flag,
 * multipolygon features explode per-polygon (the worker:3171-3188 toy pattern)
 * with per-polygon centroid drape anchors. MUST NOT reference NEON_COVER
 * anywhere satellite-side (verify-neon-cover gate 4a).
 */
export const SAT_POLY_COVER = {
  enabled: true,
  minAreaM2: 120, // per-polygon floor, detail ring
  maxFootprintM2: 60000, // per-POLYGON (was per-feature sum)
  maxPerChunk: 500, // POLYGON cap; overrides SAT_BUILDINGS.maxPerChunk (feature cap) under the flag
  // Per-polygon admission for the far-mass ring (buildSatSkyline).
  //   minAreaM2      mirrors SAT_FAR_SUBURB.minAreaM2 by value; it gates the
  //                  AREA-based hatch pick only — the tall pick stays
  //                  area-free, or a 200 m tower on a 400 m² plate (which is
  //                  what a distant skyline is made of) would be deleted.
  //   maxPerChunk    POLYGON cap, replacing SAT_SKYLINE.maxPerChunk's feature cap.
  //   minCountPerTile  THE OWENS LOCK, RE-MEASURED FOR POLYGONS. R19's
  //                  SAT_FAR_SUBURB.minCountPerTile 5 was calibrated on
  //                  feature-summed candidates (Owens max 1 / Powell 2 /
  //                  Dublin 12 / Chicago 46). Per polygon the same 3x3s
  //                  measure Owens 15 (both harness poses — Lone Pine is a
  //                  REAL town, the desert was never empty, the winding-broken
  //                  reader just could not see it), Powell 113, Dublin 118,
  //                  Columbus and Chicago at the 120 hatch cap. 40 is 2.7x
  //                  Owens' busiest tile and 2.8x under Powell's — the same
  //                  clean measured gap the R19 value sat in, and it keeps
  //                  verify-skyline's "EMPTY SCENE ISSUES NO MESH" and
  //                  verify-suburbia (E) true BY CONSTRUCTION rather than by a
  //                  draw-count race. SAT_FAR_SUBURB is untouched and still
  //                  rules with this flag off.
  skyline: { minAreaM2: 900, maxPerChunk: 300, minCountPerTile: 40 },
  // perPolyDrape:false is an A/B ISOLATION CONTROL, not a shipped mode — it
  // keeps the new per-polygon coverage while restoring the legacy
  // one-anchor-per-FEATURE drape, so a reviewer can attribute a visual change
  // to coverage or to drape without rebuilding. Ship true.
  perPolyDrape: true,
};

/**
 * R20 A SPRAWL-TOY-MID — the toy z13 mid ring drops every building under 30 m
 * (worker:3142/:3233), so suburbs vanish past 8 km even in Neon. Behind this
 * flag the mid-ring floor drops with a raised (tris-capped) chunk budget.
 */
export const TOY_MID_SUBURB = {
  enabled: true,
  // R20 SANCTIONED RE-BASELINE: maxPerChunkMid 240 -> 180 (Fable ruling; the
  // floor is the feature, the cap is cost). minH 12 is UNCHANGED and shipped.
  //
  // The ruling's ladder had a step 2 (minH 12 -> 14) if 180 still breached the
  // 2.2M soak budget. It did breach - and step 2 was measured and REJECTED,
  // because the acceptance metric turned out to be unable to see it. Two things
  // were measured, in this order:
  //
  // 1. THE SOAK'S maxTriangles CANNOT RESOLVE THIS LEVER. It is the max of a
  //    15-min time series that depends on the flown route, live ADS-B load and
  //    tile arrival order. Same configuration, two runs: 2 633 649 and
  //    2 349 013 - a spread of 0.284M, LARGER than the entire feature delta of
  //    0.267M. Ratcheting a product value against that is R19 lesson 3 ("a gate
  //    that differences breathing scene totals is a coin"): minH 14's own probe
  //    soak came back at 2.581M, WORSE than minH 12's 2.345M, which is noise,
  //    not a regression.
  // 2. SO THE LEVER WAS MEASURED WHERE IT IS DETERMINISTIC - the worker's own
  //    buildTile('mid') output, a pure function of tile bytes plus these
  //    constants. Building triangles summed over five fixed z13 mid tiles
  //    (Powell / Columbus / Dublin / Manhattan / Naperville):
  //
  //      minH 30, cap 180  (flag OFF = R19)   10 558      baseline
  //      minH 14, cap 180                     35 944      +25 386
  //      minH 12, cap 180  <-- SHIPPED        37 826      +27 268
  //      minH 12, cap 240  (as A shipped)     43 083      +32 525
  //
  //    The cap 240->180 removes 5 257 tris = 16% of the feature's cost for ZERO
  //    feature loss (it only bites in the densest chunks). minH 12->14 removes
  //    1 882 = 5.8% and costs real suburb - the 12-14 m band is thin. Fitting
  //    under 2.2M by floor alone would need minH around 20 m, which is a
  //    six-storey building: no suburb would survive it, and the round's whole
  //    point is that suburbs are visible past 8 km.
  //
  // SHIPPED: the 16%-for-free half of the ruling. The residual soak-budget
  // question is escalated in scripts/r20-close-sweep.md §4 - it is a budget
  // metric problem, not a value this agent can tune away.
  minH: 12, // mid-ring admission floor (legacy hard 30 rules when flag off)
  maxPerChunkMid: 180, // legacy 180 rules when flag off
};

/**
 * R20 B PARCEL-HOMES — procedural suburban buildings where OpenFreeMap ships
 * no footprints. Day+night, satellite medium+high tiers, ONE InstancedMesh
 * (+1 draw active, 0 mounted at low tier, 0 drawn when nothing places).
 *
 * TWO SCAFFOLD ASSUMPTIONS DIED ON CONTACT WITH THE DATA, and the block is
 * shaped by what replaced them (all numbers: scripts/r20-b-parcels.js, live
 * 3x3 z14 blocks, with A SPRAWL's per-polygon fix already merged):
 *
 *  1. "Consume the satVeg cls-4 residential scatter." Those rows are the
 *     LEFTOVERS of a canopy budget, so Craigieburn VIC — 22.72 km² of Melbourne
 *     suburbia — yields ZERO of them while Powell's 1.64 km² yields 657. The
 *     worker emits a dedicated `satParcel` sample instead, on its own RNG
 *     stream (see `anchors` below and the pass in vector-tile.worker.js).
 *  2. "Owens Valley has no landuse=residential, so the lock holds by
 *     construction." It has 2.23 km² of it — Lone Pine is a real town, the same
 *     finding A SPRAWL made about its building layer. The lock holds anyway,
 *     and it was measured on BOTH legs rather than assumed on either:
 *       · at the frozen Owens gate pose (36.6, -118.1) the town is outside
 *         `rangeM`, so 0 anchors, 0 homes, draws 178 <= 261;
 *       · flying straight over Lone Pine (36.6061, -118.0632, 700 m) there are
 *         69 anchors and the anti-duplication term suppresses ALL 69 — the ring
 *         reads 888 real buildings per km² of residential landuse against the
 *         620 threshold — for draws 220 -> 220 and triangles 299,482 -> 299,482
 *         across the ON/OFF flip. Bit-identical, not merely under a ceiling.
 *     Both legs are gated (verify-parcel-homes (F)); the second is what keeps
 *     the first from passing for the vacuous reason.
 *
 * And the thing that did NOT move: this layer places only inside
 * `landuse=residential`. Deep-rural Union County OH, Ashley OH and Hazard KY
 * measure 0.00 km² of it, so they get nothing — those are farms and a main
 * street, and their 9 / 68 / 189 real footprints ARE the houses.
 */
export const PARCEL_HOMES = {
  enabled: true,
  // --- ANCHORS (worker, out.satParcel) --------------------------------------
  // MEASURED, and the reason this is NOT the cls-4 canopy scatter the scaffold
  // assumed. Live 3x3 z14, post-A-SPRAWL (scripts/r20-b-parcels.js):
  //   scene            res landuse   cls-4 anchors   per km² res   scatter-capped
  //   Craigieburn AU     22.72 km²         0             0.0          9/9 tiles
  //   Melton AU          22.85 km²       600            26.3          9/9
  //   Piaseczno PL       20.43 km²       183             9.0          9/9
  //   Hamilton NZ        21.68 km²       192             8.9          6/9
  //   Blagnac FR         17.89 km²       257            14.4          7/9
  //   Dublin OH          11.16 km²       506            45.4          8/9
  //   Powell OH           1.64 km²       657           401.3          4/9
  // cls-4 rows are SAT_VEG.maxPerChunk's leftovers (400/tile, emission order,
  // residential LAST), so the anchor supply is an artifact of how much park and
  // woodland a tile happens to map — 45x denser at Powell than at Dublin, and
  // literally ZERO over 22.7 km² of Melbourne suburbia. Homes get their own
  // area-based sample on their own RNG stream instead; the veg rows are
  // bit-identical either way (worker: separate mulberry32, see the pass).
  anchors: {
    // 1 anchor per 25,000 m² of residential landuse = 40/km². With perAnchor
    // 12 that is 480 homes/km² at full band — just under the ~600 dwellings/km²
    // American suburbia actually runs (the SUBURB_NIGHT figure), because this
    // layer's job is to fill a deficit, never to out-build the real data.
    areaPerM2: 25000,
    maxPerChunk: 200, // per z14 tile (a fully-residential tile is ~140 at 40°N)
  },
  // --- CLUSTER SHAPE --------------------------------------------------------
  // Homes are laid on a hash-rotated LOCAL GRID, not on SatHouseLights' radial
  // ring. A porch light is a point and a ring of them reads as a scattered
  // parcel; a dozen HOUSES on a ring reads as a rosette, and the single
  // strongest suburban cue from 600 m is that every house on a street shares
  // one yaw. So a cluster is `cols` wide on a `lotM` pitch, rows `rowM` apart
  // (a street pitch), the whole block rotated by one per-anchor hash angle and
  // every house yawed to face it.
  perAnchor: 12,
  cols: 4,
  lotM: 34,
  rowM: 56,
  jitter: 0.22, // ± fraction of the lot/row pitch
  hM: [5, 9], // ridge height band — entirely OUT of (25,35) (verify-suburbia G)
  footprintM: [9.5, 15], // long side; the short side is 0.62-0.86 of it
  // --- ANTI-DUPLICATION (two terms, and it takes both) ----------------------
  // A SPRAWL's per-polygon fix made the REAL data dense in exactly the places
  // this layer was scaffolded for, so the layer has to yield to it. Both terms
  // read the sat-building engine's OWN collision-column index (one cylinder per
  // extruded building — the R18 `queryColumns` production API, already bucket-
  // hashed), so "already built" means the same population the player can crash
  // into, not a telemetry proxy.
  //
  // (1) REGIONAL — real buildings per km² of RESIDENTIAL LANDUSE across the
  //     streamed ring. This is the term that decides whether a TOWN is mapped,
  //     and it is the one that had to be added after the first build: measured,
  //     the local term ALONE could not tell Powell from Melton (68 vs 69
  //     buildings/km² at the anchors), because the worker's occupancy mask puts
  //     every anchor in unbuilt ground BY DESIGN. Regionally they are 6x apart:
  //       Powell 1014/km²res · Blagnac 1078 · Melton 167
  //     The residential area is read back from the anchor count (anchors x
  //     anchors.areaPerM2), so it needs no second worker channel.
  // (2) LOCAL — 1 - localReal/targetPerKm2 in a `windowM` box around each
  //     anchor. This is the within-suburb term: it fills the unmapped BLOCK
  //     inside a half-mapped subdivision and stays off the mapped ones.
  // The two multiply. Regional alone would carpet a mapped block inside an
  // unmapped town; local alone measured 439 procedural homes into Powell,
  // which A had already finished.
  //
  // SETTLE HOLD: both terms rise monotonically as the building ring streams
  // (buildings only ever arrive), so a half-streamed ring reads as "unmapped"
  // and would place a field of homes that then vanished. The pass therefore
  // HOLDS its previous placement until three-quarters of the building ring has
  // RESOLVED, with a move escape so a long flight can never freeze it (see the
  // hold in SatParcelHomes for why "zero work in flight" is the wrong test).
  // A warp shows real footprints first and homes a beat later, which is the
  // correct order of trust.
  antiDup: {
    targetPerKm2: 650, // local window
    windowM: 300,
    regionalPerKm2Res: 620, // regional, per km² of residential landuse
  },
  avoidM: 16, // client-side: never inside a streamed footprint's own radius
  // --- BUDGET ---------------------------------------------------------------
  // ONE pooled InstancedMesh (+1 draw active, 0 when nothing places). 32 tris
  // per house, so a full high-tier pool is ~166 k tris — under a tenth of the
  // 2.2 M soak ceiling, and it is the SAME +1 draw whether a scene places 40
  // homes or 5,000 (the SatVegLayer invariant).
  poolByTier: { low: 0, medium: 2400, high: 5000 },
  rangeM: 2400, // placement radius (inside the veg ring's guaranteed coverage)
  // Distance thinning. Without it a 2.4 km disc at 480/km² is 8,700 homes and
  // the pool would cut a hard circle that pops as the player moves. Beyond
  // farM the kept share ramps to `farKeep` while `farScale` grows each house,
  // so the field stays continuous instead of thinning visibly.
  thin: { nearM: 700, farM: 2400, farKeep: 0.34 },
  farScale: { startM: 900, endM: 2400, mul: 1.35 },
  // Altitude fade (SCALE, not colour — the material is opaque). offM sits well
  // under SAT_VEG.cullAglOffM 2600 so the ring eviction acts on geometry that
  // has already scaled to nothing (the SAT_BLDG_FADE lesson).
  altFade: { onM: 1800, offM: 2400 },
  // DECLARED, and ENFORCED by `poolByTier.low: 0` above rather than by a
  // separate tier test — a pool of 0 returns null before the mesh exists, so a
  // low-tier boot has no geometry, no material and no draw. Stated here because
  // every sibling satellite layer names its floor, and a reader comparing them
  // should not have to infer this one's from an array entry.
  minTier: 'medium',
  // --- LOOK -----------------------------------------------------------------
  // Roof-led palette: the roof is most of what a house presents from the air,
  // so the per-instance tone is the ROOF's and the baked vertex colours carry
  // the wall/roof/trim RELATIONSHIP as multipliers on top of it (three
  // multiplies vColor by instanceColor). One instanceColor per house couples
  // wall tint to roof tint — deliberate, and the price of +1 draw.
  //
  // These are SAT_BUILDINGS.roofTones.low VERBATIM: the same shingle/terracotta
  // family a real small-band footprint wears, so a procedural house and the
  // real one two lots over are the same species. Copied rather than imported
  // because that block is not this block's to depend on — but the values being
  // identical is the point, and a reviewer should keep them that way.
  // MEASURED CORRECTION: the first pass baked absolute tones (roof 0.40 x a
  // 0.28-luma grey) and rendered a field of near-black slabs over Melton.
  palette: ['#8c5a42', '#7a4c3a', '#a4694b', '#6d675c', '#9c9384', '#5c6552'],
  lumaJitter: 0.12,
  // NIGHT — window glow only, never a lit box. An `emissiveMap` puts the light
  // exactly on the wall texels and leaves roofs black; the intensity rides the
  // EXACT SUBURB_NIGHT.houseLights γ ramp so the windows, the porch lights and
  // the streetlights arrive together at dusk instead of in three waves. 0 by
  // day ⇒ the emissive term is multiplied out (IEEE identity, no night pixels
  // in any daylight gate).
  // (Which windows are lit is baked into the atlas, not drawn per house — a
  // per-instance lit set would need a second instance attribute and therefore
  // a shader injection, and this layer is committed to the shared bend variant.)
  night: { color: '#ffc98a', intensity: 0.78 },
};

/**
 * R20 C ICONS — marquee monument GLB overlay. Real downloaded models for the
 * marquee landmark set, mounted OUTSIDE the frozen `landmark-*` probe space
 * (verify-monuments gate 8 caps /^landmark-/ meshes at 10) as ONE batched
 * mesh named `monument-marquee`. Procedural archetypes stay byte-identical
 * and instant-render as the fallback; a placed marquee model parks its
 * procedural instance at scale 0. Colors are baked to COLOR_0 offline
 * (textures render flat white through bakeMeshGeometry — the R15 trap).
 * NO _isModel/_painted flags (harness foreground-hide enrollment).
 * Bend: applyBendAnchor under a NEW cache key 'world-bend-anchor-monument-r20'.
 * Letter contract: model top must land at groundY + heightM * LANDMARKS_3D
 * .scaleBoost so letterLiftM stays true.
 */
export const MONUMENT_MODELS = {
  enabled: true,
  maxPlaced: 12, // marquee instances on screen (merged into ONE mesh = 1 draw)
  rangeM: 26000, // = LANDMARKS_3D.maxRangeM — a marquee monument and its
  // procedural twin must share ONE range, or the fallback pops in at the seam
  refreshSec: 2, // placement recompute cadence (mirrors LANDMARKS_3D.refreshSec)
  groundReplaceM: 1.5, // re-bake when a stream-in moves a monument's ground this far
  targetTopM: null, // per-model targetHeightM lives in lib/fly/monument-models.js
  // SATELLITE grade (FLY_ROUND20_PLAN §5.5 — sanctioned taste evolution by
  // explicit user ask). Real albedo, muted: HUE is kept exactly, only the
  // chroma that would fight Esri imagery is removed. The R18 value-only lock
  // still governs every PROCEDURAL archetype (landmarks-3d satPart) — untouched.
  satAlbedo: {
    saturationCap: 0.4, // HSV S ceiling; above it the vertex pulls toward its own luma
    valueLock: false, // true = the R18 grey behaviour (kept as a one-flag revert)
    valueMul: 1.0, // global exposure of the graded albedo
    baseMul: 0.84, // vertical term at y = 0 (contact grime) — R18's numbers
    topMul: 1.06, // …at y = 1 (sky bounce)
    accentMul: 0.9, // accent bands take their colour FLAT here (no ×3.2 blowout)
    // Round 20 (C2) — THE STONE KEY. A satellite monument is MeshToon, which
    // takes no environment map, so the night key light lands on it undiluted.
    // The procedural archetypes survive that because their material colour IS
    // the warm weathered stone (LANDMARKS_3D.satStyle.color); a marquee model
    // carries real albedo instead, and the Taj's source marble is measurably
    // COOL white — cool albedo × cool key = the blue Taj. So the ACHROMATIC part
    // of a marquee albedo is re-keyed onto that same stone HUE at its own luma
    // (value untouched), fading out as the vertex gains real colour so
    // verdigris/iron/copper keep theirs. Measured at Agra, deep night,
    // blue-minus-red on the monument's pixels: 33.5 with the key off, 25.0 with
    // it on, against 18.4 for the PROCEDURAL dome at the same pose — a
    // deep-night satellite monument really is moonlit, so the target was never
    // zero (the full ladder is in monument-loader). stoneKey 0 restores the
    // pre-C2 grade exactly.
    stoneKey: 1, // strength on a fully achromatic vertex
    stoneKeySatRef: 0.5, // HSV S at which the key has faded to nothing
  },
  // TOY grade: palette-quantised REAL accents. realMix 0 == the pure INK+ICE
  // monument palette; 1 == real albedo at palette value. The flood ramp and the
  // accent EMIT are the landmarks-3d numbers verbatim — a GLB gets no free
  // floodlight, so the night read has to be baked into COLOR_0 exactly the way
  // part() bakes it for the procedural archetypes.
  toy: {
    accentEmit: 3.2, // clears TOY.bloomThreshold 0.56 after the toon ramp
    floodBaseBoost: 1.35,
    floodTopMul: 0.82,
    realMix: 0.58, // how much of the model's own hue/chroma survives
    darkCut: 0.08, // source linear luma below this quantises onto monumentDark
    trimCut: 0.4, // …above this onto monumentTrim; between, monumentBody
  },
};

/* ============================== ROUND 21 ==============================
 * "STEADY STATE" — fixes for the two R20 live symptoms (whole-screen
 * flashing; patchy world) + the prerender/pre-warm system.
 * FLY_ROUND21_PLAN.md is the contract. Four blocks, one per agent, ALL
 * enabled:false at scaffold time — flag-off MUST stay byte-identical to
 * R20 behavior per block (the one-flag revert contract). Owners tune
 * freely INSIDE their own block; nobody edits a block they don't own. */

/**
 * R21 A GOVERNOR — custom perf governor replacing the drei
 * <PerformanceMonitor> (no latch: default flipflops=Infinity, and on a
 * 60 Hz display fps 60 sits ON its upper bound so onIncline fires at
 * steady state — the R20 flap; FlyCanvas' own comment: "the hitch IS the
 * flap"). ONE ladder, DPR rungs above tier rungs; a rung descended again
 * within latchWindowSec of having been ascended through latches its
 * ceiling for the session. Honors the fleet pin __flyGovPin === 'hold'
 * (boot DPR/tier frozen — harness determinism). enabled:false renders
 * today's <PerformanceMonitor> JSX byte-identically.
 */
export const PERF_GOVERNOR = {
  enabled: true,
  emaTauSec: 1.0, // frame-dt EMA time constant
  refreshSnap: [60, 90, 120, 144], // estimated display Hz snaps to these
  refreshFrames: 90, // post-grace frames sampled for the p95 refresh estimate
  // A frame longer than this is a STALL (tab blur, GC, a synchronous
  // finalize), not a hardware verdict: the sample is dropped and both dwell
  // timers reset. Sustained slowness presents as many mediocre frames.
  outlierDtSec: 0.5,
  downFrac: 0.85, // step down when EMA fps < downFrac * targetFps…
  downHoldSec: 1.5, // …sustained this long
  upFrac: 0.97, // step up when EMA fps > upFrac * targetFps…
  upHoldSecDpr: 8, // …sustained (DPR rung)
  upHoldSecTier: 30, // …sustained (tier rung)
  cooldownSecDpr: 5, // min gap between DPR steps
  cooldownSecTier: 20, // min gap between tier steps
  latchWindowSec: 120, // re-descent within this of an ascent latches the ceiling
  bootGraceSec: 5, // no sampling until __flyBoot 100% + this
  warpGraceSec: 3, // sampling suppressed after a warp / style flip
};

/**
 * R21 A — Effects/composer stability: memo(Effects) + pass list useMemo'd
 * on discrete inputs only; vendored FlyEffectComposer (postprocessing
 * 6.39.2 fork) that (i) disposes wrapper-constructed EffectPasses on
 * teardown (the library removePass never disposes — the R20 leak),
 * (ii) keys setSize on viewport.dpr and sizes from
 * gl.getDrawingBufferSize() (a DPR step today resizes the drawing buffer
 * but NOT the composer buffers — the stretched-frame glitch), (iii) diffs
 * the resolved pass list. enabled:false renders the library
 * EffectComposer exactly as today.
 */
export const FX_STABILITY = { enabled: true };

/**
 * R21 A — boot pre-warm. Today the repo contains ZERO
 * renderer.compileAsync calls; every material variant compiles on first
 * draw, mid-flight. Warm set = the world-bend registry FINAL variants
 * (+ sat-building bare/facade/night) + both Effects tier compositions,
 * compiled via gl.compileAsync during boot and RETAINED for the session
 * (three's WebGLPrograms refcounts — retention is what makes later
 * identical materials LINK instead of compile). Facade/night atlases
 * boot-built on idle (today: lazily mid-flight on first tier arm).
 *
 * R22: block OWNERSHIP transfers to B SETTLE (warm-set extension +
 * idle-rAF slicing of any post-reveal compile tail — see SETTLE_CALM
 * .prewarmSlice). Other agents do not edit this block this round.
 */
export const PREWARM = {
  enabled: true,
  maxMs: 3000, // hard boot-gate timeout; on expiry the warm continues async
  // Wait for scene.environment before compiling: three folds the scene
  // environment (envMapMode + envMapCubeUVHeight) into the program cache key
  // of every MeshStandardMaterial, so warming ahead of the HDRI mints
  // second programs for the terrain tiles and the whole traffic fleet
  // instead of seeding theirs. Capped — a failed HDRI must not skip the warm.
  envWaitMs: 4000,
  // Warm the selected post chain. The live composer prepares new programs
  // when the player or governor actually changes tier.
  warmEffectsAltTier: true,
  warmAtlases: true, // boot-build getFacadeAtlas(false/true) + initTexture
  // --- R22 (B SETTLE) additions ---------------------------------------------
  // warmExtra: the variants R21 left cold, every one of which first draws AFTER
  // the boot reveal and therefore compiles in front of the player — troika's
  // POI letter material (PoiLetters first draws ~t+2 s), drei <Clouds>, the
  // PrecipLayer ShaderMaterial, the player hull rim, the warp burst, and the
  // SHADOW DEPTH variants (a caster's depth material is a SECOND program that
  // three mints on the first shadow pass, not on the first colour draw).
  warmExtra: true,
  // SMAA ships two lookup textures decoded from base64 data URLs on an
  // HTMLImageElement — an async decode + upload that lands mid-flight the first
  // time an SMAA pass renders. Pre-decoding is not a compile, it is the same
  // class of first-draw stall.
  warmSmaaLuts: true,
  // The OTHER map style's whole chain. Measured OFF by default: a style flip is
  // a deliberate, rare, already-expensive action, and warming both styles
  // doubles the boot compile train on the machines least able to afford it.
  warmAltStyle: false,
};

/**
 * R21 B STREAMKEEPER — streaming-correctness fixes in the five engines.
 * bendMargin: bounding spheres grow by the world-bend vertical drop
 * ((ringAliveR + chunkHalfDiag)^2 * MAX_BEND_K * pad) so the frustum
 * culler stops dropping on-screen chunks (toy z10 ultra ring: the shader
 * moves verts ~89% of the sphere radius). retry: empty-reason TTLs
 * ('no-data' re-asks after noDataTtlSec; 'zero' = deterministic, never;
 * reason undefined = legacy sticky) + capped, jittered backoff for errors
 * (today: infinite 2 s hammer). healCap: per-key heal-evict attempts
 * (today: permanently-coarse sat-building chunks evict+rebuild 2/2s
 * FOREVER; toy has the same shape uncapped). parkVeg: AGL cull-off parks
 * veg chunks instead of chunks.clear() (the parcel-homes race replayed
 * every climb). waterInPlace: setWaterEnabled(true) backfills water onto
 * existing chunks instead of evicting the whole city ring.
 */
export const STREAM_KEEPER = {
  enabled: true,
  bendMargin: { enabled: true, pad: 1.15 },
  retry: {
    enabled: true,
    noDataTtlSec: 600, // 404/204 re-ask cadence (jittered)
    errorBaseSec: 2, // backoff = errorBaseSec * 2^attempts, capped…
    errorCapSec: 60,
    maxAttempts: 6, // …then demoted to the no-data TTL class
    fetchTimeoutMs: 15000, // AbortController on the worker fetch
    jitter: 0.2,
  },
  healCap: 3, // heal-evict attempts per chunk key (coarse included)
  parkVeg: true,
  waterInPlace: true,
  // evictM is 10000, not the charter's 10500: verify-skyline pins the AGL cull
  // with a FROZEN probe at 10,200 m ("skyline evicts past its own AGL cull" —
  // ready === 0 && ringOn === false), and 10500 would have moved a frozen
  // assertion. 9200 → 10000 is still 3.3× the R18 band, and BOTH ends stay
  // above SAT_SKYLINE.fade.endM (9000) so every re-stream happens while the
  // ring is fully faded out.
  skylineHysteresis: { evictM: 10000, rearmM: 9200, visReevalM: 150, visReevalSec: 1 },
  stagedRingShift: { stepM: 1000 }, // toy ultra full-ring shrink, per refresh
  lookahead: {
    leadSec: 2.5, // velocity-led ring centre: v̂ × speed × this…
    maxLeadFrac: 0.35, // …clamped to this fraction of the ring radius
    tauSec: 0.6, // velocity EMA time constant
    teleportM: 5000, // a single-frame move past this is a warp, not motion
    warpHoldSec: 3, // …and the lead is suppressed for this long after one
  },
  finalizeBudgetMs: 3, // per-frame budget for unbudgeted finalize loops
  waterBackfillBuilds: 2, // concurrent in-place water re-requests (S4)
};

/**
 * R21 C SURFACE — surface-layer calm. parcel: both-rings settle gate
 * (regK is a ratio of the building ring / veg ring which stream
 * INDEPENDENTLY — at boot bs.chunks===0 counted as settled and homes
 * carpeted mapped towns, vanishing 2 s later), EMA + deadband + 2-pass
 * delete confirm, bounded provisional grow-in. monument: per-name baked
 * placement state with rank/range hysteresis + min rebuild gap (today a
 * 1.5 m groundY bucket edge under DEM refinement re-merges the whole
 * 12-monument batch, each merge epoch-bumping all 9 archetype pools);
 * MonumentModels useFrame priority -1 so the suppression epoch is
 * consumed the SAME frame (kills the 1-frame marquee+archetype double
 * draw). uploads: addUpdateRange ranged uploads + cadence phase stagger
 * across the four pooled layers + static-skip. depthOffsetFix: author
 * polygonOffsetUnits sign-flipped under reversedDepthBuffer (three flips
 * only the FACTOR — authored (-2,-2) reaches GL as (+2,-2), slope- and
 * view-dependent tint dropout). duskCalm: intra-pair HDRI dips 0, env
 * refs seeded from the scene on satellite re-entry (no first-frame snap).
 */
export const SURFACE_CALM = {
  enabled: true,
  parcel: {
    minSettledFrac: 0.85, // building ring: (ready+empty)/chunks, chunks > 0
    vegSettledFrac: 0.75, // veg ring must also agree
    maxHoldSec: 8, // unsettled hold before provisional placement…
    growScale: 0.55, // …at this scale; confirmed to 1.0 when settled
    // regK IS FILTERED BY A ROLLING MINIMUM OVER DISTANCE, NOT BY AN EMA, and
    // the reason is measured. The plan asked for an EMA; at Lone Pine the
    // building ring heal-evicts (R21 P6, B's charter) and `queryColumns`
    // cycles 987 → 693 → 357 → 696 columns every couple of seconds, so the raw
    // regK flaps 0 ↔ 0.48 forever. An EMA of a flapping signal converges to
    // its MEAN — measured 0.20, i.e. 55 procedural homes standing over a town
    // Lone Pine already has, which breaks a frozen gate leg. But the quantity
    // is MONOTONE by construction: real buildings only ever arrive, so a LOWER
    // regK is always the better-informed reading and a higher one is only ever
    // lost evidence. The minimum is therefore the honest filter — and it is
    // scoped to a DISTANCE window (two buckets of relocateM) so that flying
    // into genuinely unmapped land still recovers, within one to two buckets
    // of travel, without any single eviction spike ever lifting it.
    relocateM: 1200, // rolling-min bucket length (half PARCEL_HOMES.rangeM)
    // THE COLLISION-INDEX TRUST GATE. regK divides by queryColumns, and a ring
    // that reports "resolved" can still be SMALL at boot — a few finished
    // chunks are (ready+empty)/chunks === 1 — so the index reads ~0 over a
    // mapped town and regK computes as if it were Melton. Real columns per
    // parcel anchor, measured on every certified scene: Powell 14.8 · Lone
    // Pine 14.3 · Blagnac 14.2 · Plain City 5.1 · Melton 2.6 (the least-mapped
    // suburb in the set still carries 1,170 columns inside the disc). 0.5 sits
    // 5x below the worst real scene, so it can only ever catch an index that
    // has not been built. Applied to the FIRST measurement at a locality only,
    // as a HOLD bounded by maxHoldSec — never as a suppression.
    minColsPerAnchor: 0.5,
    regKDeadband: 0.15, // |ΔregK| below this: no re-place (kills the ±1-house shimmer)
    confirmPasses: 2, // consecutive settled passes before carpet DELETION
  },
  monument: {
    minRebuildSec: 5, // min gap between marquee re-merges (style flip exempt)
    groundDeltaM: 1.5, // |Δ| vs the monument's OWN baked groundY (not a bucket)
    exitRangeMul: 1.06, // placed monument leaves at rangeM * this
    rankHysteresis: 2, // incumbent survives until rank > maxPlaced + this
  },
  // ranges: ranged (addUpdateRange) instead of whole-buffer uploads.
  // stagger: one-time phase nudge applied AFTER each layer's first pass, in
  //   units of the shared 2 s cadence, indexed by frame-loop priority order
  //   (canopy -45, tint -44, house lights -43, parcel homes -42). The first
  //   pass of every layer stays immediate, so nothing appears later than it
  //   does today; only the steady-state phases separate.
  // staticSkipM: below this movement, a pass whose consumed engine stats and
  //   altitude fade are unchanged writes NOTHING (no matrices, no needsUpdate).
  uploads: { ranges: true, stagger: [0, 0.25, 0.5, 0.75], staticSkipM: 10 },
  depthOffsetFix: true,
  // intraPairDip: dip scale for a blend step WITHIN one HDRI pair (0 = none).
  // seedFromScene: the damped env/bg intensity refs start from what is
  //   actually on the scene at (re)mount instead of null, which snapped the
  //   first frame straight onto the target. seedSnapDelta bounds that: a seed
  //   further than this from the first frame's target belongs to another
  //   style entirely (toy leaves the three defaults of 1.0 behind), and
  //   ramping across it would trade one wrong frame for three wrong seconds —
  //   so a far seed still snaps, exactly as R20 did.
  duskCalm: { intraPairDip: 0, seedFromScene: true, seedSnapDelta: 0.25 },
};

/**
 * R21 D PIPELINE — worker-side coverage determinism + the shared tile
 * cache. REASON-CODE CONTRACT (consumed by B's engines): empty results
 * become { empty:true, v:WORKER_PROTOCOL, reason } with reason
 * 'no-data' (upstream 404/204) | 'zero' (tile parsed, nothing admitted:
 * caps, locks, no matching layers — deterministic). Typed fetch errors
 * throw Error('http-<code>'). B treats reason === undefined as legacy
 * (today's sticky behavior) so B-with-flag-on works before D merges.
 * hatchRamp replaces the R20 all-or-nothing skyline lock
 * (minCountPerTile 40: a 39-candidate tile rendered NOTHING, its
 * 41-candidate neighbor everything): keepN = 0 at n<=lockLo,
 * round(n*(n-lockLo)/(rampHi-lockLo)) between, n at n>=rampHi — Owens'
 * busiest tile measures 15 <= lockLo 24, so Owens stays empty BY
 * CONSTRUCTION. skylineShuffle ports the buildSatBuildings R20
 * selection (top-N by volume + FNV-1a hash order fill) to
 * buildSatSkyline, whose caps bind post-per-poly-explosion and are
 * today consumed in spatially-clustered raw MVT order (one corner of a
 * tile renders). diagMetaDefaultOff: the vegMeta telemetry (a full
 * SECOND parse + classifyRingsSat over every building feature per
 * sat-veg tile) becomes opt-in via api.setDiag(true) — production
 * default OFF. cache: Cache API inside the workers (same-origin
 * `caches` is shared across all five), PERSISTENT across sessions (user
 * decision 2026-08-06), versioned name, 404-markers TTL'd, every op
 * try/catch — cache failure degrades to plain fetch.
 */
export const TILE_PIPELINE = {
  enabled: true,
  emptyReasons: true,
  hatchRamp: { lockLo: 24, rampHi: 64 },
  // anchorCount: top-N by volume always survive (the real towers).
  // skipDegenerate: a hash-ordered fill draws uniformly from a population that
  // is mostly TINY at a dense core, and a tiny ring simplifies below 3 points
  // and renders nothing — measured, unfiltered, on the Manhattan 3x3: 300
  // polygons selected per capped tile, ~193 renderable, far skyline 2,207 →
  // 1,787 blocks. Testing renderability before spending a cap slot restores it.
  skylineShuffle: { anchorCount: 60, skipDegenerate: true },
  diagMetaDefaultOff: true,
  maxConcurrentFetches: 6, // per-worker fetch semaphore
  // AbortController budget for ONE tile request. The R20 fetch was naked: a
  // stalled connection held its engine's in-flight slot until the browser gave
  // up (minutes), which is a permanent hole in the world with no error to
  // retry on. 12 s is ~8x the measured p95 tile latency on a cold cache, so it
  // only ever fires on a genuinely dead request. A timeout surfaces as the
  // typed `Error('http-timeout')`, i.e. RETRYABLE — never as an empty tile.
  fetchTimeoutMs: 12000,
  cache: { enabled: true, name: 'fly-tiles-v1', maxEntries: 4000, noDataTtlSec: 600 },
};

// ---------------------------------------------------------------------------
// ROUND 24 "SMOOTH WORLD" — pre-seeded owner blocks (W0 scaffolding, Fable).
// Every block ships `enabled:false` and is byte-identity when off. Owners
// fill in their own knobs; nobody edits another owner's block (the R18–R21
// idiom that has produced zero constants conflicts four rounds running).
// Plan: FLY_ROUND24_PLAN.md §3. Evidence: scripts/r24-recon.md (ids in
// each comment are that ledger's pain-point ids).
// ---------------------------------------------------------------------------

// ----- A PACE — frame loop, terrain pipeline (vendored three-tile), pacing ---
/** A: vendored three-tile patches, each its own switch (recon T1–T5, FL-02/03, A2). */
export const TERRA_PACE = {
  // R24 CLOSE (A PACE): SHIPPED ON. The six ON switches below are the ones with
  // a measured before/after in scripts/r24-a-pace.md; the six OFF ones each
  // carry the reason they are off, and NONE of them is off merely by omission.
  enabled: true,
  skirtFast: true, // O(V) boundary scan replaces the allocate-and-sort edge finder (output-identical)
  timerFix: true, // Timer.reset zeroes _elapsed so updateInterval actually gates the quadtree walk
  mergeHysteresis: true, // merge only when ratio > threshold*hysteresis, in-frustum formula both ways
  keepResident: true, // never merge on frustum exit alone; residency bounded by a byte LRU
  // Build the identical LERC skirt alongside DEM decoding. Non-manifold
  // inputs and terrain providers without a geometry worker use skirtFast.
  skirtWorker: true,
  // --- OFF, each for a stated reason ---------------------------------------
  // BUILT (TerrainEngine._armBendSpheres). Inflating the tile bounding sphere
  // fixes the bend-blind cull but necessarily SUBMITS far tiles that are culled
  // today — a draw-count change against Owens <= 261 / sat <= 375. Needs one
  // real-hardware run at the canonical poses.
  bendSphere: false,
  // NOT IMPLEMENTED this round. These four are W0 scaffolding switches that no
  // patch reads: turning any of them on changes NOTHING. Left in place so the
  // pain-point ids keep a home (T5, T4a, FL-03), and named here so a future
  // reader does not flip one and wait for an effect.
  parallelLoad: false, // T5 — imagery and DEM fetched concurrently per tile
  imageBitmap: false, // T5 — fetch + createImageBitmap decode off the main thread
  preUpload: false, // T4a — renderer.initTexture before the LOD swap frame
  lodOutsideRender: false, // FL-03 — map.autoUpdate=false; the walk from a scheduled useFrame
  // recon T3, second half — MEASURED by E CERT on the R24 fixture: upstream
  // freezes the WHOLE quadtree walk while `downloadingThreads + 4 >=
  // maxThreads` (six loads of ten), so a busy queue pins the tree at whatever
  // depth it reached — dl 9/10, maxZ stuck at 6, ground samples answering
  // 193 m where the true elevation is 276 m, and every building drape
  // restarting because tileZ 6 is below SAT_BUILDINGS.demZ. The fix keeps the
  // walk running and withholds only the LOAD STARTS, per tile.
  walkWhileSaturated: true,
  // recon T3, allocation half. `Tile.BBox` allocates a Box3 + two Vector3s per
  // tile per visit; the box only moves on a floating-origin rebase or when the
  // tile's own max height changes. Ships WITH walkWhileSaturated, which
  // roughly doubles the visits (MEASURED: 36 -> 233 nodes per walk on the
  // serpentine fixture).
  bboxCache: true,
  // mergeHysteresis: merge only past threshold x this. Upstream uses the SAME
  // threshold both ways, so a tile sitting at the boundary flips
  // refine<->merge and discards four downloads per cycle (recon T1).
  mergeHysteresisK: 1.6,
  // keepResident's byte bound. The residency budget itself is the long-dead
  // TILES.lruBudgetBytes (140 MB, zero consumers at 3592656) — wired by
  // lib/fly/tile-residency.js. These are only its cadence and its per-pass
  // collapse cap: a pass elects at most `maxCollapsePerPass` farthest
  // subtrees and marks them collapsible for `collapseHoldMs`, so a budget
  // that comes back under does not keep collapsing.
  // MEASURED (scripts/verify-terra-residency.mjs H): a fixed 4-subtree brake at
  // 2 Hz cannot keep up with a streaming serpentine — the resident peak still
  // grew. The pass now elects enough OUT-OF-FRUSTUM subtrees to cover the
  // overshoot (in-frustum collapses are undone by the next walk), capped per
  // pass so one pass can never stall a frame.
  // `maxResidentTiles` is the SECOND eviction trigger, and the one that binds.
  // TILES.lruBudgetBytes (140 MB) is the first, and pass 2b proved a byte
  // budget alone is not a bound: on ONE fixed Owens pose the retained set grew
  // with sweep DURATION — 62 -> 103 resident tiles and draws 152 -> 279 between
  // a 45 s and a 600 s sweep with identical flags — at 113.7 MB, i.e. under
  // budget the whole time, so nothing was ever elected. A budget a session
  // cannot reach is not a budget. Tiles are also what cost DRAW CALLS, and draw
  // calls are the frozen ceiling, so the count is the honest second unit.
  //
  // The value must clear one full 360-degree yaw's working set, or the round's
  // headline (zero refetches on yaw) dies to its own memory brake. MEASURED in
  // scripts/verify-terra-residency.mjs: a 720-frame yaw settles at the number
  // recorded there, and the gate asserts BOTH that the set stays bounded and
  // that refetches stay 0 at this cap.
  residency: {
    passIntervalMs: 250,
    collapseHoldMs: 2000,
    maxCollapsePerPass: 32,
    // The FLOOR. Sized against a 240-frame synthetic yaw, whose working set
    // saturates at 190 — which is why it is a floor and not the cap.
    maxResidentTiles: 260,
    // The cap that actually binds: this many resident tiles per DRAWN tile.
    // The retained set is a full revolution's worth of the visible set, so a
    // multiple of the drawn count tracks it at any altitude, on any venue and
    // at any sweep length, where a constant measured on one path cannot — the
    // re-take's 650-frame revolution at z17 exceeded 260 and cost 47 merges
    // and 47 parent refetches, all of them off-screen (replacedOnScreen held
    // at 0, so the user-visible contract never broke — the cost was bandwidth,
    // not a swap the player could see).
    //
    // MEASURED resident/drawn across three paths and two sweep lengths, because
    // the yaw case alone would have under-sized it again:
    //   yaw 240f 3.96 · yaw 650f 4.87 · bob 240f 9.20 · bob 650f 5.75
    //   serpentine 240f 5.34 · serpentine 650f 4.94
    // The worst is the vertical bob at 9.20 — a steep look-down draws few tiles
    // while the retained set spans altitudes — so the ratio must be sized on
    // THAT, not on the yaw the round happens to be about. 14 is ~1.5x margin
    // over the worst measured.
    //
    // TILES.lruBudgetBytes (140 MB) is still the hard memory stop underneath,
    // and after this change it is the trigger that actually guards memory —
    // which is right, because bytes are the real resource and a tile count is
    // only ever a proxy for them. The division of labour: the count cap stops
    // a pathological count at a BOUNDED view, the byte budget stops real
    // memory growth (a serpentine measured 283 -> 316 resident from 240 to 650
    // frames — translation genuinely grows the set, and only bytes can bound
    // that). Pass 2b measured 113.7 MB at Owens, under budget, so lifting the
    // count trigger spends no memory the byte rule was going to refuse.
    maxResidentPerVisible: 14,
  },
  // T14, OFF pending a draw measurement. Three culls tile meshes on their
  // UNBENT bounding sphere while the shader drops each vertex by d^2*k. With
  // k = 1/(2*100000) the drop VARIES across one tile by ~2*d*k*r, i.e. ~30% of
  // the tile radius at 30 km and ~120% at the 120 km fade end, so a far
  // resident tile whose bent vertices are on screen can be culled. Inflating
  // the sphere fixes that — and SUBMITS far tiles that are culled today,
  // which is a draw-count change against frozen ceilings (Owens <= 261,
  // sat <= 375). It therefore ships OFF until it is measured at the canonical
  // poses on E's fixture. keepResident makes it MORE relevant (more far tiles
  // stay resident) but not more dangerous: a merged parent has a bigger
  // sphere and is culled LESS often, so today's coarse field hides the defect
  // rather than avoiding it.
  bendSphere: false,
  bendSpherePad: 1.15, // matches STREAM_KEEPER.bendMargin.pad
  // R24 A — the DRAW half of keepResident (recon T1). Retention must not cost
  // draw calls: a tile out of frustum keeps its model and its place in the tree
  // (nothing disposed, nothing re-downloaded) but its model is parked
  // invisible, so three skips the whole subtree. Pass 2b measured the retained
  // set growing with sweep DURATION on one fixed pose — Owens draws 185 after a
  // 45 s sweep and 279 after 600 s with identical flags — which is residency
  // charging rent in draw calls forever.
  parkOffscreen: true,
  // lodOutsideRender: how often the scheduled walk runs (ms). Upstream's own
  // TileMap.updateInterval is 50 and is INERT (the Timer bug, recon T3).
  lodIntervalMs: 50,
};
/**
 * A: apply a governor DPR step INSIDE the frame that draws it (recon FL-05, A3).
 * valveMs is the safety valve: if the -99 rig has not run within this long
 * (hidden tab, canvas unmounted between the park and the next frame) the value
 * is applied the legacy R21 way so the governor is never stranded on a rung it
 * believes it applied.
 */
export const STEP_SAFE = { enabled: true, valveMs: 1000, framePriority: -99, maxDeferMs: 1000 }; // R24 CLOSE: SHIPPED ON
/** A: fixed-timestep flight/camera sim + interpolated render pose (recon FL-04). */
// R24 CLOSE (A PACE): SHIPPED OFF, and not because it is unfinished on its own
// terms — the accumulator and the interpolated pose are built and proven
// (verify-frame-step 10/10, including the substep-boundary identity). The
// CONSUMER OPT-IN is what did not land: PlayerPlane, the chase camera, Contrail
// and PlayerGroundShadow still read `flight.pos`, and pointing them at
// `renderPos` is the half that can move a harness pose. It cannot be certified
// in the R24 venue, because the fleet pins its poses THROUGH `flight.pos`. See
// scripts/r24-a-pace.md §8c for the four call sites and the certification list.
// Turning this on today changes the SIM integration without any consumer
// reading the smoother pose — all of the risk, none of the benefit.
export const FRAME_STEP = { enabled: false, hz: 120, maxSubsteps: 4 };
/**
 * A: HUD LabelCanvas drawn from the GL frame, not its own rAF (recon FL-01).
 *
 * rAF callbacks run in REGISTRATION order and both loops re-register as their
 * first statement, so whichever registered first at boot stays first forever.
 * LabelCanvas mounts before the GL canvas does (FlyMode renders it
 * unconditionally; FlyCanvas waits on geolocation), so every frame the overlay
 * projects tracks through the camera matrices computed by the PREVIOUS
 * renderer.render — a consistent picture of frame N-1 composited over GL frame
 * N. At 60 fps and ~60 deg/s of yaw that is ~1 deg, about 30 px on a 1920-wide
 * canvas: labels, the lock reticle and the hover ring visibly slide off their
 * planes in every turn, which is one of the things "tearing" can mean.
 *
 * framePriority: the two FL-06 companions — CloudField's useFrame gets an
 * explicit negative priority so it runs BEFORE drei's default-0 child (which
 * decomposes each puff's matrixWorld), and `camera.updateMatrixWorld()` runs
 * unconditionally at the end of the -50 block so every priority-0 reader sees
 * THIS frame's camera rather than only the satellite+high+aerial branch.
 */
export const HUD_SYNC = { enabled: true, framePriority: true }; // R24 CLOSE: SHIPPED ON
/**
 * A: wall-clock finalize brake on every engine incl. the first chunk; veg
 * commit cap (recon WB-3, A9).
 *
 * budgetMs is SHARED across all four chunk engines and counted from the start
 * of the frame, not from each engine's own entry — today each engine may spend
 * its own allowance in the same frame and none of them can see the others.
 * longFrameMs is rule 1: if the PREVIOUS frame took longer than this, no
 * engine finalizes anything this frame. A frame that is already late is the
 * worst moment to add a multi-megabyte upload, and "always let the first one
 * through" (the toy engine's `done > 0 &&` guard) is how a hitch train
 * sustains itself. vegPerFrame caps SatVegEngine._commitPending, which today
 * flips EVERY finished chunk ready on one tick (recon A9) while every other
 * engine budgets its finalize.
 *
 * spikeK / maxRefuseFrames — ADDED AFTER THE FLIP, and the reason is a real
 * defect, not a tune. As first shipped, rule 1 compared the previous frame to
 * a FIXED 24 ms, which is a test for a LEVEL, not for a spike. On any machine
 * running steadily below ~41 fps every frame is "long", so rule 1 refused the
 * first finalize of every frame FOREVER and no chunk ever landed — buildings
 * simply never appear. 30 fps is a 33 ms frame; 20 fps is 50 ms. Those are
 * laptops and integrated GPUs: exactly the machines that report the symptoms
 * this round exists to fix. The build container (300-1000 ms frames) only made
 * it total and therefore visible.
 *
 *   spikeK: refuse only when the frame ALSO exceeds this multiple of a running
 *     EMA of recent frame times. A 40 ms hitch amid 16 ms frames is a spike and
 *     is refused; a steady 33 ms machine never is, because its own baseline is
 *     33 ms. This is what makes rule 1 a hitch guard instead of a slow-machine
 *     embargo — and on a steady 1 fps venue it is a no-op BY CONSTRUCTION,
 *     which is the proof that the fix belongs to the product and not to a
 *     harness seam.
 *   maxRefuseFrames: the hard starvation cap. Even a genuine hitch TRAIN may
 *     not defer more than this many consecutive frames; the next one is
 *     admitted whatever the EMA says. No streaming rule may be able to stall
 *     the world indefinitely, however good its reason on any single frame.
 */
export const FINALIZE_PACE = {
  enabled: true, // R24 CLOSE: SHIPPED ON
  budgetMs: 3,
  maxPerFrame: 2, // shared across producers, including deferred first-draw uploads
  longFrameMs: 24, // ~1.5 frames at 60 Hz
  // A frame must beat BOTH longFrameMs and this multiple of the running EMA to
  // count as a spike. 2 is deliberately generous: rule 1 is an optimisation,
  // and the cost of missing a hitch is one late upload, while the cost of a
  // false positive is a world that never streams in.
  spikeK: 2,
  // Never defer more than three consecutive frames, then admit one regardless.
  maxRefuseFrames: 3,
  vegPerFrame: 1,
};
/**
 * A: sub-native DPR rungs so a DPR-1 display has render-scale steps before a
 * tier step (recon A4), a governor target that follows the display's own
 * refresh (recon FL-04), and a long-frame term so STUTTER can step the ladder
 * (recon FL-13).
 *
 * dprMin/subStep are the GOVERNOR's floor and step BELOW native — CANVAS.dprMin
 * is untouched, because that is the canvas's own boot arithmetic. At the
 * shipped values a devicePixelRatio-1 display gains two render-scale rungs
 * (0.875, 0.75) in front of the first tier rung, which is the one that rebuilds
 * the post chain and unmounts the high-tier layers.
 *
 * longFrameFrac: step down when more than this fraction of frames in a window
 * exceed longFrameK / targetFps. It is a FRACTION over a window, so one hitch
 * can never trigger it; it exists because the EMA drops outliers by design and
 * is therefore blind to exactly the pattern users call "not smooth".
 */
export const LADDER_FIX = {
  enabled: true, // R24 CLOSE: SHIPPED ON
  dprMin: 0.75,
  subStep: 0.125,
  // Plan §0 ruling 6 ("Governor targets native refresh"). NOTE, because it is
  // the one flipped value with no measurement behind it: on a 60 Hz display
  // this is an EXACT no-op (min(60, 60) === 60), so it changes nothing on the
  // machine the round assumed. On 120/144 Hz it raises the target and the
  // governor steps down more readily — and recon FL-04's own question to the
  // user ("native refresh, or is a 60 Hz cap preferred?") is still unanswered.
  nativeRefresh: true,
  longFrameFrac: 0.08,
  longFrameK: 1.5,
  longFrameWindow: 240,
};
/**
 * A: floating-origin rebase — drop the dead store bump, targeted matrix update,
 * quantised anchor (recon FL-09, T12).
 *
 * quantM: the anchor is snapped to a multiple of this. The low-AGL micro-detail
 * noise is hashed on REBASED world metres (world-bend.js: `vWorldXZ =
 * modelMatrix * position`, and modelMatrix carries −anchor), so an arbitrary
 * anchor shifts every fragment's noise input and the whole near-field grain
 * re-phases in one frame, every 10 km of travel. 704 m = HILLSHADE.micro.scaleM
 * (5.5) × 128 keeps the field continuous with no shader change and no new
 * uniform — C LIGHT declined a `uMicroAnchor` uniform and this is the route
 * that needs neither. The cost is that the anchor can sit up to 704 m from the
 * aircraft instead of exactly on it; nothing reads the anchor as "the player's
 * position" (terrain-engine's conversions are pure `_anchor` arithmetic), so a
 * quantised anchor is simply a different — and stable — origin.
 */
export const REBASE_CALM = { enabled: true, quantM: 704 }; // R24 CLOSE: SHIPPED ON

// ----- B WORLD — chunk pipeline, births/evicts, recompile storms ------------
/**
 * B: zero-area triangle filter at drape finalize, engine-side, no worker
 * change (recon WB-1, A1/A1b). THE ROUND'S HEADLINE FIX — the one-frame
 * near-full-screen pale flash. `@mapbox/vector-tile` closes every polygon ring
 * with a clone of its first point and every wall extruder walks the ring as if
 * it were OPEN, so the wrap-around edge emits two exactly-degenerate triangles
 * per ring AND per hole, on DoubleSide materials, under a per-vertex float32
 * bend. Measured on the R24 node fixture (scripts/r24-b-worker-proof.js):
 * 14.2% of a dense sat-building chunk's triangles, 100% of the coincident
 * kind; the skyline is clean (simplifyRing already drops the clone — A1b).
 *
 * minArea2 0 = EXACTLY-degenerate only. The archived R22.1 census found the
 * 0 < area² < 1e-6 bucket empty everywhere, so 0 removes the whole measured
 * population and can never touch a real triangle. Raising it is a taste
 * decision with a real risk of eating thin geometry — don't, without a census.
 *
 * Shading-neutral by construction (a degenerate's face normal is (0,0,0)), so
 * the filter runs BEFORE computeVertexNormals. Runtime pin
 * `window.__flyFlashPin = 'off'` disables it for the rest of the session
 * without a reload — that is how a harness measures RED and GREEN in ONE page.
 * One-line revert: enabled:false (index buffers are then passed through by
 * reference, byte-identical).
 */
// SHIPPED ON (R24 close). Certified at the SATELLITE BUILDING site — E's RED
// legs measured Powell 8.28% (2,616 of 31,576 tris) and Manhattan 13.98% worst
// chunk (5,820 of 42,364), all coincident-vertex, going to 0. The SKYLINE site
// is insurance only: simplifyRing already drops the closing clone there, so
// there is nothing for the filter to remove (scripts/r24-b-world.md §15.1).
// The TOY site is wired and proven at node level (14.84% → 0) but was NOT
// exercised by a browser leg this round — no toy chunk is resident in
// satellite, which is where both certification poses run.
// `window.__flyFlashPin = 'off'` remains the same-session RED leg.
export const FLASH_GUARD = { enabled: true, minArea2: 0, dropDegenerateTris: true, cloudNearFade: false };
/**
 * B: worker ring dedupe (drop the loadGeometry closing clone) — flag-off
 * byte-identical bundles (recon WB-1, A1b). FLASH_GUARD removes the degenerate
 * triangles on the main thread, which is the correctness fix and moves no
 * bundle bytes; this is the SOURCE fix, so they are never built, transferred or
 * draped either. Measured on the node fixture: sat-building verts −15.3%, toy
 * verts −15.7%, degenerate 0 at the source.
 *
 * IT ALSO FIXES A1b's SKYLINE DEFECT FOR FREE, and that is not a side effect —
 * it is the same bug. `simplifyRing` walks the ring cyclically and drops any
 * point whose two edges are collinear; for the closing clone `bc` is (0,0) and
 * for ring[0] `ab` is (0,0), so BOTH go and every z14 block-mass ring silently
 * loses its genuine first corner. With the clone gone ring[0] survives on its
 * own merits, with no change to simplifyRing at all. Measured: skyline verts
 * +33% on the fixture (a 4-corner footprint stops rendering as 3).
 *
 * BUNDLE BYTES MOVE, so verify-neon-cover's five frozen R18 hashes and
 * verify-seam's determinism hashes are re-baseline candidates under a
 * controlled A/B with a FIXTURE column — the flag-off/flag-on pair and the
 * kept-count identity are in scripts/r24-b-world.md §7. Cache API stores RAW
 * tile bytes, so nothing needs invalidating.
 *
 * minEdgeTile: a wall edge shorter than this (tile units at extent 4096 — 1e-3
 * is ~0.15 mm on a z14 tile) is skipped at the extruders. Dedupe already
 * removes the exact duplicates; this catches the clip-intersection case where
 * two points land a few float ulps apart, which is the SLIVER half of the
 * WB-1 hypothesis rather than the coincident half.
 */
// SHIPPED OFF (R24 close), BUILT AND MEASURED. It moves WORKER_PROTOCOL and
// verify-skyline's frozen numbers, and — measured on E's live-winding tiles —
// it moves ROOF-FORM DISPATCH, because restoring ring[0] changes each
// footprint's corner count and the roof bands test for an exact 4-corner ring
// (§7.2b: Powell toy +17.4%). FLASH_GUARD already removes the whole degenerate
// population from the GPU with zero bundle bytes moved, which is the cheap 95%
// of the win. The other half of this flag — the SKYLINE'S LOST FIRST CORNER,
// a genuinely different bug that no gate measures (§15.1) — is the reason to
// come back to it: next round, under the roof re-certification it needs.
export const RING_DEDUPE = { enabled: false, minEdgeTile: 1e-3 };
/**
 * B: per-mesh birth ramp + deferred fade-out on every streamed chunk (recon
 * WB-2, A6) — the user's "buildings appearing and disappearing" in its most
 * common form. No streamed chunk has a birth or death transition today: every
 * engine's finalize adds the finished Mesh the frame it completes and `_evict`
 * removes+disposes it the frame the desired set changes, so a city block web
 * appears fully opaque at the ring edge IN VIEW and vanishes behind. The only
 * dissolve that exists is ALTITUDE-keyed, driven by ONE module-shared uniform
 * (`uSatBldgFade`), which by construction cannot express a per-mesh ramp.
 *
 * A fading chunk therefore wears a POOLED TWIN of its engine's shared material
 * carrying its OWN fade uniform (three re-uploads a material's uniforms only
 * when the MATERIAL changes between draws). Same constructor parameters, same
 * map/emissiveMap state, same customProgramCacheKey ⇒ three's program cache
 * returns the SAME program and refcounts it: ZERO new cache keys and ZERO
 * compiles, which is `programs.length`-flat and E's proof obligation.
 * Steady state is ONE shared material per engine exactly as today — a mesh
 * wears a twin only while it is ramping.
 *
 * births NEVER change a count: a fading-in chunk is `ready` from the frame it
 * finalizes, so verify-sat-buildings / verify-roof-variety / verify-skyline
 * see exactly what they see today, and only pixels move for ~0.4 s.
 *
 * maxDying is the only knob that can add DRAWS (an evicted mesh keeps drawing
 * while it dims). It is deliberately small, and an empty scene has nothing to
 * fade — OWENS TAKES EXACTLY 0 EXTRA DRAWS BY CONSTRUCTION. A warp, a tier arm
 * (a twin's program key follows USE_MAP / USE_EMISSIVEMAP), a style flip and
 * dispose() all land every ramp immediately: a cut is never a crossfade.
 *
 * Runtime pin `window.__flyFadePin = 'off'` for a same-session RED leg.
 * DELIBERATELY NOT APPLIED TO sat-roads: verify-sat-night's frozen gate
 * asserts ONE material instance carries every road mesh and that
 * meshes === ready === visible, and turning that into a load-decided coin is
 * the exact R21 anti-pattern. See scripts/r24-b-world.md §3.
 */
export const CHUNK_FADE = {
  // SHIPPED ON (R24 close): single-frame pops 92 → 2 on a 2,700-frame headless
  // serpentine, and BOTH residuals are `fadeBudgetMiss` — i.e. attributable to
  // a spent budget, the documented degradation, not an unexplained remainder.
  enabled: true,
  birthSec: 0.4,
  evictSec: 0.3,
  maxConcurrent: 8, // simultaneous BIRTHS (twin materials only — no new draws)
  maxDying: 4, // simultaneous fade-OUTS — the only term that adds draws
  // Parcel homes: the provisional→confirmed grow was a DISCRETE step (R22's
  // RED: 1,874 Melton homes in one 100 ms sample at 100% of settled scale).
  // Eased in place by a uniform-scale matrix ratio — zero keys, zero draws,
  // and the buffer is only walked while an ease is actually running.
  parcelGrowSec: 0.6,
  // R24 B (W3) — THE FRAME-COUNT FLOOR. The ramps above are in SECONDS, which
  // is right on a machine that renders in milliseconds and useless on one that
  // does not: at the cloud venue's measured 2.84 s/frame a 0.3 s eviction ramp
  // begins and ends between two samples, so a fade that is genuinely running
  // is indistinguishable from no fade at all — and, worse, a HITCH on a real
  // machine does the same thing for one frame, which is exactly the moment a
  // pop is most visible. So progress is
  //     min(elapsed / sec, framesSince / minFrames)
  // and a ramp always spans at least `minFrames` frames however long they are.
  //
  // IT CHANGES NOTHING ON A NORMAL MACHINE, by construction: at 60 Hz the
  // 0.3 s eviction ramp is 18 frames and the 0.4 s birth ramp is 24, both far
  // above 4, so `elapsed / sec` is the smaller term and governs alone. The
  // floor only binds when a frame is longer than sec/minFrames (75 ms here) —
  // i.e. only when the seconds term would have skipped the fade.
  //
  // WHY 4 AND NOT 3. A BIRTH starts at presence 0, so it is already partial on
  // its first frame and N frames give N partial samples. A DEATH starts at
  // full presence by definition, so N frames give only N-1 partial samples.
  // Three partial samples on BOTH ramps therefore needs 4, and the death case
  // is the one an observer has to catch.
  minFrames: 4,
};
/**
 * B: heal = re-drape in place, never evict+refetch (recon WB-8, T8).
 *
 * THE BLINK. When a finer DEM tile lands under a streamed sat-building chunk,
 * the heal loop calls `_evict` and re-queues the tile — so the chunk is GONE
 * for the whole worker roundtrip + drape + finalize latency. R21 bounded how
 * MANY times that can happen per key (healCap 3); it never stopped a single
 * heal from being a HOLE. Each one also takes the chunk's collision columns and
 * house anchors with it, which is what replays the R21 parcel-home placement
 * race on every DEM refinement.
 *
 * With the per-run drape record retained at finalize (one entry per BUILDING:
 * its local anchor, its vertex span and the ground it was draped on), a heal
 * re-samples the DEM per building on the SAME budget as the first drape and
 * patches the RESIDENT position buffer with a RANGED upload — plus the
 * collision-column tops and the porch-light anchors, each by the same delta.
 * No refetch, no hole, no re-place, no worker traffic.
 *
 * minDeltaM: a run whose ground moved less than this is left alone (a ranged
 * upload over a metre of noise is pure churn). budgetMs is its OWN slice, kept
 * below SAT_BUILDINGS.drapeBudgetMs so a heal can never cost more than the
 * arrival it replaces. maxConcurrent bounds the sampling work per frame.
 *
 * Scope this round: the SATELLITE BUILDING ring only — the user's symptom, and
 * the only engine whose drape is per-anchor (roads and toy drape on bilinear
 * grids, which need a different patch and are documented as follow-ups in
 * scripts/r24-b-world.md §4).
 */
export const HEAL_IN_PLACE = {
  // SHIPPED ON (R24 close): heals 16 (0 patched in place) → 21 (21 patched in
  // place) on the same serpentine, with evictions falling 40 → 24 because a
  // heal is no longer an eviction at all.
  enabled: true,
  budgetMs: 0.6,
  minDeltaM: 0.25,
  maxConcurrent: 2,
  // R24 B (W3) — THE SAME LESSON AS CHUNK_FADE.minFrames. `budgetMs` is a
  // per-FRAME time budget, i.e. a frame-rate-dependent THROUGHPUT: at 60 Hz it
  // is 36 ms of sampling per second, at the venue's 0.35 fps it is 0.2 ms per
  // second. A job that cannot finish before its chunk is evicted under it never
  // finishes at all, and with maxConcurrent 2 those stalled slots then starve
  // every later heal into `healsQueueFull` — the exact shape the re-take
  // measured (heals 9 = queueFull 4 + aborted 4 + coalesced 1, in-place 0).
  // This floor guarantees FORWARD PROGRESS per frame however long the frame is;
  // at 60 Hz the ms budget is reached first and governs alone, so a normal
  // machine is unchanged.
  minRunsPerFrame: 64,
};
/**
 * B: constant PMREM height across sky buckets + two-state prewarm + re-warm on
 * a late HDRI (recon WB-4, A5, FL-10).
 *
 * THE RECOMPILE STORM. three folds `envMapCubeUVHeight` into the program cache
 * key of EVERY MeshStandard/Lambert/Phong material, and PMREMGenerator sizes
 * its output from `texture.image.width / 4`. The day sky ships as a 2k file,
 * the three twilight files are 1k and the blend scratch is 1k-class — so the
 * FIRST dusk blend step re-keys every lit material in the scene (tiles,
 * buildings, canopy, homes, traffic) and dawn's return to the raw day file
 * re-keys them all back. A multi-hundred-millisecond compile stall, landing
 * exactly when frames are already slow, that no harness can see because
 * `prewarm` runs once per session and the fleet pins the other half
 * (SAT_SHADOWS) off.
 *
 * equirectWidth is THE DAY FILE'S WIDTH on purpose: the day endpoint then
 * bypasses the resize entirely and noon stays bit-identical BY CONSTRUCTION.
 * Only the twilight endpoints are upsampled (through the existing blend pass
 * at mix 0 — no new shader, no new render path). The alternative, shipping the
 * day sky at 1k, is cheaper per bake and moves every certified NOON pixel;
 * this direction costs ~4x the bake area at twilight instead, which is work
 * FL-10 wants sliced off the frame loop anyway. Twilight pixels DO shift
 * slightly (an upsample before the PMREM blur), so verify-dusk /
 * verify-sat-night need a fixture A/B at the twilight poses before this flips
 * ON — a re-baseline CANDIDATE, not a taken one.
 *
 * warmBothShadowStates: the satellite shadow rig is gated on tier 'high', so a
 * governor step flips `shadows.length` 1↔0 and re-keys every lit material a
 * second way. The warm therefore seeds BOTH keys — but NOT by flipping the live
 * light. That obvious version is wrong twice over (adversarial review of r24/b,
 * two independent verifiers): it sat inside the boot gate, where it could
 * extend the reveal up to PREWARM.maxMs against a FROZEN rule; and
 * `frameloop="always"` keeps rendering across the awaited compile, so
 * production frames in that window re-key every lit material on
 * `shadowMapEnabled` and render a shadow pass at tiers that have none — and
 * with a slow HDRI (envWaitMs 4000 > maxMs 3000) that window can land AFTER
 * the reveal, where the user SEES shadows snap. The live scene is never
 * touched: the second pass compiles against a STAND-IN target holding CLONES
 * of the live lights with castShadow inverted, carrying the live `environment`
 * and `fog` (both are in three's program key — a stand-in missing either would
 * mint a THIRD program instead of the shadow twin), and it runs AFTER
 * `_state.done` on the same idle drain as the re-queue below. Gate:
 * scripts/r24-b-prewarm-proof.mjs, RED-calibrated on the defective revision.
 * requeueForEnvironment: PREWARM.envWaitMs caps the wait for the HDRI, so a
 * slow network makes the warm mint the NO-ENVIRONMENT permutation of every lit
 * material and the real ones compile after the reveal (A5 measured 179–714 ms
 * worst frames). A re-queue re-warms when `scene.environment` actually
 * arrives, drained at idleBudget compiles per IDLE frame — never in bulk, and
 * never inside the boot gate, so BOOT.maxBootMs and the reveal timing cannot
 * move.
 */
export const ENV_UNIFORM = {
  // SHIPPED OFF (R24 close). The stand-in-target two-state warm is BUILT and
  // its source contract is gated (scripts/r24-b-prewarm-proof.mjs, 9/9, RED on
  // the pre-fix revision), but its BROWSER proof — verify-env-uniform:
  // programsDelta flat across a dusk crossing AND a forced high↔medium step
  // with `__flyGovPin` AND `__flySatShadowOverride` released, plus a twilight
  // pixel A/B at the verify-dusk / verify-sat-night poses — HAS NOT BEEN RUN.
  // Noon is bit-identical by construction (day-width normalisation + endpoint
  // bypass); twilight is an upsample and is exactly what that A/B must judge.
  enabled: false,
  equirectWidth: 2048, // = the day HDRI's width; the day endpoint bypasses
  warmBothShadowStates: true,
  requeueForEnvironment: true,
  idleBudget: 1, // compileAsync calls per idle frame while draining the re-queue
  idleFrameMs: 12, // a frame slower than this is not idle; skip it
};
/**
 * B: bend-margin pad includes the lookahead lead (recon WB-6).
 *
 * THE RESIDUAL R21 LEFT. `bendMarginM(ringAliveR, halfDiag)` models the worst
 * vertex distance from the player as ring radius + tile half-diagonal, but
 * R21's own lookahead deliberately keeps chunks alive out to
 * (1 + STREAM_KEEPER.lookahead.maxLeadFrac) · ringR from the player because
 * the desired set is centred on the LEAD point, not on the aircraft. The drop
 * the shader applies is quadratic in that distance, so a 35% radius excess is
 * ~82% more drop than the sphere was padded for — and the result is a chunk
 * that is ON SCREEN being frustum-culled while the camera turns AT SPEED.
 * R21's false-cull census could not see it: it ran on the ORBIT phase, at
 * speed 0, where the lead is exactly 0 (FLY_ROUND21.md:112-113).
 *
 * That is the most literal form of the user's "buildings appearing and
 * disappearing" report, so it is fixed at all four engines with one line each:
 * the pad is computed from `ringAliveR * (1 + maxLeadFrac)`. Culling stays
 * effective (the pad grows ~55%, a handful of ring-edge draws), no cache keys,
 * no worker change, and the margin can still only ever KEEP geometry.
 *
 * poolLeadM: the pooled instanced layers (canopy, parcel homes, landcover
 * tint) pad with maxD measured at the LAST placement pass, which is up to one
 * 2 s cadence stale — at the fleet's fastest airframe (750 m/s boost) the
 * player can be 1,500 m further from those instances before the next pass.
 * Stated here rather than read from FLIGHT.bars (a hangar-UI normalizer that
 * happens to hold the same number) so the coupling is deliberate.
 */
// SHIPPED ON (R24 close): the bend pad was short on 7 of 7 rings (deficit 54 /
// 558 / 747 / 241 / 1,205 / 3,405 / 31,412 m at the lead edge) and padON >=
// padOFF everywhere, so the flag can only ever KEEP geometry, never drop it.
export const BEND_LEAD = { enabled: true, poolLeadM: 1500 };
/**
 * B: slew-limited visual ground elevation; flight/crash keep RAW (recon A6,
 * T8). `flight.groundElev` is a raw raycast sampled every 3rd frame and given
 * to everyone at once, so when a finer DEM tile lands under the aircraft it
 * STEPS (R22 measured ~384 m in one frame) and every AGL-keyed band in the
 * world steps with it — the bend datum, the building / skyline / road fades,
 * the POI letter horizon, the micro-detail and quilt ramps, the altitude
 * atmosphere. `runtime.groundElevVis` is the damped twin those consumers read;
 * the flight model, the crash floor, the ground shadow, the cameras and every
 * placement/drape sample keep the RAW value. A visual ramp may lag reality by
 * a metre; a collision floor may not.
 *
 * maxStepM is per FRAME, not per second, on purpose: the quantity it protects
 * is a per-frame visual delta, and a frame-rate-independent rate would let a
 * hitch deliver the whole step at once — precisely the event being damped.
 * A warp SNAPS (a cut is not a ramp), and so does the first sample.
 */
// SHIPPED ON (R24 close): worst single-frame visual step 384.0 m → 4.000 m,
// still converging to the raw value in 95 frames, snapping on warpEpoch, with
// the flight model and crash floor provably still reading the RAW value.
export const GROUND_VIS = { enabled: true, maxStepM: 4 };

// ----- C LIGHT — one sun, correct color space, post order, shadows, terrain --
/** C: haze/fade/aerial targets decoded to linear at the setters (recon L1). */
export const LINEAR_HAZE = { enabled: true };
/**
 * C: directional + hillshade + dome lobe + water specular all from runtime.sun
 * at every tier (recon L3). Satellite only — toy has no live `runtime.sun`
 * (the R17 rule), so MOODS.toy.lightDir (TOY.moonDirection) is untouched and
 * every toy program, uniform and pixel is byte-identical with this on.
 */
export const ONE_SUN = {
  enabled: true,
  /**
   * INSTRUMENT PRECISION, because it was mistaken for a lighting result once.
   * `__flyStats.sun`'s key/hill/dome/water carry NINE decimals per component:
   * a unit component rounded to 1e-6 moves the azimuth derived from it by up to
   * 4.05e-5 / cos(el) DEGREES, which is larger than the 1e-6 deg agreement the
   * audit exists to show — so a gate differencing two SIX-decimal vectors reads
   * its own rounding as a disagreement. The rig itself carries no float32 on
   * that path (Object3D.position and the hillshade dir are float64 JS numbers;
   * only the GPU copy is float32, and nothing reads that back), and the two
   * azimuths are bit-identical as doubles at every leg.
   */
  /**
   * MOON KEY (recon L3 fix 5). Below the horizon the R21 rig kept the key at
   * the SOLAR azimuth with `el` floored at SAT_SHADOWS.minElRad (8.6°) and
   * merely re-COLOURED it — so the night key came from the side of the sky
   * the sun set on, while SkyDome draws the moon disc ANTI-solar
   * (moonDirFromSun). ONE_SUN blends the DIRECTION across this band, in TRUE
   * elevation degrees (trueElevationDeg(sinEl) — `runtime.sun.el` is CLAMPED
   * into the hillshade band and can never express a negative elevation; the
   * R19 lesson). Colour and intensity are deliberately NOT touched:
   * SKY.hdriCycle.keyColor.night is already moonlight-cool and verify-sun's
   * noon/midnight intensity contract then holds by construction.
   */
  moon: { fadeStartDeg: 0, fadeFullDeg: -8 },
  /**
   * HILLSHADE WEIGHT ON TRUE SUN ELEVATION (recon L3 fix 4 / L8 fix c). Esri
   * imagery already carries its capture-date sun, so a full-strength second
   * directional term at midday is a literal second sun. Weight is dayK at and
   * above dayDeg, 1.0 at and below lowDeg (where the baked shading is wrong
   * anyway and the live term should carry the relief), smoothstepped between.
   * dayK is a USER-CHECKPOINT knob: it is the one value here that trades a
   * frozen gate margin (verify-sat-depth's hillshade A/B > 2/255) for honesty.
   */
  // SHIPS AT 1.0, i.e. the demotion is OFF. The value that would have demoted
  // the daytime hillshade is a USER-CHECKPOINT knob whose only justification
  // was going to be a measurement, and that measurement never landed: the
  // Sierra A/B is unrun (its v1 result was a drift signature, see
  // scripts/r24-c-light.md). Shipping 0.65 would spend up to 35% of
  // verify-sat-depth's hillshade A/B margin on an argument. At 1.0 the weight
  // is exactly 1 at every elevation, so `uHillElev` is the identity, the tile
  // fragment's `uHillStrength * uHillElev` is bit-identical to R21's
  // `uHillStrength`, and that frozen margin does not move at all. The term is
  // BUILT and one edit away the moment there is a number.
  hill: { dayDeg: 40, dayK: 1.0, lowDeg: 15 },
  /**
   * Satellite monuments MeshToon -> MeshLambert vertexColors: SAME draw count
   * and the same 3-step value palette, but Lambert is one of the three
   * materials three r185 hands `scene.environment` to (WebGLPrograms.js:60-63),
   * which is what closes the R20 §5b.4 Taj night residual — a Toon monument
   * takes no envMap, so the raw cool night key was its ONLY light and the
   * marquee read +25.0 blue-minus-red against a +18.4 baseline. Toy monuments
   * keep their toon ramp (they are the toy look).
   */
  monumentsLambert: true,
};
/**
 * C: bloom → speed → aerial → DoF → ACES → grade → vignette → SMAA last,
 * with an output dither on the final pass (recon L6).
 *
 * Expressed as a PERMUTATION of R21's own descriptor list in
 * `buildPassList` — never a second list — so the el()/raw() twins that the
 * pre-warm depends on cannot drift. Merged EffectPass count can only FALL
 * (satellite high 4→3, toy high 6→5): the tone descriptor stops being a
 * trailing pass of its own and merges into the grade group. Proven by
 * `scripts/r24-c-post-order-proof.mjs`, which reads the descriptor order out
 * of Effects.jsx itself.
 *
 * NO GRADE CONSTANT MOVES. The charter budgeted a post-curve re-tune of
 * SKY.grade / TOY.saturation / TOY.contrast; a least-squares fit over the
 * midtones (0.004–0.6 linear) says the best post-curve satellite contrast is
 * 0.037 against the shipped 0.05, and that leaving the knob alone costs
 * 1.33/255 rms versus 1.10/255 for the re-fit. 0.23/255 is not worth moving a
 * constant this agent does not own.
 *
 * smaaPreset: 'low' | 'medium' | 'high' | 'ultra' (SMAAPreset key). HIGH plus
 * LUMA edge detection is only defensible AFTER the reorder — on the R21 chain
 * the detector was reading unbounded scene-linear values.
 * dither: three's <dithering_fragment> on the LAST EffectPass — a PER-PIXEL
 * gl_FragCoord hash at ±0.5 LSB applied after the color-space encode, never an
 * ordered/Bayer matrix (an ordered matrix is a fixed spatial texture that can
 * itself crawl at reduced DPR — recon A7). Applied through
 * `lib/fly/post-policy.js` so the live composer and the pre-warm set the same
 * DITHERING define and therefore compile the same program.
 */
export const POST_ORDER = { enabled: true, smaaPreset: 'high', dither: true };
/**
 * C: reversed-depth double-conversion fix for postprocessing's depth readers
 * (recon L2, FL-07). three r185 injects USE_REVERSED_DEPTH_BUFFER into every
 * non-raw ShaderMaterial AND switches perspectiveDepthToViewZ to the
 * reversed-input formula; postprocessing 6.39.2 ALSO un-reverses in its own
 * readDepth. Two conversions where the formula wanted zero, so every fragment
 * reconstructs at ~-2.5 m (= -cameraNear) and toy-high DoF is a flat ~0.177
 * blur over the whole frame instead of a 700 m sharp band. Numerically proven
 * in `scripts/r24-c-depth-roundtrip-proof.mjs` (GREEN error 0.000000 m from
 * 5 m to 300 km). Also fixes AerialPerspective's sky early-out, which the same
 * library line had made unreachable.
 */
export const DEPTH_FIX = { enabled: true };
/**
 * C: shadow catcher gate, stable PCF kernel, texel snap, sane normalBias
 * (recon L5, FL-12) — plus the reversed-depth BIAS SIGN three r185 flips in
 * its VSM and BASIC shadow branches and NOT in the PCF branch this app runs
 * (see lib/fly/shadow-kernel.js for the derivation; it is the R21 P8
 * polygonOffset defect one layer down, and it is what `normalBias: 4` was
 * silently paying for).
 */
export const SHADOW_CALM = {
  enabled: true,
  // ShaderChunk.shadowmap_pars_fragment edits (installed once, pre-compile, so
  // no material, cache key or prewarm entry moves — three's CSM.js was refused
  // for exactly the opposite property).
  biasSignFix: true,
  // ALLOW-LISTED in shadow-kernel.js: 'world' = hash the shadow texel
  // (camera-motion invariant) | 'fixed' = phi 0 (deterministic, mild banding).
  // ANY other value — 'three', a typo, undefined — leaves three's screen-space
  // rotation alone. That is deliberate: verify-shadow-calm caught the first
  // version defaulting an unrecognised name to 'world', which would have
  // shipped a kernel nobody asked for from a one-character mistake.
  // Binocular review: continuously hashing shadow texels magnifies IGN's
  // diagonal phase bands across aircraft and apron shadows. The existing
  // fixed five-tap kernel removes that pattern without increasing samples,
  // changing the depth bias or spending larger shadow maps.
  kernel: 'fixed',
  texelSnap: true, // quantise light + target to 2*orthoRadius/mapSize in LIGHT space
  // With the sign fixed, the peter-panning offset can come down. 4 m on the
  // toy rig's 0.78 m/texel map is 5.1 texels of visible float.
  toyNormalBias: 1,
  satNormalBias: 1,
  /**
   * The ground catcher (SAT_SHADOWS.catcher, BUILT and shipped OFF in R19).
   * Armed only where a caster actually exists and only below `aglM`, so it is
   * +1 draw in cities and EXACTLY 0 draws over Owens BY CONSTRUCTION —
   * `queryColumns` answers with an empty array when nothing has streamed.
   */
  catcher: { aglM: 1500, casterRangeM: 1200, everyNFrames: 10 },
  /**
   * Shadow-map update cadence for the satellite rig. CONSIDERED AND LEFT AT 0
   * (= every frame): the ortho follows the AIRCRAFT, so skipping updates
   * strands the shadow map behind the world it is shadowing and trades a
   * measured-nowhere GPU saving for a visible lag. Re-open only with a number
   * from the user's machine.
   */
  satCadence: 0,
};
/**
 * C: fragment-stage hillshade, smooth DEM normals, error-bounded skirts,
 * fwidth-attenuated micro grain (recon L8, T6, T7, T13).
 *
 * TWO HALVES with different venues. The TILE half (`fragmentHill`,
 * `microFwidth`) is shader-only, lands here, and E's fixture can A/B it. The
 * WORKER half (`workerNormals`) has to live inside three-tile's LERC worker,
 * which only runs on the Esri LERC path — 403 in this container, and the
 * fixture's terrain-rgb loader builds geometry on the MAIN thread — so it is
 * node-proven and honestly "could not measure here" for pixels.
 */
export const TERRAIN_LIGHT = {
  enabled: true,
  /**
   * Move the hillshade's N·L out of the vertex stage. R21 computes `vHill` in
   * `<defaultnormal_vertex>` and Gouraud-interpolates it, and three-tile's
   * Martini mesh carries LAST-WRITER face normals (recon T6: `t[n] = t[s] =
   * t[o] = g * w`, every shared vertex taking one arbitrary triangle's normal),
   * so the relief FACETS by construction and the facets are visible wherever
   * Martini leaves long slivers. Interpolating the NORMAL and taking the dot
   * per fragment removes the faceting for ~4 ALU. It does NOT fix the normals
   * themselves — that is `workerNormals` — but it is the half that does not
   * need a worker, and a smooth normal field interpolated per fragment is what
   * makes the worker half worth having.
   */
  fragmentHill: true,
  /**
   * T13: fade the 5.5 m luma grain out where a noise cell is under ~2 px.
   * SMAA is a geometric-edge filter and cannot touch sub-pixel procedural
   * frequency, so at grazing angles the grain aliases into exactly the crawling
   * "tearing" the user reported. `fwidth` of the noise coordinate is cells per
   * pixel; above `cellPx` the term is faded to nothing.
   */
  microFwidth: true,
  microFadeLo: 0.35, // cells/px where the fade starts
  microFadeHi: 0.9, // …and where the grain is fully gone
  /** The worker half. See the block header for why it cannot be measured here. */
  workerNormals: false,
};
/**
 * C: lit cloud sprites on drei's EXISTING instancer (recon L7) — fake sphere
 * normal from the sprite quad, sun side / shadow side, a Henyey-Greenstein
 * back-scatter rim toward `runtime.sun`, moon tint after dark, overcast grey
 * from the weather scalars. SAME draw count, ~+20 ALU on the ~5-10% of pixels
 * a deck covers, exact early-out at mix 0. Satellite only: the toy deck is
 * MeshBasic (`style.lit` false) and never reaches the lit class.
 */
export const CLOUD_LIT = {
  enabled: true,
  mix: 1, // master shaping weight; 0 = plain Lambert, bit-identical
  // Henyey-Greenstein asymmetry. Real water droplets are strongly forward
  // scattering (g ~ 0.85 in Mie theory); 0.6 is a deliberate compromise —
  // higher g concentrates the silver lining into a few degrees around the sun,
  // which on a 54-puff deck reads as a handful of sprites flaring rather than
  // as a rim. A user-checkpoint knob.
  g: 0.6,
  rim: 0.55, // back-scatter gain
  sun: '#fff6e2', // lit side (warm daylight)
  shade: '#8fa3bf', // shadow side (sky-bounced blue, never black)
  moon: '#c8d6ee', // lit side after dark
  moonShade: '#3d4a60',
  // Below this TRUE sun elevation the key is the moon (the ONE_SUN band).
  moonElDeg: -2,
  overcastGrey: '#b9c0c8', // weather greys BOTH sides toward this
};
/**
 * C: Lambert env multiply tamed (recon WB-7). three r185 applies
 * `scene.environment` to Lambert/Phong (WebGLPrograms.js:60-63) and Lambert's
 * defaults are `combine = MultiplyOperation`, `reflectivity = 1` — a
 * FULL-STRENGTH mirror-reflection lookup of the HDRI on every wall, roof,
 * canopy and house. Roofs take the zenith colour, facades take the horizon
 * band, and the twilight HDRI's bright azimuth band can light one facade
 * direction at night. Uniform-only (no shader text, no key move): this is a
 * material PARAMETER, so the program is unchanged and only the ENVMAP
 * intensity term moves.
 */
export const LAMBERT_ENV = { enabled: true, reflectivity: 0.15 };

// ----- D ATMOS — one atmosphere law, LOD crossfade, sky (Level B, measured) --
/**
 * D: single analytic aerial-perspective law shared by the post pass and the
 * per-material term (recon L4 + A8). The law itself lives in
 * `lib/fly/atmo-law.js` (ONE GLSL string + ONE JS mirror, proven equal by
 * `scripts/verify-atmo-law.mjs`); these are only its coefficients.
 *
 * WHY THESE NUMBERS: `beta.base` is calibrated so that at LOW flight a ground
 * fragment 14 km out keeps transmittance 0.45 — i.e. it lands on exactly the
 * mix the R19 post pass produced at the END of its 800-14,000 m band, so the
 * near/mid field a user has already signed off does not move. Everything the
 * old stack could not do falls out of the same coefficient: the 14-16 km
 * plateau disappears (one continuous function), the 16-55 km tile band gains a
 * height term, the 60-120 km rim melt becomes extinction → 1 (T(120 km) <
 * 0.02), and from cruise the SAME law thins out on its own because the
 * exponential-atmosphere integral knows the eye is above most of the air
 * (eye 9 km, ground at 14 km: mix 0.14, not the old altitude-blind 0.55).
 *
 * SCOPE IS SATELLITE. Toy/Neon keeps its certified R8 haze (TOY.haze, a single
 * 4-13 km law that is NOT the defect L4 names — every L4 symptom is a
 * satellite one) and writes `strength` 0, which is the IEEE-exact identity
 * path, so the Neon palette is pixel-identical with the flag ON.
 */
export const AERIAL_LAW = {
  // R24 CLOSE — SHIP STATE: the LAW ships OFF; `nightRamp` (A8) ships ON.
  //
  // The law's evidence is structural and complete — verify-atmo-law parses the
  // shipping GLSL and proves it equals the JS mirror at 4,160 points, flag-off
  // is byte-identical in generated text / uniforms / key, and the two
  // evaluators provably never both run. What does NOT exist is a single pixel
  // of it: no fixture A/B was captured at any canonical pose, and every horizon
  // pixel gate moves by construction. Turning it on would be shipping a look
  // nobody has seen, so it waits for the horizon re-baseline batch to run WITH
  // a fixture column (plan §0 ruling 4, one batch, C's to execute).
  enabled: false,
  styles: { satellite: true, toy: false },
  // Per-channel extinction at the datum, 1/m: base × tilt. The tilt is a MILD
  // Rayleigh lean (real near-ground aerial perspective is Mie-dominated and
  // close to grey; a full 1/λ⁴ lean reads as a blue filter, not as distance).
  beta: { base: 0.0000645, tilt: [0.84, 1.0, 1.225] },
  scaleHM: 1500, // e-fold height of the density profile
  strength: 1, // master multiplier; 0 is the exact-identity kill switch
  // Mie forward lobe toward runtime.sun (the term A8 says the post pass never
  // had). k = the peak fraction of the way from the rim colour to `sunTint`;
  // g = Henyey-Greenstein asymmetry (0.76 = a broad haze lobe).
  mie: { k: 0.35, g: 0.76 },
  sunTint: '#ffd09a', // raw sRGB; atmo-law decodes it to linear at the setter
  // A8: retire the post pass's fixed 0.55 at night. Multiplier =
  // 1 - clamp01(1 - frac/dayFrac)^gamma — the EXACT SAT_BUILDINGS.night ramp
  // shape, so the atmosphere fades out on the same curve the city lights come
  // up on. Exactly 1 at frac >= dayFrac (noon keeps 0.55 bit-for-bit) and
  // exactly 0 at frac 0 (deep night reads 0).
  //
  // R24 CLOSE: this ships ON with `enabled` still FALSE, and it can, because
  // the ramp is gated on THIS field alone — FlyScene reads
  // `if (AERIAL_LAW.nightRamp)` independently of `lawOn`, and applies the
  // multiplier to the LEGACY post strength on the `lawOn === false` branch. So
  // with the law off, A8 is exactly what recon A8 asked for: a CPU multiply on
  // an existing uniform, no shader text, no cache key, no program.
  //
  // It moves no frozen number. verify-aerial's `aerial strength resolves to
  // maxMix` assertion (0.55 ± 0.001) is taken at a NOON pose, where
  // `frac >= dayFrac` makes the multiplier EXACTLY 1 — that identity is the
  // property the ramp was shaped around, not a coincidence. Below the band the
  // legacy shader's own `uMaxMix <= 0.0` early-out returns the input
  // unmodified, so deep night is bit-identical to no pass at all rather than
  // merely dark.
  nightRamp: true,
  night: { dayFrac: 0.3, gamma: 1.5 },
  // The in-shader CONTENT slot (sat buildings + skyline) evaluates the law
  // instead of AERIAL_PERSPECTIVE.content's separate smoothstep — which is
  // what finally lets it ship at medium/low without double-hazing high.
  content: true,
  // The air/anchor variants (traffic, monuments, veg, parcel homes, town glow,
  // road network, tracers). Additive materials get extinction only
  // (`atmoExtinct`): inscatter for a layer that ADDS light is already in the
  // background behind it.
  airAnchor: true,
};
/**
 * D: parent→child tile crossfade so LOD refines never hard-pop (recon T4).
 *
 * The user's own report (2026-09-06): "terrain tiles swapping for other ones".
 * three-tile has no transition state — `_loadSubTiles` awaits four children
 * then `add(...children); parent.unloadModel()` in ONE synchronous block, and
 * `_removeSubTiles` merges the same way, so every refine and every merge is a
 * single-frame cut in which BOTH the texture sharpness and the Martini relief
 * (91 m error at z13 vs 11 m at z15) change at once.
 *
 * `parentBlend` is the cheap fix: the children are added holding the PARENT's
 * texture, sampled through a clip-UV transform (each child covers one quadrant
 * of the parent's [0,1] map), and cross-dissolve to their own map over
 * `fadeSec`. Zero extra draws, one extra sampler on the tile program. The
 * alternative — keeping the parent drawn under the children and dithering it
 * out — costs a transient draw per in-flight quad AND (archived R22.1 B3) an
 * ordered dither under SMAA-only AA reads as shimmer, which is the class of
 * artifact this round exists to remove.
 *
 * Boot is deliberately fade-free (`skipBootMs`): the reveal timing is frozen,
 * and a world that assembles itself out of blurry parents is a different
 * (worse) first impression than the certified hold-until-sharp mask.
 */
export const LOD_CROSSFADE = {
  // R24 CLOSE — SHIP STATE: ON, on a measured standalone row.
  //
  // RED (flag-off arm, same run): a 360° pure yaw at Powell over 424 rendered
  // frames produced 72 refines, ALL 72 of them single-frame hard swaps, 0
  // blended, `skip.disabled` 72 — every one un-faded because the flag is off
  // rather than because a guard fired. That is the user's reported "terrain
  // tiles swapping for other ones", counted.
  //
  // GREEN (flag-on arm, same pose, same arc, one browser, TERRA_PACE shipped
  // on both legs): 72 refines again — ratio 1.00 over 434 → 433 frames, so the
  // crossfade did not move the streamer — of which 69 blended and 3 did not.
  // Those 3 are exactly the 3 `noParentMap` denials: every swap the ladder
  // COULD blend, it blended, and it declined only where the parent had no
  // imagery to blend from (vendored index.js:1236 hands back an
  // `_errorMaterial` clone after a transient miss — the world, not the
  // ladder). Blend set live on 246 of 433 frames, longest run 19 (a complete
  // blend is ≥ 5 clamped frames), peak 20 concurrent against a cap of 32 with
  // zero denials, every blend drained to `active` 0 / `retained` 0 at the
  // drain and again 12 frames later — no parent-texture leak — and zero page
  // errors on either arm.
  //
  // WHAT IS NOT PROVEN, so it is written here rather than left to be assumed:
  // (a) the MERGE ramp is unexercised — `merges` is 0 at every pose measured
  //     because `keepResident` removed the frustum-exit merges by design, so
  //     the merge direction is structurally gated (hunk placement, the
  //     `_loadState` hold across the await, flag-off byte identity) and
  //     inferred from shared machinery, never measured;
  // (b) the Owens arm-equality could not be read — both arms settled at maxZ
  //     17 but with 405 vs 473 tiles, so the columns describe two different
  //     scenes. Read for PER-TILE cost instead they are decisive: draws/tile
  //     FELL 0.652 → 0.603 and the delta is 0.31 draws per extra tile, where a
  //     per-tile added draw would need +473; and the ON arm's co-display run
  //     is 0, i.e. no parent mesh was ever retained beside its children, which
  //     is the transient second draw the dithered alternative would have cost.
  // (c) every ms, and whether 250 ms reads as smooth at 60 or 144 Hz, is the
  //     user's machine (§9).
  //
  // FLIP CRITERIA (scripts/r24-d-atmos.md §4.10 is authoritative; an earlier
  // draft said "hardSwaps flat at 20" and that was WRONG — `hardSwaps` is not
  // an event count, it is the UN-BLENDED SHARE of the events, and the 20 came
  // from a different pose). ON vs OFF on the SAME pose, sweep and TERRA_PACE:
  //   invariant  refines + merges === hardSwaps + faded, both legs
  //   1  refines + merges FLAT OFF->ON (the feature must not change how often
  //      the LOD refines, only whether the swap is blended) — and this is a
  //      COMPARISON, so it is only valid when both arms got the same pre-sweep
  //      settle and rendered comparable frame counts; otherwise NOT CALIBRATED,
  //      not red (plan §4: a load-decided instrument gets a control, never a
  //      new bound)
  //   2  hardSwaps DROPS toward 0; faded RISES
  //   3  active === 0 AND retained === 0, reached by POLLING until active === 0
  //      with a cap of 90 rendered frames and the count REPORTED — NOT a fixed
  //      frame count. A drain must cover
  //      fadeSec of FADE CLOCK, which advances min(delta, 0.05) per rendered
  //      frame: 250 fade-ms is 5 frames at this venue's ~50 ms frames but 15
  //      at 60 fps, so any fixed count is a venue constant and fails on a
  //      healthy GPU. (retained > 0 at rest is a texture leak — the best catch
  //      here.) Same arithmetic governs the warp settle: 900 fade-ms is 18
  //      frames here, 54 at 60 fps, ~130 at 144 Hz — poll until skip.warp is
  //      unchanged across two consecutive reads instead of counting.
  //   4  0 < peakActive <= 32
  //   5  skip.concurrency read WITH peakActive: > 0 at peakActive 32 is the
  //      bound working (report); > 0 below 32 is an accounting bug (fail)
  //   6  skip.shape / noParentMap / unpatched all 0
  //   7  Owens EQUAL to the OFF leg's fixture draws/tris, not merely <= 261
  //   8  zero pageerrors
  // Pin the leg { enabled: true, skipBootMs: 0 } with a >= 20 rendered-frame
  // post-warp settle: skipBootMs is 6000 FADE-CLOCK ms and the clock advances
  // <= 50 ms per RENDERED frame, i.e. 120 frames, which a 40 s sweep at 1-3
  // fps cannot reach; unpinned, the leg reports "boot never expired" as a red.
  // If refines + merges is 0 in the window the leg must print NOT CALIBRATED.
  enabled: true,
  // The blend window, in SIMULATION seconds. FlyScene's -50 block computes
  // `const dt = Math.min(delta, 0.05)`, and the fade clock rides that dt — so
  // this is 0.25 s of UN-HITCHED frame time, not of wall time. At 60 fps it is
  // 250 ms wall and 15 frames. Through a hitch it stretches in wall time but
  // never drops below 5 RENDERED frames, which is the property that matters: a
  // crossfade wants a frame count, and a "250 ms" fade that renders twice is a
  // two-step pop, i.e. the defect. MEASURED consequence in the other
  // direction: on SwiftShader at ~1 fps the clock advances 50 ms per frame, so
  // a probe pin of `fadeSec: 6` is 120 frames — two minutes per blend, which
  // is why the first fixture ON leg read `active` stuck at the concurrency cap.
  fadeSec: 0.25, // ≤ 300 ms per the charter
  mode: 'parentBlend', // 'parentBlend' | 'off'
  onRefine: true,
  onMerge: true,
  skipBootMs: 6000, // no fades before this age (boot reveal timing is frozen)
  skipOnWarp: true, // a warp is a CUT; WARP.flashMs 250 already masks it
  // In-flight fades, counted in MATERIALS (a refine arms four). The bound is
  // NOT about draws or samplers — the sampler is on the tile program either
  // way and an idle fade skips its branch. It bounds RETAINED PARENT TEXTURES:
  // a refine keeps its parent's map alive past `unloadModel()` until the last
  // child finishes, so 32 materials = 8 concurrent refines = 8 retained tile
  // textures, ~2.7 MB against the 300 MB texture gate. MEASURED consequence of
  // getting this wrong: at 12 the fixture ladder denied 9 of 19 refines a fade
  // with `skip.concurrency`, because 12 materials is only THREE refines.
  maxConcurrent: 32,
};
/** D: procedural analytic sky in the dome — built-but-off pending user checkpoint (recon L10). */
// R24 CLOSE — SHIP STATE: OFF, and NOT BUILT. The design is in
// scripts/r24-d-atmos.md §4.5 so a later round does not re-derive it. It is
// the only D item with no measured symptom behind it (recon L10 is a [low]
// hypothesis), and its cost — sky pixels are ~30-50% of the frame at altitude
// — is a GPU number this venue cannot produce.
export const SKY_PROCEDURAL = { enabled: false };

// ----- E CERT — instruments (fixture is harness-only, see plan §1) -----------
/** E: in-app frame ring buffer (dt, long frames/min, worst, longtasks) at __flyStats.frame (recon HARN-GAP-4). */
export const FRAME_STATS = {
  // R24 CLOSE — SHIPPED ON. This is an INSTRUMENT, not a feature: it adds no
  // draw, no triangle, no shader program and no material state, so it cannot
  // move a frozen pixel, draw or triangle number. What it costs is one
  // subtraction, one ring store, ~6 comparisons and two counter increments per
  // frame (~0.01 ms), plus one 600-element sort amortised over 30 frames.
  //
  // It ships ON because the alternative is shipping blind: the round's own
  // certification could not answer "is it smoother" — the pacing legs of
  // verify-frame-pace read "instrument absent — unmeasurable, not a renderer
  // failure" all round — and neither could the user, whose report of stutter
  // and tearing had no number attached to it in three previous rounds. With it
  // on, `copy(__flyStats.frame.sample())` in the console is the whole
  // diagnosis, and soak-fly and verify-stability report frame pace beside
  // every other number they already print.
  //
  // Turning it back off is a one-line revert and restores byte identity: the
  // rig is simply not mounted (FlyCanvas guards it), no ring is allocated, no
  // PerformanceObserver is registered, and window.__flyStats.frame never
  // exists.
  enabled: true,
  ringSize: 600,
  // Percentiles are recomputed every N frames (and on demand via
  // `__flyStats.frame.sample()`), never per frame — one 600-element sort
  // amortised over 30 frames is far below the 0.01 ms/frame budget, and a
  // gate that needs a fresh number asks for one instead of waiting.
  publishEveryFrames: 30,
};

// The earlier immersion lineage supplies these additional subsystem controls.
// ============================================================================
// ROUND 22 "TERRAIN & IMMERSION" — seven pre-seeded blocks, all enabled:false
// at scaffolding (W0). Owners: A TERRA (TERRA_SHARP / TERRA_PIPE /
// TERRA_CACHE), B SETTLE (ARRIVAL_GATE / SETTLE_CALM — B also owns PREWARM
// this round), C CLUTTER (CLUTTER), D DEPTH (DEPTH_PASS). Flag-off must be
// byte-identical behavior; every value here is a STARTING point the owner
// tunes by measurement. Plan: FLY_ROUND22_PLAN (the approved plan doc).
// ============================================================================

/**
 * R22 A TERRA — ground sharpness. All levers high-tier / satellite unless
 * stated.
 *
 * RUNTIME CONTRACT (A publishes, B consumes — the R21 reason-code idiom:
 * consumers treat `undefined` as legacy so B-with-flag-on works before A
 * merges): `runtime.terraStats = { camTileZ, targetZ, downloading, sharp }`
 * published at ~2 Hz. camTileZ = engine.getGroundAt(camera lon/lat).tileZ —
 * the zoom of the RESIDENT leaf under the camera. targetZ = the zoom the LOD
 * math wants at the current AGL (derived from the live threshold curve).
 *
 * R22 A, MEASURED CORRECTION to the `sharp` term. The scaffolding defined it
 * as `camTileZ >= min(targetZ - 1, sharpZCap) && settled`. That can NEVER be
 * true at cruise: three-tile refuses to subdivide an out-of-frustum tile, and
 * at FL300 the ground directly below the aeroplane is off screen, so camTileZ
 * saturates at ~10 with the loader completely idle while targetZ (a pure
 * function of AGL) reads 13 (scripts/r22-a-dublin-*.json). A target-only
 * `sharp` would therefore have made B's content gate degrade to the time cap
 * on exactly the arrival it exists for. SHIPPED: `sharp` is true when the
 * descent is settled AND (it reached the target OR camTileZ has stopped
 * improving for `settle.stallMs`) — "as sharp as it is going to get here".
 * The additive `sharpReason` field ('target' | 'stalled' | null) says which
 * term fired, so a stalled-but-shallow arrival stays legible to gates.
 *
 * PUBLISH PATH: the engine writes the object to `engine.terraStats` always,
 * to `window.__flyStats.terra` always, and to `runtime.terraStats` when it has
 * the runtime object. In dev it finds it through `window.__fly`; in PRODUCTION
 * it needs `engine.attachRuntime(runtime)` — one line beside
 * `runtime.engine = engine` in FlyScene's publish effect (A does not own that
 * file; Fable arbitrates at merge). Until that line exists, consumers should
 * read `runtime.terraStats ?? runtime.engine?.terraStats`, which is correct in
 * every build.
 *
 * lodCurve: altitude-keyed LIVE LODThreshold via the existing
 * terrain-engine setLodThreshold (a scalar today; the curve interpolates by
 * AGL). R19 measured flat-1.0 = 270 draws at Owens (breaks 261) — the curve
 * spends threshold only at low AGL where the ring is small. Sanctioned value
 * moves: satMaxZoomByTier.high 17→18, demMaxZoom 15→16 (probe-gated), both
 * behind this flag (plan §5.5); texture-bytes gate moves 300→450 MB with it
 * (plan §5.2). demErrorTable: the vendored setDemErrorTable() targets
 * (z13 45 / z14 18 / z15 5 / z16 2 m), each step tris-measured at P-LEWIS
 * (<= +15%).
 */
export const TERRA_SHARP = {
  enabled: true, // R22 W3 FLIP (sanction 5.5 consumed: z18 high + demMaxZoom 16, probe-backed; Owens 235<=261 at the shipped lodCurve)
  // R22 PROBE (2026-08-07, scripts/r22-a-esri-probe.json — the §5.5 condition):
  // Esri World_Imagery serves REAL z18 jpegs (10–27 KB) at all six R22 poses,
  // and Terrain3D serves REAL z16 LERC (20–68 KB) at all six while z17 is a
  // 67-byte degenerate constant-surface tile. So 18/16 are both genuine data
  // ceilings, not stretched parents, and 17 is where the DEM actually ends.
  maxZoomHigh: 18, // consumed at engine mount; falls back to TILES.satMaxZoomByTier when off
  demMaxZoom: 16, // probe-confirmed above; high tier only, via demMaxZoomFor()
  lodCurve: [
    // [aglM, threshold] — interpolated, clamped at the ends. Toy style never
    // reads this (the curve is armed for satellite + HIGH tier only — see
    // TerrainEngine._lodCurveArmed; toy keeps three-tile's default 1, frozen).
    //
    // R22 MEASURED at the verify-sat-depth Owens pose (AGL 65–121 m, high
    // tier, z18 + demMaxZoom 16 + the error table all armed, re-warping to the
    // identical pose before every row — scripts/r22-a-owens-sharp.json):
    //   threshold 1.00 …… 291 draws   ← BREAKS the 261 gate (R19 saw 270 at z17)
    //   threshold 0.92 …… 280 draws   ← breaks it too
    //   threshold 0.86 …… 235 draws   ← SHIPPED low-AGL value (control: 215)
    //   threshold 0.82 …… 217 draws
    //   threshold 0.78 …… 189 draws
    // So the plan's proposed 1.0 at low AGL was not affordable, and it was not
    // needed: the low-AGL sharpness win comes from the z18 LEVEL (texels), not
    // from a looser threshold (geometry). Holding 0.86 — the R19 shipped value
    // — keeps the low-AGL end byte-comparable to R21 while z18 doubles the
    // texel resolution under the aeroplane (P-LEWIS leaf zoom 17 → 18).
    //
    // The high end goes DOWN, and the reason is measured too: at FL300 the
    // ground in view is 10–120 km away (scripts/r22-a-dublin-prof-*.json), the
    // leaf under the aircraft is frustum-capped at z10 with the loader IDLE,
    // and raising the threshold to 1.2 bought exactly one extra level at the
    // 10 km sample while nearly doubling Esri requests (306 → 564) and adding
    // ~72 draws. Cruise tessellation nobody can resolve is the right thing to
    // shed; draws at cruise measured 146–155, so this is headroom, not a save.
    [600, 0.86],
    [3000, 0.82],
    [9000, 0.78],
  ],
  // Vendored martini decimation targets (meters of tolerated vertical error),
  // consumed by the R22 patch #3 seam. Upstream's curve is
  // round(7000*(1-z/17)^3): z13 = 91 m, z14 = 38 m, z15 = 11 m, z16 = 1 m.
  // R22 MEASURED at the Owens pose, one lever at a time (draws / triangles):
  //   control (flags off, z17, dem15, upstream table) …… 215 / 220k
  //   + the curve alone (z17, dem15, no table) ………………… 223 / 221k
  //   + z18 …………………………………………………………………………………………… 235 / 223k
  //   + demMaxZoom 16 …………………………………………………………………… 232 / 402k
  //   + this table ……………………………………………………………………………… 235 / 588k
  // i.e. z18 is +12 draws and ~zero triangles (it is texels, not geometry),
  // while the DEM levers are ~zero draws and +368k triangles. All four stay
  // inside the 261 Owens ceiling; P-LEWIS peaked at 806k triangles against the
  // 2.0M fixed-pose gate, Manhattan at 1.12M against the 2.2M soak p95.
  demErrorTable: { 13: 45, 14: 18, 15: 5, 16: 2 },
  statsHz: 2, // runtime.terraStats publish cadence
  // What "downloads settled" means for terraStats.sharp (B's reveal gate reads
  // the boolean, not these): the loader must have been at or below
  // maxDownloading continuously for quietMs. stallMs is the second term — how
  // long camTileZ must stop improving before the descent counts as finished
  // (see the long note at TerrainEngine._tick: at cruise the leaf under the
  // aircraft is frustum-capped, so a target-only definition never fires).
  settle: { maxDownloading: 2, quietMs: 400, stallMs: 1200 },
};

/**
 * R22 A TERRA — vendored-pipeline patches (lib/fly/vendor/three-tile/ —
 * see its VENDOR.md patch ledger; every patch sits behind one of these
 * switches and OFF = verbatim upstream behavior) + the warp descent seed.
 *
 * parallelFetch: per-tile imagery+DEM Promise.all (upstream fetches them
 * SERIALLY — 2 RTTs/tile). lodBailFix: upstream _update stops evaluating the
 * WHOLE subtree once downloadingThreads+4 >= maxThreads (6 in flight = tree
 * stalls); the fix skips SUBDIVIDING but keeps recursing. maxThreads: the
 * measured burst value replacing TILES.maxThreads 10 while a warp descent is
 * hot. warp: engine.notifyWarp(lon,lat) — pre-seeded optional-call in
 * FlyScene warpToGeo — prefetches the destination tile pyramid through
 * TERRA_CACHE (bounded, cache hits skip network) and opens a maxThreads
 * burst window. No quadtree surgery.
 */
export const TERRA_PIPE = {
  enabled: true, // R22 W3 FLIP (vendored patches + notifyWarp prefetch; flag-off = verbatim upstream, ledgered in VENDOR.md)
  parallelFetch: true,
  lodBailFix: true,
  maxThreads: 16, // burst value; steady-state stays TILES.maxThreads
  warp: { enabled: true, prefetchTiles: 48, burstSec: 8 },
};

/**
 * R22 A TERRA — persistent raster cache for Esri imagery + DEM (the R21
 * TILE_PIPELINE cache covers ONLY OpenFreeMap vector pbf; imagery/DEM are
 * fetched cold on every warp today). Mechanism: app-owned dataType loaders
 * registered through the vendored LoaderFactory
 * (registerMaterialLoader/registerGeometryLoader — the designed seam; NOT a
 * Service Worker, NOT a fetch shim: imagery rides ImageLoader/
 * HTMLImageElement which never touches window.fetch). NEW
 * lib/fly/raster-cache.js: fetch() + Cache API + createImageBitmap →
 * Texture for imagery; arraybuffer → the vendored plugin's LERC decode for
 * DEM. Every op try/catch — cache failure degrades to plain fetch (the R21
 * idiom). Registration idempotent (HMR-safe).
 */
export const TERRA_CACHE = {
  enabled: true, // R22 W3 FLIP (second-visit 0.026x/0.00x vs the 0.40 target)
  name: 'fly-raster-v1', // versioned: bump to invalidate
  maxEntries: 9000, // imagery+DEM combined, insertion-order trim
  errorTtlSec: 600, // failed fetches are NOT cached as content; marker TTL only
};

/**
 * R22 B SETTLE — content-aware boot/warp reveals ("hold until sharp" — user
 * decision 2026-08-07). Satellite far-warp readiness becomes:
 * terraStats.sharp (see TERRA_SHARP contract; undefined = legacy
 * downloading<3 path) AND — only when AGL is inside their mount bands —
 * building/road ring ready-fractions and the parcel trust gate resolved.
 * WARP.far.holdMaxMs 3500→6500 is pre-sanctioned (plan §5.1) and consumed
 * ONLY with this flag on; holdMin 2200 stays; the time cap ALWAYS wins over
 * the content gate (a slow network can never trap the player — the R6
 * charter). localHold: local warps (<100 km, today a 900 ms flash with no
 * poll) get a bounded hold ONLY when the tileZ deficit under the camera
 * exceeds localHoldDeficit. BootScreen's satellite world gate gains the same
 * terms (BOOT.maxBootMs does NOT move — frozen).
 */
export const ARRIVAL_GATE = {
  enabled: true, // R22 W3 FLIP (sanction 5.1 consumed via this block: holdMax 6500; time cap always wins; bootTerms stays false - escalated, not spent)
  sharpZCap: 15, // reveal never waits for deeper than this at cruise
  ringTerms: { buildingReadyFrac: 0.6, roadReadyFrac: 0.5 }, // consulted only inside their AGL bands
  holdMaxMs: 6500, // consumed sanction §5.1 when enabled
  localHold: { maxMs: 1500, localHoldDeficit: 2 },
  // --- THE BOOT LEG, AND WHY IT SHIPS OFF ----------------------------------
  // The same content terms are BUILT into BootScreen's satellite world gate
  // and are RESOLVED AND RECORDED on every boot (flag or no flag — that record
  // is the control), but they do not hold the reveal unless `bootTerms` is
  // true. Measured on the calibration machine at Powell OH, 4 alternating
  // boots with the HDRI held back 9 s:
  //
  //   flags off   boot 9549 / 7864 ms   terms at reveal: parcel FALSE in one
  //                                     of the two (the legacy boot really
  //                                     does reveal over an unresolved world)
  //   terms on    boot 10565 / 11969 ms content held 1343 / 6303 ms
  //
  // i.e. +2.6 s of boot on average. Plan §4 freezes boot-reveal timing ("the
  // WARP hold may lengthen — §5.1; the boot may not"), and §5 sanctions no
  // boot-hold move, so the terms cannot be armed inside this round's budget.
  // They are one flag away and the evidence for the trade is above; the
  // pop-in the boot leg would have bought is covered instead by the birth
  // fades, which cost no boot time at all.
  bootTerms: false,
  // Ceiling on that hold if it is ever armed, measured from boot start (never
  // from the moment the terms are first consulted) so the boot envelope can be
  // bounded by a single number.
  bootContentMaxMs: 8000,
};

/**
 * R22 B SETTLE — nothing pops, nothing stutters. births: every streaming
 * layer arrives with a birth transition — instanced layers (veg via C's
 * contract, parcel, house lights, clutter) use SCALE ramps (zero shader
 * change, zero cache keys); chunked meshes reuse the Bayer screen-door
 * machinery (sat-buildings via the existing SAT_BLDG_FADE path birth-keyed;
 * roads/tint via 0-gated terms behind NEW -r22 cache keys — plan §5.6 budget
 * <= 3 keys, each joining the PREWARM warm set in the same change). parcel:
 * the growK 0.55→1.0 discrete step becomes a continuous ease; deletes fade
 * before removal; PLACEMENT logic (two-ring settle + trust gate +
 * rolling-MIN regK) is FROZEN — R21 anti-carpet machinery. prewarmSlice: any
 * warm-set variant not compiled by reveal re-queues at <= 1 compileAsync per
 * idle rAF (the post-reveal stutter killer); warm-set extension (troika
 * letters, drei Clouds, PrecipLayer, player hull, WarpBurst, shadow depth
 * variants, SMAA luts) lands in prewarm.js under B's ownership.
 * groundElevVis: FlyScene publishes runtime.groundElevVis (pre-seeded alias
 * of flight.groundElev); B slew-limits it (m/s, snap on warpEpoch) and
 * re-points VISUAL consumers only — the flight model and crash floor keep
 * reading the RAW value (safety never reads a damped signal). ladderFix:
 * buildLadder gains sub-native render-scale rungs before any tier step
 * (CANVAS.dprMin 1→0.75 consumed with this flag — plan §5.8; on a
 * devicePixelRatio-1 display today the ladder degenerates to tier steps
 * ONLY). arrivalCalm: weather wx blend + the 5 s HDRI bucket re-pick get a
 * post-reveal grace + hysteresis so the sky stops morphing right after
 * arrival.
 */
export const SETTLE_CALM = {
  enabled: true, // R22 W3 FLIP (sanction 5.8 consumed: ladder dprMin 0.75 + subStep 0.125; births/parcel-ease/groundElevVis/arrival-calm)
  // births — the shared birth-envelope contract (lib/fly/settle.js). rampSec is
  // the INSTANCED ramp (parcel homes, house lights, and C's veg/clutter, which
  // read this same value so the whole ground stack fades on ONE curve);
  // bayerSec is the chunked-mesh dissolve (sat-buildings' existing
  // SAT_BLDG_FADE Bayer path, the skyline's uSkyFade, the road network's
  // additive opacity). tintStepSec: the landcover tint's multiplier lives in a
  // CPU vertex-colour array (multiply blending has no alpha of its own), so its
  // birth is a stepped re-fill on this interval rather than a per-frame ramp —
  // a 10% wash stepped in 4 increments is indistinguishable from a continuous
  // one and costs 3 extra pool fills instead of 36.
  births: { rampSec: 0.6, bayerSec: 0.5, tintStepSec: 0.15 },
  parcel: { growEaseSec: 0.6, deleteFadeSec: 0.5 },
  prewarmSlice: { perIdleRaf: 1 },
  groundElevVis: { slewMps: 80 },
  // ladderFix — CANVAS.dprMin 1 → 0.75 for the GOVERNOR LADDER ONLY (plan §5.8;
  // the canvas' own boot DPR arithmetic is untouched). subStep is the rung
  // spacing BELOW native: at devicePixelRatio 1 the native dprStep of 0.25
  // would buy exactly one sub-native rung, and the gate wants at least two
  // render-scale rungs standing between the boot state and the first tier step.
  // 0.125 = a 12% pixel-count cut per rung, which is a real lever and still
  // invisible on a 1× display.
  ladderFix: { dprMin: 0.75, subStep: 0.125 },
  // arrivalCalm: graceSec = the post-reveal window in which the weather blend
  // is held at the value it arrived with and the HDRI bucket may not re-pick;
  // hdriHysteresis = the fraction of a bucket's own width a NEW bucket must
  // clear before the 5 s re-pick is allowed to act on it (the sun crawls, so a
  // bucket edge crossed at 0.001°/s otherwise flaps the whole sky pair).
  arrivalCalm: { graceSec: 6, hdriHysteresis: 0.15 },
};

/**
 * ROUND 22.1 (B "STUTTER") — FRAME PACING. The post-ship hotfix for the live
 * defect the user recorded on the PRODUCTION build: banked low-AGL flight over
 * Powell OH suburbs freezes for 33-50 ms and snaps, roughly once every two
 * seconds while manoeuvring (ffmpeg signalstats over 872 frames: five runs of
 * >= 2 duplicated frames, 22 near-duplicates).
 *
 * WHAT IT IS, MEASURED — not guessed. A CDP main-thread sampling profile of a
 * scripted 350 kt / 233 m-AGL serpentine over the user's exact pose
 * (scripts/r22p1-b-probe.js; full table in scripts/r22p1-b-stutter.md) put
 * **67% of every stalled millisecond inside three-tile's skirt builder** —
 * `getBoundaryEdges`, which each DEM tile runs ON THE MAIN THREAD inside
 * `TerrainLercLoader.doLoad` after the worker hands back the decimated mesh.
 * It allocates 3·T two-element arrays, sorts them with a JS comparator running
 * four Math.min/max per comparison, then de-duplicates. R22 made it hurt: z18
 * imagery + demMaxZoom 16 + the altitude-keyed LOD curve stream far more DEM
 * tiles at low AGL, and `Tile._loadSubTiles` resolves FOUR children in one
 * microtask drain, so four of those builds land in one frame.
 *
 * The fix is arithmetic, not policy: count each undirected edge in a hash and
 * keep the ones seen once. Vendored patch #5 (`skirtEdges`), whose output is
 * IDENTICAL to upstream's by construction — same edges, same order, same
 * direction — and which returns null (deferring to the verbatim upstream body)
 * for every input shape it does not claim. That identity is why this block
 * needs NO fleet pin in scripts/_boot.js and why no frozen gate moves: the
 * scene content, draw calls and triangle totals are bit-for-bit what they were.
 * It repaces work; it does not remove content.
 *
 * enabled:false restores the R22 behaviour byte-for-byte (the patch switch is
 * armed only from here, and OFF is the upstream expression).
 *
 * Dev/harness A/B: `window.__flyPaceForce = true|false` (the __flyTerraForce
 * idiom) overrides this flag live; undefined in production builds.
 */
export const FRAME_PACE = {
  enabled: true,
  /**
   * Vendored patch #5. The only sub-switch, kept separate from `enabled` so a
   * future pacing measure can land in this block without re-arming the skirt
   * fix or vice versa.
   */
  skirtEdges: true,
};

/**
 * R22 C CLUTTER — ground life. WORKER OUTPUT CONTRACT (protocol 18; C codes
 * both sides; all outputs ABSENT unless CLUTTER.enabled — flag-off worker
 * byte-identical except the v:18 stamp). 'sat-roads' additionally emits:
 *
 *   out.satRoadPaths = { pts: Float32Array [x,z,...] TILE-LOCAL, concatenated
 *                        polylines; offsets: Uint32Array (nPaths+1, in POINT
 *                        units); cls: Uint8Array (nPaths, sat-road class code
 *                        3..6); junctions: Float32Array [x,z,...];
 *                        streetKmPerKm2: number }
 *   out.satParking   = Float32Array, stride 4 [x, z, dx, dz] — TILE-LOCAL
 *                      anchor point + the UNIT direction of the aisle/curb it
 *                      belongs to, so a parked car has a heading without the
 *                      main thread re-walking a polyline.
 *
 * TWO MEASURED DEVIATIONS FROM THE W0 SCAFFOLD TEXT, both forced by what
 * OpenFreeMap actually ships (scripts/r22-c-tileprobe.mjs, live planet build
 * 20260802):
 *
 *  (1) satParking rides 'sat-roads', NOT 'sat-buildings'. THE PLANET SHIPS NO
 *      PARKING POLYGONS AT EITHER RING ZOOM. `landuse` has no parking class at
 *      z13 or z14; the only parking feature is the z14 `poi` layer's
 *      class=parking POINT, which is extentless, orientationless, and — the
 *      disqualifier — DENSER AT LONE PINE (50) THAN AT LEWIS CENTER (4), i.e.
 *      it runs backwards to the density signal the Owens lock depends on. What
 *      the planet DOES ship everywhere is `transportation` class=service: the
 *      parking AISLES and DRIVEWAYS themselves (Powell 412 chains / 9 z13
 *      tiles, Lewis Center 312, Dublin 653). Anchors are sampled off those
 *      plus residential cls-6 curbs. Sourcing them in buildSatRoads keeps the
 *      whole feature on ONE z13 stream; putting them on 'sat-buildings' would
 *      have made every z14 building tile do parking work for a consumer that
 *      cannot read it (SatBuildingEngine forwards no unknown key, and C does
 *      not own that engine).
 *  (2) clsDensityFloor (a bare 0.15, unitless) becomes minStreetKmPerKm2 with
 *      units and a measured table. It is ONE floor for all three pools,
 *      applied IN THE WORKER, so an Owens tile emits neither key at all —
 *      "0 instances AND +0 draws BY CONSTRUCTION" is then the R18 empty-chunk
 *      idiom rather than a client-side filter. Measured km of cls-4..6
 *      centerline per TRUE km², per z13 tile over the 3x3 ring
 *      (scripts/r22-c-density.mjs):
 *
 *        Owens valley floor   0.119 ring · worst tile 0.30
 *        OWENS GATE POSE      0.550 ring · worst tile 1.50   <- must stay 0
 *        Union County OH      1.039 ring · worst tile 1.57   (deep rural)
 *        ----------------------------- floor 2.0 -----------------------------
 *        P-LEWIS              4.754 ring · sparsest tile 2.54
 *        Melton AU            4.151 ring · suburb tiles 3.01-10.55
 *        Powell OH            6.043 · Craigieburn 7.153 · Dublin OH 7.993
 *        Blagnac 9.061 · Manhattan 10.403
 *
 *      2 km of street per km² is a ~1 km block spacing: the honest rural /
 *      suburban line, with 33% clearance under the Owens gate pose's worst
 *      tile and 27% over P-LEWIS's sparsest.
 *
 * trees2: ONE merged trunk+crown BufferGeometry (<= 96 tris) in the SAME
 * single instanced draw — the fly-constants R18 objection rejected a second
 * GEOMETRY (= second draw), not merged geometry. cars.parked: pooled
 * InstancedMesh, anchors two-term anti-dupped against the R18
 * collision-column index (SatParcelHomes is the reference pattern).
 * cars.moving: movers advance as position = f(clock*speed + hash(pathId)) —
 * DETERMINISTIC, so the fleet pin __flyClutterPin freezes the clock and a
 * pinned pose is bit-stable for the flicker gates. poles: derived
 * client-side at the road shader's streetSpacingM 42 phase (the lamp term is
 * `exp(-min(f,1-f)^2 * k)` on `fract(arc / uStreetSpacing)`, so the pools sit
 * at arc = n*42 measured from each chain's own start) — a pole lands ON a
 * shader lamp, never between two. All clutter ships castShadow:false — D
 * flips casters under DEPTH_PASS with measured gpuFrameMs (cross-charter
 * seam, D owns it). Budgets (plan §5.9): parked <= +1 draw / <= 48k tris;
 * moving <= +1 / <= 12k; poles <= +1 / <= 20k; trees2 same 1 draw / pool
 * <= 320k tris (SAT_GROUND_LIFE.poolHigh 5000 x 58 tris = 290k).
 */
export const CLUTTER = {
  enabled: true, // R22 W3 FLIP (sanction 5.9 budgets hold by construction; Owens 0/0 bit-identical proven)
  // --- the clutter engine's OWN z13 ring ------------------------------------
  // Its own stream, not SatRoadEngine's: that engine discards the worker
  // result at finalize and C does not own it (§2). Same z13 tile URLs, so the
  // R21 persistent Cache API tile layer serves the second ask (the cache is
  // per-ORIGIN, not per-worker), and the clutter worker additionally runs in
  // `clutterOnly` mode — the ribbon tessellation is skipped entirely, only the
  // two new keys come back.
  ring: { z: 13, r: 3600 },
  maxChunks: 6, // nearest-win; worst-case guaranteed coverage 2446 m >= every rangeM
  maxBuilds: 2,
  // 16 segments is NOT a taste choice: it is SAT_ROADS.gridSegments, and the
  // bilinear formula is the same one, so a car's ground height and the road
  // ribbon's ground height are computed from the identical 289-sample grid.
  // Any coarser and cars would float above / sink below the road they park on.
  gridSegments: 16,
  sampleBudgetMs: 0.8,
  demZ: 12,
  missMaxTries: 8,
  missRetrySec: 1.5,
  refreshMoveM: 600,
  refreshSec: 2,
  placeCadenceSec: 2, // static pools re-place on the ground-stack cadence
  // AGL gate with hysteresis, ABOVE the tallest pool's own fade so the ring
  // only ever evicts geometry that has already scaled to nothing.
  cullAglOnM: 1500,
  cullAglOffM: 1900,
  // THE OWENS LOCK (see the header table). Applied in the worker.
  minStreetKmPerKm2: 2.0,
  // Per-tile worker caps. maxChunks x maxParkingPerChunk (5,400) is well over
  // the parked pool, so the pool binds and not the stream — but the caps stop
  // a Blagnac tile from serialising 30k anchors nobody can draw.
  worker: { maxParkingPerChunk: 2400, parkingSpacingM: 16, maxPathsPerChunk: 900 },
  trees2: {
    enabled: true,
    maxTrisPerInstance: 96, // budget; the built geometry measures 58
    // MEASURED at P-LEWIS, 120 m AGL, first armed run: the scaffold's 1.62
    // heightMul put the crown's underside (0.36 of total height) BELOW the
    // trunk's top (0.42 of it), so every trunk was inside its own crown and the
    // canopy read as a field of polyhedra hovering ~2 m over the grass — the
    // exact "not immersive" note this round exists to answer. The frame is now
    // authored so the trunk is visible for its bottom 36%.
    trunkFrac: 0.4, // trunk top, as a fraction of total tree height
    // 0.06 → 0.085: at 0.06 a stand's trunk was 0.6 m across under a 10 m
    // crown, i.e. 2 px at the 120 m checkpoint pose and gone at anything
    // steeper. These are STANDS (the R18 semantics), not single trees, so a
    // stouter stem is also the more honest read.
    trunkRadiusFrac: 0.085, // …and its radius, as a fraction of CROWN radius
    heightMul: 2.2, // total tree height = crown radius x this (broadleaf)
    coniferHeightMul: 3.2, // conifers: taller + narrower off the SAME geometry
    coniferWidthFrac: 0.58,
  },
  cars: {
    // rangeM/fade are in WORLD (mercator) units, the PARCEL_HOMES convention.
    parked: {
      enabled: true,
      pool: 1500,
      maxAglM: 1400,
      rangeM: 1500,
      fillFrac: 0.55, // hash-stable fraction of anchors that get a car
      avoidM: 3, // …plus the collision-column radius (anti-dup term 2)
      lenM: [4.1, 5.2], // true metres; width/height derived
      farScale: { startM: 500, endM: 1500, mul: 1.5 },
      altFade: { onM: 900, offM: 1400 },
    },
    moving: {
      enabled: true,
      pool: 300,
      maxAglM: 1200,
      rangeM: 2200,
      speedMps: [8, 17],
      tierMin: 'high',
      perKm: 2.2, // movers per km of admitted centerline (before the pool cap)
      farScale: { startM: 700, endM: 2200, mul: 1.8 },
      altFade: { onM: 800, offM: 1200 },
    },
  },
  poles: {
    enabled: true,
    pool: 900,
    maxAglM: 900,
    rangeM: 900,
    spacingM: 42, // MUST equal SAT_ROADS.night.streetSpacingM — asserted at mount
    heightM: 8.5,
    offsetM: 2.5, // …outboard of the ribbon edge
    juncSuppressM: 16, // no lamp inside this radius of a junction point
    altFade: { onM: 600, offM: 900 },
  },
  // ONE night ramp and ONE material for all three pools. dayFrac/gamma are the
  // EXACT SAT_ROADS.night / SUBURB_NIGHT.houseLights curve, so headlights, lamp
  // heads, the road network and the porch lights all arrive at the same dusk.
  // Sharing the material is not thrift, it is R22's S-defect discipline: every
  // extra material is another program to compile, and a program that compiles
  // after reveal IS the stutter this round exists to kill. Per-part brightness
  // is baked into the emissive atlas instead (headlight > lamp head > tail).
  night: { dayFrac: 0.3, gamma: 1.5, intensity: 2.8 },
};

/**
 * R22 D DEPTH — light lands on the world. Ships BUILT-BUT-OFF pending the
 * user checkpoint (plan §9.3) — certified in BOTH states at W3. catcher:
 * flips SAT_SHADOWS.catcher.enabled (pre-sanctioned one-line move) WITH the
 * AGL + caster-presence gate the catcher's own header demands — mounts only
 * when casters are inside the ortho frustum and AGL < maxAglM.
 * ⚠️ R22 W2 MEASURED CORRECTION (Fable): the W0 scaffold claimed "Owens pays
 * +0 BY CONSTRUCTION" — FALSE. The Owens gate pose sits on Lone Pine, which
 * has 949 building collision columns inside the ortho frustum, so the
 * catcher MOUNTS there: +1 draw when armed (measured 202 total ≤ 261 with
 * everything on; the ceiling holds with margin). Fable ruling: accepted —
 * DEPTH_PASS ships OFF this round, and if the user opts in at checkpoint #3
 * the +1 is inside every ceiling. Raise a minCasters floor only if a future
 * round needs Owens-exact-zero with shadows armed. nearReceive: near-ring
 * LEAF terrain tiles
 * receiveShadow inside SAT_SHADOWS.orthoRadiusM — judged by gpuFrameMs A/B
 * (the R13 rejection was FILL-RATE, invisible to draw gates) + acne review
 * at ridge poses; parcel homes join the receive set; roads stay out
 * (additive depthWrite:false cannot receive). n8ao: high tier only,
 * half-res, its OWN EffectPass appended in Effects.jsx buildPassList
 * (convolution — cannot merge into the existing pass; buildPassList is the
 * single source so it auto-joins the PREWARM warm set); MUST be validated
 * against reversedDepthBuffer (the R19 trap — AerialPerspective's detection
 * is the reference). aerialNear: AERIAL_PERSPECTIVE.startM 800 → nearStartM
 * with a small nearMaxMix (the 0-800 m band has ZERO distance attenuation
 * today); the medium/low content-haze flip is the separate pre-sanctioned
 * §5.4 move. Budgets: n8ao <= +3 draws, <= +1.5 ms Owens / <= +2.5 ms
 * Manhattan gpuFrameMs; nearReceive <= +1.0 ms or it ships off.
 */
export const DEPTH_PASS = {
  enabled: false,
  /**
   * The ground catcher. `maxAglM` is the AGL band above which the disc is
   * pointless (its 900 m rim subtends nothing at cruise and the shadows that
   * would land on it are already sub-pixel); `minCasters` is the OTHER half of
   * the header's demand — the disc only mounts when at least this many shadow
   * CASTERS are actually inside the 1500 m ortho frustum. Owens has zero
   * casters at every altitude (no buildings, no canopy in the near ring), so
   * `minCasters: 1` makes Owens +0 draws BY CONSTRUCTION rather than by
   * winning a count race. `pollHz` is the caster census cadence — a mount is a
   * discrete React transition (it allocates a mesh), never a per-frame call.
   */
  catcher: { enabled: true, maxAglM: 2200, minCasters: 1, pollHz: 2 },
  /**
   * Near-ring terrain receive set. R13 rejected this on TWO grounds; only one
   * survives r185. (a) "a recompile on the hot tile path" — DEAD: three r185
   * carries `receiveShadow` as a UNIFORM (lights_pars_begin.glsl.js:2
   * `uniform bool receiveShadow`), set per-object in WebGLRenderer.js:2687.
   * Flipping it costs one uniform write, never a program. (b) fill rate — the
   * real objection, and the one this flag is measured against (gpuFrameMs A/B,
   * plan §7 budget +1.0 ms). Scope: LEAF tiles only (a subdivided parent draws
   * nothing), inside `SAT_SHADOWS.orthoRadiusM` + `padM` of the player, and
   * only while the shadow rig is actually armed. `maxTiles` is a hard stop so
   * a pathological quadtree can never enlist the whole world.
   */
  nearReceive: {
    enabled: true,
    padM: 200, // frustum radius + this: a tile straddling the rim still receives
    maxTiles: 48,
    pollHz: 6, // sweep cadence; leaves change far slower than frames
    parcelHomes: true, // R20 parcel instancer joins as a RECEIVER (never a caster)
  },
  /**
   * N8AO (n8ao@1.10.3, already a transitive dep — no package.json move).
   * Satellite + HIGH TIER ONLY, half-res, its own Pass at the HEAD of the
   * chain (AO must darken the scene colour before bloom reads luminance).
   *
   * REVERSED DEPTH — see components/fly/N8AO.jsx for the full derivation. Two
   * upstream defects had to be closed: n8ao's auto-detect reads
   * `renderer.capabilities.reverseDepthBuffer`, a property that does not exist
   * in three r185 (it is `reversedDepthBuffer`, and the string `reverseDepth`
   * appears ZERO times in every three build file), so the detect never fires;
   * and `configureHalfResTargets()` never injects `#define REVERSEDEPTH` into
   * the depth-downsample material even when the rest of the chain has it.
   *
   * DRAW COST is 6-7 calls, not the plan's "+3" estimate — n8ao's pass is
   * SIX internal fullscreen quads (downsample, AO, blur x denoiseIterations,
   * accumulate, composite, copy). `denoiseIterations: 1` buys the cheapest
   * honest configuration. Measured deltas + the ceiling arithmetic are in the
   * D report; the frozen ceilings (Owens 261 / sat 375) are what bind.
   */
  n8ao: {
    enabled: true,
    halfRes: true,
    aoRadius: 24, // world metres
    // n8ao's own default. MEASURED at P-LEWIS/Manhattan the raw AO buffer runs
    // 240-255/255 (0-6% occlusion) at these altitudes, so intensity is what
    // decides whether the effect reads at all: pow(0.95, 2.2) darkens a crease
    // 11%, pow(0.95, 5) darkens it 23%. Pure taste, and it is exactly what
    // user checkpoint #3 is for — the value is a one-line move.
    intensity: 5.0,
    distanceFalloff: 1.0,
    aoSamples: 16,
    denoiseSamples: 8,
    denoiseIterations: 1, // 2 upstream; each iteration is a whole extra draw
    denoiseRadius: 12,
    colorMultiply: true,
    screenSpaceRadius: false,
    depthAwareUpsampling: true,
    selfWarm: true, // compile the four quads at construction (prewarm can't reach a Pass)
  },
  /**
   * The 0-800 m band has ZERO distance attenuation today: AERIAL_PERSPECTIVE's
   * smoothstep starts at `startM` 800, so everything nearer is mathematically
   * untouched. This adds a SECOND, much weaker band under it. Implemented
   * inside AerialPerspective.jsx (module setters), so FlyScene's -50 feed is
   * untouched — and the near term is compiled into the fragment shader ONLY
   * when this flag is armed at module load, which makes the flag-off program
   * TEXT-IDENTICAL to R21's rather than merely arithmetically identical.
   */
  aerialNear: { enabled: true, nearStartM: 420, nearMaxMix: 0.1 },
  /**
   * The cross-charter seam (plan §6 C, last bullet): C ships ALL clutter
   * `castShadow:false`, and D owns the flip with per-flip gpuFrameMs. C's
   * meshes are not merged in W1, so the mechanism is MARKER-DRIVEN rather than
   * import-coupled: any Object3D carrying `userData.r22Caster = <kind>` is
   * enlisted when its kind's flag is on. W1 numbers are measured against
   * stand-in casters (`__flyCasterStandIn`); W2 re-measures post-C merge.
   */
  casters: { trees: false, carsParked: false, carsMoving: false, poles: false },
};

/**
 * ROUND 22.1 (A "FLASH") — STEP_SAFE: the quality ladder must never present a
 * frame the frame loop did not draw.
 *
 * THE DEFECT (user report, production build, one frame at 60 fps). A DPR step
 * replaced the whole 3D world with a uniform pale field for exactly one
 * presented frame, with the right 1/6 of the canvas holding the PREVIOUS
 * frame's pixels. 1.25/1.5 — the ladder's first rung ratio at
 * devicePixelRatio 1.5 — is exactly the fraction of the canvas width that was
 * updated.
 *
 * THE MEASURED ORDERING (scripts/r22p1-a-probe.js, trace rows verbatim; every
 * row carries inRaf:false):
 *
 *   t+0.0 ms  PerfGovernor.useFrame -> applyDpr -> React setDpr   [INSIDE rAF]
 *   t+6.0 ms  gl.setPixelRatio(1.25)            inRaf FALSE   <- new task
 *   t+6.7 ms  canvas.width  1920 -> 1600        inRaf FALSE   <- REALLOC+CLEAR
 *   t+7.1 ms  canvas.height  990 ->  825        inRaf FALSE   <- REALLOC+CLEAR
 *   t+9.3 ms  composer.render()                               <- 1 frame drawn
 *             with composer buffers 1920 wide into a 1600-wide drawing buffer
 *   t+22.5 ms composer.setSize(1280,660)        inRaf FALSE   <- 15 ms LATER
 *
 * So r3f's DPR path reallocates (and therefore CLEARS) the drawing buffer in a
 * plain task, between animation frames, and the composer catches up a whole
 * frame later in a passive effect. That leaves TWO windows in which the
 * compositor can present something the frame loop never drew at the current
 * size: the cleared buffer itself, and the one composed frame per step whose
 * post-chain buffers disagree with the drawing buffer (measured: exactly 1 per
 * step, 12/12 forced steps).
 *
 * THE FIX. `applyDpr` no longer writes React state directly — it records a
 * PENDING dpr, and a useFrame inside the canvas applies renderer.setPixelRatio
 * + renderer.setSize + composer.setSize and only then lets the SAME animation
 * frame draw (the composer renders at priority 1, this rig at framePriority).
 * The React catch-up write happens in the same tick; when r3f's own store
 * subscriber re-applies the identical numbers it is a genuine no-op —
 * assigning an UNCHANGED value to canvas.width does not reallocate (measured
 * in Chromium: same-value assignment preserves the buffer, different-value
 * clears it to opaque black).
 *
 * enabled:false ⇒ the governor calls setDpr exactly as R22 did and the rig is
 * not mounted: the one-line revert contract. The legacy PerformanceMonitor
 * branch (PERF_GOVERNOR.enabled:false) is untouched in BOTH states — it steps
 * DPR with a functional setState that has no pending-value seam.
 */


/**
 * ROUND 22.1 (C "FLASH") — FLASH_GUARD: the one-frame white flash.
 *
 * THE DEFECT. On the shipped build, roughly one composed frame in 1,600 is
 * replaced by a near-full-screen uniform pale field with a dead-straight
 * vertical boundary and the live world beyond it. The user caught it on video
 * at Powell OH, 233 m AGL. The next frame is normal.
 *
 * THE CAUSE, measured (scripts/r22p1-c-flash.md §3). It is ONE zero-area
 * triangle inside a streamed satellite-building chunk. A drawRange binary
 * search over a chunk's 109,503 indices found that indices [0, 61410) render
 * black and the single triangle at [61410, 61413) paints the entire pale
 * field. Its three vertices are collinear — x and y byte-identical, z spanning
 * 5 m. A census (probe 12) then found that EVERY large chunk carries 6–9 %
 * exactly-zero-area triangles, in two kinds: ~99.9 % coincident (two vertices
 * byte-identical — a wall quad extruded over a zero-length footprint edge, so
 * duplicate consecutive OpenFreeMap footprint points) and ~2 per chunk
 * collinear-but-distinct, which is the kind that was caught painting.
 *
 * WHY IT DRAWS. A zero-area triangle is mathematically invisible, but its
 * rasterization is decided by the sign and magnitude of an area determinant
 * that is ~0 — i.e. by the last bits of the projected coordinates. The
 * building material is `side: DoubleSide` (sat buildings are open shells), so
 * backface culling never removes the half a winding test would. The anchor
 * bend adds a per-vertex float32 offset (`bendD²·uBendK`) that perturbs the
 * projection just enough to tip that determinant: setting `uBendK = 0` or
 * moving `uBendCenter` onto the camera collapses the pale to zero, while the
 * material colour, both lights, the scene fog, the environment, the cull fade
 * and the content haze are all inert.
 *
 * NOT A RACE. The pale reproduces on demand from a frozen frame — same
 * matrices, same uniforms. It is a pose-dependent numerical condition: bendD
 * changes every frame as the aircraft moves, and only at some poses does the
 * determinant tip. That is why it is rare, why it lasts exactly one frame, and
 * why no fixed-pose gate in the fleet has ever caught it.
 *
 * THE FIX. Drop zero-area triangles when a chunk's geometry is assembled. A
 * triangle with no area contributes no pixels when it behaves, so this is
 * content-neutral by construction — but it is NOT triangle-count-neutral, and
 * that is deliberate and measured, not an oversight: index counts fall ~6–9 %
 * on dense chunks. Nothing in the fleet asserts an exact sat-building index
 * count; the tris budgets are ceilings and this only ever lowers them.
 *
 * WHY AN AREA TEST AND NOT A POINT DEDUPE. A consecutive-duplicate dedupe on
 * the footprint ring would remove the coincident 99.9 % and MISS the
 * collinear-but-distinct triangle that was actually caught painting the
 * screen. The test has to be on area.
 *
 * WHY POST-DRAPE. The filter runs engine-side on the final draped positions,
 * so it also catches any degeneracy the drape itself introduces. The worker is
 * untouched — WORKER_PROTOCOL does not move.
 *
 * Revert contract: `enabled: false` ⇒ the index buffer is used verbatim, one
 * branch, byte-identical to R22.
 */


/* ============================== ROUND 23 =================================
 * "Night Alive" — blocks pre-seeded by Fable at plan time (FLY_ROUND23_PLAN
 * .md), filled by their owners: A NIGHT-TRUTH below, B CITY-LIGHT after it.
 * C (cert) owns neither block and touches neither.
 * ========================================================================= */

/**
 * ROUND 23 (A NIGHT-TRUTH) — the night-regression block.
 *
 * Scope: FIXES ONLY. New night VISUALS belong to B's `NIGHT_CITY_R23`; nothing
 * here adds a light, a draw or a mesh. Everything in this block exists to undo
 * a mechanism that is measurably removing light that R21 certified as present.
 *
 * --- hazeNight: the content haze had no night term -------------------------
 *
 * THE DEFECT (R23 A, measured — scripts/r23-a-tiernight.json).
 * `AERIAL_PERSPECTIVE.content` shipped `enabled:false` from R19 through R21 and
 * was flipped ON at `minTier:'medium'`, `max:0.55` in R22 W3 (sanction §5.4).
 * Its strength is a pure function of DISTANCE — it reads no sun, no elevation,
 * no `nightFrac`. Measured at a pinned deep-night clock on the user's world:
 *
 *     tier medium, sunFrac 0 (deep night) -> contentHaze 0.55
 *     tier medium, sunFrac 1 (noon)       -> contentHaze 0.55   <- identical
 *
 * By day that is correct aerial perspective: the mix target is the bright rim,
 * so distant content recedes into haze. At night `_atmoRim` is the deep-night
 * keyframe `#101a30`, so the SAME 0.55 mixes the city toward dark navy — and
 * the injection site (`world-bend.js`, after the lighting chunks, on
 * `gl_FragColor`) means it pulls EMISSIVE WINDOW LIGHT down with everything
 * else, on precisely the two variants that carry the city's night read
 * (sat-building + sat-skyline).
 *
 * WHY NO GATE CAUGHT IT (the R19 §7 lesson, third occurrence — and this time
 * proven by a paired leg, not argued): `scripts/_boot.js` pins
 * `__flyAerialOverride = 0` fleet-wide and FlyScene multiplies the content gate
 * by it, so every harness forces the identity path. `verify-aerial` is the ONE
 * un-pinner — and it runs `setQualityTier('high')`, where the `!highTier` gate
 * excludes the term by construction. The single un-pinner runs at the one tier
 * where the feature cannot exist. Control, same build/pose/clock: user
 * condition 0.55 in every night cell, fleet condition 0.00 in every cell.
 *
 * THE FIX. Retire the haze as the city lights arrive, on the SAME ramp shape
 * the windows and the road network already use (`SAT_BUILDINGS.night.dayFrac` /
 * `.gamma`), so the two hand off to each other instead of fighting:
 *
 *     nightT = clamp01(1 - sunFrac/dayFrac) ** gamma      // 0 by day, 1 deep night
 *     haze  *= 1 - retire * nightT
 *
 * At `retire: 1` the night haze is exactly 0 — which is R21's certified night
 * behaviour restored EXACTLY (the term was `enabled:false` then) — while noon
 * keeps R22's shipped 0.55 bit-for-bit. It is a night-only change by
 * construction, so every daylight gate is untouched by arithmetic, not by luck.
 *
 * `retire` is a knob rather than a hard revert because "should a night city
 * veil at all?" is a taste question B/Fable may want to answer differently
 * (some real veiling at 8 km is defensible). It is NOT a taste question whether
 * a 55% dark-navy wash should sit on a city nobody ever measured — that is the
 * defect.
 *
 * ROLLBACK: `enabled:false` restores the shipped R22 behaviour exactly (the
 * multiplier is never computed and never applied), which is the flag-off
 * byte-identity contract. Owens: this fix can only ever REMOVE a mix term, so
 * it adds no draw, no tri and no lit pixel anywhere — the desert stays dark by
 * construction.
 */
export const NIGHT_TRUTH_R23 = {
  enabled: true,
  hazeNight: {
    enabled: true,
    // Retire fraction at full night. 1 = the haze is exactly 0 at deep night
    // (R21's certified state). Lower it to leave some night veiling.
    retire: 1.0,
    // The ramp shape. Deliberately the SAME numbers as SAT_BUILDINGS.night so
    // the haze retires on exactly the curve the windows come up on; they are
    // read as defaults here rather than imported so a future divergence is a
    // visible edit, not a spooky action at a distance.
    dayFrac: 0.3,
    gamma: 1.5,
  },
  /**
   * Read-only night telemetry on `__flyStats.night` (dev builds only). No
   * product behaviour, no draws — this is the instrument that makes the ONE
   * thing R23 A could not measure (which quality tier a real machine resolves
   * to, and what that does to the night chain) answerable in a single read on
   * the user's own hardware. `hz` is the publish cadence.
   */
  telemetry: { enabled: true, hz: 2 },
};

// ---------------------------------------------------------------------------
// ROUND 23 (B "CITY-LIGHT") — NIGHT_CITY_R23. The enhancement half of "Night
// Alive": the FLY_ROUND22_HANDOFF §1 deltas that address LIGHTS (delta 3 road
// life, delta 2b window variance) plus the medium-tier night PROPOSAL. It is
// deliberately ONE block with sub-flags — every knob a night look is allowed
// to move lives here, so a revert is one boolean and a re-sweep never edits an
// R16/R19-swept value in place.
//
// SHIPS `enabled: false`. Flag-off is the REVERT CONTRACT and it is
// STRUCTURAL, not arithmetic: every consumer takes the R19 code path verbatim
// (same generated GLSL, same program cache key, same uniform values), so the
// disarmed tree is byte-identical to base by construction rather than by
// measurement. Armed, the road and building night variants compile their own
// '-r23' keys (see the world-bend.js registry header).
//
// ARMING (lib/fly/night-city.js — the R22 DEPTH_PASS `__flyDepthArm` idiom):
//   window.__flyNightCityArm = 1 → on, 0 → off, undefined → this constant.
// The arm is read at material-APPLY time (that is where the shader source is
// chosen), so an A/B leg that changes the SOURCE re-boots; every knob below is
// a live uniform, so a knob A/B is one page.evaluate (window.__flyNightCity).
export const NIGHT_CITY_R23 = {
  enabled: false, // ships OFF — Fable flips after review (plan §4B)

  /**
   * DELTA 3 — ROAD LIFE AT NIGHT. The R16 sweep calibrated `night.intensity`
   * 1.15 → 2.4 and R19 (C) added the cls 5-6 streetlight envelope; both are
   * load-bearing history and are NOT edited. These knobs SHADOW them while
   * armed — applyBendRoadSat writes these into the same uniforms instead — so
   * the knob A/B against the swept baseline is literally "set these back to
   * {2.4, 0.24, 0.34, 1.6, 260} and re-shoot" (scripts/r23-b-roadsweep-*.json).
   */
  roads: {
    enabled: true,
    // THE RE-SWEEP (measured — see the report's per-knob table). The R16 value
    // was swept at a Manhattan pose where building occlusion hides most of the
    // street web; the handoff's complaint ("nearly invisible at this pose") and
    // the user's are the same complaint.
    intensity: 3.5, // steady network glow at full night (R16 swept: 2.4)
    // Suburban parity, re-measured on top of the new intensity. R19 sized these
    // so cls 5/6 land at ~0.70 effective weight; the same target against the
    // brighter network puts them a touch higher — a suburb at night is mostly
    // streetlights and almost nothing else.
    streetGain: { c5: 0.3, c6: 0.42 }, // R19 swept: { c5: 0.24, c6: 0.34 }
    // Lamp pools: R16 baked these as compile-time constants (STREET_DOT_GAIN /
    // STREET_DOT_SHARP). Armed they become live uniforms, so the pool can be
    // swept without a source edit; the disarmed path still emits the literals,
    // so nothing about the R19 program changes.
    lamp: { gain: 1.9, sharp: 210 }, // R16 literals: 1.6 / 260 (sharp ↓ = wider pool)
    // Headlight dash trains (cls 1-3) — the R16 term, re-swept.
    stream: { boost: 2.9, dashLenM: 380, dashDuty: 0.34, dashSpeed: 0.12 },
    /**
     * THE TWO-COLOUR TRAFFIC TERM (handoff delta 3's "warm headlights one
     * direction, red tails the other"). It rides INSIDE the one road material —
     * an ADDITIVE colour written after the class-weighted gain — so it costs
     * zero draws and zero geometry. `boost: 0` is the exact identity.
     *
     * LANES: the ribbon carries no side attribute from the worker, but
     * `pushSatRoadQuads` writes every quad as (a+n, a−n, b+n, b−n), so global
     * vertex-index PARITY is the side — SatRoadEngine derives `aRoadSide`
     * client-side (+1/−1) with no worker payload change and no protocol bump.
     * A missing attribute reads 0 ⇒ both streams at half weight ⇒ fail-blended,
     * never fail-wrong.
     */
    traffic: {
      head: '#ffe9c0', // headlights: warm white, running with +arc
      tail: '#ff4530', // tail lights: red, running against it
      boost: 1.35, // 0 = IEEE identity (the term contributes literally nothing)
      dashLenM: 300, // wavelength of ONE vehicle packet
      dashDuty: 0.22, // lit fraction of the wavelength (tighter than the glow dash)
      speed: 0.16, // wavelengths/sec (head runs +, tail runs −)
      lanes: 1, // 0 = both colours across the whole ribbon, 1 = split by side
    },
  },

  /**
   * DELTA 2b — WINDOW VARIANCE. The R15 night atlas is ONE 512² texture tiled
   * in facade metres across every building in the city, so its 8×8 lit/dark
   * pattern repeats on every wall — "density is plausible… now uniform across
   * the whole frame" (handoff §0). The fix is per-BUILDING, and the
   * per-building identity already exists as an attribute: `aBendAnchor`, the
   * footprint centroid. Hashing it in the fragment gives every building its own
   * stable random with no new attribute, no worker change, no second texture.
   *
   * DAYLIGHT IS UNTOUCHED BY CONSTRUCTION: every term below lands inside
   * `<emissivemap_fragment>`, and the layer holds `emissiveIntensity` at 0
   * whenever the sun is up (SatBuildingEngine.setNightMix) — anything
   * multiplied into a zero emissive is zero. No daylight gate can move.
   */
  windows: {
    enabled: true,
    // (a) DE-REPEAT: shift the emissive lookup by a per-building whole number of
    // atlas CELLS. Quantising to cells is what keeps the R15 roof invariant
    // exact — neutralUV 0.25 × cols 8 = 2.0 is a cell boundary, and boundary + k
    // cells is still a boundary, i.e. still the solid background texel that makes
    // roofs textureless at every distance. 0 = no shift.
    phase: 1,
    // (b) BRIGHTNESS SPREAD: a per-building multiplier on the night emissive, so
    // the city stops being one uniform sheet of light. { min: 1, max: 1 } is the
    // identity.
    gain: { min: 0.45, max: 1.55 },
    // (c) DARK BUILDINGS: the handoff's "dark floors between bright clusters".
    // A hash-stable fraction of buildings sit at `darkGain` — the office block at
    // 2 a.m. with the cleaners gone. 0 = every building lit (the R15 read).
    darkFrac: 0.22,
    darkGain: 0.08,
    // (d) TINT SPREAD: per-building warm↔cool jitter around the atlas tint, so
    // one block reads sodium-warm and its neighbour fluorescent-cool. 0 = the
    // single SAT_BUILDINGS.night.color across the whole city.
    tintJitter: 0.18,
  },

  /**
   * THE TIER QUESTION (plan §4B — "may be the single highest-leverage change of
   * the round"). Night windows are `SAT_BUILDINGS.night.minTier: 'high'`, a
   * 2026-07 perf call made for a much lighter world. If the live session settles
   * at medium — which R22's heavier terrain makes likely and which NO night gate
   * has ever measured — the city has no window lights at all: the user's "very
   * few show lights in windows" is what the design DOES at medium.
   *
   * A PROPOSAL, measured and shipped OFF inside an already-off block: armed, it
   * lowers the night gate to `nightMinTier`. Never flipped silently — the
   * measured cost is in the B report and the default is Fable's call.
   */
  tier: {
    enabled: true,
    nightMinTier: 'medium', // SAT_BUILDINGS.night.minTier stays 'high', untouched
  },
};

// ===========================================================================
// ROUND 24 "MOTION HOLD" — the scaffold (D).
//
// THE DEFECT THIS ROUND CLOSES, in the user's words (2026-08-15, live
// machine): in SATELLITE, "buildings and shrubs/vegetation appear/disappear,
// the satellite ground plane itself glitches, worst when moving fast" — and
// "we've tried to solve this multiple times".
//
// WHY IT SURVIVED R21, R22, R22.1 AND R23 (Wave-1 D, §5): every certification
// pass was blind to it BY CONSTRUCTION, not by bad luck.
//   · scripts/_boot.js:86 sets `__flyTerraPin = 1` FLEET-WIDE — ~30 of ~35
//     harnesses AND BOTH SOAKS measure the R21 terrain, not the shipped one
//     (soak-fly.js:62 un-pins only __flyGovPin).
//   · verify-flicker.js:1 is titled "does a FROZEN scene hold still?" and
//     imports bootFly WITHOUT unpinPins (:83) — the one visual-stability gate
//     is pose-frozen and fully pinned.
//   · verify-stability.js:655 orbits at a FIXED point: rotation only, so no
//     ring translation, no keep-set churn, no heal-counter reset — and, per
//     R21's own merge note (88587f7), "speed 0 = bit-identical centre", i.e.
//     the velocity lookahead is EXACTLY ZERO in every harness that asserts.
//   · verify-terra.js:287 says it out loud: "A 350 kt aeroplane crosses a z17
//     tile in under a second, so an unfrozen 'settle' measures travel" — and
//     then FREEZES the aeroplane (:289-295).
// The invisible class is therefore: any defect needing speed > 0 on the
// SHIPPED R22 terrain whose observable is appearance/disappearance rather
// than frame time, triangles, draws or heap. That is the whole user report.
//
// Every block below is one-flag revertible and every flag-off path must be the
// VERBATIM prior expression (the R22 byte-noop discipline). Owners tune values
// only inside their own block; D owns this scaffold region.
// ===========================================================================

/**
 * R24 A TERRA — TILE_HOLD. Closes A-R1/A-R2 (= Wave-1 D theory T1), the
 * confirmed root of the ground-plane glitch and a large share of the building
 * blinks.
 *
 * MECHANISM (vendored three-tile 0.12.1, upstream behavior, unprotected since
 * the library was adopted — R21 never touched this layer; its last pre-R22
 * commit is R19's 751625c):
 *   vendor/three-tile/index.js:276  `_getDistRatio` returns dist/size × 0.8 in
 *     frustum and × 5 out of it — a 6.25× DISCONTINUITY the instant a tile
 *     leaves the view.
 *   :265  `_LODEvaluate` subdivides at `ratio <= T` and merges at `ratio > T`
 *     — the SAME threshold both ways, i.e. ZERO hysteresis at the boundary.
 *   :211/:242  a subdivided parent released its own model at :321, so the
 *     out-of-frustum guard does not stop it: LOD() runs and returns MERGE.
 *   :331  `_removeSubTiles` then DOWNLOADS the parent before committing, and
 *     :190-204 `unloadSubTiles`/`unloadModel` DISPOSE every fine descendant.
 * A tile that subdivided satisfied 0.8·d/s <= 0.86 ⇒ d/s <= 1.075; out of
 * frustum its ratio is 5·d/s, which clears 0.86 for any d/s > 0.172. So
 * ESSENTIALLY EVERY SUBDIVIDED TILE THAT LEAVES THE FRUSTUM IS DESTROYED, and
 * turning back re-descends from the coarse leaf. R22 made it worse on both
 * axes: +1 imagery level (z17→18) and +1 DEM level (15→16) = one more level to
 * destroy per turn, and `lodBailFix` removed upstream's DFS bail, which had
 * been an accidental throttle on merge/subdivide churn while the loader was
 * saturated (which, at speed, is permanently).
 *
 * This is also the mechanism behind R22.1 close ledger F11 ("a second visit to
 * a pose does not re-refine, with the loader IDLE") and behind the verify-terra
 * gate (2) camTileZ 10↔13↔18 swing that F10 dismissed as an instrument: the
 * tile really merged, so `getGroundAt().tileZ` really answers coarse.
 *
 *   mergeDwellMs    — a merge must be WANTED continuously for this long before
 *                     it destroys anything; a tile that comes back inside the
 *                     window keeps its children. The release is patch #6a's
 *                     own: `Tile.LOD` clears `_mergeWantSince` on ANY non-merge
 *                     evaluation (`if (s !== 2)`), so re-entering the frustum
 *                     re-arms the clock from zero.
 *                     (CORRECTED post-review — this line previously credited
 *                     the release to `unlockOnReject`, which is patch #7 and
 *                     touches the stamp only on the `_removeSubTiles`
 *                     REJECTION path, never on frustum re-entry. Caught by
 *                     A TERRA reading the scaffold against the vendored source.)
 *   frustumPenalty  — the ×5 above, made a constant instead of a literal so it
 *                     can be swept. NOT swept this round (deferred, plan §7).
 *   lodHysteresis   — subdivide/merge threshold split. 1.0 = IDENTITY, i.e.
 *                     the shipped state is dwell-only; arming it is deferred to
 *                     R25 so this round moves one mechanism at a time.
 *   raster          — A's timeout/retry/backoff for the Esri raster path
 *                     (terrain-engine.js / raster-cache.js), the R21 P2
 *                     reason-coded-retry idiom applied to imagery+DEM.
 */
export const TILE_HOLD = {
  enabled: true,
  mergeDwellMs: 2000,
  frustumPenalty: 5,
  lodHysteresis: 1.0,
  unlockOnReject: true,
  raster: { timeoutMs: 12000, retries: 2, backoffBaseMs: 800 },
}; // owner A

/**
 * R24 B STREAM — RING_HOLD. Closes B-F-B1 (= Wave-1 D theory T2): the actor
 * ring's nearest-N membership has NO hysteresis and NO fade.
 *
 * MECHANISM: sat-building-engine.js:874-893 sorts candidate z14 tiles by
 * squared distance from the (lookahead-shifted) centre, `slice(0, maxChunks)`,
 * and then `if (!keep.has(key)) this._evict(key, chunk)` — a chunk that
 * crosses the rank-12/13 boundary is destroyed instantly and re-fetched from
 * the worker on the way back, i.e. a 2.7 km block of buildings blinks.
 * SAT_BLDG_FADE cannot help: it is wired ONLY to the ALTITUDE cull
 * (sat-building-engine.js:826, `offAglM`), never to the horizontal ring.
 *
 *   keepHysteresis  — rank slack: a resident chunk survives to rank
 *                     maxChunks + this before it is dropped.
 *   minResidencySec — floor on how briefly a chunk can live, so a centre that
 *                     jitters across a bisector cannot strobe it.
 *
 * DEFERRED THIS ROUND (plan §7): the DEATH FADE. Fading an evicting chunk out
 * would need a shader term on the streamed materials, and a cache-key move is
 * exactly what this round must not spend (five R18 hashes + the R19/R20 keys
 * are frozen). Hysteresis + residency reduce the EVENT RATE without touching
 * one byte of GLSL; the fade is an R25 seed.
 */
export const RING_HOLD = {
  enabled: true,
  keepHysteresis: 2,
  minResidencySec: 4,
}; // owner B

/**
 * R24 B STREAM — LEAD_SAFE. Closes B-F-B2: R21's velocity lookahead
 * (STREAM_KEEPER.lookahead, sat-building-engine.js:514-521) offsets each
 * engine's ring centre by min(speed × 2.5 s, 0.35 × ringR) along a 0.6 s
 * velocity EMA. For the BUILDING ring that is a tuned trade; for the SHORT
 * rings it silently breaks the coverage guarantee — a lead comparable to the
 * ring radius walks the ring off the player, so veg/clutter thin out or vanish
 * ahead of the aircraft exactly when it is moving fastest.
 *
 * And the fleet is structurally blind to it: R21's own merge note (88587f7)
 * records "speed 0 = bit-identical centre", so a feature that only exists at
 * speed has never been exercised by a gate that asserts appearance.
 *
 * capByEngine — per-engine absolute metre cap on the lead, re-derived by B's
 * bisection sim against each ring's own radius. Units are metres; an engine
 * absent from the map keeps the STREAM_KEEPER fraction unchanged.
 */
export const LEAD_SAFE = {
  enabled: true,
  // THE DERIVATION (B, W2). The scaffold carried B's Wave-1 numbers, which were
  // single-point reads off a 20 u radial scan and were flagged as such. These
  // are the EXACT bisection's answers — `scripts/r24-b-ringhold.mjs --derive`,
  // which computes the guaranteed radius as the closest-point distance to the
  // nearest NON-KEPT grid cell (exact, no scan resolution) over 17×17 player
  // positions inside one tile × 72 lead bearings, then bisects the lead:
  //
  //   ring                     G(lead 0)   G(0.35·r)   must cover        CAP
  //   satVeg    z14 r3600 /9      2417        1164      2400 distFade      48
  //   satClutter z13 r3600 /6     2885        1646      2200 moving.range 746
  //
  // The G(lead 0) column is the load-bearing validation: it reproduces both
  // shipped invariants — SAT_VEG's "endM is inside the guaranteed-coverage
  // radius" (the veg one to the unit: 2417 ≥ 2400, true by 17 u) and CLUTTER's
  // "guaranteed coverage 2446 m >= every rangeM" (2885 ≥ 2200). A model that
  // did not reproduce the un-led world would not be evidence about the led one.
  //
  // THE CLUTTER FIGURE DOES NOT MATCH TO THE UNIT AND SHOULD NOT (D's review,
  // B3): the model reads 2885 where that comment says 2446, because 2446 is a
  // z14 tile span (WORLD_SIZE / 2^14) and CLUTTER.ring.z is 13, whose span is
  // 4892. The shipped comment therefore UNDERSTATES its own ring's guarantee by
  // half a tile. The discrepancy is in the conservative direction — every
  // decision ever sized against 2446 assumed less coverage than the ring
  // actually has — so nothing built on it was unsafe, and the cap below is
  // bisected against the corrected geometry, not against the prose. Fixing the
  // CLUTTER comment itself is R25's (it is C CLUTTER's block, and this round
  // does not edit another owner's constants).
  capByEngine: {
    // 48: this ring's fade constant sits 17 u inside its own lead-free
    // guarantee, so there is almost no slack to spend and the lookahead is
    // effectively retired here. That is the correct trade THIS round — the
    // lookahead buys stream latency, the guarantee buys "a tree never vanishes
    // at full scale" — but the better fix is more coverage, not less lead:
    // raising SAT_VEG.maxChunksByTier.high 9 → 12 would buy the lead back and
    // costs stream bandwidth, not draws (the canopy is one pooled draw either
    // way). Named for R25 rather than spent unmeasured here.
    satVeg: 48,
    satClutter: 746,
    // The three long rings have NO per-instance consumer range — nothing fades
    // on distance-from-player — so there is no invariant for a lead to break
    // and each cap is set to EXACTLY its present effective maximum
    // (0.35 × ringR). LEAD_SAFE is therefore a PROVEN NO-OP on these three, and
    // the entries exist so that a future change to a ring radius cannot
    // silently re-open the hole this block closed for veg and clutter.
    satBuildings: 1540, // 0.35 × 4400 (SAT_COVERAGE.high.ringM)
    satRoads: 4200, // 0.35 × 12000 (SAT_ROADS.ring.r)
    // 4900, not the scaffold's 4200: 0.35 × 14000 is 4900, and 4200 would have
    // been a silent 14 % tightening derived from nothing. The bisection does
    // NOT model this ring — its chunks are groupN×groupN BLOCKS, not tiles — so
    // a tighter number here would be a guess dressed as a measurement.
    satSkyline: 4900, // 0.35 × 14000 (SAT_SKYLINE.ring.r)
  },
}; // owner B

/**
 * R24 B STREAM — POOL_FAIR. Closes B-F-B3: the pooled instancers allocate
 * their slot tables nearest-first from a table that is re-selected whenever the
 * resident-chunk signature moves, so at speed the far half of a pool can be
 * starved by whichever chunks happen to resolve first — the visible symptom is
 * a pool that fills in unevenly and re-shuffles as the ring translates.
 * Fair-share slot allocation across resident chunks; no new pools, no new
 * draws, and the Owens invariant (nothing placed ⇒ no draw) is preserved.
 */
export const POOL_FAIR = { enabled: true }; // owner B

/**
 * R24 B STREAM — COMMIT_BUDGET. Closes R22.1 close-ledger F3 = Wave-1 D theory
 * T3 = C's M-item on the same code: `SatVegEngine._commitPending` and
 * `SatClutterEngine._commitPending` are the only streaming engines with NO
 * per-frame finalize cap, so they can flip many chunks ready in ONE frame and
 * force every downstream pooled layer's signature to change on the same tick.
 * B found it, C found it independently, and it is ONE fix — B owns it.
 *
 * finalizePerFrame — the budget every other engine already has.
 */
export const COMMIT_BUDGET = {
  enabled: true,
  finalizePerFrame: 1,
}; // owner B

/**
 * R24 C MOTION — MOTION_R24. Closes C-M1/M2/M3: the surface layers key their
 * cadences and their grades off quantities that are wrong under motion.
 *
 *   aglTruth  — veg/clutter read a RAW AGL that R22's own SETTLE_CALM already
 *               had to damp for the visible ground (groundElevVis ~384 →
 *               ≤4 m/frame). Same truth, one source, so a DEM refinement step
 *               can no longer teleport an AGL-gated layer.
 *   grades    — SAT_QUILT / micro-detail grade on raw AGL too, so the same
 *               step re-grades the whole frame; they move onto the damped
 *               value. Uniform writes only — NO shader text, NO cache key.
 *
 * BUILT-BUT-OFF, on C's own measure-first ruling and the DEPTH_PASS precedent
 * (R22 shipped that pass off pending a user checkpoint rather than flipping an
 * unmeasured default):
 *   elevGate    — refuse to commit an elevation from a tile shallower than
 *                 minTileZ. Correct in principle; the risk is refusing forever
 *                 over genuinely coarse coverage, which is the R19 Owens class
 *                 of mistake. OFF until measured at a controlled pose pair.
 *   elevSlew    — rate-limit ground elevation (slewMps) with a snap escape
 *                 (stepSnapM) and a dt floor (dtFloorSec). OFF: a slew that is
 *                 too slow reads as the aircraft sinking into terrain.
 *   paceBySpeed — scale the 2 s wall-clock refresh cadences by ground speed
 *                 (refMps reference, minCadenceSec floor). This is the honest
 *                 fix for "a 2 s cadence is a 500 m cadence at 250 m/s", but it
 *                 raises worker load exactly when the loader is most saturated,
 *                 so it does not ship on an argument.
 */
export const MOTION_R24 = {
  enabled: true,
  aglTruth: { enabled: true },
  grades: { enabled: true },
  elevGate: { enabled: false, minTileZ: 11 },
  elevSlew: { enabled: false, slewMps: 80, stepSnapM: 120, dtFloorSec: 0.05 },
  paceBySpeed: { enabled: false, refMps: 120, minCadenceSec: 0.35 },
}; // owner C

// ===========================================================================
// ROUND 25 "Front Door & Clear Sky" — W0 owner blocks (orchestrator scaffold).
// Plan: FLY_ROUND25_PLAN.md. Every master flag ships `enabled:false` here and
// is byte-identity when off; each owner flips ONLY its own block on its own
// branch once its gates are green. Edit ONLY your own block.
//   A FRONT DOOR   — FRONT_DOOR, VISUALS
//   B FLIGHT PLAN  — FLIGHT_PLAN
//   C SKY          — R25_SKY
//   D GROUND       — R25_GROUND
//   E CERT         — R25_CERT
// Visuals contract: every C/D decision point (shader text, program cache key,
// CPU uniform write, allocation) goes through r25On(block, sub) in
// lib/fly/visuals-profile.js = block.enabled && sub.enabled !== false &&
// the live profile is 'enhanced'. Classic therefore IS the flag-off tree.
// ===========================================================================

/** A: the title screen (DOM at z-45 over BootScreen z-40, under hangar z-60) + title flyby orbit. */
export const FRONT_DOOR = {
  enabled: true, // A: flipped on r25/a once verify-r25-front-door + verify-r25-title read green
  titleZ: 45,
  bootCompact: true,
  exitToTitle: true,
  // pitchDeg (A): the look-down angle toward the orbit centre (the look point
  // never sinks below the centre's ground) — 16° keeps the horizon in frame.
  orbit: { periodSec: 240, reducedMotionPeriodSec: 900, radiusM: 2600, aglM: 900, minAglM: 350, fovDeg: 52, easeSec: 2.5, pitchDeg: 16 },
}; // owner A

/** A: the Visuals Enhanced/Classic profile (persisted key; default applies only when an R25 visual block ships ON). */
export const VISUALS = {
  key: 'fly-visuals',
  // User-requested default on every device (2026-09-25). Quality tier is
  // resolved separately; explicit saved visuals preferences still win.
  defaultProfile: 'enhanced',
}; // owner A

/** B: Free Flight vs Takeoff & Landing, featured destinations, last setup + Continue, hangar destination staging. */
export const FLIGHT_PLAN = {
  enabled: true,
  lastSetupKey: 'fly-last-setup-v1',
  stage: { enabled: true, hzDesktop: 10, hzPhone: 4, debounceMs: 400 },
  freeFlight: { minAglM: 450, cityOffsetM: 3000, fallbackAltMslM: 800 },
  titleSpot: { preferDaylight: true, minSunElDeg: 8, fallbackId: 'grand-canyon', toyId: 'manhattan' },
}; // owner B

/** C: one analytic atmosphere feeding sky pixels, haze, fog, rim, void, clouds and IBL alignment. */
export const R25_SKY = {
  // Every sub-block is read through r25On(R25_SKY, sub) (lib/fly/visuals-profile.js):
  // Classic and flag-off never read a number below. Ledger: scripts/r25-c-sky.md.
  enabled: true,
  // lib/fly/sky-model.js — single-scattering Rayleigh + HG Mie over a spherical
  // exponential atmosphere, azimuth-separable (plane-parallel sun path via the
  // Chapman grazing function), tabulated at 8 view elevations. sunE is the
  // ONE radiance scale (calibrated: noon horizon luminance at 1500 m MSL =
  // the certified Classic rim #c6d7e8, Y 0.667); turbidity scales Mie.
  model: {
    enabled: true,
    sunE: 11.17,
    turbidity: 0.6,
    mieG: 0.76,
    rayleighHM: 8000,
    mieHM: 1200,
    ozone: 1,
    msK: 1, // first-order multiple scattering (sky-lit view path); 0 = pure single scattering
    steps: 24,
    voidK: 0.35, // below-rim void = horizon x this (only visible while day < 1)
    discK: 4, // sun disc gain (the Classic composite's `disc*4.`)
    recomputeAltM: 10, // re-integrate the table when the eye moves this far vertically
    recomputeSinEl: 0.0002, // ... or the sun this far
  },
  skyDip: { enabled: true },
  aerialSun: { enabled: true },
  // Clouds: hazed at slab-entry distance (livingAirTransmission), model
  // ambient/key chroma, and a fadeStart..fadeEnd alpha ramp replacing the
  // hard IMMERSIVE.clouds.rangeM (22 km) cut.
  cloudAir: { enabled: true, fadeStartM: 16000, fadeEndM: 22000 },
  // The haze stack retires BY THE AERIAL PASS'S AUTHORITY (strength/maxMix):
  // where the post pass hazes, the 16-55 km tile band goes to 0 and fog falls
  // to fogFloor (SKY.altAtmo's cruise floor); where it does not (night ramp,
  // fleet pin) the Classic band stays, so Enhanced never loses haze.
  retireStack: { enabled: true, fogFloor: 0.000003 },
  // scripts/hdr-sun.mjs --r25: each HDRI's sun azimuth in the app hour-angle
  // convention; environment/background rotate by (hdriSunAz - sun.az) about +Y.
  iblAlign: {
    enabled: true,
    hdriSunAz: { day: -0.972783, dawn: -0.952488, dusk: -0.979601, night: -0.803958 },
  },
  // Pre-curve exposure 2^(satelliteExposureStops + biasStops) in the aerial /
  // cloud composite; WhiteBalance then carries the balance WITHOUT the
  // exposure gamma. biasStops is C's single luminance knob (plan contract).
  // Integrated high-altitude C-only ground measured +8.96% luminance against
  // Classic. A small scene-linear bias restrains that lift before tone mapping.
  exposure: { enabled: true, biasStops: -0.05 },
}; // owner C

/** D: DEM relief normal maps, one bounded sun term, low-frequency imagery colour transfer, magnification sharpening. */
export const R25_GROUND = {
  // R25 D: ON on r25/d once the node gate (scripts/verify-r25-ground.mjs) went
  // green; the fixture browser row is recorded in scripts/r25-d-ground.md.
  enabled: true,
  // Relief: a mapPx^2 RG8 world-frame normal map per DEM tile from central
  // differences over the FULL decoded grid (LERC worker splice / terrain-rgb
  // main-thread decode), pooled (<= poolTiles, LRU by last-visible) and
  // same-LOD edge-stitched. Enhanced requests only (lib/fly/r25-relief.js).
  relief: { enabled: true, mapPx: 128, poolTiles: 96, stitch: true, rebindEveryFrames: 30, rebindPerFrame: 4 },
  // albedo *= clamp((N.L + a) / (Ncap.L + a), lo, hi), Ncap = up; relief is at
  // full weight when the tier's hill strength reaches fullStrength (0.55 =
  // HILLSHADE.strengthByTier.high). groundValueK scales the earth surface's
  // 0.70 ground value (the D-only luminance normaliser; 1 = neutral).
  oneSun: { enabled: true, lo: 0.6, hi: 1.45, a: 0.2, fullStrength: 0.55, groundValueK: 1 },
  // Rolling atlas of z11 imagery slots (the colour-balanced low zoom) that the
  // tile's own low mip is divided by: hi *= clamp(ref / lod(hi), clampLo, clampHi).
  colorRef: { enabled: true, zoom: 11, slotPx: 64, atlasPx: 512, clampLo: 0.5, clampHi: 2, edgeFadeTiles: 0.5, maxFetches: 4 },
  // r25-ground suppresses this photographic term while painterly materials
  // own the surface. The saved ground component keeps its original contract.
  sharpen: { enabled: true, minTier: 'high', k: 0.3 },
  retireQuilt: { enabled: true },
  // Launch-applied (NOT live): tighter mid-ring Martini error, Enhanced only;
  // ships only if tris <= 2.0M at fixed poses and Owens draws do not move.
  mesh: { enabled: false, table: { 13: 15, 14: 6, 15: 5, 16: 2 } },
  // Measured 304.69 MiB on a long warp; the 64 MiB trial reached 299.90 MiB.
  // Reserve 24 MiB from Classic's 80 MiB cache for maps and upload overlap.
  // Residency sheds only hidden tiles; visible geometry keeps its coverage.
  budget: { enhancedTerrainResidentMiB: 56 },
}; // owner D

/** E: certification bounds shared by C/D/E instruments (scripts/_r25-luma.js). */
export const R25_CERT = {
  enabled: false,
  luma: { cOnly: [0.92, 1.08], dOnly: [0.95, 1.05], both: [0.90, 1.10], clipPts: 1 },
  horizon: { maxDeltaE: 8, improveK: 0.6 },
  relief: { minGain: 1.15 },
}; // owner E

// ===========================================================================
// TRUE EARTH FLAGS — the 2026-10-06 browser pass (TRUE_EARTH_PASS.md is the
// plan and the record). Every block below is read through
// pinned(BLOCK, '__fly<Name>Override') (lib/fly/fly-pins.js), so `?flags=NAME`
// or `?flags=-NAME` A/Bs it on a live build, iPhone included.
// scripts/verify-true-earth-flags.mjs fails if a block here is not read that
// way. Look-changing blocks ship enabled:false until the owner's run list
// (RTX 5080 + iPhone) passes; each default flips in its own commit.
// ===========================================================================

/**
 * Phase 0 (TWILIGHT_FIX): at twilight the visible sun disc and halo stay on
 * the REAL sun, and a moon disc and halo of their own appear. Before this,
 * one disc rode the key light, whose direction blended from the sun to a
 * fixed moon between +1° and −6°, so at sunset the "sun" climbed the sky.
 * The key light now switches sun -> moon at switchElDeg under an intensity
 * dip to zero (±fadeDeg), so shadows never swing through a blended direction.
 * Read in lib/fly/cinema-sky.js (shader text) and passed to
 * evaluateCinemaEnvironment by lib/fly/cinema-frame.js.
 */
export const TWILIGHT_FIX = {
  enabled: true,
  switchElDeg: -4,
  fadeDeg: 2,
};

/**
 * Phase 0 (SUN_TRUE_AZ): computeSun's `az` was the HOUR ANGLE used as an
 * azimuth, so the noon sun was always toward +Z (south), which is wrong in the
 * southern hemisphere (Sydney, Rio) and up to ~20° off on summer mornings at
 * mid latitudes. With this on, `az` becomes the true solar azimuth in the SAME
 * convention (direction = (−sin az·cos el, sin el, cos az·cos el); az < 0 is
 * still morning everywhere), the position comes from the Astronomical Almanac
 * algorithm (~0.01°), `hourAngle` carries H, and FlyScene recomputes the sun
 * every refreshSec instead of every 60 s (long golden-hour shadows no longer
 * step once a minute). Read in lib/fly/sun-model.js.
 */
export const SUN_TRUE_AZ = {
  enabled: true,
  refreshSec: 2,
};

/**
 * Phase 0 (HDR_GUARD): the cloud composite's final HDR write (the last full
 * pass before bloom on every tier that has bloom) is clamped to
 * [0, 65504]. One NaN/Inf/negative pixel otherwise spreads through bloom's
 * mipmap chain and blacks out the frame (BLACK_FLICKER_FIX.md). Valid pixels
 * are unchanged. Read in lib/fly/hdr-guard.js.
 */
export const HDR_GUARD = {
  enabled: true,
};

/**
 * Phase 0 (LOAD_GUARD): the satellite boot/warp holds can no longer hang.
 * - noDataReady: a tile the provider has no data for (OpenFreeMap 404s
 *   open-ocean vector tiles) counts as DONE in the earth-surface and
 *   building/road readiness rings. Waiting can never change it; before, an
 *   ocean arrival held until the player found the 45 s "reduced detail" prompt.
 * - settleNoop: three-tile patch (VENDOR.md R26-1). A tile whose content is
 *   already correct for a new source epoch (loader.update returns false)
 *   settles that epoch instead of re-entering _updateModel on every walk
 *   forever, which kept `downloading` from ever going quiet, so terrain never
 *   read "sharp" (FLY_ROUND24.md §4.2).
 * - bootCapMs / warpCapMs: hard limits on the Enhanced boot and warp holds;
 *   past them the world is revealed and remaining detail keeps streaming.
 * Read in lib/fly/load-guard.js.
 */
export const LOAD_GUARD = {
  enabled: true,
  noDataReady: true,
  settleNoop: true,
  bootCapMs: 20000,
  warpCapMs: 15000,
};

/**
 * Phase 0 (PLAYER_SURFACE): ship ONE look. Players no longer see the
 * Visuals (Enhanced/Classic) or Map style (Neon/Day) rows, the "Explore the
 * new atmosphere" review warps, or the neon warp confetti in satellite; a saved
 * Neon or Classic choice migrates to Day/Enhanced once. `?graphicsReview=1`
 * and automation (navigator.webdriver: the harness fleet seeds Neon and pins
 * Classic) keep every legacy surface. The Neon and Classic code stays.
 * Read in lib/fly/player-surface.js.
 */
export const PLAYER_SURFACE = {
  // SHIP PASS RL-3 (D11, 2026-10-30): ON. Players get Enhanced Day only; a
  // saved Neon / Classic choice migrates once. `?graphicsReview=1` and
  // automation keep both rows; `?flags=-PLAYER_SURFACE` restores them for one
  // page load.
  enabled: true,
};

/**
 * Phase 0 (DEVICE_TIERS): the quality the game starts at, and the order it
 * steps down in.
 * - startTier: with no saved pick, the start tier follows the GPU
 *   (device-class.js gpuClass): discrete desktop -> high, integrated or
 *   unknown desktop -> medium, software rasteriser -> low, phones keep their
 *   policy. Before, every desktop started at High (Safari never reports RAM).
 * - ladderOrder: the governor sheds work that keeps shader programs first
 *   (lighter clouds, then render scale) and only then drops shadow cascades,
 *   which recompiles every lit material. Before, a desktop's first real step
 *   down was a cascade drop: a hitch, then a flat image.
 * - ultraStart: a desktop whose start tier reads High from a discrete GPU (or
 *   an Apple Silicon Pro/Max/Ultra) starts on the Ultra preset, the
 *   presentation ceiling over the High scene tier; the governor still sheds
 *   effects first. Phones, integrated and unknown GPUs keep their start.
 *   Automation (navigator.webdriver) keeps the fixed High start so no harness
 *   preset moves; `ultraAutomation: true` in the pin opts a gate in.
 * Read in lib/fly/device-tiers.js.
 */
export const DEVICE_TIERS = {
  enabled: true,
  startTier: true,
  ladderOrder: true,
  ultraStart: true,
  ultraAutomation: false,
};

/**
 * Phase 1 (TRUE_SCALE): true proportions. The scene's X/Z are Web-Mercator
 * units (true metres × k, k = 1/cos(latitude)) while Y is metres, so terrain,
 * buildings and the aircraft rendered squashed by cos(lat): −24% at 40°N,
 * −31% in the Alps, −50% at 60°N. With this on, the CAMERA alone carries the
 * vertical correction S = diag(1, k0, 1), k0 = k at the camera's latitude
 * (lib/fly/true-scale.js): its world matrix becomes T(p)·S⁻¹·R′, so the view
 * renders today's scene units with true proportions while physics, AGL,
 * collision, culling, three-tile LOD and HUD readouts keep today's units.
 */
export const TRUE_SCALE = {
  enabled: true,
};

/**
 * Phase 1b (TRUE_AREAS): latitude-consistent building footprints. The worker
 * measures footprints in Mercator square units (k² × true m²), so every area
 * threshold (sliver floor, mega-block ceiling, typology bands, house-height
 * inference, the skyline hatch) shifts with latitude: a 100 m² house is 170
 * "m²" at 40°N and 100 at the equator (dropped by the 120 floor), and a
 * 20,000 m² hall is 80,000 at 60°N (flattened by the 60,000 ceiling). With
 * this on, the satellite building and skyline builders normalise areas to
 * the latitude the thresholds were tuned at (refLatDeg), so 40°N is
 * unchanged and everywhere else matches it. Lengths, positions and coverage
 * RATIOS are untouched. Read in lib/fly/true-areas.js; the engines pass it to
 * the worker per request.
 */
export const TRUE_AREAS = {
  enabled: true,
  refLatDeg: 40,
};

/**
 * Phase 2 (CONDITIONS): the player's time of day and weather, Live by
 * default. Precedence, highest first: harness pins (__flySunOverride /
 * __flyWeatherOverride, ?sunUtc= / ?weather=), a curated Adventure's
 * conditions, the player's pick, Live. A pick lasts for the session; a time
 * change glides over easeMs. Read in lib/fly/player-conditions.js; the panel
 * lives in Pause, the title Settings sheet and the photo bar.
 */
export const CONDITIONS = {
  // Owner direction: ordinary play always follows the live clock and weather.
  // Retained only for explicit development condition diagnostics.
  enabled: false,
  easeMs: 1500,
};

/**
 * Fix (CLOUD_CALM): steadier clouds and haze when flying low (owner report,
 * 2026-10-06: "the clouds glitch at lower altitudes, the texture keeps
 * changing"). Two causes, both strongest near the ground:
 *  - the haze in front of the clouds and over the terrain was measured from
 *    the RAW ground height under the aircraft, which follows every hill and
 *    jumps by hundreds of metres in one frame when a finer elevation tile
 *    lands, so the haze stepped; with this on the reference is that ground,
 *    damped over hazeGroundSec (re-seeded on a warp);
 *  - the cloud base follows a regional ground datum that eases for minutes
 *    after each 20 km re-sample, while the cloud noise stayed at absolute
 *    altitude, so the clouds re-formed in place as the base slid through it;
 *    with this on the noise rides the base and the deck moves as a whole.
 * Read in lib/fly/cloud-calm.js.
 */
export const CLOUD_CALM = {
  enabled: true,
  hazeGroundSec: 8,
  noiseFollowsBase: true,
};

/**
 * Phase 2 (PHYS_SKY): the Enhanced sky becomes a physically based atmosphere
 * (Hillaire 2020 lookup tables: transmittance, multiple scattering, a sky view
 * and an aerial-perspective volume; lib/fly/atmosphere/). One shader swap
 * moves every cinemaSky consumer together: the visible sky, cloud air, water
 * reflections, the image-based-lighting bake (whose lower half becomes lit
 * ground, fixing the dark aircraft bellies) and the terrain haze, which now
 * deepens with distance and thins with altitude by the physics. The key light's
 * colour and strength follow the sun's real transmittance, so a low sun is red
 * and weak on its own. The authored night sky and the weather veil stay as
 * layers on top. Implies the TWILIGHT_FIX sun/moon geometry.
 *
 * sunIlluminance is the brightness calibration: scene-linear units per unit of
 * the tables' radiance, set so the clear-noon horizon keeps the authored
 * Enhanced horizon luminance (0.42); verify-phys-sky.mjs re-derives it.
 *
 * Wired: components/fly/AtmosphereRig.jsx renders the tables each frame;
 * lib/fly/cinema-sky.js swaps cinemaSky; lib/fly/atmosphere/runtime.js lights
 * the scene; the Enhanced aerial pass and cloud composite read the aerial
 * volume. Until EARTH_HORIZON lands, the bent world's edge still melts into
 * the horizon colour at 36–60 km.
 */
export const PHYS_SKY = {
  enabled: true,
  sunIlluminance: 4.96,
  // The key light at a 45° sun matches the authored clear-noon key (6.2 × 0.9 art).
  keyIntensity: 5.58,
  // The sun disc's radiance at a 45° sun (the authored disc was 18 × key colour).
  discRadiance: 18,
  // The grade on top of the physics; all 1 / Earth values = the physical sky.
  grade: { saturation: 1.2, rayleigh: 1, turbidity: 1, ozone: 1, mieG: 0.8, groundAlbedo: 0.3 },
  // The image-based-lighting bake's lower hemisphere: lit ground of this albedo.
  iblGroundAlbedo: 0.14,
  // Per tier: the aerial volume's range (km) and update rates (Hz). The sky view
  // depends only on eye altitude and sun, so it re-renders when they move.
  tiers: {
    high: { aerialKm: 450, aerialHz: 30, skyHz: 60 },
    medium: { aerialKm: 250, aerialHz: 15, skyHz: 30 },
    phone: { aerialKm: 160, aerialHz: 10, skyHz: 30 },
  },
};

/** Explorer beta: real Earth curvature; legacy look remains reviewable. */
export const EARTH_HORIZON = { enabled: true };

/*
 * GATE TO GATE (2026-10-13; FLY_GATE_TO_GATE_PLAN.md is the plan,
 * FLY_GATE_TO_GATE.md the record). Fifteen owner-certified flags, all shipped
 * enabled:false. Every block is read only through lib/fly/ops-flags.js. Blocks
 * hold gates and the few owner-facing switches; tunables live in
 * lib/fly/airport-service/config.js, lib/fly/ops-config.js and
 * lib/fly/observation-config.js. Nothing but flag blocks may follow the TRUE
 * EARTH marker (scripts/verify-true-earth-flags.mjs (5) and (7)).
 */

/**
 * OPS_AIRFIELD: the real airport under the wheels. The AirportService
 * (runtime.airports) and AirportAreas mount the lounge's OSM airfield ground
 * (markings, glyph atlas, grass, photo) and its GlowPoints lighting (edge,
 * threshold and end, centreline, TDZ, approach lights, PAPI, stop bars) at the
 * lounge, departure, destination and nearby airports. Also: wheel contact on
 * the drawn surface (runway pinning, refine-only rebuilds), multi-disc
 * suppression consumers, the AirportOperationsLayer fallback (atlas
 * designators, FAA stripes, GlowPoints edge lights), prefetch and the
 * 'airfield' readiness part. Satellite only. Phones get the registry tier
 * (runway shader with markings and runway lights only, at most one area, no
 * OSM fetch). plausibleLighting: lighted catalog runways get PAPI everywhere
 * and ALS/TDZ/centreline on long runways (owner decision 14).
 */
export const OPS_AIRFIELD = {
  enabled: false,
  phoneTier: 'registry',
  pinRunways: true,
  keepFinerGrounded: true,
  aolGlyphs: true,
  plausibleLighting: true,
  prefetch: true,
};

/**
 * OPS_APRON: the living apron in flight areas. The airport-set pier and parked
 * fleet at the area's site, the reserved player stand bound at runtime, the
 * animated jet bridge, the pushback tug, the staged GSE departure, VDGS docking
 * lights and mover yield. Requires OPS_AIRFIELD. Off on phones.
 */
export const OPS_APRON = {
  enabled: false,
  bridge: true,
  tug: true,
  vdgs: true,
  gse: true,
  parkedFleet: true,
};

/**
 * GATE_TO_GATE: the gate journey. The 'gate' start, pushback, engine start and
 * shutdown, the taxi graph and router with HUD route text, follow-the-greens
 * and stop bars (greens), the hold for a real arrival on short final
 * (holdForTraffic, capped at maxHoldSec, owner decision 13), auto-taxi with at
 * most maxTimeScale compression in taxi phases, arrival to a free stand visible
 * from the lounge, VDGS docking and completion at the stand, and 'Taxi out from
 * here'. Requires OPS_AIRFIELD, OPS_APRON, FLIGHT_DECK and tier full or lite.
 * Off on phones (runway-only start; the Ohio apron starts are unchanged).
 */
export const GATE_TO_GATE = {
  enabled: false,
  greens: true,
  autoTaxi: true,
  maxTimeScale: 4,
  holdForTraffic: true,
  maxHoldSec: 45,
};

/**
 * PLAYER_GLOW_LIGHTS: the player's nav, beacon, strobe, landing, taxi and
 * turn-off lights drawn in TrafficLayer's shared AircraftLights GlowPoints
 * (PlayerLights Points retired in satellite), driven by
 * flight.presentation.lights; plus the analytic landing/taxi light pool on
 * airfield materials (no THREE.Light). Phones: lights on, pool off.
 */
export const PLAYER_GLOW_LIGHTS = {
  enabled: false,
  pool: true,
  phonePool: false,
};

/**
 * OPS_FEEL: sim feel inside FlightOperations. N1 spool, two-stage rotation and
 * liftoff, ground effect and anti-balloon, auto gear with the G override and
 * gear-up rejection, spoilers / reverse (R) / autobrake, a failure that settles
 * to a stop, handoff smoothing, render interpolation, and ground input (mouse
 * deadzone, gated mouse rotation, steering while braking). Deterministic, so
 * phones get it unchanged.
 */
export const OPS_FEEL = {
  enabled: false,
  spool: true,
  rotation: true,
  groundEffect: true,
  gear: true,
  decel: true,
  failure: true,
  handoff: true,
  interpolate: true,
  groundInput: true,
};

/**
 * OPS_FX: presentation only. Visual angle of attack pivoted on the mains, oleo,
 * wheel spin, nose steering, spoiler (and optional flap) panels, prop RPM,
 * burner and heat on the ground, the ground shake channel and rumble, the
 * touchdown drop, speed rush keyed to v/Vr, tyre smoke / dust / reverse spray
 * (via runtime.playerFx) and haptics. Phones: on, shake x0.7.
 */
export const OPS_FX = {
  enabled: false,
  aoa: true,
  gearRig: true,
  spoilerPanels: true,
  flapPanels: false,
  burnerOnGround: true,
  smoke: true,
  speedFeel: true,
  haptics: true,
  shake: { groundMaxDeg: 1.1, rumbleMaxDeg: 0.35, touchdownDropM: 0.35, phoneK: 0.7 },
};

/**
 * OPS_AUDIO: N1-driven engine voices, start and shutdown, rumble and
 * centreline thumps, tyre chirp, gear, brakes, reverse, the gear warning,
 * synthesized callout tones (no voice, owner decision 4), music-duck
 * arbitration and apron ambience from real traffic. Effects bus only.
 */
export const OPS_AUDIO = {
  enabled: false,
  engine: true,
  ground: true,
  callouts: true,
  apron: true,
  duck: 0.35,
};

/**
 * CAMERA_DIRECTOR: nose, wing, tower, runway-side, establish, gate and flyby
 * shots; the V cycle; cinematic beats (Pause toggle); same-airport cuts
 * (warpKind 'airport' instead of the far-warp curtain); airport-native intros
 * with a lower third; previewPose for the lounge glide. Phones: a camera
 * button replaces V.
 */
export const CAMERA_DIRECTOR = {
  enabled: false,
  beats: true,
  intro: true,
  cuts: true,
};

/**
 * FLIGHT_DECK: the new desktop and phone flight deck (phase stepper, tapes,
 * detent throttle, annunciators, prompt chips), callout captions, the approach
 * HUD, the cruise nav chip and 'Approach armed', the destination beacon, the
 * minimap pin, Land-here, the guidance mapping ('minimal' hides rails, gates
 * and ribbon), declutter, the missed-approach prompt, airport names not ids.
 * All pinned test ids and role names are preserved.
 */
export const FLIGHT_DECK = {
  enabled: false,
  approachHud: true,
  nav: true,
  beacon: true,
  landHere: true,
  captions: true,
  declutter: true,
  guidance: 'minimal',
};

/**
 * OPS_HANGAR: the Takeoff & Landing title hero, the hangar airport chooser
 * (Gates badge, Gate start), the departure briefing and diagram, hangar
 * lighting from the real sun and weather, the exterior stand fix, staging and
 * prefetch behind the hangar (stageAlways), and confirm-before-discard.
 */
export const OPS_HANGAR = {
  enabled: false,
  titleHero: true,
  chooser: true,
  briefing: true,
  lighting: true,
  stageAlways: true,
  confirmExit: true,
};

/**
 * OPS_DEBRIEF: the multi-criteria letter grade, the provisional stamp, the auto
 * touchdown photo, the debrief card and its actions, the flight history v2
 * writer, the Logbook Flights tab with per-airport bests, and the title's
 * 'your best' line. No contracts, dailies or unlocks (owner decision 7).
 */
export const OPS_DEBRIEF = {
  enabled: false,
  grade: true,
  autoPhoto: true,
  historyV2: true,
  logbookTab: true,
  haptics: true,
};

/**
 * REPLAY (later wave, W5): a render-only replay of the last ~60 s (90 s
 * buffer) of the player and recorded nearby real traffic, replay cameras, the
 * ReplayBar, replay audio and 'Watch replay' in the debrief.
 */
export const REPLAY = {
  enabled: false,
  hz: 30,
  seconds: 90,
  shownSec: 60,
  maxBytes: 2e6,
  phoneMaxBytes: 1e6,
};

/**
 * LOUNGE_PIER: the pier room variant glazed both ways (back curtain wall
 * between the FIDS boards, bar on the right wall, two-aperture lighting, fifth
 * glass pane, per-variant AO), the pier set and parked fleet on both sides
 * (flight areas too, since the variant is global), back-aware seat choice and
 * the seated city cap. Inert on phones (no lounge).
 * ON since 2026-10-18: the owner tested the two-level room (upper observation
 * room, stair, second-level pass) at ?flags=LOUNGE_PIER,LOUNGE_INSTRUMENTS and
 * signed it off (FLY_LOUNGE_SECOND_LEVEL.md, "Promotion"). ?flags=-LOUNGE_PIER
 * gives the classic single-level room for one page load.
 */
export const LOUNGE_PIER = { enabled: true };

/**
 * LOUNGE_WALK: free walk (WASD + Shift, drag-look, collisions), standing and
 * seated postures, vantage seats (classic 3, pier 4), the Sit prompt,
 * click-a-chair, the seat menu (V / 'Seats'), glides and footsteps.
 * ON since 2026-10-14: the owner signed the walk off at ?flags=LOUNGE_WALK
 * (FLY_OBSERVATION_LOUNGE.md, "Owner checkpoints (decided)"). ?flags=-LOUNGE_WALK
 * turns it off for one page load.
 */
export const LOUNGE_WALK = { enabled: true };

/**
 * LOUNGE_BRIDGE: 'Fly from here', 'Watch from the lounge', origin-aware
 * Leave/Esc, the Atlas bookmark and confirm, the 'lounge' camera transition,
 * the 'airport' entry card, and the promotion of "Watch an airport" to
 * ordinary desktop players (owner decision 12; airport-feature-policy.js
 * changes in the same flip commit).
 */
export const LOUNGE_BRIDGE = { enabled: false };

/**
 * SEA_STATE (2026-10-17, owner-requested, ON): the Enhanced sea
 * (lib/fly/coastal-water.js). Slope statistics follow Cox & Munk for the live
 * wind; each wave band hands its slope variance to the sun/sky BRDF as it
 * falls below the pixel footprint (Bruneton et al. 2010), so distant water
 * keeps a physically sized, wind-stretched glitter path instead of a mirror;
 * mean Fresnel; light through backlit crests at low sun; 0.5 m glitter facets
 * up close; whitecaps at the measured coverage for the wind (Monahan &
 * O'Muircheartaigh 1980); rough-water stretched city reflections. No
 * textures, samplers, targets or draws. ?flags=-SEA_STATE shows the previous
 * water for one page load.
 * 2026-10-20: the water body is one physical albedo. It used to take the
 * imagery's water colour, and Esri's per-capture water tones drew every
 * capture outline, tile edge and LOD step on the water as rectangles and
 * stair-steps (owner, New York Harbor). Shallows went with it; no colour test
 * separates them from harbour and lake captures (scripts/verify-sea-seams.mjs).
 * 2026-10-21, region: regional colour and shallows return from Esri's z11
 * mosaic, which is one colour-balanced product with no capture edges. A
 * water-only layer (OpenFreeMap water x cloud/glint/haze rejection) rides mip
 * level 1 of the R25 colour reference and is sampled in world space, inside
 * reachTiles of the camera, fading over fadeTiles; it waits until every slot
 * in reach has resolved after a warp, then fades in over fadeSec (or after
 * holdSec), and its reach grows/shrinks at most growTilesPerSec when a slot
 * is late. maxFetches: concurrent OpenFreeMap tiles. Phones, tablets and the
 * Low tier keep the uniform albedo. ?flags= cannot reach a sub-switch; pin
 * __flySeaStateOverride = { region: { enabled: false } } for that A/B.
 */
export const SEA_STATE = {
  enabled: true,
  region: { enabled: true, reachTiles: 2.9, fadeTiles: 0.7, fadeSec: 1.5, holdSec: 8, growTilesPerSec: 1, maxFetches: 2 },
};

/**
 * Living Observatory instruments (airport table, listening windows incl. the
 * upstairs one, binocular rails, suggestions, Night Watch).
 * ON since 2026-10-18 with LOUNGE_PIER, on the same owner sign-off.
 * ?flags=-LOUNGE_INSTRUMENTS turns them off for one page load.
 */
export const LOUNGE_INSTRUMENTS = { enabled: true };

/*
 * LIVING WORLD (2026-10-20; FLY_LIVING_WORLD.md is the plan and the record).
 * The owner asked for a major graphics pass on the landscape, the atmosphere,
 * contrails, the aircraft and the menus. Each workstream is ONE block here,
 * ON by default (owner-requested), read only through lib/fly/living-world.js
 * as pinned(NAME, '__fly<Name>Override'), so `?flags=-NAME` shows the previous
 * look for one page load. Tunables live in the block of the workstream that
 * owns them (FLY_LIVING_WORLD.md, "Ownership").
 */

/**
 * Cloud light (lib/fly/living-clouds.js): optical depth toward the key over
 * 2–5 taps by profile, a two-lobe Henyey–Greenstein phase, Wrenninge's
 * multiple-scattering octaves, Beer–powder, and the authored ambient lit by the
 * physical sky at the deck (its colour and, toward sunset, its level).
 * Enhanced march only; ?flags=-LIVING_CLOUDS = the previous light model.
 */
export const LIVING_CLOUDS = {
  enabled: true, // repaired after the owner's report (sky polish); motion-checked on the RTX 5080 2026-10-20
  // forward g, back g, forward-lobe weight; scale maps HG (x4pi) onto the authored brightness
  phase: { gForward: 0.62, gBack: -0.22, wForward: 0.72, scale: 0.24 },
  // per octave: extinction x a, scattering x b, eccentricity x c; count (phone/low use 2).
  // c 0.85 = a droplet's own asymmetry: the n-th order keeps ~g^n, so a backlit cloud fills with forward-scattered sun (0.55 fell to near-isotropic by the third order; side- and front-lit clouds move under 5%)
  octaves: { a: 0.5, b: 0.52, c: 0.85, count: 3 },
  // key extinction per metre per unit density, direct gain, ambient gain, powder strength
  light: { keyExtinction: 0.0031, direct: 1, ambient: 1, powder: 0.6 },
  skyTint: 0.35, // how far the chroma of the sky's irradiance at the deck tints the ambient
  // the authored ambient may be up to skyLevel x that irradiance (luminance); past it the ambient dims with the sky (measured ratio: 4.5-6.5 at a high sun, ~9 at a 5-deg sun, ~34 just after sunset)
  skyLevel: 6.5,
};

/**
 * The deck beyond the 22 km volume (TRUE_EARTH_PASS.md, Phase 2 "far clouds"):
 * one wide-footprint density sample on the curved cloud shell, slant opacity
 * through the cloud's own column (soft, thin edges), the same light model on
 * the column top's slope (a lit and a shadow side), hazed like the terrain
 * behind it. Fades in across the volume's own 16–22 km fade (R25_SKY.cloudAir).
 */
export const FAR_CLOUDS = {
  enabled: true, // repaired after the owner's report (sky polish); motion-checked on the RTX 5080 2026-10-20
  maxKm: 180, // High/Ultra reach; Medium uses mediumKm; phone and Low have none
  mediumKm: 90,
  overlap: 0.4, // where in the volume's fade the far deck starts (0 = its start, 1 = its end)
  shell: 0.42, // deck height fraction (moved toward the tops from above, the bases from below)
  pathCapM: 7000, // slant path cap
  density: 1,
  opacity: 1,
  light: 1,
  airMix: 0.55, // the aerial pass's own mix (AerialPerspective)
  formDensity: 1, // density at which a cloud's column fills the deck; thinner below it (soft, see-through edges, domed tops)
  relief: 2, // how steeply the column tops' slope turns them toward or away from the sun (the slope is capped at 5x this)
  aspect: 2, // a far cumulus's width over its height: the most of it a grazing ray crosses
  bodyDensity: 0.5, // the least density the sun crosses to reach a cloud's far slope (its shadow side)
  resolveM: [900, 3500], // a pixel's footprint along the shell (m) over which single clouds give way to the deck's mean (no aliasing at grazing views)
  meanCover: 0.05, // that mean's cover at the measured coverage 0.44 (scales with the deck's coverage)
};

/**
 * A high, thin cirrus layer on the curved world (lib/fly/living-clouds.js):
 * soft patches with west–east filaments, forward scattering, lit by the sun
 * as seen from its altitude (gold and pink after the ground sunset), drifting
 * with the upper wind. Cover wanders slowly through the day under the weather.
 * OFF (2026-10-20, sky polish): the filaments are value-noise ridges on a
 * fixed lattice, so a wide cover reads as rows of regular fish-scale ripples,
 * not cirrus (owner's live report). Needs a new density field before it ships.
 */
export const CIRRUS = {
  enabled: false,
  altitudeM: 9500,
  cover: 0.34, // mean sky fraction with cirrus patches
  coverRange: 0.26, // the slow wander around it
  opacity: 0.55,
  gain: 1,
  sun: 0.85, // sunlit brightness relative to the clear key
  windK: 4, // upper wind = surface wind x windK, clamped to [12, windMaxMps]
  windMaxMps: 38,
};

/**
 * Crepuscular rays (lib/fly/light-shafts.js): open sky x cloud transmittance
 * near the sun, averaged toward the sun at the cloud resolution, added as
 * in-scatter of the air in front of each pixel. 64/56/48/40/28 taps from
 * Ultra to Medium; none on phone and Low.
 * OFF (2026-10-20, sky polish): screen space counts every terrain pixel as an
 * occluder, so the air in front of a sunlit valley went dark as if shadowed,
 * and the open sky round a low sun took a pink smudge. The sun must now be in
 * frame and the darkening is bounded by the air's own in-scatter, but a
 * shadowed-air term marched along the view is what would make it right.
 */
export const LIGHT_SHAFTS = {
  enabled: false,
  gain: 0.55,
  goldenBoost: 1.1, // extra strength at golden hour
  cancel: 0.72, // how much of the unoccluded glow is removed (the sky already has its aureole)
  airM: 1800, // metres of air for half the in-scatter
  colorK: 0.11, // shaft colour = key colour x key strength x colorK
  coreRadius: 0.22, // the source's glow around the sun, in frame heights
  length: 0.9, // how far toward the sun each pixel averages
  decay: 0.985,
};

/** The sun seen through a lens (lib/fly/light-shafts.js): veiling glare, a six-blade starburst and five faint ghosts, scaled by how much of the sun cloud and terrain leave visible. */
// OFF (2026-10-20, sky polish): the owner found the sun's rays terrible on the RTX 5080; the starburst spikes
// and ghost discs are a camera's artefacts laid over every sun in view, so they stay off.
export const LENS_FLARE = { enabled: false, veil: 0.05, starburst: 0.9, ghosts: 0.05, rotation: 0.35, colorK: 0.2 };

/** Optional midtone grain. Keep display dithering independent of the film look. */
export const FILM_GRADE = { enabled: false, grain: 0.018 };

/** The night sky (lib/fly/night-sky.js): the Milky Way placed by sidereal time and latitude (dimmed by `skyglow` under city light), scintillating stars, a moon with maria, limb darkening and a corona. */
export const NIGHT_SKY = { enabled: true, milkyWay: 0.055, twinkle: 0.35, moonCorona: 1, skyglow: 0.9 };

/**
 * Persistent contrails in flight (lib/fly/sky-trails.js): the lounge's GPU
 * trails (fleet-trails.js) for every contrail-forming jet in range and for the
 * player, formed by the Schmidt–Appleman test against ISA plus the live surface
 * anomaly. The near CPU ribbons hand over by age. Enhanced satellite only.
 */
export const SKY_TRAILS = {
  enabled: true,
  rangeM: 120000,
  maxTrails: { high: 72, medium: 40, low: 0 },
  backfillSec: 110, // trail laid behind a jet first seen already cruising
  nearLifeSec: 28, // the near CPU ribbons' life once the persistent trail takes over
  ageIn: [7, 22], // persistent trail fade-in by age (s)
  nearFade: [120, 520], // and out this close to the eye (m)
  playerLifeSec: null, // null: the flight-level band's persistence
  humidityBonusK: 1.5, // threshold lift (K) standing in for the unmeasured humidity
  density: 0.82, // relative to the lounge's trails
};

/** Rain and snow streaks stay visible against the sky (they were erased by the sky replacement). */
export const RAIN_OVERLAY = { enabled: true };

/*
 * The eight blocks below are seeded multi-line so the AIRFRAME, GROUND and UI
 * workstreams each add tunables inside their own braces without touching a
 * neighbour's lines. Each stays enabled:false until its workstream lands a
 * consumer (a flag that reads nothing must not claim the look is on).
 */

/** Condensation on the aircraft: the transonic vapour cone, over-wing vapour under load, wingtip vortices. */
export const VAPOR_FX = {
  enabled: true,
  // AIRFRAME tunables
  // lib/fly/vapor-fx.js. Enhanced satellite only; phone and Low keep today's
  // frame (the cone and the sheets cost fill rate).
  // The air: ISA temperature, and a humidity built from the cloud deck and the
  // weather (the feed measures none): surface RH from cover / overcast / fog,
  // rising to baseRh at the cloud base, falling to aloftRh over aloftM above
  // the tops; dewK = the dew-point depression (K) at RH 0.
  air: { surfaceRh: 0.46, coverRh: 0.3, overcastRh: 0.16, fogRh: 0.3, baseRh: [0.78, 0.97], aloftRh: 0.22, aloftM: 3000, dewK: 18 },
  // The transonic cone (a Prandtl–Glauert collar): the Mach band it lives in
  // [appears, full, fading, gone] and the RH it needs [onset, full].
  cone: { mach: [0.84, 0.93, 1.03, 1.1], rh: [0.62, 0.92], opacity: 0.8, station: 0.56, length: 0.32, spread: 0.34 },
  // Over-wing sheets: suction-peak cooling V²((1+suction·CL)²−1)/2cp against
  // the dew-point depression plus marginK, CL = n·(W/S)/q with S the surveyed
  // wing area (fallback wingLoadPa).
  sheet: { wingLoadPa: 3800, suction: 0.42, marginK: 1.5, onsetK: 5, opacity: 0.62, liftM: 0.05 },
  // Wingtip vortices: core cooling coolK·(n/6)²(200/V)²(ρ0/ρ)²·(σ/spanLoadRef)²,
  // σ = W/b² (kg/m²) the span loading (its ratio capped at spanLoadMax: the
  // heaviest spans, the Concorde's and the F-35's, would otherwise trail
  // vortices in a 1 g cruise), against the depression plus marginK.
  tips: { coolK: 12, spanLoadRef: 60, spanLoadMax: 2.2, marginK: 1, onsetK: 4, lifeSec: 0.6, widthM: 0.2, opacity: 0.5 },
  response: { attackSec: 0.07, releaseSec: 0.22 }, // condensation appears and clears in a blink
  maxLoad: 9, // the arcade turn can ask for more; the look saturates here
  // Typical flying weight (t) of each hangar aircraft's real counterpart:
  // with the surveyed span and wing area it sets the span and wing loading.
  massT: { fighter: 18, military: 17, 'warbird-jet': 4.5, 'warbird-prop': 4.2, prop: 1.1, glider: 0.45, bizjet: 18, airliner: 230, cargo: 330, 'flying-wing': 90, bane: 109, shrike: 20, f35: 21, c17: 220, concorde: 170 },
  // Reference wing areas (m²) where the survey's exposed planform reads short
  // (the F-35's wing blends into its chines: 28 m² surveyed against 42.7).
  wingM2: { f35: 42.7 },
};

/** Airframe finish: panel lines and fasteners, glass canopies with a pilot, propeller discs, lights that read by day. */
export const AIRFRAME_DETAIL = {
  enabled: true,
  // AIRFRAME tunables
  // lib/fly/airframe-detail.js. The panels, glass and pilot skip phone and
  // Low; the daylight lights are a fix and run on every tier.
  // Skin panels: frame pitch = clamp(length·frameK, minM, maxM), longitudinal
  // pitch = frame·longK; seams lineM wide darken the paint by `depth`; rivet
  // rows beside the frames; a per-panel tone wander. All fade with distance.
  panels: { frameK: 0.06, minM: 0.55, maxM: 2.2, longK: 0.72, lineM: 0.012, depth: 0.5, rivetPitchM: 0.045, rivetM: 0.0045, rivets: 0.35, tone: 0.035 },
  // Bubble canopies become glass: transmission at normal incidence is
  // 1 − opacity, Schlick fresnel to the rim. Flush glazing stays opaque, as
  // dark dielectric glass over a dark cabin.
  glass: { opacity: 0.28, roughness: 0.035 },
  // The seated pilot: helmet radius and its clearance under the canopy top (m).
  pilot: { headM: 0.125, clearM: 0.05, helmet: '#b9bdb9', leather: '#4a2f1d', suit: '#2f3529', visor: '#0b0d10' },
  // Propeller discs while running: blade-coverage contrast and a faint
  // aliased swirl (still under reduced motion).
  prop: { contrast: 0.95, swirl: 0.22, swirlHz: 0.45 },
  // Running lights drawn after the cloud composite (which erased them against
  // the sky by day), with a daylight gain, a minimum size in pixels, and each
  // sprite drawn pullK of its size toward the eye so the skin it sits in does
  // not hide it; a light floating more than seatM (m, or 1.5 % of the length)
  // off the skin (a bbox-corner anchor) is seated on the nearest surface.
  lights: { dayGain: 1.8, minPx: 2.5, pullK: 0.45, seatM: 0.3 },
};

/** City lights from altitude: NASA GIBS VIIRS night lights beyond the generated city lights (TRUE_EARTH_PASS.md, Phase 2). */
export const NIGHT_LIGHTS = {
  enabled: true, // motion check 2026-10-20 (RTX 5080): still-camera diffs match the off arm over 60 s; lamps fixed to the world and GPU-filtered, no lit-air band
  // GROUND tunables
  // lib/fly/night-lights-atlas.js: VIIRS Black Marble radiance, z8 tiles in a
  // 4x4 toroidal atlas around the aircraft, drawn as emissive ground light in
  // the Enhanced aerial pass beyond the generated road ring, through the same
  // air as the terrain. The radiance is redistributed onto a street-light
  // pattern (lib/fly/night-lights-pattern.js: a periodic, mipmapped texture
  // of lamps along procedural street grids, fixed to the world and filtered
  // by the GPU over each pixel's footprint, so it neither crawls nor thins to
  // a band); seen from above, part of a bright core's light is lit ground.
  // Night follows the road network's own ramp (SAT_ROADS.night), cut by civil
  // twilight. Off on phone and Low.
  gain: 0.12, // mean scene-linear radiance of a saturated VIIRS core
  curve: 3.6, // the published 8-bit product -> radiance (decoded once per tile)
  glow: [0.12, 0.45], // share of the light that reads as lit ground: outskirts, core
  glowView: [0.04, 0.3], // ...seen from above (sin of the view's depression); edge-on it is all lamps
  edgeGain: 1, // lamps seen edge-on gather brighter (glowView[1] / sin), up to this; 2 made a bright beige band at the horizon below 2 km
  halo: 0.1, // light scattered round a core, a world-sized blur on the ground
  density: [0.12, 0.35, 0.75], // sqrt(radiance / gain) where the countryside, suburb and core lamp sets take over
  footprint: 1.25, // the pattern is filtered over at least this many pixel footprints (no lamp under a pixel)
  sodium: [1, 0.6, 0.27, 0.85], // sodium lamp colour; its share of the lamps in the outskirts
  led: [1, 0.93, 0.84, 0.55], // LED / floodlight colour; the sodium share left in a core
  // The street-light pattern: size^2 texels of texelM scene units (period
  // size x texelM), cells^2 neighbourhoods, built budgetMs per frame.
  pattern: { size: 2048, texelM: 16, cells: 24, seed: 7, budgetMs: 2.5, anisotropy: 16 },
  fadeSec: 1.2, // a tile, or the pattern, that lands on screen fades in over this long
  mistGlow: 0.9, // share of the blurred city light that lights valley mist over it (GROUND_MIST)
  nearFade: [0.3, 1.4], // fade-in across this fraction of the generated road ring (SAT_ROADS.ring.r); [0.45, 1.15] read as a hard start line at low altitude
  farFade: [0.82, 0.98], // fade-out across this fraction of the world's edge band end (scene units)
  twilightEl: [-5, 0.5], // and they are fully on below the first sun elevation (deg), off above the second
  prefetchFrac: 0.45, // start fetching once sun.frac falls below this, so the lights are ready by dusk
  maxRequests: 4,
};

/** Valley mist and low haze layers at dawn, dusk and in humid air. */
export const GROUND_MIST = {
  enabled: true, // motion check 2026-10-20 (RTX 5080): still-camera diffs match the off arm over 60 s through rebuilds; each rebuild fades in, holes invent no basin
  // GROUND tunables
  // lib/fly/ground-mist.js: a height fog that pools in the basins of the
  // local terrain (a CPU height grid around the aircraft: the eroded floor,
  // the relief that sets each pool's depth, the terrain for sun shadowing),
  // marched along each ground pixel's ray in the Enhanced aerial pass, lit by
  // the key with forward scattering and the cloud ambient, drifting with the
  // wind. Strongest around sunrise, burned off by mid-morning, back after
  // sunset; thinned by wind, thickened by fog and rain. Off on phone and Low.
  extinction: 0.0036, // 1/m at a pool's floor (about 1 km visibility inside it)
  depthM: [55, 380], // pool depth on open plains .. in deep valleys
  reliefK: 0.32, // pool depth gained per metre of local relief
  floorM: 1400, // radius (true m) of the basin-floor search (the erosion)
  // By true sun elevation (degrees): the night level, the dawn rise, the peak
  // just after sunrise, burned off by mid-morning, back after sunset; plus a
  // humid-day residual.
  time: { night: 0.55, dawnFrom: -16, dawnFull: -3, peakEl: 3, burnOffEl: 19, duskFrom: 4, duskFull: -7, humidDay: 0.25 },
  calmMps: [4, 10], // surface wind: full mist below the first, none above the second
  humid: { base: 0.62, fog: 0.9, precip: 0.5, overcast: -0.3 }, // the humidity proxy (the feed carries none)
  light: { g: 0.62, forward: 0.7, albedo: 0.92, ambient: 0.9, key: 0.2 },
  patchiness: 0.65, // 0 = an even blanket, 1 = drifting banks with clear gaps
  drift: 0.5, // drift speed relative to the surface wind
  steps: { ultra: 10, 'ultra-balanced': 8, high: 8, 'high-balanced': 6, medium: 4, low: 2 }, // Low effects in an adaptive desktop flight; a selected Low preset skips the field
  // The height grid: size = AGL x aglK; rebuilt when it moves or ages (finer
  // terrain has landed), each new grid fading in over the old for blendSec.
  map: { cells: 96, aglK: 14, minKm: 36, maxKm: 120, budgetMs: 0.6, maxAgeSec: 30, blendSec: 5 },
};

/** One glass design language for Pause, Settings and Credits. */
export const MENU_GLASS = {
  enabled: true,
  // UI tunables (components/fly/hud/LivingGlass.jsx, living-glass.css)
  enterMs: 260, // panel entrance
  exitMs: 150, // panel exit; the layer stays mounted (inert, no hits) this long
  blurPx: 22, // desktop glass blur (phones are solid, never blurred)
};

/** The title sequence: wordmark, staggered entrance, card art, a lit Continue. */
export const TITLE_MOTION = {
  enabled: true,
  // UI tunables (components/fly/hud/TitleScreen.jsx; timings in title.css)
  settleMs: 2600, // the entrance hands over to the settled title after this long
};

/** Flight instruments: speed and altitude tapes, a heading scale and a flight-path marker. */
export const FLIGHT_INSTRUMENTS = {
  enabled: true,
  // UI tunables (components/fly/hud/FlightInstruments.jsx). Per layout kind
  // (desktop | landscape | portrait): the half-window each tape shows, its
  // tick step and its label step, in kt, ft and degrees.
  speed: { desktop: { window: 60, step: 10, label: 20 }, landscape: { window: 45, step: 10, label: 20 }, portrait: { window: 45, step: 10, label: 20 } },
  altitude: { desktop: { window: 600, step: 100, label: 200 }, landscape: { window: 450, step: 100, label: 200 }, portrait: { window: 450, step: 100, label: 200 } },
  heading: { desktop: { window: 30, step: 5, label: 10 }, landscape: { window: 25, step: 5, label: 10 }, portrait: { window: 25, step: 5, label: 10 } },
  ladder: { desktop: true, landscape: false, portrait: false }, // the conformal pitch ladder around the marker
  trendSec: 6, // the vertical-speed cue: where the altitude will be in this many seconds
  speedTrendSec: 8, // the speed trend: where the speed will be in this many seconds
};

/** The hangar stage: studio light, a reflective floor, haze from the door, eased camera moves, an idle turntable. */
export const HANGAR_STAGE = {
  enabled: true,
  // UI tunables (components/fly/hud/HangarScene.jsx, StageBay). Light values
  // are illuminance at the aircraft (spots) or plain intensities (sun, fill,
  // hemisphere, environment); the reflective floor is Medium and up off phones.
  light: { env: 0.5, hemi: 0.3, sun: 3.6, fill: 0.55, key: 2.6, pool: 1.2, rim: 4.5 },
  sun: { elevationDeg: 40, azimuthDeg: 25 }, // beyond the open door; azimuth from the door's axis toward its left post
  floor: { color: '#56636d', mixStrength: 1.8, metalness: 0.15, roughness: 0.58 },
  haze: { shaft: 0.32, door: 0.16, dust: 0.6 }, // additive strengths
  turntable: { idleSec: 6, speed: 0.11, swayRad: 0.55 }, // seconds without input, rad/s; portrait sways ±swayRad instead of turning
  glide: { minSec: 0.9, maxSec: 1.5 }, // camera move length, by how far it swings
  reveal: { distance: 1.28, seconds: 1.7 }, // the first framing's push-in
};

/*
 * PLAY PASS (2026-10-21; FLY_PLAY_PASS.md) — free flight and Watch an Airport,
 * made into something people want to play. Five blocks, one per workstream,
 * read only through lib/fly/play-pass.js. ON by default (owner live-tests on
 * local main); `?flags=-NAME` shows the previous experience for one page load.
 * Each workstream adds its tunables inside its own block and nowhere else.
 */

/** HUD: a calm explorer HUD by default; the fighter instruments become an opt-in mode. */
export const CALM_HUD = {
  enabled: true,
  // UI tunables (components/fly/hud/CalmHud.jsx, calm-hud.js, calm-hud.css,
  // ExplorerGuide.jsx). Modes cycle in this order on `key` and persist under
  // `storageKey`; 'instruments' is the FLIGHT_INSTRUMENTS HUD exactly.
  modes: ['explorer', 'instruments', 'clean'],
  defaultMode: 'explorer',
  storageKey: 'fly-hud-mode',
  key: 'h',
  // Calm: the chrome dims after `afterSec` without input or an event and wakes
  // on the next one. Opacities are what each layer dims to (night dims further).
  calm: { afterSec: 6, cluster: 0.5, chrome: 0.38, minimap: 0.55, nightScale: 0.8 },
  // The steering cue: shown while the cursor is off-centre (beyond `showAt` ×
  // the mouse deadzone) and moving; fades `idleSec` after the cursor stops,
  // `centreSec` after it comes back to the centre. The needle grows to `needlePx`.
  cue: { showAt: 2, idleSec: 2.2, centreSec: 0.5, needlePx: 52 },
  // The keyboard legend: in full for the first `flights` flights (the first
  // `seconds` of each, after the reveal), then a one-line hint.
  legend: { flights: 3, seconds: 40, storageKey: 'fly-hud-legend-v1' },
  // The notice lane: one notice at a time. Scenery speaks only after
  // `sceneryAfterSec` of real degradation (a blocking part missing), retries
  // once by itself after `retryAfterSec` of it, shows for `showSec` and stays
  // quiet for `repeatSec` after; traffic speaks after `trafficAfterSec`.
  notices: { sceneryAfterSec: 30, retryAfterSec: 15, showSec: 9, trafficAfterSec: 15, repeatSec: 240, discoverySec: 5 },
  lowAglFt: 1000, // the cluster shows AGL, in amber, below this
  vsArrowFpm: 400, // the climb / descent arrow beside the altitude
  cleanPlaceSec: 6, // Clean: the place line shows this long when it changes
  gainMs: 1600, // the points chip's gain pulse
  captionMs: 1800, // the "HUD · Explorer" caption after a mode change
};

/** ENCOUNTERS: fly alongside, escort framing, the target you can actually see, honest low-level trails. */
export const ENCOUNTER_FEEL = {
  enabled: true,
  // The escort camera (lib/fly/escort-shot.js, through CinemaCamera): close in,
  // a PHOTO SHIP off the target's far side — the target large and sunlit, your
  // aircraft behind it in the same frame; far out, the over-the-shoulder
  // pursuit, with an arc between the two. Distances are TRUE metres.
  shot: {
    photoM: 320, // pair separation at and below which it is the pure photo-ship shot
    pursuitM: 1050, // …and at and above which it is the pure pursuit
    subjectK: 3.4, // camera distance from the target = its length × this…
    minM: 30, maxM: 260, // …clamped
    angleDeg: 30, // off the line from your aircraft through the target
    driftDeg: 8, driftSec: 36, // a slow breathing orbit around that angle
    elevDeg: 6, // camera above the target
    targetWeight: 0.6, // look axis between your aircraft (0) and the target (1), frame permitting
    posLambda: 3, lookLambda: 4.5,
    sideHoldSec: 10, // the sunlit side is chosen on entry and kept at least this long
    sunSwitch: 0.55, // …then changed only when the other side is this much better lit
  },
  // Formation on slow and small targets (lib/fly/escort-formation.js, through
  // the autopilot): the wing slot is held by speed ALONG the target's track and
  // a bounded heading correction ACROSS it, so overshooting a helicopter eases
  // back instead of flying a full loop. Targets slower than minMps × 1.1 keep
  // the classic law (it orbits a hover).
  formation: { alongK: 0.35, crossK: 0.45, crossMaxDeg: 32, minMps: 38 },
  // Alongside (lib/fly/encounters.mjs): drifting out of the slot drains the
  // 30 s timer at this many seconds per second instead of zeroing it.
  holdDecay: 1.5,
  // Any escort of a live aircraft within Nearby's reach counts toward a memory.
  adoptEscorts: true,
  // The payoff when the memory is earned: the camera eases to its best angle,
  // the shutter keeps a thumbnail, a lower third says so, then back to flying.
  payoff: { swingSec: 1.6, shutterSec: 1.9, holdSec: 4.2, fovPushDeg: 6, closeK: 0.8, release: true, thumbPx: 560, momentSec: 6.5 },
  // Clean frame: traffic labels and the lock reticle fade while the photo ship
  // frames the pair (the subject is the aircraft, not its bracket).
  cleanFrame: 0.6, // photo-ship weight at and above which the frame is clean
  // Honest trails (TrafficTracers' spotter trails). Below contrail-forming air
  // (sky-trails.js contrailFormation) a traffic trail is a thin light line,
  // never spreading vapour, and it gives way to the hull up close; the escorted
  // aircraft drops its trail entirely at escort range.
  trails: { lineHeadM: 5, lineTailM: 3, lineVapor: 0.55, lineNearM: [500, 1800], escortFadeM: [1200, 3500] },
};

/** CITY: building facades that read as real cities from the air. */
export const CITY_FACADES = {
  enabled: true,
  // Daytime look of the Enhanced satellite buildings (lib/fly/city-facades.js
  // patches lib/fly/satellite-architecture-material.js; flag off = the shader
  // text and cache key of before). Weighted by day, so full night, Classic,
  // Neon and the toy world are unchanged. Colours are sRGB hex albedos; the
  // shader converts them to linear and the cinema art pass then saturates
  // them ×1.3, so they are authored a little quiet.
  // Per region (the worker's Natural Earth style of the chunks around the
  // player): 4 masonry (brick/stone), 4 render (plaster/siding/tile), 2
  // pitched roofs, 2 concrete. Eased over `regionEaseSec` when it changes.
  regions: {
    temperate: { masonry: ['#7a4e43', '#6a4a3d', '#a68f70', '#bfb296'], render: ['#d6d2c8', '#c8b996', '#aeaca5', '#9aa3a6'], pitched: ['#4a4846', '#5d4b3f'], concrete: ['#b4b0a6', '#8e8b85'] },
    europe: { masonry: ['#84503e', '#694737', '#a8896a', '#c1b498'], render: ['#d9d1c0', '#cbbb98', '#bdb5a5', '#d3c1a2'], pitched: ['#8a4a33', '#4b4e52'], concrete: ['#b6b1a6', '#99968e'] },
    mediterranean: { masonry: ['#b79b75', '#a67e5c', '#c8ae88', '#9a6d50'], render: ['#e2d8c2', '#d8c196', '#d4b18a', '#c8bdab'], pitched: ['#a1563a', '#8c5841'], concrete: ['#c1bbad', '#a6a194'] },
    'east-asia': { masonry: ['#c8c4ba', '#b3ab9e', '#a1998d', '#8c8883'], render: ['#dddbd5', '#cecbc4', '#c3bfb5', '#b7b8b4'], pitched: ['#4e575f', '#3e4143'], concrete: ['#c7c5bf', '#a4a4a1'] },
    'tropical-asia': { masonry: ['#c3b398', '#b29a7e', '#a39688', '#cfc2a8'], render: ['#dfdbce', '#d7c9a6', '#c7cfc6', '#d8c5b3'], pitched: ['#894e39', '#6c594b'], concrete: ['#bebaaf', '#9f9b93'] },
    'south-asia': { masonry: ['#bf9b76', '#a77f5b', '#b4a38b', '#997357'], render: ['#dcd1bb', '#d3bd94', '#c6c1b7', '#d7bfa1'], pitched: ['#99694b', '#7d6957'], concrete: ['#bcb5a7', '#a09a8d'] },
    arid: { masonry: ['#d1bd98', '#c3a982', '#b79c7a', '#dbcaa8'], render: ['#e5decd', '#dbcdb0', '#d1c2a0', '#c8bead'], pitched: ['#b29f7d', '#9f896b'], concrete: ['#ccc5b4', '#b2ac9e'] },
    latin: { masonry: ['#a3694b', '#8b5943', '#bfa182', '#b4997b'], render: ['#dfd7c5', '#d8c39b', '#ced1c7', '#d5b79f'], pitched: ['#995135', '#7a5947'], concrete: ['#b9b4a9', '#9a968e'] },
    oceania: { masonry: ['#9b5b43', '#b48d6b', '#c3b399', '#7d5947'], render: ['#dcd8ce', '#cec3ac', '#bec1be', '#d1c6b5'], pitched: ['#4d5357', '#6a4a3d'], concrete: ['#b9b5ac', '#99978f'] },
  },
  regionEaseSec: 2.5, // palette crossfade when the region under the player changes
  // Curtain walls: dark tinted glass whose brightness is the sky it reflects.
  glass: ['#283844', '#233d3b', '#3a3128', '#2a2f34', '#47586a'], // blue-grey, green, bronze, charcoal, silver-blue
  // Guessed cladding for the apartment / masonry / office families: the ends
  // of masonry, render and concrete on one 0–1 scale (curtain wall above the
  // last). The glass family is always curtain wall; houses keep render/brick.
  claddingCuts: { apartment: [0.42, 0.8, 0.95], masonry: [0.62, 0.76, 0.92], office: [0.22, 0.32, 0.6] },
  // That choice is made per city-block cell of the building's anchor, so the
  // separately mapped parts of one tower agree (scene units; the period is a
  // multiple of REBASE_CALM's 704 so the wrapped phase stays exact).
  cell: { units: 64, periodCells: 88 },
  airportCurtainShare: 0.5,
  frame: { mullion: 0.05, spandrel: 0.16 }, // half-widths in facade cells: the frame lines at the cell edges
  reflect: 3.4, // indirect (sky) specular gain on curtain glass; the material's own envMapIntensity is 0.5
  skyBias: 0.4, // lifts the glass reflection toward the horizon (0 = the true mirror direction)
  panelTilt: 0.12, // per-panel spread of that lift (near panels only): the patchwork of a real curtain wall
  glassRoughness: [0.05, 0.12], // per building
  glassF0: [0.1, 0.3], // per building: clear to coated (reflective) curtain walls
  coatTint: 0.5, // how much the glass tint colours its own reflection (0 = a neutral dielectric)
  // Industrial cladding, and flat roofs: white membrane, pale gravel, grey,
  // tar, planted. Shares are the fractions of flat roofs, in that order.
  metal: ['#babdbc', '#a8a99f', '#8f9ca1', '#cfcfc8'],
  flatRoofs: ['#c3c1b9', '#9e9a90', '#78766f', '#454441', '#5b6448'],
  flatRoofShares: [0.18, 0.27, 0.3, 0.2, 0.05],
  parapetShade: 0.85, // upright roof geometry (parapets, penthouses, plant, gable ends) against the building's facade colour
  roofJointKeep: 0.25, // how much of the shipped flat-roof seam striping stays (corrugated industrial roofs keep all of it)
  valueJitter: [0.9, 1.08], // per-building albedo multiplier range
};

/** DIRECTOR: Watch an Airport tells you where to look and can watch for you. */
export const LOUNGE_DIRECTOR = {
  enabled: true,
  // UI and camera tunables (lib/fly/airport-watch-director.mjs, the runtime in
  // lib/fly/airport-watch-director-runtime.js, components/fly/hud/lounge/
  // DirectorHud.jsx and the clean sky in LoungeOverlay.jsx). Seconds, metres, m/s.
  // The next movement: landings by board ETA, a takeoff roll now, a departure
  // climbing out soon after; penalties push back landings you cannot see.
  // inUseS: a landing not yet aligned with a runway is expected on the one the
  // last aligned arrival used, for this long (its locator points at that touchdown zone).
  next: { horizonS: 900, switchS: 20, hiddenTouchdownS: 40, otherRunwayS: 10, climbS: 70, climbPerKmS: 14, climbRangeM: 5000, refreshMs: 500, inUseS: 900 },
  // The clean sky: idle brackets only where they help. Airborne contacts within
  // bracketM, arrivals/departures within movementM and ground traffic moving
  // within groundMovingM keep a bracket; dotM and nearer earn a faint dot; the
  // rest draw nothing (still pickable). phaseLabels besides the next and the selection.
  sky: { bracketM: 7000, movementM: 16000, dotM: 26000, dotAlpha: 0.34, groundMovingM: 3200, groundMovingMs: 2.5, phaseLabels: 1 },
  // The locator on the next movement: a ring on it in view, an edge arrow (with
  // its countdown) toward it, or toward its touchdown zone while it is unseen.
  locator: { ringPx: 15, edgeInsetPx: 58, touchdownAlongM: 380 },
  // Steady binoculars: on a selection they frame it for its range (its span
  // fills `fill` of the vertical field) and hold it with a stiffer lock.
  // bodyM: where the body of an aircraft the fleet stands on the drawn ground
  // sits above it (the aim point; reported heights near the field are coarse).
  // nakedMag: nearer than the range this framing needs, the auto director leaves the glasses down.
  optics: { fill: 0.2, minMag: 3, maxMag: 25, lockOmega: 13, rateFilterSec: 0.12, bodyM: 3, nakedMag: 1.6 },
  // A watched movement (N, a board row, the auto director): the head eases into
  // the swing, follows through the event, then lets go.
  watch: { slewOmega: 2.4, slewRampSec: 1.6, rolloutHoldS: 7, landedDoneS: 16, taxiMs: 15, climbHoldS: 9, airborneDoneS: 16, climbWatchS: 14, climbDoneRangeM: 7500, lostS: 4, maxWatchS: 300 },
  // The auto director (H, "Watch for me"): it takes a movement leadS before its
  // moment, raises the glasses on short final (closeEtaS / closeRangeM), rests
  // on the runway restS between subjects, and fills quiet spells with an
  // aircraft moving on the ground within fillerRangeM for fillerS.
  director: { leadS: 70, closeEtaS: 38, closeRangeM: 5200, restS: 4, fillerS: 14, fillerRangeM: 2600, fillerCooldownS: 20, captionS: 8 },
  // Moments: touchdown and liftoff of the watched aircraft (or the next one) as
  // a brief lower-third; speeds that make a ground/air change a real one. A
  // landing the feed never flags on the ground touches down once it is over its
  // runway pastThresholdM beyond the threshold (within runwayM), on the
  // centreline (centrelineM) and not climbing (levelMs).
  // recentS: a movement shown or watched this recently still earns its moment.
  moments: { touchdownMinMs: 30, liftoffMinMs: 38, showS: 5.5, rangeM: 9000, pastThresholdM: 250, runwayM: 4500, centrelineM: 90, levelMs: 1.5, recentS: 60 },
};

/** APRON: the airfield ground seen from the lounge — concrete, markings, grass, the far edge. */
export const APRON_DETAIL = {
  enabled: true,
  // Tunables (lib/fly/airfield/airfield-apron.js, airfield-ground.js). Metres,
  // linear albedo, and multipliers of the darkening each effect applies.
  // The detail field: a square of 2*halfM around the lounge, built a few ms a
  // frame after the layers (never on touch devices, which keep the old look).
  field: { sizePx: 2048, halfM: 3200, budgetMs: 3 },
  tiers: ['high', 'medium'], // quality tiers that draw the detail; 'low' draws the previous look
  slab: { lengthM: 6.1, laneM: 7.5 }, // concrete: transverse joint spacing, paving lane width
  concrete: { albedo: 0.31, levelCap: 1.12 }, // the imagery may brighten pavement at most levelCap
  runway: { levelCap: 1.15, rollWear: 0.55 },
  wear: { taxi: 0.32, stains: 1.15, border: 1, edge: 0.6 }, // taxi paths, stand stains, marking borders, edge dirt
  shoulderM: [7.5, 3.5, 0], // paved taxiway shoulders by airport class (code E/F, C/D, small)
  grass: { mowSheen: 0.26, patches: 1, verge: 1, zones: 1, stripM: 75, blast: 1 }, // zones: mown runway strips vs the rough; blast: scoured runway ends
  night: { flood: 0.4, floodColor: [1, 0.86, 0.7] }, // aprons floodlit at night: strength, linear colour
  // Rain (runtime.weather): soaked albedo multiplier, wet roughness, how far the
  // puddles spread at full wetness; light rain is at least rainFloor wet; seconds
  // to soak and to dry (exponential).
  wet: { soaked: 0.62, roughness: 0.14, puddles: 0.35, rainFloor: 0.45, soakSec: 60, drySec: 600 },
};

/**
 * LOUNGE MOBILE (2026-10-29; FLY_LOUNGE_MOBILE.md is the plan and record) —
 * the observation lounge on phones and tablets: touch look, pinch zoom, tap
 * to select, a walk stick, a portrait-first binocular view and a thumb-first
 * HUD. Read only through lib/fly/lounge-mobile.js.
 * ON (owner-requested, 2026-10-29). ?flags=-LOUNGE_MOBILE restores the
 * phone/tablet exclusion (livingAirportsOn() false on coarse-touch devices)
 * for one page load. `tablets: false` keeps iPad-class devices excluded while
 * phones keep the lounge. Desktop never reads this block.
 */
export const LOUNGE_MOBILE = { enabled: true, tablets: true };

/** TRUE EARTH: mobile Enhanced depth/cost review, 2026-10-29.
 * ?flags=MOBILE_ENHANCED previews on touch devices at Medium/High.
 * Owner certification on a physical phone is still required before shipping.
 */
export const MOBILE_ENHANCED = {
  enabled: false,
  bloom: true,
  bloomScale: 0.3,
  bloomLevels: 5,
  // Reuse the existing world-surface indirect-light term. Direct light,
  // emissive lights, the aircraft, and the night endpoint remain unchanged.
  daylightDepth: 0.45,
  // One existing shadow map; extend its view only enough to reach nearby ground.
  shadowMaxRangeM: 1200,
  shadowAglScale: 1.6,
  shadowPaddingM: 180,
  shadowResponseSec: 1,
};

/*
 * SHIP PASS (2026-10-30; FLY_SHIP_PASS.md) — polish and certify: FRAME, SKY,
 * CITY, LIGHT and RELEASE. Twenty blocks, read only through
 * lib/fly/ship-pass.js (`shipPassOn(name)`, `shipPassBlock(name)`). W0 seeds
 * every block `enabled:false`; the owning stream flips its own block in the
 * commit that lands the consumer (D6), and a look flag only after its RTX
 * 5080 motion check (FLY_SHIP_PASS.md 3.6). `?flags=NAME` / `?flags=-NAME`
 * changes one page load. A stream adds tunables inside its own braces only.
 */

/** FRAME (FR-1, FR-2, FR-3): program census, the prewarm registry, checkShaderErrors:false in production. */
export const SHADER_READY = {
  // ON (FLY_SHIP_PASS.md 3.2): FR-1/2/3 node gates and the production smoke
  // (scripts/verify-ship-frame-browser.cjs --arms=off,on,player,default
  // against `next start`, fixture + SwiftShader: 50/50, the player arm reading
  // checkShaderErrors false) pass. Behaviour only: no shader text or program
  // key moves. `?flags=-SHADER_READY` is the W0 renderer for one page load.
  enabled: true,
};

/** FRAME (FR-5, FR-7, FR-8, FR-9): 30 Hz cadence lock, frame-rate modes, turn-hitch budgets, soak fixes. */
export const PACE_ADAPT = {
  // ON (FLY_SHIP_PASS.md 3.2): the FR-5 node gate holds a synthetic 30 Hz
  // stream at rung 0 for 5 simulated minutes and still steps a 30 Hz overload
  // (scripts/verify-ship-frame.mjs). `?flags=-PACE_ADAPT` restores W0 pacing.
  enabled: true,
  // FR-5: PERF_GOVERNOR.refreshSnap plus the capped rates, so a page that
  // boots under a 30 Hz cap (Low Power Mode, Energy Saver) targets 30.
  refreshSnap: [30, 48, 50, 60, 90, 120, 144],
  // FR-5: the mid-session cadence lock (lib/fly/pace-adapt.js). A window of
  // `windowFrames` intervals within `tolMs` of 33.3 ms, spread <= `maxStdMs`,
  // with the frame's own work <= `workFrac` of the interval, is a cap.
  lock: { lockHz: 30, windowFrames: 90, tolMs: 2.5, maxStdMs: 2.5, workFrac: 0.6 },
  // A GPU-bound desktop quantizes to 33.3 ms under vsync too, and GPU time is
  // not readable everywhere: the mid-session lock is for touch devices,
  // Battery saver and a 30 Hz boot unless this is true.
  lockDesktop: false,
  displayProbeMs: 1000, // the rAF probe behind Match display and the '60' cap
  // FR-9: Battery saver = 30 fps plus this cinema effect floor (3 = the
  // phone-lean profile on touch devices).
  batterySaverEffects: 3,
  // FR-9: when to suggest Battery saver (calm-hud notice lane, touch only).
  suggest: { watchMinutes: 10, showSec: 9, onLatch: true },
  // FR-7: the post-reveal prewarm slice waits for a frame with headroom; its
  // bar was a fixed 24 ms, which a 30 Hz page (33 ms frames) never offers, so
  // the queue stalled 20 s and then drained on 50 ms frames. Under
  // PACE_ADAPT the bar follows the governor's target: barK × target
  // interval (24.2 ms at 60 fps, i.e. today's 24; 48 ms at 30).
  sliceBar: { enabled: true, barK: 1.45 },
  // FR-8: the turn budget (lib/fly/finalize-pace.js). SHIPS OFF: its benefit
  // is a 5080 / iPhone turn measurement (scripts/verify-ship-frame-yaw.cjs).
  turn: { enabled: false, yawDegPerSec: 25, budgetK: 0.5 },
};

/** FRAME (FR-10, FR-11, FR-13): boot micro-benchmark start tier, device classes, the policy table. */
export const DEVICE_POLICY = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-DEVICE_POLICY` is the pre-pass behaviour for one page load.
  enabled: true,
  // FR-10: the boot micro-benchmark (lib/fly/gpu-benchmark.js). PROVISIONAL
  // thresholds: no device report exists yet (FLY_SHIP_PASS.md W0.6); the
  // owner's first reports set them.
  benchmark: {
    maxMs: 1500, // hard cap on the whole measurement, inside the boot hold
    batchMs: 40, // a batch doubles until it takes this long
    size: 512, // offscreen target edge, px
    thresholds: { highFillMpixPerMs: 4, mediumFillMpixPerMs: 0.8, highCloudMs: 3, mediumCloudMs: 12 },
  },
  // FR-13: the dynamic near plane, only where the renderer has no reversed
  // depth (lib/fly/dynamic-near.js). The owner's iPhone report decides.
  dynamicNear: true,
};

/** FRAME (FR-12): render scale up to 1.5× on DPR-1 displays at Ultra, shed first. */
export const ULTRA_SUPERSAMPLE = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-ULTRA_SUPERSAMPLE` is the pre-pass behaviour for one page load.
  enabled: true,
  // The top governor rung on a DPR-1 display at Ultra with a 'high' boot
  // benchmark (needs DEVICE_POLICY for the score); the first rung shed.
  maxScale: 1.5,
};

/** SKY (SK-2): the atmosphere half of the grey-veil fix. */
export const AERIAL_CLARITY = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-AERIAL_CLARITY` is the pre-pass behaviour for one page load.
  enabled: true,
  // lib/fly/aerial-clarity.js: in clear daylight, from altitude, the share of
  // the aerial in-scatter removed from the near and mid field...
  strength: 0.45,
  // ...full inside nearKm of distance, back to the physical value by farKm
  // (the 50 km band and the horizon keep exactly the depth they had)...
  nearKm: 12,
  farKm: 45,
  // ...and only from this eye height (m AGL): none below the first, full above the second.
  eyeRampM: [900, 2600],
};

/** SKY (SK-3): ephemeris moon, real phase, an art floor on moonlight. */
export const REAL_MOON = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-REAL_MOON` is the pre-pass behaviour for one page load.
  enabled: true,
  // D15's art floor: moonlight never drops below this share of today's
  // (always-full, 34°) moon key, i.e. a quarter moon (illuminated 0.5) at
  // today's height. Below it, the missing light arrives as shadowless sky
  // fill (lib/fly/sun-model.js moonLight).
  floorK: 0.5,
  // The moon disc and key fade in across this TRUE altitude band (degrees):
  // no disc and no key below the first value, full above the second.
  horizonBandDeg: [-1, 2],
  // The key never comes from lower than this (degrees): a moon on the horizon
  // lights from the horizon, not from under the ground.
  minKeyElDeg: 2,
  // Night exposure follows the moonlight part way (a dim night opens up by
  // adapt x log2(1 / light), at most adapt x log2(1 / floorK) stops).
  exposureAdapt: 0.5,
  // The phase terminator on the disc: the unlit limb keeps this share
  // (earthshine) and the terminator is this soft (in cos units).
  earthshine: 0.06,
  terminatorSoft: 0.06,
};

/** SKY (SK-4): cheap aerial perspective and a far-cloud lite for Medium and phones. */
export const SKY_LITE = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-SKY_LITE` is the pre-pass behaviour for one page load.
  enabled: true,
};

/** CITY (CT-2, CT-3): detailed city to about 4,500 m on High/Ultra; a better skyline mass elsewhere. */
export const CITY_RANGE = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-CITY_RANGE` is the pre-pass behaviour for one page load.
  enabled: true,
  // Read only through lib/fly/city-range.js. The pre-marker SAT_BLDG_FADE and
  // SAT_SKYLINE blocks are never edited: with the flag off nothing below is
  // read and the shipped bands rule.
  //
  // CT-2, desktop High / Ultra (deviceFeature('CITY_RANGE').budget.detailedM
  // is non-null there): the detailed ring stays live to about 4,500 m eye
  // height instead of dithering out across 2,400-3,000 m.
  //   liteStartM  past this eye AGL every chunk draws its BODY range only
  //               (walls and roof caps; the worker's parapet / plant / ledge
  //               tail is retired) and the tier's surface-detail term is
  //               switched out: the LITE LOD. Same programs, same draws.
  //   fadeStartM / fadeEndM  the Bayer dissolve band (SAT_BLDG_FADE's own
  //               mechanism, higher). The skyline's coverage mask reads the
  //               same fade, so the mass fills in exactly under the dissolve.
  //   evictM      eviction only once the ring is invisible (> fadeEndM).
  //   armOnM      a descent re-arms the ring below this (< evictM).
  liteStartM: 2400,
  fadeStartM: 4500,
  fadeEndM: 5000,
  evictM: 5200,
  armOnM: 5000,
  // CT-2, every tier the policy allows (the far mass is one ring on High and
  // on phones; Medium and phones lean on it most): in a DENSE CORE the
  // skyline admits mapped heights from denseMinH instead of SAT_SKYLINE.minH
  // (35 m). A z14 tile is a dense core when at least denseTallCount of its
  // polygons are already mapped >= SAT_SKYLINE.minH, so a suburb or a lone
  // tower never qualifies, and untagged footprints are never read (the Owens
  // lock and the far-suburb hatch are untouched).
  skyline: { denseMinH: 20, denseTallCount: 40 },
};

/** CITY (CT-4): city light from altitude on phones and Low. */
export const NIGHT_LITE = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-NIGHT_LITE` is the pre-pass behaviour for one page load.
  enabled: true,
  // Read only through lib/fly/night-lite.js. Where the Enhanced aerial pass's
  // VIIRS city lights (NIGHT_LIGHTS) are off (phones, Low), every city past
  // the generated road ring was black from altitude. This is ONE instanced
  // draw of flat, ground-hugging light pools at the POI cities (no dome: the
  // old SatCityGlow hemispheres were retired in Enhanced because their
  // silhouettes stood up against the horizon), bent per vertex with the
  // ground (world-bend 'world-bend'), additive, no depth write, and hidden by
  // day (zero draws). Devices: deviceFeature('NIGHT_LITE') (touch or Low).
  pool: 64, // instance ceiling, nearest cities win
  // Range: full strength out to the policy's budget.reachM (60 km), fading out
  // over farFadeK x that, and never past the terrain's own dissolve: the
  // pools fade across edgeFade x the world edge band's END (getEdgeFade), the
  // fractions NIGHT_LIGHTS.farFade uses, so light never floats past the ground.
  farFadeK: 1.25,
  edgeFade: [0.82, 0.98],
  // Hand-off with the generated city: the pools fade in across this fraction
  // of the satellite road ring (SAT_ROADS.ring.r), where the street lights and
  // windows already are the city (NIGHT_LIGHTS.nearFade's idea, a touch later
  // so the two never double up).
  nearFade: [0.55, 1.25],
  radiusM: 2600, // pool radius at close range (a metro core plus its streets)
  // Distant pools grow so a horizon city reads as a band of light, not a
  // sub-pixel dot (the SAT_CITY_GLOW.farScale shape).
  farScale: { startM: 20000, endM: 70000, mul: 2.4 },
  // The radial profile baked into the disc's vertex colours: a hot core of
  // coreFrac x radius at coreGain, then the sodium halo falling to 0 at the
  // rim (no hard edge anywhere).
  rings: 6,
  segments: 28,
  coreFrac: 0.3,
  coreGain: 1,
  haloGain: 0.42,
  color: '#ffb066', // sodium (= SAT_CITY_GLOW.color, one night palette)
  coreColor: '#ffd9a3',
  gain: 0.5, // overall additive strength (x fade x night ramp)
  // The night ramp: the road network's own (SAT_ROADS.night, SAT_CITY_GLOW).
  dayFrac: 0.3,
  gamma: 1.5,
  liftM: 6, // above the raw DEM, so a coarse sample never buries a pool
  refreshSec: 2, // placement cadence (never per frame); a rebase re-places at once
};

/** CITY (CT-5): night handoff seam, sun-keyed twilight, local-time window occupancy. */
export const NIGHT_RHYTHM = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-NIGHT_RHYTHM` is the pre-pass behaviour for one page load.
  enabled: true,
  // Read only through lib/fly/night-rhythm.js. Three changes, no new program
  // (each anchored edit replaces its program's text under its own key suffix,
  // so the program COUNT is unchanged; verify-ship-city counts them).
  //
  // (a) THE HAND-OFF SEAM. NIGHT_LIGHTS' street-lamp light faded in across
  // 0.3-1.4 x the generated road ring (NIGHT_LIGHTS.nearFade), so inside the
  // ring both lit the same streets (a brighter band) and just past its edge
  // the lamps were still partial (a darker one): a visible ring at altitude.
  // Here the lamps arrive across `band` x the ring (they are full where the
  // ring's own street lights stop) at `gain` x their radiance, easing to 1
  // over `easeK` x the ring past it. `gain` is the owner's calibration knob
  // (the ring-edge luma profile on the 5080; the venue cannot draw VIIRS).
  seam: { band: [0.8, 1.05], gain: 1, easeK: 0.35 },
  // (b) TWILIGHT. Window light (the Enhanced architecture) followed the cinema
  // night weight, 0 above -2 deg and full only at -12 deg, so a blue-hour city
  // was unlit and pale. Window emission now takes at least this weight from
  // the TRUE sun elevation (deg): 0 above offEl, 1 by fullEl (civil dusk,
  // when street photocells have switched).
  twilight: { offEl: 1, fullEl: -6 },
  // (c) OCCUPANCY by LOCAL SOLAR HOUR (12 + the sun's hour angle / 15 deg, so
  // no clock or time zone is read): piecewise-linear [hour, share] curves,
  // wrapping at 24, written to ONE uniform (office, residential, other,
  // twilight). A window is lit while its stable per-cell hash is under the
  // share, so windows go dark one by one as the evening goes on: the window
  // share falls after ~23:00, offices empty late in the evening, homes stay
  // warm until bedtime. Daytime values are never seen (no window emits by day).
  occupancy: {
    office: [[0, 0.22], [5, 0.15], [7, 0.6], [9, 1], [17, 1], [19, 0.85], [21, 0.6], [23, 0.38], [24, 0.22]],
    residential: [[0, 0.5], [2, 0.3], [4, 0.2], [6, 0.45], [8, 0.6], [17, 0.8], [19, 1], [23, 1], [24, 0.5]],
    other: [[0, 0.35], [4, 0.25], [7, 0.6], [18, 1], [22, 0.85], [24, 0.35]],
  },
};

/** LIGHT (LT-2): mountains shadow valleys (a terrain map on desktop, a horizon map on phones). */
export const TERRAIN_SHADOW = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-TERRAIN_SHADOW` is the pre-pass behaviour for one page load.
  enabled: true,
  // Desktop: a terrain-only orthographic depth map along the key light
  // (lib/fly/terrain-shadow.js). Its size, reach and refresh rate are the
  // device policy's budget (mapSize, rangeM, hz); these are the geometry
  // margins. heightSpanM: the ridge above / valley below the map centre the
  // light-space box must hold (curvature drop included); pullBackM: how far
  // past the reach the light camera stands, so no ridge is behind it.
  heightSpanM: 4500,
  pullBackM: 12000,
  // Receiver bias in map texels: a constant depth bias, plus an offset along
  // the surface normal that grows as the slope turns from the light.
  depthBiasTexels: 1.5,
  normalOffsetTexels: 1.25,
  // Outer fraction of the map over which the shadow fades out (no hard edge).
  edgeFade: 0.08,
  // Tile draws per refresh (a bound, not a target) and how much of the
  // direct light a shadowed fragment loses (1 = all of it).
  maxTiles: 400,
  strength: 1,
  // Seconds to ease a fresh map in, and to fade the shadow on and off.
  fadeSec: 0.6,
  // Touch devices: a CPU horizon map around the aircraft from the rendered
  // terrain (terrain-ground-query.js). Grid size and rate are the policy's
  // (gridN, hz). Half-width of the grid in true metres, the CPU budget per
  // frame for its ground queries and march, and the penumbra (metres of
  // height over which a ridge goes from lit to shadowed).
  horizonRangeM: 8000,
  horizonBudgetMs: 0.3,
  horizonSoftM: 30,
  // A complete grid is sampled again this often (finer tiles land later).
  horizonResampleSec: 8,
};

/** LIGHT (LT-3): live aircraft cast shadows (or contact blobs). */
export const TRAFFIC_SHADOWS = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-TRAFFIC_SHADOWS` is the pre-pass behaviour for one page load.
  enabled: true,
  // High / Ultra desktop ('caster' path): live aircraft within casterRangeM of
  // the camera cast into the cinema cascades through the fleet depth
  // material; at most maxCasterMeshes instanced meshes cast, each culled per
  // cascade, and the shadow draws per frame are capped by the policy budget.
  casterRangeM: 4000,
  maxCasterMeshes: 2,
  // Medium and touch ('blob' path): an analytic contact blob on the drawn
  // ground under aircraft below the policy's blobBelowAglM. opacity at the
  // wheels; footprint padding over span x length; how far (in body lengths)
  // the low sun may stretch it; lift above the ground (metres).
  blob: { opacity: 0.5, spanPad: 1.05, lengthPad: 1.1, sunStretchMax: 2.5, liftM: 0.3, maxBlobs: 48 },
};

/** LIGHT (LT-4): the player aircraft receives shadows on High/Ultra. */
export const AIRFRAME_SHADOW = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-AIRFRAME_SHADOW` is the pre-pass behaviour for one page load.
  enabled: true,
  // Chase and photo views: cascade 0 is fitted to end just past the aircraft
  // (camera distance + fitPad x the airframe's half-length), never shorter
  // than minFitM nor longer than maxFitFrac of the shadow range. refitFrac:
  // the relative change in that break that triggers a refit (hysteresis).
  fitPad: 1.6,
  minFitM: 40,
  maxFitFrac: 0.35,
  refitFrac: 0.12,
  // Cascade 0's normal bias, in its own texels, clamped (scene units).
  normalBiasTexels: 1.5,
  minNormalBias: 0.02,
  maxNormalBias: 0.65,
};

/** LIGHT (LT-5): Medium-desktop shadow range follows altitude. */
export const SHADOW_REACH = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-SHADOW_REACH` is the pre-pass behaviour for one page load.
  enabled: true,
  // Medium desktops: the single cascade's range follows AGL (MOBILE_ENHANCED's
  // rule, lib/fly/mobile-enhanced.js), same map size and cascade count.
  shadowMaxRangeM: 1200,
  shadowAglScale: 1.6,
  shadowPaddingM: 180,
  shadowResponseSec: 1,
};

/** LIGHT (LT-6): supersampled photo export. */
export const PHOTO_HIRES = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-PHOTO_HIRES` is the pre-pass behaviour for one page load.
  enabled: true,
  // Wanted supersample over the drawing buffer; the device policy caps it
  // (maxScale, maxLongPx). minLongPx: aim at least this long side when the
  // policy allows it. settleFrames: extra renders at the export size before
  // the read, for passes that blend over frames. releaseFrames: frames the
  // quality governor stays held after the capture (the long frame lands in
  // the next frame's delta). maxTiles: the tiling bound where the export
  // exceeds MAX_TEXTURE_SIZE / MAX_RENDERBUFFER_SIZE / MAX_VIEWPORT_DIMS.
  scale: 3,
  // 'auto' on phones and tablets: 2x, raised just to minLongPx when the
  // policy's maxScale allows (a 1266 px phone buffer -> 2,560, not 3,798).
  touchScale: 2,
  minLongPx: 2560,
  settleFrames: 1,
  releaseFrames: 3,
  maxTiles: 16,
};

/** LIGHT (LT-7): light liveries no longer blow out; a cheaper reflector on Medium. */
export const HANGAR_EXPOSURE = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-HANGAR_EXPOSURE` is the pre-pass behaviour for one page load.
  enabled: true,
  // The studio key, pool, rims and door sun scale by the livery's albedo
  // luminance: targetLuma keeps today's intensities, lighter liveries dim
  // toward minScale, darker ones never brighten past today (maxScale).
  targetLuma: 0.42,
  minScale: 0.55,
  maxScale: 1,
  // Medium: the reflective floor renders at this fraction of its size.
  reflectorScale: 0.5,
};

/** RELEASE (RL-2): the calm explorer by default; the arcade systems are opt-in. */
export const CHALLENGE_LAYER = {
  // ON (D6, behaviour not look): lib/fly/challenge.js. A fresh profile is calm
  // (no crashes, combos, near-miss, run summary or tower-buzz contracts); the
  // Settings "Challenge mode" row turns them on, and a saved Round 18
  // `fly-crash-mode='stakes'` migrates to Challenge on once.
  // `?flags=-CHALLENGE_LAYER` is the pre-pass game for one page load.
  enabled: true,
};

/** RELEASE (RL-4): ?watch= / ?fly= / ?at= / ?journey= entry links and Copy link. */
export const DEEP_LINKS = {
  // ON at the merge to main (owner, 2026-10-30): every Ship Pass feature is
  // enabled. `?flags=-DEEP_LINKS` is the pre-pass behaviour for one page load.
  enabled: true,
};

/** RELEASE (RL-6): product event schema, consent prompt, opt-in error telemetry. */
export const ANALYTICS_V2 = {
  // ON (D6, behaviour not look): lib/fly/analytics.js. Nothing loads or sends
  // without consent: the venue's browser legs (verify-ship-release-browser,
  // the PostHog host intercepted) saw zero requests on six legs with the flag
  // on and no consent, and the 'yes' leg is the positive control. The consent
  // card asks once, on the title, after a first completed flight; the choice
  // persists (`fly-analytics-consent`). `?flags=-ANALYTICS_V2` is the pre-pass
  // adventure-only analytics for one page load.
  enabled: true,
};

/** RELEASE (RL-8): production service worker for first-party static assets, install hint. */
export const OFFLINE_SHELL = {
  // ON (D6, behaviour not look): lib/fly/offline-shell.js registers public/sw.js
  // in production builds only (never in dev; under automation only when pinned)
  // after load + idle. Venue evidence (verify-offline-shell): the cache holds
  // only first-party allowlisted assets, and an offline launch shows the title.
  // Turning this OFF is the kill switch: the next page load retires and
  // unregisters the worker and deletes its caches. `?flags=-OFFLINE_SHELL`.
  enabled: true,
};

/** Callsign-based live airline and military paint (FLY_OPERATOR_LIVERIES.md).
 * Enabled at the owner's request, 2026-10-31. ?flags=-OPERATOR_LIVERIES reverts.
 */
export const OPERATOR_LIVERIES = { enabled: true };

/** TRUE EARTH: high-resolution commercial paint and selectable airline finishes.
 * Enabled at the owner's request, 2026-10-31. ?flags=-COMMERCIAL_PAINT reverts.
 */
export const COMMERCIAL_PAINT = { enabled: true };

/** TRUE EARTH: scanned Liberty figure, architectural pedestal and three bounded LODs.
 * Enabled at the owner's request, 2026-10-31. ?flags=-LIBERTY_DETAIL reverts.
 */
export const LIBERTY_DETAIL = { enabled: true };

/** TRUE EARTH: authored architecture, material separation and three LODs for
 * the eleven other marquee landmarks. Enabled at the owner's request, 2026-10-31.
 * ?flags=-LANDMARK_FIDELITY restores the previous models for one page load.
 */
export const LANDMARK_FIDELITY = { enabled: true };

/** TRUE EARTH: neutral architectural materials and daylight, differentiated
 * glazing, filtered facade detail and roof finishes. Enabled at the owner's
 * request, 2026-11-01. Roll back with ?flags=-BUILDING_REALISM.
 */
export const BUILDING_REALISM = { enabled: true };

/** TRUE EARTH: bounded mapped low/mid-rise mass beyond the detailed city,
 * with continuous haze and residency-aware LOD handoff. Enabled at the owner's
 * request, 2026-11-01. See FLY_BUILDING_REALISM.md for budgets and evidence.
 */
export const CITY_HORIZON = { enabled: true };

/** TRUE EARTH: continuous blue-hour sky and matching aerial perspective,
 * without the clipped orange rim or the civil-twilight blackout. Enabled at
 * the owner's request, 2026-11-01. Roll back with ?flags=-TWILIGHT_BALANCE.
 */
export const TWILIGHT_BALANCE = { enabled: true };

/** TRUE EARTH: CC0 scanned surface arrays, device-native KTX2 compression and
 * slope-aware rock detail. Enabled at the owner's request, 2026-11-01. */
export const MATERIAL_SCANS = { enabled: true };

/** TRUE EARTH: bounded natural silhouettes and architectural family refinement.
 * No density/radius increase. Enabled at the owner's request, 2026-11-01. */
export const SCENERY_FORMS = { enabled: true };

/** TRUE EARTH: Manhattan / Yosemite geographic art profiles and local USGS DEM.
 * Packs replace their corresponding generic content; no second terrain sheet.
 * Enabled at the owner's request, 2026-11-01. */
export const SHOWCASE_EARTH = { enabled: true };

/** TRUE EARTH: reduce distant city work and smoothly average small facade
 * detail into the existing aerial perspective. Preview pending owner review. */
export const DISTANCE_SOFTEN = { enabled: false };

// ===========================================================================
// LOOK PASS (2026-11-14; FLY_LOOK_PASS.md is the plan and the record). Five
// owner blocks, one per stream. A stream edits ONLY its own block; the seam
// comments keep the five diffs in separate hunks. Each is read through
// lib/fly/look-<stream>.js. `?flags=-LOOK_ATMOS` (and so on) is the pre-pass
// look for one page load.
// ===========================================================================

/** LOOK PASS A (ATMOS): air density, aerial perspective, fog and mist: the depth of the frame. */
export const LOOK_ATMOS = {
  enabled: true,
  // Master dials (lib/fly/look-atmos.js): `density` scales the boundary
  // layer's optical depth, `glow` its sunlit scatter, `mistLevel` the ground
  // mist floor.
  density: 1,
  glow: 1,
  mistLevel: 0.85,
  // The hazy boundary layer, added inside the Enhanced aerial pass.
  layer: {
    betaKm: 0.2, // extinction per km at the layer base (clear Earth air: ~0.018)
    topM: 1800, // layer top above the ground datum (m)
    topFadeM: 900, // e-fold above the top (m)
    crispM: 1500, // no layer haze inside this radius (m)...
    crispPerEye: 1, // ...plus this much per metre of eye height
    crispRamp: 1.2, // the layer ramps in from crisp to crisp x this
    goldenBoost: 0.05, // extra density at golden hour (r3 0.3 -> 0.05: about -20% of the golden haze at 3-10 km)
    nightK: 0.15, // density share left at night (r3 0.3 -> 0.15: near lights keep their brightness)
    lobe: 0.12, // forward-scatter gain of the key light
    lobeDay: 0.4, // lobe share at noon (golden hour = 1 + this)
    lobeG: 0.7, // Henyey-Greenstein g of the lobe
    iso: 0.07, // sunlit scatter of the layer (x key light)
    isoDay: 0.12, // its share at noon (golden hour = 1 + this)
    towardSun: 1.2, // golden hour: extra scatter toward the sun's azimuth (warm side brighter)
    awayTint: [1, 0.86, 1.1], // golden-hour tint of the scatter away from the sun (lavender, at the key's luminance)
    downBlue: 0.8, // low down, rays looking down take a higher (bluer) sky row
    horizonLift: 0.012, // the haze colour's ray sits this far above the horizon
    hazeGain: 1, // brightness of the haze colour
    highBlue: 0.6, // seen from altitude, the layer over the ground is the horizon row tinted this blue (same luminance)...
    highEyeM: [2500, 6000], // ...ramped in over this eye height (m)
    topLine: 0.15, // ...with a brighter line at the layer top (gain)...
    topLineAt: 0.8, // ...this far toward the world fade's start
    maxOpacity: 0.85, // the layer's ceiling short of the rim: far ridges keep a silhouette...
    rimFrom: 0.45, // ...rising to 1 from this share of the world fade's start, where its colour becomes the sky row behind
    highGoldenDark: 0.45, // r3: from altitude at golden hour, the layer over the ground darkens by this (ground stays under the sky)
    scatterTaper: 0.1, // r3: the sunlit scatter fades out over this many radians above the ground horizon (no paler slab under the band)
    // r3, toward a low sun (golden hour only): inside a cone round the sun's
    // azimuth the mid ground keeps its silhouette. The horizon band and the rim
    // keep their glow.
    sun: {
      // r4: a smooth falloff in angle, full inside `coneFullDeg`, gone at
      // `coneDeg` (r3 was a narrow 24 -> 40 deg ramp: a pale veil just outside
      // it on a wide frame, and an edge that swept the frame as the player turned).
      coneFullDeg: 12,
      coneDeg: 80, // half-angle where the effect reaches 0
      weight: 1, // master dial (0 = round 2)
      maxOpacity: 0.4, // the layer's ceiling inside the cone (was maxOpacity)
      depth: 0.3, // share of the optical depth kept inside the cone
      scatter: 0.2, // share of the sunlit scatter and forward lobe kept
      colour: 0.9, // brightness share of the haze colour over the mid ground (its hue: the sky row 55 deg off the sun, warmed by the key)
    },
  },
  // Ground mist: a floor under GROUND_MIST's dawn-only time law.
  mist: {
    day: 0.22, // daytime residual in the basins
    flatDay: 0.5, // daytime pool scale height (x GROUND_MIST's): wisps along the floor, not a column
    flatEve: 0.75, // evening scale height: a steeper height gradient than the old law
    soft: 0.6, // bank edge softness (0 = GROUND_MIST's own edges)
    forwardGolden: 0.35, // r3: share of the mist's forward (toward-sun) lobe kept at golden hour
    evening: 0.55, // evening level (r3 0.8 -> 0.55: Yosemite golden valley a third lighter), rising from eveFrom to eveFull degrees of sun
    eveFrom: 16,
    eveFull: 3,
    nightFrom: -5, // hands back to the night level between these
    nightTo: -14,
  },
}; // owner A (ATMOS)

// --- LOOK PASS seam: stream A (ATMOS) ends above this line -----------------
// (kept so neighbouring owner blocks never share a diff hunk)
// ---------------------------------------------------------------------------

/** LOOK PASS B (SHADOW): sun shadow reach, ambient occlusion, contact and cloud shadow: what grounds the world. */
export const LOOK_SHADOW = {
  enabled: true,
  // ---- master dials (the finishing step rebalances with these only) ----
  // cloudShadow: 0 = no cloud shadow at all, 1 = the tuned strength below.
  cloudShadow: 1,
  // reach: multiplies the sun-shadow cascade range on desktop High/Ultra.
  reach: 1,
  // occlusion: multiplies the ambient-occlusion radius and intensity gain.
  // r3: 0.1 in the combined frame (FACADE's darker walls and GRADE's noon
  // contrast sit on top of it; at 1 the nyc-street foreground went navy-black).
  occlusion: 0.1,
  // lowSunShadow: r3, how far the sky fill and IBL drop under a low sun so a
  // cascade shadow reads (0 = the grade's fill untouched, 1 = `lowSun` below).
  lowSunShadow: 1,
  // ---- cloud shadow (the cloud composite's existing projected-density term) ----
  // Darkening at full density: 1 - darkMax at the core of a cloud's shadow
  // (was a hard .23 clamp). `opticalK` turns projected density into cover;
  // `cool` tints the shadowed ground toward the open-sky fill (0 = neutral).
  // `lowSun`: the strength kept with the sun near the horizon (eases in to
  // full by about 22 deg).
  // `softM`: radius of the five-tap soft caster (a penumbra about twice it);
  // `noiseM`: scale of the cloud noise that breaks the shadow edge.
  cloud: { darkMax: 0.6, opticalK: 22, cool: 0.22, airFloor: 0.7, lowSun: 1, softM: 420, noiseM: 900 },
  // ---- sun-shadow reach (cascade range, metres, desktop High/Ultra) ----
  // The base profile ranges are 3000 (Ultra) / 1800 (High); everything past
  // them was unshadowed. lightFar/lightMargin grow with the range.
  rangeM: { ultra: 8000, high: 5000 },
  lightFarM: 26000,
  lightMarginM: 6000,
  // ---- ambient occlusion at city scale (N8AO, High tier, desktop) ----
  ao: { radiusM: 130, intensity: 6.5, distanceFalloff: 1.0 },
  // Daylight weight for that AO: 0 at the horizon (golden, dusk and night keep
  // today's occlusion), full from `fullDeg` of sun elevation up.
  aoSun: { fromDeg: 0, fullDeg: 22 },
  // r3: low-sun fill. Between `fullDeg` and `fromDeg` of sun (and only once
  // the sun is up: upFromDeg..upFullDeg) the hemisphere fill drops by `fill`
  // and the IBL by `env`, clear air only, and the cascade lights (the direct
  // term on lit materials, not the shared key the air and clouds read) rise
  // by `key`, so lit ground holds and the shadow beside it bites.
  // r5: key 0.5 -> 0.2 (the x1.5 key carried this stream's golden shimmer:
  // powell-sun 1.45x, nyc-street 1.22x; at 0.2 both read about 1.07x).
  // Desktop High/Ultra only (look-shadow.js gates it by profile).
  lowSun: { fill: 0.6, env: 0.45, key: 0.2, fullDeg: 9, fromDeg: 17, upFromDeg: -1, upFullDeg: 2.5 },
  // r3: above this height the cascade reach and light depth ease back to the
  // profile's own (cloud shadows stay): no cast shadow reads from cruise.
  highAgl: { fromM: 2000, toM: 4500 },
  // r3: soften the desktop terrain shadow edge (five bilinear PCF footprints).
  terrainSoft: true,
}; // owner B (SHADOW)

// --- LOOK PASS seam: stream B (SHADOW) ends above this line -----------------
// (kept so neighbouring owner blocks never share a diff hunk)
// ---------------------------------------------------------------------------

/** LOOK PASS C (FACADE): building walls, glass, roofs and their response to light. */
export const LOOK_FACADE = {
  enabled: true,
  // Night: subpixel windows resolve to sparse lit rooms, never a flat lit wall.
  night: {
    enabled: true,
    strength: 1,              // master dial: 0 = shipped area average, 1 = sparse rooms
    activity: [0.25, 1.6],    // per-building busy-ness range (stable per seed)
    // r3: both levels retire below Nyquist (period >= 2 px): minify1 0.3-0.6 -> 0.2-0.45,
    // minify2 0.4-0.85 -> 0.25-0.5 (0.85 cells/px was a sub-Nyquist pattern: dusk sparkle).
    l1: [2, 2], duty1: [0.5, 0.5], share1: 0.75, gain1: 1.4, minify1: [0.2, 0.45],
    l2: [6, 4], duty2: [0.34, 0.5], share2: 0.85, gain2: 2.2, minify2: [0.25, 0.5],
    farMean: 0.45,            // the far average relative to the L2 pattern's own mean
    // r2: district contrast. A share of city blocks runs at a fraction of the
    // activity (offices gone home), and activity falls off with distance so
    // the skyline ring is not one even sprinkle.
    darkBlocks: { share: 0.3, activity: 0.22 },
    farActivity: { fromM: 2500, toM: 9000, k: 0.85 }, // r3 0.55 -> 0.85: the far skyline lost the city glow (harbor night)
    // r3: far towers lift their window emission so Manhattan reads as a lit
    // cluster from the harbor; single lit windows retire to the lit-room level
    // by distance (dusk mid-field sparkle); houses (families 0/6) keep the
    // shipped glow (suburb lights read as before, powell).
    farLift: { fromM: 3000, toM: 5000, gain: 1.3 },
    retire: { fromM: 600, toM: 2500, twilight: 0.6 }, // r4: at dusk (twilight weight 1) the range shrinks by 0.6 (dusk shimmer)
    houses: true,
  },
  // Twilight (sun between about -10 and +2 degrees): sky-lit roofs and upper
  // faces carry a cool rim, faces toward the sun's azimuth a thin warm lift
  // from the horizon, so dusk is not darker than night. `strength` is the dial.
  twilight: {
    enabled: true,
    strength: 1,
    elevation: [-12, -6, -1, 4], // degrees: on from [0]-[1], off again from [2]-[3]
    sky: [0.07, 0.105, 0.21],    // r2 0.10/0.15/0.30 -> x0.7 (dusk shimmer); cool rim on roofs and upper walls (linear radiance x albedo)
    roof: 0.45,                  // r3: flat roofs take 0.45 of the rim (a pale warehouse roof was the brightest thing at powell dusk)
    horizon: [0.42, 0.20, 0.08], // warm lift on faces toward the sun's azimuth
    heightM: [4, 90],            // upper faces see more sky than the street
    // r2: the lift fades to `keep` with distance. Bright sky-lit roofs a few
    // pixels wide against dark streets were the dusk burst-shimmer source.
    far: { fromM: 700, toM: 2800, keep: 0.25 }, // r4 1200-4500 -> 700-2800 m (dusk shimmer)
  },
  // Day: per-building value, roofs apart from walls, multi-storey bands, more glass.
  day: {
    enabled: true,
    strength: 1,              // master dial for the day albedo edits (0 = pre-pass albedo)
    wallValue: [0.70, 1.30],  // per-building value range on opaque walls (was 0.94-1.04)
    chroma: 0.55,             // extra saturation of a wall's own cladding colour
    // r2: per-building hue family on opaque walls (multiplies the cladding):
    // warm brick, pale limestone, sandstone, cool grey, green-grey, and a rare
    // saturated accent (terracotta / painted). `share` = cumulative picks.
    hues: [
      { share: 0.20, tint: [1.22, 0.86, 0.70] }, // warm brick
      { share: 0.40, tint: [1.16, 1.10, 0.94] }, // pale limestone
      { share: 0.55, tint: [1.14, 0.98, 0.78] }, // sandstone
      { share: 0.75, tint: [0.92, 0.98, 1.08] }, // cool grey / blue-grey
      { share: 0.88, tint: [0.90, 1.04, 0.96] }, // green-grey
      { share: 1.00, tint: [1.38, 0.78, 0.56] }, // terracotta accent
    ],
    hueStrength: 1,
    // Far field: once the cells are subpixel the value, hue and dark-glass
    // bias apply to the whole averaged face (panes included), so towers 3-8 km
    // out keep different values. `farKeep` 0 = r1 (opaque cladding only).
    farKeep: 1,
    darkTower: { share: 0.4, value: 0.45, reflect: 0.42 }, // tall families: dark curtain glass
    // r2 (review): a per-building vertical gradient, darker at the street, a
    // sky lift near the top of tall towers.
    gradient: { base: 0.9, baseM: 45, top: 1.12, topM: [90, 240] }, // r3 base 0.8 -> 0.9 (noon near-field crush)
    // r2 (review): 3-8 km. Haze and the subpixel average flattened the skyline,
    // so the same per-building picks are pushed further there: value spread,
    // saturation, and dark-glass towers darker still. `value` = [darkest, palest].
    far: { fromM: 1800, toM: 5000, value: [0.62, 1.32], chroma: 0.6, darkTower: 0.6 },
    // Sun side vs shade side of a face (day): shade faces lose indirect light,
    // sunlit faces gain direct, so the darkening sits on shade and glass.
    // r3: shade 0.62 -> 0.74 (with GRADE's cool fill and SHADOW's AO the noon shade read navy)
    sunSide: { direct: 0.22, shade: 0.74, far: { fromM: 1500, toM: 5000, keep: 0.4 } }, // r2: contrast eases with distance (edge shimmer)
    roofValue: [0.84, 1.04],  // flat roofs a step below the sunlit walls (r1 0.55-0.92 read heavy; r2 0.74-1.0; r3 noon near field)
    roofPatchM: 7, roofPatchShare: 0.45, roofPatchTone: [0.55, 1.3], // tar/plant vs plant-room patches
    bandFloors: [3, 5], bandDuty: 0.22, band: 0.38, // mechanical/spandrel band every 3-5 storeys
    // Floor ribbons: windows retire per axis, so once a bay is subpixel each floor
    // still reads as a dark (day) or lit (night) band. Rows retire over `rowMinify`
    // (cells per pixel; the shipped both-axis retire is 0.20-0.50).
    // r3: rows retired at 0.28-0.62 cells/px, i.e. floor lines 1.6-3.5 px apart
    // under motion (golden shimmer); now 0.18-0.42, below Nyquist before they alias.
    ribbons: { enabled: true, rowMinify: [0.18, 0.42] },
    // r3: the storey band and roof patches retire on the same Nyquist window (were .3-.7 / .25-.6).
    nyquist: [0.15, 0.4],
    // r3: the pane, floor-line, storey-band and roof-patch patterns fade to
    // their means by distance (golden/dusk mid-field shimmer).
    fade: { fromM: 600, toM: 2500 },
    // r3: soft knee on lit-wall albedo luma at low sun (sin el [0]-[1] on,
    // [2]-[3] off): pale stone stays cream under the golden exposure lift.
    lowSunKnee: { enabled: true, strength: 1, elevation: [0.0, 0.06, 0.34, 0.55], from: 0.3, to: 0.48 },
    // r3: at low sun (sin el, same shape) the per-building value spread eases
    // by `value` and the 3-8 km push by `far`: the golden key already splits
    // the city hard, and the stacked contrast flipped edges under motion.
    lowSunEase: { elevation: [-0.02, 0.05, 0.3, 0.5], value: 0.6, far: 1 },
    // Overrides on the CITY_FACADES / BUILDING_REALISM palette block (GLSL constants).
    palette: {
      claddingCuts: { apartment: [0.30, 0.64, 0.84], masonry: [0.60, 0.80, 0.95], office: [0.10, 0.18, 0.40] },
      glass: ['#1c2a33', '#1b3a31', '#2e2a24', '#1f252b', '#33475a', '#25443a'], // r2: two green-tinted
      reflect: 2.1,           // shipped 1.85: dark coated glass, so the sky it mirrors carries it
      skyBias: 0.08,
    },
  },
  // Low-sun glint: the sun's mirror image on whole glazed faces (sun elevation as
  // sin: on from [0]-[1], off again from [2]-[3]). `gain` is the master dial.
  glint: {
    enabled: true,
    // r3: gain 3 -> 2.2, lobe 20 -> 28 degrees (a softer angular edge) and a
    // fade to `far.keep` past 800-3000 m (golden shimmer in the combined frame).
    // r4: gain 2.2 -> 1.7 and the far fade 800-3000 m / 0.3 -> 400-1800 m / 0.15 (golden shimmer:
    // with the face mask alone nyc-street golden still read 1.37x the facade-off run).
    gain: 1.7, widthDeg: 28, tilt: 0.24,
    far: { fromM: 400, toM: 1800, keep: 0.15 },
    // r4: the lobe weights whole curtain-wall faces (x `faceMask`, the frame mean), not the
    // pane/mullion pattern. Same-session bisect at nyc-street golden: glint+halo off took
    // sparkle 1.52 -> 0.63 (facade off 0.74); every other term left it at 1.52.
    faceMask: 0.85,
    elevation: [-0.02, 0.05, 0.32, 0.6],
    // r2: the peak is soft-saturated (no clip to white) and a broad, faint
    // warm lobe lights the faces beside a glinting one.
    knee: 1.2, halo: { widthDeg: 48, gain: 0.4, tint: [1.0, 0.72, 0.42], stone: 0 }, // r2: glass only (golden shimmer)
    // r2 (review): sun-facing stone/brick takes a warm-gold edge at low sun.
    // Kept small: the GRADE stream already warms the golden key.
    stoneEdge: { gain: 0.12, tint: [1.0, 0.62, 0.30], fadeM: [1500, 5000], farKeep: 0.25 },
  },
}; // owner C (FACADE)

// --- LOOK PASS seam: stream C (FACADE) ends above this line -----------------
// (kept so neighbouring owner blocks never share a diff hunk)
// ---------------------------------------------------------------------------

/** LOOK PASS D (LAYERS): cloud strata, far-field silhouettes and the horizon: the stacked planes of the view. */
export const LOOK_LAYERS = {
  enabled: true,
  // Master dials (0 = that layer exactly as before; 1 = the look as tuned).
  volume: 1, // cloud body: sky light shaded by the cloud above (dark flat bases), lit sunward rims
  // r3: OFF. In the combined frames the bank read as a fence of bells and arches by
  // day and a castle wall at night (critic and orchestrator, 24 of 28 shots) after
  // three rounds of shaping; a missing bank is acceptable, a pasted-on one is not.
  bank: 0, // a distant cumulus bank standing on the horizon (40-170 km)
  high: 1, // the thin high layer (the CIRRUS layer on a new streak field)
  // Cloud body (lib/fly/living-clouds.js, Enhanced march, High/Ultra only).
  vol: {
    occK: 0.4, // sky-light extinction per unit key optical depth (bulk above a sample shades its ambient)
    baseDark: 0.67, // ambient left at the deck's floor (rises to 1 by baseTop of the deck height); r3 0.5 -> 0.67, cool grey not brown
    rim: 0.9, // sunward silver edge gain (thin, lit cloud seen toward the sun)
    scatterB: 0.4, // multiple-scattering octave persistence (LIVING_CLOUDS 0.52): lower = darker interiors
    baseTop: 0.6, // deck height fraction where the base shading has fully lifted
  },
  // Cloud form (lib/fly/living-clouds.js, the march's density only): billowed edges.
  form: {
    erosion: 0.16, // extra weight of the existing 32 m erosion octave, applied at the cloud's edges only
    fine: 0.22, // a 13 m octave, edge-weighted, faded out by footprint (never aliased)
    edge: 0.35, // density below which a sample counts as edge
  },
  // Horizon bank: four rings of cumulus towers at fixed ground distances (one exact sample per ring).
  // towerH: the tallest towers in deck thicknesses (ordinary ones reach 0.6 of it); cover:
  // the share of lattice cells holding a tower, scaled by a cluster field (gaps and groups).
  bankCfg: { startM: 38000, endM: 170000, towerH: 3.6, cover: 0.42, scaleM: 7000, opacity: 0.92, airMix: 0.6 }, // four rings of towers (living-clouds.js lookBank)
  // High layer. r3 (toward a low sun the layer washed the frame out): lowSun is the
  // opacity a low sun REMOVES, lowSunCover the cover it removes, sunClear the extra
  // thinning within ~40 deg of a low sun, duskDim the sun light lost below the horizon.
  // r4: awayCover is the cover a low sun (above +1 deg) gives back more than ~70 deg
  // from the sun, so some golden skies keep a high layer; toward the sun nothing changes.
  highCfg: { coverFloor: 0.2, coverCap: 0.3, opacity: 0.45, fibre: 0.5, slantCap: 2, fadeM: [30000, 120000], lowSun: 0, lowSunCover: 0.4, sunClear: 0.6, duskDim: 0.4, awayCover: 0.12 },
  // True sun elevations (deg): the low-sun weight is 1 below goldenDeg[1] and 0 above goldenDeg[0];
  // the night weight is 0 above nightDeg[0] and 1 below nightDeg[1].
  sun: { goldenDeg: [22, 4], nightDeg: [-1, -12] },
}; // owner D (LAYERS)

// --- LOOK PASS seam: stream D (LAYERS) ends above this line -----------------
// (kept so neighbouring owner blocks never share a diff hunk)
// ---------------------------------------------------------------------------

/** LOOK PASS E (GRADE): tone curve, colour grade, key/fill colour and ground, vegetation and water colour. */
export const LOOK_GRADE = {
  enabled: true,
  // Master dials (the finishing step rebalances streams with these alone).
  // Each scales one family of terms below; 0 removes that family, 1 = as tuned.
  exposure: 1,     // the low-sun and twilight exposure lift (stops below x this)
  fill: 1,         // cool open-sky fill at low sun (intensity, hue, bounce)
  grade: 1,        // display tone curve, vibrance and split tone
  water: 1,        // low-sun water: warm sky sheen and the sun path
  warmth: 1,       // warm key at low sun (key chroma and strength)
  // Exposure law, in stops on top of the cinema environment's metering.
  // golden peaks at about +3..+12 deg sun; dusk is the civil twilight hump
  // (sun -9..+1 deg) where the key has set and nothing else has risen.
  exposureNoon: -0.02,
  exposureGolden: 0.22,     // r3: 0.72 stacked with ATMOS glow and cirrus into a noon-bright golden hour
  exposureDusk: 0.66,       // r3: 0.80; dusk stays clearly darker than golden
  exposureNight: 0.30,      // r3: night floor (about +15%): lights and moonlit mids, not crushed
  // r3 metering: stops taken off as the view turns into a low sun (the cream
  // frame at Rio and every toward-the-sun pose); meterDusk = its share at dusk.
  meterSun: 0.95,
  meterDusk: 0.6,
  // Low-sun fill: the sky dome is the light source in shade at golden hour.
  fillGolden: 0.9,          // hemisphere fill intensity x (1 + this)
  fillDusk: 0.70,           // r3: share of the low-sun fill at civil dusk (0.35): ground within ~1.5 stops of the sky
  fillNoon: 0.25,           // r3: open-sky fill x (1 + this) at noon (navy, crushed street shade)
  envGolden: 0.45,          // IBL intensity x (1 + this)
  fillColor: [0.40, 0.58, 1.0],   // the cool fill hue at low sun
  groundBounce: [0.11, 0.12, 0.125], // hemisphere ground colour (was a warm brown)
  // Warm key at low sun (scaled by `warmth`).
  keyWarmGolden: 0.75,      // key chroma x (1 + this): cream-amber -> gold
  keyGoldGreen: 0.66,       // green floor of the warmed key: gold, not salmon
  keyGainGolden: 0.25,      // key strength x (1 + this): lit faces glow over the fill
  // Display grade (post-AgX, display referred).
  toeLift: 0.30,            // opens the bottom of the curve (shadow detail)
  toeNight: 0.70,           // r3: share of the toe at full night (0.35): moonlit mids not crushed
  toeDusk: 0.80,            // r3: a low, narrow toe at civil dusk: the ground under a bright blue-hour sky
  contrast: 0.62,           // midtone S around the pivot
  contrastLow: 0.10,        // r4: share of the S kept at low sun and dusk (facade shimmer; 0.40 read 1.32x)
  pivot: 0.40,
  shoulder: 0.10,           // rolls the top into white instead of clipping
  vibrance: 0.46,           // chroma lift on unsaturated colour, by day
  warmGuard: 0.70,          // how much of the vibrance orange/brown is denied
  shadeCool: 0.085,         // blue-grey push in shadows, by day
  keyWarm: 0.050,           // honey push in the lit midtones at low sun
  // Noon colour (r2): the first impression. Hue-selective, never on warm/brown.
  contrastNoon: 0.03,       // extra midtone S at noon (on top of `contrast`)
  noonBlue: 0.42,           // chroma x (1 + this) on sky and water blues by day
  noonGreen: 0.40,          // chroma x (1 + this) on greens by day
  greenSpread: 0.45,        // spreads green hues apart (crop variety)
  skyDeep: 0.10,            // value taken off bright saturated blue (deeper zenith)
  noonWarm: 0.070,          // warm-neutral push on sunlit unsaturated surfaces at noon
  pivotNoon: 0.48,          // midtone S pivot at noon (hazy mid ground holds instead of lifting)
  // r3 noon balance (critic: lower third -47 luma, saturation +0.24..0.34).
  toeNoon: 0.75,            // share of the toe lift kept at noon (0.4 in r2)
  toeGuard: 0.90,           // noon: the S below the pivot spares the darkest tones (street shade keeps detail)
  shadeCoolNoon: 0.35,      // share of the blue-grey shade push kept at noon (navy -> neutral-cool)
  vibranceNoon: 0.65,       // share of vibrance kept at noon
  zenithDesat: 0.15,        // chroma taken off saturated sky blue by day (cobalt cruise zenith)
  // Low sun guards (r2).
  shoulderGolden: 1.2,      // shoulder x (1 + this) at low sun (cloud tops keep shading)
  tealGuard: 0.85,          // turns the teal band between blue sky and gold toward lavender
  // Round 2 review fixes.
  zenithLift: 0.15,         // value given back to dark saturated blue by day (sky, not space)
  cloudWhite: 0.85,         // bright unsaturated pixels at noon pulled to a pale blue-white (no cream clouds)
  duskCool: 0.40,           // chroma taken off warm lit walls at civil dusk (softer tan/blue split)
  // Water at low sun.
  waterSheen: 0.40,         // warm horizon sheen on far water toward the sun
  waterPath: 2.2,           // broad sun-path lobe gain at low sun
  waterNearSheen: 0.35,     // gold sheen on sun-facing wave slopes of near water at low sun
  waterNoon: 1.0,           // daylight: more sky in steep water (a lake keeps its waves)
}; // owner E (GRADE)

// --- LOOK PASS seam: stream E (GRADE) ends above this line -----------------
// (kept so neighbouring owner blocks never share a diff hunk)
// ---------------------------------------------------------------------------

// ===========================================================================
// WORLD PASS (2026-11-16; FLY_WORLD_PASS.md is the plan and the record). Five
// owner blocks, one per stream. All five ship `enabled:true` since 2026-11-17
// at the owner's request, before their round 2 checks passed and with no RTX
// 5080 motion check (FLY_WORLD_PASS.md "Default on (2026-11-17)"); one
// `enabled:false` per block restores the old world in source. A stream edits
// ONLY its own block (its tunables go inside it); the seam comments keep the
// five diffs in separate hunks. Every block is read ONLY through
// lib/fly/world-pass.js: the main thread resolves the pin, latches it with the
// tier test once per page load, and sends the result to the worker inside the
// build request (`worldPass`). The worker never reads `enabled` here.
// Sub-switches: true = that part follows the stream flag; a stream sets one
// false to hold back a part that is not ready. Worker-visible tunables go in
// the block's `worker` object (copied into the request only while the stream
// is on), never read raw in the worker. `?flags=-WORLD_TRUTH` (and so on)
// turns a stream off for one page load (the old world); `?flags=WORLD_TRUTH`
// turns it on. Desktop High and Ultra only: Medium, Low and phones always get
// the old world.
// ===========================================================================

/** WORLD PASS A (TRUTH): which polygons are buildings, one building descriptor,
 * typology, ONE height model (near ring, far mass, style classifier), the
 * 15-70 m2 small-building band, roof forms. Owner: stream A. Read only through
 * lib/fly/world-pass.js (FLY_WORLD_PASS.md). Ships on since 2026-11-17 at
 * the owner's request; `?flags=-WORLD_TRUTH` gives the old world for one page
 * load. */
export const WORLD_TRUTH = {
  enabled: true,
  heights: true, // one height model for the near ring, far mass and the style classifier
  typology: true, // typology from tags, land use and the place descriptor
  smallBand: true, // admit the 15-70 m2 band (lean bodies; empty tiles stay empty)
  roofs: true, // roof forms (later in the stream)
  // Tunables the worker may read (sent in the request while on). The worker
  // reads them ONLY as tileCtx.worldPass.truth.worker (rule 1).
  worker: {
    // ONE height law (sat-buildings/height.js truthHeight) for the near
    // ring, the far mass and the style classifier. A mapped height passes
    // through untouched; an unmapped one is (a) a typology class inferred
    // from the tile (typology.js truthTable), (b) area-matched evidence from
    // the mapped buildings of the same class in the same tile, else (c) the
    // regional / density prior; a per-building spread; quantised to storeys.
    heights: {
      maxInventedM: 24, // nothing unmapped is ever taller (no invented towers)
      maxEvidenceM: 30, // ...except a well-mapped class's own sample (heights.evidence), up to this
      res: { plinthM: 0.5, floorM: 3.0 }, // 1 storey 3.5 m, 2 = 6.5, 6 = 18.5
      com: { groundM: 4.5, floorM: 3.6 }, // tall ground floor
      civic: { plinthM: 0.5, floorM: 3.8 },
      shedM: [2.6, 3.2], // under shedMaxM2 (the small band only)
      shedMaxM2: 30,
      // single-volume buildings: h = baseM + perDoubling * log2(A / refM2)
      industrial: { baseM: 6.5, perDoubling: 0.8, refM2: 1000, minM: 5, maxM: 11 },
      bigbox: { baseM: 4.5, perDoubling: 0.8, refM2: 500, minM: 4.5, maxM: 9 },
      jitterM: 0.25, // +- per building, from the stable id
      // Round 2: the per-building spread (a draw from the sid, in storeys).
      // A class with a centre `mu` spreads by sdMode around it; a density
      // class centres on lo + (hi - topGap - lo) * f, f blending the local
      // cover with the footprint's size by `area[cls].w` (log-scaled over
      // [lo, hi] m2), spreads by sdDensity and may reach hi + tail. Where the
      // class is well mapped, the building takes a quantile in evQuantile of
      // the matched mapped sample instead.
      spread: {
        sdMode: 0.45,
        sdDensity: 0.75,
        topGap: 0.4,
        // round 3: evidence or the neighbourhood may lift a mode class (a
        // house) this close to its top (Alpharetta and Raleigh map their
        // subdivision houses at 8 m, two storeys)
        topGapMode: 0.15,
        tail: 1,
        evQuantile: [0.15, 0.85],
        area: {
          terrace: { lo: 40, hi: 220, w: 0.2 },
          apartment: { lo: 200, hi: 1500, w: 0.4 },
          block: { lo: 1500, hi: 6000, w: 0.3 },
          civic: { lo: 400, hi: 6000, w: 0.4 },
        },
      },
      // the density term: local footprint cover (3x3-smoothed 16x16 cells,
      // open land left out) maps to the low..high end of a density class
      cover: { lo: 0.12, hi: 0.5 },
      // area-matched evidence: mapped ground-standing buildings of the SAME
      // class with area in [A / band, A * band]; at least minSample of them.
      // Where at least representativeShare of the class is mapped in the tile
      // the evidence may exceed the prior's top by `headroom` storeys; below
      // it the evidence median is averaged with the prior.
      // Round 3: sparse evidence (under representativeShare) moves the
      // centre w = min(wMax, n / (n + n0)) of the way to the sample median
      // and may lift the draw up to sparseHeadroom storeys past the prior's
      // top (Istanbul, Ankara, Cairo map their small footprints at 5 to 7
      // storeys).
      evidence: { band: 1.6, minSample: 8, headroom: 1, representativeShare: 0.3, n0: 16, wMax: 0.85, sparseHeadroom: 3 },
      // a house the evidence lifts to this many storeys is an apartment house
      promoteHouseStoreys: 4,
      // Round 3: the neighbourhood: the median mapped height of the
      // ground-standing buildings in the wide window (each capped at capM),
      // if at least minN. (a) A house or a town house with no evidence of
      // its own moves its centre toward the median of the SMALL mapped ones
      // (smallMinM2 to smallMaxM2) like sparse evidence (w = min(wMax, n /
      // (n + n0))); (b) a big unmapped footprint (minM2 or more) in wide
      // cover of sparseCover or more stands at least k x the median of all
      // of them (minSrcM2 or more), so a school or a works between 30 m
      // blocks is not a shed.
      context: { minM2: 1000, minN: 6, k: 0.65, capM: 40, minSrcM2: 150, smallMinM2: 40, smallMaxM2: 600, n0: 24, wMax: 0.5 },
    },
    // The area floor tests the whole footprint; a clipped fragment of an
    // admitted building is kept unless it is a sliver under minFragmentM2.
    admission: { minFragmentM2: 2 },
    // Class thresholds (TRUE m2). Region keys come from typology.js truthRegion.
    classes: {
      courtyardMinM2: 800,
      courtyardHoleFrac: 0.04,
      civicMinM2: 400,
      industrialMinM2: 300,
      bigMinM2: 1500,
      sparseCover: 0.3, // read over the wide window (wideCells), open land left out
      wideCells: 2, // the wide window: (2 * wideCells + 1)^2 cells of 1/16 tile
      openFloor: 0.4, // open land never shrinks a cover denominator below this share
      // a big box needs commercial land use, or one of these regions in a tile
      // whose (open-land-corrected) cover is under bigboxTileCoverMax
      bigboxRegions: ['us', 'us-sunbelt', 'oceania', 'arid', 'latin'],
      bigboxTileCoverMax: 0.15,
      commercialPoiPerKm2: 400,
      attachedMinShared: 2,
      denseSmallCover: 0.3, // a small footprint in this much cover is a town house, not a detached one
      apartmentMaxM2: 1500,
    },
    // A footprint cut by a tile edge reads every class and height input inside
    // the seam window the tiles share: +-halfWidth units around the edge (the
    // MVT buffer is 64); along it, its centroid's world-aligned `slot`-unit
    // stretch widened by slotPad each side (round 3: one window per stretch,
    // shared by the straddlers in it).
    seam: { halfWidth: 60, slot: 128, slotPad: 128, sidQuantum: 16 },
    // United States and Canada: the Sun Belt and the desert West (lat under
    // maxLat, or west of westLon and under westMaxLat) build one-storey ranch
    // houses; the rest of the continent mostly two-storey ones.
    sunbelt: { maxLat: 36.5, westLon: -114, westMaxLat: 42 },
    // Storey priors per region: [lo, hi, mu] (mu = the centre in storeys, may
    // be fractional; null = density-driven, see heights.spread).
    // Round 3: civic is density-driven in every region (a school in a dense
    // core stands with its street; a suburban one stays low).
    regions: {
      us: { houseMaxM2: 450, house: [1, 2, 1.8], terrace: [2, 5, null], apartment: [2, 5, null], block: [3, 7, null], commercial: [1, 2, 1], civic: [2, 6, null] },
      'us-sunbelt': { houseMaxM2: 450, house: [1, 2, 1.25], terrace: [2, 4, null], apartment: [2, 5, null], block: [3, 7, null], commercial: [1, 2, 1], civic: [1, 4, null] },
      oceania: { houseMaxM2: 400, house: [1, 2, 1.3], terrace: [2, 3, null], apartment: [2, 5, null], block: [3, 6, null], commercial: [1, 2, 1], civic: [1, 4, null] },
      europe: { houseMaxM2: 220, house: [1, 3, 2], terrace: [2, 5, null], apartment: [3, 6, null], block: [4, 6, null], commercial: [1, 3, 1], civic: [2, 6, null] },
      france: { houseMaxM2: 220, house: [1, 3, 2], terrace: [3, 7, null], apartment: [4, 7, null], block: [5, 7, null], commercial: [1, 3, 1], civic: [2, 6, null] },
      mediterranean: { houseMaxM2: 250, house: [2, 3, 2], terrace: [2, 6, null], apartment: [3, 7, null], block: [4, 7, null], commercial: [1, 3, 2], civic: [2, 6, null] },
      'east-asia': { houseMaxM2: 180, house: [2, 3, 2.2], terrace: [2, 3, null], apartment: [3, 7, null], block: [4, 8, null], commercial: [2, 4, 3], civic: [2, 6, null] },
      'tropical-asia': { houseMaxM2: 200, house: [2, 3, 2], terrace: [2, 5, null], apartment: [3, 7, null], block: [4, 8, null], commercial: [2, 4, 2], civic: [2, 6, null] },
      'south-asia': { houseMaxM2: 200, house: [2, 3, 2], terrace: [2, 5, null], apartment: [3, 6, null], block: [3, 6, null], commercial: [2, 3, 2], civic: [2, 5, null] },
      arid: { houseMaxM2: 600, house: [1, 2, 1.8], terrace: [2, 4, null], apartment: [3, 6, null], block: [4, 7, null], commercial: [1, 2, 1], civic: [2, 5, null] },
      latin: { houseMaxM2: 250, house: [1, 2, 1.4], terrace: [2, 4, null], apartment: [2, 6, null], block: [3, 6, null], commercial: [1, 2, 1], civic: [1, 5, null] },
      tropics: { houseMaxM2: 250, house: [1, 2, 1.3], terrace: [1, 3, null], apartment: [2, 4, null], block: [2, 5, null], commercial: [1, 2, 1], civic: [1, 4, null] },
      other: { houseMaxM2: 250, house: [1, 2, 1.8], terrace: [2, 4, null], apartment: [3, 6, null], block: [3, 6, null], commercial: [1, 2, 1], civic: [2, 5, null] },
    },
  },
}; // owner A (TRUTH)

// --- WORLD PASS seam: stream A (TRUTH) ends above this line ----------------
// (kept so neighbouring owner blocks never share a diff hunk)
// ---------------------------------------------------------------------------

/** WORLD PASS B (ARRIVAL): an O(1) exact ground query on the drawn terrain
 * mesh, a capped drape retry, finalize prep in the worker, byte-budgeted
 * uploads, footings from footprint corners, readiness in the view direction.
 * Owner: stream B. Read only through lib/fly/world-pass.js (FLY_WORLD_PASS.md).
 * Ships on since 2026-11-17 at the owner's request; `?flags=-WORLD_ARRIVAL`
 * gives the old world for one page load. */
export const WORLD_ARRIVAL = {
  enabled: true,
  fastQuery: true, // exact ground query without the root-down tree walk (same triangle, same answer)
  drapeCap: true, // capped drape retry (no tile drapes forever)
  workerPrep: true, // degenerate filter, runs, columns and partition prepared in the worker
  uploads: true, // byte-budgeted geometry uploads
  footings: true, // footings from footprint corners on the drawn mesh
  readiness: true, // world readiness weighted to the view direction
  // Main-thread tunables (worldPassConfig('arrival'); FLY_WORLD_PASS.md B).
  workers: 2, // building workers: dense tiles build one after another per worker
  maxBuilds: 6, // builds in flight across the pool (shipped: 4 on one worker)
  drapeBudgetMs: 1.5, // ms per frame sampling ground for pending tiles (shipped 1.0)
  drapeCapSec: 4, // after this, a tile's unsampled runs commit provisionally and re-seat in place
  honestZ: 14, // a footing counts as settled only on a drawn mesh at least this fine
  leadSec: 6, // ring lookahead: where the aircraft will be when a tile requested now can draw
  leadFrac: 0.8, // ...bounded to this fraction of the ring radius
  behindK: 1.5, // a tile behind the camera ranks as (1 + behindK) times farther
  repairBudgetMs: 0.6, // ms per frame re-seating runs on a refined mesh (shipped 0.35, 8 samples)
  repairMaxPerFrame: 256, // ...and at most this many samples
  readyNearM: 700, // readiness: every tile this close counts, whatever the heading
  readyConeDeg: 100, // ...beyond it, only tiles within this angle of the heading
  uploadBudgetMB: 24, // new building geometry made drawable per frame (FableFlight src/world.rs:87)
  finalizePerFrame: 3, // ...and at most this many tiles a frame (shipped: 1)
  finalizeSliceMs: 3, // a dense tile's run walk and FLASH_GUARD scan run in slices of this many ms a frame
  footMaxM: 60, // footings: deepest wall extension below the centroid ground (a cliff edge is not a footing)
  buildingBudgetMB: 150, // r2: resident building geometry beyond the aircraft's own ring (the lead's front, older drawn tiles) is admitted while the total fits this; the aircraft's own ring (its maxChunks tiles nearest it) always stays. r2b: the fallback when geometryRowMB is unset
  geometryRowMB: 256, // r2b: when set, the cap above is instead what this geometry row leaves after every other system's geometry (measured in the scene as world-pass-budget counts it, every 2 s while the budget has a choice)
  buildTimeoutSec: 20, // r2: a pool build with no answer by then is re-queued and its worker pinged (dense tiles build in 0.6 to 2.4 s)
  pingTimeoutSec: 5, // r2: ...a worker that does not answer the ping in this long is replaced
  worker: {
    // r2: building position / anchor on a 1/16 m lattice and the facade uv on
    // 1/512, as normalized Int16 (lib/fly/toy-world/wp-quant.js): 8 + 4 + 4
    // bytes a vertex instead of 12 + 8 + 8, on the CPU array and the GPU buffer.
    quantize: true,
  }, // tunables the worker may read (sent in the request while on)
}; // owner B (ARRIVAL)

// --- WORLD PASS seam: stream B (ARRIVAL) ends above this line --------------
// (kept so neighbouring owner blocks never share a diff hunk)
// ---------------------------------------------------------------------------

/** WORLD PASS C (REACH): the far city. A stand-in for every building that is
 * still a few pixels tall, replacing the 192-body / 1,536-triangle horizon
 * caps. Owner: stream C. Read only through lib/fly/world-pass.js
 * (FLY_WORLD_PASS.md). Ships on since 2026-11-17 at the owner's request;
 * `?flags=-WORLD_REACH` gives the old world for one page load. */
export const WORLD_REACH = {
  enabled: true,
  standIns: true, // far stand-ins built from the same footprints and heights
  // Main thread (sat-skyline-engine.js, sat-stand-ins.js). A stand-in is drawn
  // while it is at least minPx tall on screen (CSS px, from the live camera)
  // and dissolves over the next fadePx; the per-group instance count is the
  // prefix of its size-sorted list that can still reach minPx. When the sum
  // passes the tier's triangle budget, minPx rises (damped) until it fits.
  minPx: 0.8,
  fadePx: 0.8,
  maxTriangles: { ultra: 1500000, high: 800000 }, // 6 triangles per stand-in, EVERY pass (main + coastal reflection)
  coverStepM: 250, // ray-march step for the detail ring's covered radius (world units)
  reflectionPxK: 4, // the coastal reflection (blurred by the water) keeps stand-ins over reflectionPxK x minPx
  // Round 2. Budget hysteresis (sat-skyline-engine.js _updateStandInCounts):
  // rise at once when over the cap, to a fit with `headroom`; fall only when a
  // factor fallStep lower still fills under fallFill of the cap, over fallSec.
  hysteresis: { headroom: 0.9, fallStep: 1.25, fallFill: 0.75, fallSec: 4 },
  // Round 2. Skyline workers while the stream is on (SatSkylineLayer). Round
  // 2b: they share the shipped in-flight cap (CITY_HORIZON concurrent), so the
  // pool adds CPU, never network share.
  workers: 3,
  // Round 2. Per-building drape on the drawn terrain mesh (ms a frame), the
  // re-sweep cadence (heal), the corner query radius around the camera (true
  // metres) and when an all-coarse lattice is accepted (tokyo-bay).
  drape: { refineMs: 1.5, resweepSec: 4, cornerM: 3000, coarseAfterSec: 6 },
  // Round 2. The far colour (shader, true metres): from fromM to toM the
  // stand-in is desaturated by `desaturate` and its albedo pulled toward the
  // ground photo's (roofPull / wallPull; walls at wallGain of it).
  // roofGain / wallGain scale the pulled colour (no shadow falls on a stand-in);
  // canyon darkens each wall's foot (x canyon, 1 at canyonFrac of its height, every distance).
  // Round 2b (street pattern): a stand-in under photoFullH (true metres; none over
  // photoZeroH) takes the ground photo per fragment where the view ray meets its
  // ground, so the streets and boulevards between the boxes read as in the photo.
  farLook: { fromM: 1200, toM: 4500, desaturate: 0.15, roofPull: 0.9, wallPull: 0.85, roofGain: 1, wallGain: 0.55, canyon: 0.35, canyonFrac: 0.85, photoFullH: 45, photoZeroH: 90, photoFlat: 0.8 },
  // Round 2. The near edge: facade detail on a stand-in inside fullM, none past zeroM.
  nearDetail: { fullM: 1200, zeroM: 2600 },
  worker: {
    // Tunables the worker may read (sent in the request while on); see
    // lib/fly/toy-world/worker/sat-skyline-stand-ins.js for each one.
    houseMaxAreaM2: 220,
    suburbanMinAreaM2: 900,
    lockLo: 24,
    rampHi: 64,
    minSizeM: 6,
    footprintK: 0.5,
    maxPerTile: 9000,
    // Round 2 (street pattern): inset every box by insetM a side; drop one
    // thinner than sliverM (true metres) unless mapped at sliverKeepH or more.
    insetM: 0,
    insetK: 0.12,
    sliverM: 0,
    sliverKeepH: 40,
    // Round 2b (street pattern): the street corridors (worker: streetRaster).
    // Half widths per OpenFreeMap class (true metres, narrower than the street
    // between facades); a box crossing one shrinks about its centre down to
    // roadShrinkMin, never dropped. centroid 1: the box sits on the
    // footprint's area centroid. roadGrid = raster cells per tile side.
    roadGrid: 512,
    roadMotorway: 12,
    roadTrunk: 10,
    roadPrimary: 9,
    roadSecondary: 7.5,
    roadTertiary: 6,
    roadMinor: 4,
    roadShrinkMin: 0.55,
    centroid: 1,
  },
  // Round 2b (colour and street pattern, MAIN thread + one photo worker:
  // lib/fly/toy-world/sat-stand-in-photo.js): the ground photo (Esri, the
  // terrain's source) per skyline group, its 2^subZoom x 2^subZoom children of
  // the group tile (subZoom 1: 512 px, about 12 m a pixel in Paris). Loaded only
  // while the far ring is idle (never on a build's critical path), nearest
  // resident group first, maxInFlight groups at once at low fetch priority,
  // maxCached decoded. A photo that lands fades in over fadeSec; a group that
  // comes back with its photo cached is born with it. Albedo: luma clamped to
  // [albedoMin, albedoMax], chroma to satMax (linear); the per-building colour
  // is the (2 radiusPx + 1)^2 z12-pixel box mean. layers: GPU atlas slots, one
  // per resident group (512 x 512 sRGB: 40 MiB of texture at 40).
  photo: { enabled: true, subZoom: 1, maxInFlight: 1, maxCached: 40, fadeSec: 2.5, radiusPx: 1, albedoMin: 0.035, albedoMax: 0.45, satMax: 0.35, layers: 40 },
}; // owner C (REACH)

// --- WORLD PASS seam: stream C (REACH) ends above this line ----------------
// (kept so neighbouring owner blocks never share a diff hunk)
// ---------------------------------------------------------------------------

/** WORLD PASS D: the terrain raster cache name the look worker may read (main thread only; terraCacheOn's inputs). */
function worldLookTerraCacheName() {
  const win = globalThis.window;
  if (!win || !TERRA_CACHE.enabled) return null;
  if (win.__flyTerraPin === 1) return null;
  const force = process.env.NODE_ENV === 'development' && win.__flyTerraForce && typeof win.__flyTerraForce === 'object' ? win.__flyTerraForce.cache : undefined;
  if (force != null) return force ? TERRA_CACHE.name : null;
  return TERRA_CACHE.name;
}

/** WORLD PASS D (LOOK): roof colour sampled from the Esri photo, wall material
 * from tags, typology and region, building parts assembled into structures,
 * one colour authority in the shaders. Owner: stream D. Read only through
 * lib/fly/world-pass.js (FLY_WORLD_PASS.md). Ships on since 2026-11-17 at
 * the owner's request; `?flags=-WORLD_LOOK` gives the old world for one page
 * load. */
export const WORLD_LOOK = {
  enabled: true,
  roofPhoto: true, // roof colour from the photo (on top of lib/fly/r25-color-ref.js)
  walls: true, // wall material from tags, typology and region
  structures: true, // building parts share one look id (drape and columns stay per part)
  authority: true, // one colour authority in the shaders (session-latched, never per frame)
  // Tunables the worker may read (sent in the request while on). Read only in
  // lib/fly/toy-world/worker/{photo-sampler,look-roofs}.js and sat-buildings/{colour,structures}.js.
  worker: {
    // M1 roofPhoto: the Esri World Imagery tiles the terrain already draws.
    photo: {
      zoom: 16, // 16 tiles of 256 px per z14 tile (about 1.8 m a pixel at 40 N)
      refZoom: 11, // the colour-balanced low zoom r25-color-ref.js divides by
      refClamp: [0.5, 2], // ratio clamp, as R25_GROUND.colorRef
      // Round 2: no build waits for the photo. The tile builds with the regional
      // fallback and the late photo recolours its roofs in place (fade).
      concurrency: 12, // photo fetches in flight per worker
      fetchTimeoutMs: 6000,
      retries: 2, // a network error is retried (not a 404 or the placeholder); a miss is never latched
      retryMs: [800, 2500],
      patchTimeoutMs: 45000, // the whole late photo of one tile
      // The terrain's Cache API store, read only. Resolved on the main thread
      // when the request is built (rule 1: the worker reads only the request),
      // from the same inputs as terrain-engine.js terraCacheOn().
      get cacheName() {
        return worldLookTerraCacheName();
      },
      maxH: 30, // only roofs under this height read their own pixels (towers lean in the photo)
      leanK: 2, // ... or a taller roof whose footprint is this many times wider than it is tall
      leanInset: 0.2, // ... eroded by this x its height more (the lean puts facade over the rim)
      insetM: 1.2, // erode the footprint by about this much before sampling
      minPx: 5, // fewest usable pixels for a read
      minShare: 0.35, // ... and at least this share of the footprint's pixels
      shadowK: 0.55, // a pixel darker than this x the tile median is baked shadow
      darkL: 0.06, // or darker than this sRGB luma
      blownL: 0.97, // a channel above this is blown highlight
      greenK: 0.05, // vegetation: green over red and blue by this much (sRGB 0-1)
      albedoGain: 1, // radiance to albedo (the terrain draws the same photo as albedo)
      albedoMin: 0.035,
      albedoMax: 0.6, // de-light: no roof brighter than fresh white membrane
      satMax: 0.5, // chroma clamp (HSV saturation)
      blockMerc: 128, // block cell, Mercator metres, world-anchored
      blockMin: 3, // reads a block needs before its median stands in
      placeholderBytes: 2521, // Esri's "map data not yet available" tile
      tallSat: 0.12, // a wide tall roof's own read: chroma clamp (membrane roofs are neutral)
      tallLumaK: 0.35, // a tall roof's neutral family moves this far toward the photo's luma (never its hue)
      fallbackSat: 0.3, // the regional fallback's chroma clamp
      fallbackJitter: 0.05, // +- value jitter of a fallback roof (by building id)
      // Round 3: roof against the regional photo for a worker that has learned
      // nothing there yet (the far ring's workers, the first near tiles): the
      // geometric mean of what six cities' near tiles learned (NYC, Brooklyn,
      // Paris, London, Tokyo, Phoenix; scripts/wp-look-far.mjs). The regional
      // photo is warmer and darker than the roofs in it.
      fallbackCorr: [1.18, 1.43, 1.66],
      // Round 3: a far tile waits at most this long, after its vector fetch, for
      // the regional photo (one per 64 z14 tiles, usually cached), so it is never
      // built without it (neutral grey roofs, the pale far city).
      farRegionalWaitMs: 2500,
    },
    // The far colour (colour.js lookFarColour, REACH's stand-ins and the far
    // mass). The wall moves toward the regional photo at the building by
    // photoPull x far01 (value at most valueLift x the photo's) and loses
    // desat x far01 of its chroma. Round 3: far01 0 (no caller knows a fixed
    // distance: a far tile is seen from every distance), so the far wall is the
    // near ring's wall; distance is the shader's aerial perspective.
    // wallShade / roofShade (round 3): a far body is a lit box (no resolved
    // windows, no shadows); these constants stand in for the near ring's facade
    // and shadow darkening, calibrated live at the ring boundary (colour.js).
    far: { photoPull: 0.7, valueLift: 1.6, desat: 0.45, far01: 0, wallShade: 0.6, roofShade: 0.85 },
  },
}; // owner D (LOOK)

// --- WORLD PASS seam: stream D (LOOK) ends above this line -----------------
// (kept so neighbouring owner blocks never share a diff hunk)
// ---------------------------------------------------------------------------

/** WORLD PASS E (GROUND): trees at real canopy density with impostors, bridge
 * decks. Owner: stream E. Read only through lib/fly/world-pass.js
 * (FLY_WORLD_PASS.md). Ships on since 2026-11-17 at the owner's request;
 * `?flags=-WORLD_GROUND` gives the old world for one page load. */
export const WORLD_GROUND = {
  enabled: true,
  trees: true, // canopy at real density, with impostors
  bridges: true, // bridge decks at their mapped height
  // M1 trees, main thread (lib/fly/ground-canopy-select.js, WpCanopyLayer).
  // Per latched tier: pool sizes (near crowns 34 tris, far patches 10 tris:
  // Ultra 8,500 x 34 + 14,000 x 10 = 0.429 M, High 4,400 x 34 + 7,000 x 10 =
  // 0.220 M triangles at most), level distances in TRUE metres (crowns to d0,
  // L1 patches to d1, L2 to d2, L3 to d3, faded over the last 14 %), the
  // veg ring (chunks and radius) and its drape grid (segments per z14 tile;
  // 32 = about 58 m at New York, sampled on the drawn terrain mesh).
  canopy: {
    ultra: { nearCap: 8500, farCap: 14000, d0: 650, d1: 1400, d2: 2600, d3: 4200, ringChunks: 25, ringR: 4400 },
    high: { nearCap: 4400, farCap: 7000, d0: 480, d1: 1100, d2: 2000, d3: 3200, ringChunks: 16, ringR: 3600 },
    gridSegments: 32,
    photoZoom: 15, // Esri tiles read per chunk for the crown colour and the season
    leafRatio: [1.12, 1.3], // photo green/red under deciduous crowns: bare at the first, full leaf at the second
    sinkM: 0.4, // crowns stand this far into the drawn ground (bilinear drape error)
    castShadow: true, // near crowns cast into cascade 0 only; patches never cast
  },
  worker: {
    canopy: { spacingM: 10 }, // the lattice (worker/ground-canopy.js CANOPY_DEFAULTS for the rest)
  }, // tunables the worker may read (sent in the request while on)
}; // owner E (GROUND)

// --- WORLD PASS seam: stream E (GROUND) ends above this line ---------------
// (kept so neighbouring owner blocks never share a diff hunk)
// ---------------------------------------------------------------------------

// The original F-35 seat and the remaining hangar interiors can be reviewed
// independently. An explicit Outside view is remembered across aircraft.
export const F35_COCKPIT = { enabled: true };
export const FLEET_COCKPITS = { enabled: true };

// TRUE EARTH — motion clarity in Enhanced flight. Preview with ?flags=FLIGHT_CLARITY.
export const FLIGHT_CLARITY = { enabled: false };

// Matched Paris preview of atmospheric, architectural and cockpit surface relief.
export const FLIGHT_RELIEF = { enabled: false };

// TRUE EARTH — progressive city coverage during flight. Preview with ?flags=CITY_CONTINUITY.
export const CITY_CONTINUITY = { enabled: false };

// TRUE EARTH — keep local satellite detail on one regional photographic palette.
export const SCENERY_COLOR = { enabled: true, approachGain: 0.88 };

// Airborne forest detail and mapped neighborhoods ship together.
export const CANOPY_VIEW_LOD = { enabled: true };
export const ROAD_LIGHT_FILTER = { enabled: false };

// TRUE EARTH — mapped neighborhoods on approach, and roadside infill on
// resident ground beyond the near parcel census. Distances are ground metres.
export const BUILDING_APPROACH = {
  enabled: true,
  footprintK: 0.9,
  maxNeighborhoodPerTile: 768,
  roadsideFullM: 2600,
  roadsideEndM: 4000,
};

// ---------------------------------------------------------------------------
// HORIZON FILL (2026-11-23, FLY_HORIZON_FILL.md) — buildings to the horizon.
// A raster-driven procedural layer under the two mapped rings: where the
// detailed ring and the mapped stand-ins have nothing to draw (ground the map
// has no footprints for, ground past the stand-in reach, ground whose tiles
// are still streaming), the measured GHS-BUILT-H built volume is turned into
// instanced stand-ins. Desktop High and Ultra only, and only while the
// World Pass stand-ins are on; read only through lib/fly/horizon-fill.js.
// Ships ON since 2026-11-23 at the owner's request, with no RTX 5080 look
// or frame-rate check yet; `?flags=-HORIZON_FILL` is the world without it
// for one page load.
// Three owner sections. Each stream edits ONLY its own section.
// ---------------------------------------------------------------------------
export const HORIZON_FILL = {
  enabled: true,
  // Sub-switches (horizonFillOn('<name>')): each is on only while `enabled` is.
  carpet: true, // the procedural layer itself (engine + layer)
  houses: true, // level 0: individual inferred buildings near the mapped rings
  coverage: true, // mapped cells hide procedural ones (the worker's cell census)
  bundleCache: true, // persistent cache of built stand-in tiles (worker)
  preload: true, // height tiles and stand-in tiles ahead of the flight path
  // --- HORIZON FILL seam: stream A (DATA) begins -------------------------------
  // Height-tile source and the procedural generator
  // (lib/fly/horizon-fill/height-tiles.js, fill-gen.js, fill.worker.js).
  data: {
    memoryTiles: 96, // decoded z11 height tiles kept in the worker (17 KB each)
    cacheName: 'fly-horizon-fill-height-v1', // Cache API store (raw 16,900-byte tiles, keyed by the single-tile URL)
    cacheTiles: 512,
    maxInFlight: 5, // times batch: the forty tiles of a new place all at once
    retrySec: { busy: 3, failed: 10 },
    batch: 8, // tiles per batched request (0 = single-tile requests only)
    caps: [40000, 16384, 4096], // instances per chunk at level 0 (quarter tile), 1, 2; over a cap the smallest go first
    // The generator's survey curves (fill-gen.js header has the calibration):
    // coverage c = min(cMax, c0 * a^p), height a / c; a cell is built when
    // a >= floorM and (a >= soloM or its 3 x 3 survey sum >= nbMinM).
    gen: { c0: 0.1, p: 0.7, cMax: 0.65, floorM: 0.09, soloM: 0.5, nbMinM: 0.9 },
  },
  // --- HORIZON FILL seam: stream A (DATA) ends ---------------------------------
  // --- HORIZON FILL seam: stream B (CARPET) begins -----------------------------
  // The ring, its level-of-detail bands and its budgets
  // (lib/fly/horizon-fill/carpet-engine.js, components/fly/HorizonFillLayer.jsx).
  // Distances are true ground metres.
  ring: {
    reachM: { high: 45000, ultra: 60000 }, // outer edge of the procedural layer
    maxTiles: { high: 30, ultra: 40 }, // resident z11 height tiles (one draw each at most, plus level 0 quarters)
    housesM: 12000, // level 0 (individual buildings, quarter-tile chunks) inside this
    districtsM: 30000, // level 2 (2 x 2 cells per instance) beyond this; level 1 between
    nearM: { start: 3200, end: 4400 }, // fades in past the detailed ring and the parcel homes
    aglFade: { startM: 11000, endM: 13000 }, // dissolves with altitude
    edgeFadeM: 4000, // outer taper
    refreshMoveM: 1500,
    refreshSec: 2,
    leadSec: 12, // request tiles this far along the ground track
    leadMaxFrac: 0.25, // the lead never moves the ring centre more than this share of reachM
    ringHystM: 2500, // a resident tile stays until this far past reachM (and wins ties for the cap by as much)
    levelHystM: 1500, // a level band edge moves by this much in the direction that keeps the current level
    teleportM: 20000, // a jump this long in one frame is a warp: no lead, no velocity
    prefetchTiles: 8, // preload: height tiles requested ahead of the resident ring
  },
  budget: {
    maxTriangles: { high: 240000, ultra: 480000 }, // 6 per instance, main view only
    minPx: 0.8, // same rule as WORLD_REACH: drawn while at least this tall on screen
    fadePx: 0.8,
    hysteresis: { headroom: 0.9, riseSec: 0.2, fallStep: 1.25, fallFill: 0.75, fallSec: 4 },
    lodHz: 10, // the per-chunk draw prefix and the budget factor are recomputed this often (or on a change)
    uploadsPerFrame: 1,
    uploadBytesPerFrame: 1500000,
    swapFadeSec: 1.2, // procedural -> mapped handoff, and level changes
    maxFades: 32, // concurrent fade twins; past it a swap waits with the old set whole (never a gap)
    maxInFlight: 2, // buildChunk calls outstanding at once
    maskMinSec: 4, // a tile rebuilt for a new mapped mask waits this long before the next mask rebuild
    missingRetrySec: 3, // a chunk whose height tile is not there yet asks again after this
    drapeGridN: 16, // coarse drape lattice per chunk ((n + 1)^2 ground queries at upload)
    drapeWaitSec: 6, // no measured ground under a chunk after this: drape on the player's ground
    drapeRetrySec: 0.4, // a chunk that found no measured ground asks again after this
    drapeTriesPerFrame: 1, // drape attempts a frame, found ground or not (at least uploadsPerFrame)
    maxReady: 12, // built chunks waiting for ground or an upload slot; at this many the worker is not fed
    refineMs: 1.0, // per-instance drape refinement per frame
    resweepSec: 6,
  },
  // --- HORIZON FILL seam: stream B (CARPET) ends -------------------------------
  // --- HORIZON FILL seam: stream C (STREAM) begins -----------------------------
  // Mapped-cell census, the stand-in bundle cache and idle pre-builds
  // (lib/fly/horizon-fill/coverage.js, lib/fly/toy-world/worker/bundle-cache.js).
  stream: {
    bundleCacheName: 'fly-horizon-fill-bundles-v1',
    bundleMaxEntries: 1600,
    bundleMaxBytes: 96 * 1024 * 1024,
    prebuildGroups: 2, // skyline groups built to the cache ahead of the ring while its workers idle
  },
  // --- HORIZON FILL seam: stream C (STREAM) ends -------------------------------
};

// ---------------------------------------------------------------------------
// ONE REVEAL (2026-11-23, FLY_HORIZON_FILL.md "Second round") — the world
// arrives once. Today the player is released while the picture is still
// changing: preview terrain becomes lit terrain, roofs take their photo
// colour after they are drawn, the regional colour reference fades in,
// distant buildings and their photos arrive group by group. With this on,
// the curtain waits (bounded) for the final colour and lighting of what the
// camera faces, and anything arriving later is born with its final colour.
// Read only through lib/fly/one-reveal.js. Ships ON since 2026-11-23 at the
// owner's request, with no RTX 5080 check yet; `?flags=-ONE_REVEAL` is the
// previous loading for one page load.
// Stream L owns every key below the sub-switches.
// ---------------------------------------------------------------------------
export const ONE_REVEAL = {
  enabled: true,
  // Sub-switches (oneRevealOn('<name>')): each is on only while `enabled` is.
  gate: true, // the boot and warp holds wait for final colour and lighting in view
  bornFinal: true, // later arrivals wait, bounded, for their final colour before they are drawn
  carpetHold: true, // Horizon Fill chunks inside the mapped reach wait for their mapped-cell census
  // --- ONE REVEAL seam: stream L begins ---------------------------------------
  // The reveal area: what the camera faces on release. A cone about the
  // heading out to `groundM` of ground, plus `radiusM` all round (true metres).
  // 6 km covers the detailed ring (3.6 to 4.4 km at High) and the nearest
  // stand-in groups; the cone is wider than a 60 deg field of view so a small
  // turn on release does not uncover an unsettled edge.
  revealArea: { coneDeg: 55, groundM: 6000, radiusM: 1500 },
  // The hold policy (lib/fly/one-reveal-gate.js). LOAD_GUARD's caps (boot
  // 20 s, warp 15 s) stay the limit while nothing is progressing: past the cap
  // the hold continues only while a measured term (a readiness part, a tile,
  // a roof, a photo, a colour slot, a terrain program link in flight) advanced
  // within `stallMs`, and never past `ceilingMs`. The owner's cold start linked
  // the lit terrain at about 24 s and took its last far photo at 32.7 s, so
  // the boot ceiling is 40 s (inside LIVING_EARTH's 45 s help offer) and a
  // warp's 30 s (twice its cap).
  revealHold: { stallMs: 3000, ceilingMs: { boot: 40000, warp: 30000 } },
  // Born final (bornFinal): an arriving building tile waits up to `roofSec`
  // for its first roof-photo answer, a distant group up to `photoSec` for its
  // ground photo. A tile whose nearest point is within `nearFieldM` of the
  // player never waits (ground the player can reach in a few seconds).
  bornWait: { roofSec: 2, photoSec: 3, nearFieldM: 1500 },
  // Carpet hold (carpetHold): inside the mapped rings' reach (the skyline's
  // stand-in reach, else `reachM`), a z14 block of a procedural chunk stays
  // hidden until its census reports or `timeoutSec` after it first came into
  // reach. Hold and mask changes rebuild a tile at most every `minRebuildSec`.
  carpetWait: { reachM: 24000, timeoutSec: 15, minRebuildSec: 4 },
  // After-reveal counters (window.__flyStats.oneReveal.after) count changes
  // for `afterWindowMs` after each reveal.
  afterWindowMs: 60000,
  // --- ONE REVEAL seam: stream L ends -----------------------------------------
};

// ---------------------------------------------------------------------------
// FRAME LEAN (2026-11-23, FLY_HORIZON_FILL.md "Second round") — the
// optimization pass. Main-thread work removed from a frame in flight, with
// the settled picture unchanged: every item here is proven to leave the drawn
// result identical, so the block ships ON, and `?flags=-FRAME_LEAN` is the
// previous frame loop for one page load (the owner's A/B on the RTX 5080).
// Read only through lib/fly/frame-lean.js.
// Stream M owns the `engines` section, stream R the `loop` section.
// ---------------------------------------------------------------------------
export const FRAME_LEAN = {
  enabled: true,
  // Sub-switches (frameLeanOn('<name>')): each is on only while `enabled` is.
  engines: true, // the streaming engines' work in flight (stream M)
  loop: true, // the render loop, its passes and the HUD (stream R)
  // --- FRAME LEAN seam: stream M (engines) begins -----------------------------
  // `engines` (scripts/bench-flight-cpu.mjs measures it, verify-flight-cpu.mjs
  // proves the settled world identical): the building engine's arrival
  // contact sweep is a heap collected over a few frames instead of one sort
  // of every resident run in one frame; the building and road layers read two
  // counters instead of building the whole stats object every frame; the
  // stand-ins' corner queries allocate nothing.
  enginesTuning: {
    contactCollect: 4096, // runs a frame added to the next contact sweep (about ten frames on a dense ring)
  },
  // Third round (FLY_HORIZON_FILL.md "Third round", stream G): loops that
  // re-query the ground on a time allowance sleep after a sweep until
  // something they depend on changed: the ground under their area (the
  // change log in lib/fly/terrain-ground-query.js, only while it is live),
  // their own set of chunks, or the aircraft moving far enough to change
  // what the sweep would compute. Each switch restores its loop on its own;
  // `engines: false` restores all of them.
  idle: {
    refine: true, // skyline stand-in ground refine: no resweep of an unchanged group (sat-skyline-engine)
    drapeRepair: true, // skyline lattice repair: settled groups are not re-walked (sat-skyline-engine)
    contact: true, // building contact repair: no new sweep while nothing changed (sat-building-engine)
    vegRegrid: true, // canopy fine-grid re-grid: not while the ground under it is unchanged (sat-veg-engine)
    batch: true, // a frame's ground queries in one query batch (engines and layers; same answers)
  },
  // Third round repair (stream G; the review of STREAM_PACE): a settled world
  // that does not depend on WHEN each piece of work was reached, so a scale
  // on the time allowances (STREAM_PACE, a harness factor, a slower machine)
  // ends on the same bytes. Measured on the owner's Argenteuil leg: a
  // constant x2 allowance changed the roads (the ring hold kept a far chunk
  // that happened to be built first, forever, in place of a nearer one) and
  // the skyline stand-ins (the drawn-count factor held anywhere in its
  // hysteresis band; buildings refined once, when the aircraft was nearer,
  // kept that answer; a sub-2 cm answer was never written; a group's tiles
  // merged in arrival order, so equal-size buildings swapped places).
  // Unlike every key above, `settle` is not a saving and is independent of
  // the FRAME_LEAN arm (the two arms must settle on the same rule to be
  // compared). It changes what a parked world settles on. The block's own
  // switch stays off, and the rules are on with STREAM_PACE (whose pacing
  // would otherwise change the settled bytes), which ships on since
  // 2026-11-23: so they are on by default, and `?flags=-STREAM_PACE` is the
  // previous settling. The pin `__flyFrameLeanOverride = { settle: {
  // enabled: true } }` turns them on alone. Resolved once in
  // lib/fly/frame-lean.js (FRAME_SETTLE).
  settle: {
    enabled: false,
    holdMaxSec: 6, // a chunk the ring hold keeps past the ring's nearest N keeps its slot at most this long (roads, skyline)
    restSec: 2, // the eye still this long (within restM) is at rest: the stand-ins settle on their canonical state
    restM: 5, // world units the eye may drift and still be at rest
    restRatePerSec: 0.25, // at rest the drawn-count factor moves to its canonical value by this fraction of itself a second, then lands on it exactly
  },
  // --- FRAME LEAN seam: stream M (engines) ends -------------------------------
  // --- FRAME LEAN seam: stream R (loop) begins --------------------------------
  // lib/fly/frame-loop-lean.js; each is pixel-identical (scripts/bench-frame-loop.cjs
  // --proof) and off with `loop: false` or ?flags=-FRAME_LEAN.
  loopLean: {
    uniformDedupe: true, // skip a uniform upload equal to the location's last value
    emptyInstances: true, // do not submit instanced meshes with count 0 (traffic layer, live fleet)
    emptyRefreshFrames: 90, // ...but submit them once every N frames, so their programs follow the scene
  },
  // --- FRAME LEAN seam: stream R (loop) ends ----------------------------------
};

// ---------------------------------------------------------------------------
// STREAM PACE (2026-11-23, FLY_HORIZON_FILL.md "Third round") — streaming
// yields to the frame. Every streaming engine spends a fixed time allowance
// a frame, whatever the frame already cost. With this on the allowances
// share one scale: it shrinks while frames run late, recovers when they do
// not, never reaches zero, and is raised while the loading curtain hides the
// frame rate. It changes WHEN scenery arrives, never what arrives. Ships ON
// since 2026-11-23 at the owner's request, with no RTX 5080 check yet;
// `?flags=-STREAM_PACE` is the fixed allowances for one page load.
// Read only through lib/fly/stream-pace.js. Stream P owns every key below
// the sub-switches.
// ---------------------------------------------------------------------------
export const STREAM_PACE = {
  enabled: true,
  // Sub-switches (streamPaceOn('<name>')): each is on only while `enabled` is.
  flight: true, // scale the allowances by frame pressure while the player can see the frame rate
  curtain: true, // raise them while the loading curtain is up
  // --- STREAM PACE seam: stream P begins --------------------------------------
  // The law (lib/fly/stream-pace.js createPaceLaw, gate scripts/verify-stream-pace.mjs).
  // One scale k multiplies every streaming allowance (budgetK() in
  // lib/fly/harness-budget.js = the harness factor x k). It moves WHEN chunks
  // land, never WHICH: a count allowance of 1 stays 1 (`done < 1 x k` admits
  // the first), a time allowance never reaches 0. MEASURED EXCEPTION
  // (verify-stream-pace --owner): the skyline stand-ins' and the roads'
  // settled geometry depends on allowance pacing itself (a constant x2 scale
  // with no law changes it the same way), so any scale moves those two
  // engines' final bytes; the other engines are byte-identical.
  //
  // FLIGHT (the player can see the frame rate). Inputs, once a frame: the
  // interval (r3f delta) and the frame's own main-thread work (the governor's
  // lastWorkMs(), JS + GL submit; absent with ?flags=-PACE_ADAPT, then the
  // interval alone decides), against the governor's target interval
  // (cadenceState().targetFps). Both are smoothed (EMA, `tauSec`).
  //   pressure  smoothed interval > enterLate x target AND work > enterBusy x
  //             target (a frame late on the GPU with little CPU work is not
  //             streaming's fault, and shedding streaming would not help it)
  //   headroom  smoothed interval < exitLate x target, OR work < exitBusy x target
  //   between   the hysteresis band: k holds
  // Pressure for `downHoldSec` -> k falls at `fallPerSec` to `floor` and no
  // lower; it falls only on a frame that is itself late, so it stops at the
  // first on-time frame instead of overshooting through the smoothed tail.
  // Headroom for `upHoldSec` -> k rises at `risePerSec` to 1, under a memory
  // cap: when a fall begins the cap is set `ceilMargin` below the k it began
  // at, held `memoryHoldSec`, then relaxed linearly back to 1 over `memorySec`
  // (so k does not climb straight back into the same pressure, which is what
  // would make it cycle, and an emptied backlog is not held at the floor for
  // long). A frame longer than
  // max(stallMs, stallK x target) is not folded at all, and a folded frame is
  // clipped at clipK x target: one 300 ms hitch is not a trend. k is held at
  // exactly 1 for `holdSec` after every reveal and every warp (the governor's
  // own warp grace is 3 s; the arrival frames are the reveal's).
  // Against the quality governor (PERF_GOVERNOR: 1.5 s below 0.85 x target
  // steps down; 8 s / 30 s above 0.97 steps up; 5 s / 20 s cooldowns): this
  // law reacts in 0.4 s and sheds in 0.7 s, so a streaming burst is relieved
  // before the governor's 1.5 s dwell; a GPU-bound late frame (low work) does
  // not move k, so the two do not answer the same signal twice; and the rise
  // (about 5 s from the floor to 1, held back further by the memory) is on
  // the governor's own slow clock (8 s DPR up-dwell), so k is not chasing a
  // resolution step.
  flightLaw: {
    floor: 0.3, // never below 30% of every allowance
    tauSec: 0.4, // EMA time constant of the interval and the work
    enterLate: 1.12, // pressure: smoothed interval above 1.12 x target...
    enterBusy: 0.5, // ...and smoothed work above half the target interval
    exitLate: 1.04, // headroom: smoothed interval under 1.04 x target...
    exitBusy: 0.35, // ...or smoothed work under 0.35 x target
    downHoldSec: 0.4, // pressure sustained this long before k falls
    upHoldSec: 1.0, // headroom sustained this long before k rises
    fallPerSec: 1.0, // 1 -> 0.3 in 0.7 s
    risePerSec: 0.15, // 0.3 -> 1 in 4.7 s
    ceilMargin: 0.1, // after a fall the rise is capped 0.1 below where it began...
    memoryHoldSec: 8, // ...held this long...
    memorySec: 8, // ...then relaxed back to 1 over this long
    stallMs: 100, // a frame longer than max(stallMs, stallK x target) is not a sample
    stallK: 4,
    clipK: 2.5, // a sampled frame counts for at most 2.5 x target
    holdSec: 3, // k = 1 for this long after a reveal or a warp
  },
  // CURTAIN (runtime.worldLoading: nobody can see the frame rate). The
  // allowances rise to `k` (4). At 1 the time allowances add up to roughly 10
  // to 13 ms a frame when every engine has work at once (buildings drape 1.5
  // and finalize slices 3, skyline drape 1, refine 1.5 and stand-in slices
  // 2.5, roads 0.8, the shared finalize 3), and usually far less, so 4 could
  // overrun a frame; that is what the frame ceiling is for: frames must still
  // be produced (the hold counts frames, the title animates). k backs off toward 1 at
  // `fallPerSec` while the smoothed interval (tau `tauSec`, frames over
  // `stallMs` dropped) exceeds the frame ceiling, and returns at `risePerSec`
  // under `riseFrac` of it. The ceiling is `maxFrameMs` while the governor is
  // not sampling (boot, until __flyBoot 100 % + PERF_GOVERNOR.bootGraceSec; the
  // first warpGraceSec of a warp) and otherwise `govMargin` x the governor's
  // own step-down interval (1 / (downFrac x targetFps): 19.6 ms at 60, so
  // 18.6 ms), so a curtain frame never becomes a reason for a quality step the
  // governor would not have taken without it. At the reveal k drops at once to
  // min(k, rampFromK) and falls linearly to 1 over `rampSec` (the boot
  // curtain's 650 ms ease-in fade is still nearly opaque then): the first
  // visible frames are not the heaviest. Never above 1 in flight.
  curtainLaw: {
    k: 4,
    maxFrameMs: 50, // >= 20 frames a second under the curtain
    govMargin: 0.95,
    tauSec: 0.25,
    fallPerSec: 4,
    risePerSec: 2,
    riseFrac: 0.8,
    stallMs: 250,
    rampFromK: 2,
    rampSec: 0.6,
  },
  // --- STREAM PACE seam: stream P ends ----------------------------------------
};

export const CADENCE_TRUTH = {
  enabled: true,
  requestedHz: 60, // the explicit/default target; the boot probe is advisory
  capBelowHz: 55, // a probe under this is a claimed cap that needs corroboration
  observeFrames: 120, // rolling window of completed world draws
  tolHz: 4, // observed cadence within this of the probe corroborates it
  corroborateWindows: 2, // consecutive full windows that must agree
  liftHz: 8, // observed this far above a corroborated cap releases it
};

export const LOUNGE_SMOOTH = {
  enabled: true,
  clipAirfieldEdges: true, // skip terrain samples outside the lounge airfield's height grid
  seatGroundRadiusM: 64, // cover the seat and its neighbouring height samples until placement
  historySize: 64, // ring buffer of refresh events (diagnostics)
  longMs: 8, // a refresh at or over this is recorded whatever its cause
};

export const LOUNGE_FIDELITY = {
  enabled: true,
  // Reticle: the open centre spans the selected aircraft's projected size
  // (overlay hit.half, already at the current magnification) plus a margin.
  reticleMarginPx: 10,
  reticleMinGapPx: 46, // the desktop's fixed gap; never smaller than today
  reticleMaxFrac: 0.55, // of the lens radius, so the posts stay on the glass
  reticleStepPx: 2, // gap quantum (the mask redraws only when it changes)
  binocularHighlightStops: 0.45, // maximum whole-field exposure reduction in a bright sky
  binocularMidtoneGain: 0.62, // display-density change at full daylight lock, with black and white held
};

export const COCKPIT_CRAFT = {
  enabled: true,
};

export const CITY_THRIFT = {
  enabled: true,
  // Reject cached chunk bounds and shadow regions which cannot cast into
  // the camera view along the sun ray. Visible building meshes are unchanged.
};

export const SKY_DEPTH = {
  enabled: true,
  // All terms gated per frame by lookTierAllowed(profile) and eased (easeSec)
  // so a governor rung change never steps exposure or the cloud deck.
  easeSec: 0.8,
  horizonGain: 0.03, // mean horizon-band lift (fraction of sky radiance), day only
  horizonSunBias: 0.05, // extra on the sun's azimuth, the same less on the anti-sun side
  horizonHeight: 0.08, // band e-folding height in ray.y
  cloudBaseSun: 0.06, // cloud-base ambient +/- toward / away from the key
  glowDprRef: 2, // authored glow minPx is read as tuned at this DPR
  glowMinK: 0.6, // never shrink a glow's min footprint below this share
  glowFarK: 0.8, // a far, min-held glow tapers to this share of its min footprint
};

/** LADDER_GAIN (2026-12-04, owner report: flight never looks like the title).
 * Read only in lib/fly/perf-governor.js (resolveLadderGain, the mounted
 * governor; createGovernor() itself defaults to off, so gates that build
 * their own governor are unchanged). `?flags=-LADDER_GAIN` is the previous
 * governor for one page load; the harness fleet (scripts/_boot.js) pins it off.
 *
 * The quality ladder sheds GPU cost: render scale, effects, then scene tier.
 * Measured 2026-12-04 over Manhattan (RTX 5080, dev build, 1724 x 1294): the
 * title holds the top rung because menus are never sampled; in flight the
 * ladder reached its last rung (tier low, 0.75 scale) in 75 s, and at one
 * settled pose the last rung drew 36.6 fps against 28.2 fps on the top rung.
 * The frame was not bound by what the ladder sheds, so the look was spent for
 * nothing. With this rule each automatic step down is judged against the
 * frame rate it left; `steps` in a row that gain less than `minGain` are given
 * back and the rung is held for `holdSec` (doubling to `holdMaxSec`). */
export const LADDER_GAIN = {
  enabled: true,
  minGain: 0.05, // a step must raise the frame-rate EMA by at least this share
  steps: 2, // futile steps in a row before the ladder gives them back
  settleSec: 3, // a new rung's EMA is not judged sooner than this
  holdSec: 90, // the first hold; doubles each time the ladder proves futile again
  holdMaxSec: 900,
  // Desktop: drop shadows and facades (Medium and Low effects) or unload
  // scenery (a scene tier step) only below this frame rate, held this long.
  // Render scale and the lighter High / Ultra effects step at the usual mark.
  // Clear of 30: a flight paced at half of 60 Hz must not depend on the panel.
  sceneryFps: 28,
  sceneryHoldSec: 6,
};

// Biscayne lighting review. Each candidate can be flown independently on
// Enhanced Satellite with ?flags=NAME and remains off pending device review.
export const BAY_LIGHT = {
  enabled: false,
};
export const BAY_SURFACES = {
  enabled: false,
};
export const BAY_CLOUDS = {
  enabled: false,
};

// Physical lighting review. These independent Enhanced Satellite stages
// remain opt-in while the measured game and reference images are reviewed.
export const PHOTO_LIGHT = { enabled: false };
export const PHOTO_SURFACES = { enabled: false };
export const PHOTO_CLOUDS = { enabled: false };

// TRUE EARTH • SCENERY_DETAIL. An Enhanced Satellite review build, opt-in
// pending owner review on desktop and iPhone. No additional provider keys.
export const SCENERY_DETAIL = {
  enabled: false,
  surface: true,
  canopy: true,
  relief: true,
  submissions: true,
};

// TRUE EARTH • SCENERY_DEPTH. Desktop review on top of SCENERY_DETAIL.
// The compact renderer keeps the smaller first-pass grid and tree budget.
export const SCENERY_DEPTH = {
  enabled: false,
  colorContinuity: true,
  roofscape: true,
  elevations: true,
  crowns: true,
  streets: true,
  airLight: true,
  filteredSurfaces: true,
};

// TRUE EARTH — individually rooted trees and terrain-aware woodland density.
export const TERRAIN_FOREST = {
  enabled: true, // Use ?flags=-TERRAIN_FOREST for the earlier canopy.
  medium: { nearCap: 1500, farCap: 2200, d0: 330, d1: 830, d2: 1560, d3: 2600, ringChunks: 9, ringR: 2800, spacingM: 13, gridSegments: 16 },
  low: { nearCap: 450, farCap: 750, d0: 230, d1: 500, d2: 1000, d3: 1800, ringChunks: 6, ringR: 2000, spacingM: 16, gridSegments: 12 },
};

// TRUE EARTH • December landscape review. Each switch is per page load.
export const RIDGE_FLOW = {
  enabled: false,
  // Metres of vertical error. Preserve the close, contact-critical meshes.
  errorM: { 8: 560, 9: 355, 10: 224, 11: 126, 12: 68, 13: 15, 14: 6 },
  maxVertices: 16384, minZoom: 8, maxZoom: 15,
};
export const WOODLAND = { enabled: false };
export const CITY_CHARACTER = { enabled: false };

// Enabled by default. Each can be disabled per load without changing a saved aircraft or seat.
export const FLIGHT_FEEL = { enabled: true };
// Separate one-load comparisons on top of the 120 Hz flight model.
export const JET_ENVELOPE = { enabled: true, maxLoad: 12 };
export const JET_CHASE = { enabled: true };
export const COCKPIT_REBUILD = { enabled: true };

// TRUE EARTH — alternate player exteriors, powered flaps and thrust visuals.
// Enabled for Enhanced Satellite. ?flags=-FLEET_FIDELITY restores the previous models.
export const FLEET_FIDELITY = { enabled: true };

// TRUE EARTH — lounge interior, airport scenery and spotter's journal.
// Preview the complete pass with ?flags=LOUNGE_GALLERY.
export const LOUNGE_GALLERY = { enabled: false };

// TRUE EARTH — playable airfields, runway handling and the flight strip.
// One preview switch for the shared grade, wheel contact and cockpit cues.
export const RUNWAY_FLIGHT = { enabled: false };

// TRUE EARTH — shared flight interface and in-place aircraft inspection.
// Restore the previous presentation for one flight with ?flags=-QUICK_INSPECT.
export const QUICK_INSPECT = { enabled: true };

// Daylight adaptation after physical sky transmittance, independent of the UI.
export const CITY_DAYLIGHT = { enabled: true };

// Neutral urban materials and daylight road markings, after photo sampling.
export const CITY_MATERIALS = { enabled: true };

// TRUE EARTH - Ship the six selected Ultra paths individually. The group
// also enables experimental paths, including alternate shadows and HUD.
// Use ?flags=-ULTRA_CPU for a baseline or -ULTRA_CPU,ULTRA_SCENE for one path.
export const ULTRA_CPU = { enabled: false };
export const ULTRA_SCENE = { enabled: true };
export const ULTRA_CITY = { enabled: false };
export const ULTRA_TERRAIN = { enabled: false };
export const ULTRA_CONTACTS = { enabled: false };
export const ULTRA_SHADOWS = { enabled: false };
export const ULTRA_TRAILS = { enabled: true };
export const ULTRA_MASK = { enabled: true };
// Use a compile-only view without making streamed meshes into prototypes.
export const ULTRA_PREFLIGHT = { enabled: true };
// Give the animated desktop place label its own compositor layer hint.
export const ULTRA_PLACE = { enabled: false };

// TRUE EARTH — let reported visibility control the air below the cloud deck.
// Use ?flags=-WEATHER_VISIBILITY to compare with the previous air.
export const WEATHER_VISIBILITY = {
  enabled: true,
  // Fractions of LOOK_ATMOS.layer.betaKm. The physical volume already
  // accounts for clear-air scattering. Retain a thin local boundary layer.
  clearLayer: 0.15,
  fogLayer: 0.5,
};

// TRUE EARTH — reuse identical terrain and cascade shader source strings.
export const ULTRA_GLSL = { enabled: true };
// Prepare the existing moving place-name blur during desktop loading only.
export const ULTRA_RASTER = { enabled: true };

// TRUE EARTH — Enhanced night lighting. Use ?flags=-CITY_NIGHT for the previous look.
export const CITY_NIGHT = { enabled: true };

// Scenic Flights and Distant City can be disabled separately. Distant scenery
// also requires the Enhanced desktop World Pass and Horizon Fill.
export const SCENIC_FLIGHTS = { enabled: true };
export const DISTANT_CITY = { enabled: true };

// Exact collision and submission paths, selected independently for review.
export const REFERENCE_HIGH = { enabled: false };
export const LANDMARK_CONTACTS = { enabled: false };
export const TERRAIN_BATCH = { enabled: false };
export const STREAM_BATCH = { enabled: false };
export const LIVE_SHADOW_WARM = { enabled: false };
export const TERRAIN_INDEX = { enabled: false };

// Airflow, water skims and impacts. Disable for one load with ?flags=-FLIGHT_IMMERSION.
export const FLIGHT_IMMERSION = { enabled: true };
// Enhanced water preview. Keep the released sea and skim available for A/B.
export const WATER_DYNAMICS = { enabled: false };
// Keep Enhanced scenery in focus. ?flags=FILM_GRADE,-FLIGHT_FOCUS restores both effects.
export const FLIGHT_FOCUS = { enabled: true };

// Scenic world review. Each part is opt-in and reversible on its own.
export const SCENIC_LIGHT = { enabled: false };
export const SCENIC_SKY = { enabled: false };
export const SCENIC_ROOFS = { enabled: false };
export const NEIGHBORHOODS = {
  enabled: false,
  // Between the last detailed streets and the horizon, budget small homes
  // by the blocks in view. Metres are true slant range.
  // A steeper discount forced the shared skyline cutoff past 8 px in
  // Midtown, removing the far districts when the near grid filled.
  nearM: 4900, farM: 11600, nearCost: 0.80,
};

// TRUE EARTH — Launch Pass. Disable per page with ?flags=-FAST_START.
export const FAST_START = {
  enabled: true,
  liveFadeMs: 900,
  phoneLive: false,
  idleImportDesktop: true,
  materialsFirstSize: 512,
};
export const CLOUD_ARRIVAL = {
  enabled: true,
  veilMaxMs: 2000, // 4500 until 25 December: what was still missing then were some roofs' colours, and those fade in softly over a finished city
  veilClearMs: 800,
  minUnderFrac: { desktop: 0, phone: 0.6 },
  shotSec: 3.2,
};
export const AVIATION_MOTION = {
  enabled: true,
  sound: true,
  haptics: true,
  powerUpMs: 900,
};
export const FIRST_FLIGHT = {
  enabled: true,
  outsideView: true,
  skipHangar: true,
};

// TRUE EARTH — independent colour balance at low solar elevations.
export const LOW_SUN_BALANCE = {
  enabled: true,
  keyNeutral: 0.66,
  cloudNeutral: 0.90,
  sheenReduction: 0.80,
};

// ===========================================================================
// WILD EARTH (FLY_WILD_EARTH.md): the natural world, desktop Enhanced High and
// Ultra. One owner block per stream; read only through lib/fly/wild-earth.js.
// On since 2026-12-22 at the owner's request; the previous look for one page load:
// ?flags=-WILD_TERRAIN,-WILD_FOREST,-WILD_AIR
// ===========================================================================

/** WILD EARTH A (TERRAIN): far relief, cliffs, rock, soil and canopy on the ground itself. */
export const WILD_TERRAIN = {
  enabled: true,
  // Tolerated height error in metres per DEM zoom, high scene tier. Each level
  // is first drawn at about 1.05 of its tile diagonal, so these hold a ridge
  // to roughly 1.5 px at 900 px high. The worker's own curve allows 308 m at z11.
  errorM: { 7: 480, 8: 240, 9: 120, 10: 62, 11: 32, 12: 16, 13: 10, 14: 5, 15: 4, 16: 2 },
}; // owner A (TERRAIN)

// --- WILD EARTH seam: stream A (TERRAIN) ends above this line --------------

/** WILD EARTH B (FOREST): the forest drawn from GPU-resident trees. */
export const WILD_FOREST = {
  enabled: true,
  // Distances are true metres from the eye. A ring of z14 tiles holds single
  // trees, a ring of z12 tiles holds stands of about nine; trees hand over to
  // stands across `hand`. Inside `dense` every mapped tree is drawn; past it the
  // share falls as distance^-thin and the survivors widen to keep the cover.
  // Trees cast into the sun's cascades to `cast[0]`, shrinking out by `cast[1]`.
  // `model`: trees are leaf-card models inside it, impostors outside.
  ultra: { nearR: 3500, nearTiles: 42, farR: 9600, farTiles: 26, model: [250, 330], modelNear: [70, 100], dense: 1600, thin: 1.6, hand: [2550, 3350], standDense: 4600, standThin: 1.3, edge: [7200, 9400], cast: [650, 1500], lines: 1950, ground: [700, 3000, 11000], groundSize: 1024 },
  high: { nearR: 2500, nearTiles: 28, farR: 6600, farTiles: 16, model: [170, 230], modelNear: [45, 65], dense: 1000, thin: 1.6, hand: [1750, 2350], standDense: 3200, standThin: 1.3, edge: [4800, 6400], cast: [420, 950], lines: 1500, ground: [600, 2200, 8000], groundSize: 768 },
  worker: { // sent with each tile request; the worker reads no flag
    blocks: 8, jitter: 0.82, pTree: 0.97, pWood: 0.80, pPark: 0.11, pYard: 0.10, pShrub: 0.30, pBuilt: 0.022, pComm: 0.014,
    kerbM: 1.4, runwayClearM: 45, wallClearM: 2.4,
    near: { spacingM: 7.6 }, far: { spacingM: 20.5 },
  },
  birthSec: 1.4, // a tile's trees grow in and shrink out over this long
  slope: [1.3, 2.1], // rise / run over which trees give way to bare cliff
  groundEaseSec: 0.45, // a refined terrain tile lifts the trees on it over this long
  leafRatio: [1.02, 1.23], // photo green / red under the canopy: bare at the first, full leaf at the second
  // crown albedo over the photo under it; lean to the species' own leaf; how far (ln) it may fall below / rise above that leaf
  tone: [1.95, 0.38, 0.55, 0.42],
}; // owner B (FOREST)

// --- WILD EARTH seam: stream B (FOREST) ends above this line ---------------

/** WILD EARTH C (AIR): haze, mist, clouds and speed cues that reveal the land. */
export const WILD_AIR = {
  enabled: true,
}; // owner C (AIR)

// --- WILD EARTH seam: stream C (AIR) ends above this line ------------------

// ---------------------------------------------------------------------------
// WILD EARTH, second round (FLY_WILD_EARTH.md "Second round"). On since
// December 22, 2026, at the owner's request. The look before it, for one page
// load: ?flags=-WILD_MOOD,-WILD_MIST,-WILD_CITY
// ---------------------------------------------------------------------------

/** WILD_MOOD: distance in layers, light in the air, a mood for each hour (lib/fly/wild/air.js). */
export const WILD_MOOD = {
  enabled: true,
}; // owner MOOD

// --- WILD EARTH seam: WILD_MOOD ends above this line -----------------------

/** WILD_MIST: mist on valley floors, over cold water and round wet forest (lib/fly/wild/mist.js). */
export const WILD_MIST = {
  enabled: true,
}; // owner MIST

// --- WILD EARTH seam: WILD_MIST ends above this line -----------------------

/** WILD_CITY: depth between buildings and ground that belongs to a city (lib/fly/wild/city.js). */
export const WILD_CITY = {
  enabled: true,
  occlusion: 0.3, // LOOK_SHADOW.occlusion is at least this: contact shade between buildings
}; // owner CITY

// --- WILD EARTH seam: WILD_CITY ends above this line -----------------------

/** WILD_COVER: land cover through our own cached route, fetched ahead (lib/fly/world-cover.js), and no waiting for work nobody sees (scripts/wild-cover.md). Delivery only, no look. */
export const WILD_COVER = {
  enabled: true,
}; // owner COVER

// --- WILD EARTH seam: WILD_COVER ends above this line ----------------------

// ===========================================================================
// FINISH LINE (FLY_FINISH_LINE.md): the finish-line pass, desktop only. One
// owner block per area; read only through lib/fly/finish-line.js. The game
// before it, for one page load: ?flags=-FINISH_<AREA>
// ===========================================================================

/** FINISH_IMAGE: temporal reconstruction, tone, light in the shade, sun shadows (lib/fly/finish/image/). */
export const FINISH_IMAGE = {
  enabled: true,
}; // owner IMAGE

// --- FINISH LINE seam: FINISH_IMAGE ends above this line -------------------

/** FINISH_SKY: clouds, atmosphere, aerial perspective, weather, night sky (lib/fly/finish/sky/). */
export const FINISH_SKY = {
  enabled: true,
  ring: true, // on cloud tops the aircraft's own shadow with a ring of colours round it (sky/pass-glsl.js, skyOnCloud)
  run: false, // not seen in the game yet: light and shade run through the cabin from the windscreen aft (cockpit/material.js, keyRan)
}; // owner SKY

// --- FINISH LINE seam: FINISH_SKY ends above this line ---------------------

/** FINISH_CITY: facades, roofs, towers, rooms at night, near and far (lib/fly/finish/city/). */
export const FINISH_CITY = {
  enabled: true,
  hands: null, // workers that build the houses, by the threads of the processor (finish/city/hands.js): { threads: 6, near: [2, 5], far: [3, 5] }. null: 2 and 3 everywhere. Off: in the first flight with ten of them the page was gone (26 December, a PC short of memory); measure what a worker holds before it comes on
  crew: true, // near and far city share their five workers, what stands below first, and no tile is given up while its worker is still at it (finish/city/crew.js). Flown on the card over Tokyo at 370 m/s: nothing right below 34 % of the time before, 0 % since
}; // owner CITY

// --- FINISH LINE seam: FINISH_CITY ends above this line --------------------

/** FINISH_LAND: streets, traffic on them, parks, trees, shores and the sea (lib/fly/finish/land/). */
export const FINISH_LAND = {
  enabled: true,
}; // owner LAND

// --- FINISH LINE seam: FINISH_LAND ends above this line --------------------

/** FINISH_AIRCRAFT: the airframes, their paint, moving parts and what they do to the air (lib/fly/finish/aircraft/). */
export const FINISH_AIRCRAFT = {
  enabled: true,
  sleigh: true, // from 24 to 26 December only
  sleighContact: true, // Santa in Nearby, on his own page and for the autopilot
  near: true, // the live aircraft beside us: a finer net and a coat painted for it (aircraft/near/)
}; // owner AIRCRAFT

// --- FINISH LINE seam: FINISH_AIRCRAFT ends above this line ----------------

/** FINISH_AIRLINERS: the twelve airliners of live traffic stand in the hangar and are flown (lib/fly/finish/aircraft/airliners.js). They need FINISH_AIRCRAFT. */
export const FINISH_AIRLINERS = {
  enabled: true, // asked for by the owner on 26 December ("all twelve"); they have the film
}; // owner AIRLINERS

// --- FINISH LINE seam: FINISH_AIRLINERS ends above this line ---------------

/** FINISH_COCKPIT: the interiors, their displays and light (lib/fly/finish/cockpit/). */
export const FINISH_COCKPIT = {
  enabled: true,
  drops: false, // to be looked at once more: the water of a cloud on the pane and its patter, down to -18 degrees (cockpit/glass-state.js); off: warm cloud only, and little
}; // owner COCKPIT

/** FINISH_CABINS: the second edition of the interiors, painted and baked in Blender, with hands whose fingers bend (docs/finish-line/cockpit-v2.md). An aircraft that has one uses it (cockpit/seats.js); off: the first edition everywhere. */
export const FINISH_CABINS = {
  enabled: true,
}; // owner COCKPIT

// --- FINISH LINE seam: FINISH_COCKPIT ends above this line -----------------

/** FINISH_FLIGHT: flight model, cameras, replay, sound, activities (lib/fly/finish/flight/). */
export const FINISH_FLIGHT = {
  enabled: true,
}; // owner FLIGHT

// --- FINISH LINE seam: FINISH_FLIGHT ends above this line ------------------

/** FINISH_SCREENS: title, hangar, HUD, map, journal, photo, pause, results (components/fly/finish/screens/). */
export const FINISH_SCREENS = {
  enabled: true,
  hall: true, // the hangar as a room in the live world; false keeps HangarPanel
  run: true, // the figures and the result of a line drawn by SCREENS; false keeps GAME's own
  alive: false, // the photograph on the title flies until the live world takes over; off until it was seen
}; // owner SCREENS

// --- FINISH LINE seam: FINISH_SCREENS ends above this line -----------------

/** FINISH_PACE: steady frames: main-thread work, streaming stalls, loading, memory. Same picture, less time (lib/fly/finish/pace/). */
export const FINISH_PACE = {
  enabled: true,
}; // owner PACE

// --- FINISH LINE seam: FINISH_PACE ends above this line ------------------

/** FINISH_NATURE: trees, seasons, sharp ground, rock, snow and grass, near and far (lib/fly/finish/nature/). */
export const FINISH_NATURE = {
  enabled: true,
  frost: false, // hoarfrost before a clear winter sunrise (nature/season.js, frostAt): seen in the lab only
}; // owner NATURE

// --- FINISH LINE seam: FINISH_NATURE ends above this line ----------------

/** FINISH_LANDMARKS: famous towers, bridges and monuments in their real shape (lib/fly/finish/landmarks/). */
export const FINISH_LANDMARKS = {
  enabled: true,
}; // owner LANDMARKS

// --- FINISH LINE seam: FINISH_LANDMARKS ends above this line -------------

/** FINISH_EFFECTS: what aircraft do to the air and the water: vapour, flames, heat, trails, lights, wakes (lib/fly/finish/effects/). */
export const FINISH_EFFECTS = {
  enabled: true,
}; // owner EFFECTS

// --- FINISH LINE seam: FINISH_EFFECTS ends above this line ---------------

/** FINISH_PHYSICS: the air mass, wheels and runways, stall, wakes, contact (lib/fly/finish/physics/). */
export const FINISH_PHYSICS = {
  enabled: true,
}; // owner PHYSICS

// --- FINISH LINE seam: FINISH_PHYSICS ends above this line ---------------

/** FINISH_LANDING: one key lands: Space toward a runway; where one will touch down and stand is lit on it (lib/fly/finish/landing/). */
export const FINISH_LANDING = {
  enabled: true, // ?flags=-FINISH_LANDING is the landing before
}; // owner LANDING

// --- FINISH LINE seam: FINISH_LANDING ends above this line ---------------

/** FINISH_FOOT: out of the aircraft: J jumps, with a parachute one flies; E climbs out after a landing; one walks on the real ground and gets back in (lib/fly/finish/foot/). Its real parts are loaded when somebody asks for them. */
export const FINISH_FOOT = {
  enabled: true, // asked for by the owner on 28 December; ?flags=-FINISH_FOOT is the game before it
  sound: true, // with the rest of it; measured, but none of its makers has ears
  ground: true, // kerbs, slabs, tar and turf round whoever is out and low (lib/fly/finish/foot/ground/)
  exits: true, // every aircraft has a way out of its own: when one may, how its door goes, how it shakes and sounds (lib/fly/finish/foot/exit/); off: one leans out over the side of all of them alike
  world: true, // light, eye, air, wind, life and sound of the place for whoever has come down into it (lib/fly/finish/foot/world/)
  glasses: true, // B: binoculars wherever one stands, and what flies over there (lib/fly/finish/foot/glasses.js)
  shade: 0.75, // 0..1: how far the eyes of whoever is out get used to the shade (picture.used in image/skylight.js); in the aircraft it stays as blue as it was
}; // owner FOOT

// --- FINISH LINE seam: FINISH_FOOT ends above this line ------------------

/** FINISH_NUMBERS: houses where they really stand, with their real numbers, seen from above and at the door (lib/fly/finish/numbers/). */
export const FINISH_NUMBERS = {
  enabled: true, // asked for by the owner on 28 December; ?flags=-FINISH_NUMBERS is the game before it
  // Each part can be off for a comparison: window.__flyFinishNumbersOverride = { enabled: true, signs: false } before the page starts.
  homes: true, // the houses of suburbs by their true outlines, asked of Overture Maps' open shelf; without it none of the others has anything to stand on
  roofs: true, // in the United States their true roofs, out of the open laser scans (lib/fly/finish/numbers/laser/): asked for the houses somebody can come near, kept for the next time
  signs: true, // the numbers on the roofs
  streets: true, // the names on the asphalt
  doors: true, // the number beside the door and on the letter box
}; // owner NUMBERS

// --- FINISH LINE seam: FINISH_NUMBERS ends above this line ---------------

/** FINISH_STEADY: every picture takes the same time (lib/fly/finish/pace/, needs FINISH_PACE). One key a cure; window.__flyPace.steady turns each over in a running page, for comparisons in turn. */
export const FINISH_STEADY = {
  enabled: true, // asked for by the owner on 28 December; measured on small cores only, never on their card; ?flags=-FINISH_STEADY is the pace before it
  beat: true, // on a screen of more than 130 refreshes a second a picture is shown on a beat settled beforehand, and not when its script happens to end (beat.js)
  turns: true, // who chooses anew in every picture what stands in it, chooses for a wider eye and keeps it for a picture (turns.js)
  bounds: true, // the size of a new shape is read off its numbers, not asked point by point (bounds.js)
  ground: true, // the shader of a new ground tile is looked through once for all tiles (dress.js)
  later: true, // street pages, the mist's grid and the parts of an airport are made after the picture, not inside it (later.js)
  rest: true, // out of the aircraft the eye goes slowly: who chooses, chooses in every third or fourth picture (turns.js)
  workshop: true, // workers are started, counted and buried in one place (workshop.js): two kinds so far, the cloud map and the cockpit's files
  still: true, // ground tiles never move by themselves: nobody asks each of them in every picture whether it has (scene.js)
}; // owner PACE

// --- FINISH LINE seam: FINISH_STEADY ends above this line ----------------

/** FINISH_DOORSTEP: a house one stands before: built whole near the eye (true roof, eaves, windows with a room behind them, porch, garage, garden), in place of the few planes of HOMES (lib/fly/finish/doorstep/). */
export const FINISH_DOORSTEP = {
  enabled: true, // asked for by the owner on 28 December; ?flags=-FINISH_DOORSTEP is the game before it
}; // owner HOUSE

// --- FINISH LINE seam: FINISH_DOORSTEP ends above this line --------------

/** FINISH_ADDRESS: type an address, see its roof, go there: through a cloud onto a circle round the house, out at the green light, down to the door (lib/fly/finish/address/). */
export const FINISH_ADDRESS = {
  enabled: true, // asked for by the owner on 28 December; ?flags=-FINISH_ADDRESS is the game before it
  census: true, // where no open register has the number: ask the US Census, once somebody has pressed that. false: nobody is asked, one points at the house
  warp: true, // "Jump to it" is a leap through a cloud onto a circle round the house; false: a change of place as before
}; // owner ADDRESS
// --- FINISH LINE seam: FINISH_ADDRESS ends above this line ---------------

/** FINISH_US: more paints for the whole fleet, the glass and the crowns of towers, eight landmarks between Cape Hatteras and Los Angeles. */
export const FINISH_US = {
  enabled: true, // asked for by the owner on 28 December; ?flags=-FINISH_US is the game before it
  paints: true, // 67 free paints in the hangar (lib/fly/finish/aircraft/us-paints.js); a saved one is kept while this is off
  open: true, // the paints that medals win can be worn at once (the owner, 28 December: "for now"); false: they have to be won
  plain: true, // under a drawn paint the hull wears its second colour map, without the pattern of the house paint (art/finish/aircraft/pack-plain.mjs)
  towers: true, // warm, green and dark glass beside the blue, and tops that differ (lib/fly/finish/city/character.js, families.js)
  landmarks: true, // lib/fly/finish/landmarks/world-sites.js, the places named in sites.js
}; // owner US
// --- FINISH LINE seam: FINISH_US ends above this line --------------------

/** FINISH_WING: a wingman who joins, holds his place, lives and plays (lib/fly/finish/wing/). Off until the owner has seen him. */
export const FINISH_WING = {
  enabled: false, // the owner, 28 December: every switch on, except him
}; // owner WING

// --- FINISH LINE seam: FINISH_WING ends above this line ------------------

/** FINISH_GAME: Lines, rings, ghosts, medals, the first minute, results (lib/fly/finish/game/). */
export const FINISH_GAME = {
  enabled: true,
}; // owner GAME

// --- FINISH LINE seam: FINISH_GAME ends above this line ------------------

/** FINISH_LIGHT: sun shadows to 9 km, occlusion, bounced light in the streets, reflections (lib/fly/finish/light/). */
export const FINISH_LIGHT = {
  enabled: true,
  sparks: false, // not seen in the game yet: glass, cars and metal flash as sharp stars that live a fifth of a second (light/glints.js); off: wider, longer, softer
  glass: true, // panes mirror the real town, day and night (light/town-glass.js)
  own: false, // and in them the player's aircraft (light/mirror-jet.js), and a facade of its own for every mirrored house: not seen in the game yet
  contact: true, // the dark line at the foot of things
  wet: true, // wet streets, airfields and flat roofs mirror the town and its lamps (light/wet.js, wet-lamps.js); dry weather costs one comparison
}; // owner LIGHT

// --- FINISH LINE seam: FINISH_LIGHT ends above this line ------------------------

/** FINISH_HOMES: suburbs, small towns, farms, gardens, schools, warehouses, parking lots (lib/fly/finish/homes/). */
export const FINISH_HOMES = {
  enabled: true,
}; // owner HOMES

// --- FINISH LINE seam: FINISH_HOMES ends above this line ------------------------

/** FINISH_AIRPORTS: runways, taxiways, aprons, terminals, parked aircraft, ground vehicles, airfield lights (lib/fly/finish/airports/). */
export const FINISH_AIRPORTS = {
  enabled: true,
  glance: { turf: 0.12, paved: 0.35 }, // how much of the sky and a low sun shines back when one looks flat along grass and paving (1 = like water); null: as before 26 December
}; // owner AIRPORTS

// --- FINISH LINE seam: FINISH_AIRPORTS ends above this line ---------------------

/** FINISH_NEWYEAR: the last hours of the year, by the real clock of every place: fireworks over the land, and the shows of the great cities (lib/fly/finish/newyear/). Nothing of it is loaded on other days. */
export const FINISH_NEWYEAR = {
  enabled: true,
  shows: true, // the great shows, Sydney and New York: seen in the game on 25 December at 5120x1440, stills only
  cities: true, // and those of 26 more cities, from Auckland to Honolulu (newyear/great-cities.js): seen in the game on 27 December, two stills a city
  sound: false, // thumps, crackle and the murmur of the land: off until they are heard
}; // owner NEW YEAR

// --- FINISH LINE seam: FINISH_NEWYEAR ends above this line ---------------------

/** FINISH_SPOTTERS: people with cameras on famous hillsides, what they say of a pass, and the print one is handed (lib/fly/finish/spotters/). */
export const FINISH_SPOTTERS = {
  enabled: true, // asked for by the owner on 28 December; ?flags=-FINISH_SPOTTERS is the game before it
  sound: true, // the shutters as one flies by, the sheet that is handed over: nobody has heard them yet
}; // owner SPOTTERS

// --- FINISH LINE seam: FINISH_SPOTTERS ends above this line --------------------
/** FINISH_ROCKET: a launch at Cape Canaveral that one can chase, and a booster that comes home (lib/fly/finish/rocket/). Nothing of it is loaded elsewhere. */
export const FINISH_ROCKET = {
  enabled: true, // asked for by the owner on 28 December; ?flags=-FINISH_ROCKET is the game before it
  sound: true, // with the switch above: the roar, late as far as it is
}; // owner ROCKET

// --- FINISH LINE seam: FINISH_ROCKET ends above this line ----------------------

/** FINISH_LIFE: what lives and moves where and when it belongs: birds, herds, boats, small aircraft, balloons at sunrise (lib/fly/finish/life/). A model is loaded only near a place that has it. */
export const FINISH_LIFE = {
  enabled: true,
  voices: false, // geese, gnus, elephants, burners, rotors (life/voices.js): held by its checks, never heard in the game
  answer: false, // a mirror or a lamp that answers rocking wings (life/answer.js): never seen in the game
  unseen: ['starlings', 'helicopter', 'airship'], // kinds that wait until somebody has seen them in the game
}; // owner LIFE

// --- FINISH LINE seam: FINISH_LIFE ends above this line ------------------------

/** FINISH_ARRIVAL: one falls to Earth: loading and long ways as one flight from space to the place, drawn by a worker of its own (lib/fly/finish/arrival/). */
export const FINISH_ARRIVAL = {
  enabled: true, // the first load of the page; false: the photograph and the line of before
  sound: false, // not heard yet. true: wind and a thump, from the first touch on (arrival/wind.js)
  workers: true, // a worker finds its files in one piece (arrival/workers.js); false: it loads up to fifteen of them one after the other
}; // owner ARRIVAL

// --- FINISH LINE seam: FINISH_ARRIVAL ends above this line ---------------------

/** FINISH_WHOLE: a desktop that plays the new game has the ground it stands on as well (forest, height maps, houses, far towns), whatever quality its start was measured at (lib/fly/world-pass.js). */
export const FINISH_WHOLE = {
  enabled: true, // false: a computer that starts at Medium or Low by itself has the new game and not one house in it, as until 29 December
}; // owner PACE

// --- FINISH LINE seam: FINISH_WHOLE ends above this line -----------------------

/** FINISH_ENCOUNTERS: things one meets on the way (lib/fly/finish/encounters/): the second stage in the twilight over Cape Canaveral, the fire boat Station 09, a jet made of lights. When and where: encounters/events.js, sites.js. */
export const FINISH_ENCOUNTERS = {
  enabled: true, // asked for by the owner on 29 December; ?flags=-FINISH_ENCOUNTERS is the game before it. Each part can be off for a comparison: window.__flyFinishEncountersOverride = { enabled: true, parade: false } before the page starts
  twilight: true, // the sunlit exhaust of the second stage, needs FINISH_ROCKET
  salute: true, // Saturdays, Sundays and feast days round noon: Station 09 throws water
  parade: true, // evenings of December: Station 09 under strings of lights
  lights: true, // Fridays, Saturdays and feast days after dark: 999 lights become a jet, and at the end the aircraft one sits in
}; // owner ENCOUNTERS

// --- FINISH LINE seam: FINISH_ENCOUNTERS ends above this line -------------------

/** FINISH_FLIGHT_DETAIL: ten recorded sounds over the synthetic ones, by what the flight does (lib/fly/finish/encounters/sound.js). */
export const FINISH_FLIGHT_DETAIL = {
  enabled: true, // asked for by the owner on 29 December; measured, but nobody has heard them in the game; ?flags=-FINISH_FLIGHT_DETAIL is the game before it
  jet: true, // exhaust and cockpit air of a jet
  landing: true, // tyres and the three wheels
  foot: true, // free fall, lines, opening, gusts in the canopy
}; // owner DETAIL

// --- FINISH LINE seam: FINISH_FLIGHT_DETAIL ends above this line ----------------

/** FINISH_XMAS: Christmas in the suburbs as one sees it from above: whole streets that do it together, trees along them, and a dusk in which it comes on house by house (lib/fly/finish/homes/). */
export const FINISH_XMAS = {
  enabled: true, // asked for by the owner on 29 December; ?flags=-FINISH_XMAS is the game before it
}; // owner XMAS

// --- FINISH LINE seam: FINISH_XMAS ends above this line -------------------------

/** FINISH_WAY: from anywhere to anywhere in one movement: a change of place is one's own way over the real Earth, from the key on the map to hands on the stick (lib/fly/finish/arrival/way.js, jump.js). */
export const FINISH_WAY = {
  enabled: true, // asked for by the owner on 28 December. false: the Earth of before stands in front of the new place (screens/passage.js)
  sound: true, // measured, never heard: the flight goes dull, one low note above the air, the roar of the plunge (arrival/wind.js)
}; // owner WAY

// --- FINISH LINE seam: FINISH_WAY ends above this line -------------------------
