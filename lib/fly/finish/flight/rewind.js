import { Quaternion, Vector3 } from 'three';
import { haptic } from '../../input-controller.js';
import { getTrueScaleK } from '../../true-scale.js';
import { Shake } from './camera/shake.js';
import { toScene } from './camera/true-frame.js';
import { smooth } from './core.js';
import { createFlightState } from './state.js';

const BACK = { sec: 5, most: 20, soon: 9 }; // s of flight undone; at most; an impact within so many s of the last one goes back twice as far
const FREEZE = 0.25; // s the picture stands still at the impact
const RUN = 1.3; // s the world takes to run back, a little longer for more
const JOLT = 1.3; // degrees the picture is thrown at the impact
const look = new Quaternion();

/**
 * Hitting something costs five seconds, not the flight: the picture stands with a thud, the world runs back, and the
 * pilot has the aircraft again, wings and speed as they were. The recording moves the aircraft and the camera. Whoever
 * meets the same wall again gets more room; whoever does not take the stick is flown clear of it (overland.js). Where
 * five seconds are no way out, for a heavy one below a mountain, he rises while it runs back, by what he lacks.
 */
export function createRewind({ runtime, flight, state: s, recording, puppet, chase, autopilot, overland }) {
  const shake = new Shake();
  const eye = { off: new Vector3(), q: new Quaternion(), fov: 55 }; // the picture from outside; it stays where it was while the player sat in the seat
  const there = createFlightState(); // the moment it goes back to
  let pending = null;
  let back = BACK.sec;
  let gone = -Infinity; // s on the flight's clock, where the last one ended
  let clock = 0;
  let from = 0;
  let to = 0;
  let help = { lift: 0, way: 0 }; // m it is given back higher, and the side it turns to by itself
  const release = () => {
    r.active = r.still = false;
    pending = null;
    runtime.simHold.remove('rewind');
  };
  const outside = () => {
    const { aside } = recording;
    if (aside.seated) return;
    eye.off.copy(aside.off);
    eye.q.copy(aside.q);
    eye.fov = aside.fov;
  };
  const r = {
    active: false, still: false, // still: the picture stands
    get pending() { return !!pending; },
    /** From the contact check, right after the flight step. True: handled here. This frame is still filmed as it is, the clock turns from the next one. */
    impact(hit) {
      if (r.active || pending || flight.path == null || s.t - recording.t0 < 1.5) return false;
      pending = hit;
      return true;
    },
    /** After the camera of the frame of the impact, which `keep` has just recorded. */
    begin() {
      const wet = pending.kind === 'water' || (pending.kind === 'terrain' && runtime.waterAt?.(s.pos.x, s.pos.z) === true);
      s.events.push({ type: 'impact', kind: wet ? 'water' : pending.kind });
      pending = null;
      r.active = r.still = true;
      clock = 0;
      from = s.t;
      back = from - gone < BACK.soon ? Math.min(BACK.most, 2 * back) : BACK.sec;
      to = gone = Math.max(recording.t0, from - back);
      recording.read(to, there);
      help = runtime.run?.state === 'running' ? { lift: 0, way: 0 } : overland.lacks(there); // a line has room beside every wall
      Object.assign(eye, { fov: chase.shown.fov });
      eye.off.copy(chase.shown.off);
      eye.q.copy(chase.shown.q);
      shake.kick = JOLT;
      autopilot.disengage();
      puppet.take();
      runtime.simHold.add('rewind');
      runtime.audio?.crashThud?.(wet);
      haptic('touchdown');
    },
    /** One frame of it. Returns the wall clock of the moment shown. */
    update(dt) {
      clock += dt;
      s.dt = 0;
      s.events.length = 0;
      if (r.still && clock >= FREEZE) {
        r.still = false;
        s.events.push({ type: 'rewind' });
      }
      const u = smooth(0, 1, (clock - FREEZE) / (RUN + 0.04 * (back - BACK.sec)));
      const wall = recording.read(from + (to - from) * u);
      s.pos.y += help.lift * u;
      puppet.show(recording.aside);
      if (u >= 1) {
        puppet.drop();
        flight.dynamics.resume(flight, s);
        if (help.lift > 1) recording.clear(); // no replay shows it rising
        else recording.cut(s.t);
        overland.hurry(help.way);
        // The chase camera goes on from the picture the player had then.
        outside();
        chase.snap();
        chase.shown.off.copy(eye.off);
        chase.shown.q.copy(eye.q);
        chase.shown.fov = eye.fov;
        chase.blendFromShown(0.8);
        release();
      }
      return wall;
    },
    /** The picture of this frame, as the player saw it at that moment. */
    film(dt, camera, k) {
      outside();
      const { off, q, fov } = eye;
      shake.jolt(look.copy(q), dt, fov, 13);
      camera.position.set(s.pos.x + off.x * k, s.pos.y + off.y, s.pos.z + off.z * k);
      toScene(look, getTrueScaleK(), camera.quaternion);
      if (Math.abs(camera.fov - fov) > 1e-3) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    },
    /** A warp took the aircraft away in the middle of it. */
    stop() {
      if (r.active) puppet.drop();
      release();
    },
  };
  return r;
}
