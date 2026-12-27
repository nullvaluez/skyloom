import { Vector3 } from 'three';
import { clamp, smooth } from '../flight/core.js';
import { BIT } from './bits.js';
import { MARK } from './marks.js';
import { chance, GROUND, roam } from './spray.js';
import { blowForward } from '../landing/reversers.js';

/**
 * What wheels and skin do to the ground they touch: tyre smoke and rubber where a wheel catches up with the runway,
 * dust, clods and grass on a meadow, a plume of powder on snow, sheets of water in the shallows and off a wet runway,
 * sparks from bare metal, a wall of water in a ditching, and what the engines blow away while it stands.
 *
 * PHYSICS says how: flightState.wheels (load, skid, rim speed), surface and its `touch` events. No timers, so a
 * landing on one wheel smokes on one side first, and a film shows it again.
 */
const PAVED = new Set(['runway', 'concrete', 'asphalt', 'deck']);
const RUT = { grass: MARK.grass, soil: MARK.grass, snow: MARK.snow, sand: MARK.sand };
const DUSTY = { grass: 0.45, soil: 1, sand: 1, rock: 0.3 };
const LATER = 0.06; // s from one axle of a truck to the next: its rear wheels hang lowest
const KEEP = 32;
const PARTS = ['nose', 'belly', 'tail', 'left', 'right'];

const STILL = { x: 0, z: 0 };
const at = new Vector3();
const right = new Vector3();
const aft = new Vector3();

class Leg {
  constructor(feet, wide, radius, side) {
    this.feet = feet.map(([x, z]) => [x * side, z]).sort((a, b) => b[1] - a[1]);
    this.lines = [...new Set(this.feet.map(([x]) => x))];
    this.back = this.feet[0][1];
    this.rows = [...new Set(this.feet.map(([, z]) => z))];
    this.wide = wide;
    this.size = radius / 0.42; // of the Vector's main wheel
    this.t = new Float64Array(KEEP).fill(-1e6);
    this.v = new Float32Array(KEEP);
    this.reset();
  }
  reset() {
    this.i = 0;
    this.t.fill(-1e6);
    this.x = this.z = NaN;
    this.owed = this.feet.map(() => 0); // m since each wheel smoked last
    this.spray = this.dirt = this.hot = this.run = 0;
  }
  note(t, v) { this.i = (this.i + 1) % KEEP; this.t[this.i] = t; this.v[this.i] = v; }
  /** What it was `ago` seconds before the last note. */
  was(ago) {
    const t = this.t[this.i] - ago;
    let i = this.i;
    for (let n = 1; n < KEEP && this.t[i] > t; n++) i = (i + KEEP - 1) % KEEP;
    return this.t[i] > t || this.t[i] < t - 0.3 ? 0 : this.v[i];
  }
}

export class Touch {
  /** aero: airframe.js; engines: [[x, y, z]] nozzle exits in body metres; spray, bits, marks: where it is drawn */
  constructor(aero, engines, { spray, bits, marks }) {
    const { feet, tyre } = aero;
    this.legs = [new Leg(feet.main, tyre[0], tyre[1], -1), new Leg(feet.main, tyre[0], tyre[1], 1), new Leg(feet.nose, tyre[2], tyre[3], 1)];
    this.keys = 0;
    for (const leg of this.legs) { leg.key = this.keys; this.keys += leg.lines.length; }
    Object.assign(this, { aero, engines, spray, bits, marks });
    // Where the engines' wind meets the ground behind them: z of its source, how far behind that from and to, m; how strong.
    this.wash = engines.length ? [Math.max(...engines.map((e) => e[2])), 4, 16, 1] : aero.prop ? [aero.body[2], 1, 7, 0.5] : null;
    this.kinds = []; // [t, surface] of the flight, for its film
    this.clear();
  }

  clear() {
    this.legs.forEach((leg) => leg.reset());
    this.last = -1e6;
    this.n = 0;
    this.blown = this.struck = this.breathed = 0;
    this.wade = 0; // 0..1: the hull lies in water
    this.wet = -1e6; // when it last touched water
    this.hooked = null; // when its hook came down on a deck
  }
  chance(i) { return chance(this.n, i); }

  /** The film does not keep what the wheels stood on; we do. */
  surface(s, time, film) {
    const { kinds } = this;
    if (film) {
      let kind = null;
      for (const [t, k] of kinds) { if (t > time) break; kind = k; }
      return kind;
    }
    while (kinds.length && kinds[kinds.length - 1][0] > time) kinds.pop();
    if (kinds[kinds.length - 1]?.[1] !== s.surface) kinds.push([time, s.surface]);
    if (kinds.length > 200) kinds.shift();
    return s.surface;
  }

  /**
   * One step. s: runtime.flightState or a recorded moment with the events since the last step; matrix: body metres to the
   * scene; dry: share of the usual water in the air of the place (air.js); wet: 0..1 on the ground; film: this has been
   * flown before, so its marks lie there already; tempC of the air; ship: m/s the deck moves that it stands on.
   */
  step(s, matrix, time, { dry, wet, film, tempC = 15, ship = null }) {
    const dt = time - this.last;
    const kind = this.surface(s, time, film);
    const near = s.agl < this.aero.span + 12;
    this.last = time;
    if (!near) { this.legs.forEach((leg) => { leg.x = NaN; }); this.wade = 0; }
    if (dt <= 0 || dt > 0.4 || (!near && !s.events.some((e) => e.type === 'touch'))) return;
    const m = matrix.elements;
    const k = s.k;
    right.set(m[0], m[1], m[2]);
    aft.set(m[8], m[9], m[10]);
    const under = kind === 'deck' && ship ? ship : STILL;
    const vx = s.vel.x - under.x;
    const vz = s.vel.z - under.z;
    const v = Math.hypot(vx, vz);
    // On a deck nothing is left behind: she sails on under it. And on the catapult the wheels only follow.
    const go = { live: !film && kind !== 'deck', k, v, fx: vx / Math.max(v, 0.1), fz: vz / Math.max(v, 0.1), shot: s.deck.shot > 0, time, dt, kind, film: smooth(0.12, 0.6, wet), dust: (DUSTY[kind] ?? 0) * (1 - smooth(0.1, 0.5, wet)) * (dry < 0.6 ? 1 : 0.7) };
    if (kind && near) for (let i = 0; i < 3; i++) this.roll(s.wheels[i], this.legs[i], matrix, go);
    for (const e of s.events) if (e.type === 'touch') this.strike(e, s, go);
    if (s.agl > 8) this.hooked = null;
    else if (kind === 'deck' && s.deck.hook > 0.9 && s.wheels[0].load + s.wheels[1].load > 0.05) {
      this.hooked ??= time;
      if (time - this.hooked < 0.3) this.drag(s, matrix, go);
    }
    this.wade = Math.max(0, this.wade - dt * 2, time - this.wet < 0.15 ? smooth(3, 25, v) : 0);
    if (this.wash && kind && s.agl < 9) this.blast(s, matrix, go);
    if (kind && near && s.surf.reverse > 0.5) blowForward(this, s, matrix, go);
    if (tempC < 3 && this.aero.jet && s.agl < 12) this.breath(s, matrix, go, smooth(3, -12, tempC));
  }

  roll(w, leg, matrix, go) {
    const { k, v, time, kind } = go;
    const on = w.load > 0.02;
    // A wheel that stands still in the air has to be brought up to speed: that is what smokes.
    const lag = on && v > 6 ? clamp((v - w.spin) / 14, 0, 1) : 0;
    // It is up to speed within a tenth of a second, but the rubber stays hot for longer.
    // Brakes at work do not smoke, a wheel that slides sideways does.
    leg.hot = go.shot ? 0 : Math.max(lag, 0.6 * smooth(0.72, 1, w.skid) * smooth(5, 20, v) * on, leg.hot * Math.exp(-(on ? 5 : 12) * go.dt));
    leg.note(time, leg.hot);
    at.set(w.body.x, w.body.y + w.travel, w.body.z).applyMatrix4(matrix);
    const { x, y, z } = at;
    const paved = PAVED.has(kind);
    const step = Math.hypot(x - leg.x, z - leg.z) / k;
    const goes = step < 8 && step > 0;
    const heavy = Math.min(1.4, 0.45 + 0.55 * w.load);
    // One line behind every wheel, from where the last axle has gone.
    const line = on && !paved ? (RUT[kind] === undefined ? 0 : (kind === 'grass' ? 0.5 : 0.8) * heavy) : (1 - 0.75 * go.film) * Math.max(smooth(0.1, 0.9, leg.hot), 0.3 * smooth(0.5, 0.7, w.skid));
    if (go.live) leg.lines.forEach((dx, i) => this.marks.draw(leg.key + i, x + right.x * dx + aft.x * leg.back, y, z + right.z * dx + aft.z * leg.back, k, time, on ? line : 0, leg.wide, paved ? MARK.rubber : RUT[kind] ?? MARK.sand));
    if (goes) {
      if (paved || kind === 'rock') this.smoke(leg, x, y, z, step, go);
      if (on && paved && go.film > 0) this.sheet(leg, x, y, z, step, go.film * smooth(12, 55, v), go);
      else if (on && kind === 'shallows') this.sheet(leg, x, y, z, step, 1.5 * smooth(3, 18, v), go);
      else if (on && !paved) this.dig(leg, x, y, z, step, lag, heavy, go);
    }
    leg.x = x; leg.z = z;
  }

  /** The hook drags over the steel until the wire has it: one short shower of sparks. */
  drag(s, matrix, go) {
    const w = s.wheels[0];
    at.set(0, w.body.y + w.travel + 0.03, 0.8 * this.aero.body[3]).applyMatrix4(matrix);
    for (this.struck += go.dt * 420 * smooth(8, 45, go.v); this.struck > 1; this.struck--) {
      this.n++;
      const r = (q) => this.chance(q);
      const along = go.v * (0.35 + 0.6 * r(1));
      const wild = (r(2) - 0.5) * 7;
      this.bits.add(BIT.spark, at.x, at.y, at.z, go.time - go.dt * r(3), go.fx * along - go.fz * wild, 0.4 + 4.5 * r(4) * r(5), go.fz * along + go.fx * wild, 0.2 + 0.5 * r(6) * r(7), 0.006 + 0.005 * r(8), at.y - 0.03, r(9));
    }
  }

  /** Tyre smoke: blue-white and low, rolled outward by the air under the wing. A heap where the tyre struck, from there only a thread in puffs. */
  smoke(leg, x, y, z, step, go) {
    const gap = 0.36 * leg.size;
    leg.feet.forEach(([dx, dz], i) => {
      const burn = leg.was(LATER * leg.rows.indexOf(dz)) * (1 - 0.85 * go.film);
      if (burn < 0.06) { leg.owed[i] = 0; return; }
      for (leg.owed[i] += step; leg.owed[i] > gap; leg.owed[i] -= gap) {
        const back = leg.owed[i];
        const r = (q) => this.chance(q);
        const out = Math.sign(dx || leg.feet[0][0] || (this.n % 2 ? 1 : -1)) * (0.6 + 3.2 * r(1));
        const along = go.v * (0.07 + 0.22 * r(2) * r(3));
        leg.run += gap;
        const heap = burn ** 1.5 * (0.3 + 1.1 * roam(leg.run / (2.6 * leg.size) + 40 * i, leg.key + 3) + 0.5 * burn ** 4);
        this.spray.puff(x + right.x * dx + aft.x * dz - go.fx * back * go.k, y + 0.06, z + right.z * dx + aft.z * dz - go.fz * back * go.k, go.time - back / go.v,
          go.fx * along - go.fz * out, 0.4 + (0.5 + 3 * r(4) * r(5)) * Math.min(1, 0.3 + heap), go.fz * along + go.fx * out,
          1.6 + 2.4 * r(6) * r(7), (0.24 + 0.2 * r(8)) * leg.size, (0.7 + 2.4 * r(9) * Math.min(1, 0.4 + heap)) * leg.size ** 0.7, GROUND.smoke, 2.8 * Math.min(1, 1.3 * heap), 0, 3 / Math.sqrt(leg.size));
        this.n++;
      }
    });
  }

  /** Water thrown aside in sheets, and the mist it leaves. */
  sheet(leg, x, y, z, step, strength, go) {
    if (strength < 0.03) return;
    const gap = 0.3;
    for (leg.spray += step; leg.spray > gap; leg.spray -= gap) {
      const back = leg.spray;
      const r = (q) => this.chance(q);
      const hard = this.n % 3 > 0 ? 1 : 0;
      const side = this.n % 2 ? 1 : -1;
      const out = side * (hard ? 1.5 + 5 * r(1) : 0.5 + 2.5 * r(1)) * (0.5 + 0.6 * strength);
      const along = go.v * (hard ? 0.18 + 0.2 * r(2) : 0.1 + 0.25 * r(2));
      const up = (hard ? 1.2 + 3.2 * r(3) : 1 + 3.4 * r(3) * r(4)) * (0.5 + 0.6 * strength);
      const px = x - go.fx * back * go.k;
      const pz = z - go.fz * back * go.k;
      this.spray.puff(px, y + 0.02, pz, go.time - back / go.v, go.fx * along - go.fz * out, up, go.fz * along + go.fx * out,
        hard ? 0.45 + 0.4 * r(5) : 0.9 + 1.5 * r(5), (hard ? 0.32 : 0.45) * leg.size ** 0.6, (hard ? 0.7 : 2.6) * leg.size ** 0.6 * (0.6 + 0.7 * r(6)), GROUND.water, Math.min(1.2, strength) * (hard ? 0.8 : 0.55), hard, hard ? 1 : 2.4);
      if (r(7) < strength) this.bits.add(BIT.drop, px, y + 0.03, pz, go.time - back / go.v, go.fx * along * 1.2 - go.fz * out * 1.6, up * 1.5, go.fz * along * 1.2 + go.fx * out * 1.6, 0.9, 0.003 + 0.006 * r(8) ** 2, y, r(9));
      this.n++;
    }
  }

  /** What a wheel digs out of soft ground: dust, sand or powder behind it, clods, blades and flakes in an arc. lag: how much it was still standing. */
  dig(leg, x, y, z, step, lag, heavy, go) {
    const { kind, v } = go;
    const snow = kind === 'snow';
    const powder = snow ? 0.9 : kind === 'ice' ? 0 : go.dust;
    const hit = 1 + 2.5 * lag; // where it comes down it digs itself in
    const strength = powder * heavy * Math.min(1.2, smooth(2, 24, v) * hit);
    const gap = 0.42 / Math.min(2, hit);
    for (leg.dirt += step; leg.dirt > gap; leg.dirt -= gap) {
      const back = leg.dirt;
      const r = (q) => this.chance(q);
      const side = this.n % 2 ? 1 : -1;
      const px = x - go.fx * back * go.k;
      const pz = z - go.fz * back * go.k;
      const t = go.time - back / go.v;
      if (strength > 0.04) {
        const out = side * (0.4 + 2.6 * r(1));
        const along = v * (0.06 + 0.24 * r(2));
        const big = leg.size ** 0.6 * (0.7 + 0.5 * hit * smooth(2, 24, v));
        this.spray.puff(px, y + 0.05, pz, t, go.fx * along - go.fz * out, (snow ? 1.4 + 4.2 * r(3) * r(4) : 0.8 + 2.6 * r(3) * r(4)) * big, go.fz * along + go.fx * out,
          (snow ? 1.8 : 1.4) + 3.2 * r(5) * r(6), 0.34 * big, (snow ? 2.2 + 3 * r(7) : 1.4 + 2.4 * r(7)) * big, snow ? GROUND.snow : kind === 'sand' ? GROUND.sand : GROUND.dust, strength, 0, snow ? 2 : 2.6);
      }
      // Loose pieces: some on every metre, a handful where it strikes.
      const pieces = kind === 'sand' ? 0.5 : 1.1;
      for (let left = pieces * hit * smooth(2, 16, v); left > r(8 + left); left--) {
        this.n++;
        const flying = 0.1 + 0.4 * r(11);
        const what = snow || kind === 'ice' ? BIT.flake : kind === 'grass' && r(12) < 0.55 ? BIT.blade : BIT.clod;
        const wild = side * (0.3 + 2.4 * r(13));
        this.bits.add(what, px, y + 0.05, pz, t, go.fx * v * flying - go.fz * wild, 1.2 + 4.6 * r(14) * r(15) * Math.min(1.6, hit), go.fz * v * flying + go.fx * wild, what === BIT.clod ? 1.6 : 1.9,
          what === BIT.clod ? 0.012 + 0.04 * r(16) ** 3 : 0.008 + 0.006 * r(16), y, r(17));
      }
      this.n++;
    }
  }

  /** Something that is not a wheel strikes or slides. e: { kind, part, x, y, z, speed m/s into it, along m/s, force 0..1 }. */
  strike(e, s, go) {
    const { time, dt, k } = go;
    const r = (q) => this.chance(q);
    if (e.kind === 'water') {
      // The first blow throws a wall of water forward and aside; afterwards the hull ploughs.
      const first = time - this.wet > 1.2;
      this.wet = time;
      const v = Math.max(go.v, 1);
      const hard = first ? Math.min(1.6, 0.35 + 0.12 * e.speed + 0.012 * v) : 0.75 * smooth(3, 30, v);
      const big = Math.sqrt(this.aero.length / 20);
      this.struck += first ? 130 * big : 90 * dt * smooth(2, 25, v);
      for (; this.struck > 1; this.struck--) {
        this.n++;
        // A fan of sheets: the flatter one leaves the hull, the further ahead it goes.
        const fringe = r(13) < 0.75 ? 1 : 0;
        const side = this.n % 2 ? 1 : -1;
        const angle = 0.2 + 1.15 * r(1);
        const fast = v * (first ? 0.12 + 0.4 * r(2) : 0.08 + 0.24 * r(2)) * Math.sqrt(hard);
        const out = side * (Math.sin(angle) * fast + 1.5);
        const along = Math.cos(angle) * fast + 0.12 * v;
        const up = (fringe ? 3 + 8.5 * r(3) : 1.5 + 6 * r(3) * r(4)) * hard * Math.sqrt(big);
        const late = first ? 0.25 * r(6) : -dt * r(6);
        const x = e.x + (go.fx * 0.75 * v * late - go.fz * side * this.aero.body[0] * r(5)) * k;
        const z = e.z + (go.fz * 0.75 * v * late + go.fx * side * this.aero.body[0] * r(5)) * k;
        this.spray.puff(x, s.ground, z, time + late, go.fx * along - go.fz * out, up, go.fz * along + go.fx * out, fringe ? 0.9 + 1.1 * r(8) : 1.6 + 2.4 * r(8), (fringe ? 0.5 + 0.5 * r(9) : 0.8) * big, (fringe ? 1.2 + 2.4 * r(7) : 4) * big, GROUND.water, Math.min(1.2, hard) * (fringe ? 0.9 : 0.6), fringe, fringe ? 1 : 1.5);
        if (r(10) < 0.5) this.bits.add(BIT.drop, x, s.ground + 0.1, z, time + late, go.fx * along * 1.2 - go.fz * out * 1.3, up * 1.35, go.fz * along * 1.2 + go.fx * out * 1.3, 2, 0.004 + 0.009 * r(11) ** 2, s.ground, r(12));
      }
      return;
    }
    if (e.kind === 'tree') { this.brush(e, go); return; }
    const wall = e.kind === 'building';
    const hard = wall || PAVED.has(go.kind) || go.kind === 'rock';
    const key = this.keys + PARTS.indexOf(e.part);
    const force = clamp(e.force ?? 0.4, 0, 1);
    const fast = smooth(6, 45, e.along);
    const thin = e.part === 'left' || e.part === 'right';
    if (go.live && !wall) this.marks.draw(key, e.x, e.y, e.z, k, time, fast * (0.4 + 0.6 * force), thin ? 0.12 : 0.3 + 0.35 * this.aero.body[0], hard ? MARK.scratch : RUT[go.kind] ?? MARK.sand);
    this.struck += dt * (hard ? 260 + 900 * force : 90 + 160 * force) * fast;
    for (; this.struck > 1; this.struck--) {
      this.n++;
      const x = e.x + (-go.fz * (r(1) - 0.5) + go.fx * (r(2) - 0.5) * 0.6) * (thin ? 0.3 : this.aero.body[0]) * k;
      const z = e.z + (go.fx * (r(1) - 0.5) + go.fz * (r(2) - 0.5) * 0.6) * (thin ? 0.3 : this.aero.body[0]) * k;
      const born = time - dt * r(3);
      const wild = (r(4) - 0.5) * (hard ? 9 : 6) * (0.4 + r(5));
      if (hard && go.film < 0.7) {
        const along = e.along * (0.3 + 0.62 * r(6));
        this.bits.add(BIT.spark, x, e.y + 0.03, z, born, go.fx * along - go.fz * wild, 0.6 + 6 * r(7) * r(8), go.fz * along + go.fx * wild, 0.25 + 0.95 * r(9) * r(10), 0.006 + 0.006 * r(11), e.y, r(12));
        if (this.n % 10 === 0) this.bits.add(BIT.glow, x, e.y + 0.06, z, born, go.fx * e.along * 0.9, 0, go.fz * e.along * 0.9, 0.1, 0.5 + 0.7 * r(13), e.y, r(14));
      } else if (!hard) this.bits.add(go.kind === 'snow' ? BIT.flake : BIT.clod, x, e.y + 0.05, z, born, go.fx * e.along * (0.2 + 0.5 * r(6)) - go.fz * wild, 1 + 6 * r(7) * r(8), go.fz * e.along * (0.2 + 0.5 * r(6)) + go.fx * wild, 2, 0.02 + 0.07 * r(11) ** 3, e.y, r(12));
      if (this.n % (wall ? 5 : hard ? 14 : 4) === 0) {
        const along = e.along * (0.1 + 0.25 * r(6));
        this.spray.puff(x, e.y + 0.05, z, born, go.fx * along - go.fz * wild * 0.4, 0.8 + 2.4 * r(7), go.fz * along + go.fx * wild * 0.4, 1.4 + 2.6 * r(9), 0.4, 1.6 + 2.6 * r(10), wall ? GROUND.stone : hard ? GROUND.smoke : go.kind === 'snow' ? GROUND.snow : go.kind === 'sand' ? GROUND.sand : GROUND.dust, (wall ? 1.1 : hard ? 0.45 : 0.4 + 0.8 * go.dust) * (0.5 + 0.5 * force), 0, 2.6);
      }
    }
  }

  /** Crowns of trees: leaves, twigs and what lay on them. */
  brush(e, { fx, fz, time, dt, k, v }) {
    const force = clamp(e.force ?? 0.4, 0, 1);
    this.struck += dt * (90 + 420 * force);
    for (; this.struck > 1; this.struck--) {
      this.n++;
      const r = (q) => this.chance(q);
      const x = e.x + (r(1) - 0.5) * 2.4 * k;
      const z = e.z + (r(2) - 0.5) * 2.4 * k;
      const along = v * (0.05 + 0.5 * r(3) * r(4));
      const born = time - dt * r(5);
      this.bits.add(r(6) < 0.75 ? BIT.leaf : BIT.clod, x, e.y - 1.2 * r(7), z, born, fx * along + (r(8) - 0.5) * 9, 5 * r(9) - 1, fz * along + (r(10) - 0.5) * 9, 2.5 + 3 * r(11), 0.02 + 0.025 * r(12), e.y - 60, r(13));
      if (this.n % 9 === 0) this.spray.puff(x, e.y - 1.5 * r(7), z, born, fx * along * 0.5, r(9), fz * along * 0.5, 1.2 + 1.8 * r(11), 0.6, 1.5 + 2 * r(12), GROUND.dust, 0.35 * force, 0, 2.4);
    }
  }

  /** In cold air an engine's exhaust stands white behind it before it is mixed away. */
  breath(s, matrix, go, cold) {
    const { engines } = this;
    this.breathed += go.dt * engines.length * (7 + 16 * s.spool) * (1 - smooth(25, 60, go.v));
    for (; this.breathed > 1; this.breathed--) {
      this.n++;
      const r = (q) => this.chance(q);
      const [x, y, z] = engines[this.n % engines.length];
      const blows = 9 + 34 * s.spool;
      at.set(x, y, z + blows * 0.12 * (0.4 + r(1))).applyMatrix4(matrix); // clear for the first metres: it is too hot there
      const ax = aft.x / go.k;
      const az = aft.z / go.k;
      const wild = (r(2) - 0.5) * 3;
      this.spray.puff(at.x, at.y, at.z, go.time - go.dt * r(3), ax * blows - az * wild, 0.5 + 1.4 * r(4), az * blows + ax * wild, (0.5 + 1.5 * r(5)) * (0.5 + cold), 0.45, 1.4 + 1.8 * r(6), GROUND.water, 0.3 * cold * (0.5 + 0.5 * r(7)), 2, 2);
    }
  }

  /** The wind of the engines strikes the ground some way behind them and takes along what lies loose there. */
  blast(s, matrix, go) {
    const { kind } = go;
    const loose = kind === 'snow' ? 1 : PAVED.has(kind) ? 0.75 * go.film : kind === 'shallows' ? 0.9 : go.dust;
    const [source, from, to, strong] = this.wash;
    const power = strong * (smooth(0.35, 1, s.spool) + 0.5 * s.reheat) * (1 - smooth(60, 110, go.v));
    if (loose * power < 0.05) return;
    const ax = aft.x / go.k;
    const az = aft.z / go.k;
    this.blown += go.dt * 46 * power;
    for (; this.blown > 1; this.blown--) {
      this.n++;
      const r = (q) => this.chance(q);
      at.set((r(1) - 0.5) * 2 * (this.aero.body[0] + 0.6), 0, source + from + (to - from) * r(2)).applyMatrix4(matrix);
      const back = (6 + 24 * r(3)) * power;
      const out = (r(4) - 0.5) * 9;
      this.spray.puff(at.x, s.ground + 0.05, at.z, go.time - go.dt * r(5), ax * back - az * out, 1.5 + 5 * r(6) * r(7) * power, az * back + ax * out, 1.2 + 2.6 * r(8), 0.7, 3 + 4 * r(9), kind === 'snow' ? GROUND.snow : kind === 'sand' ? GROUND.sand : PAVED.has(kind) || kind === 'shallows' ? GROUND.water : GROUND.dust, Math.min(1, loose * power) * 0.6, 0, 1.5);
    }
  }
}
