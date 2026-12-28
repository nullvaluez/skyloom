import { useFlyStore } from '../../../../stores/fly-store';
import { gameplayLive } from '../../front-door.js';
import { keyboardTarget, reservedKeyEvent } from '../../keyboard-target.js';
import { pilotSeatSelected } from '../../pilot-seat.js';
import { FINISH_FOOT_CFG } from '../../finish-line.js';
import { createRefusal } from './exit/refusal.js';

/**
 * The door of the aircraft: all of FINISH_FOOT that is loaded with the game. It sets runtime.foot, listens for the one key (J in the air, E beside a
 * runway) and loads the rest (service.js) when the pilot has flown for a while, or at the first press.
 */
const FLOWN = 12; // s of flight after which the rest is fetched, so that the first J answers at once
const HELD = 0.5; // s of B on a pad
const FLIES = new Set(['free', 'auto', 'ops']); // who moves the aircraft: not a film, a rewind or a stage

export function createDoor({ runtime, opened }) {
  let service = null, loading = null, flown = 0, held = 0, gone = false;
  const free = () => {
    const s = useFlyStore.getState();
    return gameplayLive(s) && s.phase !== 'paused' && s.cameraMode !== 'photo' && !s.inspectHex && !s.atlasOpen && !s.logbookOpen && !s.hangarOpen && !s.settingsOpen && !s.creditsOpen && !s.adventureOpen
      && !runtime.simHold?.any() && !runtime.worldLoading && !(runtime.arrival?.veil > 0) && !runtime.stage?.mode && !runtime.titleCam?.active && !runtime.airportWatch?.active
      && FLIES.has(runtime.flightState?.mode) && (runtime.replay?.state ?? 'off') === 'off' && runtime.operations?.phase !== 'crashed';
  };
  /** Why J does not go although somebody flies and looks at his flight: two short lines for foot.refuses, or null where the keys are not meant for the aircraft (a menu, a map, a pause). */
  const not = () => {
    const s = useFlyStore.getState(); if (!gameplayLive(s) || s.phase === 'paused' || s.cameraMode === 'photo' || ['inspectHex', 'atlasOpen', 'logbookOpen', 'hangarOpen', 'settingsOpen', 'creditsOpen', 'adventureOpen'].some((k) => s[k]) || runtime.airportWatch?.active || runtime.stage?.mode || runtime.titleCam?.active || runtime.operations?.phase === 'crashed') return null;
    if (runtime.worldLoading || runtime.arrival?.veil > 0) return { why: 'The ground is still on its way', cure: 'one moment, then J', key: '' };
    if ((runtime.replay?.state ?? 'off') !== 'off') return { why: 'This is your flight played back', cure: 'back to the flight first', key: 'Esc' };
    return { why: 'The aircraft is not in your hands just now', cure: 'one moment, then J', key: '' };
  };
  const stands = () => !!runtime.operations?.grounded && runtime.flight.speed < 1.2;
  const load = () => (loading ??= Promise.all([import('./service.js'), import('./hands.js')]).then(([{ createService }, { createHands }]) => {
    if (gone) return;
    const el = runtime.input?._el ?? null, pads = () => { try { const p = globalThis.navigator?.getGamepads?.()[runtime.input?.padIndex]; return p?.connected && p.mapping === 'standard' ? p : null; } catch { return null; } };
    service = createService({ runtime, foot, hands: createHands({ el, pad: () => (runtime.input?.padIndex == null ? null : pads()) }) });
  }).catch((error) => { loading = null; console.error('[foot] the way out did not load', error); }));
  /** key: 'j' or 'e'. False: not meant for us. */
  const press = (key) => {
    if (foot.on) return false;
    if (!free()) { const why = key === 'j' && foot.refuses ? not() : null; if (why) foot.refuses.tell(why, 4); return !!why; }
    const ground = !!runtime.operations?.grounded;
    if (key === 'e' && !stands()) return false; // in the air E rolls
    if (key === 'j' && ground && !stands()) { foot.refuses?.tell({ why: 'Still rolling', cure: 'stop, then climb out', key: 'E' }, 5); return true; } // nobody jumps off a runway
    opened?.();
    const go = () => { if (free()) { if (ground) service?.climb?.(); else service?.begin(false, runtime.address?.target?.() ?? null); } };
    if (service) go(); else load().then(go);
    return true;
  };
  const onKey = (e) => {
    const key = e.key?.toLowerCase();
    if ((key !== 'j' && key !== 'e') || e.repeat || foot.on || reservedKeyEvent(e) || keyboardTarget(e.target)) return;
    if (press(key)) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  const foot = {
    on: false, mode: 'seat',
    /** Which place the flight is at: another number after a jump of the world, null where nobody flies. */
    place: () => { const s = useFlyStore.getState(); return gameplayLive(s) ? s.warpEpoch ?? 0 : null; },
    seated: () => pilotSeatSelected(useFlyStore.getState()), press, free: () => flown > FLOWN && !runtime.operations?.grounded && free(),
    /** Every picture, before anything asks where the player is. */
    frame(dt, o) {
      if (service) service.frame(dt, o);
      if (foot.on || o.halted) return;
      if (!loading && (flown += dt) > FLOWN && free()) load();
      const b = runtime.input?.padHeld?.[1];
      held = b ? held + dt : 0;
      if (held > HELD && held - dt <= HELD) press(runtime.operations?.grounded ? 'e' : 'j');
    },
    updateCamera(dt, camera) { service?.updateCamera(dt, camera); },
    /** Escape: true when it was meant for us. */
    back: () => service?.back() ?? false,
    onSeat() { runtime.input?.reset?.('cruise'); },
  };
  runtime.foot = foot; if (FINISH_FOOT_CFG.exits === true) foot.refuses = createRefusal(runtime); // J is always answered, before anything else is loaded
  globalThis.window?.addEventListener('keydown', onKey, true);
  return {
    load,
    dispose() {
      gone = true;
      globalThis.window?.removeEventListener('keydown', onKey, true);
      if (foot.on) service?.rescue(Error('the scene is gone'));
      service?.dispose();
      if (runtime.foot === foot) delete runtime.foot;
    },
  };
}
