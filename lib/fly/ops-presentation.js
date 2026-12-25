/**
 * GATE TO GATE — flight.presentation, the drawn aircraft's state, and the one
 * operations event fan-out.
 *
 * FlyScene calls presentation.update(dt, flight, ops) right after
 * operations.advance in its −50 block. It writes flight.presentation:
 *
 *   pitchOffset, heaveM, rollOffset   visual angle of attack, oleo heave (OPS_FX)
 *   oleo [l,r,n], wheelSpin [l,r,n], noseSteerRad, flaps, spoilers, reverse,
 *   n1, burner, heat, propRpm, engineRunning                     (OPS_FX)
 *   lights {nav, beacon, strobe, landing, taxi, logo, turnoff}   ALWAYS computed
 *   eye {x,y,z}  the pilot eye, absolute scene (PAPI, nose shot)
 *
 * With OPS_FX off every field but `lights` equals PRESENTATION_DEFAULT
 * (verify-ops-presentation). The fan-out drains the one event cursor
 * (lib/fly/ops-events.js) once per frame and hands each event to every
 * subscriber, then to runtime.playerFx (the touchdown smoke queue TrafficLayer
 * drains, W2 E). Subscribers never build their own cursors.
 */
import { airportFrame } from './operations-airports.js';
import { createOpsEventCursor } from './ops-events.js';
import { createLightState, playerLightState } from './player-external-lights.js';
import { appendHistoryV1 } from './flight-history.mjs';

export const PRESENTATION_DEFAULT = Object.freeze({
  pitchOffset: 0,
  heaveM: 0,
  rollOffset: 0,
  oleo: Object.freeze([0, 0, 0]),
  wheelSpin: Object.freeze([0, 0, 0]),
  noseSteerRad: 0,
  flaps: 0,
  spoilers: 0,
  reverse: 0,
  n1: 0,
  burner: 0,
  heat: 0,
  propRpm: 0,
  engineRunning: true,
  lights: Object.freeze(createLightState()),
  eye: Object.freeze({ x: 0, y: 0, z: 0 }),
});

function createPresentation() {
  return {
    ...PRESENTATION_DEFAULT,
    oleo: [0, 0, 0],
    wheelSpin: [0, 0, 0],
    lights: createLightState(),
    eye: { x: 0, y: 0, z: 0 },
  };
}

// Keep the main wheel contact patch stationary as the nose rotates. After
// touchdown the struts absorb travel, then extend as the airframe settles.
function presentRoll(state,o,f) {
  const r=o.runway, p=o.profile, t=o.telemetry;
  const ground=o.grounded || o.phase==='completed';
  const near=Math.max(0,1-Math.max(0,f.agl-p.clearance)/8);
  const a=o.airport;
  const frame=airportFrame(a);
  const grade=Math.atan((a.b.elevation-a.a.elevation)/frame.length)*Math.cos(f.heading-frame.heading);
  const progress=1-r.settle;
  const impact=r.compression*Math.sin(progress*Math.PI*2)*r.settle**2;
  const deflection=ground ? Math.max(0,impact)*Math.min(.32,p.clearance*.09) : 0;
  const taxi=ground && f.speed>0;
  const roll=taxi ? Math.min(1,f.speed/p.rotate) : 0;
  state.onStrip=true;
  state.oleo.fill(deflection);
  state.noseSteerRad=ground ? -.45*r.steering*(1-roll) : 0;
  state.pitchOffset=ground ? grade : o.phase==='approach' ? .052+r.flare*.04 : 0;
  const pitch=f.pitch+state.pitchOffset-grade;
  const main=p.gearPoints[0];
  const wheelLift=Math.sin(pitch)*main[2]+(1-Math.cos(pitch))*main[1];
  state.heaveM=near*Math.max(0,wheelLift)-deflection;
  state.rollOffset=ground ? f.bank-.014*r.steering*roll : 0;
  state.seatImpulse=.0014*roll*(Math.sin(t.clock*66)+.55*Math.sin(t.clock*104))-.019*impact;
  state.spoilers=t.spoilers;
  state.reverse=t.reverse;
  state.n1=t.n1;
}

function presentWheels(state, flight) {
  const { core } = flight.dynamics;
  const { legs, angle } = core.wheels;
  state.onStrip = core.gear > 0;
  for (let i = 0; i < 3; i++) {
    state.oleo[i] = core.gear > .98 ? legs[i].travel - legs[i].rest : -legs[i].rest;
    state.wheelSpin[i] = legs[i].spin;
  }
  state.noseSteerRad = -angle;
  state.pitchOffset = state.heaveM = state.rollOffset = state.seatImpulse = 0;
  state.flaps = core.flap;
  state.spoilers = core.spoiler;
  state.reverse = core.reverse;
}

/**
 * The per-scene presentation and fan-out. getOps returns the live operations
 * object (FlyScene's), so a remount re-attaches the cursor.
 */
export function createOpsPresentation({ runtime, getOps }) {
  const cursor = createOpsEventCursor(getOps);
  const subscribers = new Set();
  const state = createPresentation();
  const deliver = (event) => {
    // The v1 logbook row (moved from OperationsHUD's 100 ms poll; identical rows).
    if (event.type === 'completed') {
      const ops = getOps();
      if (ops?.summary && !ops.saved) {
        ops.markSaved();
        appendHistoryV1(ops.summary);
      }
    }
    for (const fn of subscribers) fn(event);
    runtime?.playerFx?.event?.(event);
  };
  return {
    state,
    /** Receive every operations event once (returns the release function). */
    subscribe(fn) {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
    update(dt, flight, ops) {
      if (ops.referee && flight.path != null) presentWheels(state, flight); // FINISH_PHYSICS: the pose is real, only the legs are left
      else if (ops.runway && ops.profile && ops.lowSpeed) presentRoll(state,ops,flight);
      else if (state.onStrip) {
        state.onStrip=false;
        state.heaveM=state.pitchOffset=state.rollOffset=state.seatImpulse=state.noseSteerRad=0;
        state.oleo.fill(0);
      }
      // FINISH_FLIGHT: the nose stood above the path when the runway model took over. Let it settle.
      const nose = flight.dynamics?.settleNose?.(dt);
      if (nose !== undefined) state.pitchOffset = (state.onStrip ? state.pitchOffset : 0) + nose;
      playerLightState(ops, flight, state.lights);
      flight.presentation = state;
      cursor.drain(deliver);
    },
    dispose() {
      cursor.release();
      subscribers.clear();
    },
  };
}
