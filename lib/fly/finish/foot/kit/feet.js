import { clamp, lag, mix, smooth, wrap } from '../calc.js';

/**
 * Where the soles are of one who stands, walks, runs, or slides on the seat of his trousers. Each stays where it has come down until he is so far past it that the leg is long;
 * then it swings, and it is down again in the very picture in which one hears it: walk.js says how much of the step is done. Pure; true metres round a place of one's own,
 * x east, y up, z south.
 */
const APART = 0.105, AHEAD = 0.34; // m of a sole beside the middle; how far before him it comes down
const DUTY = [0.55, 0.30], HIGH = [0.055, 0.17]; // walking and running: share of two steps a sole stands; m it swings over the ground
const TIP = { off: 0.62, on: -0.30, toe: 0.215, heel: 0.07 }; // rad the heel is up when it leaves, and the toes when it comes down; m from the ankle to what it turns about: a boot does not bend
const SETTLE = { far: 0.16, sec: 0.42, high: 0.04 }, FASTEST = { goes: 4, lands: 6 }; // of one who has stopped: a sole that stands farther off than this is drawn up to him; and how fast a foot goes at most, shares of its way a second: on it, and down once it was heard
const SEAT = { ahead: 0.70, apart: 0.13, tip: -0.75, comes: 11 }; // of one who slides: his heels before him, toes up; 1/s they get there
/** Where the ankle is over a sole that is tipped: m ahead of the place over which it stands flat, and m over the ground. high: of the ankle over a flat sole. */
export const tipped = (tip, high, out = [0, 0]) => { const s = Math.sin(tip), c = Math.cos(tip), arm = tip > 0 ? TIP.toe : -TIP.heel; out[0] = arm * (1 - c) + high * s; out[1] = arm * s + high * c; return out; };

const DRAWN = -1, DOWN = -2;

export function createFeet() {
  const sole = (y = 0) => ({ x: 0, y, z: 0, yaw: 0, tip: 0, t: 1, at: 0, fx: 0, fy: 0, fz: 0, fyaw: 0, ftip: 0, tx: 0, tz: 0, far: 0, floor: y, kind: null }), F = { // t: 1 stands, else how much of its way through the air it has done; at: where in the step it left, or DRAWN up to one who stands, or DOWN: it was heard, it comes down where it is going; f..: from there; t..: to there, far m before him; floor, kind: the ground under it, m and what it is
    on: false, soles: [sole(), sole()], stride: 0, pace: 0, next: 1, asks: 0, speed: 0, // stride: 0..2, for the arms
    /** He has the ground: p { x, y, z, yaw }. at: where his feet are just then ({ x, z } left and right), or he stands as one stands. */
    stand({ x, y, z, yaw }, at = null) {
      F.on = true; F.stride = 0; F.pace = 0;
      for (const [i, s] of F.soles.entries()) { const e = i ? APART : -APART; Object.assign(s, sole(y), { x: x + Math.cos(yaw) * e, z: z + Math.sin(yaw) * e, yaw }, at?.[i]); }
    },
    leave() { F.on = false; },
    /**
     * p: { x, y, z the ground under him, yaw, vx, vz m/s, done: 0..1 of this step, long: m of it, next: 0 left or 1 right, the foot that ends it, sits: he slides, under(x, z): the ground
     * there { y, kind }, or he is on a plain }
     */
    step(dt, p) {
      const speed = Math.hypot(p.vx, p.vz), walks = speed > 0.3, run = smooth(1.6, 3.9, speed), ux = walks ? p.vx / speed : 0, uz = walks ? p.vz / speed : 0, c = Math.cos(p.yaw), q = Math.sin(p.yaw), ask = p.under ?? (() => p), slows = dt > 0 ? (F.speed - speed) / dt : 0, halt = slows > 6 ? (speed * speed) / slows + 0.12 : Infinity, fore = walks ? ux * q - uz * c : 0, aft = Math.max(0, -fore), duty = mix(...DUTY, run) - 0.1 * aft; // aft: he goes backward, in shorter steps, toes first
      F.pace = lag(F.pace, p.sits ? 0 : smooth(0.1, 1.5, speed) * (1 + 0.6 * run), 6, dt); F.asks = (F.asks + 1) % 12; F.speed = speed;
      const under = (s) => { const g = ask(s.x, s.z); s.floor = g.y; s.kind = g.kind ?? null; return g.y; }, lifts = (s, at, far = 0) => Object.assign(s, { fx: s.x, fy: s.y, fz: s.z, fyaw: s.yaw, ftip: s.tip, t: 0, at, far });
      if (p.next !== F.next) { const s = F.soles[F.next]; if (s.t < 1 && s.at >= 0) s.at = DOWN; F.next = p.next; }
      F.stride = (p.next ? 1 : 0) + clamp(p.done, 0, 1);
      for (const [i, s] of F.soles.entries()) {
        const e = (i ? 1 : -1) * (p.sits ? SEAT.apart : APART), left = (i === p.next ? 1 : 2) - p.done, since = (2 - left) / 2, far = Math.min((s.at === DOWN && s.t < 1 ? -p.done : left) * p.long + AHEAD - 0.04 * aft, halt); // steps until it comes down; share of its two since it did
        if (p.sits) { // they go along with him
          s.x = lag(s.x + p.vx * dt, p.x + q * SEAT.ahead + c * e, SEAT.comes, dt); s.z = lag(s.z + p.vz * dt, p.z - c * SEAT.ahead + q * e, SEAT.comes, dt); s.y = under(s); s.yaw = p.yaw; s.tip = lag(s.tip, SEAT.tip, SEAT.comes, dt); s.t = 1; continue;
        }
        if (s.t >= 1) {
          if (s.kind === null || F.asks === i * 6) s.y = under(s); // the land may come up under it
          const past = (p.x + c * e - s.x) * q - (p.z + q * e - s.z) * c; s.tip = lag(s.tip, walks ? TIP.off * smooth(0.12, 0.52, past) + 1.3 * aft * TIP.on * smooth(0.1, 0.42, -past) : 0, s.tip < 0 ? 22 : 40, dt); // so far he is past it: the heel goes up behind him
          if (walks ? since > duty : F.soles[1 - i].t >= 1 && (Math.hypot(s.x - p.x - c * e, s.z - p.z - q * e) > SETTLE.far || Math.abs(wrap(p.yaw - s.yaw)) > 0.7)) lifts(s, walks ? since : DRAWN, far);
        }
        if (s.t < 1) { // through the air, from where it stood to where he will be
          if (!walks && s.at >= 0) lifts(s, DRAWN); else if (walks && s.at === DRAWN && since > duty) lifts(s, since, far); // he stops, or he goes on
          const goes = s.at !== DRAWN, most = s.t + FASTEST[s.at === DOWN ? 'lands' : 'goes'] * dt; s.t = Math.min(1, s.at === DOWN ? most : goes ? clamp((since - s.at) / (1 - s.at), s.t, most) : s.t + dt / SETTLE.sec);
          const u = s.t * (0.6 + 1.8 * s.t - 1.4 * s.t * s.t), arc = Math.sin(Math.PI * s.t); s.far = goes ? lag(s.far - speed * dt, far, 16, dt) : 0; s.tx = p.x + c * e + ux * s.far; s.tz = p.z + q * e + uz * s.far;
          s.x = s.fx + (s.tx - s.fx) * u; s.z = s.fz + (s.tz - s.fz) * u; s.y = Math.max(s.fy + (ask(s.tx, s.tz).y - s.fy) * u, under(s)) + (goes ? mix(...HIGH, run) : SETTLE.high) * arc * (goes ? 1.35 - 0.7 * s.t : 1); s.yaw = s.fyaw + wrap(p.yaw - s.fyaw) * u;
          s.tip = goes ? mix(s.ftip + 0.45 * run * arc, fore > 0 ? fore * TIP.on : aft * TIP.off * 0.6, smooth(0.25, 0.9, s.t)) : s.ftip * (1 - u);
        }
      }
    },
  };
  return F;
}
