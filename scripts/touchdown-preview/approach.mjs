// One assisted approach, isolated from the live player, saves and scene.
// FlightOperations is the sole judge of contact. The viewer only reads samples.
import { Vector3 } from 'three';
import { FlightOperations } from '../../lib/fly/flight-operations.js';
import { HANGAR } from '../../lib/fly/fly-constants.js';
import { HANDLING } from '../../lib/fly/flight-character.js';
import { flightGround } from '../../lib/fly/runway-flight.js';
import { runwayPath } from '../../lib/fly/ops/runway-model.js';
import { createOpsPresentation } from '../../lib/fly/ops-presentation.js';
import { airportFrame, airportById } from '../../lib/fly/operations-airports.js';
import { TOUCHDOWN_AIM_M } from '../../lib/fly/operations-paths.js';

export const field = airportById('KCMH');
export const strip = airportFrame(field);
export const slope = Math.atan2(field.a.elevation - field.b.elevation, strip.length);
export const bullseye = TOUCHDOWN_AIM_M + 50;
export const target = bullseye - 10;
export const endZone = bullseye + 10;
export const maxSink = 1.25;
export const dt = 1 / 120;
// Suggested inputs for this aircraft and runway. Outcomes are always judged
// by the actual touchdown. Neither band snaps nor buffers a player's input.
export const pullBand = [2.08, 2.36];
export const releaseBand = [.60, .73];
const rollSeconds = 2.2;

// Join inside the model's flare envelope and vary only the run-in distance.
// The descent and the input response are the same on every attempt.
export function finalApproach(attempt=0) {
  // A pull from the very first tick must still settle within the model's
  // 900 m flare envelope, even when the player holds it through contact.
  const startHeight = [11.8,10.25,11.55,9.8,11.1,10.65][attempt % 6];
  const ops = new FlightOperations();
  const f = { pos: new Vector3(), cfg: { ...HANGAR.byId.airliner.flight, handling: HANDLING.airliner } };
  ops.ground = flightGround(ops, () => null);
  ops.begin(f, 'airliner', field.id);
  ops.reverse = true;
  if (!ops.runway || !ops.retry(f)) throw Error('Runway flight is required in the preview.');
  const presentation = createOpsPresentation({ getOps: () => ops });
  let path = runwayPath(ops, f);
  for (let i = 0; path.height > startHeight && i < 60 / dt; i++) {
    ops.advance(dt, f, {});
    path = runwayPath(ops, f);
  }
  if (path.height > startHeight) throw Error('Unable to join final.');
  presentation.update(dt, f, ops);
  let frame = 0;
  const tape = { frames: [], flare: null, touchdown: null, bounce: null, score: null, done: false };
  const capture = () => {
    const pose = presentation.state;
    tape.frames.push({
      t: frame * dt, along: -path.distance, h: Math.max(0, path.height),
      pitch: f.pitch + pose.pitchOffset - slope, lift: pose.heaveM, oleo: pose.oleo[0],
      speed: f.speed, spool: f.engineSpool,
    });
  };
  capture();
  presentation.subscribe(event => {
    if (event.type === 'bounce') tape.bounce = { t: frame * dt, sink: event.sink };
    if (event.type === 'touchdown') {
      tape.touchdown = frame * dt;
      tape.score = { ...ops.runway.score };
    }
  });
  return {
    tape,
    get current() { return tape.frames.at(-1); },
    pull() {
      if (ops.bounced || ops.grounded || tape.flare || tape.done) return;
      tape.flare = { t: frame * dt, height: path.height, release:null };
      ops.setPowerPreset(0);
    },
    release() {
      if (!tape.done && tape.flare && tape.flare.release==null && !ops.bounced && !ops.grounded) {
        tape.flare.release = frame * dt;
      }
    },
    step() {
      if (tape.done) return;
      const lifting = tape.flare && tape.flare.release==null && !ops.bounced && !ops.grounded;
      frame++;
      ops.advance(dt, f, { pitch: lifting ? 1 : 0, brake: ops.grounded ? 1 : 0 });
      if (ops.phase === 'crashed' || frame > 30 / dt) throw Error(ops.reason || 'Approach timed out.');
      presentation.update(dt, f, ops);
      path = runwayPath(ops, f);
      capture();
      if (tape.touchdown != null && frame * dt >= tape.touchdown + rollSeconds) {
        tape.done = true;
        presentation.dispose();
      }
    },
    dispose() { presentation.dispose(); },
  };
}

export function example(height = 2.3, duration = .65, attempt = 0) {
  const run = finalApproach(attempt);
  while (!run.tape.done) {
    if (!run.tape.flare && run.current.h <= height) run.pull();
    if (run.tape.flare && run.current.t - run.tape.flare.t >= duration - 1e-8) run.release();
    run.step();
  }
  return run.tape;
}

export function sample(tape, time) {
  const last = tape.frames.length - 1;
  const index = Math.max(0, Math.min(last, time / dt));
  const i = Math.floor(index);
  const a = tape.frames[i], b = tape.frames[Math.min(i + 1, last)];
  const pose = {};
  for (const key of Object.keys(a)) pose[key] = a[key] + (b[key] - a[key]) * (index - i);
  return pose;
}

// Precision counts only after a soft, bounce-free arrival. A bounce's second,
// gentler contact must never conceal the first impact.
export function result(tape) {
  const { alongM, sink, bounced } = tape.score;
  const inZone = alongM >= target && alongM <= endZone;
  const soft = !bounced && sink <= maxSink;
  const released = tape.flare?.release != null;
  const duration = !tape.flare ? 0 : (tape.flare.release ?? tape.bounce?.t ?? tape.touchdown) - tape.flare.t;
  const hit = soft && inZone && released;
  const error = Math.abs(alongM - bullseye);
  const perfect = hit && error<=3 && sink<=1.10;
  const headline = bounced ? 'Recovered bounce' : !soft ? 'Firm touchdown' :
    !inZone ? (alongM > endZone ? 'Long landing' : 'Short landing') :
    !released ? 'Held through contact' : perfect ? 'Perfect landing' : 'Smooth touchdown';
  let tip = 'Pull earlier. Give the nose time to rise before contact.';
  if (!tape.flare) tip = 'Hold Flare as the pointer reaches green. Release in gold.';
  else if (!soft && duration < releaseBand[0] && tape.flare.height >= pullBand[0])
    tip = 'You released after '+duration.toFixed(2)+' s. Hold a little longer to soften the landing.';
  else if (soft && alongM>endZone)
    tip = 'Soft, but '+Math.ceil(alongM-endZone)+' m long. '+
      (tape.flare.height>pullBand[1]?'Start the flare later.':'Release sooner to shorten the float.');
  else if (soft && !released) tip = 'Release before the wheels touch to qualify for a precision landing.';
  else if (perfect) tip = 'Within 3 m and no more than 1.10 m/s down. Can you repeat it?';
  else if (hit) tip = 'On target. For a perfect landing, aim within 3 m at 1.10 m/s or less.';
  else if (soft) tip = 'Pull a little earlier to reach the painted zone.';
  return { hit, perfect, headline, tip, error, duration, sink: tape.bounce?.sink ?? sink };
}
