'use client';
import { withRunwayGeometry } from '@/lib/fly/runway-worker';
import { immersiveOn } from '@/lib/fly/immersive';
import { stylizedEarthOn } from '@/lib/fly/stylized-earth';

import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { useAfterFrame } from '@/components/fly/finish/pace/use-after';
import { WebGLRenderTarget } from 'three';
import { wrap } from 'comlink';
import { SatBuildingEngine } from '@/lib/fly/toy-world/sat-building-engine';
import {
  NIGHT_CITY_R23,
  PARCEL_HOMES,
  SAT_AMBIENT,
  SAT_BLDG_FADE,
  SAT_BUILDINGS,
  SAT_COVERAGE,
  SAT_SHADOWS,
  SAT_TINT,
  SAT_VEG,
  SAT_WATER,
  SETTLE_CALM,
  SUBURB_NIGHT,
} from '@/lib/fly/fly-constants';
import {
  applyUniformBirth,
  arrivalEpoch,
  birthK,
  makeBirth,
  makeUniformBirth,
  notePopin,
} from '@/lib/fly/settle';
import { nightCityOn } from '@/lib/fly/night-city';
import { getSatBldgFade, setSatBldgFade } from '@/lib/fly/toy-world/world-bend';
import { chunkFadeOn } from '@/lib/fly/toy-world/chunk-fade';
import { satelliteVisualsOn, satelliteVisualProfile } from '@/lib/fly/satellite-visuals';
import { useFlyStore } from '@/stores/fly-store';
import { SatVegLayer } from './SatVegLayer';
import { FINISH_HOMES_ON, FINISH_LAND_ON, FINISH_NATURE_ON } from '@/lib/fly/finish-line';
import { wildForestActive } from '@/lib/fly/wild/forest-config';
// R24 B (GROUND_VIS, recon A6/T8) — AGL fade bands read the DAMPED ground.
import { eyeAglVis } from '@/lib/fly/ground-vis';
// PLAY PASS CITY (CITY_FACADES): the region palette the facade pass reads.
import { CITY_FACADES_ON, updateCityFacades, cityFacadesState, setCityFacadesSky } from '@/lib/fly/city-facades';
// SHIP PASS CITY (CT-2): CITY_RANGE resolved per tier through the device policy.
import { cityRangeFor } from '@/lib/fly/city-range';
// SHIP PASS CITY (CT-5): NIGHT_RHYTHM's occupancy / twilight uniform.
import { NIGHT_RHYTHM_ON, updateNightRhythm } from '@/lib/fly/night-rhythm';
// LOOK PASS C (LOOK_FACADE): its terms run on desktop High/Ultra only.
import { LOOK_FACADE_ON, setLookFacadeProfile, updateLookFacade } from '@/lib/fly/look-facade';
import { cinemaProfile } from '@/lib/fly/cinema-policy';
// WORLD PASS B (ARRIVAL): the building worker pool size (flag on only).
import { worldPassOn, worldPassConfig } from '@/lib/fly/world-pass';
// FRAME LEAN M: the per-frame ready / births reads without the whole stats object.
import { frameLeanOn } from '@/lib/fly/frame-lean';
import { FINISH_CITY_ON } from '@/lib/fly/finish-line';
import { feederOf } from '@/lib/fly/finish/city/feeder';
import { nearHands } from '@/lib/fly/finish/city/hands';

const LEAN_ENGINES = frameLeanOn('engines');

const TIERS = ['low', 'medium', 'high']; // mirrors FlyCanvas's quality ladder
const atLeastTier = (tier, min) => TIERS.indexOf(tier) >= TIERS.indexOf(min);

/**
 * Round 13 Phase 3 — mounts the SATELLITE 3D-building streamer inside worldRoot
 * (so its chunk meshes' modelMatrix carries the floating-origin -anchor, exactly
 * like the toy chunks, keeping the anchor-bend uBendCenter frame in sync). Owns
 * its own worker instance + update loop (priority -47: after the flight/bend at
 * -50, alongside the toy chunk loop). Rendered ONLY while mapStyle === 'satellite'
 * AND SAT_BUILDINGS.enabled AND tier ≥ medium — the FlyScene gate — so when off
 * the component never mounts: no worker, no engine, no draws, no globals (the
 * byte-noop contract verify-sat-buildings asserts).
 *
 * Drapes on the EXISTING TerrainEngine DEM (raw elevation — no toy exaggeration).
 * Dev introspection lives on window.__satBuildings (NOT __toyWorld — verify-round11
 * gate A asserts the toy pipeline is never built in satellite).
 */
export function SatBuildingLayer({ runtime, flight }) {
  const getThree = useThree((s) => s.get); // WORLD PASS B r2: compileAsync for the quantized building program (stable getter)
  const qualityTier = useFlyStore((s) => s.qualityTier);
  const engine = useMemo(
    () => new SatBuildingEngine({ groundAt: (lon, lat) => runtime.engine?.getGroundAt(lon, lat) }),
    [runtime]
  );
  // Round 13 (P4): water glint is a STRICT high-tier flourish. The layer itself
  // mounts at medium+ (FlyScene gate); this flips water on only at high, and off
  // (evicting the water meshes) on a high→medium degrade — no per-frame cost.
  useEffect(() => {
    engine.setWaterEnabled(!stylizedEarthOn() && SAT_WATER.enabled && (satelliteVisualsOn('water') ? satelliteVisualProfile(qualityTier).water : qualityTier === SAT_WATER.minTier));
  }, [engine, qualityTier]);
  // Round 15: facade windows (daylight `map`, medium+) and NIGHT windows
  // (`emissiveMap`, high only) are material swaps on the SAME shared material —
  // zero extra draws, no re-stream. Each flip costs one shader compile, so they
  // ride tier changes (rare), never the frame loop.
  useEffect(() => {
    engine.setFacadeEnabled(
      SAT_BUILDINGS.facade.enabled && atLeastTier(qualityTier, SAT_BUILDINGS.facade.minTier)
    );
    // R23 (B CITY-LIGHT) — THE TIER QUESTION, behind NIGHT_CITY_R23.tier.
    // `SAT_BUILDINGS.night.minTier` ('high') is a 2026-07 perf call, and it is
    // the reason a session that settles at MEDIUM has no window lights at all —
    // which is exactly the user's "very few show lights in windows". The
    // constant is NOT edited: armed, the gate reads NIGHT_CITY_R23.tier's floor
    // instead, so the shipped tree is unchanged and the flip is one review.
    const nightMinTier = nightCityOn('tier')
      ? NIGHT_CITY_R23.tier.nightMinTier
      : SAT_BUILDINGS.night.minTier;
    engine.setNightWindowsEnabled(
      SAT_BUILDINGS.night.enabled && atLeastTier(qualityTier, nightMinTier)
    );
    if (process.env.NODE_ENV === 'development' && window.__flyStats) {
      window.__flyStats.satNightGate = {
        tier: qualityTier,
        minTier: nightMinTier,
        shippedMinTier: SAT_BUILDINGS.night.minTier,
        on: SAT_BUILDINGS.night.enabled && atLeastTier(qualityTier, nightMinTier),
      };
    }
  }, [engine, qualityTier]);
  // Round 19 (A HOMESTEAD, P2) — HIGH-TIER-ONLY coverage widen. The field
  // study found building coverage effectively zero outside downtown cores:
  // ring r 3600 / 12 chunks reaches ~4.8 km of tiles, and a suburb needs the
  // reach more than a downtown does. Medium/low resolve to null ⇒ the engine
  // falls back to the R18 SAT_BUILDINGS values and phones are byte-identical
  // (user decision 2). SAT_COVERAGE.enabled false does the same at high.
  useEffect(() => {
    engine.setCoverage(
      satelliteVisualsOn() ? { ringM: SAT_COVERAGE.high.ringM, maxChunks: satelliteVisualProfile(qualityTier).buildingChunks } : SAT_COVERAGE.enabled && qualityTier === 'high' ? SAT_COVERAGE.high : null
    );
    // SHIP PASS CITY (CT-2): through the engine, so its lite LOD can ease the
    // same term out at altitude; with CITY_RANGE off this is the old call.
    engine.setArchitectureDetail(satelliteVisualProfile(qualityTier).normalMaps);
    engine.setCityRange(cityRangeFor(qualityTier));
    if (CITY_FACADES_ON) setCityFacadesSky(satelliteVisualProfile(qualityTier).normalMaps); // PLAY PASS CITY
  }, [engine, qualityTier]);
  // Round 19 — the two SAT_SHADOWS mesh flags for THIS layer's meshes (the
  // plan's per-layer rule; B DEEPFIELD owns the light rig and FlyScene's
  // castShadow gate, C does the same for SatVegLayer in W2). The runtime
  // override is the fleet pin from scripts/_boot.js: harnesses set it to 0 so
  // every frozen satellite pixel gate keeps seeing the pre-R19 frame, and
  // verify-aerial is the one harness that un-pins it. Optional-chained through
  // `window` so this never assumes B's work has landed.
  useEffect(() => {
    const pinnedOff =
      typeof window !== 'undefined' && window.__flySatShadowOverride === 0;
    engine.setShadows(
      SAT_SHADOWS.enabled && (qualityTier === SAT_SHADOWS.minTier || immersiveOn('lighting')) && !pinnedOff
    );
  }, [engine, qualityTier]);
  // Frame-loop timing lives in refs (never mutate the memoized engine in render —
  // react-hooks/purity); the warp subscription reads the current clock from here.
  const nowRef = useRef(0);
  const statsAtRef = useRef(0);
  // R22 (B SETTLE) — the chunked-mesh BIRTH. No new shader, no new cache key:
  // the ring already compiles an ordered Bayer-4 screen-door `discard` driven
  // by the single `uSatBldgFade` uniform (R16's cull dissolve), so a birth is
  // that same dither run in the other direction. The layer post-multiplies the
  // engine's own per-frame write (see applyUniformBirth for why the read-back
  // cannot simply be multiplied).
  const birthRef = useRef(makeBirth());
  const fadeRef = useRef(makeUniformBirth());

  // Round 18 (A1) — publish the engine on the runtime bus (the RUNTIME
  // CONTRACTS (R18) block in FlyScene). A5 GRAVITY's crash system calls
  // runtime.satBuildings?.queryColumns(px, pz, r) for building collision, and
  // it does so on PRODUCTION paths — which is why this is NOT the dev-only
  // window.__satBuildings global below. Off-satellite, at low tier, or with
  // SAT_BUILDINGS.enabled false this layer never mounts and the field stays
  // null, so the caller needs no style test. Mount-time is enough: the engine
  // is memoized ON `runtime`, so a new runtime always brings a new engine and
  // re-runs this. Cleared on unmount, guarded on identity so a StrictMode
  // double-mount can't null out the live engine.
  //
  // `runtime` IS a prop, so react-hooks/immutability objects — but the whole
  // point of the object is that it is the scene's mutable cross-component bus
  // (ToyWorldLayer's runtime.toyStats, TrafficLayer's runtime.modelsReady,
  // FlyCanvas's runtime.framesRendered all write it the same way). Disabled
  // narrowly, on the one synchronous line, rather than silently. (The rule
  // only analyses the effect body — the deferred cleanup below needs none.)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- runtime is the scene's mutable bus (FlyScene RUNTIME CONTRACTS (R18))
    runtime.satBuildings = engine;
    // R22 (B): the AGL band inside which this ring exists at all. ARRIVAL_GATE
    // consults the building ready-fraction ONLY below it — above the band the
    // ring is deliberately empty and holding a reveal for it would be holding
    // for something that is never coming.
    runtime.satBuildingsBandM = SAT_BLDG_FADE.enabled
      ? SAT_BLDG_FADE.evictAglM
      : SAT_BUILDINGS.cullAglOffM;
    // SHIP PASS CITY (CT-1, CT-2): a diagnosis pin or CITY_RANGE moves the
    // ring's eviction height; the arrival gate follows it. With neither, the
    // engine republishes exactly the value written above.
    engine.setBandListener((evictM) => {
      runtime.satBuildingsBandM = evictM;
    });
    return () => {
      engine.setBandListener(null);
      if (runtime.satBuildings === engine) runtime.satBuildings = null;
    };
  }, [engine, runtime]);

  useEffect(() => {
    const worker = new Worker(
      new URL('../../lib/fly/toy-world/vector-tile.worker.js', import.meta.url),
      { type: 'module' }
    );
    const api = withRunwayGeometry(wrap(worker));
    api.init().catch((err) => {
      if (process.env.NODE_ENV === 'development')
        console.warn('[sat-buildings] TileJSON init failed:', err?.message ?? err);
    });
    // WORLD PASS B (ARRIVAL): extra building workers. Off: none, one worker as before.
    const extra = [];
    const arrival = worldPassOn('arrival');
    const poolSize = arrival ? nearHands(Math.max(1, worldPassConfig('arrival').workers | 0)) : 1;
    const live = new Set(); // r2: every worker this mount made (replacements included)
    let disposeRt = null; // r2: the compile target (arrival only)
    // r2: a building worker on demand (the pool's replacements too): its `error`
    // event (a script that failed to load, an uncaught error) asks the engine to
    // ping it; dispose terminates it.
    const spawn = () => {
      const w = new Worker(new URL('../../lib/fly/toy-world/vector-tile.worker.js', import.meta.url), { type: 'module' });
      const a = withRunwayGeometry(wrap(w));
      a.init().catch(() => {});
      w.addEventListener('error', () => engine.onWorkerError(a));
      live.add(w);
      return { w, a, api: a, dispose: () => { w.terminate(); live.delete(w); } };
    };
    for (let i = 1; i < poolSize; i++) extra.push(spawn());
    engine.setWorker(api, extra.length ? extra.map((e) => e.a) : null);
    if (arrival) {
      // r2 (quantize): compile the decoded building program before its first mesh shows.
      // Bound to a render target for the (synchronous) compile pass, as prewarm.js does:
      // the scene is drawn into the composer's buffer, and three keys the program on the
      // output colour space / tone mapping of the bound target. Compiled against the
      // canvas, it minted a variant nothing draws and the real one still linked on the
      // first frame (measured 2.2 to 2.4 s cold, 0e038cea in the census).
      let rt = null;
      if (FINISH_CITY_ON) engine.setFeeder(feederOf(getThree().gl));
      engine.setCompiler((obj) => {
        const { gl, camera, scene } = getThree();
        if (!gl.compileAsync) return Promise.resolve();
        rt ??= new WebGLRenderTarget(1, 1);
        const prev = gl.getRenderTarget();
        gl.setRenderTarget(rt);
        try { return gl.compileAsync(obj, camera, scene); } finally { gl.setRenderTarget(prev); }
      });
      disposeRt = () => rt?.dispose();
      worker.addEventListener('error', () => engine.onWorkerError(api));
      engine.setWorkerSpawner(spawn, [() => worker.terminate(), ...extra.map((e) => e.dispose)]);
    }
    if (process.env.NODE_ENV === 'development') window.__satBuildings = engine; // harness introspection
    return () => {
      engine.dispose();
      disposeRt?.();
      worker.terminate();
      for (const e of extra) e.w.terminate(); // WORLD PASS B
      for (const w of live) w.terminate(); // r2: replacements too
      if (process.env.NODE_ENV === 'development') delete window.__satBuildings;
    };
  }, [engine, runtime, getThree]); // getThree: the store's stable getter

  // A warp opens the accept-coarse-fast window so the destination city pops in.
  useEffect(() => {
    let prev = useFlyStore.getState().warpEpoch;
    return useFlyStore.subscribe((s) => {
      if (s.warpEpoch !== prev) {
        prev = s.warpEpoch;
        engine.notifyWarp(nowRef.current);
      }
    });
  }, [engine]);

  useAfterFrame(({ clock }) => {
    nowRef.current = clock.elapsedTime;
    const eyeAgl = eyeAglVis(runtime, flight); // R24 B (GROUND_VIS)
    // Windows light up as the sun goes down (runtime.sun is the R13 day cycle,
    // republished on a 60s cadence — this just reads it; one uniform write).
    engine.setNightMix(runtime.sun?.frac);
    if (NIGHT_RHYTHM_ON) updateNightRhythm(runtime.sun, runtime.geo?.y); // SHIP PASS CITY (CT-5): one shared uniform
    if (LOOK_FACADE_ON) { setLookFacadeProfile(cinemaProfile()); updateLookFacade(runtime.sun); } // LOOK PASS C: the shared tier test (lib/fly/look-tier.js), twilight weight + sun direction
    if (engine._arr.readiness) engine.setView(flight.heading); // WORLD PASS B (readiness)
    engine.update(clock.elapsedTime, flight.pos.x, flight.pos.z, eyeAgl);
    // PLAY PASS CITY: one region vote a second, a few uniform writes while easing.
    if (CITY_FACADES_ON) updateCityFacades(engine, clock.elapsedTime, runtime.origin?.anchor);
    // …and the birth, AFTER the engine's own uniform write.
    const ready = LEAN_ENGINES ? engine.readyCount() : engine.stats.ready;
    const k = birthK(
      birthRef.current,
      clock.elapsedTime,
      ready > 0,
      arrivalEpoch(),
      SETTLE_CALM.births.bayerSec
    );
    if (k < 1 && !chunkFadeOn()) {
      applyUniformBirth(fadeRef.current, getSatBldgFade(), k, setSatBldgFade);
    } else if (!Number.isNaN(fadeRef.current.lastWritten)) {
      // The completion frame: restore the engine's own base exactly once, then
      // hand the uniform back (lastWritten NaN ⇒ this branch never runs again
      // until the next arrival re-arms the birth). With the flag off `k` is 1
      // from the first frame and NOTHING here ever writes.
      applyUniformBirth(fadeRef.current, getSatBldgFade(), 1, setSatBldgFade);
      fadeRef.current.lastWritten = Number.NaN;
    }
    notePopin('satBuildings', ready > 0, birthRef.current.running || (LEAN_ENGINES ? engine.birthCount() : engine.stats.births) > 0);
    if (
      process.env.NODE_ENV === 'development' &&
      window.__flyStats &&
      clock.elapsedTime - statsAtRef.current > 0.25
    ) {
      statsAtRef.current = clock.elapsedTime;
      window.__flyStats.satBuildings = engine.stats;
      if (CITY_FACADES_ON) window.__flyStats.cityFacades = cityFacadesState();
    }
  }, -47, 'satBuildings');

  return (
    <>
      <primitive object={engine.object} />
      {/* Round 18 (A3 "GROUNDSKEEPER"): the living ground — pooled canopies plus
          the two data-anchored ambient movers. Mounted HERE rather than from
          FlyScene because it wants exactly this gate (satellite, tier >= medium,
          inside worldRoot so its meshes ride the -anchor rebase into the
          uBendCenter frame) and A3 owns only these mount lines this wave.
          EITHER flag alone keeps the shared 'sat-veg' streamer alive: the worker
          emits the canopies and the mover anchor points in ONE bundle, so
          SatVegLayer owns the streamer and SatAmbientLife reads its chunks.
          Both flags false = no mount, no worker, no draws, no globals.
          Round 19 (C "GROUNDTRUTH") extended the SAME rule to two more
          consumers of that one bundle — the landcover tint (satTint polys) and
          the suburban house lights (residential scatter points). They are
          mounted inside SatVegLayer, so their flags belong in this gate too:
          any ONE of the four keeps the streamer alive, all four false is still
          no mount, no worker, no draws, no globals. */}
      {/* Round 20 (B): PARCEL_HOMES joins the same any-one-of gate — its
          anchors ride the same 'sat-veg' bundle, so it is a fifth consumer of
          this one streamer, and with all five off it is still no mount, no
          worker, no draws, no globals. */}
      {/* FINISH LINE (NATURE): trees, scrub, boats, plumes, lights and homes all have other sources then, and a whole worker
          with its tiles and its height grids would run for nobody. */}
      {!(FINISH_NATURE_ON && FINISH_LAND_ON && FINISH_HOMES_ON && stylizedEarthOn() && wildForestActive()) && (SAT_VEG.enabled ||
        SAT_AMBIENT.enabled ||
        SAT_TINT.enabled ||
        SUBURB_NIGHT.enabled ||
        PARCEL_HOMES.enabled) && <SatVegLayer runtime={runtime} flight={flight} />}
    </>
  );
}
