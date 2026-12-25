import { Quaternion, Vector3 } from 'three';
import { readAttitude, smooth } from './core.js';

const HZ = 30;
const KEEP = 360 * HZ; // six minutes of flight, 3.2 MB
const TIME = 5; // t, x, y, z, and the wall clock the traffic goes by
const NUMBERS = ['tas', 'p', 'qr', 'r', 'alpha', 'beta', 'alphaMax', 'n', 'ny', 'ax', 'stall', 'buffet', 'highG', 'psm', 'spool', 'reheat', 'throttle', 'thrust', 'agl', 'near', 'asked', 'turb'];
const WHEEL = ['load', 'travel', 'skid', 'spin', 'steer'];
const DECK = ['near', 'on', 'distance', 'ball', 'line', 'hook', 'wire', 'out', 'shot']; // PHYSICS: a ship, its wires and catapults
const FLAGS = ['inverted', 'grounded', 'overWater'];
const SEATED = 1 << FLAGS.length;

/** What a sample keeps besides the aircraft: the picture the player had of it (true metres and axes), and what the old engine note goes by. */
const createAside = () => ({ off: new Vector3(), q: new Quaternion(), fov: 55, seated: false, enginePower: 0, engineSpool: 0 });
/** Every number of a sample, as [object, key]. */
function slotsOf(s, aside) {
  const each = (o, keys) => keys.map((k) => [o, k]);
  return [...each(s.q, ['x', 'y', 'z', 'w']), ...each(aside.q, ['x', 'y', 'z', 'w']), ...each(s.vel, ['x', 'y', 'z']), ...each(s.pathRate, ['x', 'y', 'z']),
    ...each(s, NUMBERS), ...each(s.stick, Object.keys(s.stick)), ...each(s.surf, Object.keys(s.surf)), ...each(s.wind, ['x', 'y', 'z']), ...s.wheels.flatMap((w) => each(w, WHEEL)), ...each(s.deck, DECK), ...each(aside.off, ['x', 'y', 'z']), ...each(aside, ['fov', 'enginePower', 'engineSpool'])];
}

/**
 * The last six minutes of flight, thirty moments a second. A moment is written from the flight state and read back
 * into one, so whoever draws, films or sounds the aircraft from the state needs to know nothing about recordings.
 */
export class Recording {
  constructor(state) {
    this.s = state;
    this.aside = createAside();
    this.slots = slotsOf(state, this.aside);
    this.width = this.slots.length + 1;
    this.wire = this.slots.findIndex(([, key]) => key === 'wire');
    this.time = new Float64Array(KEEP * TIME);
    this.data = new Float32Array(KEEP * this.width);
    this.readers = new Map([[state, { slots: this.slots, aside: this.aside }]]);
    this.clear();
  }
  clear() {
    this.first = this.count = 0;
    this.marks = []; // what happened: { t, type, ... } as in state.events
  }
  at(i) { return (this.first + i) % KEEP; }
  get t0() { return this.count ? this.time[this.at(0) * TIME] : 0; }
  get t1() { return this.count ? this.time[this.at(this.count - 1) * TIME] : 0; }

  /** Keep this moment, if the last one is a thirtieth of a second old or it matters. wall: seconds. heave: how far the wheels lift the hull, m. */
  keep(wall, heave = 0, matters = false) {
    const { s, time, data, slots, width } = this;
    for (const e of s.events) this.marks.push({ ...e, t: s.t });
    const last = this.count ? this.at(this.count - 1) : -1;
    if (last >= 0) {
      const since = s.t - time[last * TIME];
      const far = Math.hypot((s.pos.x - time[last * TIME + 1]) / s.k, s.pos.y - time[last * TIME + 2], (s.pos.z - time[last * TIME + 3]) / s.k);
      // Somebody carried the aircraft elsewhere: what came before belongs to another flight.
      if (since < 0 || far > 60 + 3 * s.tas * Math.max(since, 0.05)) this.clear();
      else if (since < 0.9 / HZ && !matters) return;
    }
    if (this.count === KEEP) this.first = (this.first + 1) % KEEP;
    else this.count++;
    const i = this.at(this.count - 1);
    time.set([s.t, s.pos.x, s.pos.y + heave, s.pos.z, wall], i * TIME);
    const from = i * width;
    for (let j = 0; j < slots.length; j++) data[from + j] = Math.min(9e9, slots[j][0][slots[j][1]]); // an infinite distance cannot be mixed
    // Neighbours are mixed number by number, so an attitude must not change its sign from one to the next.
    if (this.count > 1) {
      for (const q of [from, from + 4]) {
        const p = this.at(this.count - 2) * width + q - from;
        if (data[q] * data[p] + data[q + 1] * data[p + 1] + data[q + 2] * data[p + 2] + data[q + 3] * data[p + 3] < 0) for (let j = q; j < q + 4; j++) data[j] = -data[j];
      }
    }
    data[from + slots.length] = FLAGS.reduce((bits, k, b) => bits | (s[k] ? 1 << b : 0), this.aside.seated ? SEATED : 0);
    const start = this.t0;
    if (this.marks[0]?.t < start) this.marks = this.marks.filter((e) => e.t >= start);
  }

  /** Forget everything after t: the flight goes on from there. */
  cut(t) {
    while (this.count > 1 && this.time[this.at(this.count - 1) * TIME] > t) this.count--;
    this.marks = this.marks.filter((e) => e.t <= t);
  }

  /** Read the moment t into a flight state (the live one, or a scratch copy for planning). Returns the wall clock of that moment. */
  read(t, s = this.s) {
    let reader = this.readers.get(s);
    if (!reader) {
      const aside = createAside();
      this.readers.set(s, (reader = { slots: slotsOf(s, aside), aside }));
    }
    const { slots, aside } = reader;
    const { time, data, width } = this;
    let lo = 0;
    let hi = Math.max(0, this.count - 1);
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (time[this.at(mid) * TIME] <= t) lo = mid;
      else hi = mid;
    }
    const a = this.at(lo);
    const b = this.at(hi);
    const ta = time[a * TIME];
    const h = Math.max(1e-6, time[b * TIME] - ta);
    const u = a === b ? 0 : Math.min(1, Math.max(0, (t - ta) / h));
    const from = a * width;
    const to = b * width;
    for (let j = 0; j < slots.length; j++) slots[j][0][slots[j][1]] = data[from + j] + (data[to + j] - data[from + j]) * u;
    s.deck.wire = data[(u < 0.5 ? from : to) + this.wire]; // between wire 3 and none there is no wire 2
    s.q.normalize();
    aside.q.normalize();
    // The path between two moments is the curve that leaves the first and meets the second with their own speeds.
    s.k = this.s.k;
    const uu = u * u;
    const uuu = uu * u;
    const v0 = from + 8;
    const v1 = to + 8;
    ['x', 'y', 'z'].forEach((axis, i) => {
      const scale = h * (axis === 'y' ? 1 : s.k);
      s.pos[axis] = (2 * uuu - 3 * uu + 1) * time[a * TIME + 1 + i] + (uuu - 2 * uu + u) * scale * data[v0 + i] +
        (3 * uu - 2 * uuu) * time[b * TIME + 1 + i] + (uuu - uu) * scale * data[v1 + i];
    });
    const bits = data[(u < 0.5 ? from : to) + slots.length];
    FLAGS.forEach((k, bit) => { s[k] = !!(bits & (1 << bit)); });
    aside.seated = !!(bits & SEATED);
    readAttitude(s.q, s);
    s.t = t;
    s.strain = smooth(3, 9, s.n);
    return time[a * TIME + 4] + (time[b * TIME + 4] - time[a * TIME + 4]) * u;
  }
}

const plain = (o) => Object.entries(o).filter(([, v]) => v === null || (typeof v !== 'object' && typeof v !== 'function'));

/**
 * While a recording moves the aircraft, everybody who reads the flight model has to see the recorded moment too:
 * terrain, shadows, effects, sound. take() remembers the live flight, show() writes the moment in the flight state
 * over it, give() puts the live flight back to the last bit.
 */
export class Puppet {
  constructor(flight, state) {
    this.flight = flight;
    this.s = state;
    this.kept = null;
    this.live = flight.pos.clone(); // where the flight waits
    this.clock = 0; // the moment the ship at sea stands at, on the clock of the flight state
  }
  /** What sails has to be where it was then. */
  sail(t) {
    this.flight.world?.sail(t - this.clock);
    this.clock = t;
  }
  take() {
    const { flight, s } = this;
    const { dynamics, operations: ops } = flight;
    const { view } = dynamics;
    this.kept = {
      flight: plain(flight), dynamics: plain(dynamics), view: plain(view), ops: ops && { gear: ops.gear, flaps: ops.flaps },
      vectors: [flight.pos, view.pos, view.vel, view.orientation, s.pos, s.q, s.vel, s.pathRate].map((v) => [v, v.clone()]),
      core: dynamics.core, t: s.t,
    };
    this.live.copy(flight.pos);
    this.clock = s.t;
    // The readers of dynamics.load, buffet, stalled and margin ask the core; give them one that answers from the state.
    dynamics.core = Object.assign(Object.create(dynamics.core), { vel: s.vel, q: s.q, pathRate: s.pathRate, recovering: false });
  }
  show(aside) {
    const { flight, s } = this;
    const { dynamics, operations: ops, presentation } = flight;
    const { view, core } = dynamics;
    this.sail(s.t);
    flight.pos.copy(s.pos);
    const track = Math.atan2(s.vel.x, -s.vel.z);
    const path = Math.atan2(s.vel.y, Math.hypot(s.vel.x, s.vel.z));
    Object.assign(flight, {
      heading: s.heading, pitch: s.pitch, bank: s.bank, speed: s.tas, path, track, rollRate: s.p, turnRate: -s.pathRate.y, pitchRate: s.qr,
      airspeedRate: s.ax * 9.80665, enginePower: aside.enginePower, engineSpool: aside.engineSpool, boosting: s.reheat > 0.3, agl: s.pos.y - flight.groundElev,
    });
    view.pos.copy(s.pos);
    view.vel.copy(s.vel);
    view.orientation.copy(s.q);
    Object.assign(view, { heading: s.heading, pitch: s.pitch, bank: s.bank, path, track });
    dynamics.active = true;
    dynamics.preset = s.reheat > 0.3 ? 'boost' : 'cruise';
    dynamics.loopInverted = s.inverted;
    for (const k of ['p', 'qr', 'r', 'alpha', 'beta', 'alphaMax', 'n', 'ny', 'ax', 'stall', 'buffet', 'highG', 'psm', 'spool', 'reheat', 'thrust', 'eas']) core[k] = s[k];
    if (ops) {
      ops.gear = s.surf.gear;
      ops.flaps = s.surf.flap;
    }
    // The recorded attitude already holds what the runway model adds for the eye.
    if (presentation) presentation.pitchOffset = presentation.rollOffset = presentation.heaveM = presentation.seatImpulse = 0;
  }
  /** Somebody else has already put the aircraft where it goes on: only let go. */
  drop() {
    if (this.kept) this.flight.dynamics.core = this.kept.core;
    this.kept = null;
  }
  give() {
    const { flight, s, kept } = this;
    if (!kept) return;
    const { dynamics, operations: ops } = flight;
    this.drop();
    for (const [v, was] of kept.vectors) v.copy(was);
    Object.assign(flight, Object.fromEntries(kept.flight));
    Object.assign(dynamics, Object.fromEntries(kept.dynamics));
    Object.assign(dynamics.view, Object.fromEntries(kept.view));
    if (ops && kept.ops) Object.assign(ops, kept.ops);
    if (flight.renderPos) {
      Object.assign(flight.renderPos, { x: flight.pos.x, y: flight.pos.y, z: flight.pos.z }); // plain objects, see render-view.js
      Object.assign(flight.renderAtt, { heading: flight.heading, pitch: flight.pitch, bank: flight.bank });
    }
    s.t = kept.t;
    this.sail(s.t);
  }
}
