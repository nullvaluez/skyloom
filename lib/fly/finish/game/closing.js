import { Vector3 } from 'three';
import { clamp } from '../flight/core.js';

/**
 * The first shot after the last ring, for FLIGHT's director: the aircraft comes towards us, away from the thing the line
 * is remembered for, and both stand in the picture; the words of the result have the left of it. A long lens brings the
 * thing close. After it the director goes on by himself.
 *
 * thing: { x, z } absolute scene position, y: the height of its middle above the sea, tall: how much of it is worth seeing, m.
 * rolls: the aircraft is on a runway, and the camera drives along beside it over the grass, as low as it may.
 */
const SEC = 6;
const NEAR_SEC = 1.2; // a tower passed at arm's length has left the wing by then
const FILL = 0.5; // of the picture's height the thing takes
const LENS = [13, 36]; // degrees
const SHARE = 0.5; // the aircraft's mean size, of the picture's height
const AIM = 0.62; // half heights right of the middle: the aircraft; the thing stands THING of them left of it, RISE above it
const THING = 0.72;
const RISE = 0.3;
const SKY = 0.72; // half heights above the middle the horizon may stand at most: a town seen from above needs some sky over it
const LOW_M = 3.2; // over the aircraft's middle: the director wants a camera four metres clear of the ground
const UP = new Vector3(0, 1, 0);

export function closingShot(thing, rolls = false) {
  return {
    id: 'finish', name: 'Finish', hold: 'ride', sec: [SEC, SEC], sure: true, fit: () => 9,
    plan(w) {
      const { size, k } = w;
      // Where it stands from here, now and at the end: the camera keeps it in its place while the aircraft moves on.
      const to = (t) => { const { pos } = w.at(t); return { turn: Math.atan2(thing.x - pos.x, pos.z - thing.z), far: Math.hypot(thing.x - pos.x, thing.z - pos.z) / k, up: thing.y - pos.y }; };
      const a = to(w.t + NEAR_SEC);
      const b = to(w.t + SEC);
      if (Math.min(a.far, b.far) < 150) return null;
      const far = (a.far + b.far) / 2;
      const half = clamp(thing.tall / (2 * FILL * far), Math.tan((LENS[0] * Math.PI) / 360), Math.tan((LENS[1] * Math.PI) / 360));
      const aside = Math.atan(THING * half);
      const away = a.turn + aside; // the way the camera looks at the aircraft
      const reach = (size.width + size.length) / 2 / (2 * SHARE * half * w.wideTan);
      const down = rolls ? LOW_M / reach : clamp(Math.atan(RISE * half) - (a.up + b.up) / (2 * far), -0.12, Math.atan(SKY * half));
      const turned = Math.atan2(Math.sin(b.turn - a.turn), Math.cos(b.turn - a.turn));
      const spin = -turned / (SEC - NEAR_SEC);
      return {
        base: new Vector3(-Math.sin(away) * Math.cos(down), Math.sin(down), Math.cos(away) * Math.cos(down)).multiplyScalar(reach).applyAxisAngle(UP, -spin * NEAR_SEC),
        spin, lens: (2 * Math.atan(half) * 180) / Math.PI, aim: AIM, sec: SEC,
      };
    },
  };
}
