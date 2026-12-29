import { cameraModelSize } from '../../camera-framing.js';
import { FINISH_LANDING_ON } from '../../finish-line.js';
import { explorerPreferences } from '../../explorer-preferences.mjs';
import { gameplayLive } from '../../front-door.js';
import { readReducedMotion } from '../../immersive.js';
import { pilotSeatSelected } from '../../pilot-seat.js';
import { getTrueScaleK } from '../../true-scale.js';
import { setDevice } from '../screens/focus-stack.js';
import { runClock } from '../screens/hud-run.js';
import { Director } from './camera/director.js';
import { LandingRig } from './camera/landing-rig.js';
import { outlineOf } from './camera/outline.js';
import { fromScene } from './camera/true-frame.js';
import { Puppet, Recording } from './recording.js';
import { createGift } from './gift.js';
import { createRumble } from './haptics.js';
import { createHints } from './hints.js';
import { createOverland } from './overland.js';
import { pilotSight } from './pilot-sight.js';
import { createPlaceEar } from './place-ear.js';
import { thrillOf } from './reel.js';
import { createReplay } from './replay.js';
import { createRewind } from './rewind.js';
import { flightSettings } from './settings.js';
import { completeMotion, fillMotion, fillView, createFlightState, rollSpeed } from './state.js';
import { createSurroundings } from './surroundings.js';

const FULL = Object.freeze({ frac: 1, armed: true });
const LEAN = 0.62; // rad of tilt the cursor allows for: in the seat the picture leans as far as the wings
const REST = { still: 0.04, sec: 4, rate: 0.035, steep: 0.35, ground: 7 }; // the pull below which the core levels; s a path is kept for a cursor in the middle, then rad/s back to level; rad at most; s to the ground that end it
const NOWHERE = { near: Infinity, nearSide: 0, overWater: false }; // FOOT: what stands round the pilot does not stand round his aircraft
const SIGHT = 0.6; // how much of the pilot's failing sight a camera behind the aircraft shares
const seconds = () => performance.now() / 1000;

/** runtime.finishFlight: what FLIGHT does inside the scene's frame. FlyScene calls input, frame and impact, mounts.jsx calls view, camera-director.js asks film. */
export function createFlightService({ runtime, flight, input, operations, autopilot, chase, engine }) {
  const state = createFlightState();
  const around = createSurroundings({ runtime, engine, flight });
  const recording = new Recording(state);
  const puppet = new Puppet(flight, state);
  const director = new Director({ runtime, flight, chase, state, around, recording });
  const replay = createReplay({ runtime, flight, state, recording, puppet, director });
  const overland = createOverland({ flight, around });
  const rewind = createRewind({ runtime, flight, state, recording, puppet, chase, autopilot, overland });
  const rumble = createRumble(input);
  const hints = createHints();
  const gift = createGift({ recording, replay });
  const placeEar = createPlaceEar({ runtime, flight });
  runtime.flightState = state;
  runtime.replay = replay;
  chase.state = state;
  chase.around = around;
  if (FINISH_LANDING_ON) {
    chase.landing = new LandingRig(runtime);
    if (chase.shake) chase.shake.gives = true;
  }
  let cmd = null;
  let epoch = null;
  let seated = null;
  let starts = false; // this frame is the one a replay goes back to
  let last = 0;
  const was = { sonic: false, burner: false, highG: false, stall: false, gear: 0, third: true };
  const posted = []; // events from elsewhere, for the next frame
  let presentation = null;
  let unsubscribe = null;
  let storm = null; // SKY's lightning, once there is a sky
  const kept = { path: 0, sec: 0 };

  /** A stick let go says level. A cursor in the middle of the screen says on, along this path: whoever points at a ring or a summit has it there. */
  function keepPath(command, dt) {
    const path = flight.path ?? 0;
    if (!input.grip || Math.abs(command.pitch) > REST.still || state.contactIn < REST.ground) {
      Object.assign(kept, { path: Math.max(-REST.steep, Math.min(REST.steep, path)), sec: 0 });
      return;
    }
    kept.sec += dt;
    if (kept.sec > REST.sec) kept.path -= Math.max(-REST.rate * dt, Math.min(REST.rate * dt, kept.path));
    command.climb = kept.path;
  }

  function events() {
    const { events: out } = state;
    out.length = 0;
    out.push(...posted.splice(0));
    for (const e of out) {
      if (e.type !== 'run-finish') continue;
      const { name, timeMs } = runtime.run?.result ?? {}; // the short film tells of it (figures.js)
      Object.assign(e, { name, time: timeMs != null ? runClock(timeMs, true) : null });
    }
    const flip = (name, on, off, up, down) => {
      if (!was[name] && on) out.push({ type: up });
      if (was[name] && off && down) out.push({ type: down });
      was[name] = was[name] ? !off : on;
    };
    flip('sonic', state.mach >= 1, state.mach < 0.98, 'sonic-up', 'sonic-down');
    flip('burner', state.reheat > 0.3, state.reheat < 0.1, 'burner-on', 'burner-off');
    flip('highG', state.highG > 0.5, state.highG < 0.3, 'high-g');
    flip('stall', state.stall > 0.5, state.stall < 0.2, 'stall');
    if (state.dt && !state.sweep.at) out.push({ type: state.sweep.lit ? 'sun-in' : 'sun-out' });
    flip('cloud', state.cloud > 0.3, state.cloud < 0.08, 'cloud-in', 'cloud-out');
    const { gear } = state.surf;
    if (gear > was.gear && was.gear === 0) out.push({ type: 'gear-down' });
    if (gear < was.gear && was.gear === 1) out.push({ type: 'gear-up' });
    was.gear = gear;
    // After the main wheels the third one comes down, as fast as the nose falls.
    const [left, right, third] = state.wheels;
    if (third.on && !was.third && (left.on || right.on) && state.tas > 8) out.push({ type: 'nose-down', sink: Math.min(3, Math.abs(state.qr * third.body.z)) });
    was.third = third.on || !(left.on || right.on); // in the air it has nothing to say
    if (around.passed) out.push({ type: 'whoosh', ...around.passed });
  }

  return {
    recording,
    /** The frame's stick, before anybody acts on it. */
    input(command, { dt = 1 / 60, paused, controlsBlocked, flyState }) {
      cmd = command;
      if (input.padActive || input.padLook || input.padRoll || input.padPower || input.padBrake) setDevice('pad');
      else if (input.keys.size) setDevice('keys');
      else if (input.mouseActive) setDevice('mouse');
      if (paused || flyState.screen !== 'flight') return;
      if (!controlsBlocked) {
        director.steady(command, input);
        keepPath(command, dt);
      }
      // With the map or the journal open he flies on as well.
      overland.steer(command, dt, {
        free: flight.path != null && !flight.rails && autopilot.mode === 'off' && !state.grounded && !(command.speedPreset === 'slow' && state.surf.gear > 0.1), // slow with the wheels out is a landing
        running: runtime.run?.state === 'running', k: state.k,
      });
      if (controlsBlocked) return;
      if (input.consumePress('v')) director.step(flyState);
      if (autopilot.mode === 'off' && input.consumePress('c')) director.toggle(); // with a target, C films the pair (camera-mode.js 'cinema')
      const rolling = operations.runway && operations.grounded && rollSpeed(state) > 2; // there R is reverse thrust
      if (!rolling && input.consumePress('r')) replay.open();
      if (input.consumePress('o')) runtime.smoke?.toggle(); // EFFECTS
    },
    /** Right after the flight step, before any camera. */
    frame(dt, { paused, worldHeld, apCmd, flyState }) {
      runtime.boost = FULL; // the burner pays with drag and fuel for speed, not from a meter
      const { pilot } = runtime;
      if (pilot && pilot.state !== state) {
        pilot.state = state;
        if (FINISH_LANDING_ON) pilot.landing = () => runtime.landing;
        runtime.seat = chase.seat = pilot;
      }
      chase.company = runtime.wing?.company ?? runtime.liveCompany ?? null;
      if (runtime.presentation !== presentation) {
        unsubscribe?.();
        presentation = runtime.presentation;
        unsubscribe = presentation?.subscribe((e) => { if (e.type === 'touchdown') posted.push(e); });
      }
      if (epoch !== flyState.warpEpoch) {
        epoch = flyState.warpEpoch;
        replay.quit();
        rewind.stop();
        recording.clear();
        director.moved();
      }
      if (seated !== flyState.f35PilotSeat) {
        seated = flyState.f35PilotSeat;
        if (!director.leftSeat && replay.state === 'off') director.stop(); // the player has picked a seat
        director.leftSeat = false;
      }
      starts = false;
      const ctx = { mode: 'held', cmd: null, around, sky: runtime.sky?.air, cloud: runtime.immersiveClouds?.inside };
      let wall = null; // when the moment on the screen happened, for the traffic
      if (rewind.active || replay.taken) {
        const back = rewind.active;
        wall = back ? rewind.update(dt) : replay.update(replay.clip.step ?? dt); // a film that is written takes its own time
        if (wall != null) ctx.mode = back ? 'rewind' : 'replay';
        around.update();
        completeMotion(state, flight, ctx);
        runtime.waterDelta = state.dt; // the sea runs with the film
      } else {
        const held = paused || worldHeld, out = !!flight.away; // FOOT: the pilot is not in it
        if (out) ctx.around = NOWHERE;
        if (!held) {
          if (!out) around.update();
          ctx.cmd = out ? null : cmd;
          const ops = operations.profile && flight.path == null;
          ctx.mode = out ? 'away' : flight.rails ? 'rails' : ops ? 'ops' : apCmd ? 'auto' : 'free';
        } else if (flight.rails) ctx.mode = 'rails';
        fillMotion(state, flight, held ? 0 : dt, ctx);
        if (held) state.events.length = 0;
        else {
          events();
          if (!out) director.frame(dt, cmd, input);
        }
        // A key opens a replay in the middle of a frame that still flies: the recording takes over after it.
        starts = replay.state !== 'off';
        if (starts) replay.take();
      }
      const { traffic } = runtime;
      if (traffic) traffic.shiftSec = Math.min(0, wall != null ? wall - seconds() : (traffic.shiftSec || 0) + 0.8 * dt);
    },
    /** For the scene's camera dispatch, through camera-director.js. */
    film: {
      /** A moment worth a film of a few seconds while the aircraft flies on: 'finish'. first: a shot to begin with (GAME's closing.js). */
      beat: (name, { sec = 8, first = null } = {}) => director.show(sec, first),
      /** The picture belongs to a film: nothing is written over it. */
      get clean() { return replay.state !== 'off' || (director.mode === 'film' && !!director.cur); },
      wants: (store) => store.screen === 'flight' && (rewind.active ? !pilotSeatSelected(store) : replay.state !== 'off' ? !!director.cur || director.mode === 'replay' : !!director.cur && store.cameraMode === 'chase'),
      update(dt, view, camera, { cmd: { freeLook }, k }) {
        if (rewind.active) rewind.film(dt, camera, k);
        else director.update(replay.clip.step ?? dt, camera, { view, k, freeLook, ground: runtime.groundImmersion });
      },
    },
    /** Once the camera of this frame stands. */
    view(camera, anchor, store) {
      const size = cameraModelSize(flight) ?? { width: flight.dynamics.F.b, height: flight.cfg.lengthM * 0.25, length: flight.cfg.lengthM };
      const inside = runtime.pilotView === true;
      const filmed = !inside && !!director.cur && store.cameraMode === 'chase';
      const back = rewind.active;
      // The film knows its cuts. Running back breaks the picture once, at the start.
      const cut = director.cut || (back ? state.events[0]?.type === 'rewind' : filmed ? false : undefined);
      director.cut = false;
      fillView(state, { camera, anchor, size, outline: outlineOf(flight.cfg.aircraftId), rest: chase.rest, id: inside ? 'seat' : filmed ? director.id : store.cameraMode, inside, epoch: store.warpEpoch, cut });
      pilotSight.dark = store.screen !== 'flight' || readReducedMotion() ? 0 : flightSettings().strain * (inside ? state.grey : filmed || replay.state !== 'off' || back ? 0 : SIGHT * state.grey);
      input.tilt = state.inverted ? 0 : Math.max(-LEAN, Math.min(LEAN, Math.asin(-state.view.right.y)));
      const now = seconds();
      const real = Math.min(0.1, now - last);
      last = now;
      // The chord of a ring stands in the tune of the course; with the event it reaches the score, and a replay of it.
      const { course, sub } = runtime.finishGame?.session ?? {};
      const chords = course?.tune?.chords;
      for (const e of chords ? state.events : []) if (e.type === 'ring') e.chord ??= chords[(e.i + (sub?.from ?? 0)) % chords.length];
      const world = { place: placeEar.update(state), others: runtime.wing?.heard(runtime.traffic?.items) ?? runtime.traffic?.items, run: runtime.run, marks: replay.state === 'off' ? null : replay.reel?.marks ?? recording.marks, clock: replay.reel && replay.t, sun: runtime.sky?.light?.sunDir[1], landing: runtime.landing, foot: runtime.foot, wet: runtime.sky?.wetness ?? 0 };
      storm ??= runtime.sky?.onLightning?.((stroke) => runtime.audio?.thunder?.(stroke, state));
      runtime.audio?.hear?.(state, flight, around, real, gameplayLive(store), world);
      replay.clip.heard(state, flight, around, world);
      if (!rewind.active) rumble.update(state, real, runtime.landing);
      const busy = runtime.run && !['idle', undefined].includes(runtime.run.state);
      gift.update(state, real, { prompts: runtime.prompts, thrill: thrillOf(state), sun: runtime.sky?.light?.sunDir, free: gameplayLive(store) && !busy && !flight.away && director.mode !== 'film' && store.cameraMode !== 'cinema' });
      if (replay.offer?.reel) runtime.audio?.tune?.();
      hints.update(state, real, {
        prompts: runtime.prompts, seat: runtime.pilot, film: replay.state !== 'off', crew: director.mode === 'film', smoke: runtime.smoke?.on,
        free: gameplayLive(store) && !busy && !flight.away && store.cameraMode !== 'cinema' && explorerPreferences().tutorial !== 'new' && !operations.profile,
      });
      if (!starts && (!state.dt || !['free', 'auto', 'ops'].includes(state.mode) || store.screen !== 'flight')) return;
      const { aside } = recording;
      aside.off.set((camera.position.x + anchor.x - state.pos.x) / state.k, camera.position.y - state.pos.y, (camera.position.z + anchor.z - state.pos.z) / state.k);
      fromScene(camera.quaternion, getTrueScaleK(), aside.q);
      Object.assign(aside, { fov: camera.fov, seated: inside, enginePower: flight.enginePower, engineSpool: flight.engineSpool });
      recording.keep(seconds(), flight.presentation?.heaveM ?? 0, starts || rewind.pending);
      if (rewind.pending) rewind.begin();
    },
    /** A contact that ends the flight. True: the rewind has it. */
    impact: (hit) => rewind.impact(hit),
    /** A contact that does not, every frame it lasts: { kind, part, x, y, z, speed, force 0..1 }. */
    touch(hit) {
      posted.push({ type: 'touch', ...hit });
      for (const { shake } of [chase, director, runtime.pilot ?? {}]) if (shake) shake.kick = Math.max(shake.kick, 0.5 * (hit.force ?? 0.3));
    },
    /** Something that happened: it reaches the state, the recording and the director with the next frame. */
    event: (e) => posted.push(e),
    dispose() {
      replay.quit();
      rewind.stop();
      pilotSight.dark = 0;
      unsubscribe?.();
      storm?.();
      delete runtime.flightState;
      delete runtime.replay;
      if (runtime.seat?.rig) delete runtime.seat;
    },
  };
}
