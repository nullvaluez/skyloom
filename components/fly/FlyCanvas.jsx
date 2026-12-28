'use client';
import { SessionRecovery } from './SessionRecovery';

import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Canvas, advance, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { FlyScene } from './FlyScene';
import { keep } from '@/lib/fly/finish/replaced';
import { NightGroundRig } from './NightGroundRig';
import { LightBubbleRig } from './LightBubbleRig';
import { Effects } from './Effects';
import { PhotoCapture } from './PhotoCapture';
import { JuiceSystems } from './JuiceSystems';
import { PrewarmRig } from './PrewarmRig';
import { CANVAS, FRAME_STATS, FRONT_DOOR, PERF_GOVERNOR, PREWARM } from '@/lib/fly/fly-constants';
import { resolveStepSafe } from '@/lib/fly/step-safe';
import { setDepthReversed } from '@/lib/fly/toy-world/world-bend';
import { autoTierCeiling } from '@/lib/fly/fly-settings';
import { PerfGovernor } from '@/lib/fly/perf-governor';
import { FrameStatsRig } from '@/lib/fly/frame-stats';
import { setDiagRenderer } from '@/lib/fly/diag-handles';
import { installTrueScaleCamera } from '@/lib/fly/true-scale';
import { diagRequested } from '@/lib/fly/diag';
import { DiagFrameTotals } from './DiagFrameTotals';
import { StepSafeRig } from './StepSafeRig';
import { HudSyncRig } from './HudSyncRig';
import { useFlyStore } from '@/stores/fly-store';
import { frameloopFor, noteStagePump, stagePumpHz, stagePumpWanted } from '@/lib/fly/front-door';
import { cinemaOn } from '@/lib/fly/cinema-policy';
import { createFrameCadence } from '@/lib/fly/frame-cadence.mjs';
import { isMobileGraphicsClass } from '@/lib/fly/device-class';
import { adoptGpuContext } from '@/lib/fly/gpu-info-prewarm';
import { initialRenderDpr } from '@/lib/fly/render-resolution';
import { configureCinemaAssets } from '@/lib/fly/cinema-material-assets';
import { installContextResourceLifetime } from '@/lib/fly/context-resource-lifetime';
// SHIP PASS FRAME (FR-1, FR-2, FR-4): shader-error policy, census, error telemetry.
import { installFrameRenderer } from '@/lib/fly/census';
import { installUniformDedupe, loopLeanLive, setLoopLeanLive } from '@/lib/fly/frame-loop-lean';
import { installUltraSubmission, ultraReviewControls } from '@/lib/fly/ultra-submission';
import { FINISH_IMAGE_ON, FINISH_PACE_ON, FINISH_STEADY_ON } from '@/lib/fly/finish-line';
import { beat } from '@/lib/fly/finish/pace/beat';
import { installPace } from '@/lib/fly/finish/pace/install';
import { installFrameClock } from '@/lib/fly/finish/pace/frame-clock';
import { installImageRenderer } from '@/lib/fly/finish/image/shader-gate';
import { graphicsReviewOn } from '@/lib/fly/satellite-visuals';
import { deepCensusWanted } from '@/lib/fly/program-census';
import { CensusRig } from './CensusRig';
// SHIP PASS FRAME (FR-5, FR-9; PACE_ADAPT): the presentation cadence.
import { shipPassOn } from '@/lib/fly/ship-pass';
import { presentationFps } from '@/lib/fly/pace-adapt';
import { cadenceState, frameCadence, noteCadenceTruth, subscribeCadence, subscribeFrameCadence } from '@/lib/fly/frame-api';
import { cadenceTruthOn } from '@/lib/fly/cadence-truth';
import { PaceClock } from './PaceClock';
import { StreamPaceRig } from './StreamPaceRig';
import { streamPaceOn } from '@/lib/fly/stream-pace';
import { behindCurtain } from '@/lib/fly/one-reveal-state';

// Resolved once per page load (the pin is set before Fly mode mounts).
const PACE_ON = shipPassOn('PACE_ADAPT');
const noSubscribe = () => () => {};
const subscribePace = (fn) => {
  const a = subscribeCadence(fn);
  const b = subscribeFrameCadence(fn);
  return () => {
    a();
    b();
  };
};
// Only the inputs FlyCanvas reads: a rung or lock change re-renders nothing.
const paceSnapshot = () => `${frameCadence()}|${cadenceState().displayHz}`;

function BudgetFramePump({enabled,fps=60}){
  const invalidate=useThree(s=>s.invalidate),get=useThree(s=>s.get),set=useThree(s=>s.set);
  // FINISH LINE (PACE): the frame is drawn in the refresh that is due. An invalidated one comes a refresh later, and two later after a long
  // frame, which was every twentieth picture. Nobody else asks for frames meanwhile: the next one is never further away than this.
  useEffect(()=>{
    if(!enabled||!FINISH_PACE_ON)return undefined;
    set({invalidate:()=>{}});
    return()=>set({invalidate});
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fiber's own invalidate is taken once, before it is replaced
  },[enabled,set]);
  useEffect(()=>{
    if(!enabled)return;
    let id;
    const cadence=createFrameCadence(fps),make=at=>{if(get().internal.active)advance(at,true,get());};
    const tick=now=>{
      id=requestAnimationFrame(tick);
      if(document.hidden){cadence.reset();if(FINISH_STEADY_ON)beat.stop();return;}
      if(FINISH_STEADY_ON&&beat.tick(now,make,{wish:1000/fps,free:behindCurtain()}))return; // FINISH_STEADY: on a fast screen pictures come on a beat (pace/beat.js)
      if(!cadence.due(now))return;
      if(!FINISH_PACE_ON)invalidate();else if(FINISH_STEADY_ON)beat.plain(now,make);else make(now);
    };
    id=requestAnimationFrame(tick);
    return()=>{cancelAnimationFrame(id);if(FINISH_STEADY_ON)beat.stop();};
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the replaced invalidate above must not start the clock again
  },[enabled,fps,get]);
  return null;
}

const initialDpr = initialRenderDpr;

const TIERS = ['low', 'medium', 'high'];

/**
 * R25 A (FRONT DOOR, plan ruling 4): the hangar keeps the world canvas on
 * 'demand' (it is opaque and has its own preview canvas). This low-rate
 * invalidate lets the destination B stages behind it — and a title boot that
 * has not revealed yet — keep streaming: FLIGHT_PLAN.stage.hzDesktop (10 Hz)
 * or hzPhone (4 Hz), stopping when staging is ready, the boot has revealed or
 * the tab is hidden (lib/fly/front-door.js stagePumpWanted). A plain interval,
 * not a useFrame: on 'demand' no frame runs unless something asks for one.
 * Only mounted with FRONT_DOOR.enabled, so the flag-off tree has no timer.
 */
function StagePump({ runtime }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const id = setInterval(() => {
      if (!stagePumpWanted(useFlyStore.getState(), runtime)) return;
      noteStagePump(performance.now());
      invalidate();
    }, 1000 / stagePumpHz());
    return () => clearInterval(id);
  }, [invalidate, runtime]);
  return null;
}

/**
 * R9-1 boot gate (c): counts rendered frames AFTER Suspense resolved (it
 * mounts beside FlyScene). Shader preparation can keep simulation ticks
 * running without a draw, so use the composer's completed-frame counter.
 * The BootScreen overlay polls runtime.framesRendered from the DOM.
 */
function BootFramePulse({ runtime }) {
  const gl = useThree(s => s.gl);
  const previous = useRef(null);
  useFrame(() => {
    // A simulation tick may intentionally retain the previous canvas while
    // exact live programs link. Count completed main draws, not those ticks.
    const main = gl.__flyMainDraw;
    const frame = main?.enabled ? main.frames : gl.info.render.frame;
    if (!frame || previous.current === frame) return;
    previous.current = frame;
    // eslint-disable-next-line react-hooks/immutability -- runtime is the imperative simulation handle, not React state.
    runtime.framesRendered = (runtime.framesRendered ?? 0) + 1;
  });
  return null;
}

/** Second rung of the quality ladder after DPR: bloom + cloud density.
 *  Up-steps are capped at autoTierCeiling() — 'high' on desktop (unchanged),
 *  and on phone-class devices the player's saved pick or 'medium', so the
 *  incline can never flap a phone back into the high-tier scene it just
 *  declined out of (each high↔medium crossing rebuilds bloom + building
 *  materials — the hitch IS the flap). Declines are never capped. */
function stepQualityTier(dir) {
  const store = useFlyStore.getState();
  const i = TIERS.indexOf(store.qualityTier);
  let next = TIERS[Math.min(TIERS.length - 1, Math.max(0, i + dir))];
  if (dir > 0) {
    const ceil = TIERS.indexOf(autoTierCeiling());
    if (ceil >= 0 && TIERS.indexOf(next) > ceil) next = TIERS[ceil];
  }
  if (next !== store.qualityTier) store.setQualityTier(next);
}

/**
 * The R3F canvas with the production GL configuration. reversedDepthBuffer
 * (three r184+) gives near-uniform depth precision across the 600 km far
 * plane without logarithmicDepthBuffer's early-z cost. PerformanceMonitor
 * steps DPR down/up as the first rung of the quality ladder.
 */
export function FlyCanvas({ runtime }) {
  // R25 A (FRONT DOOR): 'always' on the title and in flight, 'demand' while
  // the opaque hangar is open (fed by <StagePump>). Flag-off = today's rule.
  const frameloop=useFlyStore(frameloopFor);
  const mobileFlight=frameloop==='always'&&isMobileGraphicsClass();
  const observing=useFlyStore(s=>!!s.airportWatch);
  // The seated lounge targets 60 fps. Reuse the tested vsync scheduler so a
  // high-refresh desktop does not render the same room 144–240 times/second.
  // Flight/title cadence and all visual quality settings remain unchanged.
  // SHIP PASS FRAME (FR-9): with PACE_ADAPT on the frame-rate mode decides
  // the cadence (Battery saver 30, '60' caps a high-refresh desktop, Match
  // display renders native or refresh/2 on Ultra). Off: presentationFps
  // returns today's rule (mobile flight or the seated lounge at 60).
  useSyncExternalStore(PACE_ON ? subscribePace : noSubscribe, PACE_ON ? paceSnapshot : () => '', () => '');
  const qualityPreset=useFlyStore(s=>PACE_ON?s.qualityPreset:null);
  const paceFps=presentationFps({paceOn:PACE_ON,mode:PACE_ON?frameCadence():'60',always:frameloop==='always',mobile:mobileFlight,observing,displayHz:cadenceState().displayHz,heavy:qualityPreset==='ultra'});
  const budgetedFrames=paceFps!=null;
  // CADENCE_TRUTH (flag): the display policy and the pumped cadence feed
  // PaceClock's advisory-probe verdict (frame-api cadenceTruthState()).
  const truthPolicy=mobileFlight||observing;
  useEffect(()=>{if(cadenceTruthOn())noteCadenceTruth({policy:truthPolicy,presentFps:paceFps});},[truthPolicy,paceFps]);
  const [dpr, setDpr] = useState(initialDpr);
  // R24 A (STEP_SAFE): resolved once at mount — the pin is set before Fly mode
  // mounts and never moves mid-session.
  const [stepSafeOn] = useState(() => resolveStepSafe().enabled);

  // ROUND 21 (A GOVERNOR, S1): the scene subtree, shared by both quality
  // controllers so the two paths differ ONLY in what wraps it. With
  // PERF_GOVERNOR.enabled false the JSX below is byte-for-byte the R20 tree.
  const sceneTree = (
    <Suspense fallback={null}>
      <FlyScene runtime={runtime} />
      {keep('LightBubbleRig') && <LightBubbleRig runtime={runtime} />}
      {keep('NightGroundRig') && <NightGroundRig runtime={runtime} />}
      {keep('Effects') && <Effects runtime={runtime} />}
      {/* Round 17: reads the GRADED frame off this canvas at useFrame
          priority 100 — i.e. after the composer above, same task. */}
      {keep('PhotoCapture') && <PhotoCapture runtime={runtime} />}
      {/* Round 18 (A4): the arcade layer's frame driver. Mounted AFTER
          FlyScene so its default-priority useFrame runs behind the -50
          flight step and the -45 traffic update — i.e. every item's
          .distM is this frame's value when the near-miss scan reads it. */}
      {keep('JuiceSystems') && <JuiceSystems runtime={runtime} />}
      <BootFramePulse runtime={runtime} />
      {/* Round 24 (A PACE, HUD_SYNC): drives the DOM label overlay from
          addAfterEffect, i.e. after renderer.render has refreshed the camera
          matrices, so the HUD stops being a picture of the previous frame
          (recon FL-01). Renders nothing; inert with the flag off. */}
      <HudSyncRig runtime={runtime} />
      {/* Round 21 (A): boot shader pre-warm. Adds no object to the scene and
          issues no draw — see components/fly/PrewarmRig.jsx. */}
      {PREWARM.enabled && <PrewarmRig runtime={runtime} />}
    </Suspense>
  );

  return (
    <Canvas
      dpr={dpr}
      // R185 normalizes deprecated PCFSoft only inside a shadow render. An
      // earlier reflection/compile sees it as Basic and binds the wrong
      // sampler to existing PCF depth maps. Configure the final mode directly.
      shadows="percentage"
      // The hangar has its own interactive canvas. Retain the world and its
      // resources, but do not render two full scenes continuously behind it.
      frameloop={budgetedFrames?'demand':frameloop}
      camera={{
        fov: CANVAS.fov,
        near: CANVAS.near,
        far: CANVAS.far,
        position: [0, 150, 400],
      }}
      gl={{
        powerPreference: 'high-performance',
        antialias: false,
        stencil: false,
        alpha: false,
        reversedDepthBuffer: true,
      }}
      onCreated={({ gl, camera, clock }) => {
        if (FINISH_PACE_ON) installFrameClock(clock);
        adoptGpuContext(gl.getContext());
        // SHIP PASS FRAME (FR-1, FR-2, FR-4): lib/fly/census.js installFrameRenderer.
        installFrameRenderer(gl);
        // eslint-disable-next-line react-hooks/immutability -- Renderer-owned diagnostics live on the mutable simulation handle.
        if(cinemaOn())runtime.cinemaContextResources=installContextResourceLifetime(gl.getContext());
        configureCinemaAssets(gl);
        // R24 C (recon T11): latch the live depth convention for the streaming
        // ENGINES, which build materials with no renderer in scope. Components
        // keep passing `gl` and are unaffected. Production path, not dev-gated:
        // an engine that guesses the sign wrong drops overlays on slopes.
        setDepthReversed(gl?.capabilities?.reversedDepthBuffer === true);
        // TRUE EARTH: the diagnostics overlay's renderer handle (every build).
        setDiagRenderer(gl);
        // TRUE EARTH (TRUE_SCALE): the anisotropic view. Not installed at all
        // with the flag off; with it on, k0 = 1 frames are three's own matrix.
        installTrueScaleCamera(camera);
        // FRAME LEAN (stream R): skip uniform uploads that would not change the
        // program's value (lib/fly/frame-loop-lean.js). Not installed with
        // ?flags=-FRAME_LEAN. Kept after installTrueScaleCamera so the
        // verify-true-scale (14) wiring window holds; it wraps only the
        // context's uniform* methods, which nothing above calls.
        const dedupe = installUniformDedupe(gl.getContext());
        if (installUltraSubmission(gl) && graphicsReviewOn()) window.__flyUltraReview = ultraReviewControls(gl);
        // FINISH LINE (IMAGE): must run before anything compiles.
        if (FINISH_IMAGE_ON) installImageRenderer(gl);
        if (FINISH_PACE_ON) installPace(gl);
        // The in-session A/B the pixel proof needs (scripts/bench-frame-loop.cjs
        // --proof). Review builds only; it can turn the lean off, never on.
        if (graphicsReviewOn()) window.__flyFrameLoopLean = { set: setLoopLeanLive, get: loopLeanLive, uniforms: dedupe };
        if (process.env.NODE_ENV === 'development') {
          console.info(
            '[fly] reversedDepthBuffer active:',
            gl.capabilities?.reversedDepthBuffer === true
          );
          // Round 21 (A): the renderer handle the stability gates need.
          // `gl.info.programs.length` is the ONLY honest instrument for the
          // S2 leak (a composer rebuild that abandons its EffectPass shows up
          // there and nowhere else) and for proving the pre-warm actually
          // seeded three's program cache. Dev-only, read-only, no frame cost.
          window.__flyGl = gl;
        }
      }}
    >
      <SessionRecovery runtime={runtime}/>
      <BudgetFramePump enabled={budgetedFrames} fps={paceFps ?? 60} />
      {PACE_ON && <PaceClock />}
      {/* STREAM PACE (stream P; ships off): the shared streaming scale, priority -98. */}
      {streamPaceOn() && <StreamPaceRig runtime={runtime} presentFps={budgetedFrames ? paceFps : null} />}
      {/* Round 24 (E CERT): the frame-pace instrument. Priority -101 puts it
          ahead of the governor (-100) and A's STEP_SAFE rig (-99), so its dt
          is the raw inter-frame delta of the frame that just presented. Not
          mounted at all when FRAME_STATS.enabled is false — no ring, no
          observer, no window.__flyStats.frame (recon HARN-GAP-4). */}
      {FRAME_STATS.enabled && <FrameStatsRig />}
      {/* TRUE EARTH: whole-frame draw/triangle totals, only with ?diag=1. */}
      {diagRequested() && <DiagFrameTotals />}
      {/* SHIP PASS FRAME (FR-4): per-layer draws/triangles, upload time. */}
      {deepCensusWanted() && <CensusRig />}
      {FRONT_DOOR.enabled && <StagePump runtime={runtime} />}
      {PERF_GOVERNOR.enabled ? (
        <>
          {/* Round 21 (A GOVERNOR): the EMA + dwell + cooldown + session-latch
              controller that replaces the drei monitor. One ladder, DPR rungs
              above tier rungs, one rung per step — see lib/fly/perf-governor.js
              for why the drei defaults could not stay (fps 60 sits ON the
              default incline bound at vsync-locked steady state, and
              flipflops=Infinity means it never latches). */}
          {keep('PerfGovernor') && <PerfGovernor setDpr={setDpr} />}
          {/* Round 24 (A PACE, STEP_SAFE): applies a parked DPR at priority
              -99 — after the governor's -100, before FlyScene's -50 and long
              before the composer's +1 — so the canvas realloc, the composer's
              render targets and the React state all move inside the frame that
              draws them (recon A3). Renders nothing; inert with the flag off. */}
          {stepSafeOn && <StepSafeRig setDpr={setDpr} />}
          {sceneTree}
        </>
      ) : (
        <PerformanceMonitor
          onDecline={() => {
            setDpr((d) => Math.max(CANVAS.dprMin, d - CANVAS.dprStep));
            stepQualityTier(-1);
          }}
          onIncline={() => {
            setDpr((d) => Math.min(initialDpr(), d + CANVAS.dprStep));
            stepQualityTier(1);
          }}
        >
          {sceneTree}
        </PerformanceMonitor>
      )}
    </Canvas>
  );
}
