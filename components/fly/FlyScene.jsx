'use client';
import { CameraTransition } from '@/lib/fly/camera-transition';
import { earthHorizonOn, earthBend, earthFade } from '@/lib/fly/earth-horizon';
import { WILD_AIR_ON } from '@/lib/fly/wild-earth';
import { wildWorldFade } from '@/lib/fly/wild/air';
import { connectFlightOperations } from '@/lib/fly/operations-runtime';
import { reviewSurfaceOn } from '@/lib/fly/player-surface';
import { getTrueScaleK, setTrueScaleK, toSceneDir } from '@/lib/fly/true-scale';
import { conditionsOn, conditionsSunTime, publishConditions, solarHour } from '@/lib/fly/player-conditions';
import { cloudCalmOn, hazeGroundY, stepHazeGround } from '@/lib/fly/cloud-calm';
import { FlightOperations } from '@/lib/fly/flight-operations';
import { surfaceAt } from '@/lib/fly/ops/contact';
import { createSimHold } from '@/lib/fly/sim-hold';
import { installReviewPoses } from '@/lib/fly/airport-service/review-poses';
import { connectGateToGate } from '@/lib/fly/gate-to-gate-runtime';
import { cameraOwner, transitionMode } from '@/lib/fly/camera-mode';
import { keep } from '@/lib/fly/finish/replaced';
import { reviewCamera } from '@/lib/fly/finish/review-camera';
import { FinishRoot, FinishWorld } from './finish/slots';
import { CLOUD_ARRIVAL_ON } from '@/lib/fly/launch-pass';
import { hasPilotSeat } from '@/lib/fly/pilot-seat';
import { PilotCamera } from '@/lib/fly/pilot-camera';
import { cameraDirector, opsFeel } from '@/lib/fly/ops-flags';
import { renderView } from '@/lib/fly/render-view';
import { AirportAreas } from './airport/AirportAreas';
import { AirportOperationsLayer } from './AirportOperationsLayer';

import { GroundImmersionRig } from './GroundImmersionRig';
import { EarthSurfaceLayer } from './EarthSurfaceLayer';
import { CoastalReflectionRig } from './CoastalReflectionRig';
import { applyEarthSurface } from '@/lib/fly/earth-surface-material';
import { updatePainterlyProfile } from '@/lib/fly/painterly-flight';
import { updateWorldArt } from '@/lib/fly/world-art-direction';
import { updateCinemaFrame } from '@/lib/fly/cinema-frame';
import { CinemaShadowRig } from './CinemaShadowRig';
import { CinemaResourceRig } from './CinemaResourceRig';
import { CinemaEnvironmentRig } from './CinemaEnvironmentRig';
import { AtmosphereRig } from './AtmosphereRig';
import { PHYS_SKY_TEXT_ACTIVE } from '@/lib/fly/cinema-sky';
import { cinemaOn, cinemaProfile, setCinemaRenderScale } from '@/lib/fly/cinema-policy';
import { stylizedEarthOn } from '@/lib/fly/stylized-earth';
import { SatGroundDetailLayer } from './SatGroundDetailLayer';
import { applyNearGroundMaterial } from '@/lib/fly/near-ground-material';
import { applyNightGroundReceiver } from '@/lib/fly/night-ground';
import { LAND_LIGHTS_GROUND, prepareLandTile } from '@/lib/fly/finish/land/tile-hook';
import { dressOnce } from '@/lib/fly/finish/pace/dress';
import { fadeOver, groundTwin, groundTwinOn } from '@/lib/fly/finish/pace/ground-twin';
import { applyDaylightSurface, updateDaylightDepth } from '@/lib/fly/daylight-depth';
import { nearGroundOn } from '@/lib/fly/near-ground';
import { createShadowCoverageState, selectShadowReceivers, resolveShadowFocus } from '@/lib/fly/shadow-coverage';
import { attachGroundShadowLight, publishGroundShadowCoverage, releaseGroundShadowCoverage, publishGroundShadowFocus } from '@/lib/fly/light-bubble';
import { physicalBendCoefficient } from '@/lib/fly/render-scale';
import { IMMERSIVE, immersiveOn, immersiveLighting, immersiveProfile } from '@/lib/fly/immersive';
import { livingAirProfile } from '@/lib/fly/living-atmosphere';


import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Color, Object3D, ShadowMaterial, Vector3, SRGBColorSpace } from 'three';
import { NeonEnvironment } from './NeonEnvironment';
import { compactDepthShadowTarget } from '@/lib/fly/compact-shadow-target';
import {
  airDrop,
  applyBend,
  applyBendFade,
  applyHillshade,
  getEdgeFade,
  getHillshade,
  groundHorizonTargetM,
  horizonFade,
  offsetUnits,
  setBend,
  setBendEye,
  setDepthHaze,
  setDepthHazeRGB,
  setEdgeFade,
  setEdgeFadeRGB,
  setHillDir,
  setHillElev,
  setHillshade,
  setHillV2,
  setMicroDetail,
  setQuiltGrade,
  getQuiltGrade,
  setSatContentHaze,
  getSatContentHaze,
  getBend,
} from '@/lib/fly/toy-world/world-bend';
import { setAerial, clearAerial, getAerialState } from './AerialPerspective';
// R24 D (AERIAL_LAW): the ONE atmosphere law — see lib/fly/atmo-law.js. The
// setter decodes the raw sRGB rim triple to linear itself, so the law is
// correct in the composer's linear buffer whatever state C's LINEAR_HAZE is in.
import { setAtmoLaw, clearAtmoLaw, getAtmoLaw } from '@/lib/fly/atmo-law';
// R24 D (LOD_CROSSFADE): the tile refine/merge crossfade. Its counters are the
// RED and are installed in EVERY session, flag or no flag — `hardSwaps` is the
// number of single-frame parent<->children swaps that happened with no blend
// over them, which on the flag-off tree is every swap (recon T4).
import {
  attachLodFade,
  installLodFade,
  lodFadeWarp,
  lodStats,
  tickLodFades,
} from '@/lib/fly/lod-crossfade';
// E's frame-phase attribution: a no-op with FRAME_STATS off, so this costs the
// flag-off tree one function call per frame and nothing else.
import { markPhase } from '@/lib/fly/frame-stats';
// Round 22 (D DEPTH): the single arm for the catcher / near receive set /
// caster flips (lib/fly/depth-pass.js header explains the three inputs).
import { depthPassOn, depthSubOn, depthCasterOn } from '@/lib/fly/depth-pass';
import { PALETTE } from '@/lib/fly/toy-world/toy-palette';
import {
  SkyDome,
  setSkyDip,
  setSkyAtmo,
  clearSkyAtmo,
  setSkyNight,
  clearSkyNight,
  setSkyWeather,
  clearSkyWeather,
  setSkySun,
  getSkySunDir,
} from './SkyDome';
import { PoiLetters } from './PoiLetters';
import { TrafficTracers } from './TrafficTracers';
import { WarpBurst } from './WarpBurst';
import { TerrainEngine } from '@/lib/fly/terrain-engine';
import { createCriticalTerrainGate, previewTerrainTile, terrainArrivalCovered } from '@/lib/fly/critical-terrain-prewarm.mjs';
import {
  createImagerySource,
  createTerrainSources,
  lodThresholdFor,
} from '@/lib/fly/tile-sources';
import { FlightModel } from '@/lib/fly/flight-model';
import { resolveAircraft } from '@/lib/fly/player-aircraft';
import { InputController } from '@/lib/fly/input-controller';
import { ChaseCamera } from '@/lib/fly/chase-camera';
import { CinemaCamera, canEngageCinema } from '@/lib/fly/cinema-camera';
import { PhotoCamera } from '@/lib/fly/photo-camera';
import { TrafficEngine, mercatorWorldXZ, pictureSec } from '@/lib/fly/traffic-engine';
import { FINISH_FLIGHT_ON, FINISH_STEADY_ON } from '@/lib/fly/finish-line';
import { SUN_MAPS_ON } from '@/lib/fly/finish/light/gate';
import { registerRuntimeActions, clearRuntimeActions } from '@/lib/fly/runtime-bus';
import { Targeting } from '@/lib/fly/targeting';
import { Autopilot } from '@/lib/fly/autopilot';
import { DEG2RAD, expApproach, expApproachAngle, mercatorScale, wrapAngle } from '@/lib/fly/coords';
import { CrashSystem, respawnPose } from '@/lib/fly/crash-system';
import { nearbyBuildingSurfaces } from '@/lib/fly/building-contact';
import { cameraModelSize } from '@/lib/fly/camera-framing';
import { beginGroundBatch, endGroundBatch } from '@/lib/fly/terrain-ground-query';
import { crashStakesOn } from '@/lib/fly/fly-settings';
import { computeSun, moonDirFromSun, nightWeight, SUN_TRUE_AZ_ACTIVE } from '@/lib/fly/sun-model';
import { adventureSunTime } from '@/lib/fly/adventure-environment.mjs';
import { installShadowKernel, shadowKernelState } from '@/lib/fly/shadow-kernel';
import { trackSpotAttrs } from '@/lib/fly/spot-attrs';
import {
  applyWeatherAtmo,
  snapWeather,
  stepWeather,
  weatherFogDensity,
  weatherHazeMax,
} from '@/lib/fly/weather-model';
import { resolveSky, skyDuskOn, trueElevationDeg } from '@/lib/fly/sky-dusk';
// R22 (B SETTLE) — the two FlyScene regions this round's B agent owns: the
// groundElev damper (the -50 block) and the HDRI bucket re-pick interval.
import {
  motionSubOn,
  settleOn,
  sinceRevealMs,
} from '@/lib/fly/settle';
import {
  AERIAL_LAW,
  AERIAL_PERSPECTIVE,
  BOOST_METER,
  CLOUDS,
  ONE_SUN,
  SHADOW_CALM,
  CLUTTER,
  CRASH,
  DEPTH_PASS,
  GLOBE,
  HILLSHADE,
  MONUMENT_MODELS,
  MOON,
  MOTION_R24,
  NIGHT_TRUTH_R23,
  PREWARM,
  SAT_BUILDINGS,
  SAT_CITY_GLOW,
  SAT_QUILT,
  SAT_ROADS,
  SAT_SHADOWS,
  SAT_SKYLINE,
  SETTLE_CALM,
  SKY,
  SKY_DUSK,
  SKY_LIVE,
  TOY,
  TOY_WORLD,
  TRAFFIC_HORIZON,
  WARP,
  WEATHER,
  WORLD,
  WORLD_EDGE,
  REBASE_CALM,
  HUD_SYNC,
  FRAME_STEP,
} from '@/lib/fly/fly-constants';
import { pinned } from '@/lib/fly/fly-pins';
import { noteFinalizeFrame } from '@/lib/fly/finalize-pace';
import { createFrameStep, lerpAngle, lerpPose } from '@/lib/fly/frame-step';
import { useFlyStore, menuOpen } from '@/stores/fly-store';
// R25 W0: title/flight-plan/visuals hooks (owners fill the stub modules).
import { spotAllowed } from '@/lib/fly/front-door';
import { r25SkyAtmo, r25SkyFrame } from '@/lib/fly/r25-sky';
import { applyR25Terrain, r25GroundFrame, releaseR25Ground } from '@/lib/fly/r25-ground';
// R24 B (GROUND_VIS, recon A6/T8) — the damped VISUAL ground elevation.
import { eyeAglVis as visualEyeAgl, groundElevVis, stepGroundVis } from '@/lib/fly/ground-vis';
import { usePassportStore } from '@/stores/passport-store';
import { PlayerPlane } from './PlayerPlane';
import { CloudField } from './CloudField';
import { VoidFloor } from './VoidFloor';
import { TownGlow } from './TownGlow';
import { LandmarkMonuments } from './LandmarkMonuments';
import { satelliteVisualsOn, SATELLITE_VISUALS, graphicsReviewOn, satelliteEffectTier } from '@/lib/fly/satellite-visuals';
import { setSatelliteWaterFrame } from '@/lib/fly/satellite-water';
import { applySatelliteNightRim } from '@/lib/fly/satellite-atmosphere';
import { MonumentModels } from './MonumentModels';
import { FLIGHT_IMMERSION_ON, WATER_DYNAMICS_ON, WATER_WAKE_ON } from '@/lib/fly/scenic-flags';
import { WaterStrike } from './WaterStrike';
import { Contrail } from './Contrail';
import { PlayerGroundShadow } from './PlayerGroundShadow';
import { TrafficLayer } from './TrafficLayer';
import { AirportLounge } from './AirportLounge';
import { ObservationWorld } from './ObservationWorld';
import { ToyWorldLayer } from './ToyWorldLayer';
import { SatBuildingLayer } from './SatBuildingLayer';
import { SatRoadLayer } from './SatRoadLayer';
import { SatSkylineLayer } from './SatSkylineLayer';
import { HorizonFillLayer } from './HorizonFillLayer';
import { SatClutterLayer } from './SatClutterLayer';
import { SatCityGlow } from './SatCityGlow';
import { SatEnvironment } from './SatEnvironment';
import { PrecipLayer } from './PrecipLayer';
// PLAY PASS imports: one block per workstream (FLY_PLAY_PASS.md).
// PLAY PASS ENCOUNTERS imports begin
import { EncounterFeelRig } from './EncounterFeelRig';
import { ENCOUNTER_FEEL_ACTIVE } from '@/lib/fly/play-pass';
// PLAY PASS ENCOUNTERS imports end

// PLAY PASS CITY imports begin
// PLAY PASS CITY imports end

// PLAY PASS DIRECTOR imports begin
// PLAY PASS DIRECTOR imports end

// PLAY PASS APRON imports begin
// PLAY PASS APRON imports end

// SHIP PASS imports: one block per stream (FLY_SHIP_PASS.md section 7).
// SHIP PASS FRAME imports begin
import { applyDynamicNear } from '@/lib/fly/dynamic-near';
import { noteHeading } from '@/lib/fly/turn-budget';
// SHIP PASS FRAME imports end

// SHIP PASS SKY imports begin
import { ShipSkyDiag } from './ShipSkyDiag';
// SHIP PASS SKY imports end

// SHIP PASS CITY imports begin
// CT-4 NIGHT_LITE: flat city light pools from altitude on phones and Low.
import { SatNightLite } from './SatNightLite';
import { NIGHT_LITE_ON } from '@/lib/fly/night-lite';
// SHIP PASS CITY imports end

// SHIP PASS LIGHT imports begin
import { TerrainShadowRig } from './TerrainShadowRig';
import { shipPassOn as lightPassOn } from '@/lib/fly/ship-light';
// TERRAIN_SHADOW: the rig exists only with the flag on (FLY_SHIP_PASS.md LT-2).
const PilotInterior = lazy(() => import('./PilotInterior').then(m => ({ default: m.PilotInterior })));
const TERRAIN_SHADOW_RIG = lightPassOn('TERRAIN_SHADOW');
// SHIP PASS LIGHT imports end

// SHIP PASS RELEASE imports begin
// SHIP PASS RELEASE imports end

const SPAWN_ALT_M = 800;

// Round 19 (Fable): scratch for the dusk key-color lerp — one module-scope
// Color, written and consumed inside a single effect pass, never retained.
const _keyLerp = new Color();
// Round 13 P5: stable toy moon-prop (moon disc on TOY.moonDirection) — a module
// const so SkyDome's update effect never re-runs on a new object identity.
const _MOON_PROP = { dir: TOY.moonDirection, ...MOON };
// Round 16: satellite's own moon prop — dimmer and smaller than toy's (there is
// a real HDRI sky behind it). The DIRECTION here is only the boot placeholder;
// the day cycle drives the live anti-solar direction through setSkyNight, which
// wins every frame. Module const so SkyDome's prop effect keeps one identity.
const _SAT_MOON_PROP = {
  dir: [0, 1, 0],
  color: SKY_LIVE.nightSky.moonColor,
  angularR: SKY_LIVE.nightSky.moonAngularR,
  glowR: SKY_LIVE.nightSky.moonGlowR,
  brightness: SKY_LIVE.nightSky.moonBrightness,
  glowStrength: SKY_LIVE.nightSky.moonGlowStrength,
};
const _moonDir = [0, 1, 0]; // scratch (no per-cadence allocation)
// Round 16: the overcast lid colours, derived from the (already grey-mixed)
// rim triple each frame — scratch, no allocation.
const _lidZenith = [0, 0, 0];
// R24 C (ONE_SUN, recon L3): scratch for the moon-key blend and the ONE audit
// record every sun consumer is compared against. `live` stays false until the
// satellite key-light branch has actually run once, so verify-one-sun can tell
// "the vectors disagree" from "nothing has published a vector yet".
const _moonKeyDir = [0, 1, 0];
const _moonHillDir = [0, 1, 0]; // R24 C: the hill cadence's own scratch
const _sunAudit = { live: false, az: 0, elDeg: 90, moonK: 0, moonValid: false, moonX: 0, moonY: 1, moonZ: 0 };

// R24 C (SHADOW_CALM): three's shadow ShaderChunk is patched ONCE, here, in the
// module body — before any material in this scene can compile, which is the
// whole reason a ShaderChunk edit is cheaper than three's CSM.js (no material
// is touched, so no FINAL cache key and no prewarm entry moves). Exact no-op
// with the flag off.
installShadowKernel();

const _snapV = new Vector3();
/**
 * R24 C (SHADOW_CALM, recon FL-12) — TEXEL SNAP.
 *
 * The shadow ortho follows the aircraft at whatever sub-texel offset the flight
 * model produces, so every frame re-rasterises the same silhouettes into a
 * shifted grid and the filtered edge wobbles. Snapping the light's TARGET to a
 * whole shadow texel in LIGHT space makes the map's texel grid world-stationary
 * while the sun holds still, which is what turns a per-frame re-raster into a
 * once-per-texel-of-travel one.
 *
 * The basis comes from the shadow camera's OWN `matrixWorldInverse` (Camera
 * overrides updateMatrixWorld, so three keeps it current) rather than from a
 * hand-built one: a basis that differs from three's by a roll about the light
 * axis would quantise onto a ROTATED grid and snap to nothing. It is one frame
 * stale, and the basis only changes when the sun moves — a 60 s cadence — so
 * "one frame stale" is exact in every frame that matters. Before the first
 * shadow update the matrix is identity and the snap lands in world axes, which
 * is harmless for exactly one frame.
 */
const _cinemaKey = new Vector3();
function snapToShadowTexel(sun, tx, ty, tz, radiusM, mapSize) {
  const cam = sun.shadow?.camera;
  if (!cam || !mapSize) return null;
  const texel = (2 * radiusM) / mapSize;
  if (!(texel > 0)) return null;
  _snapV.set(tx, ty, tz).applyMatrix4(cam.matrixWorldInverse);
  _snapV.x = Math.round(_snapV.x / texel) * texel;
  _snapV.y = Math.round(_snapV.y / texel) * texel;
  _snapV.applyMatrix4(cam.matrixWorld);
  return _snapV;
}

/**
 * R24 C (ONE_SUN, recon L3 fix 4 / L8 fix c) — the hillshade's ELEVATION
 * weight. Esri imagery already carries its capture-date sun; a full-strength
 * second directional term at midday is a literal second sun and it is the
 * loudest half of the "game-y" read. So the live term is DEMOTED to dayK at
 * and above `dayDeg`, restored to 1.0 at and below `lowDeg` (dusk/night, where
 * the baked shading is wrong anyway and the live term is the only relief cue),
 * and smoothstepped between. Returns exactly 1 with the flag off — the R21
 * strength, unmoved.
 */
/**
 * R24 C (ONE_SUN) — THE moon blend weight, and the only copy of it.
 *
 * 0 in daylight, 1 in deep night, smoothstepped across
 * `ONE_SUN.moon.[fadeStartDeg, fadeFullDeg]` of TRUE solar elevation
 * (`runtime.sun.el` is clamped into the hillshade band and cannot express a
 * negative sun — the R19 lesson). TWO consumers read it: the per-frame key
 * light and the 60 s hillshade cadence. They must not keep two copies — a
 * hillshade that blended on a different curve than the key would put the
 * ground and the buildings on different lights for the whole crossing, which
 * is the R24 recon L3 defect in slow motion.
 */
function moonBlendK(elDeg) {
  const mo = ONE_SUN.moon;
  let k = (mo.fadeStartDeg - elDeg) / Math.max(1e-6, mo.fadeStartDeg - mo.fadeFullDeg);
  k = k < 0 ? 0 : k > 1 ? 1 : k;
  return k * k * (3 - 2 * k);
}

function hillElevWeight(elDeg) {
  if (!ONE_SUN.enabled) return 1;
  const h = ONE_SUN.hill;
  if (!Number.isFinite(elDeg)) return 1;
  if (elDeg <= h.lowDeg) return 1;
  if (elDeg >= h.dayDeg) return h.dayK;
  let t = (elDeg - h.lowDeg) / Math.max(1e-6, h.dayDeg - h.lowDeg);
  t = t * t * (3 - 2 * t);
  return 1 + (h.dayK - 1) * t;
}
const _spotPos = new Vector3();
const _warpPos = new Vector3();
// R24 (C MOTION-STATE): the AGL-divergence trace channel, read by
// scripts/r24-c-agl.js. Module scratch, mutated in place (the _atmoRim
// discipline — zero allocation in the frame loop), and published only while a
// probe has set `window.__flyMotionTrace`. The R23 `__flyStats.night`
// precedent: a read-only flat object of primitives is the whole diagnosis.
//
// EVERY write site carries `process.env.NODE_ENV === 'development'` — the
// eleven in the dev block at the foot of the frame callback, AND the two at the
// SAT_QUILT grade, which sit outside that block because the value they capture
// is scoped to the satellite branch. That is what makes "this costs nothing in
// production" a statement about the bundle rather than about the measurement:
// the constant folds and the branches are dropped. (R24 D's review caught the
// two grade writes running unguarded; C1 guarded them rather than softening
// this sentence — a comment that is true of eleven writes and not of two is
// how a hot path acquires cost nobody remembers agreeing to.)
const _motionTrace = {
  t: 0,
  x: 0,
  z: 0,
  y: 0,
  elevRaw: 0, // flight.groundElev — what safety reads
  elevVis: 0, // runtime.groundElevVis — what the visuals read
  aglRaw: 0,
  aglVis: 0,
  quilt: 0, // SAT_QUILT desat output (0 off-band / off-satellite)
  micro: 0, // HILLSHADE.micro strength
  camTileZ: 0, // which DEM zoom answered the ground raycast
};

// Round 13 Phase 1: satellite atmosphere (the rim triple). Precompute the
// SKY.altAtmo time-of-day keyframes as sRGB 0..1 triples once (SKY is a
// constant import); the -50 block interpolates them by runtime.sun.frac and
// cool-shifts toward the high-altitude blue by the smoothed eye-AGL term.
const _hex2rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const _ATMO_TOD = SKY.altAtmo.tod.map((k) => ({
  frac: k.frac,
  rim: _hex2rgb(k.rim),
  void: _hex2rgb(k.void),
}));
const _ATMO_HI_RIM = _hex2rgb(SKY.altAtmo.highAltRim);
const _ATMO_HI_VOID = _hex2rgb(SKY.altAtmo.highAltVoid);
// R24 D: the law's warm forward-lobe tint, parsed once (raw sRGB 0..1; the
// law's setter decodes it to linear alongside the rim).
const _ATMO_SUN_TINT = _hex2rgb(AERIAL_LAW.sunTint);
const _atmoRim = [0, 0, 0];
const _atmoVoid = [0, 0, 0];
// R25 W0: the C SKY / D GROUND per-frame context. Module scratch, filled IN
// PLACE (no per-frame allocation) and handed to lib/fly/r25-sky.js and
// lib/fly/r25-ground.js. Fields: style, tier, dt, scene, camera, gl, flight,
// sun (DirectionalLight), hemi (HemisphereLight), aerialFeed, eyeAgl,
// eyeAglVis, altT (satellite altitude ramp 0..1; 0 off-satellite).
const _r25Ctx = {
  style: null, tier: null, dt: 0, scene: null, camera: null, gl: null, flight: null,
  sun: null, hemi: null, aerialFeed: null, eyeAgl: 0, eyeAglVis: 0, altT: 0,
};
// Round 19 (B): the aerial-perspective feed, a module scratch object reused
// every frame (the _atmoRim discipline) — setAerial() copies out of it, so
// nothing here allocates in the frame loop.
const _aerialFeed = {
  strength: 0,
  startM: 0,
  endM: 0,
  heightFalloffM: 1,
  rim: [0, 0, 0],
  camPos: [0, 0, 0],
  camRight: [1, 0, 0],
  camUp: [0, 1, 0],
  camZ: [0, 0, 1],
  tanHalfFov: 0.5,
  bendCx: 0,
  bendCz: 0,
  bendK: 0,
  groundY: 0,
};

// Fill _atmoRim/_atmoVoid (sRGB 0..1) for the current sun fraction + smoothed
// altitude term. No allocation (writes the module scratch triples). dayness
// gates the cool-shift so night stays dark at altitude, not lifted to blue.
function computeSatAtmo(frac, altT) {
  const kf = _ATMO_TOD;
  let i = 0;
  while (i < kf.length - 1 && frac > kf[i + 1].frac) i++;
  const a = kf[i];
  const b = kf[Math.min(i + 1, kf.length - 1)];
  const span = b.frac - a.frac;
  const t = span > 1e-6 ? Math.min(1, Math.max(0, (frac - a.frac) / span)) : 0;
  const dayness = Math.min(1, Math.max(0, frac / SKY.altAtmo.daynessFrac));
  const shift = altT * dayness;
  for (let c = 0; c < 3; c++) {
    const rim = a.rim[c] + (b.rim[c] - a.rim[c]) * t;
    const vd = a.void[c] + (b.void[c] - a.void[c]) * t;
    _atmoRim[c] = rim + (_ATMO_HI_RIM[c] - rim) * shift;
    _atmoVoid[c] = vd + (_ATMO_HI_VOID[c] - vd) * shift;
  }
}

// Per-map-style scene mood (bg/fog/lights). hdriBg: use the HDRI as the
// visible sky; otherwise the flat background color IS the sky. Round 8
// (P4): lightDir is the per-style KEY-light direction — the directional
// light AND the shadow-follow rig read it, so toy gets its high-NW moon
// (long NE shadows) while satellite keeps the day sun.
const MOODS = {
  satellite: {
    bg: SKY.fogColor,
    fog: [SKY.fogColor, SKY.fogDensity],
    hdriBg: true,
    hemi: ['#cfe5ff', '#5a6b53', SKY.hemiIntensity],
    sunColor: '#ffffff',
    sunIntensity: SKY.sunIntensity,
    lightDir: SKY.sunDirection,
    env: SKY.envIntensity,
  },
  // (round 7: the 'night' mood was retired with the style — Neon is the
  // night look; NIGHT constants remain in fly-constants as documented dead
  // values in case a dark-raster style ever returns)
  toy: {
    bg: TOY.background,
    fog: [TOY.fogColor, TOY.fogDensity],
    hdriBg: false,
    hemi: [TOY.hemiSky, TOY.hemiGround, TOY.hemiIntensity],
    sunColor: TOY.sunColor,
    sunIntensity: TOY.sunIntensity,
    lightDir: TOY.moonDirection, // round 8: cool moonlight key
    env: TOY.envIntensity,
  },
};

/**
 * Round 19 (B) SAT_SHADOWS ground catcher — BUILT, SHIPS OFF.
 *
 * Satellite shadows land on content that RECEIVES them (building chunk meshes,
 * the veg instancer). The tiles deliberately never receive: they are a
 * gigantic, constantly-restreaming, DEM-displaced quadtree, and putting them in
 * the receive set is the classic route to shadow acne across the whole world.
 * The consequence is that a shadow cast onto open GROUND has nothing to land
 * on. This disc is the standard fix — a ShadowMaterial catcher that renders
 * ONLY where it is shadowed, polygon-offset under the terrain to stay out of
 * the z-fight.
 *
 * It ships `catcher.enabled:false` by Fable ruling on the plan §5 arithmetic:
 * Owens Valley's worst case is 261 draws against a gate of exactly 261, with no
 * headroom — and Owens is empty rural terrain with no casters at all, so the
 * disc would cost the round's tightest draw for a shadow that cannot exist
 * there. The user checkpoint row decides whether to opt in (at which point it
 * wants its own AGL/te-caster gate, not an unconditional mount).
 *
 * Uses applyBend (bend-only), the variant the cloud shadows use — the same
 * problem, a flat ground-anchored disc that must follow the mini-planet
 * curvature. Without it the 900 m rim floats ~4 m over the bent terrain.
 */
function SatShadowCatcher({ flight, origin, runtime, radiusM }) {
  const ref = useRef();
  const gateRef = useRef({ n: 0, on: false });
  const gl = useThree((s) => s.gl);
  const material = useMemo(() => {
    const m = new ShadowMaterial({
      opacity: SAT_SHADOWS.catcher.opacity,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      // Round 21 (C, P8): this canvas runs `reversedDepthBuffer: true` and
      // three r185 negates only the FACTOR when it is active, so the authored
      // (-1, -1) reached GL as (+1, -1) — the two terms pushing opposite ways.
      // Authoring the units with the opposite sign lands both positive, i.e.
      // both "toward the eye", which is what a catcher under terrain wants.
      // Same one-line fix as SatTintLayer's tint drape (see its offsetUnits).
      // R24 C (recon T11): the same rule, from the one implementation.
      polygonOffsetUnits: offsetUnits(gl, -1),
    });
    applyBend(m);
    return m;
  }, [gl]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    // Rebased, like every other object mounted outside worldRoot.
    m.position.set(
      flight.pos.x - origin.anchor.x,
      flight.groundElev,
      flight.pos.z - origin.anchor.z
    );
    // R24 C (SHADOW_CALM, recon L5) — THE ARM GATE, and why Owens is 0 BY
    // CONSTRUCTION rather than by measurement.
    //
    // R19 built this disc and shipped it off because an unconditional +1 draw
    // breaks the Owens ceiling, which has no headroom at 261. The gate is
    // therefore not "is it enabled" but "is there anything to catch": a
    // shadow catcher under empty terrain draws a transparent disc that
    // receives nothing. `engine.queryColumns` is the R18 collision index —
    // bucket lookups, no allocation beyond the result, and it answers with an
    // EMPTY ARRAY when nothing has streamed (its own docstring), which over
    // Owens Valley is every frame of every pose. So the draw is +1 in a city
    // and +0 over empty ground without anyone measuring anything.
    //
    // The AGL gate is the second half: at cruise the disc is a sub-pixel speck
    // under the aircraft and its shadows are invisible, so it is pure fill.
    // Cadence, not per-frame: the answer changes at streaming speed, not at
    // frame speed.
    if (SHADOW_CALM.enabled && !depthSubOn('catcher')) {
      const g = gateRef.current;
      if (g.n-- <= 0) {
        g.n = SHADOW_CALM.catcher.everyNFrames;
        const agl = flight.pos.y - flight.groundElev;
        let on = agl >= 0 && agl < SHADOW_CALM.catcher.aglM;
        if (on) {
          const q = runtime?.satBuildings?.queryColumns;
          on = q
            ? q.call(
                runtime.satBuildings,
                flight.pos.x,
                flight.pos.z,
                SHADOW_CALM.catcher.casterRangeM
              ).length > 0
            : false;
        }
        g.on = on;
      }
      if (m.visible !== g.on) m.visible = g.on;
    }
  }, -49);
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={material}>
      <circleGeometry args={[radiusM ?? SAT_SHADOWS.catcher.radiusM, 48]} />
    </mesh>
  );
}

/**
 * ROUND 22 (D "DEPTH") — the satellite depth rig: everything that decides
 * WHERE light lands, in one place, behind one flag.
 *
 * Mounted only inside `satShadowsOn` (satellite + high tier + SAT_SHADOWS on +
 * the R19 fleet pin un-set), so with the depth flags off this component is a
 * census that runs at 2 Hz and returns null — and with the R19 rig itself
 * pinned off fleet-wide it never mounts at all. Three jobs:
 *
 * (1) THE CATCHER GATE. The R19 header says the disc "wants its own AGL/caster
 *     gate, not an unconditional mount", and this is it. `maxAglM` because at
 *     cruise a 900 m disc subtends nothing and every shadow that would land on
 *     it is sub-pixel; `minCasters` because a catcher with nothing to catch is
 *     a pure draw. The census is deliberately made of the two EXACT sources
 *     rather than a scene-graph guess: the R18 building collision-column index
 *     (`runtime.satBuildings.queryColumns` — the same instrument PARCEL_HOMES
 *     anti-duplication uses) and a visibility-correct walk for instanced
 *     content. Both counts are published so the Owens arithmetic is a MEASURED
 *     number rather than an assumption.
 *
 * (2) THE NEAR RECEIVE SET. R13 refused terrain receivers on two grounds and
 *     only one is still true. "A recompile on the hot tile path" is DEAD:
 *     three r185 carries `receiveShadow` as a uniform (lights_pars_begin
 *     `uniform bool receiveShadow`; WebGLRenderer sets it per object at :2687),
 *     so a flip costs one uniform write and no program. Fill rate is the real
 *     cost and the only judge — hence LEAF tiles only (a subdivided parent
 *     draws nothing), inside the 1500 m ortho radius only (outside it the
 *     shadow map has no data to sample anyway), hard-capped at `maxTiles`, and
 *     graded by gpuFrameMs A/B rather than by any draw gate, which cannot see
 *     fill rate at all. Roads stay OUT on purpose: additive, depthWrite:false
 *     material cannot meaningfully receive.
 *
 * (3) THE CASTER FLIPS. C CLUTTER ships every car/pole/tree `castShadow:false`
 *     and D owns the flip with per-kind gpuFrameMs. The seam is a MARKER, not
 *     an import — any Object3D with `userData.r22Caster = 'trees' | 'carsParked'
 *     | 'carsMoving' | 'poles'` is enlisted when that kind's flag is on — so
 *     this works against C's merged meshes at W2 and against the stand-in
 *     casters (`__flyCasterStandIn`) that produced the W1 numbers, with no
 *     edit to either side.
 *
 * Everything it touches is restored on unmount: a receive flag left behind on a
 * tile that outlives the rig would be an invisible, permanent fill-rate tax.
 */
const _rigV = /* @__PURE__ */ new Vector3();
const _swept = { tiles: 0, leaves: 0 };

/**
 * ROUND 22 (D, W3 FIX) — how a terrain tile is actually made to receive.
 *
 * `model.receiveShadow = true` DOES NOT STICK, and nothing reports that it
 * failed. three-tile's `Tile._update()` calls `_updateShadow()` on every tile
 * on every frame (vendor index.js:233 and :237), and that is
 * `this.model?.syncShadow(this._root)` — which copies castShadow/receiveShadow
 * from the ROOT tile onto the model. `TileMap.update()` in turn re-stamps the
 * root from `map.castShadow` / `map.receiveShadow` (:1882), and the map's own
 * flags are false. So the library re-asserts "no tile receives" every frame,
 * after every useFrame callback has run. Measured directly: written true, read
 * back true, false again 1.5 s later with the object still attached to the
 * tree — which is exactly the shape verify-depth2 (3) reported as "0 of 167".
 *
 * The library-sanctioned lever is `map.receiveShadow = true`, but that is the
 * WHOLE quadtree — the fill-rate cost R13 rejected, and the opposite of a near
 * ring. So instead of fighting `syncShadow`, an enlisted model gets its OWN
 * `syncShadow`: the root still drives castShadow (the library keeps its
 * contract), and the receive flag survives because this tile is in the near
 * set. Reversible by `delete` — the prototype method comes back — and no
 * vendored file is touched, which matters because lib/fly/vendor/** is A's.
 */
function _receiveSync(root) {
  this.castShadow = root.castShadow;
  this.receiveShadow = true;
}
function _enlistReceiver(o) {
  o.syncShadow = _receiveSync;
  o.receiveShadow = true;
}
function _delistReceiver(o) {
  delete o.syncShadow; // back to the class method
  o.receiveShadow = false;
}

function countCastersNear(root, px, pz, radiusM) {
  // Manual recursion, NOT Object3D.traverse: traverse does not stop at an
  // invisible parent (the R19 §5 postmortem lesson — it indicted actors that
  // had already been parked), and a census that counts hidden casters would
  // mount the disc over an empty world.
  let instanced = 0;
  let meshes = 0;
  const r2 = radiusM * radiusM;
  const walk = (o) => {
    if (!o.visible) return;
    if (o.castShadow && (o.isMesh || o.isInstancedMesh)) {
      if (o.isInstancedMesh) {
        // A pooled instancer's own transform sits at the pool origin and its
        // bounding sphere is a hand-set unit sphere (SatVegLayer), so a
        // distance test on it is meaningless. `count > 0` is the honest signal:
        // these pools are placed around the player by construction.
        if (o.count > 0) instanced++;
      } else {
        _rigV.setFromMatrixPosition(o.matrixWorld);
        const dx = _rigV.x - px;
        const dz = _rigV.z - pz;
        // Chunk meshes are ~1 km across and anchored at a corner, so the
        // geometry's own bounding sphere is added when it exists.
        const br = o.geometry?.boundingSphere?.radius ?? 0;
        const reach = radiusM + br;
        if (dx * dx + dz * dz <= (br > 0 ? reach * reach : r2)) meshes++;
      }
    }
    const kids = o.children;
    for (let i = 0; i < kids.length; i++) walk(kids[i]);
  };
  walk(root);
  return { instanced, meshes };
}

function SatDepthRig({ runtime, flight, origin, engine, scene }) {
  const { camera, gl } = useThree();
  const [armed, setArmed] = useState(false);
  const stateRef = useRef({
    // Seeded LARGE-but-finite, deliberately: `-Infinity + delta` is still
    // -Infinity, so the accumulator would never reach the poll interval and
    // both sweeps would be dead for the life of the session. A big finite
    // number fires both on the very first frame instead.
    t: 1e6,
    sweepT: 1e6,
    receivers: new Set(),
    casters: new Set(),
    buildings: 0,
    instanced: 0,
    meshes: 0,
    coverage: createShadowCoverageState(),
  });

  // Charter rule 4's second dev handle (the first is __flyN8AO in Effects.jsx).
  // `set(bool)` drives the SAME master arm the AO handle drives, so an A/B leg
  // never has to know which of the four sub-features it is toggling; `get()`
  // returns the live census, which is what makes "the catcher mounted because
  // N casters were in the frustum" an assertion rather than a claim.
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return;
    window.__flyCatcher = {
      set: (v) => {
        if (v == null) delete window.__flyDepthArm;
        else window.__flyDepthArm = v ? 1 : 0;
      },
      sub: (o) => {
        window.__flyDepthSub = o ?? undefined;
      },
      get: () => ({
        catcher: !!stateRef.current.__armed,
        casters: {
          buildings: stateRef.current.buildings,
          instanced: stateRef.current.instanced,
          meshes: stateRef.current.meshes,
        },
        receivers: stateRef.current.receivers.size,
        casterFlips: stateRef.current.casters.size,
      }),
    };
    return () => {
      if (window.__flyCatcher) delete window.__flyCatcher;
    };
  }, []);

  // Restore every flag this rig set, on unmount. A leaked receiveShadow=true on
  // a tile that survives into a non-shadow frame is an invisible fill cost with
  // no owner.
  useEffect(() => {
    const st = stateRef.current;
    return () => {
      for (const o of st.receivers) _delistReceiver(o);
      releaseGroundShadowCoverage(runtime, st.coverage.census);
      st.receivers.clear();
      for (const o of st.casters) o.castShadow = false;
      st.casters.clear();
    };
  }, []);

  useFrame((_, delta) => {
    const st = stateRef.current;
    st.t += delta;
    st.sweepT += delta;
    const on = depthPassOn();
    const px = flight.pos.x - origin.anchor.x;
    const pz = flight.pos.z - origin.anchor.z;

    // ---- (1) catcher census, at pollHz -----------------------------------
    const C = DEPTH_PASS.catcher;
    const pollDt = 1 / Math.max(0.5, C.pollHz ?? 2);
    if (st.t >= pollDt) {
      st.t = 0;
      let want = false;
      if (depthSubOn('catcher')) {
        const agl = Number.isFinite(flight.agl) ? flight.agl : Infinity;
        if (agl <= C.maxAglM) {
          // EXACT for buildings: the R18 per-building collision column index,
          // queried at the ortho frustum radius. Absent (no building layer, or
          // a scene with none) it returns undefined and contributes 0.
          const cols =
            runtime.satBuildings?.queryColumns?.(
              flight.pos.x,
              flight.pos.z,
              SAT_SHADOWS.orthoRadiusM
            ) ?? null;
          st.buildings = cols?.length ?? 0;
          const walked = countCastersNear(scene, px, pz, SAT_SHADOWS.orthoRadiusM);
          st.instanced = walked.instanced;
          st.meshes = walked.meshes;
          want =
            st.buildings + st.instanced + st.meshes >= (C.minCasters ?? 1);
        } else {
          st.buildings = st.instanced = st.meshes = 0;
        }
      } else {
        st.buildings = st.instanced = st.meshes = 0;
      }
      st.__armed = want;
      if (want !== armed) setArmed(want);
      if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
        (window.__flyStats ??= {}).depthRig = {
          catcher: want,
          agl: Math.round(flight.agl ?? -1),
          casters: {
            buildings: st.buildings,
            instanced: st.instanced,
            meshes: st.meshes,
          },
          receivers: st.receivers.size,
          casterFlips: st.casters.size,
          sweep: {
            walked: st.walked ?? null,
            leaves: st.leaves ?? null,
            near: st.leavesNear ?? null,
            // Do the flags SURVIVE? A count of the enlisted objects that still
            // read receiveShadow true and still have a parent — the difference
            // between "the sweep selected 22" and "22 tiles are receiving".
            live: (() => {
              let n = 0;
              let orphan = 0;
              for (const o of st.receivers) {
                if (o.receiveShadow === true) n++;
                if (!o.parent) orphan++;
              }
              return { flagged: n, orphaned: orphan, size: st.receivers.size };
            })(),
          },
        };
      }
    }

    // ---- (2) near receive set + (3) caster flips, at nearReceive.pollHz ---
    const NR = DEPTH_PASS.nearReceive;
    const sweepDt = 1 / Math.max(0.5, NR.pollHz ?? 6);
    if (st.sweepT < sweepDt) return;
    st.sweepT = 0;

    const receiveOn = depthSubOn('nearReceive');
    const next = receiveOn ? new Set() : null;
    if (receiveOn) {
      // Spend the existing receiver cap on visible foreground, not whichever
      // quadtree quadrant happens to be traversed first.
      const coverage = selectShadowReceivers(st.coverage, engine?.object, {
        camera, focusX: runtime.shadowFocus?.x ?? px, focusZ: runtime.shadowFocus?.z ?? pz,
        radiusM: runtime.shadowRadiusM ?? SAT_SHADOWS.orthoRadiusM,
        padM: NR.padM ?? 0, maxTiles: NR.maxTiles ?? 48,
        bend: getBend(), reversedDepth: !!gl.capabilities.reversedDepthBuffer,
      });
      for (const model of coverage.selected) next.add(model);
      _swept.tiles = st.walked = coverage.census.walked;
      _swept.leaves = st.leaves = coverage.census.leaves;
      st.leavesNear = coverage.census.eligible;
      publishGroundShadowCoverage(runtime, coverage.census);

      // The parcel component owns its matching instanced depth material and
      // caster lifecycle. This rig still owns the receiver flag.
      if (NR.parcelHomes) {
        const walkParcel = (o) => {
          if (!o.visible) return;
          if (o.isInstancedMesh && o.userData.__parcelInit === true && o.count > 0) {
            next.add(o);
          }
          const kids = o.children;
          for (let i = 0; i < kids.length; i++) walkParcel(kids[i]);
        };
        walkParcel(scene);
      }
    }

    // Diff, so a steady pose costs zero writes.
    const prev = st.receivers;
    if (next) {
      for (const o of prev) if (!next.has(o)) _delistReceiver(o);
      for (const o of next) if (!prev.has(o)) _enlistReceiver(o);
      st.receivers = next;
    } else {
      // Disarmed: zero the telemetry too, or the last armed sweep's counts sit
      // in __flyStats forever and read as "48 tiles enlisted" on a leg where
      // nothing is enlisted at all.
      _swept.tiles = 0;
      _swept.leaves = 0;
      st.walked = 0;
      st.leaves = 0;
      st.leavesNear = 0;
      publishGroundShadowCoverage(runtime, null);
      if (prev.size) {
        for (const o of prev) _delistReceiver(o);
        prev.clear();
      }
    }

    // ---- (3) caster flips ------------------------------------------------
    const nextC = new Set();
    if (on) {
      const walkCast = (o) => {
        if (!o.visible) return;
        const kind = o.userData?.r22Caster;
        if (kind && depthCasterOn(kind)) nextC.add(o);
        const kids = o.children;
        for (let i = 0; i < kids.length; i++) walkCast(kids[i]);
      };
      walkCast(scene);
    }
    const prevC = st.casters;
    for (const o of prevC) if (!nextC.has(o)) o.castShadow = false;
    for (const o of nextC) if (!prevC.has(o)) o.castShadow = true;
    st.casters = nextC;
  }, -48); // after the catcher's own -49 pose write, before the composer

  // The legacy path stays reachable: with DEPTH_PASS off, the disc mounts iff
  // SAT_SHADOWS.catcher.enabled — exactly the R19 contract, byte-for-byte.
  const legacy = !depthPassOn() && (SAT_SHADOWS.catcher.enabled || SHADOW_CALM.enabled);
  return (
    <>
      {(armed || legacy) && <SatShadowCatcher flight={flight} origin={origin} runtime={runtime} />}
      {process.env.NODE_ENV === 'development' && (
        <StandInCasters flight={flight} origin={origin} />
      )}
    </>
  );
}

/**
 * ROUND 22 (D "DEPTH") — dev-only stand-in casters for the W1 caster-flip
 * measurement.
 *
 * C CLUTTER's cars/poles/trees do not exist in this worktree yet (plan §3
 * merges D LAST, after C, precisely so the shadow arithmetic is measured
 * against the real world). But the flip's COST is a property of the shadow map
 * — N extra small casters re-rendered into a 2048² depth target — not of what
 * the casters look like, so a pool of unit boxes carrying the same
 * `userData.r22Caster` marker C's meshes will carry produces a W1 gpuFrameMs
 * number that W2 only has to re-confirm against real geometry.
 *
 * Renders NOTHING until `window.__flyCasterStandIn(kind, n)` is called, costs
 * one draw when it does, and never exists in a production build.
 */
function StandInCasters({ flight, origin }) {
  const ref = useRef();
  const cfgRef = useRef({ kind: null, n: 0, epoch: 0 });
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.__flyCasterStandIn = (kind, n = 0) => {
      cfgRef.current = { kind, n: Math.max(0, Math.min(2000, n | 0)), epoch: epoch + 1 };
      setEpoch((e) => e + 1);
      return cfgRef.current;
    };
    return () => {
      if (window.__flyCasterStandIn) delete window.__flyCasterStandIn;
    };
  }, [epoch]);
  useFrame(() => {
    const m = ref.current;
    const cfg = cfgRef.current;
    if (!m) return;
    if (!cfg.kind || cfg.n <= 0) {
      m.count = 0;
      m.visible = false;
      return;
    }
    m.userData.r22Caster = cfg.kind; // the same marker contract C's meshes use
    m.visible = true;
    m.count = cfg.n;
    // Deterministic ring inside the ortho frustum: a fixed lattice keyed off the
    // instance index, re-anchored to the player each frame. Frozen under a
    // pinned clock by construction (no time term at all).
    const px = flight.pos.x - origin.anchor.x;
    const pz = flight.pos.z - origin.anchor.z;
    const gy = flight.groundElev;
    for (let i = 0; i < cfg.n; i++) {
      const a = i * 2.399963;
      const r = SAT_SHADOWS.orthoRadiusM * 0.9 * Math.sqrt((i + 0.5) / cfg.n);
      _standIn.position.set(px + Math.cos(a) * r, gy + 1.5, pz + Math.sin(a) * r);
      _standIn.updateMatrix();
      m.setMatrixAt(i, _standIn.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, -48);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 2000]} frustumCulled={false}>
      <boxGeometry args={[4, 3, 2]} />
      <meshLambertMaterial color="#8a8f98" />
    </instancedMesh>
  );
}

const _standIn = /* @__PURE__ */ new Object3D();

/**
 * The Fly-mode scene graph + frame loop. Order per frame (useFrame
 * priorities): input/flight/ground/rebase (-50) → chase camera (-50, same
 * pass) → player-plane pose (-30) → contrail emitter (-20) → three-tile LOD
 * (renderer-driven) → render. Per-frame state lives in plain objects on
 * `runtime`; zustand is only touched on discrete transitions.
 *
 * FLOATING ORIGIN: flight, camera logic and every TerrainEngine call speak
 * ABSOLUTE Web-Mercator world units (|pos| ~1e7 at NYC). For rendering, the
 * TileMap + player live inside `worldRoot`, positioned at -anchor, so every
 * mesh matrixWorld the GPU sees stays small (float64 CPU composition cancels
 * the large translations exactly). The camera is NOT in worldRoot: it holds
 * rebased coordinates, and the frame loop shifts it to absolute around the
 * ChaseCamera update. The anchor follows the plane in ~10km steps (X/Z only —
 * world Y is true altitude in both frames).
 */
export function FlyScene({ runtime }) {
  const airportContentEpoch=useFlyStore(s=>s.airportContentEpoch);
  const spawn = useFlyStore((s) => s.spawn);
  const mapStyle = useFlyStore((s) => s.mapStyle);
  const qualityTier = useFlyStore((s) => s.qualityTier);
  const visualsProfile = useFlyStore((s) => s.visuals);
  const cinemaActive=cinemaOn({mapStyle,visuals:visualsProfile});
  const renderDpr = useThree((s) => s.viewport.dpr);
  const effectsTier = mapStyle === 'satellite' && satelliteVisualsOn()
    ? satelliteEffectTier(qualityTier, renderDpr) : qualityTier;
  const mood = MOODS[mapStyle] ?? MOODS.satellite;
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene); // round 13: live satellite fog color/density
  const sunRef = useRef();
  const hemiRef = useRef();
  // The ground rig adjusts this existing shadow camera, never the sky's light.
  useEffect(() => attachGroundShadowLight(runtime, sunRef.current), [runtime]);
  const satAltTRef = useRef(null); // round 13: smoothed satellite altitude term
  const sunTarget = useMemo(() => new Object3D(), []);
  const warpEpochForSun = useFlyStore((s) => s.warpEpoch); // re-aim the day-cycle on warps
  const adventureEnvironmentEpoch = useFlyStore((s) => s.adventureEnvironmentEpoch);
  // Round 13 Phase 1: satellite time-of-day HDRI bucket. Discrete React state
  // that changes only on a sun-frac bucket crossing (a PMREM re-bake); toy
  // ignores it and stays on the certified noon HDRI.
  const [hdriBucket, setHdriBucket] = useState('day');
  // Round 19 (Fable W1 integration, D GOLDENHOUR handoff — v2 after D's
  // collateral catch): the key/hemi COLOR mix, dusk-aware. The legacy
  // hdriBucket above stays byte-untouched (it still feeds SatEnvironment's
  // flag-off path and __flyStats.hdriBucket) — but between el −8° and the
  // legacy nightFrac the legacy rule says 'night' while the R19 sky is dusk,
  // so the ground read moonlit-blue under a warm horizon. v1 snapped to the
  // DOMINANT endpoint of the resolved phase, which stepped the key to full
  // white at s > 0.5 — noon lighting an hour before a July sunset, the exact
  // discontinuity the HDRI cross-blend exists to remove (caught by
  // verify-dusk's golden-band gate). v2 carries the whole {a, b, s} mix and
  // the color effect LERPS between the endpoint bucket colors by s,
  // mirroring the HDRI blend. With SKY_DUSK off, skyDuskOn() is false and
  // the mix is {legacy, legacy, 0} every pick ⇒ set(keyColor[legacy])
  // exactly ⇒ R18 behavior byte-for-byte.
  const [keyMix, setKeyMix] = useState({ a: 'day', b: 'day', s: 0 });

  // Round 19 (B) SAT_SHADOWS: the fleet pin, resolved ONCE pre-mount from
  // window (scripts/_boot.js writes it in an addInitScript) and thereafter
  // flippable only through the dev handle below. It has to be React state and
  // not a live per-frame read because `castShadow` is a JSX prop: turning the
  // shadow map on and off allocates/frees a 2048² depth target and changes the
  // draw count, so it must be a discrete transition, never a per-frame decision
  // (the __flySetTone precedent).
  const [satShadowPin, setSatShadowPin] = useState(
    () => typeof window === 'undefined' || window.__flySatShadowOverride !== 0
  );
  const satShadowsOn =
    mapStyle === 'satellite' &&
    SAT_SHADOWS.enabled &&
    (effectsTier === 'high' || immersiveOn('lighting')) &&
    satShadowPin;
  // Render-time mirror so the frame loop reads this frame's value with no
  // stale-closure window (the pattern styleRef uses).
  const satShadowRef = useRef(false);
  satShadowRef.current = satShadowsOn;
  // The directional light is SHARED by both styles, so its shadow-camera props
  // switch with the rig that owns it. Every value in the false branch is the
  // pre-R19 literal verbatim: with SAT_SHADOWS.enabled false, or on toy, or on
  // any tier but high, this object is byte-for-byte the R18 rig.
  const shadowRig = satShadowsOn
    ? {
        mapSize: immersiveOn('lighting') ? immersiveProfile(effectsTier).shadowSize : SAT_SHADOWS.mapSize,
        radiusM: SAT_SHADOWS.orthoRadiusM,
        farM: SAT_SHADOWS.farM,
        bias: SAT_SHADOWS.bias,
        // R24 C (SHADOW_CALM): the peter-panning offset comes down once the
        // reversed-depth bias SIGN is right (lib/fly/shadow-kernel.js) — the
        // 2 m / 4 m values were buying cover for a bias pushing the wrong way.
        normalBias:
          SHADOW_CALM.enabled && SHADOW_CALM.biasSignFix
            ? SHADOW_CALM.satNormalBias
            : SAT_SHADOWS.normalBias,
      }
    : {
        mapSize: TOY.shadowMapSize[qualityTier] ?? TOY.shadowMapSize.medium,
        radiusM: TOY.shadowRadiusM,
        farM: 8000,
        bias: -0.0002,
        normalBias:
          SHADOW_CALM.enabled && SHADOW_CALM.biasSignFix ? SHADOW_CALM.toyNormalBias : 4,
      };
  // Render-time mirror so the -50 frame loop can read this frame's rig without
  // a stale closure (the satShadowRef pattern, three lines above).
  const shadowRigRef = useRef(shadowRig);
  shadowRigRef.current = shadowRig;
  const shadowFocusRef = useRef({ dx: 0, dz: 0, epoch: null, desired: { dx: 0, dz: 0 } });
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return;
    // verify-aerial's A/B leg: the ONE harness that un-pins the shadows.
    window.__flySatShadow = {
      set: (v) => setSatShadowPin(!!v),
      get: () => satShadowRef.current,
    };
    return () => {
      if (window.__flySatShadow) delete window.__flySatShadow;
    };
  }, []);

  // Built once with the style active at mount; later changes hot-swap via
  // engine.setImagery below (styleRef starts in sync with this).
  // Round 19 (B): the tier is read imperatively at the same beat as the style.
  // resolveInitialSettings() has already run pre-mount, so this is the player's
  // FINAL tier — which is what decides the imagery zoom ceiling (z17 high) and
  // the anisotropy default (8 high). Both are deliberately fixed for the life
  // of the engine: a mid-flight PerformanceMonitor step must not re-create the
  // imagery source and re-stream the whole field (the R11 "new textures only"
  // precedent — the field converges as tiles stream, with no degrade hitch).
  const engine = useMemo(() => {
    const s = useFlyStore.getState();
    return new TerrainEngine(createTerrainSources(s.mapStyle, s.qualityTier));
  }, []);
  // Round 17 hangar: which airframe the player flies. `aircraft` is the frozen
  // resolveAircraft() config (flight envelope + fx + the GLB entry); the store
  // value is discrete, so this memo changes only on a hangar pick.
  const aircraftId = useFlyStore((s) => s.aircraftId);
  const aircraft = useMemo(() => resolveAircraft(aircraftId), [aircraftId]);
  const pilotAvailable = hasPilotSeat({ aircraftId });
  const draftCockpit = useFlyStore(s => s.screen==='hangar' ? s.hangarCockpitId : null);
  const pilotExterior = useRef(null);
  const pilot = useMemo(() => (runtime.pilot = new PilotCamera(aircraftId)), [runtime, aircraftId]);
  // Built ONCE with the pick that was resolved pre-mount (FlyMode resolves the
  // saved aircraft before the canvas exists, exactly like the map style/tier).
  const flight = useMemo(
    () => new FlightModel(resolveAircraft(useFlyStore.getState().aircraftId).cfg),
    []
  );
  const input = useMemo(() => new InputController(), []);
  const operations = useMemo(() => new FlightOperations(), []);
  // GATE TO GATE: named reasons that freeze the sim without a menu (lib/fly/sim-hold.js).
  const simHold = useMemo(() => (runtime.simHold ??= createSimHold()), [runtime]);
  const chase = useMemo(() => new ChaseCamera(), []);
  const cameraTransition = useMemo(()=>new CameraTransition(),[]);
  const reduceCameraMotion = useMemo(()=>typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches,[]);
  const cinema = useMemo(() => new CinemaCamera(), []);
  const photo = useMemo(() => new PhotoCamera(), []); // round 17: photo mode
  const traffic = useMemo(() => new TrafficEngine(), []);
  const targeting = useMemo(() => new Targeting(), []);
  const autopilot = useMemo(() => new Autopilot(), []);
  const origin = useMemo(() => ({ anchor: new Vector3(), epoch: 0 }), []);
  // Round 18 (A5 GRAVITY). The detector is a plain object built once; the
  // sequence is a REF, deliberately not a store phase — a crash must not make
  // pause/photo/atlas reachable, and it must not survive into the next frame's
  // React work. `state` is 'idle' | 'tumbling' | 'recovering'.
  const crashSys = useMemo(() => new CrashSystem(), []);
  const contactBuildings = useMemo(() => nearbyBuildingSurfaces(runtime), [runtime]);
  const sampleContactGround = useCallback((x, z) => {
    const geo = engine.worldToGeo(_warpPos.set(x, 0, z));
    return engine.getElevationAt(geo.x, geo.y);
  }, [engine]);
  const crashRef = useRef({ state: 'idle', t: 0, kind: null, track: null });
  // The boost METER. Plain object, published straight onto runtime.boost —
  // A4's BoostBar reads {frac, armed} at HUD cadence. Never store, never state.
  const boostRef = useRef({ frac: 1, armed: true });

  // Round 17: a mid-session hangar pick swaps the flight ENVELOPE in place —
  // position/heading/pitch/bank are kept (you change aircraft, you do not
  // respawn) and the speed eases to the new preset through the normal accel
  // path. On first mount this re-applies the cfg the model was built with, so
  // the no-pick default stays value-identical.
  useEffect(() => {
    input.consumePress('x');
    flight.setConfig(aircraft.cfg);
  }, [flight, aircraft, input]);
  // Stable dev-stats payload for scripts/verify-hangar.js (built per pick, not
  // per frame — the stats block below only assigns the reference).
  const aircraftStat = useMemo(
    () => ({
      id: aircraft.id,
      url: aircraft.entry.url,
      boost: aircraft.cfg.speeds.boost,
      // What is actually MOUNTED below — these two flags ARE the mount
      // conditions for <Afterburner> and <Contrail>, so the harness can gate
      // "the glider has no burner and no trail" without a scene walk.
      afterburner: !!aircraft.afterburner?.enabled,
      contrailEmitters: aircraft.contrail.enabled ? (aircraft.contrail.twin ? 2 : 1) : 0,
    }),
    [aircraft]
  );

  const worldRoot = useRef();

  // R24 A: both resolved ONCE at mount — the pins are set before Fly mode
  // mounts and never move mid-session, so nothing re-reads a global per frame.
  const hudFramePriority = useMemo(() => {
    const c = pinned(HUD_SYNC, '__flyHudSyncOverride');
    return !!(c.enabled && c.framePriority);
  }, []);
  const rebaseCalm = useMemo(() => pinned(REBASE_CALM, '__flyRebaseCalmOverride'), []);

  // R24 A (FRAME_STEP): the accumulator and the interpolated-pose scratch.
  // Created once; null when the flag is off, which is what the -50 block
  // branches on, so flag-off is the R21 call site verbatim.
  const frameStep = useMemo(() => {
    const cfg = pinned(FRAME_STEP, '__flyFrameStepOverride');
    return cfg.enabled ? createFrameStep(cfg) : null;
  }, []);
  const prevPose = useMemo(() => ({ x: 0, y: 0, z: 0 }), []);
  const prevAtt = useMemo(() => ({ heading: 0, pitch: 0, bank: 0 }), []);
  const renderPose = useMemo(() => ({ x: 0, y: 0, z: 0 }), []);
  const renderAtt = useMemo(() => ({ heading: 0, pitch: 0, bank: 0 }), []);
  const publishRenderPose = useCallback(
    (alpha) => {
      lerpPose(renderPose, prevPose, flight.pos, alpha);
      renderAtt.heading = lerpAngle(prevAtt.heading, flight.heading, alpha);
      renderAtt.pitch = lerpAngle(prevAtt.pitch, flight.pitch, alpha);
      renderAtt.bank = lerpAngle(prevAtt.bank, flight.bank, alpha);
      // NEW fields, never a mutation of the sim state. A consumer that has not
      // opted in keeps reading `flight.pos` and is bit-identical.
      flight.renderPos = renderPose;
      flight.renderAtt = renderAtt;
      flight.renderAlpha = alpha;
    },
    [flight, prevAtt, prevPose, renderAtt, renderPose]
  );

  const rebase = useCallback(
    (x, z) => {
      const root = worldRoot.current;
      if (!root) return;
      // R24 A (REBASE_CALM, recon T12): quantise the anchor to a multiple of
      // the micro-detail noise cell. The low-AGL grain is hashed on REBASED
      // world metres (world-bend.js `vWorldXZ = modelMatrix * position`, and
      // modelMatrix carries −anchor), so an ARBITRARY anchor shifts every
      // fragment's noise input and the whole near-field grain re-phases in one
      // frame — every 10 km of travel, most visible exactly where the grain is
      // active. Snapping to 704 m (5.5 m × 128) keeps the field continuous
      // with no shader change and no new uniform. The anchor may then sit up
      // to 704 m from the aircraft rather than on it, which nothing minds:
      // every consumer does `_anchor` arithmetic, none reads it as the
      // player's position.
      if (rebaseCalm.enabled && rebaseCalm.quantM > 0) {
        const q = rebaseCalm.quantM;
        x = Math.round(x / q) * q;
        z = Math.round(z / q) * q;
        if (x === origin.anchor.x && z === origin.anchor.z) return;
      }
      // The camera lives in the rebased frame: shift it by the anchor delta
      // so its ABSOLUTE position is unchanged across the rebase.
      camera.position.x += origin.anchor.x - x;
      camera.position.z += origin.anchor.z - z;
      origin.anchor.set(x, 0, z);
      engine.setAnchor(origin.anchor);
      root.position.set(-x, 0, -z);
      if (rebaseCalm.enabled) {
        // R24 A (recon FL-09): `updateMatrixWorld(true)` re-derives the matrix
        // of EVERY tile mesh and chunk under worldRoot, in the same frame the
        // renderer is about to do it anyway. It exists so same-frame engine
        // conversions see the new anchor — but the engine's conversions are
        // `_anchor` arithmetic (terrain-engine.js), not matrixWorld. What DOES
        // read matrixWorld the same frame is the tile raycast behind
        // getElevationAt, so the tile map subtree is updated and nothing else.
        // Refresh the parent world transform before the terrain subtree reads
        // it for same-frame raycasts and camera-ranked shadow receivers.
        root.updateWorldMatrix(true, false);
        engine.object?.updateMatrixWorld?.(true);
      } else {
        root.updateMatrixWorld(true);
      }
      origin.epoch += 1;
      // R24 A (recon FL-09): `bumpRebaseEpoch()` wakes every zustand selector
      // in the tree on a store field with ZERO consumers — grep `rebaseEpoch`
      // outside the store at 3592656 and there are none. Every layer that has
      // to re-place on a rebase already compares `origin.anchor` itself
      // (TownGlow, SatCityGlow, LandmarkMonuments).
      if (!rebaseCalm.enabled) useFlyStore.getState().bumpRebaseEpoch();
    },
    [camera, engine, origin, rebaseCalm]
  );

  // Publish engine handles for the DOM HUD (reads at 10Hz) and later phases.
  useEffect(() => {
    runtime.engine = engine;
    // R22 W2 (Fable arbitration, A's request #6): let the engine publish
    // runtime.terraStats directly — production has no __fly dev handle, and
    // consumers read `runtime.terraStats ?? runtime.engine?.terraStats`.
    // Optional-call no-op when TERRA families are off (idempotent).
    engine.attachRuntime?.(runtime);
    runtime.flight = flight;
    runtime.input = input;
    runtime.origin = origin;
    runtime.traffic = traffic;
    runtime.targeting = targeting;
    runtime.autopilot = autopilot;
    runtime.camera = camera;
    runtime.chaseRig = chase; // round 7: harnesses read _look/_freeAmt
    runtime.photoRig = photo; // round 17: verify-photo reads _look/_dist
    runtime.crashSys = crashSys; // round 18: verify-crash reads .armed/.armT
    runtime.crash = crashRef.current; // ...and the live sequence state
    // Grounded-aircraft pin: quality-gated (a coarse fallback DEM tile
    // "answers" with plateau garbage — planes got pinned mid-air forever),
    // and in toy style pinned to the DRAWN ground (exaggerated + lifted),
    // not the true DEM, so wheels meet the drawn runway. Returning null
    // makes the engine retry on the next fix instead of caching garbage.
    traffic.setElevationSampler((lon, lat) => {
      const s = engine.getGroundAt(lon, lat);
      if (!s || s.tileZ < 11) return null;
      return useFlyStore.getState().mapStyle === 'toy'
        ? s.elev * TOY_WORLD.terrainExaggeration + TOY_WORLD.groundLift
        : s.elev;
    });
    // Round 8.5 (H1): AIRBORNE traffic renders in the DRAWN frame too. Toy
    // draws terrain at elev×exaggeration+groundLift while planes fly TRUE
    // altitude — over relief they read up to 0.7×elev too low against the
    // drawn ground. This sampler returns the lift (drawnGround − trueGround)
    // under a track; the engine adds it (smoothed) to track.ryd, the render
    // Y all visual consumers read. Satellite returns 0 → byte-identical
    // path. Same tileZ quality gate as the pin sampler above (a coarse
    // fallback DEM tile answers with plateau garbage); null = retry later,
    // the track keeps its last lift meanwhile.
    traffic.setRenderLiftSampler((lon, lat) => {
      if (
        !TOY_WORLD.airFrameFollowsDrawnGround ||
        useFlyStore.getState().mapStyle !== 'toy'
      ) {
        return 0;
      }
      const s = engine.getGroundAt(lon, lat);
      if (!s || s.tileZ < 11) return null;
      return s.elev * (TOY_WORLD.terrainExaggeration - 1) + TOY_WORLD.groundLift;
    });

    // Warp: hard-teleport the player behind a live track, matching its
    // heading and roughly its speed. Rebase + camera snap land the cut
    // clean; the WarpFlash overlay masks the tile stream-in beat.
    runtime.warpTo = (hex, { behindM = WARP.behindM, aboveM = WARP.aboveM, asideM = 0, padMps = WARP.speedPadMps, kind } = {}) => {
      if (flight.operations?.grounded || menuOpen(useFlyStore.getState())) return false;
      const track = traffic.tracks.get(hex);
      // Round 8.5 (§B): no hard fix1 gate — the position warp only needs
      // rx/ry/rz; fix1 merely fed the arrival speed (cruise fallback below).
      // A fixless track hasn't run the engine update, so yaw/ryd may be
      // unset — default to north / true altitude.
      if (!track) return false;
      const yaw = Number.isFinite(track.yaw) ? track.yaw : 0;
      const geoT = engine.worldToGeo(_warpPos.set(track.rx, track.ry, track.rz));
      const k = mercatorScale(geoT.y);
      autopilot.disengage();
      flight.pos.set(
        track.rx - (Math.sin(yaw) * behindM - Math.cos(yaw) * asideM) * k,
        // ryd: spawn above where the target is DRAWN (round 8.5 H1) — the
        // player then physically flies at that (true-frame) altitude.
        (track.ryd ?? track.ry) + aboveM,
        track.rz + (Math.cos(yaw) * behindM + Math.sin(yaw) * asideM) * k
      );
      flight.heading = yaw;
      flight.pitch = 0;
      flight.bank = 0;
      flight.turnRate = 0;
      flight.pitchRate = 0;
      // Round 17: seed from the AIRCRAFT's envelope (flight.cfg) — a warp must
      // not hand a Skylark a 240 m/s arrival speed it can never sustain.
      const tSpeed = track.fix1
        ? Math.hypot(track.fix1.vE, track.fix1.vN)
        : flight.cfg.speeds.cruise;
      flight.speed = Math.max(flight.cfg.speeds.slow, tSpeed + padMps);
      const geo = engine.worldToGeo(flight.pos);
      flight.latDeg = geo.y;
      runtime.geo = geo; // the 1Hz poll key picks the new area up next tick
      flight.groundElev = engine.getElevationAt(geo.x, geo.y) ?? 0;
      rebase(flight.pos.x, flight.pos.z);
      chase.snap();
      const store = useFlyStore.getState();
      store.setInspectHex(null);
      store.bumpWarpEpoch(kind);
      flight.operations?.warp(flight);
      return true;
    };

    // Atlas fast travel: teleport anywhere on Earth. Generalizes warpTo —
    // same self-healing machinery (poll re-centers off runtime.geo, tiles/
    // chunks stream around the new anchor, ribbons hard-cut, letters
    // re-pick). Military/hotspot warps pass offsetM ~4km: spawn OUTSIDE
    // the point, nose toward it (the planes are around a base, not on it).
    runtime.warpToGeo = (lat, lon, opts = {}) => {
      // R25 W0: `stage:true` pre-streams a destination while a menu (title /
      // hangar) is open — the flight stays frozen in operations phase
      // 'hangar' (no operations.warp, no arrival banner). Without `stage`
      // every warp is refused while grounded or while a menu is open, as today.
      const stage = opts.stage === true;
      if (!stage && (flight.operations?.grounded || menuOpen(useFlyStore.getState()))) return false;
      const {
        altM = 800,
        headingRad = 0,
        offsetM = 0,
        offsetBearingRad = 0,
        name = null,
        kind = null,
      } = opts;
      // Classify the hop BEFORE moving: cross-region warps (> farKmThreshold)
      // get the held streak→hold→reveal arrival instead of the bare flash.
      const g0 = engine.worldToGeo(flight.pos);
      const dKmLat = (lat - g0.y) * 111.32;
      const dKmLon = (lon - g0.x) * 111.32 * Math.cos((lat * Math.PI) / 180);
      const farWarp = Math.hypot(dKmLat, dKmLon) > WARP.farKmThreshold;
      autopilot.disengage();
      let lat2 = lat;
      let lon2 = lon;
      let hdg = headingRad;
      if (offsetM > 0) {
        lat2 = lat + (offsetM * Math.cos(offsetBearingRad)) / 111320;
        lon2 =
          lon +
          (offsetM * Math.sin(offsetBearingRad)) /
            (111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
        hdg = offsetBearingRad + Math.PI; // face back toward the destination
      }
      flight.pos.copy(engine.geoToWorld(lon2, lat2, altM));
      flight.heading = hdg;
      flight.pitch = 0;
      flight.bank = 0;
      flight.turnRate = 0;
      flight.pitchRate = 0;
      flight.speed = flight.cfg.speeds.cruise; // round 17: per-aircraft envelope
      // Round 19 (E SLIPSTREAM, P12): arm the arrival trim on the altitude the
      // warp just placed us at. `flight.pos.y` (not the `altM` argument) is
      // deliberately the target: it is the same number in MSL and it is what
      // geoToWorld actually produced, so the servo can never disagree with the
      // placement by a rounding step. WARP_TRIM.enabled false ⇒ no-op.
      flight.armWarpTrim(flight.pos.y);
      const geo = engine.worldToGeo(flight.pos);
      flight.latDeg = geo.y;
      runtime.geo = geo; // the 1Hz poll key picks the new area up next tick
      // R22 W0 pre-seed: tell the raster terrain a warp happened (the vector
      // engines already get notifyWarp via warpEpoch; the quadtree never
      // did). Optional-call no-op until A TERRA implements it (TERRA_PIPE.warp).
      engine.notifyWarp?.(geo.x, geo.y);
      // DEM for the destination is rarely resident yet — 0 now, the
      // 3rd-frame ground sampler + the flight model's soft floor take over
      // as tiles stream in (high-elevation arrivals ride the floor up).
      flight.groundElev = engine.getElevationAt(geo.x, geo.y) ?? 0;
      rebase(flight.pos.x, flight.pos.z);
      chase.snap();
      const store = useFlyStore.getState();
      store.setInspectHex(null);
      store.setAtlasOpen(false);
      // Far warps (cross-region) get the held arrival treatment — the
      // distance is measured on the PRE-warp position captured above.
      store.bumpWarpEpoch(farWarp ? 'far' : 'local');
      if (!stage) flight.operations?.warp(flight);
      if (name && !stage) store.setArrival({ name, kind, at: Date.now() });
      return true;
    };

    // Force-lock + intercept from the inspect modal (any range — the
    // targeting release cone/range is suspended while the autopilot holds).
    runtime.interceptHex = (hex) => {
      if (flight.operations?.grounded || flight.operations?.phase === 'hangar') return false;
      const track = traffic.tracks.get(hex);
      if (!track || track.stale === 2) return false;
      targeting.lockedHex = hex;
      targeting.target = track;
      targeting._lockT = performance.now() / 1000;
      autopilot.engage('intercept');
      return true;
    };

    // ------------------------------------------------------------------
    // RUNTIME CONTRACTS (R18) — Fable scaffolding. New runtime fields the
    // R18 agents publish/consume; cross-agent data flows ONLY through
    // these (optional-chained at every read — merge order never breaks a
    // worktree build):
    //   runtime.boost        {frac, armed}  — A5 GRAVITY publishes from the
    //                        cmd-assembly meter; A4's BoostBar reads it.
    //   runtime.satBuildings SatBuildingEngine — A1 BLOCKSMITH publishes
    //                        from SatBuildingLayer; A5's crash-system calls
    //                        engine.queryColumns(px, pz, r) for building
    //                        collision columns (satellite only).
    //   runtime.juice        {addTrauma, onCrash, onEvent} — A4 SHOWTIME
    //                        publishes from JuiceSystems; A5 calls
    //                        juice?.onCrash() in the crash sequence.
    // ------------------------------------------------------------------
    // RUNTIME CONTRACTS (R19) — Fable scaffolding. Cross-agent data flows
    // ONLY through these; every read optional-chained so merge order never
    // breaks a worktree build:
    //   worker sat bundle v15 — producer A HOMESTEAD (W1, FROZEN at A's
    //     merge), consumer C GROUNDTRUTH (W2):
    //     .satBuilding.housePts  Float32Array [x,z]* — anchors of inferred
    //                            small-band houses → C's house lights.
    //     .satTint               {pos, col, idx} merged landcover polys →
    //                            C's SatTintLayer.
    //     .satVeg rows           gain per-class ids (residential/farmland/
    //                            orchard) + worker-side houseAvoid → C.
    //   setSkySun(az, el, frac) — FlyScene's -50 satellite branch feeds the
    //     SkyDome golden-hour lobe (gated SKY_DUSK.enabled; stub until D
    //     GOLDENHOUR implements, W1).
    //   SAT_SHADOWS mesh flags — each content layer sets castShadow/
    //     receiveShadow on its OWN meshes (two lines), added by that layer's
    //     owner-of-the-wave: A (SatBuildingLayer, W1) · C (SatVegLayer, W2).
    //     B DEEPFIELD (W1) owns the light rig + FlyScene's castShadow gate.
    // ------------------------------------------------------------------
    // Round 8.5 (§B): mirror the action handles onto the module-scope bus
    // and flip runtimeReady — overlays resolve these AT CALL TIME, so a
    // FlyScene remount re-registers here and heals any captured nulls.
    registerRuntimeActions({
      warpTo: runtime.warpTo,
      warpToGeo: runtime.warpToGeo,
      interceptHex: runtime.interceptHex,
    });
    useFlyStore.getState().setRuntimeReady(true);

    if (process.env.NODE_ENV === 'development' || graphicsReviewOn()) {
      window.__fly = runtime;
      window.__flyStore = useFlyStore; // harnesses drive style/tier switches
      window.__passportStore = usePassportStore; // round 16: logbook/badge gates
      // Remount tripwire: the runtime handles are nulled on cleanup, so a
      // FlyScene remount (Suspense/error-boundary trip) briefly dead-arms
      // every overlay button. 0 on first mount; anything higher during a
      // session means the scene subtree bounced — chase THAT, not the UI.
      const stats = (window.__flyStats ??= {});
      stats.sceneRemounts = (stats.sceneRemounts ?? -1) + 1;
      // Harness aim helper: the EXACT aircraft drop the GPU applies (reads
      // the live uniforms) — headless scripts project targets through this
      window.__flyAirDrop = (d, y) => airDrop(d, y);
      // Round 11: the same live-uniform horizon fade TrafficLayer stamps on
      // every track — harnesses probe controlled (d, alt) pairs through it.
      window.__flyHorizonFade = (d, y) => horizonFade(d, y, TRAFFIC_HORIZON);
      // Round 16: the sun MODEL itself, so a harness can predict what the day
      // cycle should have computed instead of keeping a second copy of the
      // solar math that silently drifts (verify-boot's sun-at-spawn gate).
      // Defaults to the SAME clock the day cycle uses, override included.
      window.__flySunModel = (lon, lat, tMs) =>
        computeSun(lon, lat, tMs ?? window.__flySunOverride ?? Date.now()).frac;
    }
    return () => {
      // Dead window opens here (until the next mount re-registers): the bus
      // goes null-safe and runtimeReady disarms the overlay buttons loudly
      // instead of leaving them clickable-but-dead.
      useFlyStore.getState().setRuntimeReady(false);
      clearRuntimeActions();
      runtime.engine = null;
      runtime.flight = null;
      runtime.input = null;
      runtime.origin = null;
      runtime.traffic = null;
      runtime.targeting = null;
      runtime.autopilot = null;
      runtime.camera = null;
      runtime.chaseRig = null;
      runtime.photoRig = null;
      runtime.crashSys = null;
      runtime.crash = null;
      runtime.boost = null; // round 18: A4's bar must not read a dead meter
      runtime.warpTo = null;
      runtime.warpToGeo = null;
      runtime.interceptHex = null;
      runtime.escort = null;
      traffic.dispose();
      engine.dispose();
    };
  }, [runtime, engine, flight, input, origin, traffic, targeting, autopilot, camera, chase, photo, crashSys, rebase]);

  useEffect(() => {
    input.attach(gl.domElement);
    return () => input.detach();
  }, [input, gl]);

  // Round 18 (A5 GRAVITY) — THE ARM GATE's warp half. A TRANSIENT
  // subscription, not the `warpEpochForSun` render subscription two effects
  // down, and the difference matters: this fires SYNCHRONOUSLY inside the
  // store set, so the disarm has landed before the very next frame. A React
  // effect would run a commit later — a window in which a warp into an Alpine
  // wall is already inside the terrain. (Every harness pose in scripts/ is
  // placed by warpTo/warpToGeo or a pinScene built on one, so this single
  // subscription is what makes the whole fleet crash-immune by construction.)
  useEffect(
    () => useFlyStore.subscribe((s) => s.warpEpoch, () => {
      input.neutralize();
      crashSys.disarm();
      crashRef.current.state = 'idle';
      flight.resetRoll();
    }),
    [crashSys, flight, input]
  );

  // Mini-planet curvature: patch every tile material (now + as tiles
  useEffect(()=>()=>releaseR25Ground(engine),[engine]);
  // stream); strength rides a live uniform (0 in flat styles) so the patch
  // is style-agnostic and survives imagery hot-swaps. Tiles are GROUND —
  // they get the fade variant so the rim melts into the void (no facets).
  // Round 7: + DEM-normal hillshade (strength-gated to satellite via a live
  // uniform — the SAME hook patches toy's solid-tan tiles) and anisotropic
  // imagery sampling (low-pass smearing fix; bandwidth only, zero draws).
  useEffect(() => {
    const store = useFlyStore.getState();
    const covered = terrainArrivalCovered(runtime, typeof window !== 'undefined' ? window.__flyBoot : null, store.phase);
    const gate = PREWARM.enabled && store.mapStyle === 'satellite' && covered ? createCriticalTerrainGate() : null;
    if (gate) { runtime.terrainPrewarm = gate; runtime.criticalTerrain = gate.state; }
    const offDispose = gate ? engine.onDispose(() => gate.dispose()) : null;
    const daylight = () => runtime.cinemaEnvironment?.day ?? runtime.sun?.frac ?? .25;
    const offMaterials = engine.onTileMaterial((m, model) => {
        applyBendFade(m);
        // An imagery outage leaves the real DEM under an unlit tile. Keep
        // the horizon bend but never feed that shader to the lighting chain.
        if (m.isMeshBasicMaterial) {
          if (m.userData.flyError || m.name === 'error-material') {
            m.color.setHex(0x637c82);
            m.transparent = false;
            m.opacity = 1;
          }
          return;
        }
        // R24 D: the third argument is the per-material LOD crossfade slot —
        // null (and therefore an exact R19 program, key and text) whenever
        // LOD_CROSSFADE is off.
        applyHillshade(m, HILLSHADE, attachLodFade(m));
        applyNearGroundMaterial(m, { surface: 'terrain' });
        if (!LAND_LIGHTS_GROUND) applyNightGroundReceiver(m, 'terrain');
        applyDaylightSurface(m, 'terrain');
        if (stylizedEarthOn()) applyEarthSurface(m);
        // R25 W0: D GROUND's outermost patch (identity unless r25On).
        applyR25Terrain(m);
        prepareLandTile(m, model); // FINISH LINE
        if (FINISH_STEADY_ON) dressOnce(m); // its hooks look through the shader once for all tiles (finish/pace/dress.js)
        // Round 11: tier-aware aniso, read imperatively so NEW tiles pick up
        // a live tier change without re-uploading the streamed field (no
        // degrade hitch; the field converges as tiles stream).
        const aniso =
          HILLSHADE.anisotropyByTier[useFlyStore.getState().qualityTier] ??
          HILLSHADE.anisotropy;
        if (m.map && m.map.anisotropy !== aniso) {
          m.map.anisotropy = aniso;
          m.map.needsUpdate = true;
        }
        // The resident tile projects its own imagery while the exact lit
        // material waits for the driver. The LOD tree continues updating.
        // A style change leaves existing imagery in use until three-tile
        // replaces it. Do not hold newly loaded toy materials or cancel the
        // outstanding critical warm while the earlier models drain.
        if (gate && useFlyStore.getState().mapStyle === 'satellite') {
          gate.hold(m, onRemove => previewTerrainTile(model, m, {
            patchBend: applyBendFade, daylight, onRemove, fadeOver, twin: groundTwinOn() ? groundTwin : null,
          }));
        }
      });
    return () => {
      offMaterials(); offDispose?.(); gate?.dispose();
      if (runtime.terrainPrewarm === gate) { delete runtime.terrainPrewarm; delete runtime.criticalTerrain; }
    };
  }, [engine, runtime]);

  // R24 C (ONE_SUN): the stashed style/tier hillshade base + the last TRUE sun
  // elevation the day cycle resolved (90 = "no sun published yet" ⇒ dayK, the
  // same answer a noon sun gives, so a pre-spawn frame is never brighter than
  // the settled one). Declared next to their first writer.
  const hillBaseRef = useRef(null);
  const hillElDegRef = useRef(90);
  // R24 D (LOD_CROSSFADE): install the crossfade hook into the vendored
  // three-tile (VENDOR.md patches 1-3) for the life of this engine. Installed
  // unconditionally: with the flag off every call returns immediately after
  // bumping `hardSwaps`, which is the instrument E's verify-lod-fade calibrates
  // its RED against.
  useEffect(() => installLodFade((h) => engine.setLodFadeHook(h)), [engine]);

  // A warp is a CUT (WARP.flashMs already masks it) — suppress fades across it
  // rather than dissolving the departure world into the arrival one.
  useEffect(
    () => useFlyStore.subscribe((st) => st.warpEpoch, () => lodFadeWarp()),
    []
  );

  // R24 A (recon A10 + T1) — the terrain diagnostic handle. Installed from a
  // keyed effect with an OWNER-CHECKED disposer, never from the TerrainEngine
  // constructor: React 19 StrictMode double-invokes the useMemo that builds
  // the engine, so a constructor-installed global binds to the DISCARDED
  // instance and every later read is a corpse (R22.1 measured sizeZ0 0 /
  // stats null against a live map with 185 meshes). The owner check is what
  // makes the double-mount safe — the second mount's cleanup must not delete
  // the first mount's handle, or vice versa.
  //   __flyTerra.lod()  -> refines / merges / parent refetches / tiles
  //                        REPLACED WHILE ON SCREEN — the counters behind the
  //                        "terrain tiles swapping for other ones" report.
  //   __flyTerra.mem()  -> resident tiles + estimated bytes + LRU activity.
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return undefined;
    // Rebind constructor diagnostics to the live StrictMode engine before
    // composing main's residency handle. Keep get() as the actual map; the
    // legacy configuration snapshot has its own explicit config() accessor.
    engine._installDevHandle?.();
    const diagnostics = window.__flyTerra?.__owner === engine ? window.__flyTerra : {};
    const owner = {};
    const handle = {
      ...diagnostics,
      __owner: owner,
      config: diagnostics.get,
      get: () => engine.map,
      engine: () => engine,
      lod: () => ({ ...(engine.lodStats ?? {}) }),
      mem: () => {
        const s = engine.residency?.stats;
        return s ? { ...s, residentMB: +(s.residentBytes / 1048576).toFixed(1) } : null;
      },
      instrument: () => engine.residency?.instrument(),
      reset: () => engine.residency?.resetStats(),
    };
    window.__flyTerra = handle;
    return () => {
      if (window.__flyTerra?.__owner === owner) delete window.__flyTerra;
    };
  }, [engine]);

  // Hillshade style gate (live uniform — no re-patch, survives hot-swaps).
  // Round 11: tier-aware strength (uniform flip, free on degrade).
  useEffect(() => {
    const sat = mapStyle === 'satellite';
    // R24 C (ONE_SUN): the style/tier BASE is stashed and the elevation weight
    // is applied on top, the sunBaseRef/ocDim idiom that keeps two writers from
    // compounding — this effect and the day-cycle effect below both multiply
    // the SAME stashed base, never each other's output. Weight is exactly 1
    // with the flag off, so this is the R21 call with an extra `* 1`.
    hillBaseRef.current = sat
      ? (HILLSHADE.strengthByTier[qualityTier] ?? HILLSHADE.strength)
      : 0;
    setHillshade(hillBaseRef.current);
    // R24 C (ONE_SUN): the elevation weight rides its OWN uniform — never
    // multiplied into `strength`, which is the STYLE/TIER gate and carries
    // verify-sat-depth's frozen "satellite default 0.55" assertion. Exactly 1
    // with the flag off.
    setHillElev(hillElevWeight(hillElDegRef.current));
    // Round 13 (P4): hillshade v2 (slope AO + slope saturation) rides the same
    // tier/style gate; both live INSIDE the uHillStrength envelope so the
    // verify-sat-depth strength-0 A/B toggle captures them and toy stays 0.
    setHillV2(
      sat ? (HILLSHADE.aoByTier[qualityTier] ?? 0) : 0,
      sat ? (HILLSHADE.satByTier[qualityTier] ?? 0) : 0
    );
    // Round 19 (B): the introspection handle lives HERE, not in the day-cycle
    // effect, because that one early-returns for non-satellite — and the single
    // most important thing to be able to assert is that the new tile-fragment
    // terms read ZERO in TOY. A handle that only exists in the style it is
    // meant to exonerate proves nothing.
    if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
      window.__flyAerial = {
        get: getAerialState,
        quilt: getQuiltGrade,
        haze: getSatContentHaze,
      };
    }
  }, [mapStyle, qualityTier]);

  // World-edge fade band + target color per style. Round 6: the fade target
  // is the SHARED GLOBE.rim color — the same tone the fog carries and the
  // SkyDome presents below its horizon — so the terrain, haze and sky agree
  // at the rim (the old void/fog/dome-band three-way mismatch was the
  // "ground and sky feel disconnected" band). Round 12: for static styles
  // this effect is still the ONLY writer; in toy it seeds the band and the
  // per-frame altitude-horizon writer (the -50 block) takes over from the
  // same values — edgeFadeEndRef restarts the smoothing at the static end
  // on every style switch so a toy re-entry never inherits a stale band.
  const edgeFadeEndRef = useRef(null);
  useEffect(() => {
    const fade = WORLD_EDGE.fade[mapStyle] ?? WORLD_EDGE.fade.satellite;
    edgeFadeEndRef.current = fade.endM;
    setEdgeFade(fade.startM, fade.endM, GLOBE.rim[mapStyle] ?? GLOBE.rim.satellite);
    // Round 8 (P4): depth haze — toy's distant ground recedes toward a cool
    // haze tone BEFORE the rim fade (its 13km end sits under the 14km fade
    // start so the round-6 rim gates hold). max 0 = off in every other style.
    const haze = TOY.haze;
    setDepthHaze(haze.startM, haze.endM, haze.color, mapStyle === 'toy' ? haze.max : 0);
  }, [mapStyle]);

  // Day-style local-time light (round 6, Phase G; round 16 rebuilt on a REAL
  // sun). Satellite only; the authored toy mood and all colors stay untouched.
  // Recomputes on style change, warps, and a slow interval — never per frame.
  //
  // Round 16: the position now feeds lib/fly/sun-model.js — latitude,
  // declination and date instead of longitude alone. `az` is still the hour
  // angle (the hillshade E/W flip and the dawn/dusk HDRI split key on its
  // sign, and the model reproduces the old value exactly); `frac` is the new,
  // honest "how much day is it". LATITUDE comes from the same
  // `runtime.geo ?? spawn` pair the longitude always has, behind the SAME
  // spawnPlacedRef discipline (the R13 null-island lesson: runtime.geo is only
  // published once the aircraft is actually placed).
  //
  // Also the origin of the two LIVE sky channels: the base light intensities
  // the -50 block dims for weather, and the SkyDome night weight + anti-solar
  // moon direction. Both are clock-driven, so they belong on this cadence.
  const sunBaseRef = useRef(null);
  const hemiBaseRef = useRef(null);
  useEffect(() => {
    let manualSun = false;
    const apply = () => {
      if (useFlyStore.getState().cameraMode === 'photo' && !manualSun) return;
      if (useFlyStore.getState().mapStyle !== 'satellite') {
        clearSkyNight(); // toy: hand the dome back to its certified props
        return;
      }
      const lon = runtime.geo?.x ?? spawn?.lon ?? 0;
      const lat = runtime.geo?.y ?? spawn?.lat ?? 0;
      const sunPin = typeof window !== 'undefined' ? window.__flySunOverride : undefined;
      let t;
      let easing = false;
      if (conditionsOn()) {
        // TRUE EARTH (CONDITIONS): pin > curated Adventure > the player's
        // pick (gliding) > Live. Live with no glide is Date.now() exactly.
        const c = conditionsSunTime(runtime.adventureEnvironment, Date.now(), sunPin, lon, useFlyStore.getState().conditionsHour);
        t = c.tMs;
        easing = c.easing;
        publishConditions(solarHour(t, lon), runtime.adventureEnvironment?.mode === 'curated');
      } else {
        t = adventureSunTime(runtime.adventureEnvironment,Date.now(),sunPin);
      }
      const sun = computeSun(lon, lat, t);
      const frac =
        SKY.dayCycle.minSunFrac + (1 - SKY.dayCycle.minSunFrac) * sun.frac;
      // Stash the BASE intensities: the -50 block multiplies weather dimming
      // onto these every frame, so the two writers can never compound.
      sunBaseRef.current = SKY.sunIntensity * frac;
      hemiBaseRef.current = SKY.hemiIntensity * frac;
      if (sunRef.current) sunRef.current.intensity = sunBaseRef.current;
      if (hemiRef.current) hemiRef.current.intensity = hemiBaseRef.current;
      // Round 7: hillshade sun direction — east in the morning, west in the
      // evening, elevation clamped so relief never flattens (noon) nor drops
      // below the graze floor (night). Round 16: same convention, real sun.
      const cosEl = Math.cos(sun.el);
      // R24 C (ONE_SUN): THE HILL FOLLOWS THE MOON TOO. The three expressions
      // below are the R21 call VERBATIM and are what `setHillDir` receives with
      // ONE_SUN off — flag-off identity by construction. With it on, the same
      // `moonBlendK` the key light uses carries the ground onto the same
      // vector: at full moon both land exactly on `moonDirFromSun`, so the
      // terrain is no longer shaded from the solar azimuth while every object
      // in front of it is lit anti-solar (measured 137.03° apart at
      // moonK = 1 — 180° in azimuth, reduced by the elevation difference).
      // The graze floor still governs the sunlit end, where it is documented:
      // `sun.el` is clamped into [HILLSHADE.minElRad, maxElRad] and mk is 0
      // there, so nothing above the horizon moves by a bit.
      let hx = -Math.sin(sun.az) * cosEl;
      let hy = Math.sin(sun.el);
      let hz = Math.cos(sun.az) * cosEl;
      if (ONE_SUN.enabled && Number.isFinite(sun.sinEl)) {
        const hmk = moonBlendK(trueElevationDeg(sun.sinEl));
        if (hmk > 0) {
          moonDirFromSun(sun.az, _moonHillDir);
          hx += (_moonHillDir[0] - hx) * hmk;
          hy += (_moonHillDir[1] - hy) * hmk;
          hz += (_moonHillDir[2] - hz) * hmk;
          // Renormalise: the lerp shortens the vector mid-blend and the tile
          // fragment normalises nothing.
          const hl = Math.hypot(hx, hy, hz) || 1;
          hx /= hl;
          hy /= hl;
          hz /= hl;
        }
      }
      setHillDir(hx, hy, hz);
      // R24 C (ONE_SUN): the hillshade's WEIGHT now moves with the sun too —
      // TRUE elevation (computeSun clamps `el` into [8.6°, 51.6°] and can never
      // report a low or negative sun; the R19 lesson). Multiplies the stashed
      // style/tier base, never the live uniform, so this cadence and the
      // style/tier effect can run in either order without compounding.
      hillElDegRef.current = trueElevationDeg(sun.sinEl);
      // Pure uniform write on the existing 60 s cadence; `strength` is left to
      // the style/tier effect alone, so the two writers own disjoint values and
      // cannot compound (the sunBaseRef/ocDim rule, applied structurally).
      setHillElev(hillElevWeight(hillElDegRef.current));
      // Round 16: satellite's night sky. nightT is an inverse smoothstep of
      // frac (exactly 0 in daylight → the dome's new terms vanish), and the
      // moon rides the ANTI-solar hour angle so it rises as the sun sets.
      moonDirFromSun(sun.az, _moonDir);
      setSkyNight(nightWeight(sun.frac), _moonDir[0], _moonDir[1], _moonDir[2]);
      // Round 11: publish the sun state for discrete low-frequency consumers
      // (CloudField tint, HDRI bucket, night windows/roads/city glow, tracer
      // gain). Same 60s recompute cadence — zero per-frame cost.
      runtime.sun = { frac: sun.frac, az: sun.az, el: sun.el, decl: sun.decl, sinEl: sun.sinEl };
      if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
        (window.__flyStats ??= {}).sunFactor = sun.frac;
        window.__flyHill = { get: getHillshade, set: setHillshade };
      }
      if (!easing) manualSun = false;
      return easing;
    };
    const easingNow = apply();
    // SUN_TRUE_AZ: a 2 s cadence, so long golden-hour shadows no longer step
    // once a minute. The flag-off cadence is the legacy 60 s.
    const refreshSec = SUN_TRUE_AZ_ACTIVE.enabled ? SUN_TRUE_AZ_ACTIVE.refreshSec : SKY.dayCycle.refreshSec;
    const id = setInterval(apply, refreshSec * 1000);
    // CONDITIONS: a time pick glides, so while it does the sun is re-solved
    // at 20 Hz; the slow cadence above takes over again when it lands. A glide
    // this effect inherits (a warp mid-glide re-runs it) keeps gliding.
    let glide = null;
    const glideOn = () => {
      if (glide) return;
      glide = setInterval(() => {
        if (!apply()) {
          clearInterval(glide);
          glide = null;
        }
      }, 50);
    };
    if (easingNow) glideOn();
    const unsubscribe = conditionsOn()
      ? useFlyStore.subscribe(
          (st) => st.conditionsHour,
          () => {
            manualSun = true;
            if (apply()) glideOn();
          }
        )
      : null;
    const unsubscribePhoto = useFlyStore.subscribe(
      (st) => st.cameraMode,
      (mode, previous) => {
        if (previous === 'photo' && mode !== 'photo' && apply()) glideOn();
      },
    );
    return () => {
      clearInterval(id);
      if (glide) clearInterval(glide);
      unsubscribe?.();
      unsubscribePhoto();
    };
  }, [mapStyle, warpEpochForSun, adventureEnvironmentEpoch, runtime, spawn]);

  // Round 16: a warp is a CUT, not a journey — damping the weather across it
  // would smear the departure sky over the arrival for ~10s. Snap under the
  // WarpFlash instead (the same beat that masks the tile stream-in). Fires
  // once at mount too, where targets are baseline and the snap is a no-op.
  useEffect(() => {
    const w = runtime.weather;
    if (w) snapWeather(w.wx, w.targets);
  }, [warpEpochForSun, runtime]);

  // Round 13 Phase 1: satellite time-of-day HDRI sky. Reads the SAME runtime.sun
  // the day cycle publishes and buckets it into day / dawn / dusk / night (dawn
  // vs dusk splits on az sign). setState only on a bucket CHANGE, so the drei
  // <Environment> (keyed by the bucket) remounts + re-bakes PMREM at most once
  // per crossing — never per frame. Toy never enters here (its noon HDRI is
  // certified). Re-picks on warp (warpEpochForSun) so a fast-travel to another
  // timezone swaps the sky on arrival, matching the day-cycle light.
  useEffect(() => {
    if (mapStyle !== 'satellite') {
      setHdriBucket('day');
      return;
    }
    const hc = SKY.hdriCycle;
    // R22 (B SETTLE, arrivalCalm) — a bucket CROSSING remounts drei's
    // <Environment> and re-bakes a PMREM, which is the single most expensive
    // discrete event in a satellite session. Two guards, both bounded:
    //  (a) POST-REVEAL GRACE. For arrivalCalm.graceSec after the world becomes
    //      visible the bucket is held at whatever it arrived with. The sky the
    //      player lands under is the sky they keep for the first seconds; a
    //      warp already snaps the bucket on its own epoch (this effect's dep),
    //      so the grace only ever suppresses a re-pick that would have moved
    //      the sky UNDER a player who just arrived.
    //  (b) HYSTERESIS. `frac` crawls, so a bucket edge sat on at 0.001/s
    //      re-picks every 5 s forever. A new bucket must clear the boundary by
    //      arrivalCalm.hdriHysteresis of the day/night span before it lands.
    const H = SETTLE_CALM.arrivalCalm;
    let held = null; // the bucket currently displayed, for the hysteresis test
    const pick = () => {
      const frac = runtime.sun?.frac ?? 1;
      const az = runtime.sun?.az ?? 0;
      let b;
      if (frac >= hc.dayFrac) b = 'day';
      else if (frac < hc.nightFrac) b = 'night';
      else b = az < 0 ? 'dawn' : 'dusk';
      if (settleOn() && held !== null && b !== held) {
        const since = sinceRevealMs();
        const inGrace = since >= 0 && since < H.graceSec * 1000;
        // The margin the crossing has actually cleared, in `frac` units.
        const edge = b === 'day' || held === 'day' ? hc.dayFrac : hc.nightFrac;
        const span = Math.max(1e-3, hc.dayFrac - hc.nightFrac);
        const cleared = Math.abs(frac - edge) / span;
        if (inGrace || cleared < H.hdriHysteresis) b = held;
      }
      held = b;
      setHdriBucket((prev) => (prev === b ? prev : b));
      // Round 19 (Fable, v2): dusk-aware key-color MIX — same discrete 5 s
      // cadence, full {a, b, s} so the color effect can lerp instead of
      // snapping (D's collateral catch). Falls back to the legacy bucket
      // pre-spawn (no sinEl yet) and whenever the ladder is off.
      let ka = b;
      let kbb = b;
      let ks = 0;
      if (skyDuskOn()) {
        const sinEl = runtime.sun?.sinEl;
        if (Number.isFinite(sinEl)) {
          const r = resolveSky(az, trueElevationDeg(sinEl));
          ka = r.a;
          kbb = r.b;
          ks = r.s;
        }
      }
      setKeyMix((prev) =>
        prev.a === ka && prev.b === kbb && prev.s === ks ? prev : { a: ka, b: kbb, s: ks }
      );
      if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
        (window.__flyStats ??= {}).hdriBucket = b;
      }
    };
    pick();
    const id = setInterval(pick, 5000);
    return () => clearInterval(id);
  }, [mapStyle, warpEpochForSun, adventureEnvironmentEpoch, runtime]);

  // Round 13 Phase 2 (P1 handoff): cool the directional KEY + hemi-sky COLOR per
  // HDRI bucket in satellite (moonlit blue at night, warm at dawn/dusk). Discrete
  // — same cadence as the bucket swap. COLOR only; INTENSITY stays on the day
  // cycle (verify-sun's noon/midnight intensity gates are untouched). Fixes the
  // "night ground reads as dimmed daylight" gap: the night HDRI dimmed env/bg but
  // the key stayed white. Non-satellite styles keep their JSX mood colors (the
  // directional/hemi color props reset on the style swap).
  useEffect(() => {
    if (mapStyle !== 'satellite') return;
    // Round 19 (Fable, v2): lerp key/hemi color between the mix's endpoint
    // buckets by s — continuous through the dusk window, mirroring the HDRI
    // cross-blend. At s === 0 this is set(keyColor[a]) exactly, so the
    // SKY_DUSK-off path (mix always {legacy, legacy, 0}) is R18
    // byte-identical (see the keyMix comment).
    const KC = SKY.hdriCycle.keyColor;
    const HC = SKY.hdriCycle.hemiSky;
    if (sunRef.current) {
      sunRef.current.color.set(KC[keyMix.a] ?? KC.day);
      if (keyMix.s > 0) sunRef.current.color.lerp(_keyLerp.set(KC[keyMix.b] ?? KC.day), keyMix.s);
    }
    if (hemiRef.current) {
      hemiRef.current.color.set(HC[keyMix.a] ?? HC.day);
      if (keyMix.s > 0) hemiRef.current.color.lerp(_keyLerp.set(HC[keyMix.b] ?? HC.day), keyMix.s);
    }
    // Keep the current Classic colours for immediate profile restoration.
    if(sunRef.current)(_r25Ctx.classicSunColor??=new Color()).copy(sunRef.current.color);
    if(hemiRef.current)(_r25Ctx.classicHemiColor??=new Color()).copy(hemiRef.current.color);
  }, [mapStyle, keyMix]);

  // Map style hot-swap: replace the imagery provider in place — the DEM,
  // quadtree and every coordinate stay untouched; tiles refetch lazily.
  // Grounded pins are style-dependent (toy exaggeration) — resample them.
  const styleRef = useRef(mapStyle);
  useEffect(() => {
    if (styleRef.current === mapStyle) return;
    styleRef.current = mapStyle;
    // Round 19 (B): the swap keeps the ENGINE's tier (read live here — the
    // same tier the aniso default was installed from at construction), so a
    // style toggle can never silently change the imagery zoom ceiling.
    const tier19 = useFlyStore.getState().qualityTier;
    engine.setImagery(createImagerySource(mapStyle, tier19));
    // Round 19 (B): the z17 draw clamp is satellite-only, so it moves with the
    // style — see lodThresholdFor. Toy always gets three-tile's default 1.
    engine.setLodThreshold(lodThresholdFor(mapStyle, tier19));
    traffic.clearGroundCache();
  }, [mapStyle, engine, traffic]);

  // Round 13 fix: set true by the spawn effect; gates the frame loop's
  // runtime.geo publisher (see the comment at the sample block below).
  const spawnPlacedRef = useRef(false);

  // Imperative simulation services deliberately mutate the floating origin, not React state.
  // eslint-disable-next-line react-hooks/immutability
  useEffect(() => connectFlightOperations({runtime,operations,flight,input,autopilot,chase,engine,rebase,crashSys,crashRef}),
    [runtime,operations,flight,input,autopilot,chase,engine,rebase,crashSys]);
  // GATE TO GATE: the airport service, the camera director and the presentation fan-out.
  // eslint-disable-next-line react-hooks/immutability
  useEffect(() => connectGateToGate({ runtime, operations }), [runtime, operations]);
  // GATE TO GATE: the airport service plans its areas (2 Hz inside; inert while OPS_AIRFIELD is off).
  useFrame((_, delta) => runtime.airports?.update({ dt: Math.min(delta, 0.1), flight, operations }), -40);
  // GATE TO GATE: hard-cut the chase rig onto the current pose (a review pose,
  // a same-airport relocation), without depending on the title rig.
  useEffect(() => {
    const snap = () => chase.snap();
    runtime.snapCamera = snap;
    return () => {
      if (runtime.snapCamera === snap) delete runtime.snapCamera;
    };
  }, [runtime, chase]);
  // GATE TO GATE: the review pose hook (scripts/review-operations-airfield.cjs).
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return undefined;
    return installReviewPoses({ runtime, flight, operations });
  }, [runtime, flight, operations]);

  // Spawn: place the aircraft above the spawn point, pointing north, and
  // drop the floating-origin anchor there.
  useEffect(() => {
    if (!spawn) return;
    // R25 W0: B's resolveInitialSpawn() may carry an MSL altitude (title spot);
    // absent ⇒ today's SPAWN_ALT_M.
    flight.pos.copy(engine.geoToWorld(spawn.lon, spawn.lat, spawn.altM ?? SPAWN_ALT_M));
    spawnPlacedRef.current = true; // runtime.geo may publish from here on
    flight.latDeg = spawn.lat;
    flight.heading = 0;
    flight.pitch = 0;
    flight.groundElev = 0;
    // Initial placement needs the same bounded near-field fetch burst as a
    // warp; previously only returning to a place got this fast path.
    engine.notifyWarp?.(spawn.lon, spawn.lat, { cold: true });
    if (process.env.NODE_ENV === 'development') {
      // The worker projects traffic with a replicated mercator formula —
      // it must agree with three-tile's frame to sub-meter.
      const { x, z } = mercatorWorldXZ(spawn.lon, spawn.lat);
      const dx = Math.abs(flight.pos.x - x);
      const dz = Math.abs(flight.pos.z - z);
      if (dx > 0.5 || dz > 0.5) {
        console.error(`[fly] worker projection mismatch: dx=${dx.toFixed(3)} dz=${dz.toFixed(3)}`);
      } else {
        console.info('[fly] worker projection matches engine.geoToWorld');
      }
    }
    rebase(flight.pos.x, flight.pos.z);
  }, [spawn, engine, flight, rebase]);

  const frameCount = useRef(0);
  // R24 (C, MOTION_R24.elevGate — BUILT, OFF): the last DEM sample that came
  // from a tile at or above `minTileZ`. Read ONLY as the visual-publish input
  // (see the ground-sample block); `null` until the first accepted sample, at
  // which point the site falls back to the raw value, so an armed session
  // before any fine tile exists behaves exactly like an un-armed one.
  const elevVisSrcRef = useRef(null);
  // R23 (A): the night telemetry's own WALL-CLOCK cadence. It deliberately does
  // not ride `frameCount % 60`: the whole point of the instrument is to report
  // a machine that is running BADLY, and on a machine at 8 fps a 60-frame gate
  // publishes every 7.5 s and hands back numbers that are stale exactly when
  // they matter most (measured in this worktree: the 60-frame block skipped six
  // consecutive clock samples and reported a haze value from three minutes
  // earlier). A wall clock is the same cost and cannot lie about its own age.
  const nightStatAt = useRef(0);
  // Round 13 fix (live-caught "night at noon" boot): the frame loop can tick
  // BEFORE React flushes the spawn-placement effect below, so the first geo
  // samples came from the UNPLACED flight.pos at the world origin — publishing
  // runtime.geo = (0, 0) ("null island"). The day cycle's first run then read
  // lon 0 and, at the wrong UTC hour, stamped runtime.sun.frac ≈ 0 — and every
  // R13 night consumer (HDRI bucket, moonlit key, altAtmo rim, white balance)
  // faithfully rendered NIGHT at a daytime spawn for up to a 60s cadence tick
  // (a style toggle/warp also healed it, which is how it was reported). Gate
  // the sample block until the spawn effect has actually placed the aircraft —
  // the day cycle's `runtime.geo?.x ?? spawn?.lon` fallback then reads the real
  // spawn longitude on its first run. (Pre-R13 the same latch existed but only
  // dimmed intensity through the 0.35 floor — satellite's new real night made
  // it visible.)
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    // R24 A (FINALIZE_PACE): stamp the frame ONCE, before any layer's useFrame
    // reaches its engine, so the four chunk engines plus veg share one
    // allowance and all of them can see whether the LAST frame overran.
    noteFinalizeFrame(delta);
    const flyState = useFlyStore.getState();
    // TRUE EARTH (TRUE_SCALE): this frame's vertical correction, published
    // before any rig or engine composes the camera matrix. Enhanced (the
    // shipped look) only: k0 = 1 everywhere else is three's own camera.
    setTrueScaleK(cinemaOn(flyState) ? mercatorScale(flight.latDeg) : 1);
    const worldHeld = flyState.mapStyle === 'satellite' && (runtime.worldLoading === true || (typeof window !== 'undefined' && window.__flyBoot && window.__flyBoot.pct < 100));
    if (CLOUD_ARRIVAL_ON) runtime.arrival?.advance?.(performance.now());
    const halted = flyState.phase === 'paused' || flyState.cameraMode === 'photo' || !!flyState.airportWatch || flyState.airportBrowserOpen || worldHeld || menuOpen(flyState) || !!flyState.inspectHex || flyState.atlasOpen || flyState.logbookOpen || document.hidden || simHold.others('foot');
    const paused = halted || simHold.has('foot'); // FINISH_FOOT: out of the aircraft the flight rests, the pilot and the world do not
    if (WATER_DYNAMICS_ON) runtime.waterDelta = halted ? 0 : dt;
    if (WATER_WAKE_ON) runtime.waterLevel = undefined;
    // Inspect modal / Atlas count as a soft pause for the stick: the world
    // (and your plane) keep flying, but the cursor belongs to the overlay.
    // Explorer: photo mode holds the simulation while the orbit rig stays live.
    // setPhotoLook also tells neutralize() to spare the orbit drag + P key.
    const photoMode = flyState.cameraMode === 'photo';
    input.setPhotoLook(photoMode);
    // Round 18: a crash owns the stick for its whole ~1.8s. Neutralizing here
    // (rather than gating each consumer) also eats every consumePress below,
    // so photo/atlas/cinema/inspect stay unreachable until you are flying again.
    const crashing = crashRef.current.state !== 'idle';
    const controlsBlocked = paused || photoMode || crashing || flyState.inspectHex ||
      flyState.atlasOpen || flyState.logbookOpen || menuOpen(flyState) || !!runtime.stage?.mode; // stage: FINISH LINE
    if (controlsBlocked) input.neutralize();
    const runwayControl = operations.runway && operations.profile && operations.lowSpeed;
    input.syncRunwayPhase(runwayControl ? operations.phase : null);
    input.sampleGamepad(!controlsBlocked && (!operations.profile || flight.manualDynamics) && autopilot.mode === 'off');
    const cmd = input.read(!!flight.dynamics);
    runtime.finishFlight?.input(cmd, { dt, paused, controlsBlocked, flyState }); // FINISH LINE
    runtime.finishGame?.input(cmd, { dt, paused, controlsBlocked, flyState }); // FINISH LINE
    cmd.recover = input.consumePress('x') && !controlsBlocked && !runtime.arrival?.veil &&
      flyState.screen === 'flight' && autopilot.mode === 'off' && flight.fighterControls;
    if (!paused && pilotAvailable && input.consumePress('4')) {
      flyState.selectF35View();
    }
    cmd.toggleParkingBrake = !paused && input.consumePress('b');
    // GATE TO GATE: gear (G), reverse (R) and the camera cycle (V) exist only behind their flags.
    cmd.gearToggle = !paused && (opsFeel().enabled === true || !!operations.referee) && input.consumePress('g');
    cmd.reverseToggle = !paused && (!!operations.runway || opsFeel().enabled === true) && input.consumePress('r');
    cmd.cameraCycle = !paused && cameraDirector().enabled === true && input.consumePress('v');
    for (let i=0;i<3;i++) if (!paused && input.consumePress(String(i+1))) cmd.powerPreset=i;
    if (operations.grounded || operations.phase === 'approach' || menuOpen(flyState)) autopilot.disengage();

    runtime.foot?.frame(delta, { halted, flyState, cmd }); // FINISH_FOOT: moves the pilot (flight.pos while he is out), before anything asks where the player is

    // Terrain raycasts are ~fractions of a ms but not free — sample the
    // ground under the aircraft every 3rd frame.
    //
    // ── R24 (C MOTION-STATE), `MOTION_R24.elevGate` — BUILT, SHIPS OFF ──────
    // MEASURED ASYMMETRY: this sample has NO tile-zoom quality gate, while the
    // two traffic samplers ~600 lines below both carry one —
    // `if (!s || s.tileZ < 11) return null` — under the comment "a coarse
    // fallback DEM tile 'answers' with plateau garbage — planes got pinned
    // mid-air forever". The player's own ground got the gate the traffic got,
    // never. `getElevationAt` (terrain-engine.js) returns `info.location.z` and
    // DISCARDS the zoom that `getGroundAt` — the same raycast, one line over —
    // hands back for free. Under fast motion the resident leaf under the
    // aircraft changes zoom constantly (the R22.1 close ledger §3.1(d) measured
    // camTileZ swinging 10 <-> 13 <-> 18 at the SAME poses in one session), so
    // this value jitters by whole DEM levels precisely when moving.
    //
    // THE SAFE SHAPE, and it is the whole reason this is not a one-line change:
    // `flight.groundElev` also feeds the CRASH FLOOR (crashSys.update reads
    // flight.floorContact, written by flight.step off this value) and
    // `flight.agl`. Rejecting a coarse answer makes the value HOLD its previous
    // reading, which is right for a fade band and a change of behaviour for a
    // safety system. So the gate applies to the VISUAL PUBLISH ONLY: the raw
    // assignment below is untouched at every flag state, and only the input to
    // groundElevVisStep is gated. R22's rule stands verbatim — safety never
    // reads a damped OR a gated signal.
    //
    // DEPENDENCY FOR A TERRA (TILE_HOLD): `minTileZ: 11` is derived from
    // TODAY'S DEM ceiling (demMaxZoom 16, z17 a 67-byte degenerate surface) and
    // mirrors the traffic samplers' own frozen 11. If TILE_HOLD moves the DEM
    // ceiling or the LOD curve, this floor must be RE-DERIVED, not inherited.
    if (spawnPlacedRef.current && frameCount.current++ % 3 === 0) {
      const geo = engine.worldToGeo(flight.pos);
      flight.latDeg = geo.y;
      let sampled;
      if (motionSubOn('elevGate')) {
        // Same raycast, one extra returned field. (`getGroundAt` also
        // self-calibrates the engine's `_sizeZ0` — idempotent, and the terra
        // stats tick already does it on its own 2 Hz beat.)
        const s = engine.getGroundAt(geo.x, geo.y);
        if (s && s.elev != null) {
          sampled = s.elev;
          flight.groundElev = s.elev; // RAW, exactly as below — safety's input
          if ((s.tileZ ?? 0) >= MOTION_R24.elevGate.minTileZ) elevVisSrcRef.current = s.elev;
        }
      } else {
        const elev = engine.getElevationAt(geo.x, geo.y);
        sampled = elev;
        if (elev != null) flight.groundElev = elev;
      }
      // Only the exact location of this raycast can certify a water level.
      // Between samples the aircraft may already have crossed a bluff.
      if (WATER_WAKE_ON && Number.isFinite(sampled) && flight.pos.y-sampled<100 &&
          runtime.waterAt?.(flight.pos.x,flight.pos.z) === true) runtime.waterLevel = sampled;
      runtime.geo = geo; // Vector3(lon, lat, altM) — HUD/polling read this
    }
    // R24 B (GROUND_VIS): the damped twin, stepped EVERY frame (the raw sample
    // above is every 3rd) and snapped on a warp. Visual consumers only — the
    // flight model, crash floor, ground shadow, cameras and every placement
    // sample keep `flight.groundElev`. Flag-off this mirrors the raw value.
    // Keep main's single frame-bounded visual-ground writer. The optional
    // DEM-quality gate supplies its accepted sample without changing physics.
    stepGroundVis(runtime, motionSubOn('elevGate')
      ? { groundElev: elevVisSrcRef.current ?? flight.groundElev } : flight, flyState.warpEpoch);

    // --- Phase 5: targeting + autopilot (uses traffic items from the
    // previous frame's update at -45 — 16ms of staleness is immaterial) ---
    const store = useFlyStore.getState();
    const transition = runtime.airportWatch?.active ? null : targeting.update(
      performance.now() / 1000,
      flight,
      traffic.items,
      autopilot.follows
    );
    if (transition === 'acquired') {
      // First-sight passport spot (store dedups per hex for an hour)
      const t = targeting.target;
      // R25 W0: A's spotAllowed() suppresses passport spots on the title
      // (the frozen title camera must not farm the logbook). W0 stub = true.
      if (t?.meta && spotAllowed(store)) {
        const geo = engine.worldToGeo(_spotPos.set(t.rx, t.ry, t.rz));
        // R17: one shared attribute builder (lib/fly/spot-attrs.js) — it is
        // what finally carries `squawk` (and gs/alt) into the passport, so the
        // emergency badges and the squawk rarity bonuses are reachable here.
        if (!runtime.airportWatch?.active && runtime.escort?.source !== 'airport') usePassportStore.getState().logSpot(trackSpotAttrs(t, geo));
      }
    } else if (transition === 'released' && autopilot.follows) {
      autopilot.disengage();
    }

    // F engages intercept on a soft lock; F again (or hard stick) releases
    if (!paused && !operations.grounded && operations.phase !== 'approach' && input.consumePress('f')) {
      if (autopilot.mode !== 'off') {
        autopilot.disengage();
        runtime.escort = null;
      } else if (targeting.lockedHex) {
        // Plain intercept: the camera stays the player's (C toggles cinema).
        // The Escort buttons (lib/fly/escort.js) are the cinematic order.
        autopilot.engage('intercept');
      }
    }
    // T opens the inspect modal on the locked target — the zero-precision
    // path to warp/intercept (clicking a moving 30px label is fiddly)
    if (!paused && input.consumePress('t') && targeting.lockedHex) {
      store.setInspectHex(targeting.lockedHex);
    }
    // M opens the Atlas (closing is the Atlas's own key handler — while it
    // is open, neutralize() above eats every press before it lands here)
    if (!paused && !flyState.inspectHex && input.consumePress('m')) {
      store.setAtlasOpen(true);
    }
    // C toggles the cinema (wing) camera while the autopilot is flying an
    // intercept/formation — the visible payoff of a CHASE order.
    if (!paused && input.consumePress('c') && autopilot.follows) {
      // An explicit C is the player's camera choice: it retires any pending
      // escort cinema request (lib/fly/escort.js) so the loop below never
      // fights the toggle.
      if (runtime.escort) runtime.escort.wantCinema = false;
      const mode = store.cameraMode === 'cinema' ? 'chase' : 'cinema';
      // Round 19 (E SLIPSTREAM, P11): refuse the engage on an absurd pair. A
      // 21 nm intercept target framed empty sky — the rig stood 62 km off a
      // midpoint the player was not even near — and C read as broken. The
      // decision is the camera module's (canEngageCinema, CINEMA_FIX); this is
      // the only seam in the app where "engage" happens, so the guard has to
      // sit here. It says so out loud through the EXISTING arrival banner
      // rather than inventing a channel: no new component, no new testid.
      // CINEMA_FIX.enabled false ⇒ canEngageCinema is always true = pre-R19.
      const farPair =
        mode === 'cinema' &&
        !canEngageCinema(flight, targeting.target, mercatorScale(flight.latDeg));
      if (farPair) {
        store.setArrival({ name: 'Target too far for cinema', kind: null, at: Date.now() });
      } else {
        store.setCameraMode(mode);
        (mode === 'cinema' ? cinema : chase).snap();
      }
    }
    // P toggles PHOTO mode (round 17). No `!paused` guard is needed — while
    // paused, neutralize() above has already eaten the press (exactly like
    // F/T/M/C); while photo mode is ON, setPhotoLook spares the press so P is
    // always the way back out.
    if (input.consumePress('p')) {
      const mode = store.cameraMode === 'photo' ? 'chase' : 'photo';
      store.setCameraMode(mode);
      (mode === 'photo' ? photo : chase).snap();
    }
    // ESCORT (lib/fly/escort.js). An escort ordered from the dossier, the
    // Nearby panel, an invitation or the lock card asks for the cinematic camera.
    // Honour it the first frame the pair can be framed (a far target starts in
    // the chase view and cuts in once CINEMA_FIX allows), GLIDE in from the
    // chase pose instead of cutting, and forget the escort the moment the
    // autopilot lets go of it. A press of C above already retired the request.
    const escort = runtime.escort;
    if (escort) {
      if (autopilot.mode === 'off' || targeting.lockedHex !== escort.hex) {
        runtime.escort = null;
      } else if (
        escort.wantCinema &&
        !paused &&
        targeting.target &&
        useFlyStore.getState().cameraMode === 'chase' &&
        canEngageCinema(flight, targeting.target, mercatorScale(flight.latDeg))
      ) {
        escort.wantCinema = false;
        store.setCameraMode('cinema');
        cinema.glide();
        if (store.soundOn) runtime.audio?.whooshSting?.();
      }
    }
    // Auto-revert when the chase ends (lock lost / disengaged / hard stick)
    if (flyState.cameraMode === 'cinema' && (autopilot.mode === 'off' || !targeting.target)) {
      store.setCameraMode('chase');
      chase.snap();
    }
    const apCmd = autopilot.update(dt, flight, targeting.target, cmd);

    // Sync lock state to the store only when it actually changes
    const lockState =
      autopilot.mode === 'intercept'
        ? 'intercepting'
        : autopilot.mode === 'formation'
          ? 'formation'
          : targeting.lockedHex
            ? 'soft'
            : 'none';
    if (store.lockedHex !== targeting.lockedHex || store.lockState !== lockState) {
      if (targeting.lockedHex) store.setLock(targeting.lockedHex, lockState);
      else store.clearLock();
    }

    // --- Round 18 (A5 GRAVITY): the BOOST METER ---------------------------
    // Runs HERE, between the autopilot and the model, because it needs both:
    // the autopilot's live mode (which exempts it) and the raw stick (which it
    // meters). Refs + a plain object only — nothing per-frame reaches React.
    //
    // AUTOPILOT IS EXEMPT, wholly: an intercept flies on `speedOverride`,
    // which short-circuits the model's preset expression anyway, and
    // verify-fly-formation / verify-inspect-actions gate the closing speeds it
    // produces. So while the autopilot is engaged the meter neither drains nor
    // blocks — it quietly refills.
    if (BOOST_METER.enabled && !paused) {
      const apOn = autopilot.mode !== 'off';
      const m = boostRef.current;
      // W1 integration (Fable): the meter meters EFFECTIVE boost — held Shift
      // OR the '3' preset (metering only the hold left the preset as an
      // unlimited loophole). The harness fleet opts out wholesale via the
      // sanctioned _boot.js pin (__flyWeatherOverride idiom): with the pin the
      // meter simply never drains, so every frozen gate that cruises at
      // 750 m/s (verify-edge-fx's 40 s ribbon run) is untouched. verify-crash
      // clears the pin deliberately for its meter states.
      const boostInfinite =
        process.env.NODE_ENV === 'development' &&
        typeof window !== 'undefined' &&
        window.__flyBoostInfinite === true;
      const wantsBoost = !flight.cfg.unpowered && (cmd.boost || cmd.speedPreset === 'boost');
      if (wantsBoost && !apOn && m.armed && !boostInfinite) {
        m.frac = Math.max(0, m.frac - dt / BOOST_METER.capacitySec);
        if (m.frac <= 0) m.armed = false;
      } else {
        m.frac = Math.min(1, m.frac + dt / BOOST_METER.regenSec);
        // Hysteresis: without the rearm fraction an empty meter would flicker
        // back on for a single frame, every frame.
        if (!m.armed && m.frac >= BOOST_METER.rearmFrac) m.armed = true;
      }
      flight.boostBlocked = !m.armed && !apOn;
      runtime.boost = m; // {frac, armed} — A4's BoostBar reads this
    }

    // R24 A (FRAME_STEP, recon FL-04) — the fixed-timestep seam.
    // `flight.pos` / `flight.heading` REMAIN THE SIM TRUTH in both arms: the
    // crash detector, the contracts and every harness pose read them. What the
    // flag adds is (a) integration in fixed 1/hz steps so identical inputs give
    // identical trajectories at any frame rate and a long frame catches up
    // instead of dilating time, and (b) an INTERPOLATED pose published as NEW
    // fields for render consumers to opt into. No consumer opts in yet — see
    // scripts/r24-a-pace.md §8c for why that half is not this round's.
    const contactsOn = CRASH.enabled && crashStakesOn();
    const veiled = CLOUD_ARRIVAL_ON && runtime.arrival?.veil > 0;
    if (veiled) crashSys.disarm();
    const playerFlying = !paused && !crashing && autopilot.mode === 'off';
    const checkContact = contactsOn && playerFlying && !operations.grounded &&
      (operations.phase === 'airborne' || operations.phase === 'approach');
    const contactScale = mercatorScale(flight.latDeg);
    const bodySize = cameraModelSize(flight);
    if (checkContact) crashSys.beginStep(flight, contactScale, bodySize);
    const assistedFloor = !checkContact || !crashSys.armed;
    const opsOwnMotion = crashRef.current.state === 'tumbling' || operations.advance(delta, flight, cmd, paused);
    if (opsOwnMotion) {
      if (!paused && flight.dynamics?.active) flight.resetRoll();
      if(frameStep)frameStep.advance(0);
      prevPose.x=flight.pos.x;prevPose.y=flight.pos.y;prevPose.z=flight.pos.z;
      prevAtt.heading=flight.heading;prevAtt.pitch=flight.pitch;prevAtt.bank=flight.bank;
      publishRenderPose(1);
    } else if (worldHeld) {
      // Loading keeps the destination fixed while scene streaming and lighting run.
      if(frameStep)frameStep.advance(0);
      prevPose.x=flight.pos.x;prevPose.y=flight.pos.y;prevPose.z=flight.pos.z;
      prevAtt.heading=flight.heading;prevAtt.pitch=flight.pitch;prevAtt.bank=flight.bank;
      publishRenderPose(1);
    } else if (flight.manualDynamics && !apCmd) {
      // This model owns its bounded 120 Hz clock and render pose.
      flight.step(delta, cmd, assistedFloor);
    } else if (frameStep) {
      const { steps, alpha } = frameStep.advance(delta);
      if (steps === 0) {
        // Not a whole step yet: hold the sim, advance only the render pose.
        publishRenderPose(alpha);
      } else {
        for (let i = 0; i < steps; i++) {
          prevPose.x = flight.pos.x;
          prevPose.y = flight.pos.y;
          prevPose.z = flight.pos.z;
          prevAtt.heading = flight.heading;
          prevAtt.pitch = flight.pitch;
          prevAtt.bank = flight.bank;
          flight.step(frameStep.fixed, apCmd ?? cmd, assistedFloor);
        }
        publishRenderPose(alpha);
      }
    } else {
      flight.step(dt, apCmd ?? cmd, assistedFloor);
    }
    // GATE TO GATE: flight.presentation and the one operations event fan-out.
    runtime.presentation?.update(dt, flight, operations);
    runtime.finishFlight?.frame(dt, { paused: runtime.foot?.on ? halted : paused, worldHeld, opsOwnMotion, apCmd, flyState }); // FINISH LINE; FOOT: the aircraft goes on without its pilot
    // FINISH LINE: the others stand where they are in this very picture, by the clock the own aircraft flies by. From the place
    // of the last one an airliner beside us trembled by metres, and a long lens drew it smeared.
    traffic.frameSec = FINISH_FLIGHT_ON && !photoMode && !runtime.airportWatch?.active ? pictureSec(clock) : null;
    if (traffic.frameSec) traffic.update(traffic.frameSec, flight.pos);

    if(runtime.scenicRun || runtime.adventures?.controller.progress.active)runtime.adventures.tick(dt, engine.worldToGeo(flight.pos), {
      epoch: flyState.warpEpoch, held: paused || photoMode || flyState.screen !== 'flight' || flyState.atlasOpen || flyState.logbookOpen || flyState.adventureOpen || flyState.inspectHex || (typeof document !== 'undefined' && document.hidden),
      bank: flight.bank, speed: flight.speed,
      crashed: crashRef.current.state !== 'idle' || operations.phase === 'crashed',
    });

    runtime.encounters?.tick(dt);

    // --- Round 18 (A5 GRAVITY): CRASH -------------------------------------
    // Sweep only the movement just integrated; a paused frame or a warp
    // cannot become a segment joining two unrelated positions.
    const crash = crashRef.current;
    if (crash.state === 'idle') {
      let hit;
      beginGroundBatch();
      try {
        hit = crashSys.update(paused || veiled ? 0 : dt, {
          enabled: checkContact && !operations.grounded && operations.phase !== 'crashed',
          terrain: !opsOwnMotion || (checkContact && !operations.grounded &&
            surfaceAt(operations, flight.pos.x, flight.pos.z)?.kind !== 'runway'),
          flight, size: bodySize, sampleGround: sampleContactGround,
          satellite: flyState.mapStyle === 'satellite', satBuildings: contactBuildings, mercK: contactScale,
        });
      } finally { endGroundBatch(); }
      if (!hit && checkContact && crashSys.armed && operations.freeRoam && operations.phase === 'crashed') {
        hit = { kind: 'terrain', topY: sampleContactGround(flight.pos.x, flight.pos.z) ?? flight.groundElev };
        operations.warp(flight);
      }
      if (hit && !runtime.finishFlight?.impact(hit)) { // FINISH LINE: true = handled there
        crash.state = 'tumbling';
        crash.t = 0;
        const wet = FLIGHT_IMMERSION_ON && flyState.mapStyle === 'satellite' && hit.kind === 'terrain' &&
          Number.isFinite(hit.x) && !surfaceAt(operations, hit.x, hit.z) && runtime.waterAt?.(hit.x, hit.z) === true;
        crash.kind = wet ? 'water' : hit.kind;
        if (wet) runtime.waterStrike = {
          x:hit.x, y:hit.topY, z:hit.z, k:contactScale, epoch:flyState.warpEpoch,
          heading:flight.heading, speed:flight.speed, length:flight.cfg.lengthM,
        };
        // Capture the track AT IMPACT — the tumble is about to scramble both,
        // and the respawn is measured back along the line you were flying.
        crash.track = { x: flight.pos.x, z: flight.pos.z, heading: flight.heading,
          topY: hit.topY, cruise: flight.cfg.speeds.cruise };
        crash.spinSign = Math.sign(flight.bank) || 1;
        autopilot.disengage(); // nothing flies a wreck
        // Both optional-chained twice: A4 lands juice + the thud in parallel,
        // and this file has to build and behave without either.
        runtime.juice?.onCrash?.(hit.kind);
        runtime.audio?.crashThud?.(wet);
      }
    } else if (!paused && crash.state === 'tumbling') {
      crash.t += dt;
      const S = CRASH.sequence;
      // Ballistic: the spin decays linearly to nothing, the nose falls toward
      // pitchDeg, and speedBleedFrac of the speed goes with it.
      const decay = Math.max(0, 1 - crash.t / S.tumbleSec);
      flight.heading = wrapAngle(
        flight.heading + crash.spinSign * S.spinDegPerSec * DEG2RAD * decay * dt
      );
      flight.pitch = expApproach(flight.pitch, S.pitchDeg * DEG2RAD, 2.2, dt);
      flight.bank = expApproachAngle(flight.bank, crash.spinSign * 1.2, 2.2, dt);
      flight.speed = Math.max(
        0,
        flight.speed - (flight.cfg.speeds.cruise * S.speedBleedFrac * dt) / S.tumbleSec
      );
      flight.turnRate = 0;
      flight.pitchRate = 0;
      if (crash.t >= S.tumbleSec) {
        // --- the cut: flash, respawn, re-arm --------------------------------
        const k = mercatorScale(flight.latDeg);
        const pose = respawnPose(crash.track, flight.groundElev, k, sampleContactGround, contactBuildings);
        const elev = pose.elev;
        flight.pos.set(pose.x, pose.y, pose.z);
        crash.respawn = { y: flight.pos.y, elev };
        flight.heading = crash.track.heading;
        flight.pitch = 0;
        flight.bank = 0;
        flight.resetRoll();
        flight.turnRate = 0;
        flight.pitchRate = 0;
        flight.speed = flight.cfg.speeds.cruise;
        flight.groundElev = elev;
        flight.agl = pose.y - elev;
        flight.armWarpTrim(pose.y);
        input.reset('cruise');
        if (operations.lowSpeed) operations.warp(flight);
        if (frameStep) {
          frameStep.reset();
          Object.assign(prevPose, { x: pose.x, y: pose.y, z: pose.z });
          Object.assign(prevAtt, { heading: flight.heading, pitch: 0, bank: 0 });
          publishRenderPose(1);
        }
        const geo = engine.worldToGeo(flight.pos);
        flight.latDeg = geo.y;
        runtime.geo = geo;
        chase.snap();
        crashSys.disarm(); // you get the full arm delay back, every time
        boostRef.current.frac = 1; // a fresh run starts with a full tank
        boostRef.current.armed = true;
        // The ONLY store write in the whole sequence, and it is what drives
        // CrashFlash (and, once A4 lands, the run summary). Deliberately NOT
        // bumpWarpEpoch: that would fire WarpFlash, snap the weather and reset
        // the far-warp machinery for a 2 km hop. (It also means the airport
        // buzz detector — owned by Contracts.jsx, which resets it on
        // warpEpoch — is NOT reset here. It cannot mint a false pass anyway:
        // a buzz needs two 1 Hz ticks under 140 m AGL and the respawn is at
        // ground + 400 m.)
        useFlyStore.getState().bumpCrashEpoch({ at: Date.now(), kind: crash.kind });
        crash.state = 'recovering';
      }
    } else if (!paused) {
      // 'recovering': the flash is up and the stick stays neutralized while
      // the instructor flies it straight and level out of the cut.
      crash.t += dt;
      if (crash.t >= CRASH.sequence.totalSec) {
        crash.state = 'idle';
        crash.track = null;
      }
    }

    // Floating origin: rebase when the plane strays far from the anchor.
    const dx = flight.pos.x - origin.anchor.x;
    const dz = flight.pos.z - origin.anchor.z;
    if (dx * dx + dz * dz > WORLD.rebaseDistance * WORLD.rebaseDistance) {
      const t0 = performance.now();
      rebase(flight.pos.x, flight.pos.z);
      if (process.env.NODE_ENV === 'development') {
        // The 60-frame stats block may have created __flyStats without
        // these fields — seed them or the counters go NaN.
        const stats = (window.__flyStats ??= {});
        stats.rebases = (stats.rebases ?? 0) + 1;
        stats.maxRebaseMs = Math.max(stats.maxRebaseMs ?? 0, performance.now() - t0);
      }
    }

    // Camera rigs think in absolute coordinates; the camera renders rebased.
    camera.position.x += origin.anchor.x;
    camera.position.z += origin.anchor.z;
    // R25 W0: A FRONT DOOR's title flyby (lib/fly/title-camera.js) installs
    // runtime.titleCam. Leaving the title sets needsSnap so the chase rig
    // hard-cuts onto the plane instead of damping across the orbit radius.
    if (runtime.titleCam?.needsSnap) {
      runtime.titleCam.needsSnap = false;
      chase.snap();
    }
    // GATE TO GATE: one precedence for who drives the camera (lib/fly/camera-mode.js).
    const owner = cameraOwner(runtime, flyState, { photoMode, photoExit: () => photo.handoff(), hasTarget: !!targeting.target, ops: operations });
    if (owner !== 'photo') {
      const wheel = input.consumeZoom();
      if (!paused && !crashing && (owner === 'chase' || owner === 'pilot')) {
        const seat = chase.scroll(wheel, owner === 'pilot', pilotAvailable);
        if (seat !== null) flyState.selectF35View(seat);
      }
    }
    const pilotNow = owner === 'pilot' && pilot.ready;
    const seatCut = pilot.active !== pilotNow;
    if (seatCut) {
      pilot.reset();
      if (!pilotNow) chase.snap();
      cameraTransition.cut();
    }
    pilot.active = pilotNow;
    input.setPilotLook(pilotNow);
    if (pilotExterior.current) pilotExterior.current.visible = !pilotNow;
    runtime.pilotView = pilotNow; // FINISH LINE
    if (owner === 'lounge') {
      runtime.airportWatch.updateCamera(dt, camera);
    } else if (owner === 'foot') {
      runtime.foot.updateCamera(dt, camera); // FINISH_FOOT: the eye of the pilot
    } else if (owner === 'house') {
      runtime.address.updateCamera(dt, camera); // FINISH_ADDRESS: the arrival at a house, and the circle round it
    } else if (owner === 'photo') {
      // Round 17: free orbit around the plane, persistent pose, wheel zoom.
      photo.update(dt, flight, camera, input, mercatorScale(flight.latDeg));
    } else if (owner === 'photo-exit') {
      // Left photo mode by ANY path (P / Esc / the pill / a warp) — hard-cut
      // the chase rig, whose damped world position is stale by exactly the
      // distance flown while composing.
      chase.snap();
      chase.update(dt, renderView(flight), camera, cmd.freeLook, mercatorScale(flight.latDeg), runtime.groundImmersion, paused);
    } else if (owner === 'title') {
      // R25 W0: title orbit, same absolute frame as the cinema rig.
      runtime.titleCam.update(dt, flight, camera, mercatorScale(flight.latDeg), flight.groundElev);
    } else if (owner === 'director') {
      // CAMERA_DIRECTOR (W2 F): shots, beats and cuts.
      runtime.director.update(dt, renderView(flight), camera, { cmd, k: mercatorScale(flight.latDeg), chase, flyState, ops: operations });
    } else if (pilotNow) {
      pilot.update(dt, flight, camera, input, getTrueScaleK(), cmd);
    } else if (owner === 'cinema') {
      cinema.update(
        dt,
        flight,
        targeting.target,
        camera,
        mercatorScale(flight.latDeg),
        flight.groundElev
      );
    } else {
      chase.update(dt, renderView(flight), camera, cmd.freeLook, mercatorScale(flight.latDeg), runtime.groundImmersion, paused); runtime.comeDown?.(camera, renderView(flight)); // ARRIVAL: out of the cloud, still falling
    }
    cameraTransition.update(camera,pilotNow ? 'pilot' : transitionMode(runtime, flyState),flyState.warpEpoch,dt,reduceCameraMotion);
    reviewCamera(camera, flight, mercatorScale(flight.latDeg));
    camera.position.x -= origin.anchor.x;
    camera.position.z -= origin.anchor.z;

    // Mini-planet bend follows the player (rebased frame) — EVERY style is
    // a globe now (per-style radius; FLY_GLOBE_REWORK §1.1). The bend
    // flattens smoothly with altitude (GLOBE.altFlatten): the confined-toy
    // curve at low level, a believable earth-from-cruise above — without
    // it, chasing/warping to someone at FL300 opened a giant void band
    // between the rim and the sky.
    const rpx = flight.pos.x - origin.anchor.x;
    const rpz = flight.pos.z - origin.anchor.z;
    // Publish once before both the aerial feed and material consumers read it.
    setCinemaRenderScale(gl.getPixelRatio());
    updateCinemaFrame(runtime,flyState,dt);
    // CLOUD_CALM: one damped haze ground per frame, read by the aerial pass
    // (below) and the cloud composite; off = the raw ground, untouched.
    if (cloudCalmOn()) stepHazeGround((runtime.hazeGround ??= {}), flight.groundElev, flyState.warpEpoch, dt);
    runtime.cinemaProfile=cinemaOn(flyState)?cinemaProfile(flyState.qualityTier):null;
    updateDaylightDepth(runtime, flyState.mapStyle === 'satellite');
    const cinematicScale = flyState.mapStyle === 'satellite' && satelliteVisualsOn('scale');
    const bendR = cinematicScale ? SATELLITE_VISUALS.scale.bendRadiusM : GLOBE.bendRadiusM[flyState.mapStyle] ?? GLOBE.bendRadiusM.satellite;
    let bendK = cinematicScale ? physicalBendCoefficient(bendR, mercatorScale(flight.latDeg)) : 1 / (2 * bendR);
    const flat = GLOBE.altFlatten;
    const earth=flyState.mapStyle==='satellite'&&flyState.visuals==='enhanced'&&earthHorizonOn();
    if (earth) bendK=earthBend(mercatorScale(flight.latDeg));
    if (flat && !earth) {
      const over = Math.max(0, flight.pos.y - flat.startAltM);
      bendK *= Math.max(flat.minKFrac, Math.pow(2, -over / flat.halfAltM));
    }
    setBend(rpx, rpz, bendK);
    if(!photoMode)runtime.explorerVisualTime=(runtime.explorerVisualTime||0)+dt;
    setSatelliteWaterFrame({ enabled: flyState.mapStyle === 'satellite' && satelliteVisualsOn('water'), timeSec: runtime.explorerVisualTime||0, originX: origin.anchor.x, originZ: origin.anchor.z, sunAz: runtime.sun?.az, sunSinEl: runtime.sun?.sinEl, overcast: runtime.weather?.wx?.overcastT, moonDirection: _moonDir });
    // The aircraft bend variant caps drops against the player's eye level —
    // grounded targets keep the full drop, high targets never sink below us.
    // Round 8.5 (H1) decision: groundElev stays TRUE-frame here even in toy
    // (the alternative was passing the drawn ground so the shader's AGL cap
    // blend matches the render frame — we picked the track-Y transform
    // instead, ONE approach only). Both args must stay in the PLAYER's true
    // frame: uEyeY caps drops against the player's actual eye, and the CPU
    // mirror (airDrop) reads the SAME uniforms, so stems/labels stay glued
    // to the GPU either way. Residual: lifted traffic near the drawn ground
    // reads as "more airborne" by the local lift (≤ 0.7×elev) inside the
    // 150–900m blend band — second-order next to the 420m-at-600m-elev bug
    // the ryd transform fixes.
    setBendEye(runtime.airportWatch?.active || runtime.foot?.on || runtime.address?.view ? camera.position.y : flight.pos.y, groundElevVis(runtime, flight)); // R24 B (GROUND_VIS)

    // R24 D (LOD_CROSSFADE): advance every in-flight tile blend on the frame
    // clock (early-returns after one add when nothing is fading, which is the
    // resting state and the whole flag-off cost).
    tickLodFades(dt);
    markPhase('lod-fade');
    if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
      ((window.__flyStats ??= {}).terra ??= {}).fades = lodStats;
    }

    // Round 12 "Neon Planet": in toy the ground fade band BREATHES with
    // altitude — END chases sqrt(eyeAGL/k)·frac (floored at the static band
    // so the certified low-altitude look is byte-identical), START trails at
    // startGrow of the extension, and the round-8 haze end rides START at
    // its 13/14 ratio so the rim gates hold at every altitude. One damped
    // write into the LIVE uEdgeFade uniform — every consumer (sky dip below,
    // ultra ring, VoidFloor, TownGlow, clouds) reads it via getEdgeFade().
    // Static styles never enter here; their style effect stays the writer.
    const earthBand = earth && earthFade(flyState.qualityPreset, mercatorScale(flight.latDeg));
    const skyFade = earth ? WILD_AIR_ON ? wildWorldFade(earthBand, camera.position.y, mercatorScale(flight.latDeg)) : earthBand
      : WORLD_EDGE.fade[flyState.mapStyle] ?? WORLD_EDGE.fade.satellite;
    const ah = WORLD_EDGE.altHorizon;
    const ahOn = ah?.enabled && ah.byStyle[flyState.mapStyle];
    if (ahOn && flyState.mapStyle === 'satellite') {
      // Round 13 Phase 1: satellite time-of-day + altitude ATMOSPHERE — the
      // rim triple from ONE source (SKY.altAtmo). The edge-fade band stays the
      // static round-11 60/120km (the sky dip below reads its start); only the
      // COLOR, the aerial haze and the fog density move with time-of-day/alt.
      // The altitude term is expApproach-smoothed so a dive can't pop the band;
      // tod tracks slowly (runtime.sun updates on the 60s cadence + on warp).
      const aa = SKY.altAtmo;
      const eyeAgl = visualEyeAgl(runtime, flight); // R24 B (GROUND_VIS)
      const eyeAglVis = eyeAgl;
      const targetAltT = Math.min(
        1,
        Math.max(0, (eyeAgl - aa.aglStartM) / (aa.aglFullM - aa.aglStartM))
      );
      const altT = (satAltTRef.current = expApproach(
        satAltTRef.current ?? targetAltT,
        targetAltT,
        1 / aa.smoothSec,
        dt
      ));
      computeSatAtmo(runtime.sun?.frac ?? 1, altT);
      if (satelliteVisualsOn('atmosphere')) {
        applySatelliteNightRim(_atmoRim, _atmoVoid, runtime.sun);
      }
      // --- Round 16: the WEATHER post-pass ---------------------------------
      // Order is the whole contract. computeSatAtmo has just written the
      // clean time-of-day/altitude rim triple; stepWeather advances the
      // damped state ONE step (this is the app's only stepper — nothing else
      // may call it); applyWeatherAtmo then grey-mixes the SAME scratch
      // triples IN PLACE, before the four writes below consume them. The rim
      // therefore still has exactly one source, which is the round-6 rule.
      // At baseline every one of these is an IEEE identity, so a no-weather
      // satellite frame is bit-for-bit R15.
      const wx = runtime.weather?.wx;
      if (wx) {
        if(!photoMode)stepWeather(wx, runtime.weather.targets, dt);
        applyWeatherAtmo(_atmoRim, _atmoVoid, wx);
      }
      // R25 W0: C SKY may overwrite the rim/void triples IN PLACE with the
      // analytic sky model (after the weather grey-mix, before the four
      // consumers below) so the rim keeps exactly one source (round-6 rule).
      // Stub/Classic: no write.
      _r25Ctx.style = flyState.mapStyle;
      _r25Ctx.tier = flyState.qualityTier;
      _r25Ctx.dt = dt;
      _r25Ctx.scene = scene;
      _r25Ctx.camera = camera;
      _r25Ctx.gl = gl;
      _r25Ctx.flight = flight;
      _r25Ctx.eyeAgl = eyeAgl;
      _r25Ctx.eyeAglVis = eyeAglVis;
      _r25Ctx.altT = altT;
      r25SkyAtmo(runtime, _atmoRim, _atmoVoid, _r25Ctx);
      // (1) scene fog, (2) tile edge-fade + aerial haze target, (3) SkyDome
      // band — all the same rim color; fog density FALLS with altitude to kill
      // the FL300 "wet mirror" murk band.
      scene.fog?.color.setRGB(_atmoRim[0], _atmoRim[1], _atmoRim[2], SRGBColorSpace);
      if (scene.fog) {
        const baseDensity =
          aa.fogDensityBase + (aa.fogDensityHigh - aa.fogDensityBase) * altT;
        // Low visibility thickens the fog (capped in weather-model so a 200m
        // report can never white the world out); fogMul is exactly 1 at
        // baseline, and the base sits far below the cap, so this returns the
        // R15 density unchanged.
        scene.fog.density = wx ? weatherFogDensity(baseDensity, wx) : baseDensity;
        if (process.env.NODE_ENV === 'development' && window.__flyStats?.weather) {
          // The hook owns this object and mutates it in place at 1Hz; patch
          // the one per-frame field onto it rather than replacing it.
          window.__flyStats.weather.fogDensity = scene.fog.density;
        }
      }
      setEdgeFadeRGB(skyFade.startM, skyFade.endM, _atmoRim[0], _atmoRim[1], _atmoRim[2]);
      setDepthHazeRGB(
        SKY.haze.startM,
        SKY.haze.endM,
        _atmoRim[0],
        _atmoRim[1],
        _atmoRim[2],
        // Murk widens the aerial haze as well as the fog (hazeAdd is 0 at
        // baseline → the certified SKY.haze.max).
        // R24 D: under AERIAL_LAW this band is RETIRED (max 0) — its 16-55 km
        // smoothstep IS the second fog, and the law covers 0 → extinction 1 on
        // one continuous function. The band values are still written so every
        // harness that reads them keeps reading them; only the amplitude goes.
        AERIAL_LAW.enabled && !!AERIAL_LAW.styles?.satellite
          ? 0
          : wx ? weatherHazeMax(SKY.haze.max, wx) : SKY.haze.max
      );
      // --- Round 19 (B "DEEPFIELD"): the atmosphere + depth feed ------------
      // Placed HERE on purpose: _atmoRim is final (computeSatAtmo wrote it,
      // applyWeatherAtmo grey-mixed it in place) and the tile band above has
      // just consumed it, so the post pass, the tile haze and the content haze
      // are provably mixing toward ONE colour — the round-6 single-source rule
      // extended to the new channels.
      //
      // ONE master multiplier drives all three of B's visuals: the high-tier
      // requirement (decision 2 — medium/low stay byte-identical to R18) and
      // the fleet pin `__flyAerialOverride` (0 in scripts/_boot.js, the R16
      // weather-pin idiom). At 0 each visual takes its OWN identity path
      // (shader early-out / skipped branch / untouched uniform), so a pinned
      // frame is bit-identical to R18 rather than merely close — which is what
      // lets every frozen satellite pixel gate keep its numbers.
      const highTier = effectsTier === 'high' || immersiveOn('lighting');
      // R24 D: the fleet PIN is split out of the tier gate because the law runs
      // at medium/low too — the pin must still reach it, the tier gate must
      // not. `aerialGate` below is bit-identical to the R21 expression.
      let aerialPin = 1;
      if (
        process.env.NODE_ENV === 'development' &&
        typeof window !== 'undefined' &&
        window.__flyAerialOverride != null
      ) {
        aerialPin = window.__flyAerialOverride;
      }
      let aerialGate = (highTier ? 1 : 0) * aerialPin;

      // --- R24 D (A8): the NIGHT RAMP -------------------------------------
      // recon A8: the post pass mixes 0.55 toward the rim with NO sun term, at
      // deep night included — and the deep-night rim is #101a30, so the same
      // 0.55 DARKENS distant terrain instead of hazing it. The multiplier is
      // the EXACT SAT_BUILDINGS.night curve the city windows come up on, so
      // the atmosphere fades out on the same clock the lights arrive on. It is
      // exactly 1 at frac >= dayFrac (noon keeps 0.55 bit-for-bit) and exactly
      // 0 at frac 0. CPU multiply on an existing uniform: no shader text, no
      // key move, and it is gated on its OWN flag so it can ship without the
      // law (verify-atmo-law gates all three properties as a pure function).
      let atmoNightMul = 1;
      if (AERIAL_LAW.nightRamp) {
        const nr = AERIAL_LAW.night;
        const nt = Math.min(1, Math.max(0, 1 - (runtime.sun?.frac ?? 1) / nr.dayFrac));
        atmoNightMul = 1 - nt ** nr.gamma;
      }

      // --- R24 D (AERIAL_LAW): the single atmosphere law -------------------
      // ONE analytic f(distance, height, sunDir), evaluated per material at
      // medium/low and as the post pass at high, out of ONE module over ONE
      // uniform block. What it replaces: a 0.8-14 km post band (3-D from the
      // camera, exp height falloff) handing off to a 16-55 km tile band (XZ
      // from the bend centre, no height term) across a 2 km window where the
      // total mix is mathematically CONSTANT — and nothing at all inside 16 km
      // on medium/low. See scripts/r24-d-atmos.md §1.1 for the measured table.
      //
      // SATELLITE ONLY. Toy keeps its certified TOY.haze on the strength-0
      // identity path: every symptom L4 names is a satellite symptom, and
      // moving Neon would move every certified Neon pixel gate for no defect.
      const lawOn = AERIAL_LAW.enabled && !!AERIAL_LAW.styles?.satellite;
      if (lawOn) {
        camera.updateMatrixWorld();
        const lm = camera.matrixWorld.elements;
        const ls = runtime.sun;
        // The SAME basis setHillDir is fed (R16 hour-angle convention), so the
        // Mie forward lobe points where the hillshade thinks the sun is.
        const lawEl = ls && immersiveOn('lighting') ? Math.asin(Math.min(1, Math.max(-1, ls.sinEl))) : ls?.el;
        const lcos = ls ? Math.cos(lawEl) : 0;
        const lb = AERIAL_LAW.beta;
        // Tier split: at high the post pass owns the law and the materials read
        // 0; at medium/low the reverse. Never both — that is what makes "one
        // law" true at the pixel rather than only in the source.
        const immersiveHaze = immersiveOn('lighting') ? 0.65 * immersiveLighting(runtime.sun, wx).haze : 1;
        const lawK = AERIAL_LAW.strength * aerialPin * atmoNightMul * immersiveHaze;
        setAtmoLaw({
          eye: [lm[12], lm[13], lm[14]],
          sunDir: ls ? [-Math.sin(ls.az) * lcos, Math.sin(lawEl), Math.cos(ls.az) * lcos] : [0, 1, 0],
          groundY: flight.groundElev,
          beta: [lb.base * lb.tilt[0], lb.base * lb.tilt[1], lb.base * lb.tilt[2]],
          scaleH: AERIAL_LAW.scaleHM,
          eyeH: Math.max(0, lm[13] - flight.groundElev),
          rimSRGB: _atmoRim,
          sunTintSRGB: _ATMO_SUN_TINT,
          mieK: AERIAL_LAW.mie.k,
          mieG: AERIAL_LAW.mie.g,
          strength: highTier ? 0 : lawK,
          postStrength: highTier ? lawK : 0,
        });
      } else {
        clearAtmoLaw();
      }

      // (a) the depth post pass. Feeds the camera basis from matrixWorld — the
      // chase/cinema/photo rigs updated it ~40 lines above and the composer
      // renders at priority 1, so these values are this frame's, not last's.
      if ((AERIAL_PERSPECTIVE.enabled && aerialGate > 0) || (lawOn && getAtmoLaw().postStrength > 0)) {
        camera.updateMatrixWorld();
        const me = camera.matrixWorld.elements;
        // R24 D (A8): the night ramp multiplies the EXISTING uniform. Under
        // AERIAL_LAW the pass reads its gate from the law instead (this value
        // is kept in sync so verify-aerial's strength introspection still
        // reports what is on screen).
        _aerialFeed.strength = lawOn
          ? getAtmoLaw().postStrength
          : AERIAL_PERSPECTIVE.maxMix * aerialGate * atmoNightMul;
        if (!lawOn && immersiveOn('lighting')) _aerialFeed.strength *= 0.65 * immersiveLighting(runtime.sun, wx).haze;
        _aerialFeed.startM = AERIAL_PERSPECTIVE.startM;
        _aerialFeed.endM = AERIAL_PERSPECTIVE.endM;
        _aerialFeed.heightFalloffM = AERIAL_PERSPECTIVE.heightFalloffM;
        _aerialFeed.rim[0] = _atmoRim[0];
        _aerialFeed.rim[1] = _atmoRim[1];
        _aerialFeed.rim[2] = _atmoRim[2];
        _aerialFeed.camRight[0] = me[0];
        _aerialFeed.camRight[1] = me[1];
        _aerialFeed.camRight[2] = me[2];
        _aerialFeed.camUp[0] = me[4];
        _aerialFeed.camUp[1] = me[5];
        _aerialFeed.camUp[2] = me[6];
        _aerialFeed.camZ[0] = me[8];
        _aerialFeed.camZ[1] = me[9];
        _aerialFeed.camZ[2] = me[10];
        _aerialFeed.camPos[0] = me[12];
        _aerialFeed.camPos[1] = me[13];
        _aerialFeed.camPos[2] = me[14];
        // Live FOV: the speed/boost kick animates it, and a stale tangent
        // would skew the reconstructed distance exactly when the world is
        // moving fastest.
        _aerialFeed.tanHalfFov = Math.tan(camera.fov * 0.5 * DEG2RAD);
        // The EFFECTIVE bend (altFlatten already applied) straight from the
        // uniforms the GPU is about to use — the airDrop/horizonFade idiom, so
        // the un-bend in the shader can never drift from the bend in the scene.
        const bnd = getBend();
        _aerialFeed.bendCx = bnd.cx;
        _aerialFeed.bendCz = bnd.cz;
        _aerialFeed.bendK = bnd.k;
        _aerialFeed.groundY = hazeGroundY(runtime, flight.groundElev);
        _aerialFeed.livingAir = !lawOn && immersiveOn('lighting')
          ? livingAirProfile(wx, flight.latDeg) : null;
        setAerial(_aerialFeed);
      } else {
        clearAerial();
      }

      // (b) the in-shader CONTENT haze (sat buildings + skyline). Ships OFF —
      // at high tier the post pass above already hazes these exact pixels from
      // the same depth buffer, and running both double-hazes the mid band. The
      // term exists for medium/low, where no post pass runs; see the
      // AERIAL_PERSPECTIVE.content header.
      //
      // R22 W2 (Fable arbitration, the plan §5.4 mechanism): D DEPTH measured
      // the §5.4 flip as-written to be a NO-OP — this branch was gated on
      // `aerialGate`, which is highTier-only, so the content term could never
      // arm at the tiers it exists FOR, and `content.minTier` was read
      // nowhere in the tree. The content haze now carries its OWN gate: armed
      // at tiers >= content.minTier where the post pass is NOT running
      // (highTier stays excluded — R19's double-haze finding), still zeroed
      // by the `__flyAerialOverride` fleet pin exactly like the post pass.
      // Defaults unchanged here (enabled:false) — the §5.4 flip is consumed
      // at W3 with its medium-tier A/B.
      const ch = AERIAL_PERSPECTIVE.content;
      const _tierRank = { low: 0, medium: 1, high: 2 };
      let contentGate =
        ch.enabled &&
        !highTier &&
        (_tierRank[effectsTier] ?? 0) >= (_tierRank[ch.minTier] ?? 2)
          ? 1
          : 0;
      if (
        process.env.NODE_ENV === 'development' &&
        typeof window !== 'undefined' &&
        window.__flyAerialOverride != null
      ) {
        contentGate *= window.__flyAerialOverride;
      }
      // R23 (A NIGHT-TRUTH, F1) — THE NIGHT TERM THIS HAZE NEVER HAD.
      //
      // Measured defect (scripts/r23-a-tiernight.json): the content haze reads
      // 0.55 at sunFrac 0 and 0.55 at sunFrac 1 — its strength is a pure
      // function of distance. By day the mix target is the bright rim and that
      // is correct aerial perspective; at night `_atmoRim` is the deep-night
      // keyframe #101a30, so the same 0.55 washes the city — and its injection
      // site is after the lighting chunks on gl_FragColor, so it takes the
      // emissive window light down with it. Armed at medium/low only, where
      // the night windows are ALREADY off, on a term the whole harness fleet
      // reads as 0 (see the NIGHT_TRUTH_R23 header for the paired proof).
      //
      // Retire it on the SAME ramp the windows and the road network arrive on,
      // so the two hand off instead of fighting. retire 1 ⇒ exactly 0 at deep
      // night = R21's certified state; noon is untouched by arithmetic.
      const hn = NIGHT_TRUTH_R23.enabled && NIGHT_TRUTH_R23.hazeNight.enabled
        ? NIGHT_TRUTH_R23.hazeNight
        : null;
      if (hn && contentGate > 0) {
        const nightT =
          Math.min(1, Math.max(0, 1 - (runtime.sun?.frac ?? 1) / hn.dayFrac)) ** hn.gamma;
        contentGate *= 1 - hn.retire * nightT;
      }
      if (contentGate > 0) {
        setSatContentHaze(
          ch.startM,
          ch.endM,
          _atmoRim[0],
          _atmoRim[1],
          _atmoRim[2],
          ch.max * contentGate
        );
      } else {
        setSatContentHaze(ch.startM, ch.endM, 0, 0, 0, 0);
      }

      // (c) the SAT_QUILT tile grade. Esri's mosaic seams are a CRUISE
      // artifact — at 300 m you are inside one capture and the seams are off
      // screen, while the hillshade/micro-detail contracts own that band. So
      // the grade fades IN with eye AGL and is exactly 0 below inAglM, which is
      // also what keeps verify-sat-depth's low-altitude crops untouched.
      //
      // R24 (C, MOTION_R24.grades — ON): the input is now the DAMPED ground.
      // This is a UNIFORM write over the tile imagery — desaturation plus luma
      // flatten — so when the raw DEM sample steps (R22 measured ~384 m/frame
      // as it refines under the aircraft) it repaints EVERY ground pixel on one
      // frame, with no geometry change and no draw-count change. That is why
      // nothing in the fleet can see it: draw gates and censuses are blind to a
      // uniform, and every satellite pixel gate FREEZES the flight — a frozen
      // aircraft has a settled groundElev. It is the strongest candidate this
      // round owns for the user's "the satellite ground plane itself glitches".
      // The four sibling content layers have read `groundElevVis` since R22;
      // this makes the ground plane agree with the things standing on it.
      if (SAT_QUILT.enabled && aerialGate > 0) {
        let qt = Math.min(
          1,
          Math.max(0, (eyeAglVis - SAT_QUILT.inAglM) / (SAT_QUILT.outAglM - SAT_QUILT.inAglM))
        );
        qt = qt * qt * (3 - 2 * qt);
        const q = qt * aerialGate;
        setQuiltGrade(SAT_QUILT.desatMax * q, SAT_QUILT.lumaFlatten * q);
        // R24 (C review fix C1): the trace channel's only write outside the dev
        // block at the foot of this callback, and it carries the SAME predicate
        // as the publish site there — deliberately, for two reasons. The
        // NODE_ENV half is what makes the `_motionTrace` header's "compiled out
        // of production" claim literally true (the bundler folds the constant
        // and drops the branch), rather than true-of-eleven-writes-and-not-two.
        // The armed half is a correctness property, not a saving: sharing the
        // test with the READER is what guarantees the published `quilt` is THIS
        // frame's value and never whatever the last armed frame left behind.
        // The predicate is repeated in the else arm rather than hoisted so the
        // production expression above stays byte-identical to what shipped.
        if (process.env.NODE_ENV === 'development' && window.__flyMotionTrace) {
          _motionTrace.quilt = SAT_QUILT.desatMax * q;
        }
      } else {
        setQuiltGrade(0, 0);
        if (process.env.NODE_ENV === 'development' && window.__flyMotionTrace) {
          _motionTrace.quilt = 0;
        }
      }
      setSkyAtmo(_atmoRim[0], _atmoRim[1], _atmoRim[2], _atmoVoid[0], _atmoVoid[1], _atmoVoid[2]);
      // R19 scaffolding (Fable): the SkyDome sun feed for D GOLDENHOUR's
      // golden-hour lobe. The stub is a no-op until D implements; the gate
      // keeps this line a byte-noop while SKY_DUSK ships disabled.
      if (SKY_DUSK.enabled) {
        const s19 = runtime.sun;
        if (s19) setSkySun(s19.az, s19.el, s19.frac);
      }
      // The overcast LID: the rim triple (already grey-mixed above) at the
      // horizon, darkened toward the zenith — a real ceiling is dimmest
      // overhead. overcastT 0 → the dome's mix() is an exact no-op.
      if (wx) {
        const zk = SKY_LIVE.overcastLid.zenithK;
        _lidZenith[0] = _atmoRim[0] * zk;
        _lidZenith[1] = _atmoRim[1] * zk;
        _lidZenith[2] = _atmoRim[2] * zk;
        setSkyWeather(
          wx.overcastT,
          _atmoRim[0],
          _atmoRim[1],
          _atmoRim[2],
          _lidZenith[0],
          _lidZenith[1],
          _lidZenith[2]
        );
      } else {
        clearSkyWeather();
      }
      // Weather dims the LIGHT too — an overcast day is flat, not just grey.
      // Both multiply the STASHED day-cycle base (never each other), so the
      // 60s cadence and this per-frame write can't compound. At overcastT 0
      // the multiplier is exactly 1 and the intensity is the day cycle's.
      const ocDim = wx ? 1 - SKY_LIVE.weatherDim.sun * wx.overcastT : 1;
      if (sunRef.current && sunBaseRef.current != null) {
        sunRef.current.intensity = sunBaseRef.current * ocDim;
      }
      if (hemiRef.current && hemiBaseRef.current != null) {
        hemiRef.current.intensity = hemiBaseRef.current * ocDim;
      }
      if (immersiveOn('lighting')) {
        const light = immersiveLighting(runtime.sun, wx);
        if (sunRef.current) sunRef.current.intensity = light.sun;
        if (hemiRef.current) hemiRef.current.intensity = light.fill;
        runtime.immersiveLighting = light;
      }
    } else if (ahOn) {
      // Round 12 "Neon Planet" (TOY): the ground fade band BREATHES with
      // altitude — END chases sqrt(eyeAGL/k)·frac (floored at the static band
      // so the certified low-altitude look is byte-identical), START trails at
      // startGrow of the extension, and the round-8 haze end rides START at its
      // 13/14 ratio so the rim gates hold at every altitude. One damped write
      // into the LIVE uEdgeFade uniform — every consumer (sky dip below, ultra
      // ring, VoidFloor, TownGlow, clouds) reads it via getEdgeFade(). UNCHANGED
      // from R12 (satellite takes its own branch above); clearSkyAtmo hands the
      // dome back to its PALETTE props. Round 16: clearSkyWeather goes with it
      // — the overcast lid is a satellite-only channel, and leaving a stale
      // value behind would put someone else's ceiling over the Neon world.
      clearSkyAtmo();
      clearSkyWeather();
      // Round 19 (B): the three satellite-only atmosphere channels are LIVE
      // uniforms shared with the toy programs (the tile material compiles the
      // same hillshade patch in both styles), so leaving a stale satellite
      // value behind would put a satellite grade on the Neon world — the exact
      // class of bug clearSkyWeather was added for in R16.
      clearAerial();
      clearAtmoLaw(); // R24 D: the law's uniforms are shared with the toy programs
      setQuiltGrade(0, 0);
      setSatContentHaze(AERIAL_PERSPECTIVE.content.startM, AERIAL_PERSPECTIVE.content.endM, 0, 0, 0, 0);
      const target = groundHorizonTargetM(ah, skyFade.endM, ah.maxM);
      const endM = (edgeFadeEndRef.current = expApproach(
        edgeFadeEndRef.current ?? skyFade.endM,
        target,
        1 / ah.smoothSec,
        dt
      ));
      const startM = skyFade.startM + (endM - skyFade.endM) * ah.startGrow;
      setEdgeFade(startM, endM, GLOBE.rim[flyState.mapStyle] ?? GLOBE.rim.toy);
      setDepthHaze(
        TOY.haze.startM,
        (startM * TOY.haze.endM) / skyFade.startM,
        TOY.haze.color,
        TOY.haze.max
      );
    } else {
      clearSkyAtmo();
      clearSkyWeather();
      clearAerial(); // round 19 (B): same reason as the toy branch above
      clearAtmoLaw(); // R24 D: same reason
      setQuiltGrade(0, 0);
      setSatContentHaze(AERIAL_PERSPECTIVE.content.startM, AERIAL_PERSPECTIVE.content.endM, 0, 0, 0, 0);
    }

    // Sky horizon follows the bent rim: dip = depression angle (as vDir.y)
    // of the point where the ground starts melting into the rim color —
    // eye height + bend drop at the fade start, over that distance. The
    // dome's gradient lands exactly where the terrain visually ends.
    // Round 12: reads the LIVE band (altitude-extended in toy; the static
    // style constants elsewhere — identical output there). The >1e8 guard
    // covers the pre-style-effect boot frame (uniform boots "disabled").
    const liveFadeStart = getEdgeFade().startM;
    const dipStartM = liveFadeStart > 1e8 ? skyFade.startM : liveFadeStart;
    const eyeAgl = visualEyeAgl(runtime, flight); // R24 B (GROUND_VIS)
    const rimDrop = dipStartM * dipStartM * bendK + eyeAgl;
    setSkyDip(rimDrop / Math.hypot(rimDrop, dipStartM));
    // R24 (C, MOTION_R24.grades — ON): the damped sibling, for the micro-detail
    // grade below ONLY. `rimDrop` above keeps the RAW value on purpose: the sky
    // dip is where the DRAWN ground meets the dome, and the drawn ground is
    // bent off the true eye height (setBendEye is fed raw too, two blocks up),
    // so damping it would open a seam between the terrain and the sky — the
    // exact class of bug this round is closing, inverted. Flag off ⇒ identical.
    const eyeAglVis = motionSubOn('grades')
      ? Math.max(0, flight.pos.y - groundElevVis(runtime, flight))
      : eyeAgl;

    // Round 13 (P4): low-AGL ground micro-detail. The noise-grain uniform fades
    // IN below HILLSHADE.micro.inAglM and OUT by outAglM (satellite only; the
    // SKY.altAtmo eyeAgl pattern), tier-gated (low → 0). Pure uniform write —
    // 0 above the band / off-satellite compiles the term to a ×1.0 no-op.
    //
    // R24 (C, MOTION_R24.grades — ON): reads the DAMPED ground for the same
    // reason SAT_QUILT does. This is the OTHER whole-ground-plane uniform, and
    // it lives in the low-AGL band (mc.inAglM/outAglM) where a raw DEM step is
    // proportionally largest — the noise grain switched on or off across the
    // entire terrain in a single frame. Flag off ⇒ the verbatim raw input.
    const mc = HILLSHADE.micro;
    const microMax =
      flyState.mapStyle === 'satellite'
        ? (mc.strengthByTier[flyState.qualityTier] ?? 0)
        : 0;
    let mt = Math.min(1, Math.max(0, (eyeAglVis - mc.inAglM) / (mc.outAglM - mc.inAglM)));
    mt = mt * mt * (3 - 2 * mt);
    let microStrength = microMax * (1 - mt);
    // Dev A/B handle (like __flySunOverride): pin micro-detail strength for the
    // off/on evidence pair. Ignored in production.
    if (
      process.env.NODE_ENV === 'development' &&
      typeof window !== 'undefined' &&
      window.__flyMicroOverride != null
    ) {
      microStrength = window.__flyMicroOverride;
    }
    setMicroDetail(microStrength);

    // Toon shadow sun rides with the player (small ortho frustum). Round 8:
    // it follows the style's KEY light (MOODS lightDir) — toy's moon, not
    // the day sun — so shadows agree with the moonlit shading.
    const sun = sunRef.current;
    if (sun) compactDepthShadowTarget(sun.shadow, gl.shadowMap.type);
    if (sun && flyState.mapStyle === 'satellite' && immersiveOn('lighting')) {
      // Three does not resize an existing shadow target when mapSize changes.
      // Retire it before this frame's draw so tier telemetry reflects real GPU cost.
      const shadow=sun.shadow,map=shadow.map;
      if (map && (map.width!==shadowRig.mapSize || map.height!==shadowRig.mapSize)) {
        map.dispose();shadow.map=null;shadow.needsUpdate=true;
      }
    }
    if (sun && TOY.shadows && flyState.mapStyle === 'toy') {
      const dir = (MOODS[flyState.mapStyle] ?? MOODS.satellite).lightDir;
      let tx = rpx;
      let ty = flight.pos.y;
      let tz = rpz;
      // R24 C (SHADOW_CALM): snap the follow target to a whole shadow texel.
      // Same rig, same frustum, same tap count — the map just stops
      // re-rasterising into a shifted grid every frame.
      if (SHADOW_CALM.enabled && SHADOW_CALM.texelSnap) {
        const sp = snapToShadowTexel(sun, tx, ty, tz, runtime.shadowRadiusM ?? shadowRigRef.current.radiusM, shadowRigRef.current.mapSize);
        if (sp) {
          tx = sp.x;
          ty = sp.y;
          tz = sp.z;
        }
      }
      sun.position.set(tx + dir[0] * 2500, ty + dir[1] * 2500, tz + dir[2] * 2500);
      sunTarget.position.set(tx, ty, tz);
      sunTarget.updateMatrixWorld();
    } else if (
      sun &&
      flyState.mapStyle === 'satellite' &&
      // R24 C (ONE_SUN, recon L3): the key light follows runtime.sun at EVERY
      // tier. Before this the position write lived INSIDE the high-tier shadow
      // gate, so medium and low satellite kept MOODS.satellite.lightDir — the
      // kloofendal HDRI's brightest texel, [0.555, 0.742, 0.377] — as "the
      // sun", all day and all night, while the hillshade, the dome lobe and the
      // HDRI each pointed somewhere else. Only the SHADOW-CAMERA props keep the
      // high-tier gate (they are JSX, already driven by satShadowsOn), so this
      // adds no shadow pass anywhere. Flag off = the R21 condition exactly.
      (ONE_SUN.enabled || satShadowRef.current)
    ) {
      // Round 19 (B): the SATELLITE shadow rig — the same small-ortho follow,
      // with two deliberate differences from the toy moon.
      // (1) It centres on the GROUND under the player, not on the player.
      //     Satellite casters are ground-bound content; a player-centred
      //     frustum at FL300 would float 9 km above every building and shadow
      //     precisely nothing (the toy rig gets away with it because the toy
      //     world is a low-altitude experience).
      // (2) The sun elevation is FLOORED at SAT_SHADOWS.minElRad. As el → 0 the
      //     light lies down parallel to the ground: shadow length runs away to
      //     infinity, the 1500 m frustum stops containing anything useful, and
      //     a grazing frustum is exactly where depth precision fails and acne
      //     appears. The hillshade applies the same floor for the same reason.
      const ss = runtime.sun;
      if (ss) {
        // R24 C (ONE_SUN): the key's ELEVATION becomes the TRUE one.
        // `runtime.sun.el` is clamped into the HILLSHADE band [8.6°, 51.6°] —
        // a RELIEF-LEGIBILITY device (never flatten at noon, never graze at
        // night), not a fact about where the sun is. Using it as the key
        // direction capped every summer noon at 51.6° while the dome's golden
        // lobe used the unclamped truth, which is two of the four suns L3
        // counts. The grazing floor is kept, but ONLY while the shadow camera
        // is actually casting: it exists because a near-horizontal ortho
        // frustum stops containing anything and is where depth precision
        // fails, which is a statement about the shadow map, not about light.
        let el;
        if ((ONE_SUN.enabled || immersiveOn('lighting')) && Number.isFinite(ss.sinEl)) {
          const trueEl = Math.asin(Math.min(1, Math.max(-1, ss.sinEl)));
          el = satShadowRef.current ? Math.max(SAT_SHADOWS.minElRad, trueEl) : trueEl;
        } else {
          el = Math.max(SAT_SHADOWS.minElRad, ss.el);
        }
        const cosEl = Math.cos(el);
        // The SAME basis setHillDir is fed, so a cast shadow and the hillshade
        // it falls across can never disagree about where the sun is.
        const gy = Number.isFinite(runtime.groundElevVis) ? runtime.groundElevVis : flight.groundElev;
        const d = SAT_SHADOWS.distM;
        let kx = -Math.sin(ss.az) * cosEl;
        let ky = Math.sin(el);
        let kz = Math.cos(ss.az) * cosEl;
        // R24 C (ONE_SUN): THE MOON KEY. Below the horizon `el` is floored at
        // SAT_SHADOWS.minElRad, so the R21 key sat 8.6° above the horizon at
        // the SOLAR azimuth — i.e. the night key came from the side of the sky
        // the sun set on, while SkyDome hangs the moon disc anti-solar
        // (moonDirFromSun) and the tracer/window night ramps key off the same
        // moon. Blend the DIRECTION over [fadeStartDeg, fadeFullDeg] of TRUE
        // elevation (runtime.sun.el is CLAMPED and cannot go negative — the R19
        // lesson), then renormalise so the light never degenerates mid-blend.
        // Colour and intensity are untouched: keyColor.night is already
        // moonlight-cool and verify-sun's intensity contract holds unmoved.
        if (ONE_SUN.enabled && Number.isFinite(ss.sinEl)) {
          const elDeg = trueElevationDeg(ss.sinEl);
          const mk = moonBlendK(elDeg); // R24 C: shared with the hill cadence
          if (mk > 0) {
            moonDirFromSun(ss.az, _moonKeyDir);
            kx += (_moonKeyDir[0] - kx) * mk;
            ky += (_moonKeyDir[1] - ky) * mk;
            kz += (_moonKeyDir[2] - kz) * mk;
            const kl = Math.hypot(kx, ky, kz) || 1;
            kx /= kl;
            ky /= kl;
            kz /= kl;
          }
          _sunAudit.moonK = mk;
          _sunAudit.elDeg = elDeg;
          // R24 C: stash the MOON VECTOR the key actually blended toward, from
          // the same array it was read out of — four assignments, no trig. The
          // az/el conversion happens in the dev-only stats block, so production
          // pays nothing for the instrument.
          _sunAudit.moonValid = mk > 0;
          _sunAudit.moonX = _moonKeyDir[0];
          _sunAudit.moonY = _moonKeyDir[1];
          _sunAudit.moonZ = _moonKeyDir[2];
        }
        if (immersiveOn('lighting')) setHillDir(kx, ky, kz);
        let tx = rpx;
        let ty = gy;
        let tz = rpz;
        const focus = shadowFocusRef.current;
        if (nearGroundOn('shading') && satShadowRef.current) {
          camera.updateMatrixWorld();
          resolveShadowFocus(focus.desired, { playerX: rpx, playerZ: rpz, groundY: gy,
            camera, radiusM: runtime.shadowRadiusM ?? shadowRigRef.current.radiusM });
        } else {
          focus.desired.dx = focus.desired.dz = 0;
        }
        const focusK = focus.epoch === flyState.warpEpoch ? 1 - Math.exp(-Math.min(dt, 0.1) / 0.35) : 1;
        focus.dx += (focus.desired.dx - focus.dx) * focusK;
        focus.dz += (focus.desired.dz - focus.dz) * focusK;
        const maxFocus = (runtime.shadowRadiusM ?? shadowRigRef.current.radiusM) * 0.6;
        const focusLength = Math.hypot(focus.dx, focus.dz);
        if (focusLength > maxFocus) {
          focus.dx *= maxFocus / focusLength; focus.dz *= maxFocus / focusLength;
        }
        focus.epoch = flyState.warpEpoch;
        tx += focus.dx;
        tz += focus.dz;
        // R24 C (SHADOW_CALM): texel snap, and ONLY while the shadow camera is
        // actually casting — with ONE_SUN the key-light branch now runs at every
        // tier, and quantising a light that renders no shadow map would be
        // arithmetic nobody reads.
        if (SHADOW_CALM.enabled && SHADOW_CALM.texelSnap && satShadowRef.current) {
          const sp = snapToShadowTexel(sun, tx, ty, tz, runtime.shadowRadiusM ?? shadowRigRef.current.radiusM, shadowRigRef.current.mapSize);
          if (sp) {
            tx = sp.x;
            ty = sp.y;
            tz = sp.z;
          }
        }
        sun.position.set(tx + kx * d, ty + ky * d, tz + kz * d);
        publishGroundShadowFocus(runtime, tx, ty, tz, focus.dx, focus.dz);
        sunTarget.position.set(tx, ty, tz);
        sunTarget.updateMatrixWorld();
        _sunAudit.az = ss.az;
        _sunAudit.live = true;
      }
    }

    if (graphicsReviewOn()) {
      if (process.env.NODE_ENV !== 'development') gl.info.autoReset = false;
      const review = (window.__graphicsReview ??= { nextAt: 0 });
      if (performance.now() >= review.nextAt) {
        review.nextAt = performance.now() + 500;
        Object.assign(review, { drawCalls: gl.info.render.calls, triangles: gl.info.render.triangles,
          textures: gl.info.memory.textures, geometries: gl.info.memory.geometries,
          programs: gl.info.programs.length, tier: flyState.qualityTier, effectsTier,
          dpr: gl.getPixelRatio(), buildings: runtime.satBuildings?.stats,
          roads: runtime.satRoads?.stats, skyline: runtime.satSkyline?.stats,
          parcels: runtime.parcelSettle,
          shadowCoverage: runtime.shadowCoverage, shadowFocus: runtime.shadowFocus,
          shadowRadiusM: runtime.shadowRadiusM,
          ao: runtime.aoPass ? { radius: runtime.aoPass.configuration.aoRadius, intensity: runtime.aoPass.configuration.intensity, enabled: effectsTier === 'high' } : null,
          skylineCoveredTiles: runtime.satSkyline?.material.userData.architecture?.uniforms.uArchitectureTileCount?.value,
          cinematic: satelliteVisualsOn(),
          immersive: immersiveOn() ? { revision: IMMERSIVE.revision, lighting: runtime.immersiveLighting, clouds: runtime.immersiveClouds, shadowSize: shadowRig.mapSize, shadows: satShadowsOn } : null,
          terrain: runtime.terraStats,
          sun: runtime.sun, weather: runtime.weather?.wx, aglM: flight.pos.y - flight.groundElev });
      }
      if (process.env.NODE_ENV !== 'development') gl.info.reset();
    }
    // Discrete store sync only when the preset actually changes.
    const fighterControls = flight.fighterControls && !crashing && autopilot.mode === 'off';
    if (store.fighterControls !== fighterControls) useFlyStore.setState({ fighterControls });
    if (store.speedPreset !== cmd.speedPreset) store.setSpeedPreset(cmd.speedPreset);

    if (process.env.NODE_ENV === 'development') {
      // R24 (C MOTION-STATE) — THE AGL-DIVERGENCE TRACE, per frame, opt-in.
      //
      // The R24 Wave-1 finding is that the two ground truths in this frame
      // disagree — the visuals ride a damped `groundElevVis` while the raw DEM
      // sample under the aircraft steps by whole levels at speed — and no
      // existing instrument can see it, because every frozen-pose pixel gate
      // has a SETTLED groundElev by construction. A trace needs per-FRAME
      // resolution (a single-frame delta is the whole claim), so this cannot
      // ride the 60-frame block or the 2 Hz night beat. It costs one property
      // read per frame unless a probe has armed it, and nothing at all in a
      // production build. scripts/r24-c-agl.js is the only consumer.
      if (window.__flyMotionTrace) {
        _motionTrace.t = performance.now();
        _motionTrace.x = flight.pos.x;
        _motionTrace.y = flight.pos.y;
        _motionTrace.z = flight.pos.z;
        _motionTrace.elevRaw = flight.groundElev;
        _motionTrace.elevVis = runtime.groundElevVis ?? flight.groundElev;
        _motionTrace.aglRaw = eyeAgl;
        _motionTrace.aglVis = eyeAglVis;
        _motionTrace.micro = microStrength;
        _motionTrace.camTileZ = runtime.terraStats?.camTileZ ?? 0;
        window.__flyMotionTrace(_motionTrace); // the probe copies out; never retains
      }
      // The EffectComposer's per-pass renders reset gl.info mid-frame —
      // accumulate manually so calls/triangles cover the WHOLE frame.
      if (gl.info.autoReset) gl.info.autoReset = false;
      if (frameCount.current % 60 === 0) {
        const stats = (window.__flyStats ??= {});
        stats.drawCalls = gl.info.render.calls; // previous frame's totals
        stats.triangles = gl.info.render.triangles;
        stats.traffic = traffic.size;
        stats.bendK = bendK; // EFFECTIVE k — harnesses project like LabelCanvas
        // Round 12: the LIVE (smoothed) ground fade band — verify-neon-alt
        // gates on these (static 14000/26000 at spawn; ~47k/82k at cruise).
        const ef = getEdgeFade();
        stats.edgeFadeStartM = ef.startM;
        stats.groundHorizonM = ef.endM;
        stats.aircraft = aircraftStat; // round 17: verify-hangar reads this
        // R24 C: NINE decimals on every DIRECTION VECTOR, and that is a
        // contract, not a taste. A unit component quantised to 1e-6 moves the
        // azimuth derived from it by up to 4.05e-5 / cos(el) DEGREES — bigger
        // than the 1e-6 deg agreement this instrument exists to demonstrate, so
        // at toFixed(6) the reported disagreement was the ROUNDING, not the
        // rig: the app's key and hill azimuths are bit-identical as float64 at
        // every leg (measured 0.00e+0; see scripts/r24-c-light.md). At nine the
        // artifact is ~3e-8 deg and the 1e-6 deg contract can be asserted for
        // what it says. Scalars in degrees keep four — they are read, not
        // differenced.
        // R24 C (ONE_SUN, recon L3): THE SUN AUDIT — every consumer's live
        // direction, read from where that consumer actually stores it, so
        // verify-one-sun compares vectors instead of re-deriving them from the
        // same inputs (which would prove nothing). `key` is the directional's
        // own position minus its target, normalised; `hill` is the world-bend
        // uniform the tile fragment reads; `dome` is SkyDome's own uSunDir
        // mirror; `water` is IDENTICAL to `key` by construction (satellite
        // water is MeshPhong and its specular comes from that one directional
        // — there is no second light in the rig, FlyScene :1806-1827). Dev
        // only, on the existing 60-frame cadence, zero production cost.
        // R24 C (pass 2b): also publish the CLAMP TERMS (`casting`,
        // `minElRadDeg`, `hillMinDeg`, `hillMaxDeg`) and `water` as a real
        // vector — verify-one-sun read all four and found them absent, so its
        // floor and hill-clamp clauses could not be evaluated at all.
        const _sd = getSkySunDir();
        // The key is read off the LIGHT ITSELF (position − target, normalised),
        // never off the branch that wrote it: with ONE_SUN off at medium/low
        // tier — or with the fleet's __flySatShadowOverride=0 pin at any tier —
        // NO branch writes it at all and it sits on MOODS.satellite.lightDir
        // forever. That stuck vector IS the RED this gate has to be able to see.
        let _kx = 0;
        let _ky = 1;
        let _kz = 0;
        if (sunRef.current) {
          _kx = sunRef.current.position.x - sunTarget.position.x;
          _ky = sunRef.current.position.y - sunTarget.position.y;
          _kz = sunRef.current.position.z - sunTarget.position.z;
          const _kl = Math.hypot(_kx, _ky, _kz) || 1;
          _kx /= _kl;
          _ky /= _kl;
          _kz /= _kl;
        }
        stats.sun = {
          live: _sunAudit.live,
          az: +_sunAudit.az.toFixed(6),
          elDeg: +_sunAudit.elDeg.toFixed(4),
          moonK: +_sunAudit.moonK.toFixed(4),
          oneSun: ONE_SUN.enabled,
          style: flyState.mapStyle,
          tier: flyState.qualityTier,
          key: [+_kx.toFixed(9), +_ky.toFixed(9), +_kz.toFixed(9)],
          hill: getHillshade().dir.map((v) => +v.toFixed(9)),
          hillStrength: +getHillshade().strength.toFixed(4),
          hillElev: +(getHillshade().elev ?? 1).toFixed(4),
          hillEffective: +(getHillshade().effective ?? getHillshade().strength).toFixed(4),
          dome: _sd.live ? _sd.dir.map((v) => +v.toFixed(9)) : null,
          // R24 C: the WATER specular direction, as a VECTOR. Satellite water is
          // MeshPhong and its specular lobe is built from the scene's single
          // directional — there is exactly one `<directionalLight>` in the world
          // scene (the two others live in the inspect turntable's own Canvas), so
          // this is the key light BY REFERENCE, not a second copy of the solar
          // math. A consumer gate therefore reads Δ 0 BY IDENTITY; the assertion
          // with teeth is `waterSource`, i.e. that no second light was added.
          water: [+_kx.toFixed(9), +_ky.toFixed(9), +_kz.toFixed(9)],
          waterSource: 'key-light',
          // R24 C: the two CLAMPS a consumer needs to predict what it is
          // reading, published from the constants the code actually applies
          // (never re-declared in the gate, the R16 `__flySunModel` idiom).
          // `casting` is the shadow-camera arm state: the key elevation is
          // floored at SAT_SHADOWS.minElRad ONLY while the shadow camera casts,
          // so a gate cannot evaluate the floor clause without it. It is also
          // published on `stats.shadow` (verify-shadow-calm's home); it belongs
          // on BOTH because it is a term in both contracts.
          casting: satShadowRef.current === true,
          // R24 C: the MOON KEY the night contract needs. Same convention as
          // `key`/`hill` above, which the gate derives with atan2(x, z) and
          // asin(y/|v|): az = atan2(x, z) in degrees, el = asin(y) in degrees
          // (moonDirFromSun returns a unit vector). null while moonK is 0 —
          // the array is stale then and a stale vector reported as live is how
          // an instrument invents a measurement.
          moonKeyAzDeg: _sunAudit.moonValid
            ? +((Math.atan2(_sunAudit.moonX, _sunAudit.moonZ) * 180) / Math.PI).toFixed(9)
            : null,
          moonKeyElDeg: _sunAudit.moonValid
            ? +(
                (Math.asin(Math.max(-1, Math.min(1, _sunAudit.moonY))) * 180) /
                Math.PI
              ).toFixed(9)
            : null,
          minElRadDeg: +((SAT_SHADOWS.minElRad * 180) / Math.PI).toFixed(4),
          hillMinDeg: +((HILLSHADE.minElRad * 180) / Math.PI).toFixed(4),
          hillMaxDeg: +((HILLSHADE.maxElRad * 180) / Math.PI).toFixed(4),
        };
        // R24 C (SHADOW_CALM): what the shadow rig is ACTUALLY running — the
        // patched-or-not kernel state comes from the module that did (or did
        // not) patch it, never from the flag that asked. `casting` is the
        // fleet-pin-aware truth: verify-shadow-calm must un-pin
        // __flySatShadowOverride and prove the pass is reachable.
        stats.shadow = {
          ...shadowKernelState(),
          casting: satShadowRef.current === true,
          mapSize: shadowRigRef.current.mapSize,
          radiusM: runtime.shadowRadiusM ?? shadowRigRef.current.radiusM,
          texelM: +((2 * (runtime.shadowRadiusM ?? shadowRigRef.current.radiusM)) / shadowRigRef.current.mapSize).toFixed(4),
          normalBias: shadowRigRef.current.normalBias,
          bias: shadowRigRef.current.bias,
          lightPos: sunRef.current
            ? [
                +sunRef.current.position.x.toFixed(3),
                +sunRef.current.position.y.toFixed(3),
                +sunRef.current.position.z.toFixed(3),
              ]
            : null,
          target: [
            +sunTarget.position.x.toFixed(3),
            +sunTarget.position.y.toFixed(3),
            +sunTarget.position.z.toFixed(3),
          ],
        };
      }
      // R23 (A NIGHT-TRUTH, F2) — THE NIGHT CHAIN, IN ONE READ.
      //
      // The one thing R23 A could NOT establish is which quality tier a real
      // machine resolves to and what that does to the night city, because the
      // governor is fleet-pinned 'hold' and no gate has ever observed a live
      // step. Nothing in the build reported it either. This does.
      //
      // Read-only, dev-only, no draws, no product behaviour. It is deliberately
      // a FLAT object of primitives so `copy(__flyStats.night)` from a console
      // on the user's own hardware is a complete diagnosis: what tier we are
      // at, whether the windows are armed, what the two haze terms are
      // actually multiplying by, and how much of the light network exists.
      //
      // The `lit` sub-object is the answer to "why is it black": each entry is
      // a night light SOURCE and whether it is live right now.
      const nt = NIGHT_TRUTH_R23.telemetry;
      if (NIGHT_TRUTH_R23.enabled && nt.enabled) {
        const tNow = performance.now();
        if (tNow - nightStatAt.current >= 1000 / Math.max(0.1, nt.hz)) {
          nightStatAt.current = tNow;
          const stats = (window.__flyStats ??= {});
          const bE = runtime.satBuildings;
          const bM = bE?.material;
          const gov = window.__flyGov?.state?.() ?? null;
          stats.night = {
            // --- what the machine settled on -------------------------------
            tier: flyState.qualityTier,
            dpr: gl.getPixelRatio(),
            govRung: gov?.rung ?? null,
            govRungs: gov?.rungs ?? null,
            govLatched: gov?.latched ?? null,
            govTierSteps: gov?.tierSteps ?? null,
            govDprSteps: gov?.dprSteps ?? null,
            govEmaFps: gov ? Math.round(gov.emaFps) : null,
            govTargetFps: gov?.targetFps ?? null,
            // --- what the sun is doing -------------------------------------
            sunFrac: runtime.sun?.frac ?? null,
            hdri: stats.hdriBucket ?? null,
            // --- the two terms that REMOVE light ---------------------------
            // contentHaze: in-shader, sat buildings + skyline, medium/low only.
            // postAerial: the depth post pass, high only. Both mix toward the
            // night rim; R23 A gave the first a night term, the second is
            // R19-shipped and deliberately untouched (see R23_A_ROOTCAUSE §5.3).
            contentHaze: getSatContentHaze().max,
            postAerial: getAerialState().strength ?? null,
            // --- the night light sources -----------------------------------
            lit: {
              windowsArmed: bE?.nightEnabled ?? false, // SAT_BUILDINGS.night.minTier 'high'
              windowEI: bM?.emissiveIntensity ?? 0, // the sun ramp's output
              windowMap: !!bM?.emissiveMap, // false + EI>0 would be a white glow
              buildingsReady: bE?.stats?.ready ?? 0,
              roadsReady: runtime.satRoads?.stats?.ready ?? 0,
              cityGlow: stats.satCityGlowPlaced ?? 0,
              houseLights: stats.houseLights?.placed ?? 0,
              beaconsOn: stats.satBeacons?.on ?? false,
            },
          };
        }
      }
      gl.info.reset();
    }

    // R24 A (HUD_SYNC.framePriority, recon FL-06): refresh the camera's world
    // matrix at the END of the simulation block, unconditionally. Three only
    // does it inside renderer.render (priority +1), and the ONE pre-render
    // refresh this scene had was inside the satellite+high+aerial branch — so
    // every priority-0 reader that decomposes camera.matrixWorld (drei's
    // Clouds, any billboard) was working from the previous frame's camera
    // outside that one configuration. It is idempotent: three checks
    // matrixWorldNeedsUpdate, so on a frame where nothing moved the camera
    // this is a flag test.
    // R25 W0: the C SKY / D GROUND per-frame hooks run LAST in the
    // simulation block so their writes (lights, exposure, IBL rotation,
    // quilt retirement, relief pool) are the final word this frame. Stubs /
    // Classic: they return before writing anything.
    _r25Ctx.style = flyState.mapStyle;
    _r25Ctx.tier = flyState.qualityTier;
    _r25Ctx.dt = dt;
    _r25Ctx.scene = scene;
    _r25Ctx.camera = camera;
    _r25Ctx.gl = gl;
    _r25Ctx.flight = flight;
    _r25Ctx.sun = sunRef.current;
    _r25Ctx.hemi = hemiRef.current;
    _r25Ctx.aerialFeed = _aerialFeed;
    _r25Ctx.eyeAgl = eyeAgl;
    _r25Ctx.eyeAglVis = eyeAglVis;
    if (flyState.mapStyle !== 'satellite') _r25Ctx.altT = 0;
    // Review pin isolates the integrated R25 sky/ground from the new materials.
    updatePainterlyProfile(graphicsReviewOn() && window.__flyPainterlyOverride === 0 ? 'classic' : flyState.visuals, flyState.mapStyle);
    updateWorldArt(flyState.mapStyle === 'satellite' && flyState.visuals === 'enhanced'
      && !(graphicsReviewOn() && window.__flyWorldArtOverride === 0), runtime, sunRef.current,
      !(graphicsReviewOn() && window.__flyUrbanArtOverride === 0));
    r25SkyFrame(runtime, _r25Ctx);
    r25GroundFrame(runtime, _r25Ctx);
    if(runtime.cinemaEnvironment){
      const e=runtime.cinemaEnvironment;
      if(sunRef.current){
        sunRef.current.intensity=e.sun;sunRef.current.color.fromArray(e.keyColor);
        // TRUE_SCALE: keyDir is a TRUE direction; the light lives in scene
        // units, so it is placed along S⁻¹·keyDir (identity at k0 = 1).
        sunRef.current.position.copy(sunTarget.position).addScaledVector(toSceneDir(_cinemaKey.fromArray(e.keyDir),_cinemaKey),SAT_SHADOWS.distM);
      }
      if(hemiRef.current){hemiRef.current.intensity=e.fill;hemiRef.current.color.fromArray(e.fillColor);hemiRef.current.groundColor.fromArray(e.groundColor);}
      setHillDir(...e.keyDir);
      setHillshade(0);
      if(scene.fog)scene.fog.density=0;
      setDepthHazeRGB(SKY.haze.startM,SKY.haze.endM,..._atmoRim,0);
      setSatContentHaze(AERIAL_PERSPECTIVE.content.startM,AERIAL_PERSPECTIVE.content.endM,0,0,0,0);
      scene.environmentRotation.set(0,0,0);scene.backgroundRotation.set(0,0,0);
    }

    // SHIP PASS (FLY_SHIP_PASS.md section 7): per-frame blocks, the last
    // writes of the simulation block before the camera refresh.
    // SHIP PASS FRAME frame begin
    // FR-13 (DEVICE_POLICY.dynamicNear): clamp(0.02·AGL, 2.5 m, 60 m), only on
    // a renderer WITHOUT reversed depth; a no-op everywhere else (desktop).
    applyDynamicNear(gl, camera, flight.agl, !!runtime.airportWatch?.active || !!runtime.foot?.on || !!runtime.address?.view);
    // FR-8 (PACE_ADAPT.turn, ships off): the turn budget reads the yaw rate.
    noteHeading(flight.heading, delta);
    // SHIP PASS FRAME frame end
    // SHIP PASS SKY frame begin
    // SHIP PASS SKY frame end
    // SHIP PASS LIGHT frame begin
    // SHIP PASS LIGHT frame end

    if (hudFramePriority) camera.updateMatrixWorld();
  }, -50);

  // Per-style globe sky: satellite = HDRI day + void under the rim;
  // night/toy = full gradient dome (toy colors live in the user's palette)
  const dome =
    mapStyle === 'toy'
      ? {
          horizon: PALETTE.skyHorizon,
          mid: PALETTE.skyMid, // round 8: three-stop night band (toy only)
          zenith: PALETTE.skyZenith,
          void: PALETTE.voidFloor,
          rimOnly: false,
        }
      : (GLOBE.sky[mapStyle] ?? GLOBE.sky.satellite);

  return (
    <>
      {/* Pre-HDRI fallback; the SkyDome is the real sky in every style */}
      {keep('GroundImmersionRig') && <GroundImmersionRig runtime={runtime} flight={flight} />}
      <color attach="background" args={[mood.bg]} />
      {/* Aerial haze doubles as the horizon cap that bounds tile loads */}
      <fogExp2 attach="fog" args={mood.fog} />
      <Suspense fallback={null}>
        {/* Round 16: satellite's sky is imperative now (SatEnvironment) — one
            PMREM generator, one live cubemap, prefetch + same-frame swap +
            continuous intensity, instead of R13's key-remount hard cut. TOY is
            untouched: the same keyed drei element on the certified noon HDRI
            (key 'toy', background false, TOY.envIntensity) it has always had. */}
        {mapStyle === 'satellite' ? (
          cinemaActive ? (
            <>
              {/* TRUE EARTH (PHYS_SKY): the atmosphere tables, before the IBL bake reads them. */}
              {keep('AtmosphereRig') && PHYS_SKY_TEXT_ACTIVE && <AtmosphereRig runtime={runtime} />}
              {keep('CinemaEnvironmentRig') && <CinemaEnvironmentRig runtime={runtime} />}
            </>
          ) : <SatEnvironment runtime={runtime} bucket={hdriBucket} />
        ) : (
          <NeonEnvironment
            key={mapStyle}
            files={SKY.hdri}
            background={mood.hdriBg}
            environmentIntensity={mood.env}
            backgroundIntensity={1}
          />
        )}
      </Suspense>

      {/* Round 16: satellite gets the star field + a moon at last (R13 built
          the shader terms then forced them to 0 here). They ride the live
          uNight weight — exactly 0 in daylight — so a day frame is unchanged. */}
      {keep('SkyDome') && <SkyDome
        composited={cinemaActive && immersiveOn('clouds')}
        horizon={dome.horizon}
        zenith={dome.zenith}
        voidColor={dome.void}
        rim={GLOBE.rim[mapStyle] ?? GLOBE.rim.satellite}
        rimOnly={dome.rimOnly}
        stars
        midColor={dome.mid ?? null}
        moon={mapStyle === 'toy' ? _MOON_PROP : _SAT_MOON_PROP}
      />}

      <hemisphereLight ref={hemiRef} args={mood.hemi} />
      {keep('CinemaShadowRig') && cinemaActive && <CinemaShadowRig runtime={runtime} sunRef={sunRef} />}
      {keep('CinemaResourceRig') && cinemaActive && <CinemaResourceRig runtime={runtime} />}
      {keep('CoastalReflectionRig') && mapStyle === 'satellite' && <CoastalReflectionRig runtime={runtime} />}
      {/* Round 8: position follows the style's key light (toy = moon) and
          the shadow map is tier-gated — 2048 is a HIGH-only luxury (P7). */}
      <directionalLight
        ref={sunRef}
        position={mood.lightDir}
        intensity={mood.sunIntensity}
        color={mood.sunColor}
        castShadow={
          (mapStyle === 'toy' && TOY.shadows && qualityTier !== 'low') || (satShadowsOn && !SUN_MAPS_ON) // FINISH_LIGHT draws maps of its own; with this on, every program of the first second was made once for nothing
        }
        target={sunTarget}
        shadow-mapSize-width={shadowRig.mapSize}
        shadow-mapSize-height={shadowRig.mapSize}
        shadow-camera-left={-shadowRig.radiusM}
        shadow-camera-right={shadowRig.radiusM}
        shadow-camera-top={shadowRig.radiusM}
        shadow-camera-bottom={-shadowRig.radiusM}
        shadow-camera-near={1}
        shadow-camera-far={shadowRig.farM}
        shadow-bias={shadowRig.bias}
        shadow-normalBias={shadowRig.normalBias}
      />
      <primitive object={sunTarget} />

      <group ref={worldRoot}>
        <primitive object={engine.object} />
        {keep('AirportOperationsLayer') && <AirportOperationsLayer runtime={runtime} />}
        {/* Observation lounge: the observed airport's set piece (absolute
            scene coordinates; renders only while a lounge is open). */}
        {mapStyle === 'satellite' && <ObservationWorld runtime={runtime} />}
        {/* GATE TO GATE: airfield areas in flight (OPS_AIRFIELD; renders nothing while off). */}
        {keep('AirportAreas') && mapStyle === 'satellite' && <AirportAreas runtime={runtime} />}
        {/* Toy World vector chunks drape over the (flat-tan) tile ground */}
        {mapStyle === 'toy' && <ToyWorldLayer key={`ToyWorldLayer:${airportContentEpoch}`} runtime={runtime} flight={flight} />}
        {/* Round 13 Phase 3 CENTERPIECE: 3D extruded buildings in satellite,
            fed by the same vector worker (lean 'sat-buildings' mode). Inside
            worldRoot so chunk meshes ride the -anchor rebase like the toy chunks
            (anchor-bend uBendCenter frame stays in sync). Gated satellite +
            enabled + tier≥medium → byte-noop (no worker/engine/draws) elsewhere. */}
        {keep('EarthSurfaceLayer') && mapStyle === 'satellite' && stylizedEarthOn() && <EarthSurfaceLayer key={`EarthSurfaceLayer:${airportContentEpoch}`} runtime={runtime} />}
        {keep('SatBuildingLayer') && mapStyle === 'satellite' && SAT_BUILDINGS.enabled && (qualityTier !== 'low' || satelliteVisualsOn()) && (
          <SatBuildingLayer key={`SatBuildingLayer:${airportContentEpoch}`} runtime={runtime} flight={flight} />
        )}
        {/* Round 16 (A4): the satellite GROUND-LIGHT NETWORK (roads + runway
            lights + airport beacons). Inside worldRoot for the same reason the
            buildings are: its chunk meshes sit at ABSOLUTE tile centers and ride
            the -anchor rebase, keeping the anchor-bend uBendCenter frame in sync.
            Same &&-chain shape as the buildings → off = no mount, no worker, no
            draws, no globals. */}
        {keep('SatRoadLayer') && mapStyle === 'satellite' && SAT_ROADS.enabled && (qualityTier !== 'low' || satelliteVisualsOn()) && (
          <SatRoadLayer key={`SatRoadLayer:${airportContentEpoch}`} runtime={runtime} flight={flight} />
        )}
        {/* Round 18 (A2): the DISTANT BLOCK-MASS skyline ring — the city past
            the detail bubble, and the city that survives the climb. Same
            &&-chain / same worldRoot reason as the two layers above. */}
        {keep('SatSkylineLayer') && mapStyle === 'satellite' && SAT_SKYLINE.enabled && (qualityTier !== 'low' || satelliteVisualsOn()) && (
          <SatSkylineLayer key={`SatSkylineLayer:${airportContentEpoch}`} runtime={runtime} flight={flight} />
        )}
        {/* HORIZON FILL (FLY_HORIZON_FILL.md): procedural stand-ins where the mapped
            rings have nothing to draw. The layer itself reads the latched flag
            and renders null while off (the shipped default), so this line is a
            no-op: no worker, no engine, no draws. Same worldRoot reason as above. */}
        {keep('HorizonFillLayer') && mapStyle === 'satellite' && SAT_SKYLINE.enabled && (
          <HorizonFillLayer key={`HorizonFillLayer:${airportContentEpoch}`} runtime={runtime} flight={flight} />
        )}
        {/* R22 (C CLUTTER): ground life — parked/moving cars + poles. Same
            &&-chain / worldRoot reason as the layers above; W0 stub renders
            null and CLUTTER.enabled is false, so this line is a no-op until
            C's merge. */}
        {keep('SatGroundDetailLayer') && mapStyle === 'satellite' && <SatGroundDetailLayer key={`SatGroundDetailLayer:${airportContentEpoch}`} runtime={runtime} flight={flight} />}
        {keep('SatClutterLayer') && mapStyle === 'satellite' && CLUTTER.enabled && qualityTier !== 'low' && (
          <SatClutterLayer key={`SatClutterLayer:${airportContentEpoch}`} runtime={runtime} flight={flight} />
        )}
        {/* WILD EARTH FOREST mounts begin (absolute scene coordinates, inside worldRoot) */}
        {/* WILD EARTH FOREST mounts end */}
        {/* WILD EARTH TERRAIN mounts begin (absolute scene coordinates, inside worldRoot) */}
        {/* WILD EARTH TERRAIN mounts end */}
        {/* Round 17: keyed on the pick so a hangar swap is a clean remount —
            the old clone's graded materials dispose, the new GLB mounts. */}
        {keep('PlayerPlane') && (pilotAvailable ? <group ref={pilotExterior}><PlayerPlane key={aircraftId} flight={flight} aircraft={aircraft} /></group>
          : <PlayerPlane key={aircraftId} flight={flight} aircraft={aircraft} />)}
        <FinishWorld runtime={runtime} flight={flight} origin={origin} engine={engine} scene={scene} aircraft={aircraft} aircraftId={aircraftId} />
      </group>
      <FinishRoot runtime={runtime} flight={flight} origin={origin} engine={engine} scene={scene} aircraft={aircraft} aircraftId={aircraftId} />
      {keep('PilotInterior') && (pilotAvailable || draftCockpit) && <Suspense fallback={null}>
        {[pilotAvailable && aircraftId, draftCockpit!==aircraftId && draftCockpit].filter(Boolean).map(id =>
          <PilotInterior key={id} aircraftId={id} runtime={runtime} pilot={id===aircraftId ? pilot : null} />
        )}
      </Suspense>}

      {/* Traffic writes rebased instance matrices — must stay OUTSIDE worldRoot */}
      {keep('TrafficLayer') && <TrafficLayer runtime={runtime} flight={flight} origin={origin} />}
      <AirportLounge runtime={runtime} />

      {/* Clean airloom 3D letters at POIs — world objects, ALL styles.
          OWN Suspense: troika suspends on font load, and letting that reach
          FlyCanvas's boundary hides+cleans the WHOLE scene (engine.dispose
          mid-flight — the disposed-TileMap spawn bug). */}
      <Suspense fallback={null}>
        {keep('PoiLetters') && <PoiLetters runtime={runtime} flight={flight} origin={origin} />}
      </Suspense>
      {/* Neon altitude tracers (airloom signature) — every style */}
      {keep('TrafficTracers') && <TrafficTracers runtime={runtime} flight={flight} origin={origin} />}

      {/* PLAY PASS (FLY_PLAY_PASS.md): one block per workstream; a stream edits
          only its own block. */}
      {/* PLAY PASS ENCOUNTERS begin */}
      {keep('EncounterFeelRig') && ENCOUNTER_FEEL_ACTIVE.enabled === true && <EncounterFeelRig runtime={runtime} />}
      {/* PLAY PASS ENCOUNTERS end */}

      {/* PLAY PASS CITY begin */}
      {/* PLAY PASS CITY end */}

      {/* PLAY PASS DIRECTOR begin */}
      {/* PLAY PASS DIRECTOR end */}

      {/* PLAY PASS APRON begin */}
      {/* PLAY PASS APRON end */}

      {/* SHIP PASS (FLY_SHIP_PASS.md section 7): one block per stream; a stream
          edits only its own block. */}
      {/* SHIP PASS CITY mounts begin */}
      {/* CT-4 NIGHT_LITE: only in Enhanced lighting, where FlyScene's own
          SatCityGlow mount is off (the two never double up); the device
          policy (touch or Low) is applied inside, per tier. */}
      {keep('SatNightLite') && NIGHT_LITE_ON && mapStyle === 'satellite' && satelliteVisualsOn('lighting') && (
        <SatNightLite runtime={runtime} flight={flight} origin={origin} engine={engine} />
      )}
      {/* SHIP PASS CITY mounts end */}
      {/* SHIP PASS LIGHT mounts begin */}
      {keep('TerrainShadowRig') && TERRAIN_SHADOW_RIG && mapStyle === 'satellite' && <TerrainShadowRig runtime={runtime} engine={engine} />}
      {/* SHIP PASS LIGHT mounts end */}
      {/* SHIP PASS SKY mounts begin */}
      <ShipSkyDiag runtime={runtime} />
      {/* SHIP PASS SKY mounts end */}
      {/* One-shot neon confetti burst masking the warp cut. TRUE EARTH
          (PLAYER_SURFACE): Neon's own look; satellite players don't get it. */}
      {(mapStyle === 'toy' || reviewSurfaceOn()) && <WarpBurst flight={flight} origin={origin} />}

      {/* Void-grid floor past the rim (dark styles) — the confined-world seller */}
      {WORLD_EDGE.floor.byStyle[mapStyle] && (
        <VoidFloor flight={flight} origin={origin} mapStyle={mapStyle} />
      )}

      {/* Round 7: distant town glow-domes on the horizon (toy only, +1 draw) */}
      {mapStyle === 'toy' && <TownGlow flight={flight} origin={origin} engine={engine} />}

      {/* Round 16 (A4): the SATELLITE night-city counterpart — distant sodium
          glow domes + warm cores at POI cities (2 instanced draws, always
          issued; the sun drives per-instance COLOR only). OUTSIDE worldRoot
          like TownGlow: it writes anchor-RELATIVE instance matrices itself. */}
      {/* Cinematic skyline windows replace the old solid city hemispheres,
          whose silhouettes become exposed by the natural horizon. */}
      {mapStyle === 'satellite' && SAT_CITY_GLOW.enabled && !satelliteVisualsOn('lighting') && (
        <SatCityGlow runtime={runtime} flight={flight} origin={origin} engine={engine} />
      )}

      {/* Round 8 (P5): procedural landmark monuments, +10 draws. Round 11:
          satellite mounts them too (daylight restyle, raw-DEM ground) — the
          key remounts cleanly on a style switch so materials never hot-swap */}
      {keep('LandmarkMonuments') && <LandmarkMonuments
        runtime={runtime}
        key={mapStyle}
        flight={flight}
        origin={origin}
        engine={engine}
        qualityTier={qualityTier}
        mapStyle={mapStyle}
      />}

      {/* Round 20 (C): REAL models for the marquee monuments — ONE merged mesh
          (+1 draw) over the procedural archetypes above, which stay byte-
          identical and keep rendering instantly as the fallback. Keyed by
          mapStyle for the same reason LandmarkMonuments is: the two style
          grades are baked into the geometry, so a flip is a clean rebuild. */}
      {keep('MonumentModels') && MONUMENT_MODELS.enabled && (
        <MonumentModels
          runtime={runtime}
          key={`marquee-${mapStyle}`}
          flight={flight}
          origin={origin}
          engine={engine}
          mapStyle={mapStyle}
        />
      )}

      {(CLOUDS.byStyle[mapStyle]?.enabled ?? true) && !(mapStyle === 'satellite' && immersiveOn('clouds')) && (
        <Suspense fallback={null}>
          <CloudField runtime={runtime} flight={flight} origin={origin} />
        </Suspense>
      )}
      {/* Round 16: rain and snow (one instanced quad; +1 draw while falling,
          0 when it is not). SCENE ROOT deliberately — the mesh pins itself to
          camera.position each frame, so a parent transform would slide the
          whole cylinder off the aircraft. Satellite only (toy has no weather
          at all) and never on the low tier, where its cost is fill rate a
          draw gate cannot see. */}
      {keep('PrecipLayer') && mapStyle === 'satellite' && WEATHER.enabled && qualityTier !== 'low' && (
        <PrecipLayer runtime={runtime} flight={flight} />
      )}
      {/* Round 17: props and gliders leave no contrail at all — the component
          is not mounted for them, so they cost zero ribbon draws. */}
      {keep('WaterStrike') && FLIGHT_IMMERSION_ON && mapStyle === 'satellite' && <WaterStrike runtime={runtime} origin={origin} />}
      {keep('Contrail') && aircraft.contrail.enabled && (
        <Contrail flight={flight} origin={origin} aircraft={aircraft} runtime={runtime} />
      )}
      {/* Round 13 Phase 2: satellite player ground-contact disc (1 draw, low
          AGL only). Toy keeps its real cast shadow via the player's castShadow. */}
      {keep('PlayerGroundShadow') && mapStyle === 'satellite' && (
        <PlayerGroundShadow
          flight={flight}
          origin={origin}
          radiusM={aircraft.shadowRadiusM}
        />
      )}
      {/* Round 19 (B): the satellite shadow catcher — built, ships OFF (see
          the component header + plan §5's Owens arithmetic).
          Round 22 (D DEPTH): the mount now goes through SatDepthRig, which
          carries the AGL + caster-presence gate the R19 header demanded plus
          the near receive set and the C-clutter caster flips. With DEPTH_PASS
          off (the shipped default AND every fleet-pinned harness) the rig's
          only effect is that the disc mounts iff SAT_SHADOWS.catcher.enabled —
          the R19 condition, unchanged. */}
      {keep('SatDepthRig') && satShadowsOn && (
        <SatDepthRig
          runtime={runtime}
          flight={flight}
          origin={origin}
          engine={engine}
          scene={scene}
        />
      )}
    </>
  );
}
