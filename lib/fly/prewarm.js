'use client';
import { satelliteVisualsOn } from './satellite-visuals';
import { createSatelliteArchitectureMaterial } from './satellite-architecture-material';
import { worldPassOn, worldPassConfig } from './world-pass'; // WORLD PASS B x prewarm seam
import { patchQuantMaterial, quantDepthMaterial } from './toy-world/wp-quant'; // WORLD PASS B x prewarm seam
import { createSatelliteWaterMaterial } from './satellite-water';
import { createCinematicTreeMaterial, createCinematicHomeMaterial, createCinematicHomeDepthMaterial } from './cinematic-ground';
import { createCinematicModelMaterial } from './cinematic-models';
import { applyNearGroundMaterial } from './near-ground-material';
import { applyDaylightSurface } from './daylight-depth';
import { applyEarthSurface } from './earth-surface-material';
import { stylizedEarthOn } from './stylized-earth';
import { applyR25Terrain } from './r25-ground';
import { compileCinemaProfiles } from './cinema-profile-prewarm';
import { createTerrainProgramRetention } from './terrain-program-retention.mjs';
import { warmMeasuredWorldProfiles } from './measured-world-prewarm';
import { compileSceneAsync } from './compile-scene-safe';
import { cinemaOn, cinemaProfile } from './cinema-policy';
import { WILD_COVER_ON } from './wild-earth.js';
import { PHOTO_SURFACES_ON } from './photo-flags';
import { useFlyStore } from '../../stores/fly-store';
import { buildGroundScrubGeometry, createGroundScrubMaterial } from './near-ground-detail';
import { applyNightGroundReceiver, createNightGroundSplatMaterial } from './night-ground';
import { LAND_LIGHTS_GROUND, prepareLandTile } from './finish/land/tile-hook.js';
import { yieldToCanvas } from './finish/land/ground-shader.js';
import { groundTwin } from './finish/pace/ground-twin.js';
import { buildSeaMaterial } from './finish/land/sea-drawing.js';
import { FINISH_LAND_ON, FINISH_PACE_ON } from './finish-line.js';

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  FrontSide,
  HalfFloatType,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  MultiplyBlending,
  NearestFilter,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  Vector2,
  WebGLRenderTarget,
} from 'three';
import { EffectPass, EffectAttribute, Pass } from 'postprocessing';
import {
  BEACONS,
  CONTRAIL,
  ENV_UNIFORM as ENV_UNIFORM_BLOCK,
  FOAM,
  GLOBE,
  HILLSHADE,
  LAMBERT_ENV,
  LANDMARKS_3D,
  ONE_SUN,
  SAT_SHADOWS,
  SHADOW_CALM,
  NAV_LIGHTS,
  NIGHT_CITY_R23,
  PARCEL_HOMES,
  PREWARM,
  LIVE_SHADOW_WARM,
  ROAD_PULSE,
  ROOF_CONTENT,
  RUNWAY_LIGHTS,
  SAT_BUILDINGS,
  SAT_ROADS,
  SAT_WATER,
  SKY_OVERLAYS,
  SUBURB_NIGHT,
  TOY,
  WATER_MOON,
  WINDOW_GRID,
} from '@/lib/fly/fly-constants';
import { LitCloudMaterial } from '@/lib/fly/cloud-material';
import { PALETTE, hexToRGB } from '@/lib/fly/toy-world/toy-palette';
import {
  applyBeaconBlink,
  applyBend,
  applyBendAir,
  applyBendAirAnchor,
  applyBendAnchor,
  applyBendAnchorMonument,
  applyBendAnchorSat,
  applyBendAnchorSatSkyline,
  applyBendFade,
  applyBendRoadSat,
  applyBendWaterSat,
  applyFacadeGrid,
  applyFoamLayer,
  applyHillshade,
  applyNavLights,
  applyOverlayCloudGate,
  applyRoadPulse,
  applyRunwayGlow,
  offsetUnits,
} from '@/lib/fly/toy-world/world-bend';
// Traffic trails: the SAME factories the components use, so a warmed program
// can never differ from the drawn one.
import { makeSpotTracerMaterial, patchAirWake } from '@/lib/fly/tracer-spot';
import { makeWakeMaterial } from '@/lib/fly/aircraft-wake';
import { attachLodFade } from '@/lib/fly/lod-crossfade';
import { getFacadeAtlas } from '@/lib/fly/toy-world/sat-building-engine';
import { nightCityOn, satelliteRoadLighting } from '@/lib/fly/night-city';
import { settleOn, sinceRevealMs } from '@/lib/fly/settle';
import { buildPassList } from '@/components/fly/Effects';
import { finishPassChain } from '@/lib/fly/post-policy';
// SHIP PASS FRAME (FR-3, SHADER_READY): the prewarm-registry consumer.
import { shipPassOn } from '@/lib/fly/ship-pass';
// SHIP PASS FRAME (FR-3): ENV_UNIFORM read through its pin, so the owner (and
// verify-env-uniform) can A/B it with ?flags=ENV_UNIFORM for one page load.
// No pin: the constants object itself, i.e. today's reads.
import { pinned } from '@/lib/fly/fly-pins';
import { BUILDING_APPROACH_ON } from '@/lib/fly/world-clarity';
import { compileSignature, pendingRegistryEntries, registryContext, registryWarmState, warmRegistryEntry } from '@/lib/fly/registry-warm';

/**
 * ROUND 21 (A GOVERNOR, §3.1/3.2) — BOOT SHADER PRE-WARM.
 *
 * Before this module the repository contained ZERO
 * `renderer.compile`/`compileAsync` calls (verified by grep across the whole
 * tree). Every material variant in the game therefore compiled ON ITS FIRST
 * DRAW — which for most of them is mid-flight, at the exact moment the thing
 * they belong to appears: the first satellite building chunk, the first tree
 * stand, the first monument, the first night window, the first tier flip. A
 * GLSL compile + link is a synchronous driver stall of tens of milliseconds.
 * That is one of the two mechanisms behind the user's "everything will flash,
 * reappear, disappear" (the other being the PerformanceMonitor flap that the
 * stall then fed).
 *
 * WHAT IS WARMED. A hidden Scene — never added to the main scene, never
 * rendered — carrying one tiny mesh per material VARIANT that ships, built by
 * calling the SAME world-bend `apply*` functions on identically-configured
 * base materials. Program identity in three is decided by
 * `customProgramCacheKey()` (which the apply* functions set) AND by the
 * material/geometry/object parameters that WebGLPrograms folds into its cache
 * key — material class, vertexColors, the map set, instancing, instanceColor,
 * flatShading, side, plus the LIGHT COUNTS, fog and scene environment. The
 * last three are why `compileAsync(warmScene, camera, mainScene)` passes the
 * live scene as `targetScene`: three then gathers lights/fog/environment from
 * the real scene while only compiling the warm scene's materials, so the cache
 * keys match what the production draw will ask for.
 *
 * RETENTION IS THE POINT. three's WebGLPrograms refcounts programs and
 * releases them when the last material holding one is disposed. If the warm
 * materials were thrown away, the warmed programs would be deleted before the
 * real ones asked for them. They are therefore kept in a module cache for the
 * whole session — a few dozen tiny materials, no meshes in any scene, zero
 * draws (which is what keeps Owens ≤ 261 / satellite ≤ 375 / toy ≤ 480
 * untouched).
 *
 * The pass list is warmed for the selected tier and style through the
 * exported `buildPassList` in Effects.jsx — the same descriptor list that
 * builds the production chain. The live composer prepares actual setting
 * changes before drawing; unused tiers never enter this queue. The explicit
 * warmAltStyle review option still prepares the other style at this tier.
 *
 * PREWARM.enabled:false ⇒ nothing in this module ever runs.
 */

// ---------------------------------------------------------------------------
// Session retention. Never disposed on purpose (see RETENTION above).
// ---------------------------------------------------------------------------
const liveShadowWarm = pinned(LIVE_SHADOW_WARM, '__flyLiveShadowWarmOverride').enabled;
const ENV_UNIFORM = pinned(ENV_UNIFORM_BLOCK, '__flyEnvUniformOverride');
const _keep = { scene: null, materials: [], textures: [], passes: [] };
const criticalTerrainByRenderer = new WeakMap();

const _state = {
  started: false,
  done: false,
  warmed: 0, // material variants compiled
  passes: 0, // merged EffectPasses compiled
  ms: 0,
  error: null,
  // --- R24 B (ENV_UNIFORM, recon WB-4 / A5) --------------------------------
  shadowStates: 1, // 2 only under the explicit ENV_UNIFORM shadow-twin opt-in
  requeued: 0, // material variants re-warmed after a LATE scene.environment
  requeuePending: 0, // …still queued, drained at idleBudget per IDLE frame
  hadEnvAtWarm: null, // whether scene.environment existed when the warm ran
  worldProfiles: { required: false, status: 'waiting', variants: 19, cascadeCounts: [], ms: 0, error: null },
  retryWorldProfiles: null,
  bypassWorldProfiles(reason) {
    const state = _state.worldProfiles;
    if (!state.required || state.status === 'ready') return false;
    Object.assign(state, { status: 'bypassed', reason, bypassReason: reason, bypassedAt: performance.now() });
    return true;
  },
};

/** Live state object — PrewarmRig publishes it as `runtime.prewarm`, so the
 *  BootScreen gate reads the same object it mutates (no polling plumbing). */
export function prewarmState() {
  return _state;
}

// ---------------------------------------------------------------------------
// Tiny builders. Geometry content is irrelevant to a program cache key; the
// ATTRIBUTE SET is not (color → vertexColors, uv → USE_UV, instanceColor →
// USE_INSTANCING_COLOR), and the custom a* attributes are included so the warm
// draw call has every attribute its injected GLSL declares.
// ---------------------------------------------------------------------------
const SIZES = {
  aBuildingStyle: 3, aWaterShore: 3, aModelSurface: 2, aModelLight: 3, aModelLocal: 4, aCanopyPhase: 1, aHomeVariant: 1,
  normal: 3,
  uv: 2,
  color: 3,
  aFoam: 1,
  aArc: 1,
  aGlow: 1,
  aBeacon: 1,
  aFacade: 4,
  aEdge: 2,
  aAnchor: 3,
  aBendAnchor: 2,
  aRoadArc: 1,
  aRoadCls: 1,
  aEmissive: 4,
  aPool: 4,
  aLight: 4,
  aTracer: 3,
  aWake: 3,
};

function tri(attrs = []) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
  for (const name of attrs) {
    const n = SIZES[name] ?? 1;
    g.setAttribute(name, new BufferAttribute(new Float32Array(3 * n), n));
  }
  g.setIndex(new BufferAttribute(new Uint16Array([0, 1, 2]), 1));
  return g;
}

function toonRamp(bytes) {
  const t = new DataTexture(new Uint8Array(bytes), bytes.length, 1, RedFormat);
  t.minFilter = NearestFilter;
  t.magFilter = NearestFilter;
  t.needsUpdate = true;
  _keep.textures.push(t);
  return t;
}

/** A 1×1 RGBA texture — content-free; only its PRESENCE moves a cache key. */
function pixel(wrap = false, retain = true) {
  const t = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, RGBAFormat);
  if (wrap) t.wrapS = t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  if (retain) _keep.textures.push(t);
  return t;
}

const IDENTITY = new Matrix4();

function addMesh(scene, geometry, material, opts = {}) {
  const { instanced = false, instanceColor = false, lines = false, cast = false, receive = false, retain = true } =
    opts;
  let o;
  if (lines) {
    o = new LineSegments(geometry, material);
  } else if (instanced) {
    o = new InstancedMesh(geometry, material, 1);
    o.setMatrixAt(0, IDENTITY);
    if (instanceColor) o.setColorAt(0, new Color(1, 1, 1));
  } else {
    o = new Mesh(geometry, material);
  }
  o.frustumCulled = false;
  o.castShadow = cast;
  o.receiveShadow = receive;
  scene.add(o);
  if (retain) _keep.materials.push(material);
  return o;
}

/**
 * Build the warm scene. Every entry mirrors a real consumer — the comment on
 * each names it, and the material options are copied verbatim from that
 * consumer (see the R21 A enumeration in the round record).
 */
function addTerrainWarmMeshes(scene, retain = true, twin = false) {
  // Every ground tile is drawn as a transparent one (three-tile's source flag). WILD_COVER drops the
  // opaque twin: a second ground program, 20 s of linking that the curtain waited for and nothing drew.
  for (const transparent of WILD_COVER_ON ? [true] : [false, true]) {
    const m = new MeshStandardMaterial({ transparent, side: FrontSide });
    m.map = pixel(false, retain);
    applyBendFade(m);
    applyHillshade(m, HILLSHADE, attachLodFade(m));
    applyNearGroundMaterial(m, { surface: 'terrain' });
    if (!LAND_LIGHTS_GROUND) applyNightGroundReceiver(m, 'terrain');
    applyDaylightSurface(m, 'terrain');
    if (stylizedEarthOn()) applyEarthSurface(m);
    applyR25Terrain(m);
    prepareLandTile(m); // FINISH LINE, as FlyScene does
    addMesh(scene, tri(['normal', 'uv']), twin ? groundTwin(m) : m, { retain });
    if (twin && LAND_LIGHTS_GROUND) addMesh(scene, tri(['normal', 'uv']), buildSeaMaterial(), { retain }), addMesh(scene, tri(['normal', 'uv']), buildSeaMaterial(true), { retain }); // FINISH LINE: the first picture may hold water, the sea's or a river's
  }
}

function buildWarmScene(ground = true) {
  const scene = new Scene();
  const warmToy = useFlyStore.getState().mapStyle === 'toy' || PREWARM.warmAltStyle;
  const toyRamp = warmToy ? toonRamp([110, 190, 255]) : null;
  const satRamp = toonRamp(LANDMARKS_3D.satStyle.ramp);
  const add = (g, m, o) => addMesh(scene, g, m, o);

  if (satelliteVisualsOn()) {
    for (const distant of [false, true]) {
      add(tri(['normal','color','uv','aBendAnchor','aBuildingStyle']), createSatelliteArchitectureMaterial({distant, lighting: satelliteVisualsOn('lighting')}), {cast: !distant, receive: !distant});
    }
    // WORLD PASS B x prewarm seam: with WORLD_ARRIVAL's quantize, the near ring draws a decoded variant (and its shadow depth)
    if (worldPassOn('arrival') && worldPassOn('arrival', 'workerPrep') && worldPassOn('arrival', 'drapeCap') && worldPassConfig('arrival')?.worker?.quantize) add(tri(['normal','color','uv','aBendAnchor','aBuildingStyle']), patchQuantMaterial(createSatelliteArchitectureMaterial({lighting: satelliteVisualsOn('lighting')})), {cast: true, receive: true}).customDepthMaterial = quantDepthMaterial();
    add(tri(['normal','uv','aWaterShore']), createSatelliteWaterMaterial());
    add(tri(['normal','color','aAnchor','aModelSurface','aModelLight','aModelLocal']), createCinematicModelMaterial(applyBendAnchorMonument, {merged:true}));
    const tree = add(tri(['normal','color','uv','aCanopyPhase']), createCinematicTreeMaterial(applyBendAnchor), {instanced:true,instanceColor:true,cast:true});
    tree.customDepthMaterial = createCinematicTreeMaterial(applyBendAnchor, {depth:true});
    _keep.materials.push(tree.customDepthMaterial);
    const homeClock = BUILDING_APPROACH_ON ? { value: 0 } : null;
    const homeAttrs = ['normal','color','uv','aHomeVariant'];
    if (homeClock) homeAttrs.push('aHomeBorn');
    const homes = add(tri(homeAttrs), createCinematicHomeMaterial(applyBendAnchor, homeClock), {instanced:true,instanceColor:true,cast:true,receive:true});
    homes.customDepthMaterial = createCinematicHomeDepthMaterial(applyBendAnchor, homeClock);
    _keep.materials.push(homes.customDepthMaterial);
    const scrub = add(buildGroundScrubGeometry(), createGroundScrubMaterial(applyBendAnchor), {instanced:true,instanceColor:true,cast:true,receive:true});
    scrub.customDepthMaterial = createGroundScrubMaterial(applyBendAnchor, true);
    _keep.materials.push(scrub.customDepthMaterial);
    add(tri(['aPool','aLight']), createNightGroundSplatMaterial());
    const clutter = new MeshLambertMaterial({ vertexColors:true, emissive:new Color(0xffffff), emissiveMap:pixel() });
    applyBendAnchor(clutter);
    applyNightGroundReceiver(clutter, 'clutter', { heightM:8, coolFill:0.012 });
    applyDaylightSurface(clutter, 'clutter');
    add(tri(['normal','color','uv']), clutter, {instanced:true,instanceColor:true});
  }

  // ---- 'world-bend' (applyBend) --------------------------------------
  // CloudField shadow discs: MeshBasic + alphaMap, INSTANCED, no instanceColor.
  {
    const m = new MeshBasicMaterial({
      color: '#0b1420',
      transparent: true,
      opacity: 0.5,
      alphaMap: pixel(),
      depthWrite: false,
    });
    applyBend(m);
    const g = new CircleGeometry(1, 3);
    add(g, m, { instanced: true });
  }
  // PlayerGroundShadow: same material shape, NOT instanced.
  {
    const m = new MeshBasicMaterial({
      color: new Color('#0b1420'),
      transparent: true,
      opacity: 0,
      alphaMap: pixel(),
      depthWrite: false,
    });
    applyBend(m);
    add(new CircleGeometry(1, 3), m);
  }

  // ---- 'world-bend-fade-r8' (applyBendFade) --------------------------
  // Toy tree + grass (MeshToon, instanced + instanceColor). One program.
  if (warmToy) {
    const m = new MeshToonMaterial({ color: 0xffffff, gradientMap: toyRamp });
    applyBendFade(m);
    add(new IcosahedronGeometry(1, 0), m, { instanced: true, instanceColor: true, cast: true });
    const m2 = new MeshToonMaterial({ color: 0xffffff, gradientMap: toyRamp });
    applyBendFade(m2);
    add(new ConeGeometry(1, 2.4, 3), m2, { instanced: true, instanceColor: true });
  }
  // SatTintLayer (MeshBasic, vertexColors, multiply blend, position+color only).
  {
    const m = new MeshBasicMaterial({
      vertexColors: true,
      blending: MultiplyBlending,
      transparent: true,
      premultipliedAlpha: true,
      opacity: 1,
      depthWrite: false,
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      // R24 C (recon T11): this warm TWIN carried a raw -2 while production
      // (SatTintLayer) has applied the R21 P8 reversed-depth sign flip since
      // that round — the twin and the material it warms disagreed about the
      // depth convention. Caught by `scripts/verify-depth-offset.mjs`, which is
      // exactly the drift a one-implementation rule exists to prevent. (No
      // program moves: polygonOffset is GL state, not a shader define — so this
      // is a state-fidelity fix, not a cache-key one.) `null` here means "no
      // renderer in scope": the value FlyCanvas latched at context creation.
      polygonOffsetUnits: offsetUnits(null, -2),
    });
    applyBendFade(m);
    add(tri(['color']), m);
  }

  // ---- 'world-bend-fade-foam-r13' (toy WATER) ------------------------
  if (warmToy) {
    const m = new MeshToonMaterial({ vertexColors: true, gradientMap: toyRamp });
    applyBendFade(m);
    applyFoamLayer(m, FOAM.lenM, {
      ...WATER_MOON,
      dir: [TOY.moonDirection[0], TOY.moonDirection[2]],
    });
    add(tri(['normal', 'color', 'aFoam']), m);
  }

  // ---- 'world-bend-fade-pulse-rwy-r8' (toy LAND) ---------------------
  if (warmToy) {
    const m = new MeshToonMaterial({ vertexColors: true, gradientMap: toyRamp });
    applyBendFade(m);
    applyRoadPulse(m, ROAD_PULSE);
    applyRunwayGlow(m, { ...RUNWAY_LIGHTS, color: hexToRGB(PALETTE.runwayLight) });
    add(tri(['normal', 'color', 'aArc', 'aGlow']), m, { receive: true });
  }

  // ---- 'world-bend-fade-beacon-grid-r13' (toy BUILDING) --------------
  if (warmToy) {
    const m = new MeshToonMaterial({
      vertexColors: true,
      side: DoubleSide,
      gradientMap: toyRamp,
    });
    applyBendFade(m);
    applyBeaconBlink(m, BEACONS);
    applyFacadeGrid(m, {
      ...WINDOW_GRID,
      ...(ROOF_CONTENT.enabled
        ? ROOF_CONTENT
        : { ...ROOF_CONTENT, roofGridBoost: 0, roofFloor: 0 }),
      colorA: hexToRGB(PALETTE.windowWarm),
      colorB: hexToRGB(PALETTE.windowCool),
      edgeColor: hexToRGB(PALETTE.windowEdge),
    });
    add(tri(['normal', 'color', 'aBeacon', 'aFacade', 'aEdge']), m, {
      cast: true,
      receive: true,
    });
  }

  // ---- 'world-bend-fade-hill-r19' (the TILE material, both styles) ---
  // TileMaterial starts opaque, but ImageSource defaults transparent:true
  // and the loader copies that property onto the live material. Warm both:
  // the opaque twin alone differs in Three's OPAQUE program bit, leaving the
  // first satellite view to synchronously link the expensive terrain shader.
  if (ground) addTerrainWarmMeshes(scene);

  // ---- 'world-bend-anchor-r8' (applyBendAnchor) ----------------------
  // (a) SatVegLayer canopy + SatAmbientLife boats: Lambert, instanceColor.
  {
    const m = new MeshLambertMaterial({ vertexColors: false });
    applyBendAnchor(m);
    add(new SphereGeometry(1, 3, 2), m, { instanced: true, instanceColor: true });
  }
  // (b) SatParcelHomes: Lambert + vertexColors + emissiveMap (needs uv).
  {
    const m = new MeshLambertMaterial({
      vertexColors: true,
      emissive: new Color(PARCEL_HOMES.night.color),
      emissiveIntensity: 0,
      emissiveMap: pixel(),
    });
    applyBendAnchor(m);
    add(tri(['normal', 'color', 'uv']), m, { instanced: true, instanceColor: true });
  }
  // (c) SatRoadLayer beacons + SatHouseLights: additive Basic, NO instanceColor.
  {
    const m = new MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    applyBendAnchor(m);
    add(new SphereGeometry(1, 3, 2), m, { instanced: true });
  }
  // (d) SatCityGlow + TownGlow domes/cores: additive Basic WITH instanceColor.
  {
    const m = new MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.5,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    applyBendAnchor(m);
    add(new SphereGeometry(1, 3, 2), m, { instanced: true, instanceColor: true });
  }
  // (e) SatAmbientLife plumes: NORMAL blend + map + instanceColor.
  {
    const m = new MeshBasicMaterial({
      color: '#ffffff',
      map: pixel(),
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      depthTest: true,
    });
    applyBendAnchor(m);
    add(new PlaneGeometry(1, 1), m, { instanced: true, instanceColor: true });
  }
  // (f) LandmarkMonuments archetype bodies (both styles → one program).
  {
    const m = new MeshToonMaterial({
      color: LANDMARKS_3D.satStyle.color,
      gradientMap: satRamp,
      vertexColors: true,
    });
    applyBendAnchor(m);
    add(tri(['normal', 'color']), m, { instanced: true });
  }
  // (f2) R24 (Fable, post-merge audit — C review finding F8): under ONE_SUN the
  //      SATELLITE archetypes are MeshLambert (LandmarkMonuments.jsx), so the
  //      Toon twin above no longer covers them — warm the Lambert program too.
  if (ONE_SUN.enabled && ONE_SUN.monumentsLambert) {
    const m = new MeshLambertMaterial({ color: LANDMARKS_3D.satStyle.color, vertexColors: true });
    if (LAMBERT_ENV.enabled) m.reflectivity = LAMBERT_ENV.reflectivity;
    applyBendAnchor(m);
    add(tri(['normal', 'color']), m, { instanced: true });
  }
  // (g) LandmarkMonuments halo — TOY variant carries an alphaMap, the
  //     SATELLITE variant passes alphaMap:null (which is program (c)).
  {
    const m = new MeshBasicMaterial({
      color: PALETTE.monumentHalo,
      transparent: true,
      opacity: 0.5,
      alphaMap: pixel(),
      blending: AdditiveBlending,
      depthWrite: false,
    });
    applyBendAnchor(m);
    add(new CircleGeometry(1, 3), m, { instanced: true });
  }

  // ---- 'world-bend-anchor-monument-r20' (the marquee mesh) -----------
  {
    const m = new MeshToonMaterial({
      vertexColors: true,
      gradientMap: satRamp,
      side: DoubleSide,
    });
    applyBendAnchorMonument(m);
    add(tri(['normal', 'color', 'aAnchor']), m);
  }
  // R24 (Fable, post-merge audit — C review finding F8): the marquee mesh is
  // MeshLambert in satellite under ONE_SUN (MonumentModels.jsx) — its own program.
  if (ONE_SUN.enabled && ONE_SUN.monumentsLambert) {
    const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
    if (LAMBERT_ENV.enabled) m.reflectivity = LAMBERT_ENV.reflectivity;
    applyBendAnchorMonument(m);
    add(tri(['normal', 'color', 'aAnchor']), m);
  }
  // R24 (Fable, post-merge audit — C review finding F9): SHADOW_CALM arms the
  // SatShadowCatcher (FlyScene.jsx); its ShadowMaterial never had a warm twin,
  // so its first compile would land mid-flight over the first city.
  if (SHADOW_CALM.enabled) {
    const m = new ShadowMaterial({
      opacity: SAT_SHADOWS.catcher.opacity,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: offsetUnits(null, -1),
    });
    applyBend(m);
    add(new CircleGeometry(1, 3), m);
  }

  // ---- 'world-bend-anchor-satbldg-r19' × 3 ---------------------------
  // bare / +facade map (medium) / +facade map + night emissiveMap (high).
  // Round 23 (B): the warm set follows the ARM automatically — these are the
  // same apply calls the engine makes, so an armed session warms the '-r23'
  // programs and a disarmed one warms '-r19'. That is the warm-set membership
  // proof for the two new keys: there is only one construction path.
  if (!satelliteVisualsOn('architecture')) {
    const geoAttrs = ['normal', 'color', 'uv', 'aBendAnchor'];
    const win = nightCityOn('windows') ? NIGHT_CITY_R23.windows : null;
    const bare = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
    applyBendAnchorSat(bare, win);
    add(tri(geoAttrs), bare);

    const day = PREWARM.warmAtlases ? getFacadeAtlas(false) : null;
    const night = PREWARM.warmAtlases ? getFacadeAtlas(true) : null;

    const mapped = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
    mapped.map = day ?? pixel(true);
    applyBendAnchorSat(mapped, win);
    add(tri(geoAttrs), mapped);

    const lit = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
    lit.map = day ?? pixel(true);
    lit.emissive = new Color(SAT_BUILDINGS.night.color);
    lit.emissiveIntensity = 0;
    lit.emissiveMap = night ?? pixel(true);
    applyBendAnchorSat(lit, win);
    add(tri(geoAttrs), lit);
  }

  // ---- 'world-bend-anchor-satskyline-r19' (NO uv on this geometry) ---
  if (!satelliteVisualsOn('architecture')) {
    const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
    applyBendAnchorSatSkyline(m);
    add(tri(['normal', 'color', 'aBendAnchor']), m);
  }

  // ---- 'world-bend-water-satglint-r13' -------------------------------
  {
    const m = new MeshPhongMaterial({
      color: 0x000000,
      specular: new Color(SAT_WATER.specular),
      shininess: SAT_WATER.shininess,
      normalMap: pixel(true),
      normalScale: new Vector2(SAT_WATER.normalScale, SAT_WATER.normalScale),
      transparent: true,
      opacity: SAT_WATER.opacity,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    applyBendWaterSat(m);
    add(tri(['normal', 'uv']), m);
  }

  // ---- 'world-bend-road-satnight-r19' --------------------------------
  // Round 23 (B): same rule — armed, this warms '-r23' (with aRoadSide on the
  // stand-in geometry so the warm draw binds the same attribute set the engine
  // will); disarmed it warms '-r19' with the R19 attribute list exactly.
  {
    const m = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });
    const r23 = satelliteRoadLighting();
    applyBendRoadSat(m, SAT_ROADS, SUBURB_NIGHT, r23, (PHOTO_SURFACES_ON||FINISH_LAND_ON)&&cinemaOn());
    if (FINISH_LAND_ON) yieldToCanvas(m); // FINISH LINE, as sat-road-engine.js does
    add(tri(r23 ? ['color', 'aRoadArc', 'aRoadCls', 'aRoadSide'] : ['color', 'aRoadArc', 'aRoadCls']), m);
  }

  // ---- 'world-bend-air' × 3 ------------------------------------------
  {
    const contrail = new MeshBasicMaterial({
      color: new Color(CONTRAIL.color),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
    });
    applyBendAir(contrail, GLOBE.trafficBend);
    add(tri([]), contrail);

    const ribbon = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
    });
    applyBendAir(ribbon, GLOBE.trafficBend);
    add(tri(['color']), ribbon);

    const streak = new LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    applyBendAir(streak, GLOBE.trafficBend);
    add(tri(['color']), streak, { lines: true });

    // Satellite SPOTTER TRAILS ('world-bend-air-tracer-v1'). The colour is
    // itemSize 4 (vertexAlphas is part of the key). Its draw happens in the
    // sky-overlay pass, whose holder-scene variant SkyOverlayPass compiles on
    // first sight during boot; this lit entry covers the frames before the
    // deferral takes effect.
    const spotGeo = tri(['aTracer']);
    spotGeo.setAttribute('color', new BufferAttribute(new Float32Array(12), 4));
    add(spotGeo, makeSpotTracerMaterial());

    // Engine plumes + player contrail ('world-bend-air|ovgate-v1|optical-
    // wake-v1'): previously never warmed at all.
    add(tri(['aWake']), makeWakeMaterial(patchAirWake));
  }

  // ---- 'world-bend-air-anchor' (traffic billboards) ------------------
  {
    const m = new MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      map: pixel(),
    });
    applyBendAirAnchor(m, GLOBE.trafficBend);
    // Same predicate as TrafficLayer: 'world-bend-air-anchor|ovgate-v1'.
    if (SKY_OVERLAYS.cloudGate.enabled && SKY_OVERLAYS.cloudGate.billboards)
      applyOverlayCloudGate(m, { floor: SKY_OVERLAYS.cloudGate.markFloor });
    add(new PlaneGeometry(1, 1), m, { instanced: true, instanceColor: true });
  }

  // ---- 'world-bend-air-anchor-nav' (traffic models) ------------------
  // TWO permutations: primitives mount with vertexColors:false, and every
  // archetype whose GLB resolves flips vertexColors:true post-swap.
  for (const painted of [false, true]) {
    const m = new MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.5,
      flatShading: true,
      vertexColors: painted,
    });
    applyBendAirAnchor(m, GLOBE.trafficBend);
    applyNavLights(m, NAV_LIGHTS);
    add(tri(painted ? ['normal', 'color', 'uv', 'aEmissive'] : ['normal', 'uv', 'aEmissive']), m, {
      instanced: true,
      instanceColor: true,
    });
  }

  return scene;
}

// ---------------------------------------------------------------------------
// ROUND 22 (B SETTLE) — the variants R21 left cold.
//
// Every entry here first draws AFTER the boot reveal, which is precisely the
// definition of a compile the player pays for. The R21 set was built from the
// world-bend registry, so it covers everything that rides a `world-bend-*`
// cache key and nothing that does not: the troika letter material, drei's
// cloud material, the warp burst and the crash flash all sit outside it.
// ---------------------------------------------------------------------------

/**
 * drei's <Clouds> mints its material class INSIDE the component
 * (core/Cloud.js: `class extends material { constructor(){ ...
 * this.onBeforeCompile = ... } }`), so nothing is exported to import. But it
 * also sets NO customProgramCacheKey — which means three keys the program on
 * `material.onBeforeCompile.toString()`, and the closure's SOURCE TEXT is
 * therefore the identity. Reproducing that text verbatim reproduces the key.
 *
 * If drei changes the text in a future upgrade this warm silently stops
 * seeding and starts minting one extra program: a missed optimisation, never a
 * broken frame. (Copied from @react-three/drei core/Cloud.js at the version in
 * package-lock; `opaque_fragment` is the r154+ branch, and this repo is r185.)
 */
function dreiCloudOnBeforeCompile() {
  return (shader) => {
    shader.vertexShader =
      `attribute float cloudOpacity;
               varying float vOpacity;
              ` +
      shader.vertexShader.replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
                 vOpacity = cloudOpacity;
                `
      );
    shader.fragmentShader =
      `varying float vOpacity;
              ` +
      shader.fragmentShader.replace(
        `#include <opaque_fragment>`,
        `#include <opaque_fragment>
                 gl_FragColor = vec4(outgoingLight, diffuseColor.a * vOpacity);
                `
      );
  };
}

function buildExtraScene() {
  const scene = new Scene();
  const add = (g, m, o) => addMesh(scene, g, m, o);

  // ---- drei <Clouds> ×2 ----------------------------------------------------
  // CloudField picks the material CLASS by style (`style.lit ? Lambert :
  // Basic`), passes a real `texture` (⇒ USE_MAP) and drei instances the puffs
  // with a `cloudOpacity` instanced attribute plus per-instance colours. Both
  // classes are warmed: a style flip must not compile a cloud deck.
  for (const Klass of [LitCloudMaterial ?? MeshLambertMaterial, MeshBasicMaterial]) {
    const m = new Klass();
    m.map = pixel();
    m.transparent = true;
    m.depthWrite = false;
    m.onBeforeCompile = dreiCloudOnBeforeCompile();
    const g = new PlaneGeometry(1, 1);
    g.setAttribute('cloudOpacity', new InstancedBufferAttribute(new Float32Array(1), 1));
    add(g, m, { instanced: true, instanceColor: true });
  }

  // ---- WarpBurst / CrashFlash / SpeedLines: PLAIN additive basics -----------
  // Unpatched MeshBasicMaterial has no custom key at all, so its program is
  // decided by the parameter set. Two permutations ship: mapped (the burst
  // sprite) and bare vertex-coloured (the speed-line wedges).
  {
    const m = new MeshBasicMaterial({
      color: 0xffffff,
      map: pixel(),
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      fog: false,
    });
    add(new PlaneGeometry(1, 1), m);
    const m2 = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      fog: false,
    });
    add(tri(['color']), m2);
  }

  // ---- PlayerPlane hull rim ------------------------------------------------
  // PlayerPlane patches the CLONED GLB materials and stamps the key
  // 'player-hull-rim'. The key is what three hashes, so a stand-in material
  // carrying the same key + the same injected GLSL seeds the same program for
  // the common (map + normalMap) GLB material shape. A hangar swap mid-session
  // is what this buys; the boot hull compiles behind the overlay anyway.
  {
    const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.2 });
    m.map = pixel();
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vRimNormal;\nvarying vec3 vRimView;'
        )
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvRimNormal = normalize( transformedNormal );\nvRimView = normalize( -mvPosition.xyz );'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vRimNormal;\nvarying vec3 vRimView;\nuniform vec3 uRimColor;\nuniform float uRimStrength;\nuniform float uRimPower;'
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\nfloat rimF = pow( 1.0 - clamp( dot( normalize( vRimNormal ), normalize( vRimView ) ), 0.0, 1.0 ), uRimPower );\ntotalEmissiveRadiance += uRimColor * rimF * uRimStrength;'
        );
    };
    m.customProgramCacheKey = () => 'player-hull-rim';
    add(tri(['normal', 'uv']), m);
  }

  return scene;
}

/**
 * The troika POI-letter material. PoiLetters is drei's <Text>, i.e.
 * troika-three-text, whose material is DERIVED at first sync() — so it cannot
 * be reproduced by hand and it does not exist until a Text has laid out. The
 * warm therefore builds a real (never-added) Text, waits for its sync, and
 * compiles the mesh it produced.
 *
 * troika-three-text is a transitive dependency (drei's), so the import is
 * dynamic and guarded: an unresolvable module is a missed warm, not a boot
 * failure. Measured in R22: PoiLetters first draws ~2 s after reveal, so this
 * compile lands in front of the player every single satellite boot today.
 */
async function warmTroikaLetters(gl, camera, scene) {
  const mod = await import('troika-three-text');
  const Text = mod?.Text;
  if (!Text) return;
  const t = new Text();
  t.text = 'AB';
  t.fontSize = 1;
  t.anchorX = 'center';
  t.anchorY = 'middle';
  t.outlineWidth = 0.06; // PoiLetters draws an outline — a second derived pass
  t.frustumCulled = false;
  await new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    try {
      t.sync(done);
    } catch {
      done();
    }
    setTimeout(done, 3000); // the SDF worker is not allowed to hold the warm
  });
  const holder = new Scene();
  holder.add(t);
  await compileUnder(gl, dummyRT(), () => gl.compileAsync(holder, camera, scene ?? holder));
  // RETENTION: keeping the Text keeps its derived material — and therefore its
  // program — refcounted for the session (the R21 rule this whole module is
  // built on). It is in no rendered scene, so it costs zero draws.
  _keep.troika = t;
}

/**
 * SHADOW DEPTH MATERIALS. `compileAsync` compiles a material's COLOUR program
 * only; three mints a separate MeshDepthMaterial program per casting material
 * on the first shadow pass, and caches those in WebGLShadowMap for the
 * renderer's life. Driving one real shadow pass over the warm scene (which
 * already carries castShadow meshes) is the only way to reach them, and the
 * cache it fills is exactly the one production will hit.
 */
async function warmShadowDepth(gl, camera, warmScene) {
  // A delayed generic 64px shadow render can force a synchronous first
  // link mid-flight. Once the live composer has warmed and drawn the actual
  // casters, its depth registry also owns every later streamed material.
  const draw = gl.__flyMainDraw;
  if (liveShadowWarm && draw?.enabled && draw.frames > 0 && sinceRevealMs() >= 0 &&
      draw.preflight?.status === 'ready' && draw.preflight.depthDispatches > 0 && gl.shadowMap?.enabled) {
    _slice.shadowAlreadyLive = true;
    return;
  }
  const sm = gl.shadowMap;
  if (!sm || typeof sm.render !== 'function') return;
  const wasEnabled = sm.enabled;
  const wasAutoUpdate = sm.autoUpdate, wasNeedsUpdate = sm.needsUpdate;
  const light = new DirectionalLight(0xffffff, 1);
  light.castShadow = true;
  light.shadow.mapSize.set(64, 64); // a warm needs the PROGRAM, not the pixels
  light.position.set(10, 20, 10);
  warmScene.add(light);
  const prevTarget = gl.getRenderTarget();
  try {
    sm.enabled = true;
    sm.autoUpdate = true;
    sm.needsUpdate = true;
    warmScene.updateMatrixWorld(true);
    light.shadow.updateMatrices?.(light);
    sm.render([light], warmScene, camera);
  } catch {
    // a driver/renderer that refuses the pass = a missed warm
  } finally {
    gl.setRenderTarget(prevTarget);
    sm.enabled = wasEnabled;
    sm.autoUpdate = wasAutoUpdate;
    sm.needsUpdate = wasNeedsUpdate;
    warmScene.remove(light);
    light.shadow.map?.dispose();
    light.dispose?.();
  }
}

/**
 * SMAA looks its edge/area tables up from two base64 data URLs decoded on an
 * HTMLImageElement — an async decode + texture upload that lands on the first
 * frame an SMAA pass actually renders. `buildWarmPasses` already constructs
 * the effect (which starts the decode); this waits for it and uploads, so the
 * first real SMAA frame finds both textures resident.
 */
async function warmSmaaLuts(gl, camera, style, tier) {
  const specs = buildPassList(style, tier, { speedMount: true });
  for (const s of specs) {
    let e = null;
    try {
      e = s.raw({ camera });
    } catch {
      continue;
    }
    for (const key of ['searchTexture', 'areaTexture']) {
      const tex = e?.[key];
      const img = tex?.image;
      if (!img) continue;
      try {
        if (typeof img.decode === 'function' && !img.complete) await img.decode();
        tex.needsUpdate = true;
        gl.initTexture(tex);
        _keep.textures.push(tex);
      } catch {
        // a LUT we cannot pre-decode — the effect still builds it lazily
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Post-chain warm. Uses Effects.jsx's own buildPassList so the merged fragment
// shader text is generated from the same option values production uses.
// ---------------------------------------------------------------------------
const isConvolution = (e) =>
  (e.getAttributes() & EffectAttribute.CONVOLUTION) === EffectAttribute.CONVOLUTION;

/**
 * Compile with the SAME render-target binding production will have.
 *
 * MEASURED, and the single thing that decided whether this module was worth
 * anything: three folds `parameters.outputColorSpace` into the program cache
 * key, and that value is `renderer.outputColorSpace` ('srgb') when drawing to
 * the canvas but `ColorManagement.workingColorSpace` ('srgb-linear') whenever
 * ANY render target is bound. Everything in this game is drawn by the
 * EffectComposer into its input buffer, so production compiles under
 * 'srgb-linear'. A warm with no target bound produced keys identical in all 54
 * other fields and different in that one — 34 of 35 warm variants minted a
 * SECOND program instead of seeding the one production would ask for. Binding
 * a 1×1 target for the duration of the (synchronous) compile fixes it.
 *
 * compileAsync() runs its whole compile() pass synchronously and only then
 * returns a polling promise, so restoring the previous target before the await
 * is both safe and necessary — the frame loop must not find a stray binding.
 */
let _dummyRT = null;
function compileUnder(gl, target, fn) {
  const prev = gl.getRenderTarget();
  if (target !== undefined) gl.setRenderTarget(target);
  let out;
  try {
    out = fn();
  } finally {
    gl.setRenderTarget(prev);
  }
  return out;
}

function dummyRT() {
  if (!_dummyRT) _dummyRT = new WebGLRenderTarget(1, 1);
  return _dummyRT;
}

/** The measured expensive terrain keys, before any live tile may draw.
 * Real reachable cascade profiles are compiled in isolated light scenes.
 * Completed twins remain retained by exact renderer program key; duplicate
 * arrivals release only duplicate owners, never the last warm reference. */
export async function compileCriticalTerrain({ gl, camera, scene, adoptWarmScene, onProfiles, cascadeCounts, twin = false }) {
  let cache = criticalTerrainByRenderer.get(gl);
  if (!cache) {
    // Six completed profile sets covers the measured no-env/env and
    // Classic/Enhanced states with room for a preset change. Pending jobs
    // remain owned until completion; stale ready sets may then be evicted.
    cache = createTerrainProgramRetention({ capacity: 6 });
    criticalTerrainByRenderer.set(gl, cache);
    gl.domElement?.addEventListener('webglcontextlost', () => cache.clear());
    gl.domElement?.addEventListener('webglcontextrestored', () => cache.clear());
  }
  const createWarmScene = () => {
    const owner = new Scene(); addTerrainWarmMeshes(owner, false, twin);
    return { scene: owner, dispose() {
      for (const mesh of owner.children) { mesh.geometry.dispose(); mesh.material.map?.dispose(); mesh.material.dispose(); }
      owner.clear();
    } };
  };
  let job, retained = false;
  try {
    if (cinemaOn()) {
      job = compileCinemaProfiles({ gl, camera, scene, createWarmScene,
        cascadeCounts: cascadeCounts ?? [cinemaProfile().cascades] });
    } else {
      const owner = createWarmScene();
      // Establish ownership before adoption or renderer-state restoration can
      // throw. The safe compile dispatch still runs synchronously this tick.
      job = { ...owner, promise: Promise.resolve(), profiles: [owner] };
      adoptWarmScene?.(owner.scene);
      compileUnder(gl, dummyRT(), () => { job.promise = compileSceneAsync(gl, owner.scene, camera, scene); });
    }
    onProfiles?.(job.profiles.map(profile => profile.cascades ?? null));
    const keys = []; let missingKey = false;
    for (const profile of job.profiles) profile.scene.traverse(object => {
      for (const material of Array.isArray(object.material) ? object.material : object.material ? [object.material] : []) {
        const key = gl.properties.get(material).currentProgram?.cacheKey;
        if (typeof key === 'string') keys.push(key); else missingKey = true;
      }
    });
    // Dispatch is synchronous. Missing identity must never alias another set.
    const key = keys.length && !missingKey ? JSON.stringify([...new Set(keys)].sort()) : Symbol('unverified-terrain-program');
    retained = true;
    return await cache.retain(key, job);
  } catch (error) {
    if (job && !retained) { await Promise.allSettled([job.promise]); job.dispose(); }
    throw error;
  }
}

/**
 * Collect the INTERNAL passes an effect owns (BloomEffect's luminance +
 * mipmap-blur passes, DepthOfFieldEffect's CoC/blur/mask passes, SMAA's edge
 * and weights passes). They are separate fullscreen materials with separate
 * programs, and they are compiled lazily by the effect's own update() — which
 * a warm never calls, because calling it would need real input buffers and,
 * for the DEPTH effects, a real depth texture. Compiling their scenes directly
 * gets the programs without any of that.
 *
 * Without this, dropping to the tier where bloom is absent released bloom's
 * three internal programs and returning recompiled them — the last 3 of the
 * ladder's program churn.
 */
function collectSubPasses(effect, out = [], depth = 0) {
  if (!effect || depth > 2) return out;
  for (const key of Object.keys(effect)) {
    const v = effect[key];
    if (v instanceof Pass && !out.includes(v)) {
      out.push(v);
      collectSubPasses(v, out, depth + 1);
    }
  }
  return out;
}

function buildWarmPasses(camera, style, tier) {
  const specs = buildPassList(style, tier, { speedMount: true });
  const effects = [];
  for (const s of specs) {
    // A standalone cloud pass splits aerial perspective from the color grade.
    // Preserve that boundary so warm and runtime compile the same effect groups.
    if (s.boundary) { effects.push(null); continue; }
    try {
      const e = s.raw({ camera });
      if (e) effects.push(e);
    } catch {
      // A descriptor we cannot construct headlessly is a MISSED warm, never a
      // broken boot.
    }
  }
  const passes = [];
  for (let i = 0; i < effects.length; i++) {
    if (!effects[i]) continue;
    const group = [effects[i]];
    if (!isConvolution(effects[i])) {
      let next = null;
      while ((next = effects[i + 1]) && !isConvolution(next)) {
        group.push(next);
        i++;
      }
    }
    passes.push(new EffectPass(camera, ...group));
  }
  // R24 C (POST_ORDER): the SAME per-pass policy the live composer applies, so
  // the warmed merged program carries the same DITHERING define. Without this
  // the warm would compile a program the real chain never binds — the exact
  // failure mode the el()/raw() twin rule exists to prevent.
  return finishPassChain(passes);
}

// ---------------------------------------------------------------------------
// Entry point.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// ROUND 22 (B SETTLE) — THE COMPILE QUEUE AND THE IDLE SLICE.
//
// R21's warm was one straight-line await chain, and BootScreen stopped WAITING
// for it at PREWARM.maxMs — but the chain kept running, and every
// `compileAsync` performs its compile SYNCHRONOUSLY before handing back a
// polling promise. So on any machine where the warm outran the cap (a cold
// HDRI is up to 4 s of `envWaitMs` before the first compile even starts), the
// remainder of the compile train landed in the first seconds of flight, one
// driver stall per await, in front of the player. That is the user's "brief
// stutter a few seconds after boot".
//
// The warm is now a QUEUE. Pre-reveal it drains as fast as it can, which is
// free — the overlay is up and there is nothing to stutter. The moment the
// reveal happens (or the boot budget expires) the drain STOPS and whatever is
// left is handed to `prewarmSliceStep`, which PrewarmRig calls at most
// SETTLE_CALM.prewarmSlice.perIdleRaf times per frame and only on frames that
// are already comfortable. A compile still costs what it costs; it just costs
// it one frame at a time, in a frame that had room.
// ---------------------------------------------------------------------------

const _pending = [];
const _slice = {
  queued: 0,
  compiledPreReveal: 0,
  compiledPostReveal: 0,
  sliceMs: 0, // worst single post-reveal unit
  running: false,
};

function warmSelectionKey() {
  const store = useFlyStore.getState();
  return [store.mapStyle, store.visuals, store.qualityPreset, store.qualityTier,
    cinemaOn(store) ? cinemaProfile().name : 'legacy'].join('/');
}

function enqueue(name, fn, { onSkip, allowBusy = false } = {}) {
  const selection = warmSelectionKey();
  const unit = { name, allowBusy, fn: () => {
    // A unit can wait behind a driver link while the player changes settings.
    // Do not dispatch the now-unused selection when its turn finally arrives.
    if (selection !== warmSelectionKey()) { onSkip?.(); return; }
    return fn();
  } };
  const firstOptional = allowBusy ? _pending.findIndex(item => !item.allowBusy) : -1;
  _pending.splice(firstOptional < 0 ? _pending.length : firstOptional, 0, unit);
  _slice.queued += 1;
}

function publishPrewarmStats() {
  if (typeof window === 'undefined') return;
  (window.__flyStats ??= {}).prewarm = {
    warmed: _state.warmed,
    passes: _state.passes,
    ms: _state.ms,
    error: _state.error,
    shadowStates: _state.shadowStates,
    requeued: _state.requeued,
    requeuePending: _state.requeuePending,
    worldProfiles: _state.worldProfiles,
    // R22 B — the slice instrument (plan §6.1).
    queued: _slice.queued,
    compiledPreReveal: _slice.compiledPreReveal,
    compiledPostReveal: _slice.compiledPostReveal,
    pending: _pending.length,
    sliceMs: _slice.sliceMs,
    ...(liveShadowWarm ? { shadowAlreadyLive: !!_slice.shadowAlreadyLive } : {}),
    // SHIP PASS FRAME (FR-3): the registry consumer (absent flag-off).
    ...(shipPassOn('SHADER_READY') ? { registry: { ...registryWarmState(), queued: _registryQueued.size } } : {}),
  };
}

// ---------------------------------------------------------------------------
// SHIP PASS FRAME (FR-3, SHADER_READY) — THE REGISTRY CONSUMER.
//
// Queues one warm unit per prewarm-registry entry that is reachable under
// (tier, preset, device, Ship Pass flags) and not yet compiled under the
// current compile signature (lib/fly/registry-warm.js). Units ride the SAME
// queue as every other warm: drained straight through while the boot overlay
// is up, then one per comfortable frame (prewarmSliceStep). Each compiles
// against the LIVE scene under the 1×1 render-target binding (compileUnder),
// so the key is production's. Flag off: never called.
// ---------------------------------------------------------------------------
const _registryQueued = new Set();

/**
 * Queue only the current selection, including when a caller supplies `tiers`.
 * `reason` is diagnostics only ('boot' | 'tier' | 'rescan' | 'env'). Returns
 * the number of units queued.
 */
export function queueRegistryWarm({ gl, camera, scene, tiers, preset, reason = 'boot' }) {
  if (!PREWARM.enabled || !shipPassOn('SHADER_READY') || !gl || !camera) return 0;
  const store = useFlyStore.getState();
  let n = 0;
  for (const tier of tiers ?? [store.qualityTier]) {
    if (tier !== store.qualityTier || (preset != null && preset !== store.qualityPreset)) continue;
    const ctx = registryContext({ tier, preset: preset ?? store.qualityPreset });
    const sig = compileSignature(ctx, scene, gl);
    for (const entry of pendingRegistryEntries(ctx, sig)) {
      const id = `${entry.key}|${sig}`;
      if (_registryQueued.has(id)) continue;
      _registryQueued.add(id);
      n++;
      const release = () => {
        _registryQueued.delete(id);
        registryWarmState().queued = _registryQueued.size;
      };
      enqueue(`registry:${reason}:${entry.key}`, () =>
        warmRegistryEntry(entry, {
          gl,
          scene,
          sig,
          compile: (holder) => compileUnder(gl, dummyRT(), () => gl.compileAsync(holder, camera, scene ?? holder)),
        }).finally(release), { onSkip: release }
      );
    }
  }
  registryWarmState().queued = _registryQueued.size;
  if (n) publishPrewarmStats();
  return n;
}

async function runUnit(u) {
  const t = performance.now();
  try {
    await u.fn();
  } catch (err) {
    if (!_state.error) _state.error = `${u.name}: ${String(err?.message ?? err)}`;
  }
  const ms = performance.now() - t;
  if (sinceRevealMs() < 0) {
    _slice.compiledPreReveal += 1;
  } else {
    _slice.compiledPostReveal += 1;
    if (ms > _slice.sliceMs) _slice.sliceMs = Math.round(ms);
  }
}

/**
 * Drain the queue one unit at a time until the boot budget is spent or the
 * world has been revealed. `budgetMs === Infinity` reproduces R21 exactly (the
 * whole chain, straight through) and is what a flag-off session takes.
 */
async function drain(t0, budgetMs) {
  while (_pending.length) {
    if (budgetMs !== Infinity && (performance.now() - t0 >= budgetMs || sinceRevealMs() >= 0)) {
      return;
    }
    await runUnit(_pending.shift());
  }
}

/**
 * ONE slice. Called from PrewarmRig's frame loop. Re-entrancy is guarded (a
 * unit is async and spans frames), and the caller decides whether the frame
 * has room — this only decides how many units a permitted call may take.
 */
export async function prewarmSliceStep(max = 1, { busy = false } = {}) {
  // The boot drain owns the queue until it completes. Otherwise useFrame can
  // start a second compile beside the required warm, defeating both budgets.
  if (!_state.done || sinceRevealMs() < 0 || _slice.running || !_pending.length) return _pending.length;
  _slice.running = true;
  try {
    for (let i = 0; i < max && _pending.length && (!busy || _pending[0].allowBusy); i++) {
      await runUnit(_pending.shift());
    }
  } finally {
    _slice.running = false;
    publishPrewarmStats();
  }
  return _pending.length;
}

/** How much warm is still owed (0 = the session is fully compiled). */
export function prewarmPending() {
  return _pending.length;
}

export function prewarmBusyUnitPending() {
  return _state.done && _pending[0]?.allowBusy === true;
}

let worldWarmPending = null;
function warmMeasuredWorld(gl, camera, scene) {
  _state.retryWorldProfiles = () => {
    if (worldWarmPending || !['failed', 'bypassed', 'invalidated'].includes(_state.worldProfiles.status)) return false;
    warmMeasuredWorld(gl, camera, scene).catch(error => {
      _state.error = `measured-world-profiles: ${String(error?.message ?? error)}`;
    });
    return true;
  };
  const pending = warmMeasuredWorldProfiles({ gl, camera, scene, state: _state.worldProfiles,
    cascadeCounts: [cinemaProfile().cascades] });
  worldWarmPending = pending;
  const clear = () => { if (worldWarmPending === pending) worldWarmPending = null; };
  pending.then(clear, clear);
  return pending;
}

/**
 * THE ENVIRONMENT RE-KEY — measured, and the single biggest thing R21's warm
 * still missed.
 *
 * R21 waits for `scene.environment` before compiling, because three folds
 * envMapMode (306 = CubeUVReflectionMapping) and envMapCubeUVHeight into the
 * program cache key of every lit material. That wait is CAPPED at
 * PREWARM.envWaitMs (4 s) so a dead HDRI cannot skip the warm — and on a cold
 * or slow HDRI the cap is exactly what fires. The warm then runs with NO
 * environment, mints the `...,false,...` permutation of every lit material,
 * and when the HDRI finally resolves the whole set compiles again under
 * `...,306,2048,...`.
 *
 * Measured at Powell OH with the HDRI held back 9 s (E CERT's recipe), the
 * post-reveal program census was +13 in EVERY run of both arms, and the 13
 * cache keys are: three PMREM/background programs (the equirect→CubeUV bake
 * itself) plus ten `physical`/`lambert`/`phong` variants differing from the
 * warmed ones in precisely those two fields.
 *
 * So the warm re-runs — ONCE — when the environment finally arrives. Every
 * program already resident LINKS instead of compiling (that is what the
 * module's retention is for), only the env-keyed permutations are new, and
 * because it goes through the QUEUE it lands one compile per healthy frame
 * instead of thirteen in a train.
 */
let _envRequeued = false;

const WARM_MESHES_PER_SLICE = 4;

/** Keep the owned twins and their order intact while Three walks a fixed
 * subset. The live scene is used only for the exact light/environment keys. */
function queueWarmSceneSlices(name, gl, camera, targetScene, owner, { allowBusy, onDone } = {}) {
  for (let i = 0; i < owner.children.length; i += WARM_MESHES_PER_SLICE) {
    const objects = owner.children.slice(i, i + WARM_MESHES_PER_SLICE);
    const holder = {
      traverse: visit => { for (const object of objects) object.traverse(visit); },
      traverseVisible: visit => { for (const object of objects) object.traverseVisible(visit); },
    };
    const last = i + WARM_MESHES_PER_SLICE >= owner.children.length;
    enqueue(`${name}-${i}`, async () => {
      await compileUnder(gl, dummyRT(), () => gl.compileAsync(holder, camera, targetScene ?? owner));
      if (last) onDone?.();
    }, { allowBusy });
  }
}

function queueExtraEnvironmentWarm({ gl, camera, scene }) {
  if (_envRequeued || !settleOn() || !_keep.scene) return false;
  _envRequeued = true;
  if (cinemaOn()) enqueue('env-rekey-measured-world-profiles', () => warmMeasuredWorld(gl, camera, scene));
  if (_keep.extraScene) queueWarmSceneSlices('env-rekey', gl, camera, scene, _keep.extraScene);
  publishPrewarmStats();
  return true;
}

/**
 * Warm the current world's material variants and selected post chain. Required
 * terrain/world programs finish first; optional selected work drains within
 * the boot budget, then continues on idle frames. Actual setting changes use
 * the live preparation gate. Errors are recorded here; required readiness is
 * tracked separately and is never certified by this queue merely finishing.
 */
export async function runPrewarm({ gl, camera, scene, adoptWarmScene, terrainGate }) {
  if (!PREWARM.enabled || _state.started) return _state;
  _state.started = true;
  if (FINISH_PACE_ON) { // FINISH LINE: what has not linked stays out of the picture and the curtain waits for it (composer-preflight.js), so nothing needs a twin that links ahead of it
    Object.assign(_state.worldProfiles, { required: false, status: 'not-required' });
    _state.done = true;
    publishPrewarmStats();
    return _state;
  }
  const t0 = performance.now();
  // R22: every addition below — the extra variants, the shadow-depth pass, the
  // LUT decode, the alt style AND the slicing itself — is gated on the SETTLE
  // flag. Without SETTLE_CALM the selected material/post warm drains without
  // the optional additions or a slicing budget.
  const r22 = settleOn();
  try {
    const gate = terrainGate?.();
    // Measured world colors use different program keys. Dispatch the active
    // profile once terrain has been submitted; both can link under the
    // curtain. Generic warm owns terrain twins and must wait for real links,
    // even when the content gate has already timed out.
    await gate?.waitForDispatch();
    if (gate?.state.status !== 'disposed') {
      if (cinemaOn()) {
        try { await warmMeasuredWorld(gl, camera, scene); }
        catch (error) { _state.error = `measured-world-profiles: ${String(error?.message ?? error)}`; }
      } else Object.assign(_state.worldProfiles, { required: false, status: 'not-required' });
      // WILD_COVER: the gate already owns the one ground program, so the rest leave it alone and link beside it.
      // After it, they were two more seconds of curtain and most of the first minute's compiles in flight.
      if (!WILD_COVER_ON) await gate?.waitForPrograms();
    }
    if (gate?.state.status === 'disposed') {
      _state.started = false;
      return _state;
    }
    const buildMaterials = () => {
      // The legacy atlas variants need the same textures as their producers.
      if (PREWARM.warmAtlases && !satelliteVisualsOn('architecture')) {
        try {
          gl.initTexture(getFacadeAtlas(false));
          gl.initTexture(getFacadeAtlas(true));
        } catch {
          // Atlas build/upload failed; the variants fall back to a pixel.
        }
      }
      const owner = buildWarmScene(!(WILD_COVER_ON && gate));
      _keep.scene = owner;
      // The live CSM scan cannot see retained off-scene twins.
      adoptWarmScene?.(owner);
      return owner;
    };
    const recordMaterials = () => {
      _state.warmed = _keep.materials.length;
      _state.hadEnvAtWarm = !!scene?.environment;
    };
    const queueOptional = warmScene => {
      if (r22 && PREWARM.warmExtra) {
        enqueue('extra-materials', async () => {
          const extra = buildExtraScene();
          _keep.extraScene = extra;
          adoptWarmScene?.(extra);
          await compileUnder(gl, dummyRT(), () => gl.compileAsync(extra, camera, scene ?? extra));
          _state.warmed = _keep.materials.length;
        });
        enqueue('troika-letters', () => warmTroikaLetters(gl, camera, scene));
        if (gl.shadowMap.enabled && (!cinemaOn() || cinemaProfile().cascades > 0)) {
          enqueue('shadow-depth', () => warmShadowDepth(gl, camera, warmScene));
        }
      }
      if (r22 && PREWARM.warmSmaaLuts) {
        const selected = useFlyStore.getState();
        enqueue('smaa-luts', () => warmSmaaLuts(gl, camera, selected.mapStyle, selected.qualityTier));
      }
      // Only the selected post tier; the live composer handles setting changes.
      if (PREWARM.warmEffectsAltTier) {
        const alpha = !!gl.getContext().getContextAttributes()?.alpha;
        const size = gl.getDrawingBufferSize(new Vector2());
        const selected = useFlyStore.getState();
        const styles = r22 && PREWARM.warmAltStyle
          ? [selected.mapStyle, selected.mapStyle === 'toy' ? 'satellite' : 'toy']
          : [selected.mapStyle];
        for (const style of styles) {
          enqueue(`passes-${style}/${selected.qualityTier}`, () =>
            warmPassGroup(gl, camera, style, selected.qualityTier, alpha, size));
        }
      }
      if (shipPassOn('SHADER_READY')) queueRegistryWarm({ gl, camera, scene, reason: 'boot' });
    };

    // The phone's exact world and terrain programs are ready above. A single
    // generic compile can run well past the boot budget. Let the existing
    // frame-budgeted queue handle those twins after the first picture.
    const deferGeneric = r22 && (sinceRevealMs() >= 0 ||
      (cinemaOn() && cinemaProfile().name.startsWith('phone')));
    if (deferGeneric) {
      const hasLegacyAtlasUpload = PREWARM.warmAtlases && !satelliteVisualsOn('architecture');
      enqueue('generic-materials-build', () => {
        const owner = buildMaterials();
        queueWarmSceneSlices('generic-materials', gl, camera, scene, owner, { allowBusy: true, onDone: recordMaterials });
        queueOptional(owner);
      }, { allowBusy: !hasLegacyAtlasUpload });
    } else {
      const owner = buildMaterials();
      await compileUnder(gl, dummyRT(), () => gl.compileAsync(owner, camera, scene ?? owner));
      recordMaterials();
      queueOptional(owner);
    }
    if (!deferGeneric) await drain(t0, r22 ? PREWARM.maxMs : Infinity);
  } catch (err) {
    _state.error = String(err?.message ?? err);
  }
  _state.ms = Math.round(performance.now() - t0);
  _state.done = true;
  // Critical terrain and the measured world above prepare only the active
  // cascades. CinemaShadowRig + composer preflight prepare real transitions;
  // a settled Ultra flight must not launch standby CSM0/1/2 programs.
  queueAltShadowWarm({ gl, camera, scene }); // existing disabled review opt-in
  publishPrewarmStats();
  return _state;
}

/** One (style, tier) composition of the post chain — a single queue unit. */
async function warmPassGroup(gl, camera, style, tier, alpha, size) {
  const passes = buildWarmPasses(camera, style, tier);
  for (let i = 0; i < passes.length; i++) {
    const pass = passes[i];
    // The composer's autoRenderToScreen flips the LAST pass to
    // renderToScreen, which both changes EffectMaterial.encodeOutput
    // (a define) and drops the render-target binding ('srgb' instead of
    // 'srgb-linear'). Mirror both or the tail of the chain warms into a
    // program nothing will ever ask for.
    const last = i === passes.length - 1;
    try {
      pass.initialize(gl, alpha, HalfFloatType);
      pass.setSize(size.width || 1, size.height || 1);
      pass.renderToScreen = last;
            // MEASURED: the composer hands every pass a depth texture the
            // moment ANY effect declares EffectAttribute.DEPTH — the aerial
            // perspective in satellite-high, the tilt-shift DOF in toy-high —
            // and setDepthTexture writes DEPTH_PACKING (3200) into the merged
            // material's DEFINES. It stays written for the rest of the
            // session, including after the tier drops and the depth texture is
            // deleted. Warming without it produced DEPTH_PACKING 0: a merged
            // program identical in every other respect that nothing would ever
            // ask for. Passing null keeps the uniform empty and the define
            // right, which is all a warm needs.
      pass.setDepthTexture(null);
      // pass.scene holds the fullscreen triangle carrying the merged
      // EffectMaterial; compiling THAT needs no render target and no
      // depth texture, unlike an actual pass.render().
      await compileUnder(gl, last ? null : dummyRT(), () =>
        gl.compileAsync(pass.scene, pass.camera)
      );
      for (const effect of pass.effects ?? []) {
        for (const sub of collectSubPasses(effect)) {
          if (!sub.scene || !sub.camera || !sub.fullscreenMaterial) continue;
          try {
            await compileUnder(gl, dummyRT(), () => gl.compileAsync(sub.scene, sub.camera));
          } catch {
            // an internal pass we cannot warm — skip it
          }
        }
      }
      _keep.passes.push(pass); // retained: the program stays refcounted
      _state.passes++;
    } catch {
      // one composition failed to warm — keep going
    }
  }
}

// ---------------------------------------------------------------------------
// R24 B (ENV_UNIFORM, recon A5 / WB-4) — THE IDLE WARM QUEUE.
//
// The late environment repair and explicit alternate-shadow review opt-in use
// at most `ENV_UNIFORM.idleBudget`
// compileAsync calls per IDLE frame, and a frame slower than
// `ENV_UNIFORM.idleFrameMs` is skipped entirely. Everything here runs strictly
// AFTER `_state.done`, i.e. outside the window BootScreen's reveal gate waits
// on (BootScreen.jsx:146 gates on `done || now - t0 >= PREWARM.maxMs`), so
// BOOT.maxBootMs and the reveal timing cannot move.
//
// PREWARM.envWaitMs caps how long the warm waits for scene.environment. On a
// throttled network the cap wins, the warm compiles the NO-ENVIRONMENT
// permutation of every lit material, and when the HDRI finally lands three
// re-keys them all — synchronously, inside the frame loop, AFTER the world is
// already visible (the archived A5 measurement: 179–714 ms worst frames at
// reveal + 10 s; a clean-network boot shows none of it).
//
// The re-queue re-compiles the SAME retained warm materials against the scene
// that now HAS an environment, ONE AT A TIME, on IDLE frames only. It never
// runs inside the boot gate and never in bulk, so BOOT.maxBootMs and the
// reveal timing cannot move — the whole point is to spend headroom that
// already exists rather than to buy the compiles back earlier.
// ---------------------------------------------------------------------------

const _queue = []; // [{ gl, camera, target, meshes, i, tag }]
let _sliceScene = null;
let _altShadowRuns = 0; // at most 2: once at `done`, once after an env repair

/** Push a slice job: one mesh compiled per idle frame against `target`. */
function pushWarmJob(gl, camera, target, tag) {
  const meshes = [];
  _keep.scene?.traverse((o) => {
    if (o.isMesh) meshes.push(o);
  });
  if (!meshes.length) return false;
  _queue.push({ gl, camera, target, meshes, i: 0, tag });
  _state.requeuePending = _queue.reduce((n, q) => n + (q.meshes.length - q.i), 0);
  return true;
}

// Explicit ENV_UNIFORM opt-in only; disabled in ordinary player sessions.
function queueAltShadowWarm({ gl, camera, scene }) {
  if (!PREWARM.enabled || !ENV_UNIFORM.enabled || !ENV_UNIFORM.warmBothShadowStates) return false;
  if (_altShadowRuns >= 2 || !scene || !camera) return false;
  const lights = [];
  scene.traverse((o) => {
    if (o.isLight) lights.push(o);
  });
  if (!lights.some((o) => o.shadow)) return false; // no rig ⇒ no second key
  const target = new Scene();
  target.environment = scene.environment;
  target.fog = scene.fog;
  for (const l of lights) {
    const c = l.clone();
    // Object3D.copy carries castShadow across, so inverting it here is enough
    // to mint the other `shadows.length` — on a clone that nothing renders.
    if (c.shadow) c.castShadow = !l.castShadow;
    c.matrixAutoUpdate = false;
    c.matrix.copy(l.matrixWorld);
    c.matrix.decompose(c.position, c.quaternion, c.scale);
    c.updateMatrixWorld(true);
    target.add(c);
  }
  // Retained: three keys a render state on the target object, and a target
  // that is collected would leak that state's slot on every re-queue.
  (_keep.altShadowTargets ??= []).push(target);
  _altShadowRuns += 1;
  return pushWarmJob(gl, camera, target, 'alt-shadow');
}

/**
 * Call when `scene.environment` becomes non-null AFTER the warm ran without
 * one. Idempotent and cheap to call speculatively: it returns immediately
 * unless there is genuinely a no-environment warm to repair.
 */
export function requeueForEnvironment({ gl, camera, scene }) {
  if (!PREWARM.enabled || !ENV_UNIFORM.enabled || !ENV_UNIFORM.requeueForEnvironment) return false;
  if (!_state.done || _state.hadEnvAtWarm !== false) return false;
  if (!scene || !scene.environment) return false;
  _state.hadEnvAtWarm = true; // one repair per session
  const ok = pushWarmJob(gl, camera, scene, 'env');
  queueExtraEnvironmentWarm({ gl, camera, scene });
  queueAltShadowWarm({ gl, camera, scene });
  return ok;
}

/**
 * Drain the re-queue. Called once per frame with the LAST frame's duration;
 * a frame slower than `idleFrameMs` is not idle and is skipped entirely, so
 * the repair can never pile onto a frame that is already long.
 */
export function pumpRequeue(lastFrameMs) {
  if (!_queue.length) return 0;
  if (lastFrameMs > ENV_UNIFORM.idleFrameMs) return 0;
  const q = _queue[0];
  let n = 0;
  // A one-mesh scene per compile: gl.compileAsync(scene, …) walks the WHOLE
  // scene, so slicing means handing it one object at a time. The clone shares
  // its geometry AND its material by reference, so the key it mints is
  // production's — and the retained warm scene is never restructured.
  const holder = (_sliceScene ??= new Scene());
  while (n < ENV_UNIFORM.idleBudget && q.i < q.meshes.length) {
    const mesh = q.meshes[q.i++];
    try {
      holder.clear();
      holder.add(mesh.clone());
      compileUnder(q.gl, dummyRT(), () => q.gl.compileAsync(holder, q.camera, q.target));
      _state.requeued += 1;
    } catch {
      // one variant failed — the rest of the queue is still worth draining
    }
    n += 1;
  }
  holder.clear();
  if (q.i >= q.meshes.length) {
    if (q.tag === 'alt-shadow') _state.shadowStates = 2;
    _queue.shift();
  }
  _state.requeuePending = _queue.reduce((m, j) => m + (j.meshes.length - j.i), 0);
  publishPrewarmStats();
  return n;
}
