import { Quaternion, Vector3 } from 'three';

/**
 * One flight core for every aircraft: a point mass with attitude. Gravity, lift, drag, side force and
 * thrust move it; the pilot only asks for load and roll, and the body follows with the airframe's own lag.
 * True metres and seconds, x east, y up, z south. Heading 0 is north, clockwise. Body: right +x, up +y, nose -z.
 *
 * What makes it an arcade game, stated openly:
 *   a turn key asks for sideways g, not for a bank angle;
 *   a side force lends the missing g while the wings are still rolling (F.side, zero in a settled turn);
 *   hands off, it levels itself, from any dive and from all but a steep climb;
 *   brake and pull together lend most of a second wing for as long as the speed lasts (HG);
 *   slow, with burner, brake and full pull, some types leave the envelope and come back (F.psm).
 *
 * What the world does to it comes in from outside, and is nothing at all in still air away from the ground:
 *   wind   m/s, true frame: the air it flies in, gusts included        (../physics/air-mass.js)
 *   twist  rad/s: the roll the air itself imposes, + right             (../physics/air-mass.js)
 *   wheels what the ground pushes back with                            (../physics/wheels.js)
 */
export const G = 9.80665;
/** High-G: lift and lift slope lent, share of the induced drag forgiven, drag added. */
export const HG = { lift: 0.85, slope: 0.35, relief: 1.5, drag: 0.13 };
/** Levelling out of a climb by itself: the least g on the way down, more of it left after a turn, and the s in which the push grows. */
const SETTLE = { least: -1.1, turned: 0.25, sec: 0.5 };

const DEG = Math.PI / 180;
const NOSE = 2; // how briskly a nose goes to where it is held, times what the aircraft follows with. It counts the way the nose still runs on, so that it never goes past
const SHOVE = 14; // 1/s: how soon a push from a wall has done its work
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** First-order follower, the same for any step length. */
export const lag = (x, to, rate, dt) => x + (to - x) * (1 - Math.exp(-rate * dt));
export const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
export const mix = (a, b, k) => a + (b - a) * k;
/** An actuator that needs `sec` for its whole travel of 0..1. */
const slew = (x, to, sec, dt) => x + clamp(to - x, -dt / sec, dt / sec);

/** Standard atmosphere: density, speed of sound, temperature. */
export function atmosphere(h, out = {}) {
  const y = clamp(h, -500, 20000);
  const T = y < 11000 ? 288.15 - 0.0065 * y : 216.65;
  const p = y < 11000 ? 101325 * (T / 288.15) ** 5.25588 : 22632.1 * Math.exp(-(y - 11000) / 6341.6);
  out.rho = p / (287.05 * T);
  out.a = Math.sqrt(1.4 * 287.05 * T);
  out.T = T;
  return out;
}

/** Lift curve: straight to three quarters of the top, a parabola over it, then the flow lets go. */
export function liftCoefficient(a, clmax, cla) {
  if (a < 0) return -liftCoefficient(-a, clmax * 0.7, cla);
  const a1 = (0.75 * clmax) / cla;
  const a2 = (1.25 * clmax) / cla;
  if (a <= a1) return cla * a;
  if (a <= a2) return clmax - ((cla * cla) / clmax) * (a2 - a) ** 2;
  const s = smooth(a2, a2 + 0.22, a);
  return clmax * (1 - 0.38 * s) * (1 - s * 0.5) + s * 0.55 * Math.sin(2 * Math.min(a, Math.PI / 2 + 0.3));
}
export function alphaForLift(cl, clmax, cla) {
  const s = Math.sign(cl) || 1;
  const top = s > 0 ? clmax : clmax * 0.7;
  const y = Math.min(Math.abs(cl), top * 0.9999);
  if (y <= 0.75 * top) return (s * y) / cla;
  return s * ((1.25 * top) / cla - Math.sqrt((top - y) * top) / cla);
}
/** Half a wing at incidence a: its lift, the drag of the flow that has let go, and the share of it that has. */
function half(a, clmax, cla, out) {
  const top = (1.25 * clmax) / cla;
  out.lift = liftCoefficient(a, clmax, cla);
  out.share = smooth(0.92 * top, 1.35 * top, Math.abs(a));
  out.drag = out.share * 1.5 * Math.sin(a) ** 2;
}
/** Compressibility: the slope climbs into the drag rise and falls past Mach 1, the usable lift shrinks, wave drag peaks just above Mach 1. */
export function aeroAt(F, mach, out = {}) {
  const rise = smooth(0.5, 0.9, mach);
  const over = smooth(0.95, 1.5, mach);
  out.cla = F.cla * (1 + 0.16 * rise - 0.34 * over);
  out.clmax = F.clm * (1 - 0.16 * smooth(0.6, 0.95, mach) - 0.34 * over);
  out.cd0 = F.cd0 + F.cdw * smooth(F.mdd, F.mdd + 0.13, mach) * (1 - 0.38 * smooth(1.15, 2.1, mach));
  out.k = F.k * (1 + 1.4 * smooth(0.95, 1.7, mach));
  return out;
}
/**
 * What the levers and the ground make of it. Flaps: more top lift, and the whole curve at lower incidence (`inc`).
 * Near the ground part of the wing's downwash is gone (groundK, as for the induced drag), so the same incidence lifts more.
 */
export function configure(F, ae, { flap = 0, gear = 0, spoiler = 0, agl = Infinity }) {
  const cl = (F.flapCl || 0) * flap;
  const kept = 1 - (F.spoilCl || 0) * spoiler; // what the spoilers leave of the lift
  ae.clmax = (ae.clmax + cl) * kept;
  ae.cla *= kept;
  ae.inc = F.inc + ((F.flapInc ?? 0.95) * cl) / ae.cla;
  ae.cd0 += (F.flapCd || 0) * flap + (F.gearCd || 0) * gear + (F.spoilCd || 0) * spoiler;
  ae.groundK = 1;
  if (agl < F.b) {
    const h = (16 * Math.max(0.2, agl)) / F.b;
    ae.groundK = (h * h) / (1 + h * h);
    ae.cla /= 1 - ae.cla * ae.k * (1 - ae.groundK);
  }
  return ae;
}
/** Newtons for a spool of 0..1 and reheat 0..1. */
export function thrustAt(F, rho, mach, v, spool, reheat = 0) {
  const s = rho / 1.225;
  if (F.eng === 'none') return 0;
  if (F.eng === 'prop') return spool * Math.min(F.dry * s ** 0.5, (0.82 * F.p * s ** F.lapse) / Math.max(8, v));
  const d = s ** F.lapse;
  if (F.eng === 'fan') return spool * F.dry * d * (1 - 0.78 * mach + 0.42 * mach * mach);
  const ram = 1 - 0.1 * mach + 0.24 * mach * mach;
  const intake = F.intake ?? 1.9;
  const limit = 1 - 0.75 * smooth(intake, intake + 0.6, mach);
  return spool * d * limit * (F.dry * Math.min(1.2, ram) + reheat * (F.wet - F.dry) * Math.min(1.7, 1 + 0.34 * mach * mach));
}
/** True airspeed a power preset holds at a height; the burner has none. */
export function presetSpeed(F, preset, at) {
  if (preset === 'boost' && F.eng !== 'none') return Infinity;
  const ias = preset === 'slow' ? F.ias.slow : preset === 'boost' ? F.ias.fast : F.ias.cruise;
  return Math.min(ias / Math.sqrt(at.rho / 1.225), F.mmo * at.a);
}

const right = new Vector3();
const up = new Vector3();
const nose = new Vector3();
const air = new Vector3();
const vHat = new Vector3();
const lift = new Vector3();
const side = new Vector3();
const across = new Vector3();
const acc = new Vector3();
const tmp = new Vector3();
const dq = new Quaternion();
const at = {};
const ae = {};
const left = {};
const starboard = {};
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

/** Heading, pitch and bank of an attitude. At the vertical the last heading decides what bank means. Leaves the body axes in right, up and nose. */
export function readAttitude(q, out) {
  right.set(1, 0, 0).applyQuaternion(q);
  up.set(0, 1, 0).applyQuaternion(q);
  nose.set(0, 0, -1).applyQuaternion(q);
  const h = Math.hypot(nose.x, nose.z);
  if (h > 1e-6) out.heading = Math.atan2(nose.x, -nose.z);
  const c = Math.cos(out.heading);
  const s = Math.sin(out.heading);
  out.pitch = Math.atan2(nose.y, h);
  out.bank = Math.atan2((s * right.x - c * right.z) * nose.y - right.y * h, c * right.x + s * right.z);
}

export class FlightCore {
  constructor(F) {
    this.F = F;
    this.pos = new Vector3();
    this.vel = new Vector3(0, 0, -F.ias.cruise);
    this.wind = new Vector3();
    this.twist = 0;
    this.wheels = this.hull = null; // an Undercarriage and a Hull, for an aircraft that can touch the ground
    this.board = null; // a DeckGear, for one with a hook (../physics/deck.js)
    this.onWheels = 0; // 1 from the first wheel (or the belly) on the ground to the last one off it, over a third of a second
    this.tipRoom = Infinity; // rad: the bank that would put a wingtip on the ground
    this.flapTo = this.gearTo = this.spoilerTo = this.reverseTo = 0; // levers, 0..1
    this.q = new Quaternion();
    this.heading = this.pitch = this.bank = 0;
    this.pathRate = new Vector3(); // how fast the velocity itself turns, rad/s
    this.shove = new Vector3(); // m/s still to come from something it has brushed against (../physics/graze.js)
    this.agl = this.ceiling = Infinity;
    this.reset();
  }
  reset() {
    this.p = this.qr = this.r = 0; // body rates: roll right, nose up, nose right
    this.alpha = this.beta = this.ny = this.ax = this.mach = this.qbar = this.eas = this.thrust = 0;
    this.n = this.nz = 1;
    this.t = this.idle = this.still = this.leant = this.stall = this.tornShare = this.buffet = this.brakeOut = this.psm = this.highG = this.reheat = this.sideG = this.turnG = this.drag = 0;
    this.aileron = this.elevator = this.rudder = 0; // -1..1: rolls right, nose up, nose right
    this.foot = 0; // rad/s2 of yaw the pilot's foot holds against the propeller
    this.demand = this.spool = this.trim = 0.3; // trim: the power the ailerons are trimmed for
    this.alphaMax = 0.4;
    this.spare = 1;
    this.excess = 0.2;
    this.pathRate.set(0, 0, 0);
    this.shove.set(0, 0, 0);
    this.kept = this.recovering = false;
    this.down = false; // on its wheels or its belly
    this.flap = this.flapTo; // 0 clean, 1 landing
    this.gear = this.gearTo; // 0 up, 1 down
    this.spoiler = this.reverse = 0;
    this.wheels?.reset();
    this.hull?.reset();
    this.board?.reset();
  }
  /** Speed v along heading and climb angle gamma, wings at `bank`. `pitch` is the nose; without it the wing starts trimmed for that turn. */
  set(v, heading = 0, gamma = 0, y = this.pos.y, bank = 0, pitch = null) {
    this.pos.y = y;
    this.vel.set(Math.sin(heading) * Math.cos(gamma), Math.sin(gamma), -Math.cos(heading) * Math.cos(gamma)).multiplyScalar(v);
    atmosphere(y, at);
    this.flap = this.flapTo;
    this.gear = this.gearTo;
    configure(this.F, aeroAt(this.F, v / at.a, ae), this);
    const n = Math.cos(gamma) / Math.max(0.3, Math.cos(bank));
    const trim = alphaForLift((n * this.F.m * G) / (0.5 * at.rho * v * v * this.F.S), ae.clmax, ae.cla) - ae.inc;
    this.q.setFromAxisAngle(Y, -heading).multiply(dq.setFromAxisAngle(X, pitch ?? gamma)).multiply(dq.setFromAxisAngle(Z, -bank));
    if (pitch == null) this.q.multiply(dq.setFromAxisAngle(X, trim));
    this.reset();
    this.eas = v * Math.sqrt(at.rho / 1.225);
    this.nz = this.n = n;
    readAttitude(this.q, this);
    return this;
  }
  get speed() { return this.vel.length(); }
  get gamma() { return Math.atan2(this.vel.y, Math.hypot(this.vel.x, this.vel.z)); }

  /**
   * One step. cmd: { turn, pitch, roll } -1..1 (right, back, right), brake and power 0..1, preset 'slow' 'cruise' 'boost', recover,
   *   pilot   true: no levelling, no lent side force, and the classics can be pulled past the stall
   *   climb   path angle the levelling aims for (the arrival trim, a climb-out, the flare), rad; climbRate how fast that angle moves, rad/s
   *   lateral   most sideways g a turn key gets, for turns near the ground
   *   align   { heading, k }: the feet hold the nose there against the wind, k 0..1 (the last metres of a landing)
   *   nose    { to rad, rate rad/s }: hold the nose there instead of a load, and go there no faster (a take-off, ../physics/crew.js); a pull outranks it
   *   approach  equivalent airspeed to hold instead of the preset's, m/s
   *   lever   thrust lever 0..1 instead of a speed, for whoever stands on the wheels
   *   ease    g the wing is let go by: after a touchdown it has done its work
   *   carry   g the air between the wings and the ground lends on top of the levelling (adapter.js)
   *   fly     { right, up } in g instead of the stick: autopilot, ghosts, course bots; with `load` (g, may push) they only say which way the lift points
   *   guide   { right, up, load, share }: a hand that helps (GAME), so much of the way from what the pilot asks for to this
   *   speed   { to, accel }: hold this true airspeed whatever the engine can do (escorts)
   */
  step(dt, cmd) {
    const F = this.F;
    this.t += dt;
    readAttitude(this.q, this);
    atmosphere(this.pos.y, at);
    air.subVectors(this.vel, this.wind);
    const v = Math.max(5, air.length());
    vHat.copy(air).multiplyScalar(1 / v);
    const alpha = (this.alpha = Math.atan2(-vHat.dot(up), vHat.dot(nose)));
    const beta = (this.beta = Math.asin(clamp(vHat.dot(right), -1, 1)));
    const mach = (this.mach = v / at.a);
    this.qbar = 0.5 * at.rho * v * v;
    this.eas = v * Math.sqrt(at.rho / 1.225);
    const qS = this.qbar * F.S;
    const W = F.m * G;
    this.flap = slew(this.flap, this.flapTo, F.flapSec, dt);
    this.gear = slew(this.gear, this.gearTo, F.gearSec, dt);
    this.spoiler = slew(this.spoiler, this.spoilerTo, 0.4, dt);
    this.reverse = slew(this.reverse, this.reverseTo, 1.2, dt);
    const w = this.onWheels;
    const flying = 1 - w;
    const { inc, groundK } = configure(F, aeroAt(F, mach, ae), this);
    const aStall = (this.alphaMax = (1.25 * ae.clmax) / ae.cla - inc);
    const { bank } = this;
    const gamma = this.gamma;
    const steep = Math.abs(gamma);
    const fin = F.fin ?? 1;

    const auth = clamp((this.qbar / (0.5 * 1.225 * F.ias.slow ** 2)) * 0.85, 0.12, 1);
    const stiff = 1 - 0.45 * smooth(F.ne * 0.72, F.ne * 1.05, this.eas) * (F.eng === 'prop' ? 1.3 : 0.6);

    // ---- what the pilot asks for: a load and a bank --------------------------
    const pull = clamp(cmd.pitch || 0, -1, 1);
    const roll = clamp(cmd.roll || 0, -1, 1);
    const turn = clamp(cmd.turn || 0, -1, 1);
    const brake = cmd.brake || 0;
    const assist = !cmd.pilot;
    if (cmd.recover) this.recovering = true;
    if (Math.max(Math.abs(pull), Math.abs(roll), Math.abs(turn)) > 0.12 || cmd.fly || (Math.abs(bank) < 0.02 && steep < 0.01)) this.recovering = false;
    const recovering = this.recovering;
    this.idle = Math.abs(pull) > 0.04 ? 0 : this.idle + dt;
    this.still = pull || roll || turn ? 0 : this.still + dt;
    this.leant = Math.max(Math.abs(bank), this.leant * Math.exp(-0.5 * dt));
    const clean = this.gear < 0.5 && !w; // High-G and post-stall are for a clean aircraft
    this.highG = lag(this.highG, F.nhi && clean && brake > 0.5 && pull > 0.5 ? 1 : 0, 7, dt);
    if (F.psm && clean && !this.psm && brake > 0.5 && cmd.preset === 'boost' && pull > 0.85 && this.eas < 155 && this.eas > 45) this.psm = 1e-3;
    if (this.psm) this.psm = pull < 0.4 || (F.psm === 1 && alpha > 1.75) ? 0 : this.psm + dt;

    const nAvail = (qS * ae.clmax * F.lim * (1 + HG.lift * 1.16 * this.highG)) / W;
    const nTop = Math.max(0.35, Math.min(F.nmax + ((F.nhi ?? F.nmax) - F.nmax) * this.highG, nAvail));
    this.spare = Math.max(0, nTop - 1); // g the wing has left for the pilot
    // A push has the lower side of the same wing; helped, not much more than the pull has, or nobody holds a line when it is slow.
    const nLow = Math.max(F.nmin, -0.7 * nAvail, assist ? 0.8 - 1.3 * this.spare : -Infinity);
    // Straight down there is no upside-down: whichever way the belly points, a pull leads out.
    const inverted = Math.abs(bank) > 1.75 && (gamma > -1.1 || !!pull || !!turn || !!roll);
    // Slow aircraft bank less on their own, and may use nearly all of the wing for it.
    const share = F.steer + (0.92 - F.steer) * (1 - smooth(2.5, 6, nTop));
    const steerG = clamp(share * nTop, 1.12, 1 / Math.cos(F.bank * DEG));
    // With the feet holding the nose on a runway the wing into the wind carries what the side force takes.
    const slipG = cmd.align ? (cmd.align.k * 0.9 * fin * beta * qS) / W : 0;
    const latG = turn * Math.min(cmd.lateral ?? Infinity, Math.sqrt(steerG * steerG - 1)) * flying + slipG;
    let want = clamp(Math.atan(latG), -this.tipRoom, this.tipRoom);
    // Hands off: carry the aircraft round the turn it is in, and ease the path back to level.
    let hold = Math.cos(gamma) / (roll || inverted ? 1 : Math.max(Math.cos(F.bank * DEG) * 0.97, Math.cos(bank)));
    // Slow and nose-high the engines carry part of the weight; the wing need not.
    if (!inverted) hold -= ((this.thrust * Math.sin(alpha)) / W) * (1 - smooth(0.6, 0.9, this.eas / F.ias.cruise));
    if ((assist || recovering) && !roll && !inverted) {
      if (F.eng === 'none' && !cmd.approach) {
        // A sailplane trims for speed: the preset is a glide speed, paid for in height. Its path is the one through the air: what rises takes it along.
        const glide = clamp((v - presetSpeed(F, cmd.preset, at)) * 0.022 - this.drag / W, -0.42, 0.3);
        hold += (clamp(glide - Math.asin(vHat.y), -0.3, 0.3) * 1.3 * v * smooth(0.1, 0.8, this.idle)) / G;
      } else {
        // No faster than the aircraft can follow, or a heavy one swings about its path for half a minute.
        const quick = Math.min(2.2, 0.75 / (1 / F.ka + 1 / (F.wq * auth * stiff)));
        const rate = clamp(((cmd.climb || 0) - gamma) * quick + (cmd.climbRate || 0), -0.42, 0.42);
        const g = clamp((rate * v) / G, nLow - 1, (recovering ? 0.8 : 0.42) * F.nmax);
        // Down from a climb an aircraft settles: its pilot is lifted off the seat, not thrown into the straps, and the push comes and goes softly. The hands of the landing keep their own grip.
        const settles = g < 0 && !recovering && !cmd.approach && !cmd.climbRate && this.gear < 0.5;
        const least = Math.min(-0.2, Math.max(mix(SETTLE.least, SETTLE.turned, smooth(0.4, 0.9, this.leant)), 1 - 0.5 * (F.nmax - 1)) - hold); // the most of a push, g from here
        const push = settles ? least * Math.tanh(g / least) : g;
        // A steep climb goes on for a moment when the stick is let go, then the nose comes down by itself: a beginner who has pulled too long is not carried off into the sky.
        const far = recovering || gamma < 0 ? 0 : smooth(0.62, 1.05, steep);
        hold += push * (smooth(0, settles ? SETTLE.sec : 0.25, this.idle) * (1 - far) + smooth(0.9, 2.2, this.idle) * far);
      }
    }
    // A classic flown by its pilot is trimmed for a speed: left alone in a dive it comes out as the speed builds.
    else if (F.over && this.wheels && !assist && !recovering && !roll && !inverted && gamma < 0) {
      const trim = cmd.preset === 'slow' ? F.ias.slow : F.ias.cruise * (cmd.preset === 'boost' ? 1.25 : 1);
      hold += clamp(0.6 * ((this.eas / trim) ** 2 - 1.15), 0, 1.6) * smooth(0, 0.15, -gamma) * smooth(0.3, 1.2, this.idle);
    }
    if (inverted && !roll) hold = Math.cos(gamma) * Math.cos(bank);
    hold = clamp(hold - (cmd.ease || 0) + (cmd.carry || 0), nLow, nTop);
    let nCmd = pull >= 0 ? hold + pull * Math.max(0, nTop - hold) : hold + pull * (hold - nLow);
    if (cmd.fly) {
      // When the wing cannot give both, height wins.
      let { right: x, up: y } = cmd.fly;
      const { load } = cmd.fly;
      if (load == null && Math.hypot(x, y) > nTop) {
        y = clamp(y, -nTop, nTop * 0.985);
        x = Math.sign(x) * Math.sqrt(Math.max(0, nTop * nTop - y * y));
      }
      nCmd = clamp(load ?? Math.hypot(x, y), F.nmin, nTop);
      want = Math.atan2(x, y);
    } else if (turn && pull > 0 && !inverted) {
      // A turn key and a pull mean a hard level turn, so the bank follows the load. A half-hearted
      // turn with a pull stays a climbing turn: that is what a mouse asks for.
      const levelBank = Math.acos(clamp((Math.cos(gamma) - 1.1 * gamma) / Math.max(1.05, nCmd), -0.2, 0.985));
      want = Math.sign(turn) * (Math.abs(want) + (Math.max(Math.abs(want), levelBank) - Math.abs(want)) * smooth(0.35, 0.9, Math.abs(turn)));
    }
    if (cmd.guide && !cmd.fly) {
      const { right: x, up: y, load, share: part } = cmd.guide;
      nCmd += part * (clamp(load, F.nmin, nTop) - nCmd);
      want += part * wrap(Math.atan2(x, y) - want);
    }
    // The lent g: what the turn asks for less what the wing delivers this moment. It never works against a pull.
    const miss = latG - this.turnG;
    const lent = assist && !roll && !cmd.fly && !inverted && !this.psm && !this.kept
      ? (1 - (cmd.guide?.share ?? 0)) * clamp(miss, -F.side, F.side) * (miss * turn < 0 ? 1 - smooth(0.05, 0.4, pull) : 1) * clamp(this.eas / F.ias.cruise, 0.35, 1) * (1 - smooth(0.7, 1.1, steep)) * flying : 0;
    this.sideG = lag(this.sideG, lent, 22, dt);

    // ---- control law: body rates chase the request with the airframe's own lag ----
    const stallAt = aStall * 0.97 * (1 + (HG.lift - HG.slope) * this.highG);
    const stalling = alpha > stallAt && !this.psm && w < 0.5;
    let aCmd = alphaForLift((nCmd * W) / Math.max(1, qS), ae.clmax * (1 + HG.lift * this.highG), ae.cla * (1 + HG.slope * this.highG)) - inc;
    if (F.over && !assist && pull > 0.9 && nTop >= nAvail) aCmd = aStall * F.over;
    const qMax = F.qmax * DEG * (1 + 0.45 * this.highG);
    // A tailplane behind a torn wing has less to push against.
    let qCmd = this.psm ? 118 * DEG : this.pathRate.dot(right) + clamp(F.ka * (aCmd - alpha), -qMax, qMax) * (1 - 0.75 * this.tornShare);
    if (cmd.nose && !pull) {
      const round = (G / v) * Math.tan(clamp(bank, -1.1, 1.1)) * Math.sin(bank); // what keeps it there in a turn
      qCmd = clamp(NOSE * (F.wq * auth * stiff * (cmd.nose.to - this.pitch) - this.qr + round), -cmd.nose.rate, cmd.nose.rate) + round;
    }
    if (stalling) qCmd -= 0.5 * smooth(aStall * 0.97, aStall * 1.25, alpha) * (F.over ? 1 : 0.4);

    const pTop = F.roll * DEG * clamp(this.eas / (F.ias.cruise * 0.8), 0.25, 1) * (1 - 0.35 * smooth(0.95, 1.25, mach)) * stiff;
    let pCmd;
    if (roll) {
      pCmd = roll * pTop;
      this.kept = true;
    } else {
      // Never roll against a pull that goes over the top: a loop stays a loop, and a rolled aircraft keeps
      // its bank while the stick is back. Left alone for a second and a half, an inverted one rights itself.
      const loading = Math.abs(pull) > 0.12 && (inverted || steep > 0.85 || this.kept);
      if (turn || Math.abs(pull) < 0.05) this.kept = false;
      if (inverted && !turn && !cmd.fly && !recovering && !(assist && this.still > 1.5)) want = Math.PI * Math.sign(bank);
      const error = wrap(want - bank) * F.wp;
      if (cmd.fly) pCmd = clamp(error * 0.6, -pTop, pTop);
      else if (loading && !turn) pCmd = 0;
      else pCmd = clamp(error * 0.5, -pTop * 0.85, pTop * 0.85) * (turn ? 1 : 1 - smooth(1.15, 1.4, steep));
    }
    if (!this.wheels) {
      this.stall = lag(this.stall, stalling ? smooth(aStall * 0.97, aStall * 1.2, alpha) : 0, 5, dt);
      pCmd += this.stall * (F.over ? 1.1 : 0.25) * Math.sin(this.t * 2.3 + Math.sign(bank || 1)); // a wing drops
    }
    // Ailerons in torn air find little to push against, and nothing holds a bank there.
    if (this.tornShare) pCmd = pCmd * (1 - smooth(0.04, 0.3, this.tornShare)) + 0.12 * turn * pTop;
    this.aileron = lag(this.aileron, clamp((1.5 * (pCmd - this.p) + 0.3 * this.p) / pTop, -1, 1), 30, dt);
    this.elevator = lag(this.elevator, clamp((1.2 * (qCmd - this.qr) + 0.3 * this.qr) / qMax + (0.35 * alpha) / aStall, -1, 1), 30, dt);
    // On the wheels only what the air moves over the tail and the ailerons still works.
    const wind = Math.min(1, (this.eas / (0.7 * F.ias.slow)) ** 2);
    const damping = F.wp * mix(0.35 + 0.65 * auth, 0.4 * wind, w);
    this.p = lag(this.p, pCmd, damping, dt) + 0.4 * F.wp * wind * this.twist * dt;
    const nodding = this.qr;
    this.qr = lag(this.qr, qCmd, F.wq * (this.psm ? 1 : auth * stiff), dt);
    if (w > 0 && !(cmd.nose && !this.wheels.touching)) this.qr = mix(this.qr, (this.wheels.touching || !this.hull.touching ? this.wheels : this.hull).nod(this, nodding, pull, dt), w);
    // Roll about the direction of flight, not the fuselage: at a high angle of attack the nose swings with it.
    const adverse = 0.05 * smooth(12, 20, F.b) * (F.m < 1500 ? 1 : 0.25);
    let rCmd = -this.pathRate.dot(up) + this.p * (Math.tan(clamp(alpha, -0.7, 0.7)) - adverse) * (1 - smooth(0.04, 0.3, this.tornShare)) + 2.6 * fin * beta;
    rCmd += 1.1 * turn * this.tornShare; // in a stall the feet do what the ailerons cannot
    if (cmd.align) rCmd += cmd.align.k * (clamp(1.8 * wrap(cmd.align.heading - this.heading), -0.3, 0.3) - 2.6 * fin * beta);
    if (w > 0) rCmd = mix(rCmd, this.wheels.yaw + this.wheels.vane * beta * wind, w);
    this.rudder = lag(this.rudder, clamp(2 * (rCmd - this.r) - 2 * this.foot, -1, 1), 20, dt);
    this.r = lag(this.r, rCmd, F.wr * mix((0.3 + 0.7 * auth) * (1 - 0.6 * this.tornShare), Math.max(wind, this.wheels?.feet ?? 0), w), dt);
    if (F.prop && this.wheels) this.propeller(F, assist, dt);
    const uneven = this.wheels ? this.halves(alpha + inc, ae.clmax * (1 + HG.lift * this.highG), ae.cla * (1 + HG.slope * this.highG), v, damping, qS, assist ? 0.3 : 1, dt) : 0;

    // ---- drag and power --------------------------------------------------------
    const cl = liftCoefficient(alpha + inc, ae.clmax * (1 + HG.lift * this.highG), ae.cla * (1 + HG.slope * this.highG)) + uneven;
    const separated = smooth(aStall * 0.9, aStall * 1.5, Math.abs(alpha));
    this.brakeOut = lag(this.brakeOut, Math.max(brake, this.psm ? 1 : 0), 4, dt);
    // The airbrake: a pull of up to brakeG at cruise speed, more at higher speed, folded back by the air past twice that.
    const brakeG = clamp(F.nmax / 7, 0.3, 1.3);
    const braking = this.brakeOut * (1 - 0.75 * this.highG) * brakeG * W * Math.min(1.8, this.qbar / (0.6125 * F.ias.cruise ** 2));
    const cd = ae.cd0 + (groundK * ae.k * cl * cl) / (1 + HG.relief * this.highG)
      + (F.khi * Math.max(0, Math.abs(cl) - 0.8) ** 2) / (1 + 2 * this.highG) + separated * 1.5 * Math.sin(alpha) ** 2 + 1.1 * beta * beta + this.highG * HG.drag;
    this.drag = qS * cd + braking;
    // The brake asks for the slow speed while it is held; the right trigger for more than cruise.
    const target = cmd.approach ? cmd.approach / Math.sqrt(at.rho / 1.225)
      : presetSpeed(F, cmd.preset, at) * (1 + 0.6 * (cmd.power || 0)) * (1 - brake * (1 - F.ias.slow / F.ias.cruise));
    const dry = thrustAt(F, at.rho, mach, v, 1);
    this.excess = (dry - this.drag) / W; // the climb the engines can carry at this speed
    const tooFast = smooth(F.ne * 0.955, F.ne * 1.01, this.eas);
    let burn = 0;
    if (cmd.lever != null) {
      this.demand = cmd.lever;
      burn = F.eng === 'ab' && cmd.lever > 0.95 ? 1 : 0;
    } else if (cmd.speed) this.demand = clamp(0.3 + (cmd.speed.to - v) / 40, 0.05, 1);
    else if (cmd.preset === 'boost') {
      burn = F.eng === 'ab' ? 1 - tooFast : 0;
      this.demand = 1 - tooFast * (F.tame ?? 0.75);
    } else this.demand = dry > 0 ? clamp((this.drag + 0.75 * W * Math.sin(gamma) + F.m * 0.32 * (target - v)) / dry, 0.04, 1) : 0;
    if (!cmd.speed && !w && v > target + 6) this.brakeOut = Math.max(this.brakeOut, smooth(6, 40, v - target) * 0.8);
    this.spool = lag(this.spool, this.demand, 1 / ((this.demand > this.spool ? F.up : F.down) || 1), dt);
    this.reheat = lag(this.reheat, burn * smooth(0.7, 0.95, this.spool), 3.5, dt);
    this.thrust = thrustAt(F, at.rho, mach, v, this.spool, this.reheat) * (1 - (1 + (F.rev || 0)) * this.reverse);

    // ---- forces and motion -------------------------------------------------------
    lift.copy(up).addScaledVector(vHat, -up.dot(vHat)).normalize();
    side.copy(right).addScaledVector(vHat, -right.dot(vHat)).normalize();
    acc.copy(lift).multiplyScalar((qS * cl) / F.m).addScaledVector(side, (-qS * 0.9 * fin * beta) / F.m);
    if (cmd.speed) acc.addScaledVector(vHat, clamp((cmd.speed.to - v) * 1.2, -cmd.speed.accel, cmd.speed.accel) + G * vHat.y);
    else acc.addScaledVector(vHat, -this.drag / F.m).addScaledVector(nose, this.thrust / F.m);
    across.crossVectors(vHat, Y).normalize();
    this.turnG = (lift.dot(across) * qS * cl) / W;
    acc.addScaledVector(across, this.sideG * G);
    if (this.wheels) {
      const rolls = this.wheels.step(this, acc, dt);
      const lies = this.hull.step(this, acc, dt);
      this.board?.step(this, acc, dt);
      this.down = rolls || lies;
      const on = lag(w, +this.down, this.down ? 8 : 5, dt);
      this.onWheels = on < 0.004 ? 0 : on;
    }
    if (this.shove.lengthSq() > 1e-3) {
      acc.addScaledVector(this.shove, SHOVE);
      this.shove.multiplyScalar(1 - SHOVE * dt);
    }
    this.nz = acc.dot(up) / G;
    this.ny = acc.dot(right) / G;
    this.ax = this.wheels?.parked ? 0 : acc.dot(vHat) / G; // brakes that hold against full power: nobody feels a push
    this.n = lag(this.n, this.nz, 30, dt);
    acc.y -= G;
    this.pathRate.crossVectors(vHat, acc).multiplyScalar(1 / v);
    this.vel.addScaledVector(acc, dt);
    if (this.wheels?.parked) this.wheels.hold(this);
    this.pos.addScaledVector(this.vel, dt);
    const spin = Math.hypot(this.qr, this.r, this.p);
    if (spin > 1e-9) this.q.multiply(dq.setFromAxisAngle(tmp.set(this.qr / spin, -this.r / spin, -this.p / spin), spin * dt)).normalize();
    this.buffet = lag(this.buffet, flying * Math.max(smooth(aStall * 0.72, aStall * 0.98, alpha),
      0.8 * smooth(F.mdd + 0.02, F.mdd + 0.06, mach) * (1 - smooth(1.02, 1.1, mach)), smooth(F.ne, F.ne * 1.12, this.eas)), 8, dt);
  }

  /**
   * What a propeller does besides pulling: its wash strikes the fin and the blade that goes down bites more, so the nose
   * swings to the left; its torque rolls the aircraft the same way; and it is a gyroscope. The pilot's foot and trim take
   * that up within a second, so in the air one feels every change of power and no more. On the wheels it is there all
   * along; helped, the foot is quick there too.
   */
  propeller({ prop, ias }, assist, dt) {
    const wash = this.spool / (1 + (this.eas / (0.6 * ias.cruise)) ** 2);
    const yaw = prop.gyro * this.qr - prop.swing * wash * (0.7 + 2 * clamp(this.alpha, 0, 0.2));
    this.foot = lag(this.foot, yaw * (assist ? 1 : 1 - this.onWheels), 1.1, dt);
    this.r += (yaw - this.foot) * dt;
    this.trim = lag(this.trim, this.spool, 1.6, dt);
    this.p -= prop.torque * (this.spool - this.trim) * dt;
  }

  /**
   * The wing as two halves. Rolling, one of them sinks and meets the air at more incidence, the other at less. On the
   * straight part of the lift curve the difference is the damping every wing has, and the roll law has that already.
   * Past it the sinking half loses lift while the rising one gains, drags more and pulls the nose round. A wing drop, a
   * spin and the way out of it are that and no more. Nothing at all while the flow holds.
   * wild: 1 as it is, less for a helped pilot, whose wing nods and never throws him.
   * Returns what the mean lift coefficient of both differs from that of the middle.
   */
  halves(a, clmax, cla, v, damping, qS, wild, dt) {
    const { F } = this;
    const top = (1.25 * clmax) / cla;
    // Computers and limiters keep the others off that part of the curve; thrown past it, they fall like anybody.
    const loose = (F.over ? 1 : smooth(1.02 * top, 1.2 * top, a)) * (this.psm ? 0 : 1) * (1 - this.onWheels);
    this.tornShare = 0;
    if (!loose || Math.abs(a) < 0.6 * top) {
      this.stall = lag(this.stall, 0, 6, dt);
      return 0;
    }
    const y = 0.21 * F.b;
    const c = Math.cos(a);
    const s = Math.sin(a);
    // Round the flight path, not round the fuselage: that is where the wing sinks and rises. dp is how far the air
    // comes from below on the right half and from above on the left one, dr how much faster the left one flies.
    const dp = clamp(((this.p * c + this.r * s) * y) / v, -0.8, 0.8);
    const dr = clamp(((this.r * c - this.p * s) * y) / v, -0.5, 0.5);
    const skew = F.eng === 'prop' ? -0.004 - 0.012 * this.spool : 0.004; // no two wings are alike, and a propeller twists
    half(a + dp + skew, clmax, cla, starboard);
    half(a - dp - skew, clmax, cla, left);
    const share = 0.5 * loose * (starboard.share + left.share);
    this.stall = lag(this.stall, share, 8, dt);
    this.tornShare = share * wild;
    if (!share) return 0;
    const cd = Math.cos(dp);
    const sd = Math.sin(dp);
    const fast = (1 + dr) ** 2;
    const slow = (1 - dr) ** 2;
    const { k2 } = this.wheels;
    // Lift stands across the air each half meets, drag along it: a falling half is held up by its own drag, and its lift leans forward.
    const lifts = (left.lift * cd - left.drag * sd) * fast - (starboard.lift * cd + starboard.drag * sd) * slow;
    const drags = (starboard.drag * cd - starboard.lift * sd) * slow - (left.drag * cd + left.lift * sd) * fast;
    const much = smooth(0, 0.25, share) * wild * dt;
    const l = (damping * v * lifts) / (2 * cla * y);
    const n = (qS * y * drags) / (2 * F.m * k2[1]);
    const { p, qr, r } = this;
    this.p += (l * c + damping * p - (n * s * k2[1]) / k2[2]) * much;
    this.r += ((l * s * k2[2]) / k2[1] + n * c) * much;
    // Spinning, the mass out in nose and tail wants to lie flat and holds the nose up; the tailplane pushes it down.
    this.qr += (((k2[1] - k2[2]) / k2[0]) * p * r - 2.2 * (qS / (F.m * G)) * Math.max(0, a - top)) * much;
    this.p += ((k2[0] - k2[1]) / k2[2]) * qr * r * much;
    this.r += ((k2[2] - k2[0]) / k2[1]) * p * qr * much;
    return loose * (0.5 * (starboard.lift + left.lift) - liftCoefficient(a, clmax, cla));
  }

  /** Keep the climb between two rates (m/s), bending path and nose together, so that the wing never notices. */
  bend(lo, hi) {
    const y = clamp(this.vel.y, lo, hi);
    if (y === this.vel.y) return;
    const v = this.vel.length();
    const flat = Math.hypot(this.vel.x, this.vel.z);
    const to = Math.sqrt(Math.max(0, v * v - y * y));
    vHat.copy(this.vel).normalize();
    if (flat > 1e-3) this.vel.set((this.vel.x * to) / flat, y, (this.vel.z * to) / flat);
    else this.vel.set(Math.sin(this.heading) * to, y, -Math.cos(this.heading) * to);
    this.q.premultiply(dq.setFromUnitVectors(vHat, tmp.copy(this.vel).normalize())).normalize();
  }
}
