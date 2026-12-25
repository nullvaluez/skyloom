import { mercatorScale } from '../../coords.js';
import { G, clamp, smooth } from '../flight/core.js';

/**
 * The two vortices every wing leaves behind: circulation from its weight, a slow fall together, then decay, faster in
 * rough air; round each core the air turns as Burnham and Hallock measured it, v = G / (2 pi r) * r^2 / (r^2 + c^2).
 * Trails are kept for the live traffic round the aircraft and for the aircraft itself: a tight level turn meets its own.
 */
const POINTS = 48;
const EVERY = 2.2; // s between two points
const REACH = 9000; // m: traffic further off is not followed
const TRACKS = 20;
const CLOSE = 260; // m round a vortex line in which its wind is worked out

/** Weight of an airliner of this span, kg: A320 69 t, 747 285 t, A380 480 t. */
export const massOfSpan = (b) => 11.9 * b ** 2.42;

/** What a wing of mass m and span b leaves at speed V in air of density rho: circulation m2/s, spacing m, sink m/s. */
export function vortexPair(m, b, V, rho, out = {}) {
  out.spacing = (Math.PI / 4) * b;
  out.gamma = (m * G) / (rho * Math.max(30, V) * out.spacing);
  out.sink = out.gamma / (2 * Math.PI * out.spacing);
  out.core = 0.045 * b;
  return out;
}
/** Share of the circulation left after `age` seconds. rough: 0 calm .. 1 rough air. */
export function decay(age, pair, rough) {
  const t = (age * pair.sink) / pair.spacing; // age in the time the pair needs to fall by its own spacing
  const until = 5.4 - 3.4 * rough;
  return Math.exp(-0.035 * t) * (1 - smooth(until, until + 3.2, t));
}

function trail() {
  return { hex: null, seen: 0, count: 0, head: 0, x: new Float64Array(POINTS), y: new Float32Array(POINTS), z: new Float64Array(POINTS), t: new Float64Array(POINTS).fill(NaN), span: 0, pair: {}, V: 0 };
}

export class Wakes {
  constructor() {
    this.trails = Array.from({ length: TRACKS }, trail);
    this.own = trail();
    this.clock = 0;
    this.near = []; // the segments worth asking this frame, reused
    this.slots = Array.from({ length: 4 }, () => ({ on: false }));
    this.force = 0; // m/s, the strongest wind a vortex blows on the wing now
  }
  reset() {
    for (const t of this.trails) t.hex = null, t.count = 0;
    this.own.count = 0;
  }

  /** Once a frame. items: the live tracks (traffic-engine.js), spanOf(track) in m, wind the mean wind at the aircraft. */
  frame(dt, flight, core, items, spanOf, rho, rough, wind) {
    this.clock += dt;
    const { clock } = this;
    const k = mercatorScale(flight.latDeg);
    for (const track of items) {
      if (track.own || track.distM > REACH || track.flags & 1 || !track.fix1 || track.opacity < 0.5) continue;
      const V = Math.hypot(track.fix1.vE, track.fix1.vN);
      if (V < 45) continue;
      let slot = null;
      let free = null;
      for (const s of this.trails) {
        if (s.hex === track.hex) slot = s;
        else if (!s.hex || clock - s.seen > 20) free ??= s;
      }
      if (!slot) {
        if (!free) continue;
        slot = free;
        slot.hex = track.hex;
        slot.span = spanOf(track);
        slot.count = 0;
        slot.t.fill(NaN);
        // It was flying before we looked: its trail runs straight back.
        for (let i = POINTS - 1; i > 0; i--) push(slot, track.rx - track.fix1.vE * i * EVERY * k, track.ryd - track.fix1.vUp * i * EVERY, track.rz + track.fix1.vN * i * EVERY * k, clock - i * EVERY);
      }
      slot.seen = clock;
      slot.V = V;
      if (clock - last(slot) >= EVERY) push(slot, track.rx, track.ryd, track.rz, clock);
      vortexPair(massOfSpan(slot.span), slot.span, V, rho, slot.pair);
    }
    const { own } = this;
    if (core.onWheels === 0 && (own.count === 0 || clock - last(own) >= 0.8)) push(own, flight.pos.x, flight.pos.y, flight.pos.z, clock);
    own.span = core.F.b;
    vortexPair(core.F.m * Math.max(0.2, core.n), core.F.b, core.speed, rho, own.pair);

    for (const s of this.slots) s.on = false;
    let n = 0;
    for (const s of this.trails) if (s.hex && n < 3 && this.closest(s, this.slots[n], flight, k, rough, wind, 1)) n++;
    this.closest(own, this.slots[3], flight, k, rough, wind, 5);
  }

  /** The segment of a trail next to the aircraft, as two vortex lines in the core's metres. */
  closest(s, out, flight, k, rough, wind, minAge) {
    const { pos } = flight;
    const reach = (s.V || flight.speed) * EVERY + CLOSE;
    let best = Infinity;
    let at = -1;
    for (let i = 1; i < s.count; i++) {
      const a = (s.head - 1 - i + 2 * POINTS) % POINTS;
      const age = this.clock - s.t[a];
      if (age < minAge) continue;
      const dx = (s.x[a] - pos.x) / k + wind.x * age;
      const dz = (s.z[a] - pos.z) / k + wind.z * age;
      const d = dx * dx + dz * dz;
      if (d < best) { best = d; at = a; }
    }
    if (at < 0 || best > reach * reach) return false;
    // From the nearest point toward its neighbour on the other side of the aircraft.
    let found = false;
    for (const step of [1, -1]) {
      const b = (at + step + POINTS) % POINTS;
      const ageA = this.clock - s.t[at];
      const ageB = this.clock - s.t[b];
      if (!(Math.abs(ageA - ageB) <= 3 * EVERY)) continue; // the ring's seam, or a point never written
      const ax = (s.x[at] - pos.x) / k + wind.x * ageA;
      const az = (s.z[at] - pos.z) / k + wind.z * ageA;
      const bx = (s.x[b] - pos.x) / k + wind.x * ageB;
      const bz = (s.z[b] - pos.z) / k + wind.z * ageB;
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1) continue;
      const ux = (bx - ax) / len;
      const uz = (bz - az) / len;
      const along = -(ax * ux + az * uz);
      if (along < 0 || along > len) continue;
      const f = along / len;
      const age = ageA + (ageB - ageA) * f;
      const { pair } = s;
      const left = decay(age, pair, rough);
      if (left < 0.04) continue;
      const y = s.y[at] + (s.y[b] - s.y[at]) * f - Math.min(age * pair.sink, 5.5 * pair.spacing);
      if (Math.hypot(ax + ux * along, az + uz * along, y - pos.y) > CLOSE) continue;
      out.on = found = true;
      // The way the aircraft went: from the older to the younger point.
      const dir = ageB < ageA ? 1 : -1;
      out.dx = ux * dir;
      out.dz = uz * dir;
      out.x = ax; // relative to the aircraft at this frame, true metres
      out.y = y;
      out.z = az;
      out.gamma = pair.gamma * left;
      out.half = pair.spacing / 2;
      out.core2 = (pair.core * (1 + 0.6 * Math.sqrt(age / 60))) ** 2;
      out.span = s.span;
      break;
    }
    return found;
  }

  /**
   * The wind of all vortices on the wing: fills air (m/s, over the span) and returns the roll it imposes, rad/s.
   * ox, oz: how far the aircraft has moved since the frame began, m; r and u: its right and up.
   */
  on(air, y, ox, oz, r, u, b) {
    let twist = 0;
    this.force = 0;
    air.x = air.y = air.z = 0;
    for (const s of this.slots) {
      if (!s.on) continue;
      const lx = -s.dz; // to the right of the trail
      const lz = s.dx;
      for (let i = 0; i < STATIONS.length; i++) {
        const c = STATIONS[i] * b * 0.5;
        const lat = (ox + r.x * c - s.x) * lx + (oz + r.z * c - s.z) * lz;
        const ver = y + r.y * c - s.y;
        let sideways = 0;
        let rise = 0;
        for (let v = -1; v <= 1; v += 2) {
          const off = lat - v * s.half;
          const k = (v * s.gamma) / (2 * Math.PI * (off * off + ver * ver + s.core2));
          sideways -= k * ver;
          rise += k * off;
        }
        const share = WEIGHTS[i];
        air.x += share * sideways * lx;
        air.z += share * sideways * lz;
        air.y += share * rise;
        // What differs from tip to tip rolls the wing.
        twist -= (LEVER[i] * (rise * u.y + sideways * (lx * u.x + lz * u.z))) / (b * 0.5);
        this.force = Math.max(this.force, Math.hypot(sideways, rise));
      }
    }
    return clamp(twist, -6, 6);
  }
}
// Five stations over the span: shares of the lift, and of the roll (chord x arm over the wing's own damping).
const STATIONS = [-0.9, -0.5, 0, 0.5, 0.9];
const WEIGHTS = [0.12, 0.24, 0.28, 0.24, 0.12];
const LEVER = STATIONS.map((s, i) => (WEIGHTS[i] * s) / STATIONS.reduce((sum, t, j) => sum + WEIGHTS[j] * t * t, 0));

const last = (s) => (s.count ? s.t[(s.head - 1 + POINTS) % POINTS] : -Infinity);
function push(s, x, y, z, t) {
  s.x[s.head] = x;
  s.y[s.head] = y;
  s.z[s.head] = z;
  s.t[s.head] = t;
  s.head = (s.head + 1) % POINTS;
  s.count = Math.min(POINTS, s.count + 1);
}
