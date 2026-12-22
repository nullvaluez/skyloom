'use client';
import { satelliteVisualsOn } from './satellite-visuals';
import { cinemaOn, cinemaProfile, setCinemaEffectLevel } from './cinema-policy';
import { lookTierAllowed } from './look-tier';
import { resolveCinemaProfile } from './cinema-profile';
import { isMobileGraphicsClass } from './device-class';
import { ladderOrderOn } from './device-tiers';
import { pinned } from './fly-pins';
import { initialRenderDpr, ultraSupersampleScale } from './render-resolution';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CANVAS, PERF_GOVERNOR, LADDER_FIX, LADDER_GAIN, SETTLE_CALM } from '@/lib/fly/fly-constants';
// R24 A (STEP_SAFE): the module cell the -99 rig drains. See lib/fly/step-safe.js.
import { parkDpr, resolveStepSafe } from '@/lib/fly/step-safe';
import { autoTierCeiling } from '@/lib/fly/fly-settings';
import { settleOn } from '@/lib/fly/settle';
import { useFlyStore, menuOpen } from '@/stores/fly-store';
// SHIP PASS FRAME (FR-5, FR-9; PACE_ADAPT) and the governor-hold contract.
import { shipPassBlock, shipPassOn } from '@/lib/fly/ship-pass';
import { createCadenceLock, markFrameStart, lastWorkMs, paceTarget } from '@/lib/fly/pace-adapt';
import { cadenceTruthState, frameCadence, governorHeld, noteCadence, noteCadenceTruth, subscribeCadence, subscribeFrameCadence } from '@/lib/fly/frame-api';
import { cadenceTruth, cadenceTruthOn } from '@/lib/fly/cadence-truth';
import { deviceFeature } from '@/lib/fly/device-policy';

/**
 * ROUND 21 (A GOVERNOR, S1) — the adaptive-quality controller that replaces
 * drei's <PerformanceMonitor>.
 *
 * WHY drei's monitor could not stay. It is constructed with no `bounds`, no
 * `flipflops` and no `factor`, so it runs on the library defaults:
 * bounds = (refreshrate) => refreshrate > 90 ? [50, 90] : [50, 60] and
 * flipflops = Infinity (i.e. NO latch — the monitor is allowed to oscillate
 * forever). On the overwhelmingly common 60 Hz desktop the upper bound is
 * therefore 60 — which is EXACTLY the vsync-locked steady-state frame rate, so
 * a perfectly healthy machine sits ON the incline boundary and fires onIncline
 * over and over. Each of those callbacks stepped BOTH rungs at once (dpr +
 * qualityTier), and a tier step unmounts satellite layers, evicts city rings
 * and rebuilds the whole post chain. FlyCanvas' own comment named the failure
 * mode a full round before it was diagnosed: "the hitch IS the flap".
 *
 * WHAT THIS DOES DIFFERENTLY.
 *  1. ONE ladder, DPR rungs ABOVE tier rungs. A step is a step — never both
 *     at once. Cheap knob first, structural knob last.
 *  2. Decisions are made on an EMA of frame time with a DWELL requirement
 *     (downHoldSec / upHoldSec*) and a COOLDOWN after each step, so a single
 *     hitch can never move a rung and a step's own cost cannot re-trigger it.
 *  3. Up-steps are far lazier than down-steps (8 s / 30 s dwell vs 1.5 s) —
 *     rescuing frame time is urgent, spending it again is not.
 *  4. SESSION LATCH: if the ladder descends onto a rung it had previously
 *     ascended THROUGH less than latchWindowSec ago, that rung's ceiling
 *     latches for the rest of the session. A first visit never latches, so a
 *     genuinely capable machine that dipped once still walks back up; a
 *     machine that cannot hold the higher rung stops trying. This is the
 *     flip-flop killer and it is the entire reason the class of defect the
 *     user reported ("everything will flash, reappear, disappear") cannot
 *     recur — a flip-flop is by construction a bounded, once-per-rung event.
 *  5. Sampling is SUPPRESSED during boot (until __flyBoot.pct === 100 plus
 *     bootGraceSec) and for warpGraceSec after every warp or style flip. Those
 *     are the three windows where frame time legitimately collapses while the
 *     world streams, and the legacy monitor read them as hardware verdicts.
 *  6. `window.__flyGovPin === 'hold'` freezes the boot DPR + tier outright —
 *     the harness-fleet determinism pin (scripts/_boot.js), same idiom as
 *     __flyWeatherOverride / __flyAerialOverride. Explicit __flyGov.force()
 *     still works so the stability gates can drive steps deliberately.
 *
 * The controller is a plain object (createGovernor) so it is testable without
 * a renderer; <PerfGovernor> is the ~20-line React shell that feeds it dt.
 * PERF_GOVERNOR.enabled:false ⇒ this module never mounts and FlyCanvas renders
 * the R20 <PerformanceMonitor> JSX byte-identically.
 */

const TIERS = ['low', 'medium', 'high'];

/** The boot DPR — identical arithmetic to FlyCanvas' own initialDpr(). */
const bootDpr = initialRenderDpr;

/**
 * Build the ladder for THIS session: DPR rungs from the boot DPR down to
 * CANVAS.dprMin in CANVAS.dprStep increments, then tier rungs from the boot
 * tier down to 'low' at dprMin.
 *
 * Index 0 is the BOOT state and the governor never ascends above it. That is a
 * deliberate (small) departure from the legacy monitor, which on desktop would
 * walk a player who had explicitly picked 'low' all the way back up to 'high'
 * because autoTierCeiling() is unconditionally 'high' off-phone. A ladder
 * anchored at the boot state honours the pre-mount resolution in
 * fly-settings.js — the R11 lesson ("build at the tier the player chose")
 * applied to the up-step direction. autoTierCeiling() is still consulted on
 * every ascent, so the phone ceiling keeps working exactly as before.
 */
/**
 * R24 A — the live LADDER_FIX config with a harness/diagnosis override on top
 * (`window.__flyLadderFixOverride`, set before Fly mode mounts). Same idiom as
 * TERRA_PACE and STEP_SAFE: the flags can be flipped for an A/B on the user's
 * machine without editing constants, and production reads nothing extra.
 */
export function resolveLadderFix() {
  const pin = typeof window !== 'undefined' ? window.__flyLadderFixOverride : null;
  return pin ? { ...LADDER_FIX, ...pin } : LADDER_FIX;
}

/**
 * LADDER_GAIN: a step down must buy frames. The mounted governor's reader
 * (`window.__flyLadderGainOverride` / `?flags=-LADDER_GAIN` for one page
 * load). createGovernor() takes it as the `gain` option and defaults to off,
 * so every gate that builds its own governor is unchanged.
 */
export function resolveLadderGain() {
  return pinned(LADDER_GAIN, '__flyLadderGainOverride');
}

function buildLadder(dpr0, tier0) {
  const LF = resolveLadderFix();
  const rungs = [];
  const effects=cinemaOn();
  // TRUE EARTH (DEVICE_TIERS.ladderOrder): effect rungs that keep the shadow
  // cascade count (lighter clouds) stay first; rungs that DROP a cascade
  // recompile every lit material, so they wait until render scale is spent.
  // Off: every effect rung first and render scale at effects 3, as before.
  let dprEffects=3;const deferred=[];
  if(effects){
    // The benchmark may promote a tablet to desktop effects. Follow the
    // mounted profile so each rung actually changes the work being rendered.
    const phone = cinemaProfile().name?.startsWith('phone') ?? isMobileGraphicsClass();
    const options={preset:useFlyStore.getState().qualityPreset,tier:tier0,scale:dpr0,phone,scaleDemotes:!ladderOrderOn()};
    let previous=null;const levels=[];
    for(let i=0;i<=3;i++){
      const profile=resolveCinemaProfile({...options,effectLevel:i});
      if(profile!==previous)levels.push({i,cascades:profile.cascades});
      previous=profile;
    }
    if(ladderOrderOn()){
      // On mobile High, try one scale reduction before the gain guard can
      // reject two consecutive cloud-only changes in a clear sky.
      const earlyScale=phone && options.preset==='high' && tier0==='high';
      const stable=levels.filter(l=>l.cascades===levels[0].cascades && (!earlyScale || l.i<=1));
      for(const l of stable)rungs.push({dpr:dpr0,tier:tier0,effects:l.i});
      for(const l of levels)if(!stable.includes(l))deferred.push(l);
      dprEffects=stable[stable.length-1].i;
    }else for(const l of levels)rungs.push({dpr:dpr0,tier:tier0,effects:l.i});
  }
  const step = CANVAS.dprStep;
  // ROUND 22 (B SETTLE, plan §5.8) — THE dpr-1 DEGENERACY.
  //
  // On the overwhelmingly common devicePixelRatio-1 display, dpr0 resolves to
  // min(dprMax 1.5, 1) = 1 and CANVAS.dprMin is also 1, so the loop below runs
  // ZERO times and the ladder is [ {1, boot tier}, {1, medium}, {1, low} ]. The
  // governor's whole design — "cheap knob first, structural knob last" — is
  // therefore inoperative on exactly those machines: its FIRST step is a tier
  // step, which unmounts satellite layers, evicts city rings and rebuilds the
  // post chain. That structural step is the visible hitch a few seconds after
  // boot, on a machine whose only real problem was a transient.
  //
  // The fix extends the ladder BELOW native (render scale, not resolution:
  // r3f's setDpr resizes the drawing buffer and the browser upscales) at a
  // finer sub-native step, so at least two render-scale rungs stand between
  // the boot state and the first tier step. Flag off (or pinned) ⇒ the two
  // constants below are CANVAS.dprMin / CANVAS.dprStep and this function is
  // the R21 one line for line.
  const fix = LF.enabled ? LF : (settleOn() && SETTLE_CALM.ladderFix ? SETTLE_CALM.ladderFix : null);
  // R22 SANCTIONED (§5.8): CANVAS.dprMin 1 → 0.75, governor ladder only.
  const dprMin = fix ? Math.min(CANVAS.dprMin, fix.dprMin) : CANVAS.dprMin;
  for (let d = dpr0; d > dprMin + 1e-6; ) {
    if(!effects || Math.abs(d-dpr0)>1e-6)rungs.push({ dpr: +d.toFixed(4), tier: tier0,...(effects?{effects:dprEffects}:{}) });
    // Below native the rungs get finer: a 1× display would otherwise buy a
    // single 0.75 rung and be back to a tier step immediately.
    d -= fix && d <= 1 + 1e-6 ? fix.subStep : step;
  }
  if(!effects || Math.abs(dprMin-dpr0)>1e-6)rungs.push({ dpr: dprMin, tier: tier0,...(effects?{effects:dprEffects}:{}) });
  for(const l of deferred)rungs.push({ dpr: dprMin, tier: tier0, effects: l.i });
  const t0 = Math.max(0, TIERS.indexOf(tier0));
  for (let i = t0 - 1; i >= 0; i--) rungs.push({ dpr: dprMin, tier: TIERS[i],...(effects?{effects:3}:{}) });
  return rungs;
}

/**
 * SHIP PASS FRAME (FR-5) — the PACE_ADAPT view the governor needs, or null
 * with the flag off (then every line below that reads `pace` is skipped and
 * the controller is today's, line for line).
 *   refreshSnap  the snap list with 30, 48 and 50 (a 30 Hz page targets 30)
 *   lock         the cadence-lock detector config (lib/fly/pace-adapt.js)
 *   mode()       the frame-rate mode (lib/fly/frame-api.js)
 *   heavy()      a heavy profile: Match display governs to refresh / 2
 *   allowLock(g) where a mid-session 33.3 ms cadence may be read as a cap
 */
export function paceConfig(on = shipPassOn('PACE_ADAPT'), block = shipPassBlock('PACE_ADAPT')) {
  if (!on || !block) return null;
  return {
    refreshSnap: block.refreshSnap,
    lock: block.lock,
    mode: frameCadence,
    heavy: () => useFlyStore.getState().qualityPreset === 'ultra',
    matchDisplay: () => deviceFeature('MATCH_DISPLAY').allowed,
    allowLock: (g) => block.lockDesktop === true || deviceFeature('CADENCE_LOCK').allowed || frameCadence() === '30' || g.bootRefresh === 30,
  };
}

/** p95 of an ascending-sortable sample array (the FAST end of the fps spread). */
function p95(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))];
}

/**
 * The controller. Pure logic + two injected effectors (applyDpr / applyTier);
 * `now` is always passed in, so a test can drive it with a synthetic clock.
 */
export function createGovernor({ dpr0, tier0, applyDpr, applyTier, applyEffects=setCinemaEffectLevel,cfg = PERF_GOVERNOR, pace = paceConfig(), supersample = null, gain = null }) {
  const GAIN = gain && gain.enabled === true ? gain : null; // LADDER_GAIN
  // High should respond to a sustained 54 fps before it becomes a 50 fps
  // flight. Keep the slower structural-tier dwell, cap detection and latch.
  const high = useFlyStore.getState().qualityPreset === 'high' && cinemaOn();
  const downFrac = high && cfg === PERF_GOVERNOR ? 0.93 : cfg.downFrac;
  // Resolved ONCE per governor: the pin is set before mount and never moves
  // mid-session, and re-reading a global on every frame would be a cost for
  // nothing.
  const LF = resolveLadderFix();
  // SHIP PASS FRAME (FR-12, ULTRA_SUPERSAMPLE): a supersampled boot is the
  // ladder's TOP rung and the first one shed — above the native ladder,
  // ahead of every effect rung. Off (or not supersampled): today's ladder.
  const ss = supersample ?? ultraSupersampleScale();
  const ladder = ss && Math.abs(dpr0 - ss) < 1e-6 && ss > 1
    ? (() => {
        const native = buildLadder(1, tier0);
        return [{ ...native[0], dpr: ss }, ...native];
      })()
    : buildLadder(dpr0, tier0);
  const g = {
    ladder,
    idx: 0,
    ceilingIdx: 0, // latched ceiling: the ladder can never ascend above this
    latched: false,
    emaDt: 0,
    emaFps: 0,
    refresh: 0,
    targetFps: 60,
    dprSteps: 0,
    tierSteps: 0,
    // dwell / cooldown bookkeeping (all seconds on the useFrame clock)
    belowSince: null,
    aboveSince: null,
    cooldownUntil: 0,
    warpUntil: 0,
    graceUntil: null, // resolved once __flyBoot hits 100
    // rung index -> clock time it was last ascended THROUGH (left upward)
    ascendedAt: new Map(),
    samples: [],
    sampled: 0,
    overloadFrames: 0,
    overloadSeconds: 0,
    lastStepAt: -Infinity,
    // R24 A (LADDER_FIX): rolling long-frame accounting. Additive only — the
    // R21 state shape the stability gates read is untouched.
    lfTotal: 0,
    lfLong: 0,
    longFrac: 0,
    // SHIP PASS FRAME (FR-5): the cadence lock (30 | null) and the first
    // refresh estimate of the session. Inert with PACE_ADAPT off.
    locked: null,
    bootRefresh: 0,
    // LADDER_GAIN: the EMA the last automatic step down left behind, how many
    // such steps in a row bought nothing, and the floor a futile streak sets.
    gainPrev: null,
    gainFutile: 0,
    gainFloorUntil: 0,
    gainHold: 0,
    gainHolds: 0,
  };
  const refreshSnap = pace?.refreshSnap ?? cfg.refreshSnap;
  const lock = pace ? createCadenceLock(pace.lock) : null;

  const rung = () => g.ladder[g.idx];
  // CADENCE_TRUTH (flag): the one-shot boot estimate is ADVISORY below
  // capBelowHz. A launch busy enough to snap to 30 keeps the requested target
  // (60) until PaceClock corroborates an OS cap (cadenceTruthState().capHz).
  // Battery saver, a cadence lock, mobile and Match display still decide
  // through targetForRefresh exactly as before. Flag off: identity.
  const policyRefresh = (refresh) => {
    if (!cadenceTruthOn()) return refresh;
    const cfg = cadenceTruth();
    const cap = cadenceTruthState().capHz;
    if (!(refresh > 0)) return refresh;
    if (cap > 0) return Math.min(refresh, cap);
    return refresh >= (cfg.capBelowHz ?? 55) ? refresh : Math.max(refresh, cfg.requestedHz ?? 60);
  };
  const targetForRefresh = (estimate) => {
    const refresh = policyRefresh(estimate);
    // SHIP PASS FRAME (FR-5, FR-9): Battery saver, a cadence lock and Match
    // display decide the target; '60' with no lock falls through to today.
    if (pace) {
      const t = paceTarget({ mode: pace.mode(), refresh, locked: g.locked, mobile: !pace.matchDisplay(), heavy: pace.heavy() });
      if (t != null) return t;
    }
    // MobileFlightPump caps every style. A faster refresh estimate during
    // boot must not make Neon judge that deliberate 60 fps cap as overload.
    if(isMobileGraphicsClass())return Math.min(60,refresh);
    if(cinemaOn())return Math.min(cinemaProfile().targetFps,refresh);
    const cinematic = useFlyStore.getState().mapStyle === 'satellite' && satelliteVisualsOn();
    return !cinematic && LF.enabled && LF.nativeRefresh ? refresh : Math.min(60, refresh);
  };

  function apply(nextIdx, clock) {
    const from = g.ladder[g.idx];
    const to = g.ladder[nextIdx];
    if (!to) return false;
    const dprMoved = Math.abs(to.dpr - from.dpr) > 1e-6;
    const tierMoved = to.tier !== from.tier;
    if (nextIdx < g.idx) { g.gainPrev = null; g.gainFutile = 0; } // LADDER_GAIN: an ascent ends the streak
    g.idx = nextIdx;
    g.lastStepAt = clock;
    g.overloadFrames = 0;
    g.overloadSeconds = 0;
    if(to.effects!==from.effects)applyEffects(to.effects??0);
    if (dprMoved) {
      g.dprSteps++;
      applyDpr(to.dpr);
    }
    if (tierMoved) {
      g.tierSteps++;
      applyTier(to.tier);
    }
    g.cooldownUntil = clock + (tierMoved ? cfg.cooldownSecTier : cfg.cooldownSecDpr);
    g.belowSince = null;
    g.aboveSince = null;
    // A step changes the cost of the frame; the EMA must not carry the old
    // regime's verdict into the new rung's dwell window.
    g.emaDt = 0;
    g.lfTotal = 0;
    g.lfLong = 0;
    g.longFrac = 0;
    return dprMoved || tierMoved || to.effects!==from.effects;
  }

  /**
   * LADDER_GAIN: is the next automatic step down refused? The ladder sheds
   * GPU cost (render scale, effects, scene tier). When the frame is bound by
   * something else (main-thread streaming, a slow CPU), a step costs the look
   * and returns no frames, and the ladder used to walk to its last rung. Each
   * automatic step is judged, once its EMA has settled, against the EMA it
   * left: `steps` in a row under `minGain` and those rungs are given back and
   * held for `holdSec` (doubling to `holdMaxSec` each time it happens again).
   * A step that pays keeps the ladder exactly as it was.
   */
  function futile(clock) {
    if (!GAIN) return false;
    if (clock < g.gainFloorUntil) return true; // the floor holds
    if (g.gainPrev == null) return false; // no automatic step to judge
    if (clock - g.lastStepAt < GAIN.settleSec) return true; // the new rung's EMA has not settled
    g.gainFutile = g.emaFps / g.gainPrev - 1 < GAIN.minGain ? g.gainFutile + 1 : 0;
    if (g.gainFutile < GAIN.steps) return false;
    const back = Math.max(g.ceilingIdx, g.idx - g.gainFutile);
    g.gainHold = Math.min(GAIN.holdMaxSec, g.gainHold > 0 ? g.gainHold * 2 : GAIN.holdSec);
    g.gainFloorUntil = clock + g.gainHold;
    g.gainHolds++;
    g.gainPrev = null;
    g.gainFutile = 0;
    // Not recorded in ascendedAt: giving rungs back is not a recovery, so a
    // later real descent cannot latch on it.
    if (back < g.idx) apply(back, clock);
    return true;
  }

  /**
   * The last rungs spend the picture itself. First the Medium and Low effects
   * (no sun shadows, plain walls), then the scene tier (most buildings and
   * trees unload). On 2026-12-21 an Ultra flight over Manhattan (RTX 5080, GPU
   * shared) went through all of them in 54 s while still at 54-57 fps. On a
   * desktop they now wait for a frame rate that is really unplayable, held for
   * a while. Stutter alone never takes them.
   */
  function sceneryHeld(clock, next) {
    const from = rung(), to = g.ladder[next];
    const looks = (r) => r.effects == null || lookTierAllowed(resolveCinemaProfile({ preset: useFlyStore.getState().qualityPreset,
      tier: r.tier, scale: r.dpr, phone: false, scaleDemotes: !ladderOrderOn(), effectLevel: r.effects }), false);
    if (!GAIN?.sceneryFps || isMobileGraphicsClass() || (to.tier === from.tier && looks(to) === looks(from))) return false;
    // Frames too long to enter the average (over half a second each) are the clearest case of all.
    if (g.overloadSeconds >= GAIN.sceneryHoldSec) return false;
    if (!(g.emaFps > 0 && g.emaFps < GAIN.sceneryFps)) { g.scenerySince = null; return true; }
    if (g.scenerySince == null || clock - g.sceneryAt > 1) g.scenerySince = clock;
    g.sceneryAt = clock;
    return clock - g.scenerySince < GAIN.sceneryHoldSec;
  }

  function decline(clock) {
    const next = g.idx + 1;
    if (next >= g.ladder.length) return false;
    if (futile(clock)) return false;
    if (sceneryHeld(clock, next)) { g.gainPrev = null; return false; } // the last step has been judged
    const left = g.ascendedAt.get(next);
    if (left != null && clock - left <= cfg.latchWindowSec) {
      g.ceilingIdx = Math.max(g.ceilingIdx, next);
      g.latched = true;
    }
    if (GAIN) g.gainPrev = g.emaFps > 0 ? g.emaFps : null;
    return apply(next, clock);
  }

  /** Explicit step, used by __flyGov.force() and by the stability harnesses.
   *  Bypasses dwell, cooldown, the pin AND the latch ceiling on purpose — it
   *  is a test command, not a measurement, and it deliberately leaves the
   *  latch bookkeeping untouched so a forced down/up cycle cannot poison the
   *  session it is measuring. */
  g.force = (dir, clock = 0) => {
    const next = Math.min(g.ladder.length - 1, Math.max(0, g.idx + (dir < 0 ? 1 : -1)));
    if (next === g.idx) return false;
    return apply(next, clock);
  };

  g.setWarpGrace = (clock) => {
    g.overloadFrames = 0;
    g.overloadSeconds = 0;
    g.warpUntil = clock + cfg.warpGraceSec;
    g.belowSince = null;
    g.aboveSince = null;
    g.emaDt = 0;
    // This hook also runs for style changes. The display estimate survives a
    // transition, while its policy target follows the newly selected world.
    if (g.refresh > 0) {
      const target = targetForRefresh(g.refresh);
      if (target !== g.targetFps) {
        g.targetFps = target;
        g.lfTotal = 0;
        g.lfLong = 0;
        g.longFrac = 0;
      }
    }
  };

  /**
   * SHIP PASS FRAME (FR-5) — re-aim at the current target without stepping
   * (a cadence lock, a frame-rate mode change). The dwell and stutter windows
   * restart: the old target's verdict does not carry into the new one.
   */
  g.retarget = () => {
    if (!(g.refresh > 0)) return;
    const target = targetForRefresh(g.refresh);
    if (target === g.targetFps) return;
    g.targetFps = target;
    g.belowSince = null;
    g.aboveSince = null;
    g.emaDt = 0;
    g.lfTotal = 0;
    g.lfLong = 0;
    g.longFrac = 0;
  };

  /** SHIP PASS FRAME (FR-5) — measure the refresh again (visibilitychange). */
  g.reestimate = () => {
    if (!pace) return;
    g.refresh = 0;
    g.samples.length = 0;
    g.locked = null;
    lock?.reset();
    g.belowSince = null;
    g.aboveSince = null;
  };

  g.interruptPresentation = () => {
    g.belowSince = null;
    g.aboveSince = null;
    g.emaDt = 0;
    g.emaFps = 0;
    g.lfTotal = 0;
    g.lfLong = 0;
    g.longFrac = 0;
    g.overloadFrames = 0;
    g.overloadSeconds = 0;
    g.samples.length = 0;
    lock?.interrupt();
  };

  /** One frame. dt in seconds, clock = cumulative seconds since mount. */
  g.tick = (dt, clock, opts = {}) => {
    const { pinned = false, bootPct = 0 } = opts;

    // ---- grace windows -------------------------------------------------
    if (g.graceUntil == null) {
      if (bootPct >= 100) g.graceUntil = clock + cfg.bootGraceSec;
      return;
    }
    if (clock < g.graceUntil || clock < g.warpUntil) return;

    // Four or more consecutive slow frames are sustained overload, even when
    // each exceeds the ordinary outlier bound. Do not wait 90 frames at 2 fps
    // to discover that a phone needs relief. One isolated GC/tab-resume gap
    // cannot trip this path; pins, boot/warp grace and the latch still apply.
    if (Number.isFinite(dt) && dt > 1 / 24) {
      g.overloadFrames++;
      g.overloadSeconds += Math.min(dt, .5);
    } else {
      g.overloadFrames = 0;
      g.overloadSeconds = 0;
    }
    if (!pinned && g.overloadFrames >= 4 && g.overloadSeconds >= 1.2 && clock - g.lastStepAt >= 1.5) {
      if (decline(clock)) return;
    }

    // A stall (tab blur, GC monster, a synchronous tile finalize) is not a
    // hardware verdict. Drop the sample AND the dwell timers: sustained
    // slowness shows up as many mediocre frames, never as one enormous one.
    if (!(dt > 0) || dt > cfg.outlierDtSec) {
      g.belowSince = null;
      g.aboveSince = null;
      return;
    }

    // ---- R24 A (LADDER_FIX.longFrameFrac) — the stutter term -----------
    // Counted BEFORE the outlier drop above, which exists so one stall is not
    // a hardware verdict but also makes the controller blind to exactly the
    // thing users call "not smooth": a healthy MEAN with frequent 30-80 ms
    // frames (recon FL-13). A rolling FRACTION of frames longer than
    // longFrameK / targetFps is a stutter signal the EMA cannot carry, and
    // being a fraction over a window, one hitch can never trigger it.
    if (LF.enabled && LF.longFrameFrac > 0 && g.targetFps > 0 && dt > 0) {
      g.lfTotal++;
      if (dt > LF.longFrameK / g.targetFps) g.lfLong++;
      if (g.lfTotal >= LF.longFrameWindow) {
        g.longFrac = g.lfLong / g.lfTotal;
        g.lfTotal = 0;
        g.lfLong = 0;
      }
    }

    // ---- EMA of frame time --------------------------------------------
    const a = 1 - Math.exp(-dt / Math.max(0.05, cfg.emaTauSec));
    g.emaDt = g.emaDt > 0 ? g.emaDt + (dt - g.emaDt) * a : dt;
    g.emaFps = 1 / g.emaDt;

    // ---- one-shot refresh estimate -------------------------------------
    if (g.refresh === 0) {
      g.samples.push(1 / dt);
      if (g.samples.length >= cfg.refreshFrames) {
        const est = p95(g.samples);
        let best = refreshSnap[0];
        for (const s of refreshSnap) {
          if (Math.abs(s - est) < Math.abs(best - est)) best = s;
        }
        g.refresh = best;
        // R24 A (LADDER_FIX.nativeRefresh) — govern against the display's own
        // vblank. R21 capped the target at 60, so a 144 Hz monitor running at
        // ~100 fps never steps while presentation alternates 7/14 ms (FL-04).
        // The cinematic profile targets 60 fps even on high-refresh displays.
        // Preserve main's native-refresh policy for the other visual profiles.
        if (!g.bootRefresh) g.bootRefresh = best;
        if (cadenceTruthOn()) noteCadenceTruth({ govHz: best });
        const target = targetForRefresh(best);
        // SHIP PASS FRAME (FR-5): the stutter window counted these frames
        // against the provisional 60 fps target; under PACE_ADAPT a 30 Hz
        // page would carry 100% "long" frames into its first verdict.
        if (pace && target !== g.targetFps) {
          g.lfTotal = 0;
          g.lfLong = 0;
          g.longFrac = 0;
        }
        g.targetFps = target;
        g.samples.length = 0;
      }
      return; // never step while the target is still unknown
    }
    g.sampled++;

    // ---- SHIP PASS FRAME (FR-5): the cadence lock ------------------------
    // A browser cap that starts mid-session (Low Power Mode, Energy Saver)
    // re-aims the target at 30 instead of reading as overload. A lock never
    // releases because frames got SLOWER (lib/fly/pace-adapt.js), so an
    // overload under the cap still steps below.
    if (lock) {
      const was = g.locked;
      g.locked = lock.step(dt * 1000, opts.workMs, pace.allowLock(g));
      if (g.locked !== was) g.retarget();
    }

    if (pinned) return; // __flyGovPin === 'hold'
    if (clock < g.cooldownUntil) return;

    // ---- down ----------------------------------------------------------
    // R24 A (LADDER_FIX): a stuttering session steps down even when the mean
    // is fine.
    const r24Stutter =
      LF.enabled && LF.longFrameFrac > 0 && g.longFrac > LF.longFrameFrac;
    // SHIP PASS FRAME (FR-5): a capped cadence is forming — let the lock
    // window decide before reading it as overload (pace-adapt.js candidate).
    if (lock?.candidate && (g.emaFps < downFrac * g.targetFps || r24Stutter)) {
      g.belowSince = null;
      return;
    }
    if (g.emaFps < downFrac * g.targetFps || r24Stutter) {
      g.aboveSince = null;
      if (g.belowSince == null) g.belowSince = clock;
      if (clock - g.belowSince >= cfg.downHoldSec && g.idx < g.ladder.length - 1) {
        decline(clock);
      }
      return;
    }

    // ---- up ------------------------------------------------------------
    if (g.emaFps > cfg.upFrac * g.targetFps) {
      g.belowSince = null;
      if (g.aboveSince == null) g.aboveSince = clock;
      // Keep the session latch until an explicit preset/profile change builds
      // a new governor. Releasing it after two minutes recreated the same
      // expensive quality cycle during sustained flights.
      const next = g.idx - 1;
      if (next < g.ceilingIdx) return; // latched (or already at the top)
      const target = g.ladder[next];
      if (!target) return;
      const tierUp = target.tier !== rung().tier;
      const hold = tierUp ? cfg.upHoldSecTier : cfg.upHoldSecDpr;
      if (clock - g.aboveSince < hold) return;
      if (tierUp) {
        const ceil = TIERS.indexOf(autoTierCeiling());
        if (ceil >= 0 && TIERS.indexOf(target.tier) > ceil) return;
      }
      // Record that we are LEAVING g.idx upward, so a re-descent onto it
      // inside latchWindowSec latches.
      g.ascendedAt.set(g.idx, clock);
      apply(next, clock);
      return;
    }

    g.belowSince = null;
    g.aboveSince = null;
  };

  g.state = () => ({
    rung: g.idx,
    rungs: g.ladder.length,
    dpr: rung().dpr,
    tier: rung().tier,
    effects: rung().effects ?? 0,
    ceilingIdx: g.ceilingIdx,
    latched: g.latched,
    emaFps: +(g.emaFps || 0).toFixed(2),
    refresh: g.refresh,
    targetFps: g.targetFps,
    dprSteps: g.dprSteps,
    tierSteps: g.tierSteps,
    sampled: g.sampled,
    // R24 A (LADDER_FIX) — additive fields; nothing existing moved.
    longFrac: +(g.longFrac || 0).toFixed(3),
    subNativeRungs: g.ladder.filter((r) => r.dpr < CANVAS.dprMin - 1e-6).length,
    // SHIP PASS FRAME (FR-5) — additive; null with PACE_ADAPT off.
    cadenceLock: g.locked,
    paceAdapt: !!pace,
    // LADDER_GAIN — additive, absent with the rule off.
    ...(GAIN ? { gainHolds: g.gainHolds, gainFutile: g.gainFutile, gainFloorUntil: +g.gainFloorUntil.toFixed(1) } : null),
  });

  return g;
}

/**
 * The React shell. Mounted INSIDE <Canvas> by FlyCanvas when
 * PERF_GOVERNOR.enabled. useFrame priority -100: ahead of FlyScene's -50
 * flight step, so `dt` is the raw inter-frame delta of the frame that just
 * presented, and nothing this frame has yet had a chance to hide.
 *
 * Returns null — no JSX in this module on purpose, so it stays importable from
 * a plain .js file and from a node context (createGovernor is pure).
 */
export function PerfGovernor({ setDpr }) {
  const clockRef = useRef(0);
  const requestedPreset=useFlyStore(s=>s.qualityPreset);
  const visuals=useFlyStore(s=>s.visuals);
  const mapStyle=useFlyStore(s=>s.mapStyle);

  const gov = useMemo(() => {
    const pace = paceConfig();
    const g = createGovernor({
      pace,
      gain: resolveLadderGain(), // LADDER_GAIN: only the mounted governor
      dpr0: bootDpr(),
      tier0: useFlyStore.getState().qualityTier,
      // R24 A (STEP_SAFE) — park the value; the -99 rig applies the renderer
      // resize, the composer resize and the React setState in ONE tick inside
      // the frame that draws it (recon A3). Flag off: the R21 call, verbatim.
      applyDpr: (d) => (resolveStepSafe().enabled ? parkDpr(d) : setDpr(d)),
      applyTier: (t) => {
        const store = useFlyStore.getState();
        if (store.qualityTier !== t) store.setQualityTier(t);
      },
    });
    g.paceOn = !!pace;
    return g;
    // setDpr is a useState setter — stable for the life of the canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Explicit preset/profile/style changes reset the ladder; automatic tier steps do not.
  }, [setDpr,requestedPreset,visuals,mapStyle]);

  // Explicit user selection starts a fresh budget at the selected ceiling.
  // Automatic tier changes do not enter these dependencies or clear the latch.
  useEffect(()=>{
    setCinemaEffectLevel(0);
    parkDpr(bootDpr());
  },[gov]);

  // SHIP PASS FRAME (FR-5, FR-9): with PACE_ADAPT on, a frame-rate mode
  // change re-aims the target and a page coming back from hidden measures
  // its refresh again (a Low Power Mode toggle happens while it is hidden).
  useEffect(() => {
    if (!gov.paceOn || typeof document === 'undefined') return undefined;
    const unMode = subscribeFrameCadence(() => gov.retarget());
    const onVis = () => {
      if (!document.hidden) gov.reestimate();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      unMode();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [gov]);

  // CADENCE_TRUTH (flag): a corroborated or released OS cap (PaceClock writes
  // cadenceState().displayHz) re-aims the target the advisory estimate chose.
  useEffect(() => {
    if (!cadenceTruthOn()) return undefined;
    return subscribeCadence(() => gov.retarget());
  }, [gov]);

  // Warp + style-flip grace. Both are "the world is about to re-stream"
  // signals; neither is a statement about the hardware.
  useEffect(() => {
    const bump = () => gov.setWarpGrace(clockRef.current);
    const un1 = useFlyStore.subscribe((s) => s.warpEpoch, bump);
    const un2 = useFlyStore.subscribe((s) => s.mapStyle, bump);
    return () => {
      un1();
      un2();
    };
  }, [gov]);

  // The harness/dev contract. Published unconditionally: it is a handful of
  // property writes on a rare event, and the stability gates + both soaks read
  // these names verbatim.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.__flyGov = {
      force: (dir) => gov.force(dir, clockRef.current),
      state: () => gov.state(),
    };
    if (process.env.NODE_ENV === 'development') {
      // The controller is pure (createGovernor takes its clock and its two
      // effectors as arguments), so a harness can build a SYNTHETIC governor
      // and drive it with a fake clock to assert the ladder, the dwell, the
      // cooldown and the session latch deterministically — none of which can
      // be observed in real time, since the up-dwells alone are 8 s and 30 s.
      window.__flyGovFactory = createGovernor;
    }
    return () => {
      if (window.__flyGov) delete window.__flyGov;
      if (window.__flyGovFactory) delete window.__flyGovFactory;
    };
  }, [gov]);

  const statsRef = useRef(0);
  const drawSample = useRef({ main: null, frames: 0, interrupted: false });
  useFrame(({ gl }, delta) => {
    const sample = drawSample.current;
    // Demand-rendered hangar background frames are not a hardware FPS sample.
    // R25: any menu (title or hangar) — frames there are not a hardware sample.
    if (menuOpen(useFlyStore.getState()) || (typeof document !== 'undefined' && document.hidden)) {
      if (!sample.interrupted) gov.interruptPresentation();
      sample.main = null;
      sample.interrupted = true;
      return;
    }
    // Stamp the upcoming frame even when the previous one did not draw. Its
    // CPU sample belongs to the next completed frame, not the held picture.
    const workMs = gov.paceOn ? lastWorkMs() : undefined;
    if (gov.paceOn) markFrameStart();
    const main = gl?.__flyMainDraw;
    if (main?.enabled) {
      const advanced = sample.main === main && main.frames > sample.frames;
      sample.main = main;
      sample.frames = main.frames;
      if (!advanced) {
        // Initial/global/post shader waits can run the simulation at full RAF
        // cadence while retaining one old image. Local streaming still draws.
        if (!sample.interrupted) gov.interruptPresentation();
        sample.interrupted = true;
        return;
      }
    } else if (sample.main) {
      gov.interruptPresentation();
      sample.main = null;
      sample.interrupted = true;
    }
    // Resume with an interval entirely inside the new presentation run.
    if (sample.interrupted) {
      sample.interrupted = false;
      return;
    }
    clockRef.current += delta;
    const clock = clockRef.current;
    // SHIP PASS FRAME: holdGovernor() (lib/fly/frame-api.js) freezes stepping
    // both ways exactly like the harness pin; explicit force() still works.
    const pinned = (typeof window !== 'undefined' && window.__flyGovPin === 'hold') || governorHeld();
    const bootPct = (typeof window !== 'undefined' && window.__flyBoot?.pct) || 0;
    gov.tick(delta, clock, { pinned, bootPct, workMs });
    if (typeof window !== 'undefined' && clock - statsRef.current > 0.25) {
      statsRef.current = clock;
      const s = gov.state();
      (window.__flyStats ??= {}).governor = {
        dprSteps: s.dprSteps,
        tierSteps: s.tierSteps,
        latched: s.latched,
        emaFps: s.emaFps,
        refresh: s.refresh,
        rung: s.rung,
        rungs: s.rungs,
        dpr: s.dpr,
        tier: s.tier,
        pinned,
      };
      // SHIP PASS FRAME (FR-5, section 6): the cadence state the report,
      // FlyCanvas and frameSessionSummary read.
      noteCadence({ refresh: s.refresh || null, locked: s.cadenceLock ?? null, targetFps: s.targetFps, rung: s.rung, latched: s.latched });
    }
  }, -100);

  return null;
}
