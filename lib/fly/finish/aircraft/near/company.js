import { rough } from '../../flight/camera/shake.js';

/**
 * What tells an aircraft beside us from a picture of one. It rides in the same air as we do; and when we hold station with it
 * for a few seconds, or rock our wings, it answers: a head turns in the cockpit, the landing lamps blink twice, the wings rock,
 * a hand waves. All of it a pilot's own manners, and nothing in it moves the track the feed gives it.
 *
 *   frame(cands, runtime, dt)   once a frame: who keeps us company, and how far his answer has come
 *   sway(track, out)            { x, y m, roll, pitch rad } to add to where it is drawn
 *   lamps(track, state)         the landing lamps while they blink
 *   crew                        { left, right: rad the heads are turned to the left, wave 0..1, light 0..1: that over their heads } of the one beside us
 */
export const COMPANY = {
  near: 260, drift: 14, sees: -0.5, // m from hull to hull; m/s one may move against the other; cosine from its nose behind which nobody there can see us
  heads: 1.2, answers: 4, again: 75, // s together until the first head turns, until it answers, until it would answer once more by itself
  rocks: 0.2, within: 3.6, // rad to either side that count as rocking one's wings, and the s both must come in
  air: 3200, // m: farther out nobody sees that it rides in air
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const seedOf = (hex) => { let h = 7; for (let i = 0; i < hex.length; i++) h = (Math.imul(h, 31) + hex.charCodeAt(i)) >>> 0; return h % 997; };
/** Landing lamps on, by the seconds since the answer began: twice, as long as a hand needs for the switch. */
export const blinks = (t) => (t >= 0 && t < 0.42) || (t >= 0.85 && t < 1.27);
/** Bank of the answer, rad: twice to either side. span m: a heavy one takes its time. */
export function rocking(t, span) {
  const big = smooth(30, 65, span);
  const period = 2.5 + 1.9 * big;
  const s = (t - 1.9) / period;
  return s <= 0 || s >= 2 ? 0 : (0.17 - 0.075 * big) * Math.sin(2 * Math.PI * s) * smooth(0, 0.25, s) * smooth(2, 1.7, s);
}
export const lasts = (span) => 1.9 + 2 * (2.5 + 1.9 * smooth(30, 65, span)) + 1.5;

export class Company {
  constructor() {
    this.t = 0;
    this.hex = null; // who flies beside us
    this.held = 0; // s together
    this.since = Infinity; // s since the answer began
    this.span = 34;
    this.met = new Map(); // hex -> when it answered last
    this.bank = { left: -Infinity, right: -Infinity }; // when we last leaned to either side
    this.crew = { left: 0, right: 0, wave: 0, light: 0 };
    this.told = null; // { hex } in the frame in which it begins to answer
    this.lively = 0;
    this.rel = { x: 0, y: 0, z: 0 }; // m from us to it, true frame
    this.together = 0; // 0..1: how much it belongs in our picture
  }
  frame(cands, runtime, dt) {
    const s = runtime?.flightState;
    this.told = null;
    if (!s) return;
    this.t += dt;
    const { t } = this;
    this.lively = s.ride?.lively ?? 0;
    if (s.bank < -COMPANY.rocks) this.bank.left = t;
    if (s.bank > COMPANY.rocks) this.bank.right = t;
    let best = null;
    for (const c of cands) {
      if (c.flags & 1 || c.own || !(c.distM < COMPANY.near + 40) || !c.fix1) continue;
      const slow = Math.hypot(c.fix1.vE - s.vel.x, (c.fix1.vUp || 0) - s.vel.y, -c.fix1.vN - s.vel.z);
      if (slow > COMPANY.drift * (c.hex === this.hex ? 1.6 : 1) || (best && c.distM > best.distM)) continue;
      const x = (s.pos.x - c.rx) / s.k;
      const z = (s.pos.z - c.rz) / s.k;
      const ahead = (x * Math.sin(c.yaw) - z * Math.cos(c.yaw)) / Math.max(1, Math.hypot(x, z));
      if (ahead < COMPANY.sees) continue;
      best = c;
      this.aside = x * Math.cos(c.yaw) + z * Math.sin(c.yaw);
      this.ahead = x * Math.sin(c.yaw) - z * Math.cos(c.yaw);
    }
    if (best) {
      if (best.hex !== this.hex) Object.assign(this, { hex: best.hex, held: 0, since: Infinity });
      this.held += dt;
      this.span = best.fleetType?.spec ? best.fleetType.spec.length : 34; // about as wide as it is long
      Object.assign(this.rel, { x: (best.rx - s.pos.x) / s.k, y: (best.ryd ?? best.ry) - s.pos.y, z: (best.rz - s.pos.z) / s.k });
    } else {
      this.held = Math.max(0, this.held - 0.7 * dt);
      if (this.held === 0 && this.since > lasts(this.span)) this.hex = null;
    }
    this.together += ((best && this.held > 0.6 ? 1 : 0) - this.together) * (1 - Math.exp(-0.9 * dt));
    this.since += dt;
    const free = this.since > lasts(this.span) + 1.5;
    const waved = Math.abs(this.bank.left - this.bank.right) < COMPANY.within && Math.min(this.bank.left, this.bank.right) > t - COMPANY.within && Math.abs(s.bank) < COMPANY.rocks;
    if (best && free && ((this.held > COMPANY.answers && !(t - this.met.get(best.hex) < COMPANY.again)) || (waved && this.held > 0.8))) {
      this.since = 0;
      this.met.set(best.hex, t);
      this.bank.left = this.bank.right = -Infinity;
      this.told = { hex: best.hex };
    }
    // ---- the two in front ----
    const { crew } = this;
    // They look over when we come, while they answer, and now and then afterwards.
    const looks = this.hex && (this.held > COMPANY.heads && this.held < COMPANY.heads + 9 || this.since < lasts(this.span) + 2 || rough(0.11 * t, 5) > 0.28);
    const way = looks ? Math.max(-1.35, Math.min(1.35, -Math.atan2(this.aside, Math.max(1, this.ahead)))) : 0;
    const right = this.aside > 0;
    const turn = (was, to, rate) => was + (to - was) * (1 - Math.exp(-rate * dt));
    // He on our side sooner and further; the other one leans forward to see past him.
    crew.left = turn(crew.left, right ? (this.held > 3 ? 0.8 * way : 0) : way, right ? 3 : 5);
    crew.right = turn(crew.right, right ? way : this.held > 3 ? 0.8 * way : 0, right ? 5 : 3);
    crew.light = turn(crew.light, this.hex && this.held > 2 && (this.held < 14 || this.since < lasts(this.span) + 3) ? 1 : 0, 9); // whoever wants to be seen switches it on
    crew.wave = turn(crew.wave, this.since > 2.4 && this.since < lasts(this.span) ? 1 : 0, 6);
  }
  sway(track, out) {
    out.x = out.y = out.roll = out.pitch = 0;
    if (track.flags & 1 || !(track.distM < COMPANY.air)) return out;
    const far = smooth(COMPANY.air, 0.5 * COMPANY.air, track.distM);
    const size = Math.min(2, Math.max(0.6, (track.fleetType?.spec?.length ?? 34) / 34));
    const seed = (track.company ??= seedOf(track.hex));
    const slow = this.t / (3.1 * size ** 0.5);
    const k = far * Math.min(1.4, this.lively + 0.06);
    out.y = k * 0.85 * size ** 0.5 * rough(slow, seed);
    out.x = k * 0.5 * rough(0.8 * slow, seed + 1);
    out.roll = (k * 0.03 * rough(1.35 * slow, seed + 2)) / size;
    out.pitch = k * 0.0055 * rough(1.2 * slow, seed + 3);
    if (track.hex === this.hex) out.roll += rocking(this.since, this.span);
    return out;
  }
  lamps(track, state) {
    if (track.hex === this.hex && this.since < 1.6) state.landing = blinks(this.since);
  }
}
