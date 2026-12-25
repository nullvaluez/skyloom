// R25 D GROUND — the terrain chain's Visuals ENHANCED layer (plan
// FLY_ROUND25_PLAN.md, role D). Wired by W0 in two places:
//   applyR25Terrain(m)          outermost terrain-material patch (FlyScene's
//                               tile hook AND prewarm.js's warm twin)
//   r25GroundFrame(runtime,ctx) the END of FlyScene's -50 frame block, after
//                               every light / quilt / hillshade write
//
// WHAT ENHANCED IS (lib/fly/toy-world/world-bend.js carries the GLSL):
//   n  RELIEF      per-tile world-frame normal maps from the FULL decoded DEM
//                  grid (lib/fly/r25-relief.js), pooled + same-LOD stitched
//   s  ONE SUN     albedo *= clamp((N.L+a)/(up.L+a), lo, hi); Classic's hill
//                  block keeps slope AO/sat with its sun term on flat ground
//                  (flat ground == Classic exactly); direct light on the flat
//                  normal, so the sun direction enters once
//   c  COLOUR REF  hi *= clamp(ref / lod(hi), .5, 2) against a rolling z11
//                  atlas (lib/fly/r25-color-ref.js); SAT_QUILT retired (0,0)
//   k  SHARPEN     high tier: Catmull-Rom when magnified + mip unsharp (k)
//
// CLASSIC IS FLAG-OFF. Every decision reads world-bend's `r25GroundOn(sub)`
// (flag AND live profile). With the flag off applyR25Terrain returns the
// material untouched; with the profile Classic it attaches an inert holder and
// a key wrapper that appends '' — text, uniforms and key are r25-w0's byte for
// byte (scripts/verify-r25-flagoff.mjs [2], scripts/verify-r25-ground.mjs) —
// and r25GroundFrame returns before writing anything (verify-r25-flagoff [3b]).
//
// LIVE TOGGLE. onVisualsChange -> needsUpdate on every resident tile material
// (TerrainEngine.forEachTileMaterial): the next render recompiles with the new
// profile's text under the new profile's key. Enhanced -> Classic also frees
// every R25 GPU texture (relief pool + reference atlas: Classic's texture
// memory is W0's). While Enhanced, the CLASSIC tile program is warmed ONCE in
// the background (a retained twin material compiled under
// withR25GroundClassic, text and key both forced Classic) so the first toggle
// back does not hitch. A Classic session never compiles anything W0 does not;
// the Enhanced program itself is the prewarm twin's (prewarm.js compiles the
// live profile), and a Classic -> Enhanced toggle compiles it on demand.

import { BufferAttribute, BufferGeometry, FrontSide, Mesh, MeshStandardMaterial, Scene, Texture, WebGLRenderTarget } from 'three';
import { HILLSHADE, R25_GROUND, SCENERY_COLOR } from './fly-constants';
import { STYLIZED_EARTH, stylizedEarthOn } from './stylized-earth';
import {
  applyBendFade,
  applyHillshade,
  r25EarthGroundOn,
  r25GroundKeySuffix,
  r25GroundOn,
  r25Uniforms,
  setQuiltGrade,
  setR25GroundPredicate,
  withR25GroundClassic,
} from './toy-world/world-bend';
import { attachLodFade } from './lod-crossfade';
import { applyNearGroundMaterial } from './near-ground-material';
import { applyNightGroundReceiver } from './night-ground';
import { LAND_LIGHTS_GROUND, prepareLandTile } from './finish/land/tile-hook.js';
import { applyDaylightSurface } from './daylight-depth';
import { applyEarthSurface } from './earth-surface-material';
import { onVisualsChange, r25On } from './visuals-profile';
import { ReliefPool, lodKFor, r25HolderFor, setR25MeshPredicate } from './r25-relief';
import { ColorRefAtlas, geoToTile, imageSlotFetcher, seaSlotFetcher } from './r25-color-ref';
import { COASTAL_WATER_UNIFORMS, SEA_REGION, SEA_REGION_COMPILED } from './coastal-water';
import { ResidentReliefBackfill } from './relief-backfill';
import { painterlyOn } from './painterly-flight';
import { cinemaOn } from './cinema-policy';
import { SCENERY_COLOR_ON } from './world-clarity';
import { isPhoneClass } from './device-class';
import { WILD_CITY_ON, WILD_COVER_ON, WILD_TERRAIN_ON } from './wild-earth';
import { stopWildCity, updateWildCity } from './wild/city';
import { updateWildSurface } from './wild/terrain-uniforms';

const TIER_RANK = { low: 0, medium: 1, high: 2 };

// THE predicate, installed into world-bend (which stays outside the profile /
// store module graph): flag AND sub-flag AND live profile 'enhanced' AND no
// __flyR25Ground=0 dev pin — visuals-profile.js r25On, verbatim.
setR25GroundPredicate((sub) => !(cinemaOn() && sub==='oneSun') && r25On(R25_GROUND, sub));
// R25_GROUND.mesh is LAUNCH-applied: TerrainEngine latches this at creation.
setR25MeshPredicate(() => r25GroundOn('mesh') || (cinemaOn() && !isPhoneClass()));

/**
 * Outermost terrain-chain patch (after applyEarthSurface) — live and prewarm
 * twin. Flag off: the material is returned untouched (no holder, no key
 * wrapper). Flag on: the per-material holder + a LIVE key suffix (the one
 * token source is world-bend's r25GroundKeySuffix, which reads the same
 * predicate the injected text reads). Classic appends ''.
 */
export function applyR25Terrain(material) {
  if (!R25_GROUND.enabled || !material || material.isMeshDepthMaterial) return material;
  if (material.userData.__r25Ground) return material;
  const h = r25HolderFor(material);
  // The earth surface's '-r25g' slot reads THIS predicate at compile time
  // (earth-surface-material.js imports nothing from world-bend).
  h.earthGroundOn = () => r25EarthGroundOn(material);
  h.uR25GroundValue = r25Uniforms.uR25GroundValue;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + r25GroundKeySuffix(material);
  const before = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    // Three r185 caches programs per material, but keeps only ONE uniforms
    // dictionary on that material. A cached Enhanced program revisited after
    // Classic does not call onBeforeCompile again. Preserve the dictionary
    // identity and its superset of bindings so that program cannot lose its
    // relief/reference samplers. Classic's shader and cache key stay unchanged.
    if (h.uniforms) Object.assign(h.uniforms, shader.uniforms);
    else h.uniforms = shader.uniforms;
    shader.uniforms = h.uniforms;
  };
  return material;
}

/** The live FlyScene tile chain, in its order (prewarm.js's twin, verbatim). */
export function dressGround(m) {
  applyBendFade(m);
  applyHillshade(m, HILLSHADE, attachLodFade(m));
  applyNearGroundMaterial(m, { surface: 'terrain' });
  if (!LAND_LIGHTS_GROUND) applyNightGroundReceiver(m, 'terrain');
  applyDaylightSurface(m, 'terrain');
  if (stylizedEarthOn()) applyEarthSurface(m);
  applyR25Terrain(m);
  prepareLandTile(m); // FINISH LINE, as FlyScene does
  return m;
}
export function buildR25TerrainTwin() {
  const m = new MeshStandardMaterial({ transparent: false, side: FrontSide });
  m.map = new Texture();
  return dressGround(m);
}

// ---------------------------------------------------------------------------
// Session state (module scope; engine-keyed). Nothing here is React/zustand.
// ---------------------------------------------------------------------------
const _st = {
  engine: null, // the TerrainEngine last seen on runtime.engine
  offTile: null, // its tile-event unsubscribe
  offDispose: null,
  backfill: new ResidentReliefBackfill({ concurrency: 1 }),
  unsubVisuals: null,
  live: false, // Enhanced resources exist
  pool: null,
  atlas: null,
  frame: 0,
  // SEA_STATE.region's fade: gain 0..1, reach (tiles), the window it last saw.
  sea: { gain: 0, radius: 0, since: 0, t: 0, x0: null, y0: null },
  warm: null, // { scene, material, rt } — RETAINED (a released program is a lost warm)
};

/** Published at runtime.r25Ground (Enhanced frames only) and window.__flyStats.r25Ground. */
export const r25GroundStats = {
  live: false,
  frames: 0,
  reliefPx: 0,
  pool: null,
  atlas: null,
  textureBytes: 0,
  toggles: 0,
  classicWarm: 'idle',
  backfill: _st.backfill.stats,
  /** The live R25 GPU textures (pool + free list + atlas) — for a memory audit. */
  textures() {
    const out = [];
    const p = _st.pool;
    if (p) {
      for (const e of p.entries.values()) out.push(e.tex);
      for (const t of p.free) out.push(t);
    }
    if (_st.atlas && _st.live) out.push(_st.atlas.texture);
    return out;
  },
};

const tileKey = (t) => `${t.z}/${t.x}/${t.y}`;

export function canopyColorReference(z, x, y) {
  return _st.live && cinemaOn() ? _st.atlas?.region(z, x, y) : null;
}

function holdersOf(tile) {
  const out = [];
  const m = tile?.model?.material;
  const add = (mm) => {
    const h = mm?.userData?.__r25Ground;
    if (h) out.push(h);
  };
  if (Array.isArray(m)) m.forEach(add);
  else add(m);
  return out;
}

/** Bind one tile: its colour-reference transform, and its relief if it has one. */
function bindTile(tile) {
  const hs = holdersOf(tile);
  if (!hs.length) return;
  const cr = R25_GROUND.colorRef;
  const s = Math.pow(2, cr.zoom - tile.z);
  const m0 = Array.isArray(tile.model.material) ? tile.model.material[0] : tile.model.material;
  const lodK = lodKFor(tile.z, m0?.map?.image?.width || 256);
  for (const h of hs) {
    const v = h.uR25TileXf.value;
    v.x = s;
    v.y = tile.x * s;
    v.z = tile.y * s;
    v.w = lodK;
  }
  const data = tile.model.geometry?.userData?.r25Relief;
  if (!data || !_st.pool) return;
  const key = tileKey(tile);
  const e = _st.pool.bind(key, data, hs, tile);
  if (e && R25_GROUND.relief.stitch) _st.pool.stitch(key, (dx, dy) => `${tile.z}/${tile.x + dx}/${tile.y + dy}`);
}

function unbindTile(tile) {
  _st.pool?.release(tileKey(tile));
}

function markTileMaterials(engine) {
  engine?.forEachTileMaterial?.((m) => {
    if (m.userData?.__r25Ground) m.needsUpdate = true;
  });
}

function goLive(engine) {
  _st.live = true;
  if (r25GroundOn('relief')) _st.pool = new ReliefPool();
  if (r25GroundOn('colorRef') && (!painterlyOn() || cinemaOn()) && (_st.atlas || !cinemaOn())) {
    // A Classic toggle keeps the CPU atlas (1 MiB) and frees only its GPU copy,
    // so an A/B round trip re-uploads instead of re-fetching 64 tiles.
    if (_st.atlas) _st.atlas.restoreGpu();
    else _st.atlas = makeAtlas();
    r25Uniforms.uR25Ref.value = _st.atlas.texture;
  }
  engine?.forEachLoadedTile?.(bindTile);
}

/**
 * Free every Enhanced GPU resource; the uniforms return to their identity.
 * `keepCpu` (a Visuals toggle) keeps the reference atlas's CPU bytes; the
 * relief bytes always stay on their geometries. An engine change drops all.
 */
function teardown(engine, keepCpu = false) {
  _st.live = false;
  _st.backfill.reset();
  _st.pool?.dispose();
  _st.pool = null;
  if (keepCpu && _st.atlas) _st.atlas.releaseGpu();
  else {
    _st.atlas?.dispose();
    _st.atlas = null;
  }
  r25Uniforms.uR25Ref.value = null;
  r25Uniforms.uR25RefGain.value = 0;
  COASTAL_WATER_UNIFORMS.uSeaRegionGain.value = 0;
  _st.sea = { gain: 0, radius: 0, since: 0, t: 0, x0: null, y0: null };
  r25Uniforms.uR25Sat.value = 0;
  r25Uniforms.uR25Sharp.value = 0;
  engine?.setR25ReliefPx?.(0);
  if (WILD_CITY_ON) stopWildCity();
  if (R25_GROUND.budget?.enhancedTerrainResidentMiB != null) engine?.setR25ResidentCapMiB?.(null);
  r25GroundStats.live = false;
  r25GroundStats.textureBytes = 0;
  r25GroundStats.pool = null;
  r25GroundStats.atlas = null;
}

function attachEngine(engine) {
  _st.offTile?.();
  _st.offDispose?.();
  _st.offTile = _st.offDispose = null;
  // Also discard a CPU atlas retained by an Enhanced -> Classic toggle.
  // It belongs to the old imagery source even when no GPU resources are live.
  if (_st.live || _st.atlas) teardown(_st.engine);
  else _st.backfill.reset();
  if (_st.warm) {
    _st.warm.scene.traverse((o) => o.geometry?.dispose());
    _st.warm.material.map?.dispose();
    _st.warm.material.dispose();
    _st.warm.rt.dispose();
    _st.warm = null;
    r25GroundStats.classicWarm = 'idle';
  }
  _st.frame = 0;
  _st.engine = engine;
  _st.offDispose = engine?.onDispose?.(() => attachEngine(null)) || null;
  if (engine?.onTileEvents) {
    _st.offTile = engine.onTileEvents(
      (t) => _st.live && bindTile(t),
      (t) => _st.live && unbindTile(t)
    );
  }
}

function onToggle() {
  r25GroundStats.toggles++;
  const engine = _st.engine;
  markTileMaterials(engine);
  if (!r25GroundOn() && _st.live) teardown(engine, true);
  // Enhanced resources come up lazily on the next Enhanced frame.
}

function ensureSubscribed() {
  if (!_st.unsubVisuals) _st.unsubVisuals = onVisualsChange(onToggle);
}

/**
 * The lazy CLASSIC warm (Enhanced sessions only, once, after `warmAfterFrames`
 * Enhanced frames): compile the Classic tile program from a RETAINED twin
 * material with the predicate forced off, under a render target (the live
 * frame renders into the composer's target, and a bound target is part of the
 * program key: output colour space + tone mapping). compileAsync creates the
 * program synchronously inside the forced section; the link finishes async.
 * WILD_COVER leaves it out: players have one look (player-surface.js), and this was 20 s of linking in every session.
 */
function warmClassic(ctx) {
  if (WILD_COVER_ON || _st.warm || _st.frame < 120) return;
  const gl = ctx?.gl;
  if (!gl || typeof gl.compileAsync !== 'function' || typeof gl.setRenderTarget !== 'function') return;
  if (!ctx.camera || !ctx.scene?.isScene) return;
  const scene = new Scene();
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(9), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(6), 2));
  g.setIndex(new BufferAttribute(new Uint16Array([0, 1, 2]), 1));
  const material = buildR25TerrainTwin();
  const mesh = new Mesh(g, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const rt = new WebGLRenderTarget(1, 1);
  const warm = (_st.warm = { scene, material, rt });
  r25GroundStats.classicWarm = 'compiling';
  let p = null;
  try {
    withR25GroundClassic(() => {
      const prev = gl.getRenderTarget();
      gl.setRenderTarget(rt);
      try {
        p = gl.compileAsync(scene, ctx.camera, ctx.scene);
      } finally {
        gl.setRenderTarget(prev);
      }
    });
  } catch {
    r25GroundStats.classicWarm = 'failed';
    return;
  }
  Promise.resolve(p).then(
    () => { if (_st.warm === warm) r25GroundStats.classicWarm = 'done'; },
    () => { if (_st.warm === warm) r25GroundStats.classicWarm = 'failed'; }
  );
}

// SEA_STATE.region: the water's regional colour rides mip level 1 of this
// atlas (lib/fly/r25-color-ref.js), so it carries a sea layer whenever that
// can compile. Its fetches start only while the water wants them.
function makeAtlas() {
  const imagery = () => _st.engine?.imagerySource;
  return new ColorRefAtlas({
    fetchSlot: imageSlotFetcher(imagery),
    sea: SEA_REGION_COMPILED,
    fetchSea: SEA_REGION_COMPILED ? seaSlotFetcher(imagery) : null,
    maxSeaFetches: SEA_REGION.maxFetches,
  });
}

const WORLD_M = 40075016.68557849;
const ease = (g) => g * g * (3 - 2 * g);

/**
 * The regional colour's uniforms and fades. Nothing about it may pop:
 *  - a warp (the window jumps more than one tile) drops the gain to zero on
 *    the warp frame; it fades back in over fadeSec only once every slot in
 *    reach has resolved (or holdSec has passed), so slots arriving one by
 *    one never show;
 *  - the reach is a circle around the camera, at most reachTiles (< half the
 *    window), so a recentre only ever replaces slots that carry no weight;
 *  - a slot still on its way inside the reach pulls the reach in, and the
 *    reach moves at most growTilesPerSec, so a late slot fades in;
 *  - the lookup is in world space: the floating origin moves the mapping on
 *    the same frame as the scene, and no terrain tile is involved.
 */
function seaRegionFrame(runtime, atlas, want, lon, lat) {
  const u = COASTAL_WATER_UNIFORMS;
  const sea = _st.sea;
  const R = SEA_REGION;
  const now = performance.now() / 1000;
  const dt = Math.min(0.1, Math.max(0, now - sea.t));
  sea.t = now;
  if (!atlas || !Number.isFinite(lon) || !Number.isFinite(lat)) {
    sea.gain = 0;
    u.uSeaRegionGain.value = 0;
    return;
  }
  const w = atlas.window;
  if (sea.x0 === null || Math.abs(w.x0 - sea.x0) > 1 || Math.abs(w.y0 - sea.y0) > 1) {
    sea.gain = 0;
    sea.since = now;
  }
  sea.x0 = w.x0;
  sea.y0 = w.y0;
  const cam = geoToTile(lon, lat, atlas.zoom);
  const ready = atlas.seaResolvedRadius(cam.x, cam.y);
  const target = Math.min(R.reachTiles, ready);
  if (sea.gain <= 0) sea.radius = target;
  else sea.radius += Math.max(-R.growTilesPerSec * dt, Math.min(R.growTilesPerSec * dt, target - sea.radius));
  if (!want) sea.gain = Math.max(0, sea.gain - dt / R.fadeSec);
  else if (sea.gain > 0 || ready >= R.reachTiles || now - sea.since > R.holdSec) sea.gain = Math.min(1, sea.gain + dt / R.fadeSec);
  const span = WORLD_M / 2 ** atlas.zoom;
  const a = runtime?.origin?.anchor;
  u.uSeaRegionMap.value.set(((a?.x ?? 0) + WORLD_M / 2) / span, ((a?.z ?? 0) + WORLD_M / 2) / span, 1 / span, atlas.span);
  const reach = Math.max(sea.radius, 1e-3); // smoothstep needs edge0 < edge1
  u.uSeaRegionCam.value.set(cam.x, cam.y, Math.max(0, reach - R.fadeTiles), reach);
  u.uSeaRegionGain.value = ease(sea.gain);
  seaStats.gain = sea.gain;
  seaStats.reach = sea.radius;
  seaStats.ready = ready;
  seaStats.built = atlas.seaStats.built;
  seaStats.misses = atlas.seaStats.misses;
  seaStats.want = want;
}
const seaStats = { gain: 0, reach: 0, ready: 0, built: 0, misses: 0, want: false };

/**
 * Called once per frame after the style chain. Classic / flag-off: returns
 * before writing anything (verify-r25-flagoff [3b] records every write).
 */
export function r25GroundFrame(runtime, ctx) {
  if (!R25_GROUND.enabled) return;
  ensureSubscribed();
  const engine = runtime?.engine ?? null;
  if (engine !== _st.engine) attachEngine(engine);
  if (!r25GroundOn() || engine?._disposed) {
    if (_st.live) teardown(engine, true);
    return;
  }
  const sat = ctx?.style === 'satellite';
  if (!sat) {
    if (_st.live) teardown(engine, true);
    return;
  }
  if (!_st.live) goLive(engine);
  _st.frame++;
  if (WILD_TERRAIN_ON) updateWildSurface();
  if (WILD_CITY_ON) updateWildCity();

  // Uniforms (identity outside satellite: toy stays pixel-identical).
  r25Uniforms.uR25Sat.value = sat ? 1 : 0;
  const sh = R25_GROUND.sharpen;
  r25Uniforms.uR25Sharp.value =
    sat && !painterlyOn() && r25GroundOn('sharpen') && (TIER_RANK[ctx?.tier] ?? 0) >= (TIER_RANK[sh.minTier] ?? 2)
      ? Math.min(0.35, sh.k)
      : 0;
  const o = R25_GROUND.oneSun;
  const os = r25Uniforms.uR25OneSun.value;
  os.x = o.a;
  os.y = o.lo;
  os.z = o.hi;
  r25Uniforms.uR25GroundValue.value = STYLIZED_EARTH.materials.groundValue * (o.groundValueK ?? 1) * (painterlyOn() ? 1.07 : 1);

  // SAT_QUILT retired: the colour reference replaces the grey-out. This hook
  // runs after FlyScene's own setQuiltGrade, so it is the frame's last word.
  if (sat && r25GroundOn('retireQuilt')) setQuiltGrade(0, 0);

  // Relief requests + pool upkeep (satellite only; toy has no hillshade).
  const px = sat && _st.pool ? R25_GROUND.relief.mapPx : 0;
  engine?.setR25ReliefPx?.(px);
  // Classic -> Enhanced works at a stationary pose too: fill the visible
  // resident tiles in bounded batches, highest zoom first. No tile
  // unload, epoch bump, imagery request, or geometry replacement is involved.
  if (px && engine?.loadR25Relief && _st.backfill.active.size < _st.backfill.limit && _st.frame % 6 === 0) {
    const t = _st.backfill.nextVisible(engine);
    if (t) {
      _st.backfill.request(t, (tile) => engine.loadR25Relief(tile), (tile, geometry, bytes) => {
        if (!_st.live || _st.engine !== engine || !engine.isResidentTile(tile, geometry)) return false;
        geometry.userData.r25Relief = bytes;
        bindTile(tile);
        return true;
      });
    }
  }
  const rel = R25_GROUND.relief;
  if (engine && _st.pool && _st.frame % Math.max(1, rel.rebindEveryFrames) === 0) {
    // Re-bind VISIBLE tiles whose texture was evicted (bounded per frame).
    let n = 0;
    engine.forEachLoadedTile?.((t) => {
      if (n >= rel.rebindPerFrame || !t.model?.visible) return;
      if (!t.model.geometry?.userData?.r25Relief || _st.pool.has(tileKey(t))) return;
      bindTile(t);
      n++;
    });
  }
  const cap = R25_GROUND.budget?.enhancedTerrainResidentMiB;
  if (cap != null) engine?.setR25ResidentCapMiB?.(sat ? cap : null);

  // Painted albedo must not inherit this photographic correction. Cinema uses
  // real imagery, and at cruise adjacent LODs can be different seasons (Ohio:
  // pale z12 beside green z11 even with every request complete). Borrow only
  // broad color from a shared z11 atlas; keep local texture/geometry detail.
  // The original correction fades in above 2.5 km AGL. SCENERY_COLOR
  // also balances low approaches, where the source seam can run through trees.
  const cinema=cinemaOn(),flight=ctx?.flight??runtime?.flight;
  const agl=Math.max(0,(flight?.pos?.y??0)-(runtime?.groundElevVis??flight?.groundElev??0));
  const refT=Math.max(0,Math.min(1,(agl-2500)/3500));
  const approach = SCENERY_COLOR_ON ? SCENERY_COLOR.approachGain : 0;
  const cruiseRef = cinema ? approach + (1 - approach) * refT * refT * (3 - 2 * refT) : 1;
  // The legacy [0.5,2] clamp cannot match a pale winter capture to dark crops
  // in linear light. The wider bounds stay finite at near-black source texels.
  r25Uniforms.uR25RefLimits.value.x=cinema ? .12 : R25_GROUND.colorRef.clampLo;
  r25Uniforms.uR25RefLimits.value.y=cinema ? 8 : R25_GROUND.colorRef.clampHi;
  // SEA_STATE.region: the water reads this atlas's sea layer at EVERY
  // altitude, so it exists and follows the camera whenever the water wants it
  // (not phones/tablets, which compile without it, and not the Low tier). The
  // terrain's own gain follows the approach/cruise curve above.
  const seaWanted=SEA_REGION_COMPILED&&sat&&ctx?.tier!=='low'&&r25GroundOn('colorRef');
  if (painterlyOn()&&!cinema) {
    if (_st.atlas) { _st.atlas.dispose(); _st.atlas = null; }
    r25Uniforms.uR25Ref.value = null;
    r25Uniforms.uR25RefGain.value = 0;
  } else if (!_st.atlas && r25GroundOn('colorRef') && (cruiseRef>0||seaWanted)) {
    _st.atlas = makeAtlas();
    r25Uniforms.uR25Ref.value = _st.atlas.texture;
  }
  // Standalone colour reference: recentre on the camera's z11 tile.
  const f = ctx?.flight ?? runtime?.flight;
  const lon = f?.lonDeg ?? runtime?.geo?.x;
  const lat = f?.latDeg ?? runtime?.geo?.y;
  if (_st.atlas) {
    _st.atlas.seaWanted = seaWanted;
    if (sat && (cruiseRef>0||seaWanted)) _st.atlas.update(lon, lat);
    _st.atlas.processSea();
    _st.atlas.flush();
    const w = _st.atlas.window;
    const rw = r25Uniforms.uR25RefWin.value;
    rw.x = w.x0;
    rw.y = w.y0;
    rw.z = w.span;
    rw.w = R25_GROUND.colorRef.edgeFadeTiles;
    if (SCENERY_COLOR_ON) {
      r25Uniforms.uSceneryBorn.value = _st.atlas.born;
      r25Uniforms.uSceneryTime.value = performance.now() / 1000;
    }
    const reviewOff=process.env.NODE_ENV==='development'&&typeof window!=='undefined'&&window.__flyCruiseRef===0;
    r25Uniforms.uR25RefGain.value = sat && _st.atlas.loaded > 0 && !reviewOff ? cruiseRef : 0;
  }
  seaRegionFrame(runtime, _st.atlas?.seaData ? _st.atlas : null, seaWanted, lon, lat);

  warmClassic(ctx);

  // Stats (Enhanced only), refreshed IN PLACE — no per-frame allocation.
  publishStats(px);
  if (runtime) runtime.r25Ground = r25GroundStats;
  if (typeof window !== 'undefined' && window.__flyStats) window.__flyStats.r25Ground = r25GroundStats;
}

const _poolStats = { allocated: 0, bytes: 0, resident: 0, binds: 0, evictions: 0, stitches: 0, peak: 0 };
const _atlasStats = { x0: 0, y0: 0, loaded: 0, pending: 0, bytes: 0, recentres: 0, fetched: 0, misses: 0, uploads: 0 };
function publishStats(px) {
  const pool = _st.pool;
  const at = _st.atlas;
  r25GroundStats.live = true;
  r25GroundStats.frames = _st.frame;
  r25GroundStats.reliefPx = px;
  r25GroundStats.sharpenK = r25Uniforms.uR25Sharp.value;
  r25GroundStats.colorRefGain = r25Uniforms.uR25RefGain.value;
  if (pool) {
    _poolStats.allocated = pool.allocated;
    _poolStats.bytes = pool.bytes();
    _poolStats.resident = pool.entries.size;
    _poolStats.binds = pool.stats.binds;
    _poolStats.evictions = pool.stats.evictions;
    _poolStats.stitches = pool.stats.stitches;
    _poolStats.peak = pool.stats.peak;
  }
  r25GroundStats.pool = pool ? _poolStats : null;
  if (at) {
    _atlasStats.x0 = at.x0;
    _atlasStats.y0 = at.y0;
    _atlasStats.loaded = at.loaded;
    _atlasStats.pending = at.pendingCount();
    _atlasStats.bytes = at.bytes();
    _atlasStats.recentres = at.stats.recentres;
    _atlasStats.fetched = at.stats.fetched;
    _atlasStats.misses = at.stats.misses;
    _atlasStats.uploads = at.stats.uploads;
  }
  r25GroundStats.atlas = at ? _atlasStats : null;
  r25GroundStats.sea = at?.seaData ? seaStats : null;
  r25GroundStats.textureBytes = (pool ? _poolStats.bytes : 0) + (at ? _atlasStats.bytes : 0);
}

/** Test seam: the node gate drives the bind/toggle machinery without a renderer. */
export const __r25GroundInternals = { _st, bindTile, unbindTile, teardown, goLive, onToggle, attachEngine };

export function releaseR25Ground(engine) {
  if (_st.engine !== engine) return;
  attachEngine(null);
  _st.unsubVisuals?.(); _st.unsubVisuals = null;
}
