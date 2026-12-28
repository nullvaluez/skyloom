import { Euler, Quaternion, Vector3 } from 'three';
import { atmosphere } from '../../flight/core.js';
import { DEG, clamp, lag, mix, smooth, soft, turn, wrap } from '../calc.js';
import { lensFor } from '../eye.js';
import { stepLevel, stepRun } from '../holding.js';
import { OVER, RIDE, RUSH, actOf, during, overAt, rushTake } from './acts.js';
import { partsAt } from './doors.js';
import { wayDown } from './down.js';
import { lookOf } from './looks.js';
import { KT, blowAt, mayLeave, pressed } from './rules.js';
import { createHolds } from './holds.js';
import { createRefusal } from './refusal.js';
import { createShake } from './shake.js';
import { rowOf } from './table.js';

/**
 * Out of one's own aircraft, each in its own way: may one, what the aircraft does about it when not, the way to its door, the door, the edge. service.js asks it for everything between the
 * first J and the leap; what it tells the others stands in runtime.foot.exit (stage.js draws it, noise.js sounds it, the lamp of a run-in goes by foot.run).
 */
const ASKED = 9; // s a refusal is remembered: J within them, and the aircraft does it by itself
const PULLS = 0.42; // s J is held until that is the handle of the seat, not a tap
const SEES = 2.3; // s after the leap the eyes stay with the aircraft
const BLIND = 0.6; // m
const ROUND = 2.6; // rad/s at most, for whoever comes round again
const NOSE = 0.055, DECK = 6.5 * DEG; // rad the nose stands over the path (away.js); of a C-17 that drops people
const euler = new Euler(), v = new Vector3(), q = new Quaternion(), tumbles = new Quaternion(), air = {};

export function createExit({ runtime, foot, S, E, J, jet, drawn, hands, say }) {
  const X = { on: false, phase: 'seat', t: 0, at: 0, row: null, act: null, down: null, rush: null, feels: { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, lens: 0, heading: 0 }, H: null, id: null }, shake = createShake(), holds = createHolds(), refusal = (foot.refuses ??= createRefusal(runtime)), from = new Vector3(), lies = new Quaternion(), body = new Quaternion(), pose = { x: 0, y: 0, z: 0 }, o = {}, eye = [], look = [];
  let asked = -99, does = null, told = 0, blink = 0, spent = 0, gone = 0;

  const flies = () => { const { flight } = runtime, y = flight.pos.y; return { y, ground: flight.groundElev ?? 0, ias: flight.speed * Math.sqrt(atmosphere(y, air).rho / 1.225) * KT }; };
  /** May he leave now? { ok, why, cure }: two short lines, for whoever asks. */
  const may = () => mayLeave(runtime.flight.cfg.aircraftId, flies());
  /** J in the seat: true when it goes. The first time that it does not one hears why, the second time the aircraft sees to it. */
  function asks() {
    const m = may(), now = performance.now() / 1000; does = null;
    if (m.ok || now - asked < ASKED) { asked = -99; does = m.does; refusal.drop(); return true; }
    asked = now; refusal.tell(m, ASKED); return false;
  }
  const told_ = foot.exit = { open: 0, light: '', kind: '', phase: 'seat', id: null, set: null, there: 0, day: 0, lamps: 1, parts: null, leaf: null, mist: null, moves: 0, inside: false, dark: 0, blast: 0, over: null, sits: 0, blind: 0 }; // over: how he turns head over heels, sits: 0..1 the seat is still under him, blind: m in which he does not see into his own clothes; for his own body (kit/self.js)

  /** To a house the aircraft is put on its run in this blink (service.js cut); who sits in his cockpit already gets one for it. A seat goes sooner than a man climbs: its run is the shorter one, also when he takes the handle only now. */
  const runs = (again) => { if (!foot.run?.cut || !inDoor()) return; foot.run.cut(X.act.seat ? 0.1 : X.act.sec, tas(X.row.leaves, S.run.line.y), again); blink = 1; };
  /** From the picture that is there. start: { x, y, z, yaw, pitch, fov } in the axes of the aircraft's course. */
  function begin(start) {
    const id = S.id, row = rowOf(id), l = lookOf(id), act = actOf(id, does?.seat && 'seat'); asked = -99;
    Object.assign(X, { on: true, id, row, act, phase: act ? 'rush' : 'old', t: 0, at: 0, start, H: { ...S.H }, down: null, open: 0, cues: 0, mist: 0, flown: 0, left: 0, pressed: pressed(row, jet.y), parted: false, turns: { yaw: 0, pitch: 0 }, pulls: 0, rolled: 0 }); gone = spent = 0;
    if (!act) return false;
    X.lens = lensFor(act.fov ?? 60, S.aspect);
    const falls = does && !does.seat && jet.y - does.y > 60; if (does && !does.seat) { X.down = wayDown({ y0: jet.y, y1: Math.min(jet.y, does.y), v0: jet.speed, v1: tas(row.leaves, does.y) }); X.phase = 'down'; if (falls) say('exit', { what: 'dive' }); }
    X.near = Math.hypot(start.x - S.eye[0], start.y - S.eye[1], start.z - S.eye[2]) < 1.2; X.rush = arrives(start); X.from = null; if ((l.cab || act.seat) && X.near) { X.rush.sec = 0; X.from = { yaw: start.yaw, pitch: start.pitch }; if (!X.down) X.phase = 'act'; if (act.gets === 0) blink = 1; }
    Object.assign(told_, { id, kind: row.way, set: act.seat ? null : l.set, cab: !!l.cab, there: 0, open: 0, light: 'red', phase: X.phase, parts: null, day: 0, lamps: 1, inside: false }); J.begin({ speed: 0 });
    S.take = { sec: (X.down?.sec ?? 0) + (X.rush.sec ? X.rush.sec + RUSH.dark : 0) + act.sec, long: 1 }; if (E.calm) X.rush.sec = 0.01;
    return true;
  }
  /** Where the rush ends: before a door on its left side, in the seat of a cockpit, or right behind him who sits in it. */
  const arrives = (start) => { const l = lookOf(X.id), at = X.act.seat ? X.act.base : l.seat ?? l.at ?? S.exit.at; return rushTake(start, l.cab || X.act.seat ? at : l.set === 'ramp' ? [0, at[1] + 1.2, at[2] + 9] : [at[0] - (X.near ? 0 : 1.4), at[1] + 1.2, at[2]], X.near); };
  const tas = (kt, y) => kt / KT / Math.sqrt(atmosphere(y, air).rho / 1.225);

  /** The aircraft meanwhile, one step of a 120th: down as a crew comes down that has lost its cabin, else level and slower, as hard as it takes. */
  function fly(dt) {
    if (X.phase === 'down') {
      const d = X.down.at(X.t, o); jet.y = d.y; jet.vy = d.vy; jet.speed = d.speed; jet.pitch = d.pitch; jet.bank = d.bank; jet.heading = wrap(jet.heading + 0.09 * Math.sin(d.bank) * dt); jet.push = 0;
      const flat = Math.min(d.speed, 260); jet.x += Math.sin(jet.heading) * flat * dt; jet.z -= Math.cos(jet.heading) * flat * dt; S.y0 = X.down.at(X.down.sec).y; return;
    }
    const H = X.H; H.v = tas(X.row.leaves, jet.y); H.slows = mix(21, 5, smooth(20, 2, jet.speed - H.v)); H.gains = 6; H.climb = S.H.climb;
    if (S.run?.line && inDoor()) stepRun(jet, dt, H, S.run.line, S.floor); else stepLevel(jet, dt, H, { y: S.y0, floor: S.floor }); jet.nose = drawn.nose = lag(jet.nose ?? NOSE, X.row.way === 'ramp' ? DECK : NOSE, 0.9, dt);
    const over = inDoor() ? X.act.roll?.(X.at) : 0; if (over) { jet.bankV = (over - jet.bank) / dt; jet.bank = over; } // on its back, and it stays there until he has gone
  }
  const inDoor = () => X.phase === 'act' || X.phase === 'edge';

  /** Once a picture. True: he goes now. */
  function frame(dt, hand) {
    X.t += dt; const { act, row } = X, p = X.phase, held = hands.holds('j');
    if (p === 'down' && X.t >= X.down.sec) { X.start = { ...X.last }; X.rush = arrives(X.start); X.phase = 'rush'; X.t = 0; if (lookOf(X.id).cab && X.near) { X.phase = 'act'; X.from = { yaw: X.start.yaw, pitch: X.start.pitch - jet.pitch }; if (X.act.gets === 0) blink = 1; } }
    else if (p === 'rush' && X.t >= X.rush.sec + RUSH.dark) { if (runtime.foot.stage && !runtime.foot.stage.ready(X.id) && X.t < 6) { blink = 1; } else { X.phase = 'act'; X.t = 0; runs(); } }
    else if (p === 'act' && X.t >= act.sec) X.phase = 'edge';
    // The key held down in a cockpit with a seat that flies: that is the handle.
    X.pulls = held && X.phase !== 'down' ? X.pulls + dt : 0;
    if (X.phase === 'act' && row.seat && !X.act.seat && X.pulls > PULLS && X.at < 1.1) { X.act = actOf(X.id, 'seat'); X.at = 0; X.cues = 0; X.from = { yaw: wrap(E.yaw - drawn.heading), pitch: E.pitch - drawn.pitch }; X.turns.yaw = X.turns.pitch = 0; X.lens = lensFor(X.act.fov, S.aspect); runs(true); return false; }
    // What is done at the door: handle, bolt, wind.
    if (X.phase === 'act' || X.phase === 'edge') {
      X.at += dt; if (X.act.waits && foot.run && !foot.run.green) X.at = Math.min(X.at, X.act.waits); // both hands on the handle, and the lamp is red
      for (; X.cues < act.cues.length && act.cues[X.cues][0] <= X.at; X.cues++) cue(act.cues[X.cues][1]);
      X.open = during(act.door, X.at); X.turns.yaw += smooth(0.3, 0.9, X.at / act.sec) * hand.dx; X.turns.pitch -= smooth(0.3, 0.9, X.at / act.sec) * hand.dy;
    }
    const ready = X.phase === 'edge' || (X.phase === 'act' && (S.straight || held) && X.open > 0.85 && X.at > act.door[1] + 0.35), { run } = foot;
    told_.light = run ? (run.green ? 'green' : 'red') : X.open < 0.9 ? 'red' : 'green';
    if (X.act.seat) return X.phase !== 'down' && X.phase !== 'rush' && X.at >= X.act.sec; // nobody stops that any more
    return ready && (S.straight || held) && jet.y - S.floor > 55 && (!run || run.green);
  }
  /** What one hears and feels of it: say() tells noise.js and the pad, the springs of jolt.js do the rest. */
  const BLOWS = { bolt: [{ pitch: -0.5, y: -0.002 }, 0.12], cracks: [{ z: 0.045, x: 0.03, pitch: 2.2, yaw: 3, roll: -1.6, lens: 2 }, 0.75], stop: [{ yaw: -0.8, roll: 0.9, x: -0.006 }, 0.4], lever: [{ pitch: -0.25 }, 0.08], slides: [{ z: -0.006, pitch: 0.4 }, 0.25], canopy: [{ pitch: 0.4 }, 0.15], rolls: [{ x: 0.008, roll: 1.4 }, 0.3], hangs: [{ y: 0.03, pitch: -1.6 }, 0.55], bang: [{ y: -0.02, z: 0.02, pitch: 2.4, yaw: 1.6, roll: -2, lens: 5 }, 0.9], cord: [{ y: -0.02, z: 0.02, pitch: 2.4, yaw: -1.8, roll: 2.2, lens: 5 }, 0.95], shot: [{ y: -0.085, pitch: -6.5, roll: 2.2, lens: 9 }, 1], ramp: [{ pitch: 0.5, y: -0.004 }, 0.3], grips: [{ y: -0.004, roll: 0.5 }, 0.14], struck: [{ y: -0.010, pitch: -1.2, roll: -1.1, yaw: -0.6 }, 0.6], locks: [{ y: -0.012, pitch: -1.1, roll: 0.5 }, 0.5], step: [{ y: -0.008, pitch: -0.3 }, 0.06] };
  function cue(what) {
    const [to, strong] = BLOWS[what] ?? [null, 0], k = what === 'cracks' ? clamp(X.row.blow / 3, 0.3, 1.3) : 1; if (to) { J.push(to, k); J.strong = Math.max(J.strong, strong * k); }
    if (what === 'cracks' || what === 'ramp') { const side = X.row.way === 'ramp' ? 0 : 1; jet.bankV -= 0.10 * side * k; jet.vy += side ? 0.25 : 0.9; } // the aircraft feels it too: a wing goes down, the tail comes up
    if (what === 'cracks') { X.mist = clamp((X.pressed - 6) / 30, 0, 1); X.flown = 0; }
    say('exit', { what, hard: k, pressed: X.pressed });
  }

  /** How the aircraft lies in this picture, as away.js will show it. */
  const attitude = () => body.setFromEuler(euler.set(drawn.pitch + (drawn.nose ?? NOSE), -drawn.heading, -drawn.bank, 'YXZ'));
  const level = (yaw) => q.setFromEuler(euler.set(0, -yaw, 0, 'YXZ'));
  /** Where the eyes are now: { x, y, z } local metres; it turns E. */
  function see(dt) {
    attitude(); let fov = E.lens; const { act } = X;
    if (X.phase === 'down') { // from where he looked on: behind it or in his seat; the picture leans back into the dive
      const d = X.down.at(X.t, o), s = X.start; v.set(s.x, s.y, s.z);
      if (X.near) { v.applyQuaternion(body); E.yaw = wrap(drawn.heading + s.yaw); E.pitch = s.pitch + drawn.pitch; } else { v.applyAxisAngle(RIGHT, 0.75 * drawn.pitch).applyQuaternion(level(drawn.heading)); E.yaw = wrap(drawn.heading + s.yaw); E.pitch = s.pitch + 0.55 * drawn.pitch; }
      X.last = { ...s, pitch: E.pitch }; fov = s.fov * (1 + 0.10 * d.rush);
    } else if (X.phase === 'rush') {
      const r = X.rush.at(X.t, o); v.set(r.x, r.y, r.z).applyQuaternion(level(drawn.heading)); E.yaw = wrap(drawn.heading + r.yaw); E.pitch = r.pitch; fov = r.fov;
    } else {
      act.eye(X.at, eye); act.look(X.at, look); v.set(act.base[0] + eye[0], act.base[1] + eye[1] + (E.calm ? 0 : act.bob?.(X.at) ?? 0), act.base[2] + eye[2]).applyQuaternion(body);
      const k = X.from ? 1 - soft(X.at / 0.7) : 0, turn_ = look[0] * DEG + (k ? k * wrap(X.from.yaw - look[0] * DEG) : 0), up = look[1] * DEG + (k ? k * (X.from.pitch - look[1] * DEG) : 0);
      q.setFromEuler(euler.set(clamp(up + X.turns.pitch, -1.5, 1.5), -(turn_ + X.turns.yaw), 0, 'YXZ')).premultiply(body); euler.setFromQuaternion(q, 'YXZ'); E.yaw = wrap(-euler.y); E.pitch = euler.x; X.roll = -euler.z; fov = X.lens;
    }
    pose.x = drawn.x + v.x; pose.y = drawn.y + v.y; pose.z = drawn.z + v.z; pose.fov = fov; return pose;
  }
  const RIGHT = new Vector3(1, 0, 0);

  /** After the eye has been told: how it shakes, and what the others are told. Goes on for a while after the leap. */
  function tells(dt) {
    if (!X.on || !X.act) return;
    const { row } = X, d = X.phase === 'down' ? X.down.at(X.t, o) : null, wind = clamp(jet.speed / tas(row.leaves, jet.y), 0.3, 1.8), out = foot.mode !== 'sill', falls = foot.mode === 'fall', inside = X.phase === 'act' || X.phase === 'edge'; // out: for good, whatever he hangs under or stands on by now
    if (!out || falls) { // from the opening of the parachute on the springs of his neck are service.js's (ride): two clocks would strike every blow of it anew in every picture
    J.step(dt, 0, E.calm); const s = shake.step(dt, row, { open: out ? 0 : inside ? X.open : 0, wind, air: runtime.sky?.air?.turb ?? 0, more: out ? clamp(row.blow / 3, 0.15, 1.3) * Math.exp(-foot.since / 0.75) : d ? Math.max(d.rush, d.brake) : clamp((jet.speed - tas(row.leaves, jet.y)) / 60, 0, 0.7), calm: E.calm }), f = X.feels, k = out ? smooth(2.6, 1.6, foot.since) : 1; // the wake he falls through
    for (const n of ['x', 'y', 'z', 'pitch', 'yaw', 'roll']) f[n] = J[n] + k * s[n]; f.lens = J.lens; f.heading = E.yaw; E.thrown = f; told_.weak = k * s.weak; told_.strong = Math.max(J.strong, k * s.strong);
    } else told_.weak = told_.strong = 0;
    // The blink: shut as he arrives, open again inside.
    if (X.phase === 'rush') blink = Math.max(smooth(X.rush.sec - RUSH.shuts, X.rush.sec, X.t), blink * Math.exp(-9 * dt)); else blink = Math.max(0, blink - dt / RUSH.opens);
    if (X.mist > 0 || X.flown > 0) { X.flown += dt * (1.2 + 5 * X.flown); X.mist *= Math.exp(-1.9 * dt); }
    const l = lookOf(X.id), outs = inside && X.act.outs !== undefined && X.at > X.act.outs; X.day = /* outs: he hangs on the outside of it, and looks back at a cabin he has left */ inside || out ? (l.glass ? 1 : smooth(0.02, 0.5, X.open)) : 0; if (out) gone += dt;
    told_.empty = inside && !X.act.seat && X.at >= (X.act.gets ?? 0); // he has got up: his seat is empty, and what he moves are his own hands (holds.js)
    Object.assign(told_, { phase: X.phase, open: X.open, day: X.day, inside: (inside || (X.near && !!X.phase)) && !out, cab: !out && !outs && (inside ? !!lookOf(X.id).cab || !!X.act.seat : X.near && X.phase === 'down'), there: inside || out ? 1 : 0, dark: E.calm ? 0 : blink, moves: X.open > 0 && X.open < 1 ? 1 : 0, blast: X.open * wind });
    told_.crew = (X.act.seat && X.at > X.act.door[0]) || (l.own && inside) || (l.set === 'light' && inside && !out) ? 3 : !out && !outs && inside ? 2 /* whoever stands in a cabin of ours sees nothing of the model's, or a B-2 has a black board under its open hatch */ : out || outs ? 1 : X.near && X.phase === 'down' ? 2 : 0; told_.lever = inside && !X.act.seat ? during(X.act.lever ?? [0, 1], X.at) : 0; told_.throws = inside && X.act.gets > 0 ? soft(X.at / 0.16) * smooth(0.95, 0.55, X.at) : 0; told_.pulls = X.act.seat && inside ? soft((X.at - 0.02) / 0.36) : 0; told_.tug = X.act.seat && inside ? smooth(X.act.door[0] - 0.07, X.act.door[0], X.at) : 0; told_.sits = X.act.seat && out ? smooth(RIDE.parts + 0.7, RIDE.parts, foot.since) : 0; told_.blind = falls && foot.since < (X.act.seat || row.way === 'hatch' ? OVER.ends : 0.8) ? BLIND : 0; told_.fire = X.act.seat && falls ? clamp(1 - gone / RIDE.burns, 0, 1) : 0; told_.haze = X.act.seat ? smooth(X.act.door[0], X.act.door[0] + 0.04, X.at) * Math.exp(-3.2 * (Math.max(0, X.at - X.act.door[0]) + gone)) : 0;
    Object.assign(told_, partsAt(X.id, { open: X.open, lever: during(X.act.lever ?? [0, 1], X.at), masks: X.pressed > 18 && X.at > X.act.door[0] ? smooth(0, 0.45, X.at - X.act.door[0]) : 0, t: out ? X.at + gone : X.at, wind: X.open * wind, left: out ? gone : -1, since: X.at - X.act.door[0] + gone, outs: outs || out }));
    // Drawn where the aircraft will be drawn: a hand that holds on moves with it.
    from.set(S.base.x + drawn.x * S.k, drawn.y, S.base.z + drawn.z * S.k); told_.holds = out ? null : holds.tell({ X, look: lookOf(X.id), attitude: lies.copy(attitude()), from, yaw: wrap(E.yaw - drawn.heading), day: X.day, dt, parts: told_.parts }); told_.flies = X.act.door && X.at > X.act.door[0] ? X.at - X.act.door[0] : 0; told_.mist = X.mist > 0.01 ? { thick: 0.85 * X.mist, flown: X.flown, torn: 0.8 } : null;
    if (out && gone > 9) close();
  }
  /** The seat under him, one step of a 120th, before the air has its say (service.js, fall). True: the parachute comes by itself now. */
  function rides(b, dt, over) {
    if (!X.on || !X.act?.seat) return false;
    if (b.t < RIDE.burns) { const a = RIDE.lifts * (1 - 0.55 * (b.t / RIDE.burns)) * dt; b.vy += a; b.vx += 0.18 * a * Math.sin(jet.heading); b.vz -= 0.18 * a * Math.cos(jet.heading); }
    // No lee of the aircraft up there: the wind has him at once, harder than it may have whoever steps out of a door (fall.js brake), and the aircraft shoots away below him.
    const flat = Math.hypot(b.vx, b.vz), brakes = Math.min(8.5, 0.9 * blowAt(flat * KT)) * 9.80665 * smooth(0.02, 0.16, b.t) * smooth(1.5, 0.9, b.t), k = Math.max(0, 1 - (brakes * dt) / Math.max(1, flat)); b.vx *= k; b.vz *= k;
    if (b.t >= RIDE.parts && !X.parted) { X.parted = true; say('exit', { what: 'parts' }); J.push({ y: 0.02, pitch: -1.4 }); }
    return b.t > RIDE.opens && over < RIDE.below;
  }
  /** Turns over: a somersault out of the seat or the floor, a lurch out of a door into the wind; into the picture that is there. Never faster than eyes can follow. Whoever let go upside down comes round. */
  function turns(p) {
    told_.over = null; if (!X.on || !X.act || foot.mode !== 'fall') return; const t = foot.since, { row } = X; let back = 0, over = X.rolled ? -X.rolled * (1 - smooth(0, Math.max(0.3, (1.5 * Math.abs(X.rolled)) / ROUND), t)) : 0;
    if (!E.calm) { if (X.act.seat) back = overAt(t); else if (row.way === 'hatch') back = -overAt(t); else { const hard = clamp(row.blow / 3, 0, 1.25) * Math.exp(-t / 0.8); back = -0.80 * hard * Math.sin(2.6 * t); over += 0.62 * hard * Math.sin(2.2 * t) * (row.way === 'ramp' ? 0.25 : row.way === 'mustang' ? 0 : 1); } }
    if ((!back && !over) || (X.act.seat && t > OVER.ends)) return;
    q.setFromEuler(euler.set(p.pitch, -p.yaw, -p.roll, 'YXZ')); tumbles.copy(q).invert(); q.multiply(body.setFromEuler(euler.set(back, 0, over, 'YXZ'))); told_.over = tumbles.premultiply(q); euler.setFromQuaternion(q, 'YXZ'); p.pitch = euler.x; p.yaw = -euler.y; p.roll = -euler.z;
  }
  /** Where the eyes go by themselves once he is out, rad, or null: after his own aircraft, over him and away from him, as long as there is something to see of it; it stands in the upper third of the picture. p: where he is. */
  const gaze = (p) => {
    if (!X.on || !X.act || foot.since > SEES) return null;
    const x = (drawn.x - p.x) / S.k, y = drawn.y - p.y, z = (drawn.z - p.z) / S.k, flat = Math.hypot(x, z), high = Math.atan2(y, flat), { seat: shot } = X.act; // right over him it lies in no direction
    out_.yaw = turn(S.course, Math.atan2(x, -z), 0.85 * smooth(0.5, 6, flat)); out_.pitch = shot ? clamp(high + 9 * DEG, -26 * DEG, 12 * DEG) : clamp(high - 13 * DEG, 10 * DEG, 60 * DEG); out_.fast = (shot || X.row.way === 'hatch' ? 28 : 95) * DEG; return out_; // whoever turns over as it is does not look about as well
  }, out_ = { yaw: 0, pitch: 0, fast: 0 };
  /** The push he leaves with, m/s: right, up, aft of the aircraft. */
  const push = () => { X.rolled = E.roll; E.roll = 0; return thrown(); }, thrown = () => (X.act?.drops ? [0, -X.act.drops, 0] : X.act?.push ?? S.exit.push);
  function close() { X.on = false; X.phase = 'seat'; Object.assign(told_, { phase: 'seat', there: 0, open: 0, day: 0, light: '', kind: '', inside: false, set: null, parts: null, mist: null, dark: told_.inside ? 1 : 0, haze: 0, fire: 0, cab: false, crew: 0, strong: 0, weak: 0, holds: null, over: null, sits: 0, blind: 0, empty: false }); X.act = null; jet.nose = drawn.nose = undefined; }
  foot.show?.();
  foot.may = () => { const { ok, why, cure } = may(); return { ok, why, cure }; };
  return { X, asks, begin, runs, fly, frame, see, tells, rides, turns, gaze, push, close, blowAt, get does() { return does; } };
}
