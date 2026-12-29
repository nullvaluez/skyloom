import { KIND, VESSELS } from './boat-kinds.js';

/**
 * A dozen vessels. Ferries keep to the lines the map draws for them, slow down
 * for the slip, lie there a while and go back. The others keep to open water by
 * themselves: twice a second each looks along a few courses, takes the one with
 * the most room and turns as quickly as its size lets it. What a vessel has
 * sailed is kept: the wake lies there. Places are Mercator metres on the map,
 * lengths and speeds true metres.
 */
export const FLEET = 14, TRAIL = 40;
const LINERS = 6, SLIP_M = 170, LIE_S = 34;
/** Seconds of sailing a wake stays visible, by kind, and how fast each may turn (rad / s). */
const WAKE_S = [95, 140, 90, 55, 62, 62], TURN = [0.02, 0.005, 0.014, 0.05, 0.07, 0.07], MOST = [3, 2, 3, 4, 3, 3, 0, 0], LIKELY = [2, 1.6, 2, 2.2, 1.6, 1.6, 0, 0];
const NEAR = 6200, FAR = 7600, COURSES = [0, 0.22, -0.22, 0.6, -0.6, 1.1, -1.1, 1.8, -1.8];
/** On a lake with less open water than this there are sails and small motor boats, no ships: nothing larger ever came there. */
const WIDE_M = 1200, DINGHY = 0.36;
export const wakeLength = (kind) => WAKE_S[kind] * VESSELS[kind].speed;

export class Fleet {
  constructor(seed = 20260922) { this.seed = seed; this.boats = Array.from({ length: FLEET }, (_, id) => ({ id, on: false, wait: id * 0.05 })); }
  _rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  reset() { for (const b of this.boats) { b.on = false; b.wait = b.id * 0.05; } }

  /** ctx: { x, z (map place of the eye), k (map metres a true metre), dt, night 0..1, room(x, z) metres of open water, fresh(x, z) whether that is a lake, shy: { x, z } of one that all keep clear of, or null }. */
  update(ctx) {
    const { x, z, k, dt, room } = ctx; let tries = 6;
    for (const b of this.boats) {
      if (!b.on) { b.wait -= dt; if (b.wait <= 0 && tries-- > 0 && !this._launch(b, ctx)) b.wait = 0.4 + this._rnd(); continue; }
      if (b.lane) this._ply(b, dt, k, ctx.lanes); else this._sail(b, dt, k, room);
      const away = Math.hypot(b.x - x, b.z - z) / k;
      b.fade = b.leaving ? b.fade - dt / 2.5 : Math.min(1, b.fade + dt / 2.5);
      if (away > FAR || b.stuck > 4 || (ctx.shy && Math.hypot(b.x - ctx.shy.x, b.z - ctx.shy.z) / k < 210)) b.leaving = true;
      if (b.fade <= 0) { b.on = false; b.wait = 1 + 3 * this._rnd(); }
    }
  }

  _launch(b, ctx) {
    const { x, z, k, night, room, lanes } = ctx;
    if (lanes?.length && this.boats.filter((q) => q.on && q.lane).length < LINERS && this._rnd() < 0.7 && this._depart(b, ctx)) return true;
    const a = this._rnd() * 2 * Math.PI, r = NEAR * Math.sqrt(0.02 + 0.98 * this._rnd()) * k, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, clear = room(px, pz);
    if (!(clear > 100)) return false;
    const lake = clear < WIDE_M && ctx.fresh?.(px, pz) === true;
    const have = VESSELS.map((_, kind) => this.boats.filter((q) => q.on && q.kind === kind).length), pick = VESSELS.map((v, kind) => (clear >= v.room && have[kind] < MOST[kind] ? LIKELY[kind] * (kind === KIND.sail ? 1 - 0.95 * night : 1) * (!lake || kind === KIND.sail || kind === KIND.yacht ? 1 : 0) : 0));
    let at = this._rnd() * pick.reduce((p, q) => p + q, 0); if (at <= 0) return false;
    const kind = pick.findIndex((w) => (at -= w) < 0); if (kind < 0) return false;
    Object.assign(b, { lane: null, kind, size: lake && kind === KIND.yacht ? DINGHY : 1, x: px, z: pz, speed: VESSELS[kind].speed * (0.85 + 0.3 * this._rnd()), look: 0, want: 0, stuck: 0, leaving: false, trail: [], sailed: 0, sway: this._rnd() * 7 });
    // Off along the longest open course, and far enough already to have its wake behind it.
    let best = -1; for (let i = 0; i < 16; i++) { const h = (i * Math.PI) / 8, free = this._free(b, h, k, room, 1600); if (free > best) { best = free; b.heading = h; } }
    b.want = b.heading;
    if (best < 0.35) return false;
    const step = wakeLength(kind) / TRAIL / b.speed; for (let i = 0; i < TRAIL + 2; i++) this._sail(b, step, k, room);
    if (b.stuck > 0 || !(room(b.x, b.z) > 60)) return false;
    b.on = true; b.fade = 0;
    return true;
  }

  /** Puts a ferry on one of the map's lines: [x, z, ...] in map metres. */
  _depart(b, { x, z, k, lanes }) {
    const lane = lanes[Math.floor(this._rnd() * lanes.length)], n = lane.length / 2, i = Math.floor(this._rnd() * (n - 1)), dir = this._rnd() < 0.5 ? 1 : -1, px = lane[i * 2], pz = lane[i * 2 + 1];
    if (Math.hypot(px - x, pz - z) / k > NEAR || this.boats.some((q) => q.on && q !== b && Math.hypot(px - q.x, pz - q.z) / k < 700)) return false;
    let long = 0; for (let j = 1; j < n; j++) long += Math.hypot(lane[j * 2] - lane[j * 2 - 2], lane[j * 2 + 1] - lane[j * 2 - 1]) / k; if (long < 260) return false;
    const kind = (Math.abs(Math.round(lane[0])) * 7 + n) % 5 < 2 ? KIND.ferry : KIND.fast;
    Object.assign(b, { lane, next: dir > 0 ? i + 1 : i, dir, kind, size: 1, x: px, z: pz, speed: VESSELS[kind].speed, v: VESSELS[kind].speed, lie: 0, stuck: 0, leaving: false, trail: [], sailed: 0, sway: this._rnd() * 7, want: 0 });
    const t = Math.min(n - 1, Math.max(0, b.next)); b.heading = Math.atan2(lane[t * 2 + 1] - pz, lane[t * 2] - px); if (!Number.isFinite(b.heading) || (lane[t * 2] === px && lane[t * 2 + 1] === pz)) return false;
    const step = wakeLength(kind) / TRAIL / b.speed / 2; for (let j = 0; j < TRAIL * 2 + 4; j++) this._ply(b, step, k, lanes);
    if (b.leaving || b.lie > 0) return false;
    b.on = true; b.fade = 0;
    return true;
  }

  /** Sails along its line toward the next point of it, from line to line where they meet, and to and fro between the slips. */
  _ply(b, dt, k, lanes) {
    const n = b.lane.length / 2, at = (i) => [b.lane[i * 2], b.lane[i * 2 + 1]];
    if (b.lie > 0) { b.lie -= dt; b.v = 0; if (b.lie <= 0) { b.dir = -b.dir; b.next = b.dir > 0 ? 1 : n - 2; if (b.kind === KIND.ferry) b.heading += Math.PI; } return; }
    const ahead = 26 + 5 * b.speed; let [tx, tz] = at(b.next), left = Math.hypot(tx - b.x, tz - b.z) / k, last = b.dir > 0 ? b.next === n - 1 : b.next === 0;
    if (left < ahead && !last) { b.next += b.dir; [tx, tz] = at(b.next); left = Math.hypot(tx - b.x, tz - b.z) / k; } else if (left < ahead && last && !b.slip) {
      let best = null; // the line that goes on from here
      for (const l of lanes ?? []) if (l !== b.lane) for (const dir of [1, -1]) { const m = l.length / 2, i = dir > 0 ? 0 : m - 1, j = i + dir, d = Math.hypot(l[i * 2] - tx, l[i * 2 + 1] - tz) / k; if (d > 14) continue; const h = Math.atan2(l[j * 2 + 1] - l[i * 2 + 1], l[j * 2] - l[i * 2]), on = Math.cos(h - b.heading); if (on > 0.2 && (!best || on > best.on)) best = { l, dir, j, on }; }
      if (best) { b.lane = best.l; b.dir = best.dir; b.next = best.j; [tx, tz] = [b.lane[b.next * 2], b.lane[b.next * 2 + 1]]; left = Math.hypot(tx - b.x, tz - b.z) / k; last = false; } else b.slip = true;
    }
    b.want = Math.atan2(tz - b.z, tx - b.x); const off = Math.atan2(Math.sin(b.want - b.heading), Math.cos(b.want - b.heading)), most = TURN[b.kind] * 2.2 * dt, turn = Math.max(-most, Math.min(most, off));
    const pace = (last ? Math.min(1, Math.max(0.12, left / SLIP_M)) : 1) * Math.max(0.35, Math.cos(off)) * b.speed; b.v += Math.max(-0.5 * dt, Math.min(0.35 * dt, pace - b.v));
    b.heading += turn; b.lean = dt > 0 ? turn / dt : 0; b.x += Math.cos(b.heading) * b.v * dt * k; b.z += Math.sin(b.heading) * b.v * dt * k; b.sailed += b.v * dt;
    if (last && (left < 16 || (b.slip && Math.cos(off) < -0.2 && left < 90))) { b.lie = LIE_S; b.slip = false; b.v = 0; }
    this._mark(b, 200);
  }

  /** How open a course is, 0 to 1, over so many metres. */
  _free(b, heading, k, room, reach) {
    const need = VESSELS[b.kind].room, dx = Math.cos(heading) * k, dz = Math.sin(heading) * k; let sum = 0;
    for (let i = 1; i <= 6; i++) { const r = room(b.x + (dx * reach * i) / 6, b.z + (dz * reach * i) / 6); if (!(r > 40)) return sum / 6 - 0.15; sum += Math.min(1, r / need); }
    return sum / 6;
  }

  _sail(b, dt, k, room) {
    b.look -= dt;
    if (b.look <= 0) {
      b.look = 0.5; const reach = Math.max(260, b.speed * 45); let best = -9;
      for (const c of COURSES) { const free = this._free(b, b.heading + c, k, room, reach) - Math.abs(c) * 0.16; if (free > best + 0.02) { best = free; b.want = b.heading + c; } }
      b.stuck = best < 0.05 ? b.stuck + 0.5 : 0;
    }
    const most = TURN[b.kind] * dt, turn = Math.max(-most, Math.min(most, b.want - b.heading));
    b.heading += turn; b.lean = dt > 0 ? turn / dt : 0;
    b.x += Math.cos(b.heading) * b.speed * dt * k; b.z += Math.sin(b.heading) * b.speed * dt * k; b.sailed += b.speed * dt; b.v = b.speed;
    this._mark(b, room(b.x, b.z));
  }

  /** Remembers where it was, for its wake. */
  _mark(b, room) {
    const last = b.trail[0], step = wakeLength(b.kind) / TRAIL;
    if (!last || b.sailed - last.s >= step) { b.trail.unshift({ x: b.x, z: b.z, s: b.sailed, room }); if (b.trail.length > TRAIL) b.trail.pop(); }
  }
}
