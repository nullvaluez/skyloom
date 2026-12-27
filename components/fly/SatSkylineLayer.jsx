'use client';
import { terrainArrivalCovered } from '@/lib/fly/critical-terrain-prewarm.mjs';
import { withRunwayGeometry } from '@/lib/fly/runway-worker';
import { oneRevealOn } from '@/lib/fly/one-reveal';
import { behindCurtain } from '@/lib/fly/one-reveal-state';

import { useEffect, useMemo, useRef } from 'react';
import { useAfterFrame } from '@/components/fly/finish/pace/use-after';
import { Vector3 } from 'three';
import { wrap } from 'comlink';
import { SatSkylineEngine } from '@/lib/fly/toy-world/sat-skyline-engine';
import { SAT_SKYLINE, SETTLE_CALM } from '@/lib/fly/fly-constants';
import { getSatSkyline, setSatSkyline, getSatBldgFade } from '@/lib/fly/toy-world/world-bend';
import { chunkFadeOn } from '@/lib/fly/toy-world/chunk-fade';
import { setSatelliteArchitectureCoverage } from '@/lib/fly/satellite-architecture-material';
import {
  applyUniformBirth,
  arrivalEpoch,
  birthK,
  makeBirth,
  makeUniformBirth,
  notePopin,
} from '@/lib/fly/settle';
import { satelliteVisualsOn, satelliteVisualProfile } from '@/lib/fly/satellite-visuals';
import { useFlyStore } from '@/stores/fly-store';
// FRAME LEAN: the engine's stats getter walks every group; the frame loop
// needs two numbers from it, and the photo gate one test.
import { frameLeanOn } from '@/lib/fly/frame-lean';
// SHIP PASS CITY (CT-2): CITY_RANGE resolved per tier through the device policy.
import { cityRangeFor } from '@/lib/fly/city-range';
import { farHands } from '@/lib/fly/finish/city/hands';
// SHIP PASS CITY (CT-5): NIGHT_RHYTHM's occupancy / twilight uniform.
import { NIGHT_RHYTHM_ON, updateNightRhythm } from '@/lib/fly/night-rhythm';
// R24 B (GROUND_VIS, recon A6/T8) — AGL fade bands read the DAMPED ground.
import { eyeAglVis, groundElevVis } from '@/lib/fly/ground-vis';

// ONE REVEAL (stream L): latched once per page, like every other reader.
const ONE_REVEAL_GATE = oneRevealOn('gate');

/**
 * Round 18 (A2 "SKYLINE") — mounts the DISTANT BLOCK-MASS streamer inside
 * worldRoot, structurally SatBuildingLayer/SatRoadLayer: its OWN worker
 * instance, its own update loop (priority -45: after the flight/bend at -50 and
 * behind the building loop at -47 / road loop at -46), a warp subscription, a
 * StrictMode-symmetric dispose. Its chunk meshes sit at ABSOLUTE group centers,
 * so worldRoot's -anchor translation is what puts them in the same rebased
 * frame uBendCenter lives in.
 *
 * Rendered ONLY while mapStyle === 'satellite' AND SAT_SKYLINE.enabled AND
 * tier ≥ medium (the FlyScene gate — the same &&-chain the buildings and roads
 * take), so when off the component never mounts: no worker, no engine, no
 * draws, no globals, and SAT_SKYLINE.enabled:false is a genuine byte-noop.
 *
 * The tier ALSO caps the group count (SAT_SKYLINE.maxChunksByTier): a phone
 * resolves to 'medium' pre-mount (R16's isPhoneClass floor) and gets 6 groups
 * instead of 10.
 *
 * Dev introspection: window.__satSkyline (engine — .stats mirrors the
 * __satBuildings idiom) + __flyStats.satSkyline. NEVER __toyWorld
 * (verify-round11 gate A asserts the toy pipeline is not built in satellite).
 *
 * DRAW LEDGER: ≤ maxChunksByTier[tier] draws, one merged mesh per non-empty
 * group. An EMPTY group issues no mesh at all, so an empty scene (Owens Valley)
 * costs exactly zero — the round's strictest invariant, pinned by
 * scripts/verify-skyline.js alongside verify-sat-depth's total.
 */
const LEAN_ENGINES = frameLeanOn('engines');
const _look = new Vector3();

export function SatSkylineLayer({ runtime, flight }) {
  const qualityTier = useFlyStore((s) => s.qualityTier);
  const engine = useMemo(
    () => new SatSkylineEngine({ groundAt: (lon, lat) => runtime.engine?.getGroundAt(lon, lat) }),
    [runtime]
  );
  // Frame-loop timing lives in refs (never mutate the memoized engine in render
  // — react-hooks/purity); the warp subscription reads the current clock here.
  const nowRef = useRef(0);
  const statsAtRef = useRef(0);
  // R22 (B SETTLE) — the distant mass births on its OWN Bayer term (uSkyFade),
  // the same mechanism and the same 0-gated identity as the near ring. No new
  // shader, no new cache key.
  const birthRef = useRef(makeBirth());
  const fadeRef = useRef(makeUniformBirth());

  // Tier → group cap. Dropping to a smaller cap evicts the surplus on the next
  // refresh; 0 (low) evicts everything immediately. No re-stream on a raise —
  // the desired set just grows.
  useEffect(() => {
    engine.setMaxChunks((satelliteVisualsOn() ? satelliteVisualProfile(qualityTier).skylineChunks : SAT_SKYLINE.maxChunksByTier[qualityTier]) ?? 0);
    engine.setHorizonTier(qualityTier);
    engine.setCityRange(cityRangeFor(qualityTier)); // SHIP PASS CITY (CT-2)
  }, [engine, qualityTier]);

  /* eslint-disable react-hooks/immutability -- publish the engine on the shared imperative scene runtime */
  useEffect(() => {
    runtime.satSkyline = engine;
    /* eslint-enable react-hooks/immutability */
    const worker = new Worker(
      new URL('../../lib/fly/toy-world/vector-tile.worker.js', import.meta.url),
      { type: 'module' }
    );
    const api = withRunwayGeometry(wrap(worker));
    api.init().catch((err) => {
      if (process.env.NODE_ENV === 'development')
        console.warn('[sat-skyline] TileJSON init failed:', err?.message ?? err);
    });
    // WORLD PASS C (round 2): the stand-in far ring builds every admitted
    // building of 384 tiles; a small pool of skyline workers keeps its arrival
    // at or ahead of the shipped mass. Stream off: one worker, as before.
    const extra = [];
    // FINISH_PACE: more hands behind a curtain (finish/pace/far-ring.js), and the curtain waits for what one looks at.
    engine.setHands(() => {
      const w = new Worker(new URL('../../lib/fly/toy-world/vector-tile.worker.js', import.meta.url), { type: 'module' }), a = withRunwayGeometry(wrap(w));
      a.init().catch(() => {});
      return { api: a, end: () => w.terminate() };
    });
    const arrived = engine.far && runtime.arrivals?.expect('far city', () => engine.arrived(), { waitMs: 15000 });
    if (engine.standInsOn) {
      const n = farHands(Math.max(1, Math.min(4, engine.workerCount)));
      for (let i = 1; i < n; i++) {
        const w = new Worker(new URL('../../lib/fly/toy-world/vector-tile.worker.js', import.meta.url), { type: 'module' });
        const a = withRunwayGeometry(wrap(w));
        a.init().catch(() => {});
        extra.push({ w, a });
      }
    }
    if (extra.length) engine.setWorker(api, extra.map((e) => e.a));
    else engine.setWorker(api);
    engine.setDisposers([worker, ...extra.map((e) => e.w)].map((w) => () => w.terminate()));
    // Give terrain and the local city first use of imagery bandwidth. Once
    // both are present the curtain may still be waiting for GPU programs.
    // Prepare resident roofs during that wait at the existing busy-ring rate.
    if (engine.standInsOn) {
      engine.setPhotoGate(() => {
        if (terrainArrivalCovered(runtime, window.__flyBoot, useFlyStore.getState().phase)) {
          const parts = runtime.worldReadiness?.parts;
          // ONE REVEAL (gate): the reveal waits for these photos, so they load
          // under the curtain, in order: nothing before the local terrain, a
          // trickle while the near city streams, then every group in want,
          // nearest first, at the full in-flight budget ('reveal').
          if (ONE_REVEAL_GATE) return parts?.terrain && parts.surfaces && parts.buildings ? 'reveal' : parts?.terrain ? 'busy' : false;
          return parts?.terrain && parts.surfaces && parts.buildings ? 'busy' : false;
        }
        if (LEAN_ENGINES && runtime.satBuildings?.streamBusy) return runtime.satBuildings.streamBusy() ? 'busy' : true;
        const s = runtime.satBuildings?.stats;
        return s && (s.queued || s.building || s.draping) ? 'busy' : true;
      });
    }
    if (process.env.NODE_ENV === 'development') window.__satSkyline = engine; // harness introspection
    return () => {
      arrived?.();
      engine.far?.dismiss();
      engine.dispose();
      worker.terminate();
      for (const e of extra) e.w.terminate();
      if (runtime.satSkyline === engine) runtime.satSkyline = null;
      if (process.env.NODE_ENV === 'development') delete window.__satSkyline;
    };
  }, [engine, runtime]);

  // A warp re-arms the desired set immediately and opens the accept-coarse-DEM
  // window, so the destination city's mass streams instead of waiting out the
  // move/time cadence over ground the player already left.
  useEffect(() => {
    let prev = useFlyStore.getState().warpEpoch;
    return useFlyStore.subscribe((s) => {
      if (s.warpEpoch !== prev) {
        prev = s.warpEpoch;
        engine.notifyWarp(nowRef.current);
      }
    });
  }, [engine]);

  useAfterFrame(({ clock, camera, size }) => {
    const t = clock.elapsedTime;
    // WORLD PASS C (REACH): the camera's focal length in CSS px and the coastal
    // reflection's target (stream off: one latched boolean read, nothing else).
    if (engine.far && camera?.isPerspectiveCamera) {
      const e = camera.matrixWorld.elements, h = flight.heading, title = runtime.titleCam?.active || !Number.isFinite(h);
      engine.far.frame(behindCurtain(), flight.pos, title ? _look.set(-e[8], 0, -e[10]) : _look.set(Math.sin(h), 0, -Math.cos(h)), Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect));
    }
    if (engine.standInsOn && camera?.isPerspectiveCamera) engine.setStandInView(size.height / (2 * Math.tan((camera.fov * Math.PI) / 360)), runtime.origin?.anchor, size.height, runtime.coastalReflection, camera);
    nowRef.current = t;
    const eyeAgl = eyeAglVis(runtime, flight); // R24 B (GROUND_VIS)
    const gVis = groundElevVis(runtime, flight);
    // groundElev rides along as the fallback for far DEM samples that have not
    // streamed yet — sea level would sink a mountain city's skyline.
    engine.setNightMix(runtime.sun?.frac);
    if (NIGHT_RHYTHM_ON) updateNightRhythm(runtime.sun, runtime.geo?.y); // SHIP PASS CITY (CT-5): one shared uniform
    setSatelliteArchitectureCoverage(engine.material, runtime.satBuildings, runtime.origin?.anchor, getSatBldgFade());
    engine.update(t, flight.pos.x, flight.pos.z, eyeAgl, gVis);
    const ready = LEAN_ENGINES ? engine.readyCount() : engine.stats.ready;
    const k = birthK(
      birthRef.current,
      t,
      ready > 0,
      arrivalEpoch(),
      SETTLE_CALM.births.bayerSec
    );
    if (k < 1 && !chunkFadeOn()) {
      const s = getSatSkyline();
      applyUniformBirth(fadeRef.current, s.fade, k, (v) =>
        setSatSkyline(s.holeRadiusM, s.holeFeatherM, v)
      );
    } else if (!Number.isNaN(fadeRef.current.lastWritten)) {
      const s = getSatSkyline();
      applyUniformBirth(fadeRef.current, s.fade, 1, (v) =>
        setSatSkyline(s.holeRadiusM, s.holeFeatherM, v)
      );
      fadeRef.current.lastWritten = Number.NaN;
    }
    notePopin('satSkyline', ready > 0, birthRef.current.running || (LEAN_ENGINES ? engine.birthCount() : engine.stats.births) > 0);
    if (
      process.env.NODE_ENV === 'development' &&
      window.__flyStats &&
      t - statsAtRef.current > 0.25
    ) {
      statsAtRef.current = t;
      window.__flyStats.satSkyline = engine.stats;
      window.__flyStats.satSkylineMix = getSatSkyline(); // live hole radius + fade
    }
  }, -45, 'satSkyline');

  return <primitive object={engine.object} />;
}
