import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { drawnPoint } from '../../airport-watch-runtime.js';
import { FLEET_FAMILIES } from '../../fleet-types.js';
import { readReducedMotion } from '../../immersive.js';
import { resolveLiveType } from '../../live-aircraft.js';
import { airDrop, setTrafficLift } from '../../toy-world/world-bend.js';
import { AMBER } from './hud-batch.js';

/**
 * The camera among the others. 'sky' (N) hangs high over one's own aircraft: the whole neighbourhood lies below, and every
 * live aircraft is drawn larger, in its true direction. 'visit' (T) stands beside one of them, wherever it flies. 'home' is
 * the way back. The own flight waits meanwhile. Angles in degrees, lengths in true metres; az 0 behind an aircraft, 90 its
 * right side, 180 head on.
 */
const RAD = Math.PI / 180;
const LENS_M = 260; // so far before the eye stands what is drawn larger: in front of every cloud
const FRONT_M = 190; // the one pointed at, before the others
const MOST = 32; // aircraft with a picture of their own
const REACH_M = 45 * 1852;
const SKY = { fov: 40, el: -33, back: 1.18, x: 0.44, y: -0.36, low: 4000, high: 42000 };
const WORDS = [44, 120, 790, 800]; // where the words stand, in units from the left edge and the top of the 16:9 centre: no aircraft there
// Beside an aircraft: a little above it, but where no town is built round it (far from one's own flight, and low) from
// below, against the sky, with the land as a strip at the horizon. On the ground from standing height.
const VISIT = { fov: 27, el: 7, below: -8, taxi: 4, lowM: 2000, builtM: 3500 };
const SEC = { sky: 1.6, visit: 1.35, home: 1.1 };
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const euler = new Euler(), unit = new Vector3(), other = new Vector3(), turn = new Quaternion(), half = new Quaternion(), view = new Matrix4(), spot = {};

/** Length, span and height of a contact in metres. */
export function sizeOf(track) {
  if (track.own) return track.own.size;
  const spec = track.fleetType?.spec ?? resolveLiveType(track), f = spec && FLEET_FAMILIES[spec.family];
  if (!f) return { length: 30, span: 30, height: 9 };
  return { length: spec.length, span: f.span * spec.scale, height: f.height * spec.scale };
}

/** What the words leave free: its middle and its halves, in half heights of the screen. */
export function room(aspect) {
  const wide = clamp((aspect - 16 / 9) / (16 / 9), 0, 1);
  return { x: (mix(1345, 1790, wide) - 960) / 540, y: 0.1, w: mix(490, 830, wide) / 540, h: 0.6 };
}

/** Metres from the eye at which the whole aircraft fits the room. */
export function distanceFor({ length, span, height }, az, el, fov, { w, h }) {
  const s = Math.abs(Math.sin(az * RAD)), c = Math.abs(Math.cos(az * RAD)), t = Math.tan((fov * RAD) / 2);
  const wide = length * s + span * c, tall = height * Math.cos(el * RAD) + (length * c + span * s) * Math.abs(Math.sin(el * RAD));
  return Math.max(wide / (2 * w * t), tall / (2 * h * t)) + 0.3 * Math.max(length * c, span * s);
}

/**
 * The best side of an aircraft for this light. The words stand on the left, so a nose to the left flies into the page; but a
 * low sun decides first: the side one reads must be the bright one. `sunDir` in the true frame, null at night.
 */
export function bestSide(headingRad, sunDir) {
  let best = null, top = -Infinity;
  for (const az of [-128, -112, -140, -58, 58, 128, 112, 140]) {
    let score = (az < 0 ? 0.5 : 0) + (Math.abs(az) > 100 ? 0.25 : 0);
    if (sunDir && sunDir[1] > -0.03) {
      const eye = headingRad / RAD - az + 180, sun = Math.atan2(sunDir[0], -sunDir[2]) / RAD, off = Math.abs(wrap(eye - sun));
      score += (1 - step(0.35, 0.8, sunDir[1])) * 2.6 * (Math.cos(Math.max(0, off - 40) * RAD) - (off < 12 ? 0.2 : 0));
    }
    if (score > top) { top = score; best = az; }
  }
  return best;
}

/** The rotation of an eye that has `at` standing (x, y) half heights from the middle of its picture, the horizon level. */
export function facing(eye, at, x, y, fov, k, out) {
  const dx = (at.x - eye.x) / k, dy = at.y - eye.y, dz = (at.z - eye.z) / k, t = Math.tan((fov * RAD) / 2);
  const pitch = Math.atan2(dy, Math.hypot(dx, dz)) - Math.atan(y * t);
  return out.setFromEuler(euler.set(clamp(pitch, -1.55, 1.55), -Math.atan2(dx, -dz) + Math.atan((x * t) / Math.max(0.2, Math.cos(pitch))), 0, 'YXZ'));
}

/** Where the point c (metres east, up, south of the own aircraft at height `y0`) is in the picture of that eye: half heights from the middle, or null. */
function seenFrom(y0, c, yaw, height) {
  const fx = Math.sin(yaw), fz = -Math.cos(yaw), e = SKY.el * RAD, t = Math.tan((SKY.fov * RAD) / 2);
  const ahead = c.x * fx + c.z * fz + height * SKY.back, side = -c.x * fz + c.z * fx, down = y0 + c.y - height;
  const depth = ahead * Math.cos(e) + down * Math.sin(e);
  if (depth < 500) return null;
  const x = side / (depth * t) + SKY.x, y = (down * Math.cos(e) - ahead * Math.sin(e)) / (depth * t);
  return { x, y };
}
/** 1 where that is a good place in the picture, free of the words. */
function stands(y0, c, yaw, height, aspect) {
  const p = seenFrom(y0, c, yaw, height);
  return p && p.x > -0.3 && p.x < aspect - 0.15 && p.y > -0.8 && p.y < 0.86 ? 1 : 0;
}

/** Where the eye hangs over the neighbourhood: so high, and turned so, that most of the near aircraft are in the picture. */
export function overlook(y0, list, headingRad, aspect) {
  let best = null, top = -Infinity;
  for (const height of [9000, 12500, 17000, 23000]) for (let i = 0; i < 24; i++) {
    const yaw = headingRad + i * 15 * RAD;
    let score = 0.2 * Math.cos(yaw - headingRad) - height / 25000;
    for (const c of list) score += stands(y0, c, yaw, height, aspect) / (1 + c.dist / 14000);
    if (score > top) { top = score; best = { yaw, height }; }
  }
  return best;
}

/**
 * No two pictures lie on each other: where they crowd they are drawn smaller, and whoever still touches another steps
 * aside and drifts home again. all: { tx, ty, ox, oy, want, tight }, gap in the same pixels.
 */
export function apart(all, gap, dt, rounds, words = null) {
  const home = Math.exp(-dt / 6), slow = 1 - Math.exp(-dt / 0.35);
  for (const c of all) {
    c.ox *= home; c.oy *= home;
    let press = 0;
    for (const o of all) if (o !== c) press += Math.max(0, 1 - Math.hypot(o.tx - c.tx, o.ty - c.ty) / ((c.want + o.want) * 0.62));
    const to = 1 / (1 + 0.42 * press);
    c.tight = rounds > 4 || !c.tight ? to : c.tight + (to - c.tight) * slow;
  }
  for (let n = 0; n < rounds; n++) for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j], dx = b.tx + b.ox - a.tx - a.ox, dy = (b.ty + b.oy - a.ty - a.oy) * 0.92, need = (a.want * a.tight + b.want * b.tight) * 0.5 + gap, d = Math.hypot(dx, dy) || 1;
    if (d >= need) continue;
    const s = ((need - d) / d) * 0.22, sx = (dx || 0.7) * s, sy = (dy || 0.4) * s;
    a.ox -= sx; a.oy -= sy; b.ox += sx; b.oy += sy;
  }
  // Nor on the words.
  if (words) for (const c of all) {
    const x = c.tx + c.ox, y = c.ty + c.oy, wing = c.want * c.tight * 0.5;
    if (y > words[1] - wing && y < words[3] + wing && x > words[0] && x < words[2] + wing) c.ox += words[2] + wing - x;
  }
}

export class Others {
  constructor(runtime) {
    this.runtime = runtime;
    this.mode = null;
    this.hex = null; // the one looked at or chosen
    this.hover = null;
    this.w = 1920; this.h = 1080; // CSS pixels, told by HudRig
    this.eye = new Vector3(); this.q = new Quaternion(); // where this frame's shot stands
    this.p0 = new Vector3(); this.q0 = new Quaternion(); this.fov0 = 50; // where the way began
    this.home = { p: new Vector3(), q: new Quaternion(), fov: 50 }; // where the flight's own camera waits
    this.at = new Vector3(); this.pivot = new Vector3();
    this.turned = { az: 0, el: 0, zoom: 1 };
    this.list = []; // who may be chosen, the nearest first
    this.shown = []; // those in the picture: { hex, track, dist, sx, sy, r, gx, gy } in CSS pixels
    this.known = new Map(); // hex -> what is remembered of it from frame to frame
    this.t = 1; this.sec = 0; this.dist = 0; this.shot = this.done = this.held = this.homeward = null;
    this.came = false; // the page was opened from the sky: Esc goes back there
  }

  get unit() { return Math.min(this.h, (this.w * 9) / 16) / 1080; }

  /** From wherever the camera is now: 'sky', 'visit' (that aircraft) or 'home' (then `done`). */
  go(mode, hex, camera, done = null) {
    const before = this.mode, from = this.hex;
    if (before === mode && (mode !== 'visit' || from === hex)) return;
    if (!before) { this.home.p.copy(camera.position); this.home.q.copy(camera.quaternion); this.home.fov = camera.fov; }
    Object.assign(this, { mode, hex: hex ?? null, hover: null, held: null, done, shot: null, swing: null });
    this.turned.az = this.turned.el = 0;
    if (mode !== 'visit' || before !== 'visit') this.turned.zoom = 1;
    this.p0.copy(camera.position); this.q0.copy(camera.quaternion); this.fov0 = camera.fov;
    // Up from the aircraft one was with, on to the next one, or back to one's own: the distance to it changes by equal factors.
    this.round = mode === 'sky' ? (before === 'visit' ? from : 'own') : mode === 'home' ? 'own' : hex;
    this.t = readReducedMotion() ? 1 : 0;
  }

  /** Asked from a screen: back to one's own aircraft, then `done`. Without a camera on its way there is nothing to wait for. */
  leave(done) { if (this.mode) this.homeward = done; else done(); }

  /** The flight's own camera has the picture again. */
  end() {
    Object.assign(this, { mode: null, hex: null, hover: null, held: null, done: null, homeward: null, dist: 0 });
    this.shown = [];
    this.list.length = 0;
    this.known.clear();
    setTrafficLift(true);
  }

  /** Another one is chosen: who stands behind the words or outside the picture is turned into it. */
  choose(hex) {
    this.hex = hex;
    const c = this.known.get(hex), y0 = this.runtime.flight.pos.y;
    if (this.mode !== 'sky' || !c || !this.shot) return;
    const t = this.turned, now = this.shot.height * t.zoom, aspect = this.w / this.h;
    const off = (az, height) => (stands(y0, c, this.shot.yaw + az * RAD, height, aspect) ? Math.abs(seenFrom(y0, c, this.shot.yaw + az * RAD, height).x - 0.7) : Infinity);
    if (off(t.az, now) < Infinity) return;
    for (const height of [now, 12500, 17000, 23000, 32000].filter((h) => h >= now)) { // no higher than it takes
      let best = null, least = Infinity;
      for (let d = -180; d < 180; d += 5) { const o = off(t.az + d, height) + Math.abs(d) * 0.004; if (o < least) { least = o; best = d; } }
      if (best === null) continue;
      this.swing = { from: t.az, by: best, zoom: t.zoom, to: height / this.shot.height, t: 0 };
      return;
    }
  }

  track(hex = this.hex) { return hex && hex !== 'own' ? this.runtime.traffic?.tracks.get(hex) ?? null : null; }
  place(hex, out) {
    const t = this.track(hex), own = this.runtime.flight.pos;
    return t && Number.isFinite(t.ryd) ? drawnPoint(t, own, out) : out.copy(own);
  }

  /** This frame's camera, in absolute scene coordinates (stage-camera.js). k: scene units a true metre. */
  update(dt, flight, camera, k) {
    this.k = k;
    this.dt = dt;
    this.sec += dt;
    setTrafficLift(false);
    // Where the others are in this very frame: from the place of the last one a jet at 250 m/s shakes by metres.
    this.runtime.traffic?.update(this.runtime.traffic.frameSec ?? performance.now() / 1000, flight.pos);
    this.t = Math.min(1, this.t + dt / SEC[this.mode]);
    const e = ease(this.t), fov = this.mode === 'sky' ? this.overview(flight, camera.aspect) : this.mode === 'visit' ? this.beside(camera) : this.back();
    if (e < 1) this.travel(e, camera, fov, k);
    else { camera.position.copy(this.eye); camera.quaternion.copy(this.q); }
    const lens = mix(this.fov0, fov, e);
    if (Math.abs(camera.fov - lens) > 1e-3) { camera.fov = lens; camera.updateProjectionMatrix(); }
    if (this.mode === 'home' && this.t === 1) { const { done } = this; this.done = null; done?.(); }
  }

  /** On the way: round the aircraft one leaves or comes to, straight in and straight up, and always with it in the picture. */
  travel(e, camera, fov, k) {
    const p = this.place(this.round, this.pivot);
    const a = unit.set((this.p0.x - p.x) / k, this.p0.y - p.y, (this.p0.z - p.z) / k), b = other.set((this.eye.x - p.x) / k, this.eye.y - p.y, (this.eye.z - p.z) / k);
    const d0 = a.length() || 1, d1 = b.length() || 1, d = Math.exp(mix(Math.log(d0), Math.log(d1), e));
    turn.setFromUnitVectors(a.divideScalar(d0), b.divideScalar(d1));
    a.applyQuaternion(half.identity().slerp(turn, this.mode === 'sky' ? step(0, 0.75, e) : step(0.2, 1, e)));
    camera.position.set(p.x + a.x * d * k, p.y + a.y * d, p.z + a.z * d * k);
    facing(camera.position, p, this.x * e, this.y * e, mix(this.fov0, fov, e), k, turn);
    camera.quaternion.copy(this.q0).slerp(turn, step(0, 0.4, this.t)).slerp(this.q, step(0.55, 1, this.t));
  }

  sun() { const d = this.runtime.sky?.light.sunDir; return d && d[1] > -0.03 ? d : null; }

  back() {
    this.eye.copy(this.home.p); this.q.copy(this.home.q);
    this.x = 0; this.y = -0.2;
    return this.home.fov;
  }

  beside(camera) {
    const track = this.track(), box = room(camera.aspect), t = this.turned, k = this.k;
    if (!track) return camera.fov;
    this.place(this.hex, this.at);
    const size = sizeOf(track), taxi = !!(track.flags & 1), ground = this.runtime.flight.groundElev ?? 0;
    if (!this.shot) {
      const low = this.at.y - ground < VISIT.lowM && track.distM > VISIT.builtM;
      this.shot = { az: bestSide(track.yaw, this.sun()), el: taxi ? VISIT.taxi : low ? VISIT.below : VISIT.el, since: this.sec };
    }
    const drift = readReducedMotion() || this.held ? 0 : Math.min(24, (this.sec - this.shot.since) * 0.35);
    const az = this.shot.az + Math.sign(this.shot.az) * drift + t.az, el = clamp(this.shot.el + t.el, taxi ? 2 : -40, 70);
    this.dist = distanceFor(size, this.shot.az, this.shot.el, VISIT.fov, box) * t.zoom;
    const a = track.yaw - az * RAD, c = Math.cos(el * RAD) * this.dist;
    this.eye.set(this.at.x - Math.sin(a) * c * k, this.at.y + Math.sin(el * RAD) * this.dist, this.at.z + Math.cos(a) * c * k);
    if (!taxi) this.eye.y = Math.max(this.eye.y, ground + 25);
    this.x = box.x; this.y = box.y;
    facing(this.eye, this.at, box.x, box.y, VISIT.fov, k, this.q);
    return VISIT.fov;
  }

  overview(flight, aspect) {
    const own = flight.pos, t = this.turned, k = this.k, s = this.swing;
    if (s) { s.t = Math.min(1, s.t + this.dt / 0.7); t.az = s.from + s.by * ease(s.t); t.zoom = mix(s.zoom, s.to, ease(s.t)); if (s.t === 1) this.swing = null; }
    this.gather(own, k);
    if (!this.shot) { unit.set(0, 0, -1).applyQuaternion(this.q0); this.shot = overlook(own.y, this.list, Math.atan2(unit.x, -unit.z), aspect); }
    const yaw = this.shot.yaw + t.az * RAD, height = clamp(this.shot.height * t.zoom, SKY.low, SKY.high), el = clamp(SKY.el + t.el, -80, -16), back = height * SKY.back;
    this.eye.set(own.x - Math.sin(yaw) * back * k, own.y + height, own.z + Math.cos(yaw) * back * k);
    this.q.setFromEuler(euler.set(el * RAD, -yaw + Math.atan(SKY.x * Math.tan((SKY.fov * RAD) / 2)), 0, 'YXZ'));
    this.x = SKY.x; this.y = SKY.y;
    return SKY.fov;
  }

  /** The aircraft one may choose: in the air and heard of lately. */
  gather(own, k) {
    this.list.length = 0;
    for (const track of this.runtime.traffic?.items ?? []) {
      if (!track.meta || !track.fix1 || track.flags & 1 || track.stale === 2 || !(track.opacity > 0.1) || !Number.isFinite(track.ryd) || track.distM > REACH_M) continue;
      let c = this.known.get(track.hex);
      if (!c) this.known.set(track.hex, c = { hex: track.hex, ox: 0, oy: 0, grow: 0, r: 0, tight: 0 });
      Object.assign(c, { track, dist: track.distM, x: (track.rx - own.x) / k, y: track.ryd - own.y, z: (track.rz - own.z) / k });
      this.list.push(c);
    }
    this.list.sort((a, b) => !!b.track.own - !!a.track.own || a.dist - b.dist); // AIRCRAFT: Santa first
  }

  /**
   * What the fleet draws this frame (TrafficLayer.jsx, before detailed-traffic.js): the aircraft as they are, but whoever is
   * looked at stands as near as he looks. The tracks themselves are not touched: trails, radar and escort go by them.
   */
  stand(items, camera, dt) {
    if (!this.mode) return items;
    camera.updateMatrixWorld();
    const h2 = this.h / 2, w2 = this.w / 2, u = this.unit, focal = h2 / Math.tan((camera.fov * RAD) / 2), { origin, flight } = this.runtime, eye = camera.position;
    view.copy(camera.matrixWorldInverse);
    const onScreen = (x, y, z, out) => { unit.set(x, y, z).applyMatrix4(view); const d = -unit.z; out.x = w2 + (unit.x / d) * focal; out.y = h2 - (unit.y / d) * focal; out.d = d; return out; };
    const sky = this.mode === 'sky', full = sky ? step(0.5, 1, this.t) : 0, p = this.p ??= {}, g = this.g ??= {};
    const list = sky ? this.list : this.shown, left = Math.max(0, (this.w - 1920 * u) / 2), words = [left + WORDS[0] * u, WORDS[1] * u, left + WORDS[2] * u, WORDS[3] * u];
    this.shown = [];
    for (const c of list) {
      const t = c.track, at = drawnPoint(t, flight.pos, spot);
      onScreen(at.x - origin.anchor.x, at.y, at.z - origin.anchor.z, p);
      if (p.d < 60 || p.x < -80 * u || p.x > this.w + 80 * u || p.y < -80 * u || p.y > this.h + 80 * u) { c.grow = 0; continue; }
      if (sky && p.x > words[0] && p.x < words[2] && p.y > words[1] && p.y < words[3]) { c.grow = 0; continue; }
      const { length, span } = sizeOf(t), big = Math.max(length, span), chosen = c.hex === this.hex;
      c.tx = p.x; c.ty = p.y;
      c.truly = (big * focal) / Math.hypot(p.d, unit.x, unit.y); // its real size in the picture
      c.want = clamp(215 * (big / 40) ** 0.6 * (19000 / p.d) ** 0.75, 78, 330) * u;
      const wish = sky ? full : chosen && this.mode === 'visit' && c.truly < c.keep ? 1 : 0;
      c.grow += (wish - c.grow) * (1 - Math.exp(-dt / 0.13));
      onScreen(at.x - origin.anchor.x, flight.groundElev ?? 0, at.z - origin.anchor.z, g);
      c.gx = g.x; c.gy = g.y;
      this.shown.push(c);
      if (this.shown.length === MOST) break;
    }
    if (sky) apart(this.shown, 34 * u, dt, this.t < 0.5 ? 40 : 2, words);
    const drawn = new Map();
    for (const c of this.shown) {
      const front = c.hex === this.hex || c.hex === this.hover;
      if (sky) { const to = c.want * (front ? Math.max(1.12, c.tight) : c.tight); c.keep = c.keep ? c.keep + (to - c.keep) * (1 - Math.exp(-dt / 0.12)) : to; }
      c.r = Math.max(c.truly, c.keep * c.grow);
      c.sx = c.tx + c.ox * c.grow; c.sy = c.ty + c.oy * c.grow;
      if (c.r <= c.truly * 1.01) continue;
      const { length, span } = sizeOf(c.track), near = front ? FRONT_M : LENS_M;
      // On the ray through its place in the picture, so near before the eye, and as large as it is wanted there.
      unit.set((c.sx - w2) / focal, (h2 - c.sy) / focal, -1).normalize().multiplyScalar(near).applyMatrix4(camera.matrixWorld);
      const x = unit.x + origin.anchor.x, z = unit.z + origin.anchor.z, far = Math.hypot(x - flight.pos.x, z - flight.pos.z);
      let y = unit.y;
      for (let i = 0; i < 2; i++) y = unit.y + airDrop(far, y); // the bend of the Earth takes it down again when it is drawn
      drawn.set(c.track, { moved: true, rx: x, ryd: y, rz: z, scaleK: ((c.r / focal) * near) / Math.max(length, span), distM: (length * focal) / c.r });
    }
    const seen = this.mode === 'visit' ? this.track() : null;
    if (seen && !drawn.has(seen)) { const at = drawnPoint(seen, flight.pos, spot); drawn.set(seen, { distM: Math.max(30, Math.hypot((at.x - origin.anchor.x - eye.x) / this.k, at.y - eye.y, (at.z - origin.anchor.z - eye.z) / this.k)) }); }
    return items.map((t) => {
      const as = drawn.get(t);
      if (!as) return t;
      t.livingDetailed = true; // no far dot beside its picture
      return Object.assign(Object.create(t), as);
    });
  }

  /** Whom the pointer means. */
  pick(x, y) {
    let best = null, near = 1;
    for (const c of this.shown) {
      const d = Math.hypot(c.sx - x, (c.sy - y) * (y > c.sy ? 0.7 : 1)) / (c.r * 0.5 + 26 * this.unit); // its name hangs under it
      if (d < near) { near = d; best = c.hex; }
    }
    return best;
  }

  grab(x, y) { this.held = { x, y, moved: 0 }; }
  /** Drag turns: round the neighbourhood, or round the aircraft. */
  move(x, y) {
    const { held } = this;
    if (!held) { this.hover = this.mode === 'sky' ? this.pick(x, y) : null; return; }
    const dx = (x - held.x) / this.unit, dy = (y - held.y) / this.unit;
    held.moved += Math.abs(dx) + Math.abs(dy);
    held.x = x; held.y = y;
    if (held.moved > 6) this.spin(dx * 0.16, dy * 0.12);
  }
  /** True when it was a press and not a pull. */
  drop() { const press = !!this.held && this.held.moved <= 6; this.held = null; return press; }
  spin(az, el) { const t = this.turned; t.az += this.mode === 'sky' ? -az : az; t.el = clamp(t.el + el, -45, 60); }
  wheel(d) { this.turned.zoom = clamp(this.turned.zoom * Math.exp(d * 0.0011), 0.35, this.mode === 'sky' ? 2.6 : 3.2); }

  /** Heights, places and the way over there, drawn with the instruments' batch (HudRig.jsx). */
  marks(h, v) {
    const s = v.u, own = this.runtime.flight.pos, { origin } = this.runtime, focal = this.h / 2 / Math.tan((SKY.fov * RAD) / 2), full = this.mode === 'sky' ? step(0.6, 1, this.t) : 0;
    if (full <= 0) return;
    h.alpha = full;
    unit.set(own.x - origin.anchor.x, own.y, own.z - origin.anchor.z).applyMatrix4(view);
    const x = this.w / 2 + (unit.x / -unit.z) * focal, y = this.h / 2 - (unit.y / -unit.z) * focal, to = this.shown.find((c) => c.hex === this.hex);
    for (const c of this.shown) {
      const strong = c.hex === this.hex || c.hex === this.hover;
      if (Math.hypot(c.gx - c.sx, c.gy - c.sy) < c.r * 0.3) continue;
      h.group(`g:${c.hex}`, c.gx - 6 * s, c.gy - 6 * s, c.gx + 6 * s, c.gy + 6 * s, true);
      h.line(c.sx, c.sy, c.gx, c.gy, (strong ? 2.2 : 1.5) * s, { alpha: strong ? 0.95 : 0.3, edge: strong ? 1.5 : 1 });
      h.ring(c.gx, c.gy, (strong ? 6 : 3.2) * s, (strong ? 2.4 : 1.5) * s, { alpha: strong ? 1 : 0.55, edge: 1 });
    }
    if (to) {
      const a = Math.atan2(to.sy - y, to.sx - x), l = Math.hypot(to.sx - x, to.sy - y) - to.r * 0.5 - 8 * s;
      if (l > 30 * s) h.line(x + Math.cos(a) * 20 * s, y + Math.sin(a) * 20 * s, x + Math.cos(a) * l, y + Math.sin(a) * l, 3.4 * s, { color: AMBER });
    }
    h.group('own', x - 16 * s, y - 16 * s, x + 16 * s, y + 40 * s);
    h.ring(x, y, 11 * s, 3 * s, { color: AMBER });
    h.text('You', x, y + 38 * s, 24 * s, { align: 0 });
    h.alpha = 1;
  }
}
