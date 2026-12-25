'use client';
/* eslint-disable react-hooks/immutability -- the flight runtime is the imperative simulation bus; the audio instances are published on it, never React state. */

import { useEffect, useRef } from 'react';
import { FlyAudio } from '@/lib/fly/audio-engine';
import { AVIATION_MOTION_ON } from '@/lib/fly/launch-pass';
import { FINISH_FLIGHT_ON } from '@/lib/fly/finish-line';
import { FlightAudio } from '@/lib/fly/finish/flight/audio/flight-audio';
import { haptic } from '@/lib/fly/input-controller';
import { ImmersiveAudio } from '@/lib/fly/immersive-audio';
import { AirportAudio } from '@/lib/fly/airport-audio';
import { immersiveOn } from '@/lib/fly/immersive';
import { AUDIO } from '@/lib/fly/fly-constants';
import { resolveAircraft } from '@/lib/fly/player-aircraft';
import { mercatorScale } from '@/lib/fly/coords';
import { useFlyStore } from '@/stores/fly-store';
import { gameplayLive, lockBlipWanted, quietBed, wakeBed } from '@/lib/fly/front-door';

/** Keep every master-mute edge under the same sound/pause/visibility policy. */
export function connectFlyAudioMute(audio, store, visibility) {
  const view = visibility.defaultView;
  let focused = visibility.hasFocus?.() ?? true;
  const sync = () => {
    const state = store.getState();
    const silent = !state.soundOn || visibility.hidden || !focused;
    audio.setMuted(silent || state.phase === 'paused', silent);
  };
  const focus = () => { focused = true; sync(); };
  const blur = () => { focused = false; sync(); };
  sync();
  const offSound = store.subscribe((s) => s.soundOn, sync);
  const offPhase = store.subscribe((s) => s.phase, sync);
  visibility.addEventListener('visibilitychange', sync);
  view?.addEventListener('focus', focus);
  view?.addEventListener('blur', blur);
  return { sync, dispose() {
    offSound(); offPhase();
    visibility.removeEventListener('visibilitychange', sync);
    view?.removeEventListener('focus', focus);
    view?.removeEventListener('blur', blur);
  } };
}

/**
 * Owns the FlyAudio instance for a Fly-mode session: resumes on the first
 * user gesture, chases the continuous wind/engine bed from runtime.flight,
 * and fires one-shots on store transitions (lock acquired, warp). The
 * instance is also published on runtime.audio for ad-hoc UI clicks.
 *
 * Round 17: the aircraft's voice is installed on mount and on every hangar
 * pick — a DISCRETE store subscription, exactly like the sound toggle beside
 * it. The fighter's profile is the identity profile, so the default session
 * runs the round-16 DSP graph unchanged.
 */
export function useFlyAudio(runtime) {
  const audioRef = useRef(null);

  useEffect(() => {
    const audio = FINISH_FLIGHT_ON ? new FlightAudio() : new FlyAudio();
    const immersion = new ImmersiveAudio(audio);
    // The observation lounge soundscape (room tone, PA chime, distant
    // aircraft through the glass). Published so the lounge runtime can play
    // its interface cues (select, binoculars) through the same graph.
    const airports = new AirportAudio(audio);
    audioRef.current = audio;
    runtime.audio = audio;
    runtime.airportAudio = airports;
    const mute = connectFlyAudioMute(audio, useFlyStore, document);
    const applyAircraft = (id) => {
      const ac = resolveAircraft(id);
      audio.setProfile(ac.audio, ac.cfg.speeds);
      // R25 A: a 'prop' pick in the hangar builds its tremolo at full depth —
      // silence it before it sounds (constant-true gameplayLive with the flag
      // off: never taken).
      if (!gameplayLive(useFlyStore.getState())) quietBed(audio, true);
    };
    applyAircraft(useFlyStore.getState().aircraftId);

    // R25 A: the first click builds the graph (a 'prop' LFO at full depth);
    // on the title it is silenced in the same task, before it can sound.
    let builtCtx = null;
    const gesture = () => {
      audio.resume();
      if (audio.ctx && audio.ctx !== builtCtx) {
        builtCtx = audio.ctx;
        if (!gameplayLive(useFlyStore.getState())) quietBed(audio, true);
      }
    };
    window.addEventListener('pointerdown', gesture);
    window.addEventListener('keydown', gesture);

    let lastFocus = 0;
    const menuCue = e => {
      const button = e.target.closest?.('button, [role="tab"], input, select');
      if (!button || button.disabled || button.contains(e.relatedTarget)) return;
      const title = button.closest('[data-overlay="title"]');
      const test = button.dataset.testid ?? '';
      if (e.type !== 'click') {
        const now = performance.now();
        if (now - lastFocus > 65 && !title) audio.uiFocus();
        lastFocus = now;
      } else {
        haptic('confirm');
        if (title && (test === 'title-continue' || test === 'title-fly-here')) audio.passTear();
        else if (/back|close|cancel/.test(test)) audio.uiBack();
        else if (button.matches('[role="tab"]')) audio.uiTab();
        else if (button.matches('input,select,[aria-pressed],[role="switch"]')) audio.uiToggle();
        else if (!title) audio.uiConfirm();
      }
    };
    let lastFlap = -Infinity;
    const flap = () => {
      const now = performance.now();
      if (now - lastFlap > 110) audio.flapTick();
      lastFlap = now;
    };
    if (AVIATION_MOTION_ON) window.addEventListener('skyloom:flap',flap);
    const menuEvents = ['focusin','pointerover','click'];
    if (AVIATION_MOTION_ON) for (const type of menuEvents) document.addEventListener(type,menuCue,true);
    let boosting = false, eventId = 0;
    let bedQuiet = false; // R25 A: wakeBed on the quiet -> flight edge only
    const id = setInterval(() => {
      const f = runtime.flight;
      if (!f) return;
      const state=useFlyStore.getState();
      // R25 A (FRONT DOOR): the engine/wind bed is silent while not actually
      // flying (the title's frozen flight and the hangar) — one-shots and UI
      // sounds still play. gameplayLive() is constant true with the flag off,
      // so this is today's call sequence exactly.
      const live=gameplayLive(state);
      if (AVIATION_MOTION_ON && live) {
        if (!boosting && f.boosting) haptic('boost');
        boosting = !!f.boosting;
        for (const event of runtime.operations?.events ?? []) {
          if (event.id <= eventId) continue;
          eventId = event.id;
          if (event.type === 'touchdown') haptic('touchdown');
        }
      }
      const eye = runtime.camera?.position, anchor = runtime.origin?.anchor;
      const k = mercatorScale(f.latDeg);
      const distance = eye && anchor ? Math.hypot((eye.x + anchor.x - f.pos.x) / k,
        eye.y - f.pos.y, (eye.z + anchor.z - f.pos.z) / k) : 40;
      if (live) {
        if (bedQuiet) {
          wakeBed(audio);
          bedQuiet = false;
        }
        const chase = state.cameraMode === 'chase' && !runtime.operations?.profile;
        const reference = chase ? runtime.chaseRig?.referenceDistanceM : 0;
        const perspective = distance * (reference > 60 ? 60 / reference : 1);
        audio.update(f.speed, !runtime.operations?.lowSpeed && f.boosting, runtime.operations,
          runtime.input?.pilotLook === true, perspective, f.enginePower, f.dynamics, f.engineSpool, f,
          runtime.immersiveClouds?.inside ?? 0);
      } else {
        quietBed(audio);
        bedQuiet = true;
        if (!audio.ctx && runtime.arrivals?.missing(null).length === 0) audio.prepare?.(); // the title stands, and nobody has clicked yet
      }
      const active=state.mapStyle==='satellite'&&immersiveOn('audio');
      // Pause gates the shared master, including field recordings and one-shots.
      mute.sync();
      immersion.update(runtime,state,active&&live,distance);
      airports.update(runtime,state);
    }, 1000 / AUDIO.updateHz);

    const unsubs = [
      useFlyStore.subscribe((s) => s.aircraftId, applyAircraft),
      useFlyStore.subscribe(
        (s) => s.lockedHex,
        (hex, prev) => {
          // R25 A: acquisitions on the title / in the hangar are silent.
          if (lockBlipWanted(hex, prev, useFlyStore.getState())) audio.lockBlip();
        }
      ),
      useFlyStore.subscribe(
        (s) => s.warpEpoch,
        (epoch) => {
          // GATE TO GATE: a same-airport cut ('airport') is a camera move, not a warp.
          if (epoch > 0 && useFlyStore.getState().warpKind !== 'airport') audio.warpSweep();
        }
      ),
      useFlyStore.subscribe(
        (s) => s.inspectHex,
        (hex) => {
          if (hex) audio.cardFanfare();
        }
      ),
    ];

    return () => {
      clearInterval(id);
      mute.dispose();
      window.removeEventListener('skyloom:flap',flap);
      if (AVIATION_MOTION_ON) for (const type of menuEvents) document.removeEventListener(type,menuCue,true);
      window.removeEventListener('pointerdown', gesture);
      window.removeEventListener('keydown', gesture);
      for (const unsub of unsubs) unsub();
      runtime.audio = null;
      immersion.dispose();
      airports.dispose();
      if (runtime.airportAudio === airports) delete runtime.airportAudio;
      delete runtime.immersiveAudio;
      audio.dispose();
    };
  }, [runtime]);
}
