import { onSoftGround, rollSpeed } from '../flight/state.js';
import { rough } from '../flight/camera/shake.js';

/**
 * The pilot's body in the seat: a head of six kilos on a neck that gives. What the loads do to it, what it does to see
 * better, and what it does when nothing happens. The world is far away, so a head that moves a centimetre moves the
 * cabin and never the world: here lies the weight of flying, and the view still answers the stick in the same picture.
 * Pure. Metres in cabin axes (x right, y up, z aft); radians, positive: up, to the right, right ear down.
 */
const DEG = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const BODY = {
  neck: 12.5, give: 0.52, // rad/s and damping: it swings through once, by an eighth, and stands after half a second
  sag: 0.036, soft: 2.8, // m the head sinks at most, and the g it takes for two thirds of that: the first g is felt the most
  rise: 0.024, // m for every g less than one: in a push the shoulders come up against the straps
  ride: 3.2, // how much more a g of rough air moves it than one that is pulled: nobody braces for it
  aside: 0.017, over: 0.75, // m for a g from the side; m the head sits over the axis the aircraft rolls about: a roll that begins throws it aside
  push: 0.026, brace: 0.022, used: 1.7, // m for a g from ahead; more while it is new; 1/s at which the body gets used to it
  lean: 0.024, // m into the turn, to see over the sill
  nod: 2.6 * DEG, braceNod: 2.3 * DEG, back: 0.8 * DEG, // chin down under eight g; thrown forward by a wire or a brake; pressed back by the engine
  lead: 0.32, leadMost: 9 * DEG, // s the eyes run ahead of the bend, and how far at most
  inward: 3.2 * DEG, // the head turns into a steep turn
  level: 6.6 * DEG, first: 2.4 * DEG, levelMost: 7 * DEG, // it leans back toward the horizon, and goes into a roll before the wings do; the owner's limit for all of it together is nine degrees
};

/** A weight on a spring that swings through a little. The same at any frame rate. */
export class Sprung {
  constructor(omega, zeta) { this.x = this.v = 0; this.omega = omega; this.zeta = zeta; }
  step(to, dt) {
    const a = this.zeta * this.omega, w = this.omega * Math.sqrt(1 - this.zeta * this.zeta), d = this.x - to, b = (this.v + a * d) / w, e = Math.exp(-a * dt), c = Math.cos(w * dt), s = Math.sin(w * dt);
    this.x = to + e * (d * c + b * s);
    this.v = e * (this.v * c - (a * b + w * d) * s);
    return this.x;
  }
}
/** Faster than one can follow, slower than the screen: 9 to 16 times a second. */
const tremble = (t, seed) => 0.75 * rough(t, seed) + 0.25 * rough(1.6 * t, seed + 5);

export class PilotBody {
  constructor() {
    const neck = (k = 1, z = BODY.give) => new Sprung(BODY.neck * k, z);
    Object.assign(this, { sx: neck(), sy: neck(), sz: neck(0.8), nodding: neck(0.75), tilt: neck(0.8, 0.7), leaning: neck(0.32, 0.9), up: neck(0.5, 0.9), aside: neck(0.5, 0.9), level: neck(0.5, 0.95) });
    this.reset();
  }
  reset() {
    for (const s of Object.values(this)) if (s instanceof Sprung) s.x = s.v = 0;
    Object.assign(this, { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, p: null, turning: 0, new: 0, used: 0, kick: 0, effort: 0, breath: 0, t: 0, gear: null });
    this.blow = { x: 0, y: 0, z: 0, nod: 0 }; // speed a blow still has to give: it goes into the body over a few pictures, or the head would stand in another place at once
  }
  /**
   * s: the flight state. rate: the bend of the path in cabin axes, rad/s. right: how far the right wing points down, -1..1.
   * share: how much the player wants of what shakes (0..1); still: they want no motion at all.
   */
  step(s, dt, { rate, right, share = 1, still = false }) {
    const B = BODY;
    if (still) { this.reset(); return this; }
    if (dt <= 0) return this;
    this.t += dt;
    const { t } = this, n = clamp(s.n + B.ride * s.ride.load, -3, 12), more = n - 1, strong = share ** 0.5;
    this.blows(s, share);
    const { blow } = this, gives = 1 - Math.exp(-dt / 0.038);
    for (const [k, spring] of [['x', this.sx], ['y', this.sy], ['z', this.sz], ['nod', this.nodding]]) { spring.v += blow[k] * gives; blow[k] -= blow[k] * gives; }

    // What the seat does to the head: the aircraft goes, the head stays behind.
    const began = clamp((s.p - (this.p ?? s.p)) / dt, -14, 14);
    this.p = s.p;
    this.turning += (began - this.turning) * (1 - Math.exp(-22 * dt));
    const side = clamp(s.ny + (this.turning * B.over) / 9.81, -2, 2);
    this.used += (s.ax - this.used) * (1 - Math.exp(-B.used * dt));
    const sudden = clamp(s.ax - this.used, -1.6, 1.6);
    const x = this.sx.step(-B.aside * side * strong, dt);
    const y = this.sy.step((more > 0 ? -B.sag * (1 - Math.exp(-more / B.soft)) : -B.rise * more) * strong, dt);
    const z = this.sz.step((B.push * clamp(s.ax, -1.5, 1.5) + B.brace * sudden) * strong, dt);
    const nod = this.nodding.step((B.braceNod * Math.min(sudden, 0) + B.back * clamp(s.ax, 0, 1.5) - (B.nod * clamp(more, 0, 9)) / 8) * strong, dt);
    const tilt = this.tilt.step(-0.9 * DEG * side * strong, dt);

    // What he does himself: he looks where the turn goes and leans into it, and holds his head toward the horizon.
    const steep = smooth(0.15, 1.8, more), into = this.leaning.step(right * steep, dt);
    const up = this.up.step(clamp(B.lead * rate.x, -0.4 * B.leadMost, B.leadMost), dt);
    const aside = this.aside.step(clamp(-B.lead * rate.y, -B.leadMost, B.leadMost), dt);
    const level = this.level.step(clamp(B.level * right - B.first * Math.tanh(s.p / 2), -B.levelMost, B.levelMost), dt);

    // And when nothing happens: he breathes, harder after hard work, and never sits quite still.
    this.effort += (smooth(2.5, 7, n) - this.effort) * (1 - Math.exp(-dt / (n > 2.5 ? 1.5 : 9)));
    this.breath = (this.breath + dt * (0.23 + 0.22 * this.effort)) % 1;
    const chest = this.chest = Math.sin(2 * Math.PI * this.breath) * (0.0010 + 0.0016 * this.effort) * (1 - 0.7 * smooth(4, 6, n));
    const buzz = this.shiver(s, share);
    this.x = x + B.lean * into + 0.0034 * rough(0.13 * t, 31) + buzz * 0.6 * tremble(12 * t, 41);
    this.y = y + chest + 0.0016 * rough(0.11 * t, 32) + buzz * tremble(14 * t, 42);
    this.z = z - 0.4 * chest + 0.0016 * rough(0.09 * t, 33);
    this.pitch = nod + up + 0.20 * DEG * rough(0.16 * t, 34) + 0.05 * chest;
    this.yaw = aside + B.inward * into + 0.40 * DEG * rough(0.12 * t, 35);
    this.roll = tilt + level + 0.18 * DEG * rough(0.10 * t, 36);
    return this;
  }
  /** What comes at once: wheels, wires, a wake, the burner. */
  blows(s, share) {
    for (const e of s.events) {
      const wheels = { touchdown: 1, bounce: 0.7, 'nose-down': 0.45 }[e.type];
      if (wheels) {
        const sink = Math.min(4, e.sink ?? 1);
        this.blow.y -= wheels * (0.20 + 0.20 * sink) * share;
        this.blow.nod -= wheels * (15 + 14 * sink) * DEG * share;
        this.kick = Math.max(this.kick, wheels * (0.4 + 0.25 * sink));
      } else if (e.type === 'burner-on') { this.blow.z += 0.08 * share; this.kick = Math.max(this.kick, 0.5); }
      else if (e.type === 'tyre' || e.type === 'trap' || e.type === 'shot') this.kick = 1;
      else if (e.type === 'wake' || e.type === 'bump') { const k = e.force ?? 0.6; this.kick = Math.max(this.kick, 0.9 * k); this.blow.x += 0.13 * k * share * Math.sign(rough(this.t * 3, 51)); }
    }
    // The wheels lock with a knock one feels in the seat.
    const { gear } = s.surf, last = this.gear ?? gear;
    if ((gear > 0.985 && last <= 0.985) || (gear < 0.015 && last >= 0.015)) this.kick = Math.max(this.kick, 0.45);
    this.gear = gear;
  }
  /** Metres the cabin shakes against the eye. */
  shiver(s, share) {
    this.kick *= Math.exp(-7 * s.dt);
    const wheels = smooth(3, 60, rollSpeed(s)) * (onSoftGround(s) ? 0.0032 : 0.0011);
    return share * (0.0030 * s.buffet ** 1.3 + 0.0007 * s.transonic + 0.0005 * s.reheat + 0.0008 * smooth(5, 9, s.n) + 0.0007 * s.turb + 0.0006 * s.race + 0.0012 * smooth(4, 24, s.wake) + wheels + 0.0028 * this.kick + 0.00009);
  }
}
