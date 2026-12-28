import { arrivalDisplay } from '../../cloud-arrival.js';
import { FINISH_ADDRESS_ON, FINISH_WAY_CFG, FINISH_WAY_ON } from '../../finish-line.js';
import { readReducedMotion } from '../../immersive.js';
import { heroSlug } from '../aircraft/models.js';
import { besideWords } from '../screens/globe.js';
import { PassageView } from '../screens/passage.js';
import { useFlyStore } from '@/stores/fly-store';
import { drawnBy } from './client.js';
import { apart, namesAlong, onBall } from './names.js';
import { JumpSound } from './wind.js';

/**
 * A change of place in the middle of a flight, drawn by a worker of its own (fall.js, way.js), so that it runs on while the page has its hands full
 * with the new world: from the map or up through a cloud, along the way over the real Earth, and down through the place's own cloud. PassageView, which
 * draws the Earth in the game's own pictures, still does it for those who want no motion or have no worker, and until that worker is ready.
 */
const now = () => performance.timeOrigin + performance.now(), HOLD_MS = 620, COVER_MS = 420, OUT_MS = 2600, NEAR_KM = 40, AIR_KM = 300, REST_MS = 20000;
/** How much higher and further off the eye still is when the cloud turns white, 1..0 after that: degrees over the aircraft, a share of its distance. */
const ABOVE = 13, FURTHER = 0.7, descent = (x) => (x >= 1 ? 0 : (1 - x) ** 3 * (1 + 0.6 * x));

export class JumpView {
  constructor(renderer, runtime) {
    this.renderer = renderer; this.runtime = runtime; this.old = new PassageView(renderer); this.worker = null; this.now = null; this.last = null; this.box = document.getElementById('sk-fall') ?? document.documentElement.appendChild(Object.assign(document.createElement('div'), { id: 'sk-fall' }));
    // ADDRESS: the way to a house is this one, whatever the switch of all the others says.
    const goes = (way) => { if (this.able) this.begin(way); }, house = () => runtime.address?.phase === 'warp';
    Object.defineProperty(runtime, 'jumpNow', { configurable: true, get: () => (FINISH_WAY_ON || house() ? goes : undefined) }); runtime.jumpLook = (place) => { if (FINISH_WAY_ON || place?.kind === 'house') this.look(place); }; runtime.jumpCovers = () => !!this.now && !this.now.white;
    runtime.comeDown = (camera, flight) => { if (FINISH_WAY_ON) this.comeDown(camera, flight); };
  }
  /** Its programs are linked and somebody wants to see it move. */
  get able() { return this.linked && !this.lost && !!this.box; }

  /** In a calm moment: its programs, its aircraft and the grain of its cloud. The windows of land only when one goes. */
  warm() { this.old.warm(); if (!this.lost && this.box && globalThis.OffscreenCanvas) void this.make(); }
  /** The map (screens/map-view.js) is drawn on the globe of the old view. */
  get globe() { return this.old.globe; }
  get ready() { return this.old.ready; }
  dark() { return this.old.dark(); }
  async make() {
    if (this.worker || this.making) return; this.making = true;
    const { workerText } = await import('./worker-text.js'), canvas = this.canvas = document.createElement('canvas'), dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.size = () => [Math.max(2, Math.round(window.innerWidth * dpr)), Math.max(2, Math.round(window.innerHeight * dpr))]; this.box.appendChild(canvas);
    const off = canvas.transferControlToOffscreen(), worker = this.worker = new Worker(URL.createObjectURL(new Blob([workerText(true)], { type: 'text/javascript' }))); worker.onmessage = ({ data }) => this.hear(data); worker.onerror = () => this.fail(); window.addEventListener('resize', this.resize = () => worker.postMessage({ size: this.size() }));
    this.ship = heroSlug(useFlyStore.getState().aircraftId) ?? 'vector'; worker.postMessage({ canvas: off, size: this.size(), base: location.href, kind: 'jump', craft: this.ship, place: { lat: 0, lon: 0 }, ms: Date.now(), fps: window.__flyFps }, [off]);
  }
  fail() { this.lost = true; this.lift(); this.stop(); this.worker?.terminate(); this.worker = null; this.canvas?.remove(); }
  hear(d) {
    const n = this.now, { runtime } = this; if (d.error) { console.warn('the Earth stands still', d.error); this.fail(); return; } if (d.linked) this.linked = true; if (!n) return;
    if (d.dive) { n.dive = d.dive; this.sound?.fall((d.cloud - now()) / 1000); } if (d.white) { this.lift(); n.white = d.white; this.out = performance.now(); arrivalDisplay.earth = false; } if (d.over) { n.over = d.over; this.sound?.end(); this.sound = null; this.stop(); (runtime.jumps ??= []).push({ asked: n.asked, first: n.first, ready: n.ready, dive: n.dive, white: n.white, over: n.over, kind: n.kind, gaps: d.gaps }); }
    if (d.s != null) { n.first ??= now(); this.sound?.hear(d); window.dispatchEvent(new CustomEvent('sk-fall', { detail: d })); }
  }
  stop() { document.documentElement.removeAttribute('data-fall'); document.documentElement.removeAttribute('data-hop'); }

  /** The map lies on a place: its pictures may set out. */
  look(place) {
    if (!this.able || this.now || !this.last || !place || !Number.isFinite(place.lat)) return; const { lat, lon } = this.last; this.looked = performance.now();
    this.worker.postMessage({ prepare: { from: { lat, lon }, to: { lat: place.lat, lon: place.lon }, ms: window.__flySunOverride ?? Date.now() } }); this.to = { lat: place.lat, lon: place.lon };
  }
  begin(way) {
    if (this.now?.key === way.key) return; const f = this.last ?? { lat: way.lat, lon: way.lon }, at = { lat: way.lat, lon: way.lon }, ship = heroSlug(useFlyStore.getState().aircraftId) ?? 'vector', { from: map } = way;
    // Pictures that set out for the place itself, not for the start that lies a little beside it, are as good.
    const to = this.to && apart(onBall(this.to), onBall(at)) < 0.01 ? this.to : at, view = map && { lat: map.lat, lon: map.lon, high: map.heightM, tilt: map.tilt ?? 0, nx: map.nx ?? 0, fov: 38 }, off = apart(onBall(f), onBall(at)) * 6371, still = readReducedMotion(), hop = !still && !view && off < NEAR_KM, air = !hop && off < AIR_KM;
    this.now = { key: way.key, white: 0, over: 0, asked: now(), p: -1, still, kind: still ? 'still' : hop ? 'cloud' : air ? 'air' : 'space', view: !!view, land: '' }; this.out = null; if (ship !== this.ship) this.worker.postMessage({ craft: (this.ship = ship) });
    this.worker.postMessage({ size: this.size(), jump: { from: { lat: f.lat, lon: f.lon, heading: f.heading ?? 0 }, to: { ...to, heading: ((way.headingRad ?? 0) * 180) / Math.PI }, view, hop, air, still, names: hop || still ? [] : namesAlong(f, at), ft: f.ft ?? 1500, ms: window.__flySunOverride ?? Date.now() } }); this.to = null;
    const { audio } = this.runtime; if (FINISH_WAY_CFG.sound && audio?.ctx && audio.effects && audio.ear && audio.limiter && !still && !this.sound) try { this.sound = new JumpSound(audio); this.sound.leave(!view); } catch { this.sound = null; }
    if (!view && !still && this.last) this.pullUp(); document.documentElement.setAttribute('data-fall', 'alive'); document.documentElement.toggleAttribute('data-hop', hop);
  }
  /** The last picture of the world one leaves does not stand still: it sinks and comes nearer, as when the nose goes up, until the cloud has it. The browser moves it, whatever the page does. */
  pullUp() {
    this.held = true; this.runtime.lastPictureUntil = Infinity; const el = this.renderer.domElement; // until lift()
    this.pull = el.animate?.([{ transform: 'none' }, { transform: 'translateY(9%) scale(1.2)' }], { duration: HOLD_MS, easing: 'cubic-bezier(.45,0,.85,.6)', fill: 'forwards' });
  }
  /** The cloud has closed over it: the world may draw again. */
  lift() { if (!this.held) return; this.held = false; this.pull?.cancel(); this.pull = null; this.runtime.lastPictureUntil = 0; }
  /** Nothing of the game is to be seen: its instruments wait. */
  covers(way) { return this.now ? !this.now.white : !!way && this.old.covers(way); }

  /** Where one flies. The flight has been moved before its way is told (Passage.jsx): a leap is not believed for two seconds, for then the old place is where the way begins. */
  here(geo, flight) {
    const l = (this.last ??= { lat: geo.y, lon: geo.x }), t = performance.now(); if (Math.abs(l.lat - geo.y) + Math.abs(l.lon - geo.x) > 0.04 && t - (this.leapt ??= t) < 2000) return; this.leapt = null;
    l.lat = geo.y; l.lon = geo.x; l.ft = geo.z * 3.28084; l.heading = ((flight?.heading ?? 0) * 180) / Math.PI;
  }
  /** Where the game will show the aircraft, so that the one in the cloud stands there. */
  land() {
    const n = this.now, view = this.runtime.flightState?.view, flight = this.runtime.flight; if (!view || !flight) return; const { box, inside } = view, light = this.runtime.sky?.light, camera = this.runtime.camera;
    const land = { heading: (flight.heading * 180) / Math.PI, az: 0, el: inside ? 2 : 6 + ABOVE, nx: inside ? 0 : box.x, ny: inside ? -1.5 : box.y, bank: (-(flight.bank ?? 0) * 180) / Math.PI, ft: flight.pos.y * 3.28084, fov: camera?.fov ?? 60, fill: inside ? 2.4 : (box.halfW || 0.2) / (1 + FURTHER) };
    const key = Object.values(land).map((v) => Math.round(v * 20)).join(); if (key === n.land) return; n.land = key; this.worker.postMessage({ land: { ...land, light: light?.sun && { sun: [...light.sun], sky: [...light.sky], ground: [...light.ground] } } });
  }
  /** The game's own eye comes out of the cloud still falling: from above and behind, round the aircraft, which stays where it is in the picture. */
  comeDown(camera, flight) {
    const n = this.now; if (!n && this.out == null) return; const x = n && !n.white ? 0 : (performance.now() - this.out) / OUT_MS, down = descent(x); if (x >= 1) { this.out = null; return; } if (down <= 0) return;
    const d = camera.position.clone().sub(flight.pos), axis = d.clone().set(1, 0, 0).applyQuaternion(camera.quaternion), angle = (-ABOVE * down * Math.PI) / 180; d.applyAxisAngle(axis, angle).multiplyScalar(1 + FURTHER * down);
    camera.position.copy(flight.pos).add(d); camera.rotateOnWorldAxis(axis, angle); camera.updateMatrixWorld();
  }

  /** Once a picture. Returns true while something of the way is on the screen. */
  frame(dt, way, geo, w, h, sun) {
    const n = this.now, { flight } = this.runtime;
    if (!n) { // no way, or one the old view draws
      const drawn = this.old.frame(dt, way, geo, w, h, sun); if (way) return drawn;
      if (geo && Number.isFinite(geo.y)) this.here(geo, flight); if (this.to && !this.runtime.map?.on && performance.now() - this.looked > REST_MS) { this.to = null; this.worker?.postMessage({ rest: true }); } return drawn;
    }
    if (n.over || (n.end && now() > n.end)) { this.lift(); if (!n.over) this.worker?.postMessage({ rest: true }); this.stop(); this.sound?.end(); this.sound = null; this.now = null; this.last = null; if (!arrivalDisplay.veil) arrivalDisplay.earth = false; return false; }
    if (!n.white) arrivalDisplay.earth = true; // it stands in for the veil
    if (now() - n.first > HOLD_MS) this.lift();
    // What one leaves stays until the worker's own first picture has come, however long that takes: a fixed time let the new place be seen, empty, for 1.4 s.
    if (n.view && !n.white && !(now() - n.first > COVER_MS) && this.old.globe && this.old.ready) this.old.globe.draw(dt, sun ?? Date.now(), { alpha: 1, tone: besideWords(w, h) }); // the map stays under the worker's Earth until that has come through
    const p = !way || way.leaving ? 1 : this.runtime.worldReadiness?.progress ?? 0; if (p - n.p > 0.01) { n.p = p; this.worker?.postMessage({ p }); }
    if (!way || way.leaving) { if (!n.ready) { n.ready = now(); n.end = n.ready + (n.still ? 760 : 14000); if (n.still) { n.white = n.ready; arrivalDisplay.earth = false; document.documentElement.setAttribute('data-fall', 'gone'); } else this.worker?.postMessage({ ready: true }); } if (!n.white) this.land(); }
    return true;
  }
  dispose() { this.old.dispose(); this.worker?.terminate(); this.worker = null; this.canvas?.remove(); window.removeEventListener('resize', this.resize); this.stop(); delete this.runtime.jumpNow; delete this.runtime.comeDown; delete this.runtime.jumpLook; delete this.runtime.jumpCovers; }
}

/** What stands before the world on a long way. */
export const passageView = (renderer, runtime) => { drawnBy(renderer); return FINISH_WAY_ON || FINISH_ADDRESS_ON ? new JumpView(renderer, runtime) : new PassageView(renderer); };
