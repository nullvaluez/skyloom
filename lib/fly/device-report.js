'use client';
/**
 * TRUE EARTH — the device report the diagnostics overlay sends to the owner's
 * PC (app/api/dev/device-report) and scripts/verify-device-report.mjs grades.
 * Everything here is a READ of state the app already keeps; it allocates only
 * the report object.
 */
import { useFlyStore } from '@/stores/fly-store';
import { gpuClass, isMobileGraphicsClass, isPhoneClass, readGpuInfo } from './device-class';
import { cinemaProfile } from './cinema-policy';
import { gradeReport } from './tier-budgets';
import { TWILIGHT_FIX, SUN_TRUE_AZ, HDR_GUARD, LOAD_GUARD, PLAYER_SURFACE, DEVICE_TIERS, TRUE_SCALE, TRUE_AREAS, CONDITIONS, CLOUD_CALM, PHYS_SKY } from './fly-constants';
import { FLIGHT_FOCUS, JET_CHASE, JET_ENVELOPE } from './fly-constants';
import { FINISH_IMAGE, FINISH_SKY, FINISH_CITY, FINISH_LAND, FINISH_AIRCRAFT, FINISH_COCKPIT, FINISH_FLIGHT, FINISH_SCREENS, FINISH_PACE, FINISH_NATURE, FINISH_LANDMARKS, FINISH_EFFECTS, FINISH_PHYSICS, FINISH_GAME, FINISH_LIGHT, FINISH_HOMES, FINISH_AIRPORTS, FINISH_NEWYEAR, FINISH_LIFE, FINISH_CABINS, FINISH_ARRIVAL, FINISH_WAY, FINISH_AIRLINERS, FINISH_ROCKET, FINISH_SPOTTERS, FINISH_WING, FINISH_LANDING, FINISH_FOOT, FINISH_NUMBERS, FINISH_STEADY, FINISH_DOORSTEP, FINISH_ADDRESS, FINISH_US, FINISH_WHOLE, FINISH_ENCOUNTERS, FINISH_FLIGHT_DETAIL, FINISH_XMAS } from './fly-constants';
import { overrideGlobalName } from './fly-pins';
import { EARTH_HORIZON } from './fly-constants';
import { OPS_AIRFIELD, OPS_APRON, GATE_TO_GATE, PLAYER_GLOW_LIGHTS, OPS_FEEL, OPS_FX, OPS_AUDIO, CAMERA_DIRECTOR, FLIGHT_DECK, OPS_HANGAR, OPS_DEBRIEF, REPLAY, LOUNGE_PIER, LOUNGE_WALK, LOUNGE_BRIDGE, SEA_STATE, LOUNGE_INSTRUMENTS } from './fly-constants';
import { LIVING_CLOUDS, FAR_CLOUDS, CIRRUS, LIGHT_SHAFTS, LENS_FLARE, FILM_GRADE, NIGHT_SKY, SKY_TRAILS, RAIN_OVERLAY, VAPOR_FX, AIRFRAME_DETAIL, NIGHT_LIGHTS, GROUND_MIST, MENU_GLASS, TITLE_MOTION, FLIGHT_INSTRUMENTS, HANGAR_STAGE } from './fly-constants';
import { CALM_HUD, ENCOUNTER_FEEL, CITY_FACADES, LOUNGE_DIRECTOR, APRON_DETAIL, LOUNGE_MOBILE, MOBILE_ENHANCED } from './fly-constants';
import { SHADER_READY, PACE_ADAPT, DEVICE_POLICY, ULTRA_SUPERSAMPLE, AERIAL_CLARITY, REAL_MOON, SKY_LITE, CITY_RANGE, NIGHT_LITE, NIGHT_RHYTHM, TERRAIN_SHADOW, TRAFFIC_SHADOWS, AIRFRAME_SHADOW, SHADOW_REACH, PHOTO_HIRES, HANGAR_EXPOSURE, CHALLENGE_LAYER, DEEP_LINKS, ANALYTICS_V2, OFFLINE_SHELL } from './fly-constants';
import { getTrueScaleK, TRUE_SCALE_ENV_PATCH, TRUE_SCALE_SHADERS } from './true-scale';
import { OPERATOR_LIVERIES, COMMERCIAL_PAINT, LIBERTY_DETAIL, LANDMARK_FIDELITY, BUILDING_REALISM, CITY_HORIZON, TWILIGHT_BALANCE } from './fly-constants';
import { MATERIAL_SCANS, SCENERY_FORMS, SHOWCASE_EARTH, DISTANCE_SOFTEN } from './fly-constants';
import { LOOK_ATMOS, LOOK_SHADOW, LOOK_FACADE, LOOK_LAYERS, LOOK_GRADE } from './fly-constants';
import { WORLD_TRUTH, WORLD_ARRIVAL, WORLD_REACH, WORLD_LOOK, WORLD_GROUND } from './fly-constants';
import { worldPassState, WORLD_PASS_STREAMS } from './world-pass';
import { F35_COCKPIT, FLEET_COCKPITS, FLIGHT_CLARITY, FLIGHT_RELIEF, CITY_CONTINUITY, SCENERY_COLOR, CANOPY_VIEW_LOD, TERRAIN_FOREST, RIDGE_FLOW, WOODLAND, CITY_CHARACTER, FLIGHT_FEEL, COCKPIT_REBUILD, ROAD_LIGHT_FILTER, BUILDING_APPROACH, HORIZON_FILL, ONE_REVEAL, FRAME_LEAN, STREAM_PACE, WILD_TERRAIN, WILD_FOREST, WILD_AIR, WILD_MOOD, WILD_MIST, WILD_CITY, WILD_COVER } from './fly-constants';
import { CADENCE_TRUTH, LOUNGE_SMOOTH, LOUNGE_FIDELITY, LOUNGE_GALLERY, RUNWAY_FLIGHT, QUICK_INSPECT, CITY_DAYLIGHT, CITY_MATERIALS, FLEET_FIDELITY, COCKPIT_CRAFT, CITY_THRIFT, SKY_DEPTH } from './fly-constants';
import { BAY_LIGHT, BAY_SURFACES, BAY_CLOUDS } from './fly-constants';
import { PHOTO_LIGHT, PHOTO_SURFACES, PHOTO_CLOUDS } from './fly-constants';
import { WEATHER_VISIBILITY, CITY_NIGHT } from './fly-constants';
import {
  FAST_START_ACTIVE as FAST_START, CLOUD_ARRIVAL_ACTIVE as CLOUD_ARRIVAL,
  AVIATION_MOTION_ACTIVE as AVIATION_MOTION, FIRST_FLIGHT_ACTIVE as FIRST_FLIGHT,
  LOW_SUN_BALANCE_ACTIVE as LOW_SUN_BALANCE,
} from './launch-pass';
import { REFERENCE_HIGH, ULTRA_CPU, ULTRA_SCENE, ULTRA_CITY, ULTRA_TERRAIN, ULTRA_CONTACTS, ULTRA_SHADOWS, ULTRA_TRAILS, ULTRA_MASK, ULTRA_PREFLIGHT, ULTRA_PLACE, ULTRA_GLSL, ULTRA_RASTER } from './fly-constants';
import { ultraPaths } from './ultra-cpu.js';
import { SCENIC_LIGHT_ON, SCENIC_SKY_ON, SCENIC_ROOFS_ON, NEIGHBORHOODS_ON, WATER_DYNAMICS_ON, WATER_SPRAY_ON } from './scenic-flags.js';
import { FLIGHT_IMMERSION, WATER_DYNAMICS, SCENIC_FLIGHTS, DISTANT_CITY, LANDMARK_CONTACTS, TERRAIN_BATCH, STREAM_BATCH, LIVE_SHADOW_WARM, TERRAIN_INDEX, SCENIC_LIGHT, SCENIC_SKY, SCENIC_ROOFS, NEIGHBORHOODS } from './fly-constants';
import { horizonFillState } from './horizon-fill';
import { SCENERY_DETAIL, SCENERY_DEPTH, LADDER_GAIN } from './fly-constants';
import { TERRAIN_FOREST_ON, sceneryDetail, sceneryDepth, FLIGHT_RELIEF_ON, FLIGHT_CLARITY_ON } from './world-clarity';
import { cinemaAssetStats } from './cinema-material-assets';
import { showcaseElevationStats } from './showcase-elevation';
// SHIP PASS FRAME imports begin
import { censusSnapshot } from './census';
import { frameReportFields } from './frame-api';
import { missedShare } from './tier-budgets';
// SHIP PASS FRAME imports end

export const REPORT_SCHEMA = 'skyloom-device-report/1';
const EXTENSIONS = [
  'EXT_clip_control',
  'EXT_disjoint_timer_query_webgl2',
  'KHR_parallel_shader_compile',
  'WEBGL_compressed_texture_astc',
  'WEBGL_compressed_texture_etc',
  'WEBGL_compressed_texture_s3tc',
  'EXT_texture_compression_bptc',
  'EXT_texture_filter_anisotropic',
  'OES_texture_float_linear',
  'EXT_color_buffer_float',
  'EXT_color_buffer_half_float',
];
// Every TRUE EARTH flag block (scripts/verify-true-earth-flags.mjs (6) keeps this complete).
// One line per pass (WORLD PASS, LOOK PASS, TRUE EARTH, GATE TO GATE, LIVING WORLD, PLAY PASS + LOUNGE MOBILE, SHIP PASS);
// no comments inside the braces — gate (6) splits the literal on commas.
const FLAGS = {
  FINISH_IMAGE, FINISH_SKY, FINISH_CITY, FINISH_LAND, FINISH_AIRCRAFT, FINISH_AIRLINERS, FINISH_COCKPIT, FINISH_FLIGHT, FINISH_SCREENS,
  FINISH_PACE, FINISH_NATURE, FINISH_LANDMARKS, FINISH_EFFECTS, FINISH_PHYSICS, FINISH_GAME,
  FINISH_LIGHT, FINISH_HOMES, FINISH_AIRPORTS, FINISH_NEWYEAR, FINISH_LIFE, FINISH_CABINS, FINISH_ARRIVAL, FINISH_WAY, FINISH_ROCKET, FINISH_SPOTTERS, FINISH_WING, FINISH_LANDING, FINISH_FOOT, FINISH_NUMBERS, FINISH_STEADY, FINISH_DOORSTEP, FINISH_ADDRESS, FINISH_US, FINISH_WHOLE, FINISH_ENCOUNTERS, FINISH_FLIGHT_DETAIL, FINISH_XMAS,
  WILD_TERRAIN, WILD_FOREST, WILD_AIR, WILD_MOOD, WILD_MIST, WILD_CITY, WILD_COVER,
  FAST_START, CLOUD_ARRIVAL, AVIATION_MOTION, FIRST_FLIGHT, LOW_SUN_BALANCE,
  REFERENCE_HIGH, ULTRA_CPU, ULTRA_SCENE, ULTRA_CITY, ULTRA_TERRAIN, ULTRA_CONTACTS, ULTRA_SHADOWS, ULTRA_TRAILS, ULTRA_MASK, ULTRA_PREFLIGHT, ULTRA_PLACE, ULTRA_GLSL, ULTRA_RASTER,
  FLIGHT_IMMERSION, WATER_DYNAMICS, SCENIC_FLIGHTS, DISTANT_CITY, LANDMARK_CONTACTS, TERRAIN_BATCH, STREAM_BATCH, LIVE_SHADOW_WARM, TERRAIN_INDEX,
  SCENIC_LIGHT, SCENIC_SKY, SCENIC_ROOFS, NEIGHBORHOODS,
  BAY_LIGHT, BAY_SURFACES, BAY_CLOUDS,
  PHOTO_LIGHT, PHOTO_SURFACES, PHOTO_CLOUDS, WEATHER_VISIBILITY, CITY_NIGHT,
  SCENERY_DETAIL, SCENERY_DEPTH, LADDER_GAIN,
  FLIGHT_CLARITY, FLIGHT_FOCUS, JET_CHASE, JET_ENVELOPE,
  FLIGHT_RELIEF,
  CITY_CONTINUITY,
  SCENERY_COLOR,
  CANOPY_VIEW_LOD, TERRAIN_FOREST,
  RIDGE_FLOW, WOODLAND, CITY_CHARACTER, FLIGHT_FEEL, COCKPIT_REBUILD,
  ROAD_LIGHT_FILTER,
  BUILDING_APPROACH,
  HORIZON_FILL, ONE_REVEAL, FRAME_LEAN, STREAM_PACE,
  CADENCE_TRUTH, LOUNGE_SMOOTH, LOUNGE_FIDELITY, LOUNGE_GALLERY, RUNWAY_FLIGHT, QUICK_INSPECT, CITY_DAYLIGHT, CITY_MATERIALS, FLEET_FIDELITY, COCKPIT_CRAFT, CITY_THRIFT, SKY_DEPTH,
  F35_COCKPIT,
  FLEET_COCKPITS,
  WORLD_TRUTH, WORLD_ARRIVAL, WORLD_REACH, WORLD_LOOK, WORLD_GROUND,
  LOOK_ATMOS, LOOK_SHADOW, LOOK_FACADE, LOOK_LAYERS, LOOK_GRADE,
  MATERIAL_SCANS, SCENERY_FORMS, SHOWCASE_EARTH, DISTANCE_SOFTEN,
  OPERATOR_LIVERIES, COMMERCIAL_PAINT, LIBERTY_DETAIL, LANDMARK_FIDELITY, BUILDING_REALISM, CITY_HORIZON, TWILIGHT_BALANCE,
  TWILIGHT_FIX, SUN_TRUE_AZ, HDR_GUARD, LOAD_GUARD, PLAYER_SURFACE, DEVICE_TIERS, TRUE_SCALE, TRUE_AREAS, CONDITIONS, CLOUD_CALM, PHYS_SKY, EARTH_HORIZON,
  OPS_AIRFIELD, OPS_APRON, GATE_TO_GATE, PLAYER_GLOW_LIGHTS, OPS_FEEL, OPS_FX, OPS_AUDIO, CAMERA_DIRECTOR, FLIGHT_DECK, OPS_HANGAR, OPS_DEBRIEF, REPLAY, LOUNGE_PIER, LOUNGE_WALK, LOUNGE_BRIDGE, SEA_STATE, LOUNGE_INSTRUMENTS,
  LIVING_CLOUDS, FAR_CLOUDS, CIRRUS, LIGHT_SHAFTS, LENS_FLARE, FILM_GRADE, NIGHT_SKY, SKY_TRAILS, RAIN_OVERLAY, VAPOR_FX, AIRFRAME_DETAIL, NIGHT_LIGHTS, GROUND_MIST, MENU_GLASS, TITLE_MOTION, FLIGHT_INSTRUMENTS, HANGAR_STAGE,
  CALM_HUD, ENCOUNTER_FEEL, CITY_FACADES, LOUNGE_DIRECTOR, APRON_DETAIL, LOUNGE_MOBILE, MOBILE_ENHANCED,
  SHADER_READY, PACE_ADAPT, DEVICE_POLICY, ULTRA_SUPERSAMPLE, AERIAL_CLARITY, REAL_MOON, SKY_LITE, CITY_RANGE, NIGHT_LITE, NIGHT_RHYTHM, TERRAIN_SHADOW, TRAFFIC_SHADOWS, AIRFRAME_SHADOW, SHADOW_REACH, PHOTO_HIRES, HANGAR_EXPOSURE, CHALLENGE_LAYER, DEEP_LINKS, ANALYTICS_V2, OFFLINE_SHELL,
};

const round = (v, d = 2) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);

/** Effective flags, including the World Pass boot tier. A report must not latch it early. */
export function resolvedFlags() {
  const out = {};
  for (const [name, block] of Object.entries(FLAGS)) {
    const pin = typeof window === 'undefined' ? null : window[overrideGlobalName(name)];
    out[name] = pin && typeof pin === 'object' && 'enabled' in pin ? pin.enabled === true : block.enabled === true;
  }
  // Report the effective graphics path. A compact device can request depth
  // in the URL and still be rendering the reduced scenery preview.
  out.TERRAIN_FOREST = TERRAIN_FOREST_ON;
  out.SCENERY_DEPTH = !!sceneryDepth;
  out.SCENERY_DETAIL = sceneryDetail.enabled === true;
  out.FLIGHT_CLARITY = FLIGHT_CLARITY_ON;
  out.FLIGHT_RELIEF = FLIGHT_RELIEF_ON;
  const world = worldPassState();
  out.DISTANT_CITY = horizonFillState()?.distantCity === true;
  out.SCENIC_SKY = SCENIC_SKY_ON;
  out.SCENIC_LIGHT = SCENIC_LIGHT_ON;
  out.WATER_DYNAMICS = WATER_DYNAMICS_ON;
  out.WATER_SPRAY = WATER_SPRAY_ON;
  out.SCENIC_ROOFS = SCENIC_ROOFS_ON && !!world?.allowed && !!world.flags.truth;
  out.NEIGHBORHOODS = NEIGHBORHOODS_ON && out.DISTANT_CITY;
  for (const [name, enabled] of Object.entries(ultraPaths)) out['ULTRA_' + name.toUpperCase()] = enabled;
  for (const [stream, { flag }] of Object.entries(WORLD_PASS_STREAMS)) {
    out[flag] = world ? world.allowed && world.flags[stream] === true : null;
  }
  return out;
}

export function collectDeviceReport({ runtime, gl, benchmark = null } = {}) {
  const ctx = gl?.getContext?.() ?? null;
  const gpu = readGpuInfo(ctx);
  const coarse = isMobileGraphicsClass();
  const cls = gpuClass(gpu.renderer, { coarse });
  const supported = new Set(ctx?.getSupportedExtensions?.() ?? []);
  const store = useFlyStore.getState();
  const stats = typeof window === 'undefined' ? {} : window.__flyStats ?? {};
  const frame = typeof stats.frame?.sample === 'function' ? stats.frame.sample() : null;
  let profile = null;
  try {
    profile = cinemaProfile();
  } catch {
    profile = null;
  }
  const nav = typeof navigator === 'undefined' ? {} : navigator;
  const report = {
    schema: REPORT_SCHEMA,
    at: new Date().toISOString(),
    build: { sha: process.env.NEXT_PUBLIC_BUILD_SHA || null, mode: process.env.NODE_ENV },
    page: typeof window === 'undefined' ? null : window.location.pathname + window.location.search,
    flags: { url: typeof window === 'undefined' ? {} : window.__flyUrlFlags ?? {}, resolved: resolvedFlags() },
    premiumEarth:{materials:{...cinemaAssetStats},elevation:{...showcaseElevationStats}},
    trueScale: { k0: round(getTrueScaleK(), 4), envPatch: TRUE_SCALE_ENV_PATCH, shaders: { ...TRUE_SCALE_SHADERS } },
    device: {
      userAgent: nav.userAgent ?? null,
      platform: nav.userAgentData?.platform ?? nav.platform ?? null,
      cores: nav.hardwareConcurrency ?? null,
      memoryGB: nav.deviceMemory ?? null,
      dpr: typeof window === 'undefined' ? null : window.devicePixelRatio,
      viewport: typeof window === 'undefined' ? null : { w: window.innerWidth, h: window.innerHeight },
      coarsePointer: coarse,
      phoneClass: isPhoneClass(),
    },
    gpu: {
      vendor: gpu.vendor,
      renderer: gpu.renderer,
      class: cls.cls,
      classReason: cls.reason,
      webgl2: typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext,
      maxTextureSize: ctx?.getParameter?.(ctx.MAX_TEXTURE_SIZE) ?? null,
      maxFragmentTextures: ctx?.getParameter?.(ctx.MAX_TEXTURE_IMAGE_UNITS) ?? null,
      reversedDepth: gl?.capabilities?.reversedDepthBuffer === true,
      extensions: Object.fromEntries(EXTENSIONS.map((e) => [e, supported.has(e)])),
    },
    quality: {
      tier: store.qualityTier,
      preset: store.qualityPreset,
      visuals: store.visuals,
      mapStyle: store.mapStyle,
      pixelRatio: gl?.getPixelRatio?.() ?? null,
      canvas: gl?.domElement ? { w: gl.domElement.width, h: gl.domElement.height } : null,
      profile,
    },
    frame,
    renderer: {
      calls: stats.diag?.calls ?? null,
      triangles: stats.diag?.triangles ?? null,
      callsPeak: stats.diag?.callsPeak ?? null,
      trianglesPeak: stats.diag?.trianglesPeak ?? null,
      programs: gl?.info?.programs?.length ?? null,
      geometries: gl?.info?.memory?.geometries ?? null,
      textures: gl?.info?.memory?.textures ?? null,
      textureBytes: null, // not measurable in-app yet; see TRUE_EARTH_PASS.md
    },
    shadows: runtime?.cinemaShadows ? { ...runtime.cinemaShadows } : null,
    world: {
      lat: round(runtime?.geo?.y, 5),
      lon: round(runtime?.geo?.x, 5),
      altM: round(runtime?.flight?.pos?.y, 1),
      aglM: round(runtime?.flight ? runtime.flight.pos.y - runtime.flight.groundElev : null, 1),
      missing: runtime?.worldReadiness?.missing ?? null,
      // Capture the live streamers, including in production: a missing city
      // needs its queued/building/draping/ready counts, not only draw totals.
      layers: {
        buildings: runtime?.satBuildings?.stats ?? null,
        skyline: runtime?.satSkyline?.stats ?? null,
        roads: runtime?.satRoads?.stats ?? null,
      },
      arrival: runtime?.arrivalStats ? { ...runtime.arrivalStats, terms: undefined } : null,
      speedPreset: store.speedPreset ?? null,
    },
    // WORLD PASS: the latched tier test and request key (null before any engine asked).
    worldPass: worldPassState(),
    traffic: { count: store.trafficCount ?? null, source: store.trafficSource ?? null },
    benchmark,
  };
  // SHIP PASS FRAME report body begin
  // FR-1 / FR-4 / FR-7: the census (programs first used after the reveal,
  // per-layer draws, logical texture + renderbuffer bytes, stalls by phase),
  // and FR-5 / FR-9 / FR-10: the governor, cadence and device-policy state.
  report.census = censusSnapshot();
  if (report.census.textureBytes) report.renderer.textureBytes = Math.round(report.census.textureBytes.totalMiB * 1048576);
  Object.assign(report, frameReportFields());
  // FR-6: frame time graded as the share of frames over 1.5x the target
  // interval (lib/fly/tier-budgets.js gradeReport), from the frame ring.
  const ring = typeof window === 'undefined' ? null : window.__flyStats?.frame?.ring?.();
  if (report.frame && Array.isArray(ring)) report.frame.missed = { targetFps: report.pacing.targetFps || 60, ...missedShare(ring, report.pacing.targetFps || 60) };
  // SHIP PASS FRAME report body end
  report.grade = gradeReport(report);
  return report;
}
