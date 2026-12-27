import { G, atmosphere, clamp, smooth, thrustAt } from '../flight/core.js';
import { FLARE } from '../physics/flare.js';
import { gripOf } from '../physics/ground.js';
import { chutePull } from './chute.js';
import { LIFT, PEDAL, SLOW, mostAt, noseAt, pull, rollDrag, stopDrag } from './plan.js';

const DEG = Math.PI / 180;
const AIM = 300; // m past the threshold: where the helped path points (physics/crew.js)
const JOINS = Math.tan(2.6 * DEG); // level until the way down is this steep
const STEEP = Math.tan(7 * DEG); // and never steeper
const at = {};

/**
 * Where this landing ends if nobody changes anything: a flight of the same rules the crew keeps, run ahead of the real one.
 * s: { v m/s over the ground, along, height, down, length, key 0..1, kind, wet: what it lands on (../physics/ground.js), helped, id }. Into out: { touch: { along, sec, v }, stop: { along, sec, spare } }.
 */
export function foresee(s, core, crew, out) {
  const { F } = core;
  atmosphere(core.pos.y - s.height, at);
  const thin = Math.sqrt(at.rho / 1.225);
  const head = core.mach * at.a - s.v; // the wind against it
  const aim = crew.aim || crew.gear.approach;
  const to = aim / thin - head;
  let { v } = s;
  let x = s.along;
  let sec = 0;
  let { pitch } = core;
  if (!s.down) {
    const time = FLARE.time + FLARE.slow * crew.answer;
    const settle = F.sink * FLARE.touch + 0.1;
    const slope = clamp(s.height / Math.max(1, AIM - x), JOINS, STEEP);
    const meets = Math.max(AIM, x + s.height / slope); // where that way would meet the ground
    const high = Math.min(s.height, time * Math.max(0, to * slope - settle)); // of the flare
    const flares = Math.max(x, meets - high / slope);
    const step = (flares - x) / 24;
    for (let i = 0; i < 24 && step > 0; i++) {
      const falls = meets - x < s.height / slope + 1 ? slope : 0;
      const most = mostAt(crew.brakes, ((v + head) * thin) / crew.gear.approach) - G * falls;
      const a = clamp(pull(v, to, -x - SLOW.gate * to, s.key, crew.brakes.good), -1.5, most);
      const next = Math.sqrt(Math.max(0.6 * to * to, v * v - 2 * a * step));
      sec += (2 * step) / (v + next);
      x += step;
      v = next;
    }
    const sinks = settle + high / time;
    // Nose up and with its legs hanging it touches before the height it steers by is gone.
    const up = s.height < 12 ? pitch : noseAt(F, aim, 1) * DEG;
    const [leg] = core.wheels.legs;
    const early = leg.rest + leg.z * Math.sin(up) - core.wheels.clearance * (1 - Math.cos(up));
    const floats = Math.max(0, time * Math.log(Math.max(1, sinks / (settle + Math.max(0, early) / time)))) + ((0.45 * crew.answer * slope) / 0.056 + 0.65 * smooth(36, 52, F.b)) * smooth(0, 6, s.height); // s; a wide wing is carried by the ground
    const loses = 0.035 * G * floats + Math.min(Math.max(0, v - to) * (1 - Math.exp(-floats / SLOW.settle)), 0.9 * mostAt(crew.brakes, ((v + head) * thin) / crew.gear.approach) * floats); // whoever is too fast still brakes
    x += (v - loses / 2) * floats;
    sec += floats;
    v -= loses;
    pitch = up;
  }
  Object.assign(out.touch, { along: x, sec, v });

  const down = F.ease || (F.nhi ? 0.09 : 0.06); // rad/s the nose comes down with
  const nose = s.down && (core.wheels.legs[2].on || core.wheels.tailWheel) ? 0 : Math.max(0, pitch) / down + (s.down ? 0 : 0.3); // s
  const aloft = F.aero && s.helped && s.key < 0.1 && s.length - x > 1400; // nobody presses and there is room: the nose stays up and the air brakes
  let rolled = s.down ? crew.rolledFor : 0;
  let pedal = s.down ? crew.pedal : 0;
  let t = 0;
  const drags = core.wheels.tailWheel; // on its tail the wing goes on braking
  const tail = drags && F.eng !== 'none' ? 0.58 : 1;
  const first = Math.max(10, v);
  const step = 0.3;
  for (let i = 0; i < 260 && v > 0.4; i++) {
    const eas = (v + head) * thin;
    const level = (t >= nose && !(aloft && eas > 0.86 * aim)) || v < 20;
    pedal += clamp((level ? s.key : Math.min(s.key, PEDAL.first)) - pedal, -step / PEDAL.tap, step / PEDAL.sec);
    const takes = Math.min(1, (1.2 * v * v) / (2 * Math.max(20, s.length - x - 60) * F.stop * G));
    const auto = s.helped && level ? Math.max(takes, v < 14 ? 0.35 : PEDAL.auto) * smooth(0.5, 1.9, rolled) : 0;
    const grip = gripOf(s.kind, s.wet, v) / F.stop;
    let a = Math.min(Math.max(Math.min(pedal, 0.92 * grip), Math.min(auto, Math.max(0.5 * grip, Math.min(takes, 0.85 * grip)))), tail) * F.stop * G + 0.016 * G + stopDrag(F, eas) * G + (level && !drags ? 0 : (drags ? 0.14 : 0.085) * G * (v / first) ** 2);
    if (F.roar && v > 0.55 * crew.gear.approach && rolled > 0.8) a += (F.rev * thrustAt(F, at.rho, eas / 340, v, F.roar * (1 - Math.exp((0.8 - rolled) / F.up)))) / F.m; // the sleeves, then the power
    if (s.key > 0.5 && t > nose + (s.down ? 0 : 0.9)) a += chutePull(s.id, eas) * (v > 7.5 ? 1 : 0);
    const next = Math.max(0, v - a * step);
    x += ((v + next) / 2) * (next > 0 ? step : v / a);
    t += step;
    rolled += step;
    v = next;
  }
  Object.assign(out.stop, { along: x, sec: sec + t, spare: s.length - x });
  return out;
}

/** Off from here on the wheels, `left` m before the end: how far until they leave the ground, m, how fast it is then, at what speed the nose comes up, and the power it takes (set): an airliner all it has only where the runway is short. */
export function lifts(core, crew, out, left) {
  const goes = crew.climbing > 0.05 || (crew.climbing > 0 && core.wheels.rolls > 15); // under way it is decided
  run(core, crew, out, goes ? crew.set : core.F.flex ?? 1);
  if (!goes && out.set < 1 && !(left > LIFT.spare * out.along)) run(core, crew, out, 1);
  return out;
}
function run(core, crew, out, set) {
  const { F } = core;
  atmosphere(core.pos.y, at);
  const thin = Math.sqrt(at.rho / 1.225);
  const nose = ((core.wheels.tailWheel ? 1.02 : crew.lift.up) * crew.gear.rotate) / thin; // where the helped pilot lifts it (crew.js)
  const from = core.wheels.rolls;
  const end = Math.max(nose, from);
  const step = (end - from) / 16;
  let x = 0;
  let gains = Math.max(0.5, core.ax * G); // m/s^2, that of the moment the nose comes up
  for (let i = 0; i < 16 && step > 0; i++) {
    const v = from + step * (i + 0.5);
    gains = G * Math.max(0.01, thrustAt(F, at.rho, v / at.a, v, set, F.eng === 'ab' ? 1 : 0) / (F.m * G) - 0.02 - rollDrag(F, v * thin));
    x += (v * step) / gains;
  }
  const { rate } = crew.lift; // deg/s it comes up with
  const has = core.wheels.tailWheel ? 0 : Math.max(0, core.pitch / DEG);
  let sec = 1.5;
  for (let i = 0; i < 6; i++) {
    const needs = Math.max(0, noseAt(F, (end + 0.8 * gains * sec) * thin) - has) / rate + (has > 0.6 ? 0 : 0.3);
    sec = 0.5 * (sec + (core.wheels.tailWheel ? 0.8 * clamp((1.25 * nose - from) / (0.23 * nose), 0, 1) : needs));
  }
  let v = end + 0.8 * gains * sec;
  while (!core.wheels.tailWheel && v < 1.6 * end && noseAt(F, v * thin) > F.strike - 2) v += 0.5; // held clear of the tail it waits for the speed (crew.js)
  sec = Math.max(sec, (v - end) / (0.8 * gains));
  out.along = x + (end + 0.4 * gains * sec) * sec;
  out.v = v;
  out.nose = nose;
  out.set = set;
}

/** What a landing of this aircraft takes, from the beginning of the strip to a standstill with firm brakes, m. */
export const needs = ({ approach, stop, grip }) => AIM + 1.1 * approach + 1.3 * approach + approach ** 2 / (2 * 0.8 * Math.min(stop, 0.9 * grip) * G);
