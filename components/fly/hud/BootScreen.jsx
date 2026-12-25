'use client';

import { useEffect, useRef, useState } from 'react';
import { ARRIVAL_GATE, BOOT, PREWARM } from '@/lib/fly/fly-constants';
import { LoadingScene } from '@/components/LaunchScreen';
import { BootReady, BootStatus, LoadingChoices } from './LoadingStatus';
import { useDeviceLayout } from '@/hooks/use-device-layout';
import { ultraPaths } from '@/lib/fly/ultra-cpu';
import { preparePlaceRaster } from '@/lib/fly/ultra-place-raster';
import { arrivalOn, arrivalTerms, markReveal } from '@/lib/fly/settle';
import { useFlyStore } from '@/stores/fly-store';
import { flightSurfaceReady, worldReadiness, retryWorldContent } from '@/lib/fly/world-readiness';
import { viewOf } from '@/lib/fly/finish/pace/arrivals';
import { holdCapMs } from '@/lib/fly/load-guard';
import { LIVING_EARTH } from '@/lib/fly/living-earth';
import { bootCompactFor } from '@/lib/fly/front-door';
// ONE REVEAL (FLY_HORIZON_FILL.md second round, stream L): the final-picture gate.
import { oneRevealOn, ONE_REVEAL_ACTIVE } from '@/lib/fly/one-reveal';
import { releaseArrival, bootDecision, makeHoldClock, missingTerms, progressSig, revealTerms, stepHold, TERM_CAPTIONS } from '@/lib/fly/one-reveal-gate';
import { noteHold, publishOneReveal, revealArea, setRevealCovered } from '@/lib/fly/one-reveal-state';
import { REVEAL_DEPS, termsRecord } from '@/lib/fly/one-reveal-deps';

import { geometryReady, colourFraction } from '@/lib/fly/cloud-arrival';
import { isPhoneClass } from '@/lib/fly/device-class';
import { PHOTO_LIGHT_ON } from '@/lib/fly/photo-flags';
import { CLOUD_ARRIVAL_ON, FAST_START_ON } from '@/lib/fly/launch-pass';
import { recordBootStage } from '@/lib/fly/analytics';
import { useTitleShellStore } from '@/stores/title-shell-store';
const REVEAL_GATE = oneRevealOn('gate');
const CLOUD = CLOUD_ARRIVAL_ON && REVEAL_GATE && !PHOTO_LIGHT_ON;

/**
 * R9-1 boot loading screen — the full-screen INK+ICE overlay that covers the
 * immediately-mounted FlyCanvas until the world is actually ready. Progress
 * is REAL (no fake timers): three weighted gates polled from runtime signals
 * at BOOT.pollMs, weights BOOT.weights (world 60 / fleet 25 / shaders 15).
 *
 *  (a) world — toy: every ring-0 ("full" detail) chunk finalized
 *      (toyStats.fullDone === fullTotal) with the drape queue empty, held
 *      BOOT.worldHoldMs. Satellite: the tile layer has no per-tile ready
 *      event, so the DOCUMENTED CHOICE is the download-queue heuristic —
 *      engine.downloading === 0 held worldHoldMs after in-flight downloads
 *      were observed (a fully browser-cached session that never shows
 *      downloading > 0 passes after BOOT.satGraceMs with frames rendering).
 *  (b) fleet — loadTrafficGeometries() resolved (TrafficLayer flips
 *      runtime.modelsReady; per-model failures degrade inside the loader).
 *  (c) shaders — ≥ BOOT.minFrames rendered frames post-Suspense
 *      (runtime.framesRendered via BootFramePulse).
 *
 * window.__flyBoot = { phase, pct } is the harness contract: pct is
 * monotonic, hits 100 exactly when the reveal starts, and stays 100.
 * Satellite now waits for the local Living Earth content contract. At 45s
 * it offers retry or explicit reduced-detail entry. Neon retains its ceiling.
 *
 * The menu stays interactive over a static image. It places progress inside
 * its own layout. A flight entered before readiness keeps the full cover.
 */

const CAPTIONS = {
  spawn: 'Preparing your flight',
  world: { toy: 'Building the city', satellite: 'Loading terrain' },
  fleet: 'Loading aircraft',
  shaders: 'Preparing graphics',
  ready: 'Ready to fly',
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));

function publish(phase, pct) {
  if (typeof window !== 'undefined') window.__flyBoot = { phase, pct };
}

/** The gate behind every boot view: what is loaded, when the world may show, and the two ways out of a slow load. */
export function useBootGate(runtime) {
  const [stage, setStage] = useState('loading'); // 'loading' | 'reveal' | null
  const [view, setView] = useState({ phase: 'spawn', pct: 0 });
  const [help, setHelp] = useState(null);
  const reducedEntry = useRef(false);
  const runtimeRef = useRef(runtime);
  useEffect(()=>{runtimeRef.current=runtime;},[runtime]);

  const { isPhone } = useDeviceLayout();
  const rasterHost = useRef(null);
  const prepareLabel = ultraPaths.raster && !isPhone && stage === 'loading';
  useEffect(() => {
    if (prepareLabel) return preparePlaceRaster(rasterHost.current);
  }, [prepareLabel]);
  const compact = useFlyStore(bootCompactFor);
  useEffect(() => {
    publish('spawn', 0);
    const t0 = performance.now();
    // ONE REVEAL: the curtain is up; the instrument runs in both arms.
    setRevealCovered(true);
    publishOneReveal();
    const revealClock = makeHoldClock('boot', t0);
    const gate = {
      worldHoldStart: null, // hold timer for gate (a)
      satSawDownload: false,
      satMaxSeen: 0,
      pct: 0, // monotonic floor
      done: false,
      // R22 (B): what the content terms cost this boot — the ledger number.
      contentFrom: null,
      contentHeldMs: 0,
      contentTerms: null,
    };
    let revealTimer = null;
    let lastPhase = 'spawn', lastPct = 0;

    const poll = setInterval(() => {
      if (gate.done) return;
      const rt = runtimeRef.current;
      const store = useFlyStore.getState();
      const now = performance.now();
      const frames = rt.framesRendered ?? 0;
      const living = store.mapStyle === 'satellite';
      const titlePreview = REVEAL_GATE && bootCompactFor(store) && !rt.staging && !rt.airportWatch?.active;
      const content = living ? worldReadiness(rt, now - t0, titlePreview) : null;
      if(living){
        rt.worldLoading=true;rt.worldReadiness=content;
        if (now - t0 >= LIVING_EARTH.loadingHelpMs)
          setHelp(!flightSurfaceReady(rt) ? 'hold' : !content.ready);
      }

      // --- gate (a): world streamed in --------------------------------
      let worldP = 0;
      let worldSteady = false; // instantaneous condition, pre-hold
      if (store.mapStyle === 'toy') {
        const ts = rt.toyStats;
        if (ts && ts.fullTotal > 0) {
          worldP = clamp01(ts.fullDone / ts.fullTotal);
          worldSteady = ts.fullDone >= ts.fullTotal && ts.draping === 0;
        }
      } else {
        const engine = rt.engine;
        if (engine && frames > 0) {
          const d = engine.downloading ?? 0;
          if (d > 0) {
            gate.satSawDownload = true;
            gate.satMaxSeen = Math.max(gate.satMaxSeen, d);
          }
          if (gate.satSawDownload) {
            worldP = clamp01(1 - d / gate.satMaxSeen);
            worldSteady = d === 0;
          } else {
            // Browser-cached fast path: ramp on the grace window instead.
            worldP = clamp01((now - t0) / BOOT.satGraceMs);
            worldSteady = now - t0 >= BOOT.satGraceMs && d === 0;
          }
          // ROUND 22 (B SETTLE, ARRIVAL_GATE) — CONTENT, not just quiet.
          //
          // The satellite world gate has always been a DOWNLOAD-QUEUE
          // heuristic: an idle queue means nobody is fetching, which is true
          // both when the world has arrived and when the LOD tree has not yet
          // asked for it. So the reveal can (and does) land on a coarse ground
          // with no buildings and no roads, which then assemble in front of
          // the player — the user's "late pop-in".
          //
          // The same terms the warp gate uses now join it: terrain sharpness
          // (A TERRA's runtime.terraStats — `undefined` degrades to today's
          // behavior exactly), the two vector rings' resolved fractions inside
          // their own mount bands, and the parcel trust gate.
          //
          // THE BOOT ENVELOPE IS FROZEN (plan §4). So the content terms are
          // consulted only until ARRIVAL_GATE.bootContentMaxMs from boot start;
          // past that the legacy drain carries the reveal on its own and
          // BOOT.maxBootMs remains the only ceiling. gate.contentHeldMs
          // records what the terms actually cost, which is the number the §5
          // ledger needs.
          //
          // The terms are RESOLVED whenever the legacy gate would have
          // revealed, flag or no flag, and recorded — that record is the
          // CONTROL. Without it a flag-off boot reports nothing at all and
          // there is no honest answer to "what was the old reveal standing
          // on?". Only the SUPPRESSION below is flag-gated.
          if (worldSteady) {
            const aglM = Math.max(0, (rt.geo?.z ?? 0) - (rt.groundElevVis ?? 0));
            const terms = arrivalTerms(rt, aglM);
            gate.contentTerms = terms;
            if (
              arrivalOn() &&
              ARRIVAL_GATE.bootTerms &&
              !terms.ready &&
              now - t0 < ARRIVAL_GATE.bootContentMaxMs
            ) {
              worldSteady = false;
              if (gate.contentFrom == null) gate.contentFrom = now;
              gate.contentHeldMs = Math.round(now - gate.contentFrom);
            }
          }
        }
      }
      // ONE REVEAL: the gate's terms over the reveal area. Computed in both
      // arms (the off arm records what was still changing at its reveal);
      // only with the gate on do they hold the curtain.
      const terms = living ? revealTerms(rt, revealArea(rt.flight), REVEAL_DEPS, { nowMs: now }) : null;
      const termsMissing = terms ? missingTerms(terms) : [];
      const entering = store.screen === 'flight' || useTitleShellStore.getState().intent?.kind === 'continue';
      const cloud = CLOUD && living && entering && store.visuals === 'enhanced' && !rt.airportWatch?.active;
      const finalReady = cloud ? geometryReady(content, terms) : !!content?.ready && termsMissing.length === 0;
      const revealStep = living ? stepHold(revealClock, {
        nowMs: now, capMs: holdCapMs('boot'), baseReady: content.ready, termsReady: termsMissing.length === 0,
        sig: progressSig(content, terms), advancing: terms.advancing,
        missing: REVEAL_GATE ? [...content.blocking, ...termsMissing] : content.blocking,
      }) : null;
      if(living){worldSteady=REVEAL_GATE?finalReady:content.ready;worldP=REVEAL_GATE&&content.ready&&!finalReady?Math.min(.99,content.progress):content.progress;}
      if (cloud) worldP = .8 * content.progress + .2 * colourFraction(terms);
      if (worldSteady) {
        if (gate.worldHoldStart == null) gate.worldHoldStart = now;
      } else {
        gate.worldHoldStart = null;
      }
      const worldDone =
        gate.worldHoldStart != null && now - gate.worldHoldStart >= (living && REVEAL_GATE ? BOOT.readyHoldMs : BOOT.worldHoldMs);

      // --- gates (b) + (c) --------------------------------------------
      const modelsP = rt.modelsReady ? 1 : 0;
      const framesP = clamp01(frames / BOOT.minFrames);
      // Round 21 (A): gate (c) is no longer "2 frames drew, the shaders must
      // be fine" — it now really waits for the pre-warm (lib/fly/prewarm.js),
      // which is what makes the caption honest. HARD-CAPPED at PREWARM.maxMs
      // from boot start: past that the reveal proceeds and the warm finishes
      // in the background, so the boot envelope cannot grow by more than the
      // cap and usually grows by nothing at all (the warm overlaps the tile
      // stream, which is network-bound). Flag off ⇒ warmDone is constant true
      // and this line is a no-op.
      const warmDone =
        !PREWARM.enabled || rt.prewarm?.done === true || now - t0 >= PREWARM.maxMs;
      const shadersP = framesP === 1 && warmDone ? 1 : Math.min(framesP, 0.99);

      // LOAD_GUARD: the Enhanced boot hold gets a hard limit too — only once a
      // spawn exists and the canvas has drawn, so a cap never reveals nothing.
      const bootCapMs = living ? holdCapMs('boot') : null;
      // ONE REVEAL: gate off, bootDecision is the HEAD expression verbatim
      // (scripts/verify-one-reveal.mjs proves it); gate on, the final picture
      // releases and the cap is extended only while something measured advances.
      const { timedOut, allDone } = bootDecision(REVEAL_GATE, {
        living, elapsedMs: now - t0, capMs: bootCapMs, maxBootMs: BOOT.maxBootMs, spawn: store.spawn,
        frames, minFrames: BOOT.minFrames, contentReady: REVEAL_GATE && living ? finalReady : !!content?.ready,
        worldDone, reduced: reducedEntry.current, modelsP, shadersP, step: revealStep,
      });

      // Weighted, monotonic, and pinned ≤99 until the reveal moment so the
      // harness can rely on pct === 100 ⇔ world revealed.
      const raw =
        BOOT.weights.world * (worldDone ? 1 : Math.min(worldP, 0.98)) +
        BOOT.weights.models * modelsP +
        BOOT.weights.frames * shadersP;
      gate.pct = Math.max(gate.pct, Math.min(99, Math.round(raw * 100)));

      let phase;
      if (!store.spawn) phase = 'spawn';
      else if (living && content.blocking.length && content.blocking.every(part => part === 'shaders' || part === 'fleet')) phase = content.parts.fleet ? 'shaders' : 'fleet';
      else if (REVEAL_GATE && living && content.ready && termsMissing.length) phase = `reveal-${termsMissing[0]}`;
      else if (!worldDone) phase = 'world';
      else if (!modelsP) phase = 'fleet';
      else if (shadersP < 1) phase = 'shaders';
      else phase = 'ready';

      // FINISH LINE: no time limit opens on a picture without its sky, ground or aircraft. The player may (reduced).
      if (allDone && (!living || flightSurfaceReady(rt)) && (reducedEntry.current || !rt.arrivals?.musts(viewOf(rt), now - t0).length)) {
        // ONE REVEAL: when the base world is ready and only a final-picture
        // term (a late far photo, say) ran the hold out, nothing is missing
        // that the bypasses exist for and the world is not degraded. Gate off,
        // lateTermOnly is false and both lines are HEAD's.
        const lateTermOnly = REVEAL_GATE && timedOut && !reducedEntry.current && content?.ready === true;
        if (living && timedOut && !lateTermOnly) {
          const reason = reducedEntry.current ? 'explicit-reduced' : 'time-cap';
          rt.terrainPrewarm?.bypass(reason); rt.loungeRoom?.bypassWarm?.(reason); rt.prewarm?.bypassWorldProfiles?.(reason);
        }
        rt.worldLoading=false;rt.worldDegraded=!!(living&&(reducedEntry.current||(timedOut&&!lateTermOnly)));
        // ONE REVEAL: the hold's record and the reveal pose the after counters use.
        if (living) {
          noteHold({
            kind: 'boot', gate: REVEAL_GATE, holdMs: Math.round(now - t0), capMs: bootCapMs,
            ceilingMs: ONE_REVEAL_ACTIVE.revealHold?.ceilingMs?.boot ?? null,
            released: reducedEntry.current ? 'explicit-reduced' : timedOut ? (REVEAL_GATE ? revealStep.reason : 'time-cap') : cloud && termsMissing.length ? 'geometry' : REVEAL_GATE ? 'final' : 'content',
            extendedMs: Math.round(revealClock.extendedMs),
            heldMs: Object.fromEntries(Object.entries(revealClock.held).map(([k, v]) => [k, Math.round(v)])),
            finalAtMs: revealClock.finalAtMs == null ? null : Math.round(revealClock.finalAtMs - t0),
            missingAtReveal: [...(content?.missing ?? []), ...termsMissing],
            terms: termsRecord(terms),
          });
        }
        releaseArrival(rt, 'boot', terms, REVEAL_DEPS, now, cloud && !timedOut, isPhoneClass());
        publishOneReveal();
        if(typeof window!=='undefined')window.__flyWorldStatus={ready:content?.ready??true,degraded:rt.worldDegraded,missing:content?.missing??[]};
        gate.done = true;
        gate.pct = 100;
        // R22 (B): the reveal clock every birth envelope and the pop-in
        // instrument are measured against. Published for E's gates alongside.
        markReveal('boot');
        // The same B↔E contract WarpFlash writes, for the BOOT arrival: which
        // cap was in force, when the hold started, when it revealed and why.
        // A later warp overwrites it — `kind` says which arrival it describes.
        rt.arrivalStats = {
          gateArmed: arrivalOn(),
          kind: 'boot',
          epoch: 0,
          holdStartAt: t0,
          revealAt: now,
          holdMs: Math.round(now - t0),
          holdCapMs: living ? bootCapMs : BOOT.maxBootMs,
          contentCapMs: ARRIVAL_GATE.bootContentMaxMs,
          contentHeldMs: gate.contentHeldMs,
          reason: living ? timedOut?(reducedEntry.current?'explicit-reduced':'time-cap'):content.deferred.length?'background-detail':'content' : timedOut ? 'cap' : gate.contentHeldMs > 0 ? 'content' : 'legacy',
          terms: living ? content : gate.contentTerms,
        };
        if (typeof window !== 'undefined') {
          (window.__flyStats ??= {}).bootGate = {
            ms: Math.round(now - t0),
            contentHeldMs: gate.contentHeldMs,
            terms: gate.contentTerms,
            timedOut,
          };
        }
        publish('ready', 100);
        if (FAST_START_ON) {
          recordBootStage('first_paint', performance.getEntriesByName('first-paint')[0]?.startTime ?? NaN);
          recordBootStage('engine_ready', now);
        }
        setView({ phase: 'ready', pct: 100 });
        setStage('reveal');
        revealTimer = setTimeout(() => setStage(null), BOOT.revealMs);
        clearInterval(poll);
        return;
      }
      if (phase !== lastPhase || gate.pct !== lastPct) {
        lastPhase = phase;
        lastPct = gate.pct;
        publish(phase, gate.pct);
        setView({ phase, pct: gate.pct });
      }
    }, BOOT.pollMs);

    return () => {
      clearInterval(poll);
      if (revealTimer) clearTimeout(revealTimer);
      if (!gate.done) setRevealCovered(false); // ONE REVEAL: an unmounted hold covers nothing
    };
  }, []);

  const mapStyle = useFlyStore.getState().mapStyle;
  const caption =
    view.phase === 'world'
      ? CAPTIONS.world[mapStyle] ?? CAPTIONS.world.toy
      : view.phase.startsWith('reveal-') ? TERM_CAPTIONS[view.phase.slice(7)] : CAPTIONS[view.phase];
  const revealing = stage === 'reveal';

  const retry = () => {
    retryWorldContent(runtimeRef.current);
    setHelp(null);
  };
  const reduced = () => {
    reducedEntry.current = true;
  };

  return { stage, pct: view.pct, caption, help: help && !revealing ? help : null, compact, revealing, retry, reduced, prepareLabel, rasterHost };
}

export function BootScreen({ runtime, children }) {
  const { stage, pct, caption, help, compact, revealing, retry, reduced, prepareLabel, rasterHost } = useBootGate(runtime);
  const status = stage && (
    <div className="loading-status" data-testid={compact ? 'boot-strip' : undefined}>
      <div className="loading-caption">
        <span role="status" data-testid="boot-caption">{caption}</span>
        <span>{pct}%</span>
      </div>
      <progress aria-label="Flight loading" value={pct} max="100" />
      {help && <LoadingChoices hold={help === 'hold'} retry={retry} reduced={reduced} />}
    </div>
  );

  return (
    <>
      {prepareLabel && <div ref={rasterHost} className="absolute" aria-hidden="true" inert data-place-raster="" />}
      {stage && (
        <div className="boot-cover" data-testid="boot-screen" data-stage={stage}
          data-compact={compact ? '1' : undefined} style={{ transitionDuration: BOOT.revealMs + 'ms' }}>
          {!compact && (
            <LoadingScene aircraftId={useFlyStore.getState().aircraftId}>
              <div className="loading-name">Sky<span>loom</span></div>
              {status}
            </LoadingScene>
          )}
        </div>
      )}
      <BootReady value={revealing || !stage}>
        <BootStatus value={compact && !revealing ? status : null}>
          {children}
        </BootStatus>
      </BootReady>
    </>
  );
}
