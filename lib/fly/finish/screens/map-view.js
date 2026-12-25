import { Vector3 } from 'three';
import { EARTH_M, besideWords, latLon, onSphere } from './globe.js';
import { AMBER, PAINT } from './hud-batch.js';
import { SEEN_FROM, groundPlace, mapPlaces } from './map-places.js';
import { SkyTraffic } from './map-traffic.js';
import { placeAt } from './place.js';

/**
 * The whole Earth as the map of the game: turned by hand, by stick or by a choice, its places as light. Map.jsx puts the
 * words beside it and hands on what the player does; HudRig.jsx draws it, on the globe it shares with the curtain, so that
 * a way begins with the very picture the map was left with.
 */
const RAD = Math.PI / 180;
const FOV = 38; // the curtain's
const HALF = Math.tan((FOV / 2) * RAD);
const NEAREST = 6e4, FARTHEST = 2.1e7;
const WARM = [1, 0.86, 0.6]; // places one has been to
const NAMES = 40;
const ease = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const wrap = (d) => ((d + 540) % 360) - 180;
const a = new Vector3(), b = new Vector3(), p = new Vector3();

export class MapView {
  constructor(runtime, way) {
    this.runtime = runtime;
    this.way = way;
    this.on = false;
    this.alpha = 0;
    this.eye = { lat: 0, lon: 0, l: Math.log(3e6) };
    this.zoomTo = this.eye.l;
    this.spin = { lat: 0, lon: 0 };
    this.trip = null;
    this.held = null; // the point of the Earth under a pressed pointer
    this.pointer = null;
    this.hover = null;
    this.chosen = null;
    this.names = new Map(); // key -> { place, alpha, want }
    this.nextNames = 0;
    this.traffic = new SkyTraffic();
    this.traced = 0;
  }

  /** Where the Earth stands: right of the middle, its limb running past the words. far: how high one sees it so. */
  compose(w, h) {
    this.nx = w / h > 2.4 ? 1.15 : 0.7;
    this.far = EARTH_M * (1 / Math.sin(Math.atan((this.nx + 0.5) * HALF)) - 1);
  }

  /** From where the flight is, up into the open. here: { lat, lon, headingRad }. own: places that count as the player's. */
  open(here, { own = new Set(), medals = {} } = {}) {
    this.way.warm();
    const { clientWidth, clientHeight } = this.way.renderer.domElement;
    this.compose(clientWidth, clientHeight);
    this.here = here;
    this.own = own;
    this.medals = medals;
    this.on = true;
    this.closing = null;
    this.chosen = null;
    this.leaving = false;
    this.alpha = 0;
    Object.assign(this.eye, { lat: here.lat, lon: here.lon, l: Math.log(9e4) });
    this.travel({ lat: here.lat, lon: here.lon, l: Math.log(this.far) }, 2);
  }

  /** Back down to where the flight stands. */
  close(then) {
    if (this.closing || this.leaving) return;
    if (!this.alpha) { this.on = false; then?.(); return; }
    this.closing = { t: 0, then };
    this.travel({ lat: this.here.lat, lon: this.here.lon, l: Math.log(9e4) }, 0.6);
  }

  /** The curtain takes over with this picture, as soon as it is there. stay: it will not come. */
  leave(stay = false) {
    const { lat, lon, l } = this.eye;
    this.leaving = !stay;
    this.runtime.passageFrom = stay ? null : { lat, lon, heightM: Math.exp(l), tilt: this.tilt(), nx: this.nx };
  }

  /** It hides the world: nothing of it needs to be drawn. */
  get covers() { return this.on && this.alpha >= 1 && this.way.ready; }

  travel(to, sec) {
    const { lat, lon, l } = this.eye;
    const arc = onSphere(lat, lon, a).angleTo(onSphere(to.lat, to.lon, b));
    const top = Math.max(l, to.l), over = Math.max(0, Math.log(Math.max(1, arc * EARTH_M * 0.9)) - top);
    this.trip = { from: { lat, lon, l }, to, arc, over, t: 0, sec: sec ?? Math.min(2.4, 0.75 + arc * 0.6) };
    this.spin.lat = this.spin.lon = 0;
  }

  /** Turns to a place and draws the way to it. */
  choose(place, { stay = false } = {}) {
    this.chosen = place;
    this.traced = 0;
    if (!place || stay) return;
    const h = Math.exp(this.trip ? this.trip.to.l : this.zoomTo); // where the hand wants it, not where the eye is on its way
    this.travel({ lat: place.lat, lon: place.lon, l: Math.log(Math.min(this.far * 0.6, Math.max(3e5, h))) });
  }

  tilt() { return 0.86 * ease(1 - (this.eye.l - Math.log(1.2e5)) / Math.log(22)); }
  aim(w, h) {
    const { lat, lon, l } = this.eye;
    this.way.globe.aim({ lat, lon, heightM: Math.exp(l), tilt: this.tilt(), fovDeg: FOV, nx: this.nx, ny: 0 }, w, h);
  }

  // What hands do. x, y in CSS pixels.
  grab(x, y) { this.trip = null; this.zoomTo = this.eye.l; this.spin.lat = this.spin.lon = 0; this.held = this.way.globe?.under(x, y) ?? [this.eye.lat, this.eye.lon, x, y]; this.pointer = [x, y]; this.moved = 0; }
  move(x, y) { if (this.held && this.pointer) this.moved += Math.hypot(x - this.pointer[0], y - this.pointer[1]); this.pointer = [x, y]; }
  drop() { this.held = null; }
  /** dy: wheel pixels, minus is nearer; toward the pointer. */
  wheel(dy) { this.trip = null; this.zoomTo = Math.min(Math.log(FARTHEST), Math.max(Math.log(NEAREST), this.zoomTo + dy * 0.0016)); this.toward = this.pointer && [...this.pointer]; }
  /** A stick held: x, y -1..1, zoom -1..1 (plus is nearer). */
  stick(x, y, zoom) { this.push = Math.hypot(x, y) > 0.14 || Math.abs(zoom) > 0.05 ? { x, y, zoom } : null; }

  /** What was clicked: the light under the pointer, else that point of the Earth. */
  pick() {
    if (this.moved > 6) return null;
    if (this.hover) return this.hover;
    const g = this.pointer && this.way.globe.under(...this.pointer);
    if (!g) return null;
    const near = placeAt(...g);
    return groundPlace(g[0], g[1], near.name, near.tz);
  }

  steer(dt, w, h) {
    const { eye, trip, spin } = this;
    const speed = Math.min(1.6, Math.exp(eye.l) / EARTH_M) / RAD; // degrees a second at full stick
    if (this.push) {
      this.trip = null;
      const { x, y, zoom } = this.push;
      eye.lon += (x * Math.abs(x) * speed * dt) / Math.max(0.25, Math.cos(eye.lat * RAD));
      eye.lat -= y * Math.abs(y) * speed * dt;
      this.zoomTo = Math.min(Math.log(FARTHEST), Math.max(Math.log(NEAREST), this.zoomTo - zoom * 1.5 * dt));
    } else if (trip) {
      trip.t = Math.min(1, trip.t + dt / trip.sec);
      const k = ease(trip.t);
      if (trip.arc > 1e-5) {
        onSphere(trip.from.lat, trip.from.lon, a);
        onSphere(trip.to.lat, trip.to.lon, b);
        p.copy(a).multiplyScalar(Math.sin((1 - k) * trip.arc) / Math.sin(trip.arc)).addScaledVector(b, Math.sin(k * trip.arc) / Math.sin(trip.arc));
        [eye.lat, eye.lon] = latLon(p);
      }
      eye.l = this.zoomTo = trip.from.l + (trip.to.l - trip.from.l) * k + trip.over * Math.sin(Math.PI * k);
      if (trip.t === 1) this.trip = null;
    }
    const held = this.held && this.pointer;
    if (!trip) {
      const anchor = !held && this.toward && Math.abs(this.zoomTo - eye.l) > 0.002 ? this.toward : null;
      this.aim(w, h);
      const before = anchor && this.way.globe.under(...anchor);
      eye.l += (this.zoomTo - eye.l) * (1 - Math.exp(-dt / 0.11));
      if (before) this.pull(before, anchor, w, h, 1);
    }
    if (held) {
      const [lat, lon] = [eye.lat, eye.lon];
      if (this.held.length === 2) this.pull(this.held, this.pointer, w, h, 3);
      else { eye.lon = this.held[1] - ((this.pointer[0] - this.held[2]) / h) * speed * 1.4; eye.lat = this.held[0] + ((this.pointer[1] - this.held[3]) / h) * speed * 1.4; }
      const f = 1 - Math.exp(-dt / 0.06);
      spin.lat += ((eye.lat - lat) / dt - spin.lat) * f;
      spin.lon += (wrap(eye.lon - lon) / dt - spin.lon) * f;
    } else if (Math.abs(spin.lat) + Math.abs(spin.lon) > 0.001) {
      eye.lat += spin.lat * dt;
      eye.lon += spin.lon * dt;
      const f = Math.exp(-dt * 2.6);
      spin.lat *= f;
      spin.lon *= f;
    }
    eye.lat = Math.min(82, Math.max(-82, eye.lat));
    eye.lon = wrap(eye.lon);
    this.aim(w, h);
  }

  /** Turns the Earth until the point [lat, lon] lies under (x, y). */
  pull([lat, lon], [x, y], w, h, times) {
    for (let i = 0; i < times; i++) {
      this.aim(w, h);
      const now = this.way.globe.under(x, y);
      if (!now) return;
      this.eye.lat = Math.min(82, Math.max(-82, this.eye.lat + lat - now[0]));
      this.eye.lon += wrap(lon - now[1]);
    }
  }

  /** The Earth of this frame. Returns true while anything of it is on the screen. */
  earth(dt, w, h, sun) {
    if (this.runtime.passage) { // the curtain has the Earth now, the names go softly
      this.on = false;
      this.alpha = Math.max(0, this.alpha - dt / 0.35);
      return this.alpha > 0;
    }
    const { globe } = this.way;
    if (!this.on || !this.way.ready || !globe.tiles.shown) return false; // until the Earth can be drawn the flight's own picture stays
    this.compose(w, h);
    if (this.closing) {
      const c = this.closing;
      c.t += dt;
      this.alpha = 1 - ease((c.t - 0.3) / 0.35);
      if (c.t > 0.65) { this.on = false; this.alpha = 0; this.traffic.stop(); c.then?.(); return false; }
    } else this.alpha = Math.min(1, this.alpha + dt / 0.35);
    this.steer(dt, w, h);
    this.traced = Math.min(1, this.traced + dt / 0.9);
    if (this.chosen) globe.route([this.here.lat, this.here.lon], [this.chosen.lat, this.chosen.lon], ease(this.traced), 1, 3.4 * (h / 1080));
    else globe.u.uRoute.value.z = 0;
    globe.draw(dt, sun ?? Date.now(), { alpha: this.alpha, tone: besideWords(w, h) });
    return true;
  }

  /** Who may stand on the picture now, ten times a second: near ranks first, nobody over another or over the words. */
  sort(v, batch) {
    const { globe } = this.way, h = Math.exp(this.eye.l), size = 21 * v.u, boxes = [v.words, v.keys, [v.words[0], v.h - 150 * v.u, v.words[2] + 420 * v.u, v.h]], at = {}; // and over the rows at its foot
    const list = [];
    for (const place of mapPlaces()) {
      const rank = this.own.has(place.key) && place.rank > 1 ? 1 : place.rank;
      if (h > SEEN_FROM[rank] && place !== this.chosen) continue;
      if (!globe.projectPoint(place.at, at) || at.face < 0.16 || at.x < 0 || at.x > v.w || at.y < 0 || at.y > v.h) continue;
      list.push({ place, rank, x: at.x, y: at.y, order: (place === this.chosen ? -9 : place === this.hover ? -8 : rank) + 0.25 * Math.hypot(at.x / v.w - 0.5, at.y / v.h - 0.5) - (this.names.get(place.key)?.want ? 0.3 : 0) });
    }
    list.sort((m, n) => m.order - n.order);
    this.dots = list.slice(0, 420);
    for (const n of this.names.values()) n.want = false;
    let shown = 0;
    for (const d of list) {
      if (shown >= NAMES) break;
      const width = batch.width(d.place.name, size), x = d.x + (this.medals[d.place.dest?.id] ? 25 : 12) * v.u;
      const box = [x, d.y - 0.6 * size, x + width, d.y + 0.6 * size];
      if (box[2] > v.w - 8 * v.u || boxes.some((q) => box[0] < q[2] + 8 * v.u && box[2] > q[0] - 8 * v.u && box[1] < q[3] + 2 * v.u && box[3] > q[1] - 2 * v.u)) continue;
      boxes.push(box);
      shown++;
      const old = this.names.get(d.place.key);
      if (old) old.want = true; else this.names.set(d.place.key, { place: d.place, alpha: 0, want: true });
    }
  }

  /** Lights, names, aircraft and where one is, over the shaded picture. v: { w, h, u, words: the rectangle of the words }. */
  marks(dt, now, v, batch) {
    const { globe } = this.way, { u } = v, at = {}, own = this.own;
    if (now > this.nextNames) { this.nextNames = now + 100; this.sort(v, batch); }
    const out = (b, x, y) => x < b[0] || x > b[2] || y < b[1] || y > b[3], away = (x, y) => out(v.words, x, y) && out(v.keys, x, y);
    this.hover = null;
    let near = 17 * u;
    batch.group('map', v.w * 0.45, v.h * 0.2, v.w * 0.75, v.h * 0.8);
    for (const { place, rank } of this.dots ?? []) {
      if (!globe.projectPoint(place.at, at) || !away(at.x, at.y)) continue;
      const been = own.has(place.key), d = this.pointer && !this.held ? Math.hypot(at.x - this.pointer[0], at.y - this.pointer[1]) : 1e9;
      if (d < near) { near = d; this.hover = place; }
      if (this.medals[place.dest?.id]) continue; // its medal stands there
      const r = (rank === 0 ? 4.6 : been ? 3.6 : rank === 2 ? 2.7 : 2) * u;
      batch.box(at.x, at.y, r, r, r, { color: been ? WARM : PAINT, alpha: (rank < 3 || been ? 1 : 0.8) * Math.min(1, at.face * 3 - 0.4), edge: 1.6 }); // toward the limb they would crowd into a line
      if (rank === 0) batch.ring(at.x, at.y, 9 * u, 1.6 * u, { alpha: 0.85, edge: 1.2 });
    }
    this.traffic.draw(dt, now, this.eye, globe, batch, v);
    this.hover = this.santa?.draw(now, globe, batch, v, this) ?? this.hover; // AIRCRAFT: his thread round the world
    for (const [key, n] of this.names) {
      n.alpha = n.want ? Math.min(1, n.alpha + dt / 0.2) : Math.max(0, n.alpha - dt / 0.2);
      if (n.alpha <= 0) { if (!n.want) this.names.delete(key); continue; }
      if (!globe.projectPoint(n.place.at, at)) { n.want = false; continue; }
      const big = n.place === this.hover, size = (n.place.rank === 0 ? 23 : 20) * u, x = at.x + (this.medals[n.place.dest?.id] ? 25 : 12) * u;
      batch.text(n.place.name, x, at.y + size * 0.34, size, { alpha: n.alpha * (big || n.place.rank < 3 ? 1 : 0.86), edge: 2 });
    }
    // You: the ring that is yours in the air as well, with your heading.
    const you = this.here && globe.project(this.here.lat, this.here.lon, {});
    if (you) {
      batch.ring(you.x, you.y, 8 * u, 2.6 * u, { color: AMBER, edge: 1.6 });
      const ahead = globe.project(this.here.lat + Math.cos(this.here.headingRad) * 0.4, this.here.lon + (Math.sin(this.here.headingRad) * 0.4) / Math.max(0.2, Math.cos(this.here.lat * RAD)), {});
      if (ahead) { const t = Math.atan2(ahead.y - you.y, ahead.x - you.x); batch.tri(you.x + Math.cos(t) * 17 * u, you.y + Math.sin(t) * 17 * u, 6 * u, 9 * u, 0, t, { color: AMBER, edge: 1.4 }); }
    }
    const goal = this.chosen && globe.projectPoint(this.chosen.at, {});
    if (goal && this.traced > 0.8) batch.ring(goal.x, goal.y, (13 + 9 * (1 - ease((this.traced - 0.8) / 0.2))) * u, 2.6 * u, { color: AMBER, alpha: ease((this.traced - 0.8) / 0.2), edge: 1.6 });
    this.onHover?.(this.hover);
  }

  /** Where a medal of a place lies on the picture, for medal.js. */
  medalAt(place) {
    const at = this.on && this.v && this.alpha > 0.5 && this.way.ready && this.way.globe.projectPoint(place.at, {});
    return at ? { x: at.x, y: at.y, r: 15 * this.v.u, alpha: this.alpha } : null;
  }

  dispose() { this.traffic.stop(); }
}
