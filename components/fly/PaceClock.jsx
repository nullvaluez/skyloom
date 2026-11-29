'use client';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useFrame } from '@react-three/fiber';
import { cadenceVerdict, capIsCorroborated, createObservedCadence, estimateDisplayHz, lastWorkMs, markFrameEnd } from '@/lib/fly/pace-adapt';
import { cadenceState, cadenceTruthState, frameCadence, governorHolds, noteCadence, noteCadenceTruth, setFrameCadence, subscribeFrameCadence } from '@/lib/fly/frame-api';
import { setCinemaEffectFloor } from '@/lib/fly/cinema-policy';
import { deviceFeature } from '@/lib/fly/device-policy';
import { shipPassBlock } from '@/lib/fly/ship-pass';
import { cadenceTruth, cadenceTruthOn } from '@/lib/fly/cadence-truth';
import { useFlyStore } from '@/stores/fly-store';

/**
 * SHIP PASS FRAME (FR-5, FR-9; PACE_ADAPT) — mounted by FlyCanvas only with
 * the flag on. Renders nothing and draws nothing.
 *  - stamps the END of each frame's work after the composer (priority 1000),
 *    for the governor's cadence-lock detector;
 *  - probes the display's rAF rate at mount and whenever the page comes back
 *    from hidden (lib/fly/pace-adapt.js estimateDisplayHz) and publishes it as
 *    cadenceState().displayHz, which FlyCanvas's presentation cadence reads;
 *  - applies Battery saver's phone-lean floor where deviceFeature('BATTERY_SAVER')
 *    allows it (touch devices), and mirrors the mode into the store.
 *
 * CADENCE_TRUTH (flag): the probe is ADVISORY. A reading at or above
 * capBelowHz publishes as before; a lower reading is held back until the
 * observed cadence of completed world draws (priority-1000 stamps, a rolling
 * window) corroborates it for corroborateWindows windows. The verdict
 * (requested / inForce / reason / observedHz) lives in frame-api
 * cadenceTruthState(). Flag off: the probe publishes verbatim, as today.
 */
export function PaceClock() {
  const mode = useSyncExternalStore(subscribeFrameCadence, frameCadence, () => '60');
  const truthRef = useRef(null);
  useFrame(({ gl }) => {
    markFrameEnd();
    if (truthRef.current) {
      const state = useFlyStore.getState();
      const viewingWorld = state.screen === 'flight' || Boolean(state.airportWatch);
      truthRef.current.frame(performance.now(), gl.__flyMainDraw, viewingWorld && state.phase !== 'paused' && !document.hidden);
    }
  }, 1000);

  // The owner's console and the harnesses: window.__flyFrame (PACE_ADAPT on only).
  useEffect(() => {
    window.__flyFrame = cadenceTruthOn()
      ? { setFrameCadence, frameCadence, cadenceState, governorHolds, cadenceTruthState }
      : { setFrameCadence, frameCadence, cadenceState, governorHolds };
    return () => {
      delete window.__flyFrame;
    };
  }, []);

  useEffect(() => {
    const block = shipPassBlock('PACE_ADAPT') ?? {};
    let live = true;
    const tcfg = cadenceTruthOn() ? cadenceTruth() : null;
    if (tcfg) truthRef.current = createTruth(tcfg);
    const probe = () => {
      truthRef.current?.reset();
      estimateDisplayHz(block.refreshSnap ?? [30, 48, 50, 60, 90, 120, 144], block.displayProbeMs ?? 1000).then((hz) => {
        if (!live || !hz) return;
        if (truthRef.current) truthRef.current.probed(hz);
        else noteCadence({ displayHz: hz });
      });
    };
    probe();
    const onVis = () => {
      if (!document.hidden) probe();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      live = false;
      truthRef.current = null;
      if (tcfg) noteCadenceTruth({ enabled: false });
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  useEffect(() => {
    // The store mirrors the persisted mode (fly-store FRAME fields).
    useFlyStore.getState().setFrameRateMode?.(mode);
    const saver = deviceFeature('BATTERY_SAVER');
    setCinemaEffectFloor(mode === '30' && saver.allowed ? saver.budget.effectFloor ?? shipPassBlock('PACE_ADAPT')?.batterySaverEffects ?? 3 : 0);
    return () => setCinemaEffectFloor(0);
  }, [mode]);

  return null;
}

/** CADENCE_TRUTH controller: the advisory probe plus the observed corroboration. */
function createTruth(cfg) {
  const n = cfg.observeFrames ?? 120;
  const below = cfg.capBelowHz ?? 55;
  const tol = cfg.tolHz ?? 4;
  const windows = cfg.corroborateWindows ?? 2;
  const lift = cfg.liftHz ?? 8;
  const requested = cfg.requestedHz ?? 60;
  const obs = createObservedCadence(n);
  let agree = 0;
  let since = 0;
  let lastFrame = 0, quietFrames = 0, steadyFrames = 0;
  let lastOwner = null, lastDraw = 0;
  const verdict = () => {
    const s = cadenceTruthState();
    noteCadenceTruth(cadenceVerdict({ mode: frameCadence(), requested, probeHz: s.probeHz, capHz: s.capHz, policy: s.policy, presentFps: s.presentFps, capBelowHz: below }));
  };
  const evaluate = () => {
    const s = cadenceTruthState();
    const observedHz = obs.hz();
    let capHz = s.capHz;
    if (observedHz != null) {
      if (capHz == null && s.probeHz > 0 && s.probeHz < below) {
        // A 30 presentation pump (Battery saver) would corroborate anything at 30.
        const pumped = frameCadence() === '30' || (s.presentFps > 0 && s.presentFps <= s.probeHz + tol);
        const confirmed = capIsCorroborated(s.probeHz, s.govHz, cadenceState().locked, observedHz, pumped, quietFrames / n, steadyFrames / n, tol);
        agree = confirmed ? agree + 1 : 0;
        if (agree >= windows) {
          capHz = s.probeHz;
          noteCadenceTruth({ capHz });
          noteCadence({ displayHz: capHz });
        }
      } else if (capHz != null && observedHz > capHz + lift) {
        capHz = null;
        agree = 0;
        noteCadenceTruth({ capHz: null });
        noteCadence({ displayHz: null });
      }
    }
    noteCadenceTruth({ observedHz: observedHz == null ? null : Math.round(observedHz * 10) / 10, capHz });
    verdict();
  };
  noteCadenceTruth({ enabled: true, requested, inForce: requested, reason: 'probe-pending', observedHz: null, probeHz: null, capHz: null });
  verdict();
  return {
    frame(now, presented, active) {
      // The composer can hold a picture during shader preflight while R3F
      // still runs the simulation. A held frame adds no completed draw. Its
      // elapsed time stays in the interval leading to the next real image.
      if (!active || !presented?.enabled) {
        if (lastOwner) this.reset();
        return;
      }
      if (lastOwner !== presented || presented.frames < lastDraw) {
        this.reset();
        lastOwner = presented;
      }
      if (!(presented.frames > lastDraw)) return;
      lastDraw = presented.frames;
      obs.push(now);
      const probeHz = cadenceTruthState().probeHz;
      if (lastFrame && probeHz > 0 && probeHz < below) {
        const interval = now - lastFrame, expected = 1000 / probeHz, work = lastWorkMs();
        if (Number.isFinite(work) && work <= expected * 0.45) quietFrames++;
        if (Math.abs(interval - expected) <= 2) steadyFrames++;
      }
      lastFrame = now;
      if (++since >= n) {
        since = 0;
        evaluate();
        quietFrames = 0; steadyFrames = 0;
      }
    },
    probed(hz) {
      noteCadenceTruth({ probeHz: hz });
      if (hz >= below) {
        // Never a lowering: publish as today, and a higher reading ends any cap.
        noteCadenceTruth({ capHz: null });
        agree = 0;
        noteCadence({ displayHz: hz });
      }
      verdict();
    },
    reset() {
      obs.reset();
      agree = 0;
      since = 0;
      lastFrame = 0; quietFrames = 0; steadyFrames = 0;
      lastOwner = null; lastDraw = 0;
    },
  };
}
