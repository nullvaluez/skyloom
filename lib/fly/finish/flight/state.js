import { Euler, Quaternion, Vector3 } from 'three';
import { mercatorScale } from '../../coords.js';
import { renderView } from '../../render-view.js';
import { getTrueScaleK } from '../../true-scale.js';
import { createWheelState, readWorld } from '../physics/report.js';
import { G, atmosphere, clamp, lag, smooth } from './core.js';
import { FINISH_COCKPIT_CFG } from '../../finish-line.js';
import { waterShare } from '../cockpit/glass-state.js';

/**
 * runtime.flightState: the one description of how the aircraft moves, for every other area. Read only outside
 * FLIGHT; the object and its vectors are never replaced. True frame: x east, y up, z south. Body: x right, y up,
 * -z nose. fillMotion runs right after the flight step, fillView right after the camera, both long before drawing.
 */
export function createFlightState() {
  return {
    frame: 0, t: 0, dt: 0, // counter; s, the clock of the pose shown (stops in a pause, runs back in a rewind); its step, never below 0
    mode: 'free', // who moves the aircraft: 'free' 'ops' 'auto' 'rails' 'held' 'replay' 'rewind' 'away' (its pilot is out)
    pos: new Vector3(), k: 1, // absolute scene position (x, z scene units, y m); scene units per true metre
    q: new Quaternion(), heading: 0, pitch: 0, bank: 0, // body to true frame; rad, the nose; bank positive right wing down
    vel: new Vector3(), airVel: new Vector3(), track: 0, gamma: 0, // m/s over ground and through the air; rad
    pathRate: new Vector3(), // rad/s: how fast vel turns
    p: 0, qr: 0, r: 0, // rad/s: roll right, nose up, nose right
    tas: 0, eas: 0, mach: 0, qbar: 0, rho: 1.225, oat: 288, // m/s, m/s, -, Pa, kg/m3, K
    alpha: 0, beta: 0, alphaMax: 0.45, n: 1, ny: 0, ax: 0, // rad; g along body up, sideways, along the path
    stall: 0, buffet: 0, transonic: 0, highG: 0, psm: 0, // 0..1
    spool: 0, reheat: 0, throttle: 0, thrust: 0, // 0..1 delivered, burner, asked; N
    stick: { x: 0, y: 0, yaw: 0, brake: 0 }, // -1..1 right, back, right; 0..1
    surf: { aileron: 0, elevator: 0, rudder: 0, brake: 0, flap: 0, slat: 0, gear: 0, nozzle: 0, spoiler: 0, reverse: 0 }, // -1..1; 0..1; nozzle rad
    ...createWheelState(),
    agl: 0, ground: 0, near: Infinity, nearSide: 0, low: 0, rush: 0, race: 0, overWater: false, // m; -1..1; 0..1; rad/s; 0..1, how much of a race with the ground that is
    wind: new Vector3(), gust: new Vector3(), // m/s
    ride: { x: 0, y: 0, roll: 0, load: 0, lively: 0 }, // how the air carries the aircraft off its line (../physics/ride.js): m right and up, rad right wing down, already in pos and q; g on top of n; how much there is of it, 1 on a fair midday
    sweep: { lit: 1, was: 1, at: 1 }, // the edge of a cloud's shadow runs over the aircraft: sun on what it has passed (0 or 1), on what it has not, and how far from nose (0) to tail (1) it is
    rh: 0.5, cloud: 0, rain: 0, drops: 0, turb: 0, strain: 0, grey: 0, // 0..1
    inverted: false, // the pilot's up is down: over the top of a loop, or pulling through from inverted flight
    grounded: false, // on its wheels
    speed01: 0, asked: 0, // 0 at cruise, 1 at the airframe's limit; -1..1 the turn the pilot asks for this moment
    view: {
      id: 'chase', inside: false, cut: 0, fovDeg: 60, near: 2.5, // cut: +1 in the frame of every break in the picture
      box: { x: 0, y: 0, halfW: 0.2, halfH: 0.1, restX: 0, restHalfW: 0.5, aside: [0, 0] }, // the aircraft on screen, in half heights from the centre, now and in level cruise; how far it reaches left and right at the height of the readings, 0 where it does not
      fpv: { x: 0, y: 0, on: true }, // the flight path on screen, half heights
      eye: new Vector3(), right: new Vector3(1, 0, 0), pan: 0, // the camera, true metres from the aircraft; the picture's right; which side it sees the aircraft on, -1 left to 1 right
    },
    events: [], // this frame only: { type, ... }
  };
}

const euler = new Euler();

/** What the aircraft does this moment, read from the model that flies it: the part of the state a recording keeps. */
function readAircraft(s, live, mode, cmd) {
  const flight = live.away?.flies ? live.away : live; // FOOT: without its pilot it goes on along a path it is given
  const flying = flight.path != null;
  const pose = renderView(live);
  const ops = flight.operations;
  s.pos.copy(pose.pos);
  s.tas = pose.speed;
  if (flying) {
    s.q.copy(pose.orientation);
    s.vel.copy(pose.vel);
    s.wind.copy(flight.dynamics.core.wind);
    s.heading = pose.heading;
    s.pitch = pose.pitch;
    s.bank = pose.bank;
  } else {
    s.wind.set(0, 0, 0);
    s.heading = pose.heading;
    s.pitch = pose.pitch + (flight.presentation?.pitchOffset ?? 0);
    s.bank = pose.bank - (flight.presentation?.rollOffset ?? 0);
    s.q.setFromEuler(euler.set(s.pitch, -s.heading, -s.bank, 'YXZ'));
    // On wheels the path is the ground; the runway model carries its own climb rate; a stage pitches along its path.
    const climb = ops?.grounded ? 0 : ops?.profile && ops.lowSpeed ? clamp(ops.vy, -s.tas, s.tas) : Math.sin(pose.pitch) * s.tas;
    const flat = Math.sqrt(Math.max(0, s.tas * s.tas - climb * climb));
    s.vel.set(Math.sin(s.heading) * flat, climb, -Math.cos(s.heading) * flat);
  }
  s.stick.x = cmd?.roll || cmd?.turn || 0;
  s.stick.y = cmd?.pitch || 0;
  s.asked = (mode === 'free' && cmd?.turn) || 0;
  s.stick.brake = cmd?.brake || 0;
  s.surf.gear = ops?.gear ?? 0;
  s.grounded = !!ops?.grounded;
  if (flying) {
    const c = flight.dynamics.core;
    s.pathRate.copy(c.pathRate);
    s.p = c.p;
    s.qr = c.qr;
    s.r = c.r;
    s.alpha = c.alpha;
    s.beta = c.beta;
    s.alphaMax = c.alphaMax;
    s.n = c.n;
    s.ny = c.ny;
    s.ax = c.ax;
    s.stall = c.stall;
    s.buffet = c.buffet;
    s.highG = c.highG;
    s.psm = c.psm ? 1 : 0;
    s.spool = c.spool;
    s.reheat = c.reheat;
    s.throttle = c.demand;
    s.thrust = c.thrust;
    s.surf.aileron = c.aileron;
    s.surf.elevator = c.elevator;
    s.surf.rudder = c.rudder;
    s.surf.brake = c.brakeOut;
    s.surf.flap = Math.max(c.flap, 0.6 * (1 - smooth(1, 1.35, c.eas / flight.dynamics.F.ias.slow)) * (1 - c.onWheels));
    s.surf.slat = Math.max(smooth(0, 0.35, c.flap), smooth(0.3, 0.7, c.alpha / c.alphaMax) * (1 - c.onWheels));
    s.surf.nozzle = flight.dynamics.F.psm === 2 ? c.elevator * 0.35 * Math.max(c.highG, s.psm, s.surf.slat) : 0;
    s.inverted = flight.dynamics.loopInverted;
  } else {
    // Wheels, runway model or a stage: a coordinated aircraft on the path it is given.
    const v = Math.max(20, s.tas);
    const turn = ops?.profile ? flight.turnRate || 0 : (G * Math.tan(clamp(s.bank, -1.2, 1.2))) / v;
    const climb = ops?.profile ? flight.pitchRate || 0 : 0;
    s.pathRate.set(Math.cos(s.heading) * climb, -turn, Math.sin(s.heading) * climb);
    s.p = flight.rollRate || 0;
    s.qr = climb;
    s.r = turn;
    s.alpha = s.pitch - Math.atan2(s.vel.y, Math.hypot(s.vel.x, s.vel.z));
    s.beta = s.ny = s.stall = s.buffet = s.highG = s.psm = s.reheat = 0;
    s.n = s.grounded ? 1 : 1 / Math.max(0.35, Math.cos(s.bank));
    s.ax = (flight.airspeedRate || 0) / G;
    s.spool = flight.engineSpool ?? 0;
    s.throttle = flight.enginePower ?? 0;
    s.thrust = 0;
    s.surf.aileron = clamp(s.p * 0.5, -1, 1);
    s.surf.elevator = s.stick.y * 0.5;
    s.surf.rudder = 0;
    s.surf.brake = 0;
    s.surf.flap = s.surf.slat = ops?.flaps ?? 0;
    s.surf.nozzle = 0;
    s.inverted = false;
  }
  readWorld(s, flight);
}

const SWEEP = 0.4; // s the edge of a shadow takes from nose to tail: at any speed one flies it would be less, and nobody would see it
const RACE = [4, 13]; // rad/s the ground below or a wall beside streams past
/** What wheels sink into and jump on. */
const SOFT = new Set(['grass', 'soil', 'sand', 'snow', 'field', 'beach']);
export const onSoftGround = (s) => SOFT.has(s.surface);
/** m/s the wheels roll: the air speed of an aircraft that stands is the wind, and a ship sails under it. 0 in the air. */
export const rollSpeed = ({ grounded, wheels: [left, right], tas }) => (!grounded ? 0 : left.on || right.on ? Math.max(Math.abs(left.spin), Math.abs(right.spin)) : tas);

/** What follows from it: the air, the ground, the pilot's body. The same for a live and for a recorded moment. */
export function completeMotion(s, flight, { mode, around, sky, cloud }) {
  s.frame++;
  s.mode = mode;
  s.k = mercatorScale(flight.latDeg);
  s.airVel.subVectors(s.vel, s.wind);
  s.track = s.vel.lengthSq() > 1 ? Math.atan2(s.vel.x, -s.vel.z) : s.heading;
  s.gamma = Math.atan2(s.vel.y, Math.hypot(s.vel.x, s.vel.z));

  const at = atmosphere(s.pos.y);
  s.rho = at.rho;
  s.oat = at.T;
  s.mach = s.tas / at.a;
  s.qbar = 0.5 * at.rho * s.tas * s.tas;
  s.eas = s.tas * Math.sqrt(at.rho / 1.225);
  s.transonic = smooth(0.9, 0.96, s.mach) * (1 - smooth(1.04, 1.12, s.mach));
  const { ias, ne } = flight.dynamics.F;
  s.speed01 = clamp((s.eas - ias.cruise) / (ne - ias.cruise), 0, 1);

  s.ground = flight.groundElev;
  s.agl = s.pos.y - flight.groundElev;
  s.near = around.near;
  s.nearSide = around.nearSide;
  s.overWater = around.overWater;
  s.low = 1 - smooth(15, 320, Math.min(s.agl, s.near * 1.6));
  s.rush = s.tas / Math.max(8, Math.min(s.agl, s.near));
  // At a hundred feet: nothing at 230 knots, an eighth at 350, half at 500, all of it at 750.
  s.race = lag(s.race, s.grounded ? 0 : smooth(...RACE, s.rush), 2.5, s.dt);
  s.rh = sky?.moisture ?? 0.5;
  s.cloud = sky?.inCloud ?? cloud ?? 0;
  s.rain = sky?.rain ?? 0;
  s.drops = Math.max(s.rain, FINISH_COCKPIT_CFG.drops === true ? 0.5 * s.cloud * waterShare(sky?.tempC ?? 0) : 0); // what strikes the glass: rain, and the water of a cloud, which stays water far below freezing
  const { sweep } = s;
  const sun = sky?.sunEye ?? 1;
  const lit = sun > (sweep.lit ? 0.4 : 0.6) ? 1 : 0;
  if (lit !== sweep.lit) Object.assign(sweep, { was: sweep.lit, lit, at: 0 });
  else sweep.at = Math.min(1, sweep.at + s.dt / SWEEP);
  if (mode === 'replay' || mode === 'rewind' || flight.path == null) Object.assign(s.ride, { x: 0, y: 0, roll: 0, load: 0, lively: 0 });
  if (!flight.world) s.turb = sky?.turb ?? 0;
  // What the pilot's body makes of the load: it builds over a second and leaves more slowly.
  const load = smooth(3, 9, s.n);
  s.strain = lag(s.strain, load, load > s.strain ? 0.9 : 0.5, s.dt);
  s.grey = smooth(0.55, 0.98, s.strain);
}

/**
 * ctx: { mode, cmd (this frame's stick), around (surroundings.js), sky (runtime.sky.air), cloud }.
 * dt is 0 while the world is held: everything stands still.
 */
export function fillMotion(s, flight, dt, ctx) {
  s.dt = dt;
  s.t += dt;
  readAircraft(s, flight, ctx.mode, ctx.cmd);
  completeMotion(s, flight, ctx);
}

const eye = new Vector3();
const forward = new Vector3();
const right = new Vector3();
const up = new Vector3();
const axis = new Vector3();
const last = { epoch: null, inside: false, pos: new Vector3(), eye: new Vector3(), forward: new Vector3(), up: new Vector3() };
const BREAK = Math.cos((25 * Math.PI) / 180);

const READINGS = [-0.1, 0.2]; // where speed and height stand, half heights above the middle (hud-layout.js)
const ends = Array.from({ length: 8 }, () => ({ x: 0, y: 0 }));

/** How far the aircraft reaches left and right of the middle at the height of the readings: its ends on the screen, and the lines between every two of them. */
function reachAside(aside, outline, q, t) {
  outline.forEach((end, i) => {
    axis.fromArray(end).applyQuaternion(q).sub(eye);
    const depth = Math.max(0.5, axis.dot(forward)) * t;
    ends[i].x = axis.dot(right) / depth;
    ends[i].y = axis.dot(up) / depth;
  });
  aside.fill(0);
  const [low, high] = READINGS;
  for (let i = 0; i < outline.length; i++) for (let j = 0; j < i; j++) {
    const [a, b] = ends[i].y < ends[j].y ? [ends[i], ends[j]] : [ends[j], ends[i]];
    if (b.y < low || a.y > high) continue;
    const slope = (b.x - a.x) / Math.max(1e-6, b.y - a.y);
    for (const y of [Math.max(low, a.y), Math.min(high, b.y)]) {
      const x = a.x + slope * (y - a.y);
      aside[0] = Math.max(aside[0], -x);
      aside[1] = Math.max(aside[1], x);
    }
  }
}

/**
 * What the camera of this frame shows. ctx: { camera (relative to anchor), anchor, size (width, height and length of
 * the model, m), outline (where it ends, outline.js), rest { x, halfW }, id, inside, epoch (the warp counter), cut (a film
 * knows by itself whether this frame is a cut, true or false; without it a jump of the eye or the view tells) }.
 */
export function fillView(s, { camera, anchor, size, outline, rest, id, inside, epoch, cut }) {
  const { view } = s;
  const { box, fpv } = view;
  const k = getTrueScaleK();
  const t = Math.tan((camera.fov * Math.PI) / 360);
  camera.updateMatrixWorld();
  const e = camera.matrixWorld.elements;
  eye.set((camera.position.x + anchor.x - s.pos.x) / s.k, camera.position.y - s.pos.y, (camera.position.z + anchor.z - s.pos.z) / s.k);
  forward.set(-e[8], -e[9] * k, -e[10]).normalize();
  up.set(e[4], e[5] * k, e[6]).normalize();
  right.crossVectors(forward, up);

  view.eye.copy(eye);
  view.right.copy(right);
  view.pan = -eye.dot(right) / Math.max(1, eye.length());
  const depth = Math.max(0.5, -eye.dot(forward)) * t;
  box.x = -eye.dot(right) / depth;
  box.y = -eye.dot(up) / depth;
  box.halfW = box.halfH = 0;
  const extend = (x, y, z, size) => {
    axis.set(x, y, z).applyQuaternion(s.q);
    box.halfW += (Math.abs(axis.dot(right)) * size) / (2 * depth);
    box.halfH += (Math.abs(axis.dot(up)) * size) / (2 * depth);
  };
  extend(1, 0, 0, size.width);
  extend(0, 1, 0, size.height);
  extend(0, 0, 1, size.length);
  box.restX = rest.x;
  box.restHalfW = rest.halfW;
  reachAside(box.aside, inside ? [] : outline, s.q, t);

  axis.copy(s.vel.lengthSq() > 25 ? s.vel : forward).normalize();
  const ahead = axis.dot(forward);
  fpv.on = ahead > 0.05;
  fpv.x = fpv.on ? axis.dot(right) / ahead / t : 0;
  fpv.y = fpv.on ? axis.dot(up) / ahead / t : 0;

  view.id = id;
  view.inside = inside;
  view.fovDeg = camera.fov;
  view.near = camera.near;
  // A break is a warp, a seat change, an aircraft or an eye that jumped, or a view that turned faster than anything flies.
  const moved = Math.hypot((s.pos.x - last.pos.x) / s.k, s.pos.y - last.pos.y, (s.pos.z - last.pos.z) / s.k);
  if (last.epoch !== epoch || last.inside !== inside || (cut ?? (moved > 40 + 4 * s.tas * Math.max(s.dt, 0.02) ||
    forward.dot(last.forward) < BREAK || up.dot(last.up) < BREAK || eye.distanceTo(last.eye) > Math.max(6, 0.35 * last.eye.length())))) view.cut++;
  last.epoch = epoch;
  last.inside = inside;
  last.pos.copy(s.pos);
  last.eye.copy(eye);
  last.forward.copy(forward);
  last.up.copy(up);
}
