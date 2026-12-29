import { findAirportSurface, projectAirportPoint } from './operations-airports';
import { Texture, Vector3 } from 'three';
import { isTerrainPreview } from './critical-terrain-prewarm.mjs';
// R24 A (W1a): vendored three-tile 0.12.1 — lib/fly/vendor/three-tile/VENDOR.md
// is the patch ledger (verbatim copy at this commit; every later patch is a
// named switch in TERRA_PACE that is byte-verbatim upstream when off).
import { TileMap, TileMesh, LoaderFactory, R24_SWITCHES, setLodFadeHook as setVendorLodFadeHook, setFlyPatch, setDemErrorTable, flyGetPatch, flyBoundaryEdgesFast, flyBoundaryEdgesRef, flySkirtStats, flyEdgeCapture, flyTileHoldStats } from './vendor/three-tile/index.js';
import { settleNoopOn } from './load-guard';
import { HILLSHADE, TERRA_PACE, GLOBE, WORLD_EDGE, TERRAIN_LIGHT, TERRA_SHARP, TERRA_PIPE, TERRA_CACHE, ARRIVAL_GATE, FRAME_PACE, TILE_HOLD } from './fly-constants';
import { TileResidency, DEFAULT_TERRAIN_RESIDENT_BYTES } from './tile-residency';
import { STYLIZED_EARTH, stylizedEarthOn } from './stylized-earth';
import { LIVING_EARTH } from './living-earth';
import { includeTitleEye } from './world-readiness';
import { arrivalCovered } from './cloud-arrival.js';
import { FAST_START_ON } from './launch-pass.js';
import { loungeSmooth } from './lounge-smooth.js';
import { FINISH_PACE_CFG, FINISH_PACE_ON } from './finish-line.js';
import { Dive } from './finish/pace/dive.js';
import { InView } from './finish/pace/in-view.js';
import { SEAT } from './observation-config';
import { TerrainGroundQuery, noteGroundChanged } from './terrain-ground-query';
import { markPhase } from './frame-stats';
// R25 D GROUND: the relief builder the terrain-rgb path runs on the main
// thread (vendored PATCH 33), the relief/mesh flags, and the mesh latch
// (installed by lib/fly/r25-ground.js; false when nothing installed it).
import { R25_GROUND, RIDGE_FLOW } from './fly-constants';
import { RIDGE_FLOW_ON } from './world-clarity.js';
import { WILD_TERRAIN_CFG, WILD_TERRAIN_ON } from './wild-earth.js';
import { FINISH_NATURE_ON } from './finish-line.js';
import { reliefFromGrid, r25MeshLatched } from './r25-relief';

// R24 A — the ONE place the vendored bundle's patch switchboard is fed.
// The bundle never imports app code (its import list is `three` alone, gated
// by scripts/verify-vendor-three-tile.mjs), so the switches are poked in here
// at module-import time, before any TileMap exists. With TERRA_PACE.enabled
// false every field stays false and every patched function runs its verbatim
// upstream body. See lib/fly/vendor/three-tile/VENDOR.md.
/**
 * The live TERRA_PACE config, with a harness/diagnosis override on top.
 * `window.__flyTerraPaceOverride = { enabled: true, keepResident: true }` (set
 * before Fly mode mounts — addInitScript, or the pause menu console) flips the
 * switches without editing constants, which is what makes an A/B possible on
 * the USER'S machine, where every fps/stall number of this round has to be
 * measured. The R16 weather-pin idiom; production reads nothing extra.
 */
export function resolveTerraPace() {
  const pin = typeof window !== 'undefined' ? window.__flyTerraPaceOverride : null;
  return pin ? { ...TERRA_PACE, ...pin } : TERRA_PACE;
}

export function applyTerraPaceSwitches(cfg = resolveTerraPace()) {
  const on = !!cfg?.enabled;
  R24_SWITCHES.skirtFast = on && !!cfg.skirtFast;
  R24_SWITCHES.skirtWorker = on && !!cfg.skirtWorker;
  R24_SWITCHES.timerFix = on && !!cfg.timerFix;
  R24_SWITCHES.mergeHysteresis = on && !!cfg.mergeHysteresis;
  R24_SWITCHES.keepResident = on && !!cfg.keepResident;
  R24_SWITCHES.parallelLoad = on && !!cfg.parallelLoad;
  R24_SWITCHES.imageBitmap = on && !!cfg.imageBitmap;
  R24_SWITCHES.preUpload = on && !!cfg.preUpload;
  R24_SWITCHES.walkWhileSaturated = on && !!cfg.walkWhileSaturated;
  R24_SWITCHES.bboxCache = on && !!cfg.bboxCache;
  // R24 A PATCH 26 — the DRAW half of keepResident. Only meaningful WITH
  // keepResident: without it upstream collapses the field behind the camera
  // anyway, so there is nothing retained to park, and arming it alone would
  // add a per-tile write for no benefit.
  R24_SWITCHES.parkOffscreen = on && !!cfg.keepResident && !!cfg.parkOffscreen;
  // C LIGHT's worker-side DEM normals (recon T6) live in the same spliced
  // worker tail as A's skirt move, but they are NOT A's switch to own: read
  // C's flag defensively so this file compiles on a branch where C's block
  // does not have the key yet, and never write into C's block.
  R24_SWITCHES.workerNormals =
    TERRAIN_LIGHT?.enabled === true && TERRAIN_LIGHT?.workerNormals === true; // R24 Fable audit: master flag gates the sub-switch
  // R24 A: E CERT's FRAME_STATS attribution hook, installed by inversion so the
  // vendored bundle still imports no app code. markPhase is a no-op until the
  // instrument is live (one string write when it is), and it is what makes the
  // user's "it froze" answerable with "during a skirt build" or "during the
  // LOD walk" instead of a guess.
  R24_SWITCHES.onPhase = markPhase;
  R24_SWITCHES.mergeHysteresisK = cfg.mergeHysteresisK ?? 1.6;
  return cfg;
}
applyTerraPaceSwitches();

/**
 * R25 D GROUND — arm the vendored relief patches (VENDOR.md rows 30-33) from
 * the FLAG, never the profile: the DEM workers are created lazily and live for
 * the session, so the grid-capturing splice must be decided before the first
 * one exists; the live Visuals profile only decides whether a request ASKS for
 * a relief map (`setR25ReliefPx`, written by lib/fly/r25-ground.js). Flag off:
 * all three stay off and the vendored bundle is byte-behaviour upstream.
 */
export function applyR25GroundSwitches() {
  const on = !!R25_GROUND.enabled && R25_GROUND.relief?.enabled !== false;
  R24_SWITCHES.r25Relief = on;
  R24_SWITCHES.r25ReliefFn = on ? reliefFromGrid : null;
  if (!on) R24_SWITCHES.r25ReliefPx = 0;
  return on;
}
applyR25GroundSwitches();
// FINISH LINE (NATURE): no walls where two tiles meet (VENDOR.md FL-1).
if (FINISH_NATURE_ON) R24_SWITCHES.demRim = 8;

/** R25 D (R25_GROUND.mesh, launch-applied): tighter mid-ring Martini error. */
export function r25MeshTable(base) {
  const out = {};
  if (base) for (const k of Object.keys(base)) out[k] = base[k];
  for (const k of Object.keys(R25_GROUND.mesh?.table || {})) out[k] = R25_GROUND.mesh.table[k];
  return out;
}
import {
  prefetchUrl,
  installRasterCacheHandle,
  rasterStats,
  setRasterPolicy,
} from './raster-cache';

// Round 7: anisotropic filtering for every texture created from here on
// (tile imagery smeared at grazing angles on low passes). Set BEFORE any
// tile texture exists — the per-material hook fires before the texture is
// attached, so the static default is the only reliable lever.
//
// Round 19 (B): this used to be a MODULE-LOAD-TIME assignment of the un-tiered
// HILLSHADE.anisotropy, which meant the high tier could never get more than the
// R11 blanket floor of 4 no matter what the tier map said — the value was
// burned in before the store (and therefore the resolved tier) existed. It is
// now applied in the constructor from the caller's tier-resolved value, which
// still lands BEFORE TileMap.create() below and therefore before the first tile
// texture. resolveInitialSettings() runs pre-mount, so the tier is already
// final by the time FlyScene builds the engine.

const _geo = new Vector3();
const _world = new Vector3();
const _cam = new Vector3();

// P0 heap-leak fix (FLY_TOYWORLD_REWORK §3): three-tile calls
// console.assert() in Tile._getDistRatio — per tile, per frame (~100k+/s).
// Next.js dev instruments every console call (dev overlay / browser-log
// forwarding) and RETAINS per-call state, leaking ~200MB/min even idle.
// Passing asserts are spec'd as no-ops, so only forward failures — the
// instrumentation never sees the flood. Dev-only (prod console is bare)
// and idempotent (StrictMode double-mount, HMR re-evaluation).
if (
  process.env.NODE_ENV === 'development' &&
  typeof window !== 'undefined' &&
  !console.assert.__flyGuarded
) {
  const orig = console.assert.bind(console);
  const guarded = function assertGuard(cond, ...args) {
    if (!cond) orig(cond, ...args);
  };
  guarded.__flyGuarded = true;
  console.assert = guarded;
}

/**
 * Round 22 (A TERRA) — the fleet pin. `__flyTerraPin === 1` (scripts/_boot.js,
 * fleet-wide) forces LEGACY behavior even when the TERRA_* blocks are enabled,
 * exactly like `__flyGovPin === 'hold'` does for the R21 governor: every frozen
 * gate keeps measuring the R21 world, and only verify-terra un-pins. Read live
 * so a harness can A/B without a reload.
 */
function terraPinned() {
  return typeof window !== 'undefined' && window.__flyTerraPin === 1;
}

/**
 * DEV-ONLY per-family override (`window.__flyTerraForce = {sharp,pipe,cache}`)
 * — the `__flyAerialOverride` idiom. It is the ONE lever that un-pins a family
 * for a single gate: verify-terra sets it in an addInitScript so the sources
 * resolve armed at mount, without touching the fleet pin every other harness
 * depends on. Undefined in production builds and for every un-set family, so
 * it can never change what ships.
 */
export function terraForce() {
  if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return null;
  const f = window.__flyTerraForce;
  return f && typeof f === 'object' ? f : null;
}
function terraForced(name) {
  const f = terraForce();
  return f ? f[name] : undefined;
}
/** TERRA_SHARP is armed: stats publisher + LOD curve + z18/DEM ceilings. */
export function terraSharpOn() {
  const f = terraForced('sharp');
  if (f != null) return !!f;
  return !!TERRA_SHARP.enabled && !terraPinned();
}
/** TERRA_PIPE is armed: vendored pipeline patches + warp descent. */
export function terraPipeOn() {
  const f = terraForced('pipe');
  if (f != null) return !!f;
  return !!TERRA_PIPE.enabled && !terraPinned();
}
/**
 * R22.1 (B STUTTER) — FRAME_PACE is armed. Deliberately NOT gated on
 * `terraPinned()`: patch #5's output is identical to upstream's by
 * construction (same edges, same order, same direction — verify-frame-pace
 * gate (2) proves it on live index buffers), so there is nothing for a
 * determinism pin to protect and no fifth fleet pin was added to
 * scripts/_boot.js. `window.__flyPaceForce` is the dev-only A/B lever, same
 * shape as `__flyTerraForce`; production builds never read it.
 */
export function framePaceOn() {
  if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
    const f = window.__flyPaceForce;
    if (f != null) return !!f;
  }
  return !!FRAME_PACE.enabled;
}

/** TERRA_CACHE is armed: cached dataType loaders are selected by the sources. */
export function terraCacheOn() {
  const f = terraForced('cache');
  if (f != null) return !!f;
  return !!TERRA_CACHE.enabled && !terraPinned();
}

/**
 * R24 (A "MOTION HOLD") — TILE_HOLD is armed: vendored patches #6/#7/#8 plus
 * the raster failure policy in raster-cache.js.
 *
 * IT RIDES THE EXISTING `__flyTerraPin`, and that is a deliberate choice with a
 * cost worth stating. Unlike FRAME_PACE — whose patch #5 is output-identical BY
 * CONSTRUCTION and therefore needed no pin — patch #6a changes WHEN a merge
 * happens. At any settled pose it converges on the identical tree (the dwell
 * only delays a merge, never cancels one), so no frozen gate can see it once it
 * has settled; but "converges" is not "identical", and the project rule is that
 * only identity earns a pin exemption. Reusing the terra pin rather than adding
 * a fifth one keeps this family in the same bucket as TERRA_SHARP/PIPE/CACHE,
 * needs no edit to scripts/_boot.js, and gives every frozen-number harness the
 * R21 world for free.
 *
 * THE COST, NAMED: `soak-fly.js` boots through `_boot.js` and is therefore
 * PINNED, so the fleet's only long motion run does not exercise this round's
 * fix. Un-pinning the soak is a certification decision for the round's owner of
 * scripts/_boot.js, not a call this file can make. scripts/r24-a-churn.js
 * un-pins itself through `__flyTileHoldForce` — the `__flyTerraForce` idiom.
 */
export function tileHoldOn() {
  if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
    const f = window.__flyTileHoldForce;
    if (f != null) return !!f;
  }
  return !!TILE_HOLD?.enabled && !terraPinned();
}

/** Linear interpolation over the [aglM, threshold] curve, clamped at the ends. */
export function lodForAgl(aglM, curve = TERRA_SHARP.lodCurve) {
  if (!Array.isArray(curve) || curve.length === 0) return 1;
  if (!(aglM > curve[0][0])) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [a0, v0] = curve[i - 1];
    const [a1, v1] = curve[i];
    if (aglM <= a1) return v0 + ((v1 - v0) * (aglM - a0)) / Math.max(1e-6, a1 - a0);
  }
  return curve[curve.length - 1][1];
}

/**
 * The only file that imports three-tile's core. Wraps TileMap behind a
 * small interface so the 0.x dependency (or the whole provider strategy)
 * can be replaced without touching the rest of Fly mode.
 *
 * Coordinate model: TileMap lays the Web-Mercator plane on XY; we rotate
 * it -90° about X so the ground is the XZ plane with +Y up (three-tile's
 * documented convention). World units are Web-Mercator meters — stretched
 * by ~1/cos(lat) vs true meters; lib/fly/coords.js owns that correction.
 *
 * TileMap sets isLOD/autoUpdate, so three's renderer drives quadtree
 * updates from the active camera every frame — no manual update loop.
 */
export class TerrainEngine {
  constructor({
    imgSource,
    demSource,
    minLevel = 2,
    lodThreshold = 1,
    maxThreads = null,
    anisotropy = null,
    style = 'satellite', // R22: the style/tier that resolved these sources
    tier = null,
  }) {
    // MUST precede TileMap.create — the first tile textures are born inside it.
    Texture.DEFAULT_ANISOTROPY = anisotropy ?? HILLSHADE.anisotropy;
    // R22 (A TERRA): the vendored pipeline patches are process-wide switches on
    // the vendored module, so they are armed BEFORE the first tile can load.
    // Every switch OFF ⇒ byte-verbatim upstream three-tile (VENDOR.md ledger).
    this._pace = applyTerraPaceSwitches();
    applyR25GroundSwitches();
    // R25 D (R25_GROUND.mesh): LAUNCH-applied — latched here, at creation, in
    // Enhanced only; a later Visuals toggle never re-meshes resident tiles.
    this._r25Mesh = r25MeshLatched();
    this._wildMesh = WILD_TERRAIN_ON && this._r25Mesh && tier === 'high';
    this._armPatches();
    this.map = TileMap.create({ imgSource, demSource, minLevel });
    this.map.rotateX(-Math.PI / 2);
    this.map.updateMatrixWorld(true);
    this._groundQuery = new TerrainGroundQuery(this.map);
    // FINISH LINE (PACE): behind a curtain the ground comes at its last zoom, without the way there.
    this._dive = FINISH_PACE_ON && FINISH_PACE_CFG.dive !== false && style === 'satellite' ? new Dive(this.map, TileMesh) : null;
    this._inView = FINISH_PACE_ON && FINISH_PACE_CFG.inView !== false && style === 'satellite' ? new InView(this.map) : null;
    this.map.LODThreshold = lodThreshold;
    // Loader concurrency (three-tile default 5): the z2→z14 LOD descent
    // after a long warp is serialized by this — raising it is the cheapest
    // real speedup for cross-continent stream-in (round 6).
    if (maxThreads != null) this.map.maxThreads = maxThreads;
    this._anchor = new Vector3();
    // R24 A (TERRA_PACE.keepResident) — the residency budget and the LOD event
    // counters. Inert when the flag is off EXCEPT for the counters, which the
    // harnesses need in BOTH arms (a gate has to be able to count the disease).
    // No dev handle is installed from here: React 19 StrictMode double-invokes
    // the useMemo that builds this engine, so a constructor-installed global
    // binds to the discarded instance and every later read is a corpse (recon
    // A10). FlyScene installs handles from a keyed effect with an owner-checked
    // disposer instead.
    // Re-resolve at construction: a pin set by addInitScript lands before the
    // engine is built but after this module was imported.
    const pace = this._pace;
    this.residency = new TileResidency(this.map, {
      instrument: process.env.NODE_ENV !== 'production',
      pace,
      budgetBytes: style === 'satellite' && stylizedEarthOn() ? STYLIZED_EARTH.terrainResidentBytes : undefined,
    });
    if (pace.enabled && pace.bendSphere) this._armBendSpheres();

    // ── R22 A TERRA state ────────────────────────────────────────────────
    this._style = style;
    this._tier = tier;
    this._baseLod = lodThreshold; // what lodThresholdFor(style,tier) resolved
    this._steadyThreads = maxThreads ?? this.map.maxThreads;
    this._burstUntil = 0; // performance.now() ms; 0 = no burst window open
    this._sizeZ0 = 0; // self-calibrated world size of a level-0 tile
    this._lastStatsAt = 0;
    this._busySince = 0; // last time the loader was NOT settled
    this._bestZ = 0; // deepest camTileZ seen since the last warp
    this._bestZAt = 0; // when it was last improved (the stall clock)
    this._runtime = null; // the FlyScene runtime object, once attached
    /**
     * The published contract (see TERRA_SHARP's doc comment). Consumers treat
     * `undefined` as legacy, so this object exists only while the flag is on.
     */
    this.terraStats = null;
    this._prefetching = false;
    this._hooked = false;
    if (terraSharpOn() || terraPipeOn() || (pace.enabled && pace.keepResident)) this._installUpdateHook();
    if (terraCacheOn()) installRasterCacheHandle();
    this._installDevHandle();

  }

  /**
   * R24 A (recon T14) — grow each tile's bounding sphere by the world-bend
   * drop VARIATION across that tile, so three's unbent frustum cull stops
   * dropping tiles whose bent vertices are still on screen.
   *
   * The shader moves a vertex down by d^2*k (d = distance from the eye,
   * k = 1/(2 * GLOBE.bendRadiusM)). A uniform drop moves the whole sphere and
   * is invisible to the test; what breaks the test is the VARIATION over the
   * tile, ~= |(d + r)^2 - d^2| * k = (2*d*r + r^2) * k. The worst d a tile can
   * be drawn at is the rim fade end, so that is the bound used. OFF by
   * default: it necessarily submits tiles that are culled today, which is a
   * draw-count change against frozen ceilings — see the constants comment.
   */
  _armBendSpheres() {
    const k = 1 / (2 * Math.min(GLOBE.bendRadiusM.satellite, GLOBE.bendRadiusM.toy));
    const pad = this._pace?.bendSpherePad ?? TERRA_PACE.bendSpherePad ?? 1.15;
    const dFar = WORLD_EDGE.fade?.satellite?.endM ?? 120000;
    const inflate = (o) => {
      if (!o?.isMesh || !o.geometry) return;
      const g = o.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const bs = g.boundingSphere;
      if (!bs || bs.userData?.r24Bent) return;
      const r = bs.radius;
      const grow = (2 * dFar * r + r * r) * k * pad;
      bs.radius = r + grow;
      bs.userData = { ...(bs.userData ?? {}), r24Bent: true, r24BaseRadius: r };
    };
    this._bendSphereHandler = (e) => (e.tile?.model ?? e.tile)?.traverse?.(inflate);
    this.map.addEventListener('tile-loaded', this._bendSphereHandler);
  }

  /**
   * R24 A — one residency/budget pass. Called from the LOD cadence, not per
   * frame; a no-op until `passIntervalMs` has elapsed. `camPos` is the camera
   * position in the map's own space (what three hands the LOD walk).
   */
  updateResidency(camPos, nowMs) {
    return this.residency?.update(camPos, nowMs);
  }

  /** R24 A — LOD event counters (refines / merges / refetches / on-screen swaps). */
  get lodStats() {
    return this.residency?.stats ?? null;
  }

  /** Arm/disarm the vendored patches from the live constants + pin. */
  _armPatches() {
    const pipe = terraPipeOn();
    const hold = tileHoldOn();
    setFlyPatch({
      parallelFetch: pipe && TERRA_PIPE.parallelFetch !== false,
      lodBailFix: pipe && TERRA_PIPE.lodBailFix !== false,
      // R22.1 patch #5 — rides FRAME_PACE, not TERRA_PIPE, and therefore not
      // the terra pin either (see framePaceOn's comment).
      skirtEdges: framePaceOn() && FRAME_PACE.skirtEdges !== false,
      // R24 patches #6/#7/#8 — every one of them resolves to the value that
      // makes its site byte-equivalent to upstream when TILE_HOLD is off:
      // 0 ms of dwell, the literal 5, the literal threshold, a re-thrown
      // rejection, an un-stamped error material.
      mergeDwellMs: hold ? (TILE_HOLD.mergeDwellMs ?? 0) : 0,
      frustumPenalty: hold ? (TILE_HOLD.frustumPenalty || 5) : 5,
      lodHysteresis: hold ? (TILE_HOLD.lodHysteresis || 1) : 1,
      unlockOnReject: hold && TILE_HOLD.unlockOnReject !== false,
      rasterMark: hold && !!TILE_HOLD.raster,
      // TRUE EARTH R26-1: false (upstream) unless LOAD_GUARD is on.
      settleNoop: settleNoopOn(),
    });
    // The R22.1 arm receipt. Published unconditionally — three property writes
    // on a rare event — because verify-frame-pace must PROVE which arm it
    // measured rather than infer it from the constants file.
    if (typeof window !== 'undefined') {
      (window.__flyStats ??= {}).pace = {
        on: framePaceOn(),
        skirtEdges: !!flyGetPatch().skirtEdges,
        skirt: flySkirtStats(), // live object: {fast, bail, upstream, tris}
      };
      // R24 — the same receipt for TILE_HOLD. `hold` is the live object, so a
      // probe reads dwellHeld/dwellFired/reject* without re-fetching.
      (window.__flyStats ??= {}).tileHold = {
        on: hold,
        pinned: terraPinned(),
        mergeDwellMs: flyGetPatch().mergeDwellMs,
        frustumPenalty: flyGetPatch().frustumPenalty,
        lodHysteresis: flyGetPatch().lodHysteresis,
        unlockOnReject: !!flyGetPatch().unlockOnReject,
        hold: flyTileHoldStats(),
      };
      // The raster receipt is the LIVE stats object, so a probe polls one
      // reference. `errorTiles` is the one field owned by the vendored patch #8
      // site rather than by raster-cache; _tick mirrors it in at 2 Hz.
      window.__flyStats.raster = rasterStats;
    }
    // The raster failure policy (TILE_HOLD.raster) lives in raster-cache.js,
    // which owns the only transport this app's imagery and DEM actually use.
    setRasterPolicy(hold ? TILE_HOLD.raster : null);
    // The martini decimation targets are a SHARPNESS lever (DEM vertical error
    // per zoom), so they ride TERRA_SHARP. Null restores upstream's curve.
    // `__flyTerraForce.errTable === false` is the dev A/B leg that attributes
    // the table's own triangle cost separately from demMaxZoom's.
    const f = terraForce();
    const useTable = terraSharpOn() && f?.errTable !== false;
    const table = useTable ? f?.errTableValues || TERRA_SHARP.demErrorTable || null : null;
    const errors = this._r25Mesh ? r25MeshTable(table) : table;
    const far = f?.errTableValues ? null : this._wildMesh ? WILD_TERRAIN_CFG.errorM
      : RIDGE_FLOW_ON && this._r25Mesh ? RIDGE_FLOW.errorM : null;
    setDemErrorTable(far ? { ...errors, ...far } : errors);
  }

  // ── R25 D GROUND hooks (lib/fly/r25-ground.js drives them) ─────────────────

  /** The live relief request size in px (0 = no request: Classic / toy). */
  setR25ReliefPx(px) {
    R24_SWITCHES.r25ReliefPx = R24_SWITCHES.r25Relief ? Math.max(0, px | 0) : 0;
  }

  /** Decode a resident tile through the normal cached DEM path, keep only relief.
   * The scratch geometry is never attached, uploaded, or swapped into the scene.
   * LERC's measured parent fallback and crop rules remain those of the loader.
   */
  async loadR25Relief(tile) {
    const source = this.map.demSource;
    if (!source || this._disposed || R24_SWITCHES.r25ReliefPx < 2) return null;
    const n = 2 ** tile.z;
    const geometry = await LoaderFactory.getGeometryLoader(source).load({
      source, x: ((tile.x % n) + n) % n, y: tile.y, z: tile.z,
    });
    try { return geometry.userData.r25Relief || null; }
    finally { geometry.dispose(); }
  }

  isResidentTile(tile, geometry) {
    if (this._disposed || tile?.model?.geometry !== geometry) return false;
    let root = tile;
    while (root && root !== this.map) root = root.parent;
    return root === this.map;
  }

  /** Subscribe to engine disposal without importing its consumers. */
  onDispose(fn) {
    this.map.addEventListener('fly-engine-dispose', fn);
    return () => this.map.removeEventListener('fly-engine-dispose', fn);
  }

  /** Every resident tile material (the Visuals toggle's needsUpdate walk). */
  forEachTileMaterial(cb) {
    this.map.traverse((o) => {
      if (o.isMesh && o.material && !isTerrainPreview(o)) {
        if (Array.isArray(o.material)) o.material.forEach(cb);
        else cb(o.material);
      }
    });
  }

  /** Every resident tile that carries a loaded model. */
  forEachLoadedTile(cb) {
    this.map.traverse((o) => {
      if (o.isTile && o.model) cb(o);
    });
  }

  /** tile-loaded / tile-unload listeners; returns the unsubscribe. */
  onTileEvents(onLoaded, onUnload) {
    const a = (e) => e.tile && onLoaded?.(e.tile);
    const b = (e) => e.tile && onUnload?.(e.tile);
    this.map.addEventListener('tile-loaded', a);
    this.map.addEventListener('tile-unload', b);
    return () => {
      this.map.removeEventListener('tile-loaded', a);
      this.map.removeEventListener('tile-unload', b);
    };
  }

  /** The imagery source the tiles stream from (the colour reference reuses it). */
  get imagerySource() {
    const s = this.map.imgSource;
    return Array.isArray(s) ? s[0] : s;
  }

  /**
   * R25 D (R25_GROUND.budget): an Enhanced-only terrain residency cap in MiB
   * (null restores the style budget). Only ever set when a measured Enhanced
   * texture peak exceeds 300 MiB; ships null.
   */
  setR25ResidentCapMiB(mib) {
    if (!this.residency) return;
    const base = this._style === 'satellite' && stylizedEarthOn()
      ? STYLIZED_EARTH.terrainResidentBytes : DEFAULT_TERRAIN_RESIDENT_BYTES;
    const cap = Number.isFinite(mib) && mib > 0 ? mib * 1048576 : null;
    this.residency.budgetBytes = cap && base ? Math.min(base, cap) : base;
  }

  /**
   * Live count of in-flight tile downloads (warp-arrival readiness).
   * (R22 debris: the identical getter that used to sit further down this class
   * — dead since it was shadowed by this one — was deleted.)
   */
  get downloading() {
    return this.map.downloading ?? 0;
  }

  /**
   * Floating-origin anchor. The scene renders shifted by -anchor (the
   * TileMap lives inside a worldRoot group positioned at -anchor) while
   * every public method here keeps speaking ABSOLUTE world coordinates.
   * Horizontal only — world Y stays true altitude in both frames.
   * The caller must update the worldRoot's matrixWorld before relying on
   * conversions in the same frame (FlyScene's rebase() does).
   */
  setAnchor(anchor) {
    this._anchor.set(anchor.x, 0, anchor.z);
  }

  /** Behind a curtain: every tile that this view needs has landed. */
  get groundWhole() { return this._dive?.whole ?? true; }

  /** The Object3D to mount via <primitive>. */
  get object() {
    return this.map;
  }

  /**
   * Round 24 (D): install the LOD crossfade hook into the vendored library
   * (VENDOR.md patches 1-3). Routed through here so this file stays "the only
   * file that imports three-tile's core"; all POLICY lives in
   * lib/fly/lod-crossfade.js. Pass null to uninstall.
   */
  setLodFadeHook(hook) {
    setVendorLodFadeHook(hook);
  }

  /** Hot-swap the imagery provider (map style toggle); tiles reload lazily. */
  setImagery(source) {
    // R22: the style/tier that produced this source travel ON it (stamped in
    // tile-sources.createImagerySource) so the altitude LOD curve — satellite
    // + high tier ONLY — can never leak into the toy world or a capped tier
    // after a mid-session style flip. Absent stamps leave the current values.
    if (source?.flyStyle) this._style = source.flyStyle;
    if (source?.flyTier) this._tier = source.flyTier;
    this.residency.budgetBytes = this._style === 'satellite' && stylizedEarthOn()
      ? STYLIZED_EARTH.terrainResidentBytes : DEFAULT_TERRAIN_RESIDENT_BYTES;
    this.map.imgSource = source;
  }

  /**
   * Round 19 (B): live LOD subdivision threshold. The quadtree is shared by
   * both styles but the z17 draw clamp is satellite-only, so a style toggle has
   * to move it — otherwise whichever style happened to be active at mount would
   * impose its tessellation on the other for the rest of the session.
   *
   * Round 22 (A): the value the CALLER passes is the style/tier baseline; when
   * the altitude curve is armed it becomes the curve's ceiling reference and
   * the live threshold is re-derived on the next stats tick.
   */
  setLodThreshold(v) {
    this._baseLod = v;
    this.map.LODThreshold = v;
  }

  /** lon/lat/alt(m) → ABSOLUTE world position (new Vector3). */
  geoToWorld(lon, lat, altM = 0) {
    return this.map.geo2world(_geo.set(lon, lat, altM)).add(this._anchor);
  }

  /** ABSOLUTE world position → Vector3(lon, lat, alt m). */
  worldToGeo(worldPos) {
    return this.map.world2geo(_world.copy(worldPos).sub(this._anchor));
  }

  /**
   * One area whose ground is a surface drawn over the terrain, answered before
   * anything else by getGroundAt/getElevationAt: `fn(x, z)` takes ABSOLUTE
   * scene metres and returns { elev, tileZ } inside its area, else null. The
   * observed airport's airfield ground (lib/fly/airfield/airfield-ground.js)
   * registers its pavement surface while the lounge is open, so the airport
   * set's markings and vehicles, parked and taxiing aircraft and the lounge
   * floor stand on what is drawn, not on the DEM triangles a few centimetres
   * below it. Returns the unregister function (a no-op once replaced).
   */
  setGroundProvider(fn) {
    this._groundProvider = fn;
    // FRAME LEAN (idle loops): a provider answers before the tile query, and
    // no tile event announces it. Tell the ground change log, so a loop that
    // went to sleep on the tiles' heights re-asks over the airfield.
    noteGroundChanged();
    return () => {
      if (this._groundProvider !== fn) return;
      this._groundProvider = null;
      noteGroundChanged();
    };
  }

  /** Terrain elevation in meters at lon/lat, or null while unloaded. */
  getElevationAt(lon, lat) {
    // Same provider, runway and closest triangle as a scenery contact. A
    // general raycast also interpolates UVs and normals nobody here reads.
    return this.getGroundAt(lon, lat)?.elev ?? null;
  }

  /**
   * Elevation + the zoom of the DEM tile that answered. Callers that bake
   * geometry from samples (toy world drape) gate on tileZ: a z2 fallback
   * tile "answers" with plateau-level garbage that must not be committed.
   */
  getGroundAt(lon, lat) {
    const xy = projectAirportPoint(lon,lat), provided=this._groundProvider?.(xy.x,xy.z);
    if(provided)return provided;
    const surface=findAirportSurface(xy.x,xy.z);
    if(surface)return { elev: surface.height, tileZ: 18 };
    if (this._style === 'satellite' && stylizedEarthOn()) {
      const sample = this._groundQuery.sample(lon, lat);
      if (sample !== undefined) {
        const tile = sample?.tile;
        if (tile?._sizeInWorld > 0) this._sizeZ0 = tile._sizeInWorld * 2 ** tile.z;
        return sample ? { elev: sample.elev, tileZ: sample.tileZ } : null;
      }
    }
    const info = this.map.getLocalInfoFromGeo(_geo.set(lon, lat, 0));
    if (!info) return null;
    let o = info.object;
    while (o && !o.isTile) o = o.parent;
    // R22: self-calibrate the level-0 tile size off a real resident tile —
    // `_sizeInWorld` is the diagonal three-tile itself divides by, so deriving
    // targetZ from it can never disagree with the library's own LOD math.
    if (o && o._sizeInWorld > 0 && o.z >= 0) this._sizeZ0 = o._sizeInWorld * 2 ** o.z;
    return { elev: info.location.z, tileZ: o ? o.z : 0 };
  }

  /** Ground intersection info directly below/at an ABSOLUTE world position. */
  getGroundInfoAtWorld(worldPos) {
    return this.map.getLocalInfoFromWorld(_world.copy(worldPos).sub(this._anchor));
  }

  // ───────────────────────────────────────────────────────────────────────
  // R22 A TERRA — stats publisher, altitude LOD curve, warp descent
  // ───────────────────────────────────────────────────────────────────────

  /**
   * Give the publisher the FlyScene runtime object so it can write
   * `runtime.terraStats` (the cross-owner contract B SETTLE consumes). Safe to
   * call repeatedly; without it the stats are still readable as
   * `engine.terraStats` and `window.__flyStats.terra`.
   */
  attachRuntime(runtime) {
    this._runtime = runtime || null;
    if (this._runtime && this.terraStats) this._runtime.terraStats = this.terraStats;
    return this;
  }

  /**
   * three's renderer calls `map.update(camera)` every frame for isLOD objects
   * (TileMap sets isLOD + autoUpdate). Hooking it is how the engine gets a
   * camera without FlyScene having to hand one over per frame — and it means
   * the publisher runs on exactly the beat the quadtree itself runs on.
   * Installed only when a TERRA flag is armed ⇒ flag-off is untouched.
   */
  _installUpdateHook() {
    if (this._hooked) return;
    this._hooked = true;
    const base = this.map.update.bind(this.map);
    this.map.update = (camera) => {
      const rt=this._runtime,f=rt?.flight;
      if (this._dive) {
        const covered = this._style === 'satellite' && rt?.worldLoading === true;
        // The place has changed: how fine the ground must be is asked before the tree is cut.
        if (covered && !this._dive.covered) { this._lastStatsAt = 0; try { this._tick(camera); } catch { /* the next one */ } }
        this._dive.covered = covered;
      }
      const watch = rt?.airportWatch;
      const waitingSeat = this._style === 'satellite' && watch?.active && watch.site && !watch.validated && !watch.seatPending;
      const lounge = waitingSeat ? loungeSmooth() : null;
      if(this._style==='satellite'&&arrivalCovered(rt)&&f){
        const focus=this.map.rootTile.flyArrivalGround??={};
        // Ground elevation is initially unknown. Gating this on AGL made a
        // mountain/title spawn descend without local priority until coarse DEM
        // happened to arrive. Bound refinement by the live altitude LOD target.
        Object.assign(focus,{x:f.pos.x,z:f.pos.z,radius:LIVING_EARTH.readinessRadiusM/Math.max(.1,Math.cos(f.latDeg*Math.PI/180)),zoom:Math.min(15,this.terraStats?.targetZ??15,this.map.maxLevel)});
        if (FAST_START_ON && rt.titleCam?.active) includeTitleEye(focus, camera.getWorldPosition(_cam), this._anchor);
      } else if (lounge?.enabled) {
        // The world reveal can finish while the room still needs a finer
        // tile under its seat. A camera looking across the runway can leave
        // that tile behind it indefinitely (observed at Sydney).
        const focus = this.map.rootTile.flyArrivalGround ??= {};
        Object.assign(focus, { x:watch.site.x, z:watch.site.z, radius:lounge.seatGroundRadiusM * watch.frame.k,
          zoom:Math.min(SEAT.groundMinZoom,this.map.maxLevel) });
      } else this.map.rootTile.flyArrivalGround = null;
      const eye = (camera === rt?.camera && rt.foot?.glasses?.wide(camera)) || camera; // FOOT: through binoculars the ground beside the picture stays
      base(eye);
      this._inView?.look(eye);
      // One wrapper composes residency policy with the sharpness publisher.
      if (this._pace.enabled && this._pace.keepResident) {
        camera.getWorldPosition(_world);
        this.residency?.update(_world);
      }
      try {
        this._tick(camera);
      } catch {
        /* telemetry must never break a frame */
      }
    };
  }

  _tick(camera) {
    // The fleet pin forces legacy — but it is `terraSharpOn()`/`terraPipeOn()`
    // that decides, NOT the raw pin, so a gate that un-pins ITSELF through
    // `__flyTerraForce` still gets its stats. Publishing nothing here is what
    // makes `runtime.terraStats === undefined` mean "legacy" for B's consumers.
    if (!terraSharpOn() && !terraPipeOn()) return;
    const now = performance.now();
    const hz = this._dive?.covered ? 10 : Math.max(0.5, TERRA_SHARP.statsHz || 2);
    if (now - this._lastStatsAt < 1000 / hz) return;
    this._lastStatsAt = now;
    if (!camera) return;

    camera.getWorldPosition(_cam);
    const geo = this.map.world2geo(_cam); // world2geo clones internally
    const ground = this.getGroundAt(geo.x, geo.y);
    const camTileZ = ground ? ground.tileZ : 0;
    const aglM = Math.max(0, geo.z - (ground ? ground.elev : 0));

    // The live threshold: the altitude curve when armed, else the style/tier
    // baseline FlyScene installed.
    const curveOn = this._lodCurveArmed();
    // Dev/harness A/B lever: pin the live threshold to a fixed value so a gate
    // can sweep the curve without editing constants (the `__flyHill` idiom).
    // Ignored in production builds and whenever the curve is not armed.
    const ov =
      process.env.NODE_ENV === 'development' && typeof window !== 'undefined'
        ? window.__flyTerraLodOverride
        : null;
    const threshold = curveOn
      ? Number.isFinite(ov)
        ? ov
        : lodForAgl(aglM)
      : this._baseLod;
    if (curveOn && Math.abs(this.map.LODThreshold - threshold) > 1e-3) {
      this.map.LODThreshold = threshold;
    }

    // targetZ — the deepest level three-tile's own math wants here. A tile at
    // level z subdivides when dist*0.8 / size(z) <= threshold, and
    // size(z) = size(0)/2^z, so the deepest SUBDIVIDING level is
    // floor(log2(threshold*size0 / (0.8*dist))) and the resident leaf is one
    // deeper. Clamped to the sources' own ceiling.
    const maxLevel = this.map.maxLevel || 0;
    let targetZ = maxLevel;
    const dist = Math.max(1, aglM);
    if (this._sizeZ0 > 0 && threshold > 0) {
      const zSub = Math.floor(Math.log2((threshold * this._sizeZ0) / (0.8 * dist)));
      targetZ = Math.max(this.map.minLevel, Math.min(maxLevel, zSub + 1));
    }

    const downloading = this.downloading;
    const st = TERRA_SHARP.settle || {};
    if (downloading > (st.maxDownloading ?? 2)) this._busySince = now;
    const settled = now - this._busySince > (st.quietMs ?? 400);
    const cap = ARRIVAL_GATE.sharpZCap ?? 15;

    // ── `sharp`, and why it is not just camTileZ >= targetZ-1 ──────────────
    // MEASURED (R22, P-DUBLIN FL300, scripts/r22-a-dublin-*.json): the leaf
    // under the AIRCRAFT saturates at z10 and stays there with the loader
    // completely IDLE (downloading 0 for 37 s) while `maxLeafZ` elsewhere in
    // the tree reaches 12–13. The cause is not streaming: at 9 km with a
    // near-level chase camera the ground directly below is outside the view
    // frustum, and three-tile refuses to subdivide an out-of-frustum tile
    // (Tile._update skips LOD for a non-visible leaf, and _getDistRatio
    // multiplies the ratio by 5 rather than 0.8 out of frustum). targetZ is a
    // pure function of AGL and the threshold, so it does NOT know that — at
    // cruise it reads 13 against a camTileZ that can never exceed ~10.
    //
    // A `sharp` defined only as camTileZ >= targetZ-1 is therefore FALSE
    // FOREVER at cruise, which would make B's content gate degrade to the time
    // cap on exactly the arrival it was built for. The second term is the
    // honest one: the descent is DONE when the resident zoom has stopped
    // improving and the loader has gone quiet — "as sharp as it is going to
    // get here". `sharpReason` (the R21 reason-code idiom) tells consumers and
    // gates WHICH term fired, so a stalled-but-shallow arrival is still
    // legible as such rather than hiding inside a boolean.
    // The stall clock has to re-arm whenever the world changes underneath it,
    // or a warp would inherit the OLD place's deep _bestZ and report the new
    // (shallow) arrival as "stalled" on its first tick. notifyWarp resets it
    // explicitly; this drop test catches the same event for a warp that
    // happened while TERRA_PIPE.warp was off.
    if (camTileZ > this._bestZ || camTileZ < this._bestZ - 2) {
      this._bestZ = camTileZ;
      this._bestZAt = now;
    }
    const stalled = settled && now - this._bestZAt > (st.stallMs ?? 1200);
    const atTarget = settled && camTileZ >= Math.min(targetZ - 1, cap);
    const sharp = (atTarget || stalled) && camTileZ > 0;
    const sharpReason = !sharp ? null : atTarget ? 'target' : 'stalled';

    const stats = this.terraStats || (this.terraStats = {});
    stats.camTileZ = camTileZ;
    stats.targetZ = targetZ;
    stats.downloading = downloading;
    stats.sharp = sharp;
    // Extra, non-contract telemetry the harnesses read (the four names above
    // are the frozen contract; everything below is additive).
    stats.sharpReason = sharpReason;
    stats.aglM = Math.round(aglM);
    stats.lodThreshold = Math.round(threshold * 1000) / 1000;
    stats.maxLevel = maxLevel;
    stats.burst = now < this._burstUntil;
    stats.at = now;

    if (this._runtime) this._runtime.terraStats = stats;
    if (typeof window !== 'undefined') {
      (window.__flyStats ??= {}).terra = stats;
      // Fallback publish path: FlyScene assigns `runtime.engine = engine`, and
      // `window.__fly` IS that runtime object in dev — so B's consumers and the
      // harnesses see `runtime.terraStats` even without an explicit attach.
      const rt = window.__fly;
      if (rt && rt.engine === this && rt.terraStats !== stats) rt.terraStats = stats;
    }

    // R24: keep the one raster receipt whole. `errorTiles` is counted at the
    // vendored patch #8 site (TileLoader.updateMaterial's catch) because that is
    // the only place that knows a tile was handed the black error material;
    // every other field is written here in raster-cache.js.
    rasterStats.errorTiles = flyTileHoldStats().errorTiles;

    // The burst window closes itself.
    if (this._burstUntil && now >= this._burstUntil) {
      this._burstUntil = 0;
      this.map.maxThreads = this._steadyThreads;
    }
  }

  /**
   * The altitude LOD curve is SATELLITE + HIGH TIER only:
   *  - toy keeps three-tile's default 1 verbatim (R19 measured a threshold move
   *    there at 30.1% of subpixels changed — it would break toy pixel identity);
   *  - medium/low are frozen for R22 (plan §4), and their baseline is 1 anyway.
   */
  _lodCurveArmed() {
    return terraSharpOn() && this._style === 'satellite' && this._tier === 'high';
  }

  /**
   * R22 (TERRA_PIPE.warp): a warp teleports the camera, but the quadtree only
   * ever learns about it one frame at a time — it re-descends from whatever
   * level it was at, one subdivision round per 50 ms tick, with nothing
   * prefetched. This opens a bounded burst: warm the destination pyramid
   * through the raster cache (so the descent's own fetches hit cache) and
   * raise the loader's thread ceiling for a few seconds.
   *
   * Bounded by construction: at most TERRA_PIPE.warp.prefetchTiles URLs, a
   * fixed concurrency of 6, and a single burst window that always closes.
   */
  notifyWarp(lon, lat, { cold = false } = {}) {
    // The stall clock re-arms on EVERY warp, including when the prefetch half
    // of this feature is off — terraStats.sharp must never inherit the
    // previous location's descent history.
    this._bestZ = 0;
    this._bestZAt = performance.now();
    if (!terraPipeOn() || !TERRA_PIPE.warp?.enabled) return false;
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return false;
    const now = performance.now();
    const burstSec = TERRA_PIPE.warp.burstSec ?? 8;
    this._burstUntil = now + burstSec * 1000;
    const burst = TERRA_PIPE.maxThreads ?? this._steadyThreads;
    if (burst > this.map.maxThreads) this.map.maxThreads = burst;
    if (!this._dive) this._prefetchPyramid(lon, lat, { cold }); // the dive asks for no level twice
    return true;
  }

  /** Destination tile pyramid, coarse→fine, imagery + DEM, capped. */
  _prefetchPyramid(lon, lat, { cold = false } = {}) {
    if (this._prefetching) return;
    const budget = Math.max(0, TERRA_PIPE.warp?.prefetchTiles ?? 48);
    if (!budget) return;
    const imgs = this.map.imgSource || [];
    const img = Array.isArray(imgs) ? imgs[0] : imgs;
    const dem = this.map.demSource;
    if (!img?.getUrl) return;

    const urls = [];
    const push = (src, x, y, z) => {
      if (urls.length >= budget) return;
      if (!src?.getUrl) return;
      if (z < (src.minLevel ?? 0) || z > (src.maxLevel ?? 22)) return;
      try {
        const u = src.getUrl(x, y, z);
        if (u) urls.push(u);
      } catch {
        /* a source that can't build a URL simply isn't prefetched */
      }
    };
    const tileXY = (z) => {
      const n = 2 ** z;
      const x = Math.floor(((lon + 180) / 360) * n);
      const latR = (lat * Math.PI) / 180;
      const y = Math.floor(
        ((1 - Math.log(Math.tan(latR) + 1 / Math.cos(latR)) / Math.PI) / 2) * n
      );
      return { x: Math.min(n - 1, Math.max(0, x)), y: Math.min(n - 1, Math.max(0, y)) };
    };

    const deepest = Math.min(img.maxLevel ?? 18, this.map.maxLevel || 18);
    if (cold) {
      // A cold tree starts at minLevel, not z8. Each refinement waits for ALL
      // four siblings, so prefetch those coarse quartets before distant z18
      // detail. Same 48-URL / six-request cap; no extra provider workload.
      for (let z = this.map.minLevel; z <= Math.min(7, deepest); z++) {
        const { x, y } = tileXY(z), x0 = x - x % 2, y0 = y - y % 2;
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
          push(img, x0 + dx, y0 + dy, z);
          if (dem) push(dem, x0 + dx, y0 + dy, z);
        }
      }
    }
    // Coarse levels first — the descent consumes them in this order, so a
    // cache warm that arrives late is worth nothing.
    for (let z = 8; z <= deepest; z++) {
      const { x, y } = tileXY(z);
      push(img, x, y, z);
      if (dem) push(dem, x, y, z);
    }
    // Then the 3×3 neighbourhood at the two deepest imagery levels — the ring
    // the player actually lands inside.
    for (let z = Math.max(8, deepest - 1); z <= deepest; z++) {
      const { x, y } = tileXY(z);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++) {
          if (dx === 0 && dy === 0) continue;
          push(img, x + dx, y + dy, z);
        }
    }

    this._prefetching = true;
    const t0 = performance.now();
    const useCache = terraCacheOn();
    let i = 0;
    let done = 0;
    // Fixed concurrency of 6: enough to overlap the pyramid, small enough that
    // the prefetch can never starve the quadtree's own loader (maxThreads).
    const worker = async () => {
      while (i < urls.length) {
        const u = urls[i++];
        await prefetchUrl(u, useCache);
        done++;
      }
    };
    Promise.all([worker(), worker(), worker(), worker(), worker(), worker()])
      .catch(() => {})
      .finally(() => {
        this._prefetching = false;
        if (typeof window !== 'undefined') {
          (window.__flyStats ??= {}).terraWarp = {
            urls: urls.length,
            done,
            ms: Math.round(performance.now() - t0),
            cache: { ...rasterStats },
          };
        }
      });
  }

  /**
   * Dev/harness A/B handle — the `__flyHill` idiom. Lets verify-terra flip the
   * vendored patches, the LOD curve and the burst live, and read everything the
   * gates assert without a reload.
   */
  _installDevHandle() {
    if (typeof window === 'undefined' || process.env.NODE_ENV !== 'development') return;
    window.__flyTerra = {
      __owner: this,
      stats: () => (this.terraStats ? { ...this.terraStats } : undefined),
      get: () => ({
        style: this._style,
        tier: this._tier,
        baseLod: this._baseLod,
        liveLod: this.map.LODThreshold,
        curveArmed: this._lodCurveArmed(),
        maxThreads: this.map.maxThreads,
        steadyThreads: this._steadyThreads,
        maxLevel: this.map.maxLevel,
        minLevel: this.map.minLevel,
        imgMaxLevel: (Array.isArray(this.map.imgSource) ? this.map.imgSource[0] : this.map.imgSource)
          ?.maxLevel,
        demMaxLevel: this.map.demSource?.maxLevel,
        imgDataType: (Array.isArray(this.map.imgSource) ? this.map.imgSource[0] : this.map.imgSource)
          ?.dataType,
        demDataType: this.map.demSource?.dataType,
        sizeZ0: this._sizeZ0,
        sharpOn: terraSharpOn(),
        pipeOn: terraPipeOn(),
        cacheOn: terraCacheOn(),
        pinned: terraPinned(),
      }),
      /** Re-read the constants + pin and re-arm the vendored patches. */
      rearm: () => {
        this._armPatches();
        if (!this._hooked) {
          this._hooked = true;
          this._installUpdateHook();
        }
        return true;
      },
      setLod: (v) => {
        this.map.LODThreshold = v;
        return this.map.LODThreshold;
      },
      warp: (lon, lat) => this.notifyWarp(lon, lat),
      cache: () => ({ ...rasterStats }),
    };
    /**
     * R22.1 (B STUTTER) — the FRAME_PACE dev handle. `edges` hands
     * verify-frame-pace both boundary-edge implementations plus a live harvest
     * of real tile index buffers, so gate (2) can prove patch #5's output
     * identity on the meshes this session actually built instead of on a
     * synthetic fixture.
     */
    window.__flyPace = {
      get: () => ({ on: framePaceOn(), patch: { ...flyGetPatch() }, skirt: { ...flySkirtStats() } }),
      set: (v) => {
        window.__flyPaceForce = v;
        this._armPatches();
        return framePaceOn();
      },
      edges: { fast: flyBoundaryEdgesFast, ref: flyBoundaryEdgesRef },
      /** Arm/read the harness capture of the REAL boundary-edge inputs. */
      capture: (max) => flyEdgeCapture(max),
      /**
       * The LIVE engine, resolved at call time and NOT captured.
       *
       * MEASURED (R22.1): FlyScene builds the engine in a `useMemo` with an
       * empty dep list, and React 19 StrictMode double-invokes the component
       * body — so TWO TerrainEngines are constructed and the one React
       * DISCARDS runs its constructor LAST. Every dev handle installed from a
       * constructor therefore ends up bound to the dead engine: on this tree
       * `window.__flyTerra.get().sizeZ0` reads 0 and `.stats()` reads null
       * while `window.__fly.engine.terraStats` is live. That is a pre-existing
       * R22 fault (left alone here — a hotfix wave does not re-point another
       * round's instrument), and this handle simply refuses to inherit it.
       */
      engine: () => (typeof window !== 'undefined' && window.__fly?.engine) || this,
      /**
       * Every resident tile's geometry, keyed by the tile's own z/x/y — the
       * gate's equality corpus AND its content fingerprint. Keyed, because a
       * scene-total triangle count cannot tell "the patch changed a mesh" from
       * "one more chunk happened to be resident this second".
       */
      tiles: (cap = 400) => {
        const eng = window.__flyPace.engine();
        const out = [];
        eng.map.traverse((o) => {
          if (out.length >= cap || !o.isTile || !o.model) return;
          const g = o.model.geometry;
          const idx = g?.index?.array;
          if (!idx || idx.length < 3) return;
          out.push({
            key: `${o.z}/${o.x}/${o.y}`,
            idx,
            n: idx.length,
            verts: g.attributes.position?.count ?? 0,
          });
        });
        return out;
      },
      /** Back-compat shape for callers that only want the index buffers. */
      indices: (cap = 400) => window.__flyPace.tiles(cap).map((t) => t.idx),
    };
    /**
     * R24 (A "MOTION HOLD") — the live A/B handle, the `__flyDepthArm` idiom.
     * `__flyTileHold.set(false)` restores the R22.1 world without a reload, so
     * the user can fly the identical pose both ways in one session and say which
     * one is the world they recognise. Dev-only: production never defines it.
     *
     * IMMUNE TO R22.1 F4 (the StrictMode dead-engine handle) by construction,
     * and deliberately so: `census()` resolves the LIVE engine at call time via
     * `window.__fly.engine` rather than capturing `this`, and `set()`/`dwell()`
     * only touch process-wide module state (setFlyPatch / setRasterPolicy), so
     * it does not matter which of the two constructed engines owns this closure.
     * `dispose()` does NOT delete this handle for the same reason — an
     * unconditional delete from the corpse's teardown is exactly the F4 bug.
     *
     *   __flyTileHold.get()          → arm state + live dwell/reject counters
     *   __flyTileHold.set(true|null) → force on / off / back to the constants
     *   __flyTileHold.census()       → resident tiles by zoom, and the deepest
     *                                  leaf — the one read that shows a collapse
     *   __flyTileHold.dwell(ms)      → sweep the dwell live (0 = upstream)
     */
    window.__flyTileHold = {
      get: () => ({
        on: tileHoldOn(),
        pinned: terraPinned(),
        patch: { ...flyGetPatch() },
        hold: { ...flyTileHoldStats() },
        raster: { ...rasterStats },
      }),
      set: (v) => {
        if (v == null) delete window.__flyTileHoldForce;
        else window.__flyTileHoldForce = !!v;
        return this._armPatches(), tileHoldOn();
      },
      dwell: (ms) => {
        setFlyPatch({ mergeDwellMs: Math.max(0, ms | 0) });
        return flyGetPatch().mergeDwellMs;
      },
      /**
       * The census that makes a collapse legible in ONE read. `byZ` counts
       * RESIDENT LEAVES (a tile with no Tile children), which is what the
       * renderer actually draws and what `getGroundAt().tileZ` answers from.
       */
      census: () => {
        const eng = (typeof window !== 'undefined' && window.__fly?.engine) || this;
        const byZ = {};
        let leaves = 0;
        let maxLeafZ = 0;
        let nodes = 0;
        eng.map.traverse((o) => {
          if (!o.isTile) return;
          nodes++;
          if (o.children.length > 1) return; // interior: has Tile children
          leaves++;
          byZ[o.z] = (byZ[o.z] ?? 0) + 1;
          if (o.z > maxLeafZ) maxLeafZ = o.z;
        });
        return { nodes, leaves, maxLeafZ, byZ };
      },
    };
  }

  /**
   * Run `cb` on every tile material, now and as tiles stream in — the
   * world-curvature patch rides on this. Returns an unsubscribe.
   */
  onTileMaterial(cb) {
    const patch = (root) => {
      root?.traverse?.((o) => {
        if (o.isMesh && o.material && !isTerrainPreview(o)) {
          if (Array.isArray(o.material)) o.material.forEach(material => cb(material, o));
          else cb(o.material, o);
        }
      });
    };
    patch(this.map);
    const handler = (e) => patch(e.tile?.model ?? e.tile);
    this.map.addEventListener('tile-loaded', handler);
    return () => this.map.removeEventListener('tile-loaded', handler);
  }

  dispose() {
    this._disposed = true;
    this.map.dispatchEvent({ type: 'fly-engine-dispose' });
    if (this._bendSphereHandler) {
      this.map.removeEventListener('tile-loaded', this._bendSphereHandler);
      this._bendSphereHandler = null;
    }
    this.residency?.dispose();
    this.residency = null;
    if (typeof window !== 'undefined' && window.__flyTerra?.__owner === this) delete window.__flyTerra;
    this.map.dispose();
  }
}
