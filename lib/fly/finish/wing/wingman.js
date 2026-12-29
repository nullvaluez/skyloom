import { FlightCore, G, clamp, lag, smooth, wrap } from '../flight/core.js';
import { rough } from '../flight/camera/shake.js';
import { handle, lateness } from './hand.js';

/**
 * Somebody who flies with the player. He is an aircraft in the real flight core and has a place in his head; the hand
 * (hand.js) asks for the acceleration that takes him there, and everything one sees of him follows from that: the bank
 * before the turn, the burner when he falls back, the brake when he is too fast.
 *
 *   step(dt, s, world, sky)   s: runtime.flightState; world: { ground(x, z), roof(a, b, half) } scene points; sky: { side } where the low sun stands, -1 left .. 1 right
 *
 * Places are in wing spans of the two, beside, ahead of and above the player, on the path the player flies.
 */
export const SEATS = {
  beside: [2.4, 0.65, 0.34], close: [1.8, 0.4, 0.2], wide: [2.9, 1.3, 0.55], low: [2.4, 0.9, -0.4], ahead: [2.2, 1.5, 0.4], trail: [0.4, -3, 1.25],
  cover: [1.9, -2.3, 0.45], dare: [1.65, 0.5, 0.2], asks: [1.6, 2.5, 0.6],
};
const TURN = { bank: 0.62, sec: 0.8, rest: 5 }; // rad and s of a turn into him before he goes under to its other side, s before he does it again
const CROSS = 4.6; // s from one side to the other
const NARROW = { up: 60, sec: 2.5 }; // m he would have to stand higher than his place before he falls in behind instead; s he stays there
const CLEAR = { ground: 24, roof: 20, half: 24 }; // m he keeps from both, and to either side of his path
const LOOK = [0.5, 1.2, 2.1, 3.3, 5]; // s ahead, a question a frame, in turn
const FAR = 2600; // m behind which he has lost us and joins anew
const V3 = () => ({ x: 0, y: 0, z: 0 });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

export class Wingman {
  constructor(F, spanF, spanL, seed = 1) {
    this.F = F;
    this.core = new FlightCore(F);
    this.unit = Math.max(9, 0.5 * (spanF + spanL));
    this.least = 2 * this.unit; // m, hull middle to hull middle, that he never goes below unless he means to
    this.seed = seed;
    this.pos = V3(); // absolute scene position, y m
    this.was = V3(); // where the player was
    this.rel = V3(); // true m from the player to him
    this.gap = V3();
    this.offset = V3();
    this.drift = V3();
    this.pull = V3(); // the player's own acceleration, as he sees it
    this.trust = V3(); // the part of it he flies along with
    this.ways = V3(); // the way we fly, 1 long
    this.want = V3();
    this.goal = { p: V3(), v: V3(), a: V3() };
    this.cmd = {};
    this.look = { h: new Float64Array(2 * LOOK.length).fill(-Infinity), turn: 0 };
    this.a = V3();
    this.b = V3();
    this.lead = null; // a game that flies him instead (games.js): lead(this, dt, s) fills goal, or returns false
    this.away = true;
    this.t = this.leant = this.leans = this.plane = 0;
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return (this.seed & 0xffff) / 0xffff; }

  /** He is behind and below on `side`, faster than we are, and comes past. */
  join(s, side, { back = 760, below = 60, fast = 62, world = this.world } = {}) {
    const { core, unit: u } = this;
    const h = s.track;
    const x = side * 1.6 * u;
    this.pos.x = s.pos.x + (Math.cos(h) * x - Math.sin(h) * back) * s.k;
    this.pos.z = s.pos.z + (Math.sin(h) * x + Math.cos(h) * back) * s.k;
    // Over the land and its roofs back there: we may fly low, down a slope.
    const at = { x: this.pos.x, y: -1e4, z: this.pos.z };
    const land = world?.ground(at.x, at.z) ?? -Infinity;
    const roof = world?.roof(at, { x: at.x + Math.sin(h) * 200 * s.k, y: -1e4, z: at.z - Math.cos(h) * 200 * s.k }, CLEAR.half) ?? -Infinity;
    this.pos.y = Math.max(s.pos.y - below - 3, land + 2 * CLEAR.ground, roof + 2 * CLEAR.roof);
    core.set(Math.max(1.25 * this.F.ias.slow, s.vel.length() + fast), h, clamp(s.gamma, -0.3, 0.3), this.pos.y);
    core.spool = 0.9;
    this.away = false;
    this.side = this.sideTo = side;
    this.turned = 0; // 0 on his side .. 1 across
    this.phase = 'join';
    this.since = this.rest = this.into = this.narrow = this.lift = this.free = 0;
    this.seat = 'beside';
    this.at = [1.6, -back / u, (this.pos.y + 3 - s.pos.y) / u];
    this.next = 24;
    this.rocks = this.rolls = this.owes = 0;
    this.look.h.fill(-Infinity);
    this.offset.x = this.offset.y = this.offset.z = 0;
    this.drift.x = this.drift.y = this.drift.z = 0;
    this.primed = false;
    this.speedOf = 0;
    Object.assign(this.was, { x: s.pos.x, y: s.pos.y, z: s.pos.z });
    this.measure(s);
  }
  measure(s) {
    this.rel.x = (this.pos.x - s.pos.x) / s.k;
    this.rel.y = this.pos.y - s.pos.y;
    this.rel.z = (this.pos.z - s.pos.z) / s.k;
    this.dist = Math.hypot(this.rel.x, this.rel.y, this.rel.z);
  }
  /** Steady beside us: nothing of what he came for is left to do. */
  get home() { return !this.away && this.phase === 'hold' && this.error < 0.8 * this.unit; }
  sit(name) { this.seat = name; this.held = 0; }

  step(dt, s, world, sky) {
    if (this.away || !(dt > 0)) return;
    this.t += dt;
    this.world = world;
    const from = this.was;
    const n = Math.max(1, Math.ceil(dt * 120 - 0.01));
    const h = dt / n;
    this.mind(dt, s, sky);
    // In a game every other question is about where to run (games.js).
    this.odd = !this.odd;
    if (!this.lead || this.odd) this.see(s, world);
    this.plan(dt, s);
    const { core, F, pos } = this;
    // Our own place moves on through the steps of the frame; so do the wishes that hang on it.
    const px = s.pos.x - from.x;
    const py = s.pos.y - from.y;
    const pz = s.pos.z - from.z;
    core.wind.copy(s.wind);
    // The air has his wings in its hands as well, a little apart from ours; and he lets a metre go by before he answers it.
    const air = 1.1 + 2.2 * (s.ride?.lively ?? 0) + 1.6 * s.turb;
    core.twist = air * (0.34 * rough(0.95 * this.t, 41) + 0.3 * rough(0.41 * this.t, 42));
    this.slack = this.phase === 'hold' && !this.lead ? 0.8 * (1 - this.wild) * smooth(3 * this.unit, this.unit, this.error) : 0;
    for (let i = 1; i <= n; i++) {
      const f = i / n - 1;
      this.steer(h, s, px * f, py * f, pz * f);
      core.pos.y = pos.y;
      core.step(h, this.cmd);
      const floor = this.floor;
      core.bend(pos.y < floor ? Math.min((floor - pos.y) * 1.5, 0.55 * core.speed) : -Math.sqrt(100 * (pos.y - floor)), 400); // a cliff turns him up, it does not throw him
      pos.x += core.vel.x * s.k * h;
      pos.y += core.vel.y * h;
      pos.z += core.vel.z * s.k * h;
    }
    Object.assign(from, { x: s.pos.x, y: s.pos.y, z: s.pos.z });
    this.measure(s);
    // The one thing no core flies: when we pass him from behind and turn into him with more g than he has, he drifts aside, a hand's breadth a picture.
    const short = this.least - this.dist;
    if (short > 0 && this.phase === 'hold' && this.seat !== 'close' && this.seat !== 'dare' && this.seat !== 'asks') {
      const push = (Math.min(42, 18 * short) * dt) / Math.max(1, this.dist);
      pos.x += this.rel.x * push * s.k; pos.y += (this.rel.y + 2) * push; pos.z += this.rel.z * push * s.k;
      this.measure(s);
    }
    // On the ground without the speed to fly, or slow before a roof that he cannot climb over any more: he hung there on his propeller for good, once inside a tower. He has lost us then, as behind FAR, and joins anew.
    const over = this.floor - pos.y;
    const hangs = over > -3 && (core.speed < 0.45 * F.ias.slow || (core.speed < F.ias.slow && over > (core.speed * core.speed) / G));
    if ((this.dist > FAR || hangs) && !this.lead) this.away = true;
  }

  /** What he has a mind to. */
  mind(dt, s, sky) {
    this.since += dt;
    this.rest = Math.max(0, this.rest - dt);
    this.held = (this.held ?? 0) + dt;
    const g = Math.abs(s.n - 1);
    this.wild = lag(this.wild ?? 0, smooth(1.6, 4.5, g), g > 1.6 ? 1.6 : 0.35, dt); // how hard we throw ourselves about: he goes wide, like anybody
    if (this.phase === 'join') {
      // Past us, then back to his place by the throttle alone; and there he rocks his wings.
      if (this.since > 40 || (this.at[1] > 3.2 && this.since > 4)) { this.phase = 'settle'; this.sit('beside'); this.since = 0; }
      return;
    }
    if (this.phase === 'settle' && ((this.error < 0.5 * this.unit && Math.abs(this.at[1] - SEATS.beside[1]) < 0.25) || this.since > 16)) { this.phase = 'hold'; this.since = 0; this.rocks = 3; this.told = this.met ? 'back' : 'joined'; this.met = true; }
    // We rock our wings: he stays where we see him, however hard the keys throw us, and rocks his a breath after ours are level.
    if (s.bank < -0.2) this.leftAt = this.t;
    if (s.bank > 0.2) this.rightAt = this.t;
    const beat = 3 + 2.5 * smooth(14, 24, this.unit); // s from side to side: an airliner takes longer over it
    const sides = Math.abs(this.leftAt - this.rightAt) < beat;
    this.rocking = sides && this.t - Math.max(this.leftAt, this.rightAt) < 1.5 && this.leant < 0.45 * beat; // longer on one side is a turn
    if (this.phase === 'hold' && Math.abs(s.bank) < 0.2 && sides && this.t - Math.min(this.leftAt, this.rightAt) < beat + 0.4 && !(this.t - this.answered < 8)) { this.answered = this.t; this.owes = 12; this.wild = 0; }
    // Thrown wide or high by it he comes back into the picture first: an answer one cannot see is none.
    this.owes = Math.max(0, this.owes - dt);
    if (this.owes > 0 && this.phase === 'hold' && Math.abs(this.core.bank) < 0.45 && this.dist < 5.5 * this.unit && this.ahead > -0.8 && this.rel.y + Math.max(0, 1.2 * (this.core.vel.y - s.vel.y)) < 0.42 * (this.ahead + 1.7) * this.unit && this.core.speed > s.vel.length() - 6) { this.owes = 0; this.rocks = 3.4; this.told = 'answers'; }
    // A turn into him: he goes under, to the outside of it.
    const into = s.bank * this.sideTo > TURN.bank;
    this.into = into ? this.into + dt : 0;
    if (this.into > TURN.sec && this.rest === 0 && this.phase === 'hold' && !this.rocking) this.cross();
    // Where the sun is low he stands on its side; beside other traffic on the far one.
    if (this.rest === 0 && this.phase === 'hold' && this.wild < 0.05 && Math.abs(s.bank) < 0.15 && this.held > 6 && sky?.side && sky.side !== this.sideTo) this.cross();
    if (this.phase !== 'hold' || this.lead) return;
    // Too narrow for two: behind and above. Open again: past us, with the burner.
    if (this.lift > NARROW.up) this.narrow = NARROW.sec;
    else this.narrow = Math.max(0, this.narrow - dt);
    if (this.narrow > 0) { if (this.seat !== 'trail') this.sit('trail'); return; }
    if (this.seat === 'trail') { this.sit('ahead'); this.next = 5; return; }
    // He enjoys himself, one thing at a time, and only while we fly quietly.
    // We throw ourselves about: he slides back to where no turn of ours can reach him, and comes forward again when it is over.
    this.thrown = this.wild > 0.34 ? (this.thrown ?? 0) + dt : 0;
    if (this.thrown > (this.rocking || this.rocks || this.owes ? 2.4 : 1)) { this.sit('cover'); this.next = 8; return; }
    if (this.seat === 'cover') { if (this.wild < 0.09) this.sit('beside'); return; }
    if (this.wild > 0.12 || Math.abs(s.bank) > 0.5) { this.next = Math.max(this.next, 8); if (this.seat !== 'beside' && this.seat !== 'dare' && this.seat !== 'asks') this.sit('beside'); return; }
    this.next -= dt;
    if (this.next > 0 || !this.home || this.seat === 'dare' || this.seat === 'asks') return;
    const r = this.rnd();
    if (this.seat === 'wide' && r < 0.55 && this.roomy) { this.rolls = r < 0.27 ? 1 : -1; this.turnedOver = 0; this.next = 7; return; }
    this.sit(this.seat !== 'beside' ? 'beside' : r < 0.3 ? 'low' : r < 0.5 ? 'ahead' : r < 0.62 ? 'close' : 'wide');
    this.next = this.seat === 'close' ? 7 : 13 + 14 * this.rnd();
  }
  cross() { this.sideTo = -this.sideTo; this.rest = TURN.rest + CROSS; this.held = 0; }

  /** What stands in his way and under his place: one question a frame. */
  see(s, world) {
    const { look, core, pos, a, b } = this;
    const i = look.turn++ % (2 * LOOK.length);
    const t = LOOK[i >> 1];
    const of = i & 1; // 0 the way he flies, 1 the way his place flies with us
    const q = Math.min(t, 2.4);
    const bend = 0.5 * q * q + (t - q) * q;
    if (of) {
      const { pull, offset } = this;
      b.x = s.pos.x + (offset.x + s.vel.x * t + pull.x * bend) * s.k;
      b.y = s.pos.y + offset.y + s.vel.y * t + pull.y * bend;
      b.z = s.pos.z + (offset.z + s.vel.z * t + pull.z * bend) * s.k;
      // Only the piece from the look before to this one: what a question costs grows with the square of its length.
      const e = i > 1 ? LOOK[(i >> 1) - 1] : 0;
      const r = Math.min(e, 2.4);
      const f = 0.5 * r * r + (e - r) * r;
      a.x = s.pos.x + (offset.x + s.vel.x * e + pull.x * f) * s.k;
      a.y = s.pos.y + offset.y + s.vel.y * e + pull.y * f;
      a.z = s.pos.z + (offset.z + s.vel.z * e + pull.z * f) * s.k;
    } else {
      const r = core.pathRate;
      const v = core.vel;
      b.x = pos.x + (v.x * t + (r.y * v.z - r.z * v.y) * bend) * s.k;
      b.y = pos.y + v.y * t;
      b.z = pos.z + (v.z * t + (r.x * v.y - r.y * v.x) * bend) * s.k;
      const t0 = i > 1 ? LOOK[(i >> 1) - 1] / t : 0;
      a.x = pos.x + (b.x - pos.x) * t0;
      a.z = pos.z + (b.z - pos.z) * t0;
    }
    const ground = world.ground(b.x, b.z);
    a.y = b.y = Math.min(a.y, b.y, pos.y) - 60;
    const roof = world.roof(a, b, CLEAR.half);
    look.h[i] = Math.max(ground == null ? -Infinity : ground + CLEAR.ground, roof > -1e4 ? roof + CLEAR.roof : -Infinity);
  }

  /** Where he wants to be: goal.p (true m from us), goal.v, goal.a. */
  plan(dt, s) {
    const { goal, unit: u, F, look } = this;
    const v = s.vel;
    const V = Math.max(20, v.length());
    this.ways.x = v.x / V; this.ways.y = v.y / V; this.ways.z = v.z / V;
    // Our acceleration, seen by somebody who needs a moment to believe it.
    const r = s.pathRate;
    const see = 1 - Math.exp(-5 * dt);
    this.speedOf = lag(this.speedOf, this.primed ? clamp((V - this.V) / dt, -25, 25) : 0, 3, dt);
    this.V = V;
    this.pull.x += (r.y * v.z - r.z * v.y + (this.speedOf * v.x) / V - this.pull.x) * see;
    this.pull.y += (r.z * v.x - r.x * v.z + (this.speedOf * v.y) / V - this.pull.y) * see;
    this.pull.z += (r.x * v.y - r.y * v.x + (this.speedOf * v.z) / V - this.pull.z) * see;
    // He keeps an eye on it at once and flies along when a turn has lasted a moment: a wing that rocks is no turn.
    const lean = s.bank < -0.2 ? -1 : s.bank > 0.2 ? 1 : 0;
    this.leant = lean === this.leans ? this.leant + dt : 0;
    this.leans = lean;
    this.sways = this.leant < 0.55 || (this.rocking && lean !== 0); // a swing, for all he knows
    const go = 1 - Math.exp(-(lean ? 0.8 + 5.2 * smooth(0.3, 0.7, this.leant) : 6) * dt);
    this.trust.x += (this.pull.x - this.trust.x) * go;
    this.trust.y += (this.pull.y - this.trust.y) * go;
    this.trust.z += (this.pull.z - this.trust.z) * go;
    // The floor under him, and what he has to climb for.
    let floor = -Infinity;
    let need = 0;
    let lift = 0;
    for (let i = 0; i < look.h.length; i++) {
      const t = LOOK[i >> 1];
      const top = look.h[i];
      if (i & 1) lift = Math.max(lift, (top - (s.pos.y + this.offset.y - this.lift + s.vel.y * t)) * (t > 3 ? 0.5 : 1));
      else {
        if (t < 2.5) floor = Math.max(floor, top - 6);
        need = Math.max(need, (2 * (top - this.pos.y - this.core.vel.y * Math.min(t, 1.2))) / Math.max(0.6, t) ** 2);
      }
    }
    this.floor = floor;
    this.needs = Math.min(need, 0.75 * F.nmax * G);
    this.lift = lag(this.lift, Math.max(0, lift), lift > this.lift ? 2.5 : 0.4, dt);
    this.roomy = floor < this.pos.y - 120;

    if (this.lead?.(this, dt, s)) { this.primed = false; return; }
    // His seat, moved to no faster than a hand would, and breathed on.
    const seat = SEATS[this.seat];
    const far = 1 + 1.3 * this.wild;
    const at = this.at;
    if (this.phase === 'join') {
      at[1] = Math.min(3.6, at[1] + ((this.since < 1 ? 62 : 24 + 38 * smooth(1.5, -16, at[1])) * dt) / u);
      at[0] = 1.6;
      at[2] = -0.12 + (at[2] + 0.12) * Math.exp(-0.22 * dt);
    } else for (let i = 0; i < 3; i++) at[i] += clamp((this.round(i, seat) * (i ? 1 : far) - at[i]) * 0.9, -9 / u - 0.25 * this.wild, 9 / u + 0.25 * this.wild) * dt;
    // Across: under and behind, over the top where the ground or a roof is near.
    this.turned = clamp(this.turned + (this.side === this.sideTo ? -this.turned : dt / CROSS), 0, 1);
    let across = this.side;
    let sink = 0;
    if (this.turned > 0) {
      const w = Math.PI * smooth(0, 1, this.turned);
      across = this.side * Math.cos(w);
      sink = Math.sin(w);
      if (this.turned >= 1) { this.side = this.sideTo; this.turned = 0; across = this.side; sink = 0; }
      else this.over = this.turned < 0.1 ? !this.roomy : this.over;
    }
    const t = this.t;
    const life = 1 + 1.5 * (s.ride?.lively ?? 0) + s.turb;
    this.dips = Math.max(0, (this.dips ?? 0) - dt);
    const x = u * at[0] * across + life * 1.9 * rough(0.16 * t, 3);
    const y = u * (at[2] + (this.over ? 1.5 : -1.5) * sink) + life * 1.3 * rough(0.19 * t, 5) + (this.seat === 'trail' ? 0 : this.lift) - 5 * Math.sin(Math.PI * Math.min(1, this.dips / 1.7));
    const z = u * (at[1] * (1 - sink) - 1.7 * sink) + life * 2.4 * rough(0.1 * t, 7);
    // In the plane of our wings to a part: in a turn he stands over the outer one, and never swings with a roll.
    if (!this.sways) this.plane = lag(this.plane ?? 0, clamp(wrap(s.bank), -1.1, 1.1) * 0.5 * (1 - 0.6 * this.wild), 1.6, dt);
    const flat = Math.max(0.2, Math.hypot(v.x, v.z)) || 1;
    const fx = v.x / V;
    const fy = v.y / V;
    const fz = v.z / V;
    const rx = -v.z / flat;
    const rz = v.x / flat;
    const ux = -rz * 0 - fy * (v.x / flat);
    const uz = -fy * (v.z / flat);
    const uy = flat / V;
    const c = Math.cos(this.plane);
    const n = Math.sin(this.plane);
    const side = x * c + y * n;
    const high = y * c - x * n;
    const ox = rx * side + ux * high + fx * z;
    const oy = uy * high + fy * z;
    const oz = rz * side + uz * high + fz * z;
    const { offset, drift } = this;
    if (this.primed) {
      const k = 1 - Math.exp(-6 * dt);
      drift.x += (clamp((ox - offset.x) / dt, -95, 95) - drift.x) * k;
      drift.y += (clamp((oy - offset.y) / dt, -95, 95) - drift.y) * k;
      drift.z += (clamp((oz - offset.z) / dt, -95, 95) - drift.z) * k;
    }
    this.primed = true;
    offset.x = ox; offset.y = oy; offset.z = oz;
    goal.p.x = ox; goal.p.y = oy; goal.p.z = oz;
    goal.v.x = v.x + drift.x; goal.v.y = v.y + drift.y; goal.v.z = v.z + drift.z;
    Object.assign(goal.a, this.trust);
    this.error = Math.hypot(ox - this.rel.x, oy - this.rel.y, oz - this.rel.z);
  }

  /** Spans ahead of us, along the way we fly. */
  get ahead() { return (this.rel.x * this.ways.x + this.rel.y * this.ways.y + this.rel.z * this.ways.z) / this.unit; }

  /** From beside to behind and back he goes round us, never through: first back, then in; first out, then forward. */
  round(i, seat) {
    const { ahead } = this;
    if (i === 0 && seat[0] < 1.6 && ahead > -1.5) return 2.3;
    if (i === 1 && seat[1] > -1 && this.at[0] < 1.7) return Math.min(seat[1], -1.8);
    return seat[i];
  }

  /** One step of the stick. x, y, z: how far our own place is behind that of the frame, scene units. */
  steer(h, s, x, y, z) {
    const { core, F, goal, want, pos, gap } = this;
    const late = lateness(F);
    const v = core.vel;
    // Both where they will be when an answer comes.
    gap.x = goal.p.x - (pos.x - s.pos.x - x) / s.k;
    gap.y = goal.p.y - (pos.y - s.pos.y - y);
    gap.z = goal.p.z - (pos.z - s.pos.z - z) / s.k;
    const r = core.pathRate;
    const ax = r.y * v.z - r.z * v.y;
    const ay = r.z * v.x - r.x * v.z;
    const az = r.x * v.y - r.y * v.x;
    const hl = 0.5 * late * late;
    const dx = goal.v.x - v.x;
    const dy = goal.v.y - v.y;
    const dz = goal.v.z - v.z;
    let ex = gap.x + dx * late + (goal.a.x - ax) * hl;
    let ey = gap.y + dy * late + (goal.a.y - ay) * hl;
    let ez = gap.z + dz * late + (goal.a.z - az) * hl;
    // Along the way he closes no faster than brake and engine can take off again; across it the wing is stronger than both.
    const gv = Math.max(20, Math.hypot(goal.v.x, goal.v.y, goal.v.z));
    const tx = goal.v.x / gv;
    const ty = goal.v.y / gv;
    const tz = goal.v.z / gv;
    const along = ex * tx + ey * ty + ez * tz;
    const stops = along > 0 ? 0.6 * clamp(F.nmax / 7, 0.3, 1.3) * G * Math.min(1.8, (core.qbar * Math.min(1, gv / core.speed) ** 2) / (0.6125 * F.ias.cruise ** 2)) + (0.4 * core.drag) / F.m : 4 + 0.6 * Math.max(0, core.excess) * G;
    ex -= along * tx; ey -= along * ty; ez -= along * tz;
    const e = Math.max(1e-3, Math.hypot(ex, ey, ez));
    const slack = Math.max(0, 1 - this.slack / e);
    ex *= slack; ey *= slack; ez *= slack;
    // The nearer, the slower: how fast he closes on his place, and how hard he works for it.
    const hard = clamp(e / (4 * this.unit), 0, 1);
    const w = 0.62 + 0.3 * hard;
    const quiet = this.quiet = this.phase === 'hold' && !this.lead && this.dist < 5 * this.unit && (this.rocking || this.owes > 0 || this.rocks > 0); // we rock, or he answers: no hard ways
    // While we swing from side to side, and in the first moment of any turn, he flies straight on: that is the middle of a rock.
    const soft = (this.phase === 'hold' || this.phase === 'settle') && !this.lead && this.dist < 5 * this.unit && this.sways;
    const most = soft ? 0.5 * G : quiet ? 1.6 * G : (this.lead && this.most ? this.most : 0.45) * F.nmax * G;
    const close = Math.min(w * e * 0.62, Math.sqrt(0.9 * most * e), 130) / e;
    const on = Math.sign(along) * Math.min(0.5 * Math.abs(along), Math.sqrt(1.5 * stops * Math.abs(along)), 140);
    const kd = 1.75 * w;
    want.x = kd * (dx + ex * close + tx * on);
    want.y = kd * (dy + ey * close + ty * on);
    want.z = kd * (dz + ez * close + tz * on);
    const big = Math.hypot(want.x, want.y, want.z);
    if (big > most) { want.x *= most / big; want.y *= most / big; want.z *= most / big; }
    want.x += goal.a.x;
    want.y += goal.a.y;
    want.z += goal.a.z;
    if (soft || quiet) want.y = Math.max(want.y, (soft ? -0.5 : -1.6) * G);
    this.part(s, x, y, z);
    if (this.needs > 0 && this.needs > want.y) want.y = this.needs;
    const over = want.y < -1.2 * G && this.roomy && !this.owes;
    this.rocks = Math.max(0, this.rocks - h);
    const lean = this.rocks > 0 ? 0.34 * Math.sin((3 - this.rocks) * ((2 * Math.PI) / 1.5)) * smooth(0, 0.3, this.rocks) * smooth(3, 2.7, this.rocks) : 0;
    handle(core, F, want, this.cmd, over, lean);
    this.cmd.roll = 0;
    if (this.rolls) {
      this.turnedOver += core.p * h;
      if (Math.abs(this.turnedOver) > 2 * Math.PI - Math.abs(core.p) / F.wp || this.needs > 5) this.rolls = 0;
      else { this.cmd.roll = this.rolls * clamp(2.9 / ((F.roll * Math.PI) / 180), 0, 1); this.cmd.fly.load = 0.55 + 0.5 * Math.cos(core.bank); }
    }
    core.agl = this.floor > -1e4 ? Math.max(0, pos.y - this.floor + CLEAR.ground) : Infinity;
  }

  /** Never touches: if the two would pass closer than he likes within the next seconds, he makes room, and that goes before his place. */
  part(s, x, y, z) {
    const { core, pos, want, pull } = this;
    const rx = (pos.x - s.pos.x - x) / s.k;
    const ry = pos.y - s.pos.y - y;
    const rz = (pos.z - s.pos.z - z) / s.k;
    const ux = core.vel.x - s.vel.x;
    const uy = core.vel.y - s.vel.y;
    const uz = core.vel.z - s.vel.z;
    const r = core.pathRate;
    const v = core.vel;
    const sway = this.sways ? 0.3 : 1; // the next swing takes back what this one brings; and nobody answers before he has seen it
    const ax = r.y * v.z - r.z * v.y - pull.x * sway;
    const ay = r.z * v.x - r.x * v.z - pull.y * sway;
    const az = r.x * v.y - r.y * v.x - pull.z * sway;
    const least = this.seat === 'close' || this.seat === 'dare' || this.seat === 'asks' || this.phase === 'join' || (this.quiet && this.wild < 0.05) ? 0.75 * this.least : this.quiet ? 0.9 * this.least : this.least;
    const room = least * (1.04 + 0.28 * Math.max(smooth(0.01, 0.1, this.wild), smooth(3, 10, Math.hypot(ux, uy, uz) + 0.6 * Math.hypot(ax, ay, az)))); // who hangs there quietly needs no more than his place
    let worst = 0;
    let bx = 0; let by = 0; let bz = 0; let bt = 0;
    for (let i = 0; i < 9; i++) {
      const t = i * 0.22;
      const q = t < 0.9 ? 0.5 * t * t : 0.9 * (t - 0.45); // nobody pulls for longer than that without a new thought
      const cx = rx + ux * t + ax * q;
      const cy = ry + uy * t + ay * q;
      const cz = rz + uz * t + az * q;
      const d = Math.hypot(cx, cy, cz);
      const short = room - d;
      if (short > worst) { worst = short; bx = cx; by = cy; bz = cz; bt = t; }
    }
    if (!worst) return;
    let d = Math.hypot(bx, by, bz);
    if (d < 4) { bx = rx; by = ry + 6; bz = rz; d = Math.max(1, Math.hypot(bx, by, bz)); }
    // We turn flat into him: he goes over us, or under where there is room; and never into the ground.
    const flat = Math.hypot(pull.x, pull.z);
    const into = -(pull.x * bx + pull.z * bz) / d;
    if (flat > 0.7 * G && !this.sways && !this.rocking) by += (by < -3 && this.floor < pos.y - 90 ? -1 : 1) * d * 0.9 * smooth(0.5 * G, 3 * G, Math.max(into, 0.4 * flat));
    if (this.floor > pos.y - 40 && by < 0) by *= 0.2;
    d = Math.max(1, Math.hypot(bx, by, bz));
    // While both hang there quietly he eases out; the hard way is for when it is on.
    const calm = 2.5 + 1.6 * Math.hypot(ux, uy, uz) + 1.1 * Math.hypot(pull.x, pull.y, pull.z) + 200 * this.wild;
    const push = Math.min(0.85 * this.F.nmax * G, calm, (3.2 * worst) / Math.max(0.5, bt) ** 2);
    const toward = Math.min(0, (want.x * bx + want.y * by + want.z * bz) / d);
    const add = push - toward;
    want.x += (add * bx) / d;
    want.y += (add * by) / d;
    want.z += (add * bz) / d;
  }
}
