/**
 * Where the pilot sits and how far the head may go, per aircraft: COCKPIT owns
 * the numbers, FLIGHT the motion (runtime.seat). Metres in the cabin (x right,
 * y up, z aft), degrees for the tilt, radians for the yaw.
 */
import { FINISH_CABINS_ON } from '../../finish-line.js';
import { PILOT_EYES } from '../../pilot-seat.js';
import { airlinerRows } from '../aircraft/airliners.js';

/**
 * Not right in the game yet: players see the interior from before the pass, a review page with `window.__flyCabins = true` in its init script sees these.
 * Whisper waits for its bake.
 */
const UNSEEN = { glider: 'whisper' };
/** Interiors whose second edition is shipped as `<file>2`; a review page can ask for more, `window.__flyCabins = ['talon']`. */
const SECOND = ['vector', 'f35', 'talon', 'bane', 'shrike'];
const asked = typeof window !== 'undefined' && window.__flyCabins;
const edition = (file) => (FINISH_CABINS_ON && (SECOND.includes(file) || (Array.isArray(asked) && asked.includes(file))) ? `${file}2` : file);
/** Aircraft with a modelled interior: hangar id -> file in public/finish/cockpit. */
export const MODELLED = Object.fromEntries(Object.entries({
  bane: 'bane', shrike: 'shrike',
  ...airlinerRows((r) => (r.t < 40 ? 'meridian' : 'stratoliner')), // the flight deck of the airliner, or of the business jet
  fighter: 'vector', f35: 'f35', 'warbird-prop': 'mustang', military: 'talon', 'warbird-jet': 'dart', airliner: 'stratoliner', bizjet: 'meridian', c17: 'c17', prop: 'skylark', concorde: 'concorde', 'flying-wing': 'umbra', cargo: 'leviathan',
  ...(asked === true ? UNSEEN : null),
}).map(([id, file]) => [id, edition(file)]));

export const DEFAULT_SEAT = Object.freeze({
  eye: [0, 1.1, -4], tiltDeg: 8.6, tiltWideDeg: 7.6, // tilt at 16:9 and at 32:9: the horizon stands in the upper third
  headBox: { x: [-0.16, 0.16], y: [-0.06, 0.05], z: [-0.12, 0.1] },
  yawMax: 2.88, lean: [0.11, 0.02, -0.03], shell: 'fighter',
});
const SHELLS = { ...airlinerRows(() => 'deck'), bane: 'deck', airliner: 'deck', cargo: 'deck', bizjet: 'deck', c17: 'deck', 'flying-wing': 'deck', concorde: 'deck', 'warbird-prop': 'warbird', 'warbird-jet': 'warbird', prop: 'light', glider: 'glider', f35: 'f35' };
// Where the modelled interiors have their eye in AIRCRAFT's models, so that wings and fins stand where the cabin expects them.
const EYES = {
  bane: PILOT_EYES.bane, shrike: PILOT_EYES.shrike,
  ...airlinerRows((r, f) => f.eye),
  fighter: [0, 0.61, -4.53], f35: [0, 0.735, -4.085], military: [0, 0.63, -4], 'warbird-jet': [0, 0.86, -2.84], 'warbird-prop': [0, 0.74, -0.38], prop: [-0.26, 0.76, -0.98], glider: [0, 0.265, -1.1],
  airliner: [-0.53, 1.52, -24.05], cargo: [-0.55, 3.55, -29.43], bizjet: [-0.4, 0.7, -6.45], c17: [-0.72, 2.02, -21.15], 'flying-wing': [-0.48, 1.186, -4.45], concorde: [-0.42, 0.74, -21.28],
};
/** @type {Record<string, typeof DEFAULT_SEAT>} */
export const SEATS = Object.fromEntries(Object.entries(PILOT_EYES).map(([id, eye]) => [id, { ...DEFAULT_SEAT, eye: MODELLED[id] ? EYES[id] : eye, shell: SHELLS[id] ?? 'fighter' }]));

const DEG = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** The lens for a window shape: 90 degrees across at 16:9, 114 at 32:9, with the horizon a good third from the top at both. */
export function seatLens(seat, aspect, scale = 1) {
  const across = clamp((90 + 13.5 * (aspect - 1.778)) * scale, 60, 122);
  const wide = clamp((aspect - 1.778) / 1.778, 0, 1);
  return { fovDeg: Math.min(100, (2 * Math.atan(Math.tan((across / 2) * DEG) / aspect)) / DEG), tilt: (seat.tiltDeg + (seat.tiltWideDeg - seat.tiltDeg) * wide) * DEG };
}

/** runtime.seat from today's PilotCamera, until FLIGHT's seat rig publishes it. */
export function fillSeat(runtime, camera) {
  const seat = (runtime.seat ??= { active: false, body: null, head: null, eyeShift: null, fovDeg: 60, yaw: 0, pitch: 0, zoom: 0 });
  const p = runtime.pilot;
  if (seat.rig || !p) return seat;
  seat.active = p.active;
  seat.body = p.body;
  seat.head = p.head;
  seat.eyeShift = p.eyeShift;
  seat.fovDeg = camera.fov;
  seat.yaw = p.yaw;
  seat.pitch = p.pitch;
  return seat;
}
