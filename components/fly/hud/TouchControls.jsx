'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Aperture, ChevronsUp, Menu, Pause, Plane, X } from 'lucide-react';
import { Zone } from '@/components/fly/LayoutRoot';
import { HANGAR, FLIGHT_FEEL } from '@/lib/fly/fly-constants';
import { pinned } from '@/lib/fly/fly-pins';
import { readReducedMotion } from '@/lib/fly/immersive';
import { useOverlayBack, anyOverlayOpen } from '@/hooks/use-overlay-back';
import { dismissTouchInfo, readTouchSurface, setTouchSurface, useTouchSurface } from '@/hooks/use-touch-actions';
import { useFlyStore } from '@/stores/fly-store';
import { hasPilotSeat, pilotSeatSelected } from '@/lib/fly/pilot-seat';
import { resolveAircraft } from '@/lib/fly/player-aircraft';
import { useEncounterStore } from '@/stores/encounter-store';
import { TouchActionPanel, TouchPower } from './TouchActionPanel';

function Recover({ runtime, touch }) {
  const [cue, setCue] = useState('');
  useEffect(() => {
    const timer = setInterval(() => {
      const d = runtime.flight?.dynamics;
      setCue(d?.stalled ? 'Stall · ease off' : d?.buffet > .42 ? 'Low speed' : d?.recovering ? 'Levelling' : '');
    }, 120);
    return () => clearInterval(timer);
  }, [runtime]);
  return <button type="button" className="flight-recover" data-testid="flight-recover"
    aria-keyshortcuts="X" onPointerDown={e => e.stopPropagation()}
    onClick={e => { runtime.input?.press('x'); e.currentTarget.blur(); }}>
    Recover{!touch && <kbd>X</kbd>}
    {cue && <span role="status">{cue}</span>}
  </button>;
}

function canRecover(s) {
  return s.fighterControls && s.screen === 'flight' && !anyOverlayOpen(s);
}

export function DesktopRecover({ runtime }) {
  const available = useFlyStore(canRecover);
  return available ? <Recover runtime={runtime} /> : null;
}

const KNOB_TRAVEL = 52;
const hasTouchSurface = () => readTouchSurface() !== null;

function stampPress(key) {
  if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
    (window.__flyStats ??= {}).touchPress = { key, at: Date.now() };
  }
}

/** One finger owns the stick; a second thumb on Boost cannot steal its drag. */
function Thumbstick({ runtime, lookMode, rollMode, reducedMotion }) {
  const base = useRef(null);
  const pointer = useRef(null);
  const last = useRef({ x: 0, y: 0 });
  const knob = useRef(null);
  const bounds = useRef(null);
  const apply = (event) => {
    const rect = bounds.current;
    if (!rect?.width) return;
    let x = event.clientX - rect.left - rect.width / 2;
    let y = event.clientY - rect.top - rect.height / 2;
    const travel = Math.min(KNOB_TRAVEL, rect.width * 0.34);
    const distance = Math.hypot(x, y);
    if (distance > travel) { x *= travel / distance; y *= travel / distance; }
    knob.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (lookMode) {
      runtime.input?.addLook((event.clientX - last.current.x) / window.innerWidth,
        (event.clientY - last.current.y) / window.innerHeight);
      last.current.x = event.clientX;
      last.current.y = event.clientY;
    } else {
      const ops = runtime.operations;
      runtime.input?.setTouchSteer(x / travel, y / travel, rollMode && (!ops?.lowSpeed || ops.automaticApproach));
    }
  };
  const release = (event) => {
    event.stopPropagation();
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    runtime.input?.clearTouchSteer();
    bounds.current = null;
    knob.current.style.transition = reducedMotion ? 'none' : 'transform 160ms ease-out';
    knob.current.style.transform = '';
    try { base.current?.releasePointerCapture(event.pointerId); } catch { /* synthetic pointer */ }
  };
  useEffect(() => () => runtime.input?.clearTouchSteer(), [runtime]);
  return (
    <div ref={base} data-testid="touch-joystick" aria-label={lookMode ? 'Camera look joystick' : rollMode ? 'Roll and pitch joystick' : 'Flight joystick'}
      className="flight-thumbstick pointer-events-auto relative grid place-items-center rounded-full"
      data-look={lookMode ? '' : undefined}
      style={{ touchAction: 'none' }}
      onPointerDown={(event) => {
        event.preventDefault(); event.stopPropagation();
        if (pointer.current !== null) return;
        pointer.current = event.pointerId;
        // Measure once per gesture. The input controller and the knob can
        // follow high-frequency pointer events without a React commit.
        bounds.current = base.current.getBoundingClientRect();
        knob.current.style.transition = 'none';
        last.current = { x: event.clientX, y: event.clientY };
        try { base.current?.setPointerCapture(event.pointerId); } catch { /* synthetic pointer */ }
        apply(event);
      }}
      onPointerMove={(event) => { event.stopPropagation(); if (pointer.current === event.pointerId) apply(event); }}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onContextMenu={(event) => event.preventDefault()}>
      <span aria-hidden="true">{lookMode ? 'Look' : rollMode ? 'Roll' : <ChevronsUp size={17} />}</span>
      <div ref={knob} className="flight-knob" />
    </div>
  );
}

/**
 * The quick controls and the expanded panel share the same input path.
 * The runway deck owns power whenever a departure or arrival is active.
 */
export function TouchControls({ runtime }) {
  const covered = useFlyStore(anyOverlayOpen);
  const speedPreset = useFlyStore((s) => s.speedPreset);
  const lockedHex = useFlyStore((s) => s.lockedHex);
  const infoCardHex = useFlyStore((s) => s.infoCardHex);
  const lockState = useFlyStore((s) => s.lockState);
  const cameraMode = useFlyStore((s) => s.cameraMode);
  const seatAvailable = useFlyStore(hasPilotSeat);
  const pilotSelected = useFlyStore(pilotSeatSelected);
  const freeFlight = useFlyStore(s => s.flightMode === 'free');
  const surface = useTouchSurface();
  const [lookMode, setLookMode] = useState(false);
  const aircraftId = useFlyStore(s => s.aircraftId);
  const recover = useFlyStore(canRecover);
  const canRoll = recover || (freeFlight && resolveAircraft(aircraftId).cfg.rollControl &&
    !pinned(FLIGHT_FEEL, '__flyFlightFeelOverride').enabled);
  const [rollAircraft, setRollAircraft] = useState(null);
  const rollMode = canRoll && rollAircraft === aircraftId;
  const [inputEpoch, setInputEpoch] = useState(0);
  const fab = useRef(null);
  const previous = useRef({ covered, surface });
  const reducedMotion = readReducedMotion();

  const neutralize = useCallback(() => {
    runtime.input?.setBoost(false);
    runtime.input?.clearTouchSteer();
    runtime.input?.setLookActive(false);
    setLookMode(false);
    setInputEpoch((value) => value + 1);
  }, [runtime]);
  const close = useCallback(() => {
    neutralize();
    setTouchSurface(null);
  }, [neutralize]);
  useOverlayBack(true, !!surface, close, hasTouchSurface);

  useEffect(() => {
    runtime.input?.setLookActive(lookMode && !covered);
  }, [lookMode, covered, runtime]);

  useEffect(() => {
    const last = previous.current;
    previous.current = { covered, surface };
    if (covered && (!last.covered || surface)) close();
    if (!covered && (last.covered || (last.surface && !surface))) {
      // Modal focus restoration may target a button that the panel unmounted.
      // Restore to the persistent disclosure after the overlay has unwound.
      const frame = requestAnimationFrame(() => fab.current?.focus({ preventScroll: true }));
      return () => cancelAnimationFrame(frame);
    }
  }, [covered, surface, close]);

  useEffect(() => {
    const visibility = () => { if (document.hidden) close(); };
    window.addEventListener('blur', close);
    window.addEventListener('orientationchange', neutralize);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('blur', close);
      window.removeEventListener('orientationchange', neutralize);
      document.removeEventListener('visibilitychange', visibility);
      runtime.input?.setBoost(false);
      runtime.input?.clearTouchSteer();
      runtime.input?.setLookActive(false);
      setTouchSurface(null);
    };
  }, [close, neutralize, runtime]);

  useEffect(() => {
    if (!surface || covered) return undefined;
    const outside = (event) => {
      // Both thumbs can fly while the panel is open. No backdrop intercepts
      // the world, and touching the joystick never dismisses held controls.
      if (event.target instanceof Element && event.target.closest(
        '[data-touch-surface], [data-testid="touch-fab"], [data-testid="touch-joystick"]')) return;
      close();
    };
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault(); event.stopImmediatePropagation(); close();
    };
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', escape, true);
    };
  }, [surface, covered, close]);

  if (covered) return null;
  const press = (key) => { runtime.input?.press(key); stampPress(key); };
  const navigate = (action) => { close(); action(); };
  const locked = !!lockedHex && lockState !== 'none';
  const chasing = lockState === 'intercepting' || lockState === 'formation';
  const actions = {
    close,
    roll: () => navigate(() => setRollAircraft(rollMode ? null : aircraftId)),
    look: () => {
      runtime.input?.clearTouchSteer();
      setInputEpoch((value) => value + 1);
      setLookMode(!lookMode);
    },
    atlas: () => navigate(() => useFlyStore.getState().setAtlasOpen(true)),
    logbook: () => navigate(() => useFlyStore.getState().setLogbookOpen(true)),
    hangar: () => navigate(() => useFlyStore.getState().setHangarOpen(true)),
    contracts: () => { neutralize(); setTouchSurface('contracts'); },
    nearby: () => navigate(() => { if (!useEncounterStore.getState().nearbyOpen) runtime.encounters?.nearby(); }),
    photo: () => navigate(() => press('p')),
    seat: () => navigate(() => press('4')),
    pause: () => navigate(() => useFlyStore.getState().setPhase('paused')),
    inspect: () => navigate(() => { useFlyStore.getState().setInspectHex(lockedHex); stampPress('t'); }),
    dismiss: dismissTouchInfo,
    intercept: () => { press('f'); },
    cinema: () => { press('c'); },
  };
  return (
    <>
      <Zone name="controls-left" className="flight-stick-zone" style={{ left: 'calc(var(--touch-safe-left) + 12px)', bottom: 'var(--floor)' }}>
        <Thumbstick key={inputEpoch} runtime={runtime} lookMode={lookMode} rollMode={rollMode} reducedMotion={reducedMotion} />
      </Zone>
      {!surface && freeFlight && (
        <div className="flight-shortcuts" onPointerDown={event => event.stopPropagation()}>
          <button type="button" data-testid="quick-pause" aria-label="Pause flight" onClick={actions.pause}><Pause size={19} fill="currentColor" /></button>
        </div>
      )}
      {!surface && canRoll && (
        <div className="flight-shortcuts flight-aerobatics" onPointerDown={event => event.stopPropagation()}>
          {recover && <Recover runtime={runtime} touch />}
          <button type="button" className="flight-roll-mode" aria-pressed={rollMode}
            aria-label="Roll stick" onClick={actions.roll}>{rollMode ? 'Roll' : 'Steer'}</button>
        </div>
      )}
      {!surface && freeFlight && (
        <div className="flight-power" onPointerDown={event => event.stopPropagation()}>
          {seatAvailable && <button type="button" data-testid="quick-seat" aria-label={pilotSelected ? 'Outside view' : 'Cockpit view'} onClick={actions.seat}>
            {pilotSelected ? <Plane size={20} /> : <Aperture size={20} />}
          </button>}
          <TouchPower runtime={runtime} speedPreset={speedPreset} />
        </div>
      )}
      <Zone name="controls-right" className="flight-menu-zone" style={{ right: 'calc(var(--touch-safe-right) + 12px)', bottom: 'auto' }}>
        <button ref={fab} type="button" data-testid="touch-fab" className="hud-glass touch-actions-fab"
          aria-expanded={!!surface} aria-controls={surface === 'contracts' ? 'touch-contracts-panel' : 'touch-actions-panel'}
          aria-label={surface ? 'Close flight actions' : 'Open flight actions'}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => { event.stopPropagation(); if (surface) close(); else setTouchSurface('actions'); }}>
          {surface ? <X aria-hidden="true" size={22} /> : <Menu aria-hidden="true" size={22} />}
          <span>{surface ? 'Close' : 'Actions'}</span>
        </button>
      </Zone>
      {surface === 'actions' && <TouchActionPanel runtime={runtime} speedPreset={speedPreset}
        actions={actions} lookMode={lookMode} canRoll={canRoll} rollMode={rollMode} locked={locked} chasing={chasing} seatAvailable={seatAvailable} pilotSelected={pilotSelected}
        cinema={cameraMode === 'cinema'} hangar={HANGAR.enabled} canHideInfo={!!infoCardHex} reducedMotion={reducedMotion} />}
    </>
  );
}
