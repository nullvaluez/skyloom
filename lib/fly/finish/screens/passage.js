import { Color, Vector3 } from 'three';
import { arrivalDisplay } from '../../cloud-arrival.js';
import { solarPosition } from '../../sun-model.js';
import { linked } from '../pace/when-linked.js';
import { EARTH_M, Globe, besideWords, latLon, onSphere } from './globe.js';
import { km } from './place.js';

/**
 * The curtain of every long way: the Earth itself at this minute. The eye climbs from where one was, follows the way and
 * falls toward the place until coast and city can be read. There it stays and goes slowly round it, however long the world
 * below takes; it never comes nearer than the pictures that have arrived allow. When the world stands, it falls the rest
 * while the world comes through. WarpFlash.jsx keeps deciding how long; Passage.jsx puts the words on it; HudRig.jsx
 * calls frame() before anything else is drawn over the picture.
 */
const TURN_SEC = 2.8;
const REST_M = 150e3; // from here New York's harbour fills a third of the height
const LEAVE_SEC = 1.1;
const TILT = 1.17;
const HOLD_SEC = 6; // for colours that still arrive below; they used to come behind a white veil
const ease = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;
const a = new Vector3(), b = new Vector3(), p = new Vector3(), old = new Color();
const NIGHT = 0x12181c;

export class PassageView {
  constructor(renderer) {
    this.renderer = renderer;
    this.globe = null;
    this.now = null; // the way that is being shown
    this.last = null; // where the flight was last seen flying
  }

  /**
   * The globe, its program, the Earth from on board and room for its pictures, asked for in a calm moment long before anybody
   * wants them. The tenth of a gigabyte stays: given back and taken again it held up every opening of the map.
   */
  warm() {
    if (this.globe) return;
    const { clientWidth, clientHeight } = this.renderer.domElement;
    this.globe = new Globe(this.renderer, clientWidth / Math.max(1, clientHeight));
    this.globe.wake();
    void this.ready; // the first question starts the compiler
  }

  /** Its program has linked. Never drawn before that: the page would stand still for as long as it takes. */
  get ready() { return !!this.globe && linked(this.renderer, this.globe.quad.scene, this.globe.quad.camera); }

  /** What stands until the program does. */
  dark() {
    const { renderer } = this, alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(null);
    renderer.getClearColor(old);
    renderer.setClearColor(NIGHT, 1);
    renderer.clear(true, false, false);
    renderer.setClearColor(old, alpha);
    return true;
  }

  /** The Earth covers all of the picture. */
  covers(way) { return !!way && !(way.leaving && this.now?.left > 0); }

  /**
   * way: { key, lat, lon, headingRad, leaving, from } while a curtain is down, else null. from: a view of the globe the way
   * begins with (the map), else it begins where the flight was. Returns true while something of the Earth is on the screen.
   */
  frame(dt, way, geo, w, h, sun) {
    if (!way) {
      if (geo && Number.isFinite(geo.y)) (this.last ??= {}).lat = geo.y, this.last.lon = geo.x;
      this.now = null;
      if (!arrivalDisplay.veil) arrivalDisplay.earth = false;
      this.globe?.tiles.board();
      return false;
    }
    if (this.now?.over && this.now.key === way.key) return false;
    this.warm();
    arrivalDisplay.earth = true; // it stands in for the veil
    const { globe } = this;
    const ms = sun ?? Date.now();
    if (!this.ready) return this.dark() && !way.leaving; // the words on the dark
    if (this.now?.key !== way.key) this.begin(way);
    const n = this.now;
    dt = Math.min(dt, 0.05); // a frame that stood still does not make the eye jump
    n.t += dt;
    if (way.leaving) { if (n.left > 0 || arrivalDisplay.veil < 0.98 || n.held > HOLD_SEC) n.left += dt; else n.held += dt; }
    const out = ease(n.left / LEAVE_SEC);
    if (n.left >= LEAVE_SEC) { n.over = true; return false; }

    // Along the way.
    const turn = n.from ? ease(n.t / TURN_SEC) : 1;
    let { lat, lon } = way;
    if (turn < 1) {
      onSphere(n.from.lat, n.from.lon, a);
      onSphere(way.lat, way.lon, b);
      const om = Math.max(1e-6, a.angleTo(b));
      p.copy(a).multiplyScalar(Math.sin((1 - turn) * om) / Math.sin(om)).addScaledVector(b, Math.sin(turn * om) / Math.sin(om));
      [lat, lon] = latLon(p);
    }
    // Heights in powers, so that the ground comes nearer at the same rate wherever one is.
    const s = n.t / TURN_SEC, rest = Math.log(REST_M);
    const planned = n.from ? mix(mix(n.low, n.high, ease(s / 0.5)), rest, ease((s + n.skip - 0.42) / 1.75)) : mix(n.high, rest, ease(n.t / 5));
    // No nearer than the pictures: a texel may cover three pixels. The whole world from on board bears a wider look only.
    const least = Math.log(Math.min(3.2e6, globe.tiles.stands ? globe.reach(way.lat, 3) : 3.2e6));
    const goal = Math.max(planned, least);
    n.l ??= Math.max(n.first, least);
    const step = (goal - n.l) * (1 - Math.exp(-dt / (s < 1 ? 0.12 : 0.8)));
    n.l += s < 1 ? step : Math.max(-0.9 * dt, Math.min(0.9 * dt, step));
    const heightM = Math.exp(n.l - 2.4 * out * out);
    const low = ease(1 - (n.l - rest) / (Math.log(2.4e6) - rest));
    n.drift += dt * 0.011 * ease((n.t - 5) / 4);
    globe.aim({
      lat, lon, heightM, tilt: mix(n.tilt, TILT * low, ease(s * 2)) + 0.33 * out, turn: (way.headingRad ?? 0) * low + n.drift, fovDeg: 38,
      nx: mix(mix(n.nx, 0.5, ease(s)), 0.36, low) * (1 - out), ny: 0, ahead: { lat: way.lat, lon: way.lon, heightM: REST_M },
    }, w, h);
    if (n.from) globe.route([n.from.lat, n.from.lon], [way.lat, way.lon], Math.min(1, turn * 1.12), 1 - low, 3.2 * (h / 1080));
    else globe.u.uRoute.value.z = 0;
    globe.draw(dt, ms, { alpha: 1 - out, veil: 0.3 * n.day * out, tone: besideWords(w, h) });
    return true;
  }

  begin(way) {
    const from = way.from ?? (this.last && km(this.last.lat, this.last.lon, way.lat, way.lon) > 40 ? { ...this.last } : null);
    const arc = from ? onSphere(from.lat, from.lon, a).angleTo(onSphere(way.lat, way.lon, b)) : 0;
    const over = !!from && arc < 0.004; // above the place already, as from the map: down at once
    const low = from?.heightM ?? 1.1e6; // where the pictures of the whole world are sharp enough
    const high = !from ? 5e6 : over ? low : Math.min(11e6, Math.max(1.4e6, low, arc * EARTH_M * 1.15));
    const ms = globalThis.window?.__flySunOverride ?? Date.now();
    this.now = { key: way.key, from, t: 0, skip: over ? 0.42 : 0, left: 0, held: 0, over: false, drift: 0, low: Math.log(low), high: Math.log(high), l: null, first: Math.log(from ? low : high), tilt: from?.tilt ?? 0, nx: from?.nx ?? 0.5, day: ease((solarPosition(way.lon, way.lat, ms).sinEl + 0.1) / 0.3) };
  }

  dispose() { this.globe?.dispose(); }
}
