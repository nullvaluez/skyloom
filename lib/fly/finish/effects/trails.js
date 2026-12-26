import { Vector2 } from 'three';
import { liveEngineOffsets } from '../../aircraft-effects.js';
import { LIVE_AIRCRAFT, resolveLiveAircraft, resolveLiveType } from '../../live-aircraft.js';
import { clamp, smooth } from '../flight/core.js';
import { contrailForms, createAir, setAir } from './air.js';
import { FRESH, KIND, TRAFFIC } from './ropes.js';

/**
 * Ice trails: which aircraft up there leaves one, how long it lies, and what lay there before the player looked.
 * One row of the shared buffer (ropes.js) an aircraft and age; the shader does the rest.
 */
export const POINT = 1.25; // s between the points of a young trail behind a fighter
const CALM_POINT = 2.4; // and behind an airliner: between them lies a curve, and what happens in the trail is computed for each pixel (ice.js)
export const FAR_POINT = 8; // when it is old
export const RINGS = [56, 134]; // points for two minutes, for seventeen
const REACH = 120000; // m
const NEAR = 15000; // m: closer than this a trail is led by its aircraft in every frame, else four times a second
const BEND = 45; // s of trail that follow when a position report corrects the aircraft: a hundred metres aside are then less than a degree
const hash = (n) => {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};
const hashText = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return hash(h); };

/** The air of high flight: standard temperature with half of the day's anomaly, humidity unknown and therefore middling. */
const air = createAir();
export function highAir(y, wx) {
  const h = Math.max(0, y) / 1000;
  return setAir(air, y, (h < 11 ? 15 - 6.5 * h : -56.5) + ((wx?.tempC ?? 15) - 15) * 0.6 * Math.max(0, 1 - h / 11), 0.5);
}
/** The share of the air up there in which a trail lasts: a sixth under a sky without cirrus, for the same air makes both, most of it under a veiled one. high: cover of high cloud, 0..1, or null. */
let lasting = 0.35;
export const highCloud = (high) => { lasting = Number.isFinite(high) ? 0.26 + 0.49 * smooth(0.02, 0.7, high) : 0.35; };
/** Moist and dry air lie in sheets some hundred metres thick and some hundred kilometres wide. 0..1, half of it above a half. */
function moist(x, y, z) {
  x /= 90000; y = Math.max(0, y) / 700; z /= 90000;
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = eased(x - i), v = eased(y - j), w = eased(z - k);
  return (along(i, j, k, u) * (1 - v) + along(i, j + 1, k, u) * v) * (1 - w) + (along(i, j, k + 1, u) * (1 - v) + along(i, j + 1, k + 1, u) * v) * w;
}
const eased = (f) => f * f * (3 - 2 * f);
const corner = (i, j, k) => hash(Math.imul(i, 7919) + Math.imul(j, 104729) + Math.imul(k, 611953) + hour);
const along = (i, j, k, u) => corner(i, j, k) * (1 - u) + corner(i + 1, j, k) * u;
let hour = 0;
/** s a trail lies here (scene, metres up). Nobody measures the humidity of high air: every hour has its own. In a dry place a trail is gone after half a minute, in a moist one it spreads over the sky for a quarter of an hour, and one flight comes through both. */
export function lies(x, y, z) {
  hour = Math.floor(Date.now() / 3600000) * 15485863;
  const w = moist(x, y, z) - (0.8 - 0.58 * lasting);
  return w < 0 ? 16 + 124 * Math.exp(9 * w) : 140 + 880 * smooth(0, 0.18, w);
}

// Span and engines' share of half of it, packed as ropes.js wants them; null for what leaves no ice.
const pack = (span, x) => Math.floor(span) + clamp((2 * x) / span, 0, 0.98);
const packed = LIVE_AIRCRAFT.map((f) => {
  const x = liveEngineOffsets(f).map((e) => Math.abs(e[0]));
  return x.length ? pack(f.span, x.reduce((a, b) => a + b, 0) / x.length) : null;
});
const UNKNOWN = { 0: pack(36, 5.8), 1: pack(20, 2.1), 4: pack(12, 0.8), 5: pack(60, 15), 10: pack(10, 0.4) };
const TURBOPROP = /^(C130|C30J|C160|A400|C27J|C295|P3|E2|PC21|PC9|T6)/;
/** What an aircraft of the traffic would leave: span + engines, or null. */
export function kindOf(t) {
  if (TURBOPROP.test(t.meta?.t ?? '')) return null;
  const i = resolveLiveAircraft(t.meta, t.archetype);
  return i == null ? UNKNOWN[t.archetype] ?? null : packed[i];
}

/** How much faster the wind blows a metre higher up there, 1/s, east and south: nobody reports it. It turns to the right with height. */
export function shearOf(out, wx) {
  const x = (wx?.windX ?? 0) + 1e-3;
  const z = (wx?.windZ ?? 0) + 1e-3;
  const n = 0.0055 / Math.hypot(x, z);
  return out.set((0.82 * x - 0.57 * z) * n, (0.57 * x + 0.82 * z) * n);
}

const o = { kind: 0, seed: 0, life: 0, span: 0, wx: 0, wz: 0, spacing: 0, bank: 0 };

export class TrafficTrails {
  /** ropes: the shared buffer; first: its first row for the traffic; count: how many trails */
  constructor(ropes, first, count) {
    this.ropes = ropes;
    this.rows = Array.from({ length: count }, (_, i) => ({ at: first + 2 * i, t: null, hex: '', seen: false, span: 0, seed: 0, density: 1, x: 0, y: 0, z: 0, then: 0, turn: 0 }));
    this.byHex = new Map();
    this.pollAt = 0;
    this.frame = 0;
    this.lasts = 0; // s, on review pages: every trail lies as long as this
  }

  /** wx: weather of the place; k: scene units a metre; now: s on the clock of the traffic, after ropes.begin. */
  update({ traffic, weather, sky }, k) {
    highCloud(sky?.field?.high);
    const { ropes } = this;
    const now = ropes.wall;
    const wx = weather?.wx;
    // The wind up there blows harder than the one the station reports.
    const wind = Math.min(1.8, 25 / Math.max(1, Math.hypot(wx?.windX ?? 0, wx?.windZ ?? 0))) * k;
    o.wx = (wx?.windX ?? 0) * wind;
    o.wz = (wx?.windZ ?? 0) * wind;
    // A film of the traffic as it was: nothing new is written, the shader shows what lay there then.
    if (now < this.last - 0.25) return;
    // One shear for every band in the sky: they lean over to a new wind in minutes. Where none was drawn it holds at once.
    const lies_ = ropes.parts.some((p) => p.from === ropes.ice && p.mesh.visible);
    ropes.u.uShear.value.lerp(shearOf(shear, wx), lies_ ? 1 - Math.exp(-Math.max(0, now - (this.last ?? now)) / 300) : 1);
    this.last = Math.max(now, this.last ?? now);
    if (now >= this.pollAt) { this.pollAt = now + 0.5; this.poll(traffic?.items ?? [], now, wx); }
    this.frame++;
    this.rows.forEach((row, i) => {
      if (row.t && (row.t.distM < NEAR || (i + this.frame) % 15 === 0)) this.lead(row, now, wx);
    });
  }

  poll(items, now, wx) {
    for (const row of this.rows) row.seen = false;
    let fresh = 0;
    for (const t of items) {
      const row = this.byHex.get(t.hex);
      if (row) { row.seen = !!t.fix1 && t.stale !== 2 && t.distM < REACH * 1.05; row.t = t; continue; }
      if (t.own || fresh === 4 || !t.fix1 || t.stale === 2 || !(t.distM < REACH) || t.flags & 1 || !(t.ryd > 6500)) continue;
      const span = kindOf(t);
      if (span == null || !(this.strength(t, t.ryd, wx) > 0.02)) continue;
      if (this.admit(t, span, now, wx)) fresh++;
    }
    for (const row of this.rows) {
      if (!row.t || row.seen) continue;
      for (let i = 0; i < 2; i++) this.ropes.leave(row.at + i);
      this.byHex.delete(row.hex);
      row.t = null;
    }
  }

  strength(t, y, wx) {
    const { vE, vN } = t.fix1;
    return contrailForms(highAir(y, wx)) * smooth(55, 115, Math.hypot(vE, vN));
  }

  admit(t, span, now, wx) {
    let row = this.rows.find((r) => !r.t && r.hex === t.hex) ?? null;
    if (row && this.until(row) > now) { // it is heard of again: its trail goes on
      Object.assign(row, { t, seen: true });
      this.byHex.set(t.hex, row);
      this.lead(row, now, wx);
      return true;
    }
    // A free row, else the one whose trail is gone first of those nobody flies any more, else the farthest.
    if (!row) for (const r of this.rows) if (!r.t && (!row || this.until(r) < this.until(row))) row = r;
    if (!row) {
      for (const r of this.rows) if (!row || r.t.distM > row.t.distM) row = r;
      if (row.t.distM < 1.5 * t.distM) return false;
      this.byHex.delete(row.hex);
    }
    for (let i = 0; i < 2; i++) this.ropes.wipe(row.at + i);
    const u = hashText(t.hex);
    Object.assign(row, { t, hex: t.hex, seen: true, span, seed: u, density: 0.72 + 0.28 * u, x: t.rx, y: t.ryd, z: t.rz, then: now, wx: o.wx, wz: o.wz });
    this.byHex.set(t.hex, row);
    this.before(row, now, wx);
    return true;
  }
  until(row) { return this.ropes.slots[row.at + 1].until; }

  /** Speed and way of the aircraft as it is drawn, in the scene. */
  way(t) {
    const f = t.fix1;
    const speed = Math.hypot(f.vE, f.vN);
    const k = 1 / Math.cos(f.latRad);
    way.k = k;
    way.speed = speed;
    way.x = Math.sin(t.yaw) * speed * k;
    way.y = clamp(f.vUp, -0.12 * speed, 0.12 * speed);
    way.z = -Math.cos(t.yaw) * speed * k;
    way.n = Math.hypot(way.x, way.y, way.z) || 1;
    return way;
  }

  /** A jet first seen in cruise has been flying already: lay the trail it must have left, back along its turn, which was the gentler the longer ago. For the eye only. */
  before(row, now, wx) {
    const { t } = row;
    const { ropes } = this;
    const w = this.way(t);
    const f0 = t.fix0;
    const dt = f0 ? t.fix1.t - f0.t : 0;
    const swing = dt > 0.5 ? Math.atan2(t.fix1.vE, t.fix1.vN) - Math.atan2(f0.vE, f0.vN) : 0;
    const swung = Math.atan2(Math.sin(swing), Math.cos(swing)) / Math.max(dt, 0.5);
    // Two reports make a poor turn: believe a gentle one, never more than an airliner flies in cruise.
    const turn = Math.abs(swung) > 0.004 ? clamp(swung, -0.02, 0.02) : 0;
    const v = w.speed * w.k;
    o.bank = 0;
    for (let ring = 1; ring >= 0; ring--) {
      const gap = ring ? FAR_POINT : CALM_POINT;
      const n = Math.min(RINGS[ring] - 2, Math.ceil(((ring ? RINGS[1] * FAR_POINT : FRESH) + 2 * gap) / gap));
      // The way back in steps of one gap, then laid from its far end.
      let x = t.rx;
      let y = t.ryd;
      let z = t.rz;
      for (let i = 1; i <= n; i++) {
        const age = (i - 0.5) * gap;
        const h = t.yaw - turn * TURNED * (1 - Math.exp(-age / TURNED));
        x -= Math.sin(h) * v * gap;
        z += Math.cos(h) * v * gap;
        y -= w.y * gap * Math.exp(-age / 90); // nobody climbs for ever
        const p = (back[i] ??= { x: 0, y: 0, z: 0, h: 0 });
        p.x = x; p.y = y; p.z = z; p.h = t.yaw - turn * TURNED * (1 - Math.exp(-(i * gap) / TURNED));
      }
      let life = 0;
      for (let i = n; i > 0; i--) {
        const p = back[i];
        this.set(row, ring, p.x, p.y, p.z, w.speed);
        ropes.lay(row.at + ring, p.x, p.y, p.z, now - i * gap, (Math.sin(p.h) * v) / w.n, w.y / w.n, (-Math.cos(p.h) * v) / w.n, this.strength(t, p.y, wx) * row.density, -i * gap * w.speed, o);
        life = Math.max(life, o.life - i * gap);
      }
      ropes.slots[row.at + ring].until = now + life;
    }
    this.lead(row, now, wx);
  }

  set(row, ring, x, y, z, speed) {
    o.kind = TRAFFIC + (ring ? KIND.old : KIND.ice);
    o.seed = row.seed;
    o.life = this.lasts || lies(x, y, z);
    o.span = row.span;
    o.wx = row.wx; o.wz = row.wz; // the wind it met first: another one in every point, and a straight trail bends for as long as it lies
    o.spacing = speed * (ring ? FAR_POINT : CALM_POINT);
  }

  /** The trail goes on to where the aircraft is now. */
  lead(row, now, wx) {
    const { t } = row;
    const { ropes } = this;
    const w = this.way(t);
    // The traffic flies by dead reckoning and is put right when a report arrives. What it moves beyond its own speed is
    // no turn: the last part of the trail bends with it, or a kink would stay in the sky.
    const dt = now - row.then;
    const dx = t.rx - row.x - w.x * dt;
    const dy = t.ryd - row.y - w.y * dt;
    const dz = t.rz - row.z - w.z * dt;
    const off = Math.hypot(dx, dy, dz);
    const away = dt > 2; // a film, another tab, no reports: what lies stays where it is, and one long curve leads on from it if the aircraft is about where it should be
    if (off > 1 && !away) for (let ring = 0; ring < 2; ring++) ropes.bend(row.at + ring, dx, dy, dz, now, off > 250 * w.k ? 3 * BEND : BEND);
    row.x = t.rx; row.y = t.ryd; row.z = t.rz; row.then = now;
    const strength = this.strength(t, t.ryd, wx) * row.density;
    o.bank = t.bank ?? 0;
    for (let ring = 0; ring < 2; ring++) {
      this.set(row, ring, t.rx, t.ryd, t.rz, w.speed);
      if (away && off < 0.3 * w.speed * w.k * dt) o.spacing = Math.max(o.spacing, (w.speed * dt) / 3);
      ropes.feed(row.at + ring, t.rx, t.ryd, t.rz, w.x / w.n, w.y / w.n, w.z / w.n, strength, w.k, o);
    }
  }

  clear() {
    for (const row of this.rows) row.t = null;
    this.byHex.clear();
    this.last = undefined;
    this.pollAt = 0;
  }
}
const TURNED = 20; // s: a turn seen now began about so long ago
const back = [];
const shear = new Vector2();
const way = { k: 1, speed: 0, x: 0, y: 0, z: 0, n: 1 };
