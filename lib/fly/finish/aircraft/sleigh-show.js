import { Euler, Quaternion, Vector3 } from 'three';
import { useFlyStore } from '@/stores/fly-store';
import { resolveAircraft } from '../../player-aircraft.js';
import { nearbyBuildingSurfaces } from '../../building-contact.js';
import { allocMover, freeMover, picture, setMover, tagMover } from '../image/api.js';
import { placeAt } from '../screens/place.js';
import { FINISH_AIRCRAFT_CFG } from '../../finish-line.js';
import { airDrop } from '../../toy-world/world-bend.js';
import { aircraftFacts } from './manifest.js';
import { SCALE, Sleigh } from './sleigh.js';
import { SleighBells } from './sleigh-bells.js';
import { SLEIGH, SleighFlight, whereabouts } from './sleigh-flight.js';
import { drawSanta } from './sleigh-hud.js';
import { rememberSleigh } from './sleigh-log.js';
import { SantaOnMap } from './sleigh-map.js';
import { Rush } from './sleigh-rush.js';

/**
 * Christmas: Santa flies round the world and is always near. A golden light a few miles off, one small star on the flight
 * view, and one key that brings one out of a rush of golden snow behind his sleigh. Whoever flies beside him is waved at.
 * To the radar, Nearby, his page and the autopilot he is a contact like any other (track.own), only that he draws himself.
 */
const HEX = 'santa';
const META = { hex: HEX, flight: 'SANTA 1', t: 'SLEIGH', r: null, category: null, iconType: 'unknown', color: '#ffcc5c', told: {
  name: 'Santa', type: 'Sleigh', story: ['A sleigh in red lacquer and worn gold, drawn by nine reindeer. The one in front has a red nose, and it is a lamp.', 'He comes from the North Pole and is on his way to everywhere.'] } };
const FIRST_S = 3; // of free flight before he falls out of the sky, after a start and after a jump
const LOOK_S = [0, 2, 4.5, 8]; // s ahead of him where land and roofs are asked for, one a frame
const CLEAR_M = 90, FAR_CLEAR_M = 260; // he keeps so far above them, beside somebody and on his own
const TALL_M = 560;
const MODEL_M = 4200; // further away he is a light and nothing else
const NEW_PLACE_M = 30000; // a jump this far, and one is told again where he is
const RAD = Math.PI / 180;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const euler = new Euler();
const turn = new Quaternion();
const at = new Vector3();
const vel = new Vector3();

export class SleighShow {
  static async load(runtime) {
    const answer = await fetch('/finish/aircraft/sleigh.bin');
    if (!answer.ok) throw new Error(`sleigh ${answer.status}`);
    return new SleighShow(runtime, new Sleigh(await answer.arrayBuffer()));
  }

  constructor(runtime, sleigh) {
    Object.assign(this, { runtime, sleigh, path: new SleighFlight(), rush: new Rush(), roofs: nearbyBuildingSurfaces(runtime), need: LOOK_S.map(() => null), tick: 0, t: 0, flight: false, epoch: null, greet: 99, look: 0, pitchWas: 0, lift: 0, told: null, calm: 0, sign: 0, spots: [], him: {} });
    this.mover = allocMover();
    if (this.mover) tagMover(sleigh.group, this.mover);
    this.show(false, false);
    this.size = { length: 28, span: 5, height: 6 };
    this.route = { origin: { city: 'from the North Pole' }, destination: { city: 'everywhere' } };
    this.map = new SantaOnMap(() => { const { path } = this; if (!path.here) return null; const g = runtime.engine.worldToGeo(at.set(path.x, 0, path.z)); return { lat: g.y, lon: g.x }; });
  }

  /** What is hidden draws nothing, but its programs are linked meanwhile. */
  show(air, model) {
    if (this.airOn !== air) { this.airOn = air; this.sleigh.air.geometry.setDrawRange(0, air ? Infinity : 0); }
    if (this.modelOn === model) return;
    this.modelOn = model;
    for (const m of [this.sleigh.team, this.sleigh.ride]) { m.geometry.setDrawRange(0, model ? Infinity : 0); m.castShadow = model; }
  }

  /** The player flies freely: no menu, no line, no runway, nothing else that wants his eyes. */
  free(store, s) {
    const { runtime } = this, o = runtime.operations;
    return store.screen === 'flight' && store.phase === 'flying' && store.cameraMode !== 'photo' && s.mode !== 'replay' && s.mode !== 'rewind' && !store.airportWatch && !store.airportBrowserOpen && !store.atlasOpen && !store.logbookOpen && !store.hangarOpen &&
      !runtime.stage?.mode && !runtime.worldLoading && !runtime.scenicRun && !['flying', 'finish'].includes(runtime.adventures?.controller.progress.active?.status) && (runtime.run?.state ?? 'idle') === 'idle' &&
      !s.grounded && s.agl > 60 && s.surf.gear < 0.5 && (!o?.profile || o.freeRoam || o.phase === 'airborne');
  }

  /** The lowest height he may fly: land and roofs under the way ahead, one place a frame. */
  lookOut(k) {
    const { path, need } = this, i = this.tick++ % LOOK_S.length, far = LOOK_S[i] * path.speed * k, x = path.x + Math.sin(path.heading) * far, z = path.z - Math.cos(path.heading) * far;
    need[i] = this.top(x, z, k, path.y - 40);
    let low = null;
    for (const n of need) if (n !== null) low = Math.max(low ?? -Infinity, n);
    this.low = low === null ? null : low + (path.away > 3000 ? FAR_CLEAR_M : CLEAR_M);
  }
  top(x, z, k, over) {
    const { engine } = this.runtime, geo = engine?.worldToGeo(at.set(x, 0, z)), land = geo ? engine.getElevationAt(geo.x, geo.y) : null;
    if (land == null) return null;
    let top = land;
    if (over < land + TALL_M) for (const c of this.roofs.queryColumns(x, z, 90 * k, Infinity, false, land)) top = Math.max(top, c.topY);
    return top;
  }

  frame(delta, camera, width, heightPx) {
    const { runtime, path, sleigh } = this, s = runtime.flightState, store = useFlyStore.getState();
    if (!s || !runtime.sky) return;
    const flying = store.screen === 'flight', dt = store.phase === 'paused' || store.cameraMode === 'photo' || s.mode === 'replay' || s.mode === 'rewind' ? 0 : Math.min(delta, 0.05);
    if (runtime.map) runtime.map.santa = this.map;
    if (flying !== this.flight || (flying && store.warpEpoch !== this.epoch)) { // a new flight, or somebody else's jump
      if (flying !== this.flight) this.told = null;
      this.flight = flying;
      this.epoch = store.warpEpoch;
      path.expect(flying ? FIRST_S : Infinity);
      sleigh.forget();
      this.need.fill(null);
    }
    const free = this.free(store, s), p = this.player(s, store);
    if (path.here && !free && dt > 0 && store.phase === 'flying') path.leave();
    if (path.here) this.lookOut(s.k); else this.low = null;
    if (this.rush.phase === 'hold') path.beside = 0; // he waves when one can see it
    const base = runtime.sky.cloudBaseM;
    const news = path.step(dt, p, free, { floor: () => this.low, side: s.view.box.x > 0.05 ? -1 : 1, lid: Number.isFinite(base) && s.pos.y < base ? Math.max(base - 50, s.pos.y) : Infinity });
    this.contact(s, flying);
    if (news === 'falls') { sleigh.forget(); this.greet = 99; if (runtime.audio?.ctx && !this.bells) this.bells = new SleighBells(runtime.audio); }
    if (news === 'wave') this.wave(runtime.flight.latDeg, s.pos.x / (RAD * 6378137));
    this.calm = free ? this.calm + dt : 0;
    if (this.calm > 1 && path.state === 'far') this.hint(s);
    this.sign = clamp(this.sign + (path.here && free && path.away > 450 && !this.rush.on ? dt / 0.6 : -dt / 0.25), 0, 1);
    if (path.here && flying) { this.draw(dt, s, camera, heightPx); this.sound(s); } else { this.show(false, false); this.bells?.quiet(); }
    this.rush.frame(Math.min(delta, 0.05), width / heightPx, this.shut()); // last: the jump itself happens in here
  }
  shut() { return 1 / Math.max(0.05, picture.exposure); }
  player(s, store) {
    const speeds = resolveAircraft(store.aircraftId)?.cfg?.speeds;
    return Object.assign(this.p ??= {}, { x: s.pos.x, y: s.pos.y, z: s.pos.z, k: s.k, vx: s.vel.x, vy: s.vel.y, vz: s.vel.z, heading: s.heading, wide: aircraftFacts(store.aircraftId).spanM, likes: speeds?.cruise ?? 180 });
  }

  /** He as the traffic knows an aircraft, with a new fix every frame. */
  contact(s, flying) {
    const { path } = this, { traffic } = this.runtime, now = traffic?.serverNow(performance.now() / 1000);
    if (!traffic) return;
    if (!path.here || !flying || now == null || path.state === 'falls' || FINISH_AIRCRAFT_CFG.sleighContact === false) { if (this.track) { traffic.tracks.delete(HEX); this.track = null; } return; }
    const t = (this.track ??= Object.assign(traffic._createTrack(HEX), { meta: META, own: this, archetype: 6 })), { x, y, z, heading, speed, climb } = path, flat = Math.sqrt(Math.max(1, speed * speed - climb * climb));
    if (traffic.tracks.get(HEX) !== t) traffic.tracks.set(HEX, t);
    t.fix1 = Object.assign(t.fix1 ?? {}, { t: now, x, y, z, vE: Math.sin(heading) * flat, vN: Math.cos(heading) * flat, vUp: climb, latRad: this.runtime.flight.latDeg * RAD });
    t.yaw = heading; t.lastPollServer = now;
    if (t.rx === undefined) Object.assign(t, { rx: x, ry: y, ryd: y, rz: z, distM: path.away, opacity: 1 });
  }
  /** Where the fleet would draw him in this frame: in Nearby he stands before the eye, larger than he is (screens/visit.js). */
  stand(it) { this.seen = it !== this.track && Object.hasOwn(it, 'rx') ? it : null; }

  /** His bearing from the player, radians. */
  bearing(s) { return Math.atan2(this.path.x - s.pos.x, -(this.path.z - s.pos.z)); }

  /** Told once at a start, and again after a jump to another part of the world. */
  hint(s) {
    const { told } = this;
    if ((this.runtime.autopilot?.mode ?? 'off') !== 'off') return; // on the way to somebody else nobody is told of him
    if (told && Math.hypot(s.pos.x - told.x, s.pos.z - told.z) / s.k < NEW_PLACE_M) return;
    this.told = { x: s.pos.x, z: s.pos.z };
    this.runtime.prompts?.push({ id: 'santa', lead: `Santa is ${whereabouts(this.path.away, this.bearing(s) - s.heading)}`, key: 'J', text: 'Jump to him', priority: 3, ttlMs: 9000 });
  }

  /** HudRig: one golden star on the tape, one in the sky or at the rim. */
  marks(h, v, o) {
    this.spots.length = 0;
    if (this.sign <= 0) return;
    const { path, him } = this, s = this.runtime.flightState, { x, z } = this.runtime.origin.anchor;
    Object.assign(him, { x: path.x - x, y: path.y, z: path.z - z, m: path.away, bearing: this.bearing(s) / RAD, alpha: this.sign });
    this.spots = drawSanta(h, v, him, o);
  }
  /** Is he what the hand points at? CSS px. */
  hit(x, y) { return this.sign > 0.5 && this.spots.some((p) => Math.hypot(p.x - x, p.y - y) < p.r); }

  /** Can one jump to him now? */
  get open() { const { flightState: s } = this.runtime; return !!s && this.path.here && this.path.state !== 'leaves' && this.path.away > 450 && !this.rush.on && this.free(useFlyStore.getState(), s); }
  /** Through golden snow to a place behind his sleigh, level, at his speed. */
  jump() {
    if (!this.open) return false;
    this.runtime.prompts?.drop('santa');
    this.runtime.audio?.warpSweep?.();
    this.rush.start(() => this.behindHim(), () => this.stands());
    return true;
  }
  behindHim() {
    const { path, runtime } = this, s = runtime.flightState, store = useFlyStore.getState(), { traffic } = runtime;
    path.joined(this.player(s, store));
    path.side = s.view.box.x > 0.05 ? -1 : 1;
    path.y = Math.max(path.y, (this.top(path.x, path.z, s.k, Infinity) ?? -Infinity) + CLEAR_M + 60);
    const { x, y, z, heading: yaw, speed } = path;
    // The way behind any other aircraft (FlyScene.jsx warpTo), from where he is in this very moment.
    traffic.tracks.set(HEX, { hex: HEX, rx: x, ry: y, ryd: y, rz: z, yaw, fix1: { vE: Math.sin(yaw) * speed, vN: Math.cos(yaw) * speed, vUp: 0 } });
    const done = runtime.warpTo?.(HEX, { behindM: SLEIGH.jumpM, asideM: -path.side * 24, aboveM: 5, padMps: 8, kind: 'golden' });
    if (this.track) traffic.tracks.set(HEX, this.track); else traffic.tracks.delete(HEX);
    this.epoch = useFlyStore.getState().warpEpoch; // this jump was his
    this.sleigh.forget();
    if (!done) path.state = 'far';
    else this.told = { x, z };
  }
  /** Does the land stand where one has come out? */
  stands() {
    const { engine, flight, terraStats } = this.runtime, geo = engine.worldToGeo(flight.pos), ground = engine.getGroundAt?.(geo.x, geo.y);
    return !ground || ground.tileZ >= (terraStats?.sharp ? 11 : 13);
  }

  wave(lat, lon) {
    this.greet = 0;
    this.runtime.prompts?.push({ id: 'santa', text: 'Merry Christmas from everyone up here', priority: 5, ttlMs: 8000 });
    rememberSleigh({ at: Date.now(), lat, lon, place: placeAt(lat, lon)?.name ?? 'the open sea' });
  }

  draw(dt, s, camera, heightPx) {
    const { runtime, path, sleigh } = this, { light } = runtime.sky, night = runtime.cinemaEnvironment?.night ?? 0;
    this.t += dt;
    this.greet += dt;
    const dx = (s.pos.x - path.x) / s.k, dy = s.pos.y - path.y, dz = (s.pos.z - path.z) / s.k, to = wrap(Math.atan2(dx, -dz) - path.heading), near = path.away < 330 ? 1 : 0, ease = 1 - Math.exp(-2.5 * dt);
    this.look += (near * clamp(to, -2.1, 2.1) - this.look) * ease;
    const bye = path.state === 'leaves' && path.away < 400, up = (this.greet > 0.3 && this.greet < 7) || bye;
    sleigh.look = this.look;
    sleigh.nod = -near * clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.35, 0.35);
    if (sleigh.wave < 0.03) sleigh.side = to < 0 ? -1 : 1;
    sleigh.wave = clamp(sleigh.wave + (up ? dt / 0.7 : -dt / 0.9), 0, 1);
    this.lift += ((dt > 0 ? (path.pitch - this.pitchWas) / dt : 0) - this.lift) * ease;
    this.pitchWas = path.pitch;
    turn.setFromEuler(euler.set(path.pitch * 0.9, -path.heading, -path.bank, 'YXZ'));
    const day = light.sunDir[1] > -0.02, shower = this.greet < 5 ? 1 + 1.6 * Math.min(1, this.greet * 2) * Math.min(1, (5 - this.greet) / 2) : 1, bend = (6 * SCALE) / Math.max(30, path.speed), px = 0.5 * heightPx * camera.projectionMatrix.elements[5], { anchor } = runtime.origin;
    // In Nearby he is drawn before the eye and larger; everywhere else where he is.
    const lens = runtime.others?.mode ? this.seen : null, at_ = lens ? Object.assign(this.lensed ??= {}, { x: lens.rx, y: lens.ryd, z: lens.rz, k: s.k }) : Object.assign(this.placed ??= {}, { x: path.x, y: path.y, z: path.z, k: s.k });
    at_.y -= airDrop(Math.hypot(at_.x - s.pos.x, at_.z - s.pos.z), at_.y);
    const far = Math.hypot((at_.x - anchor.x - camera.position.x) / s.k, at_.y - camera.position.y, (at_.z - anchor.z - camera.position.z) / s.k), closeBy = smooth(400, 2600, far);
    if (lens || this.wasLens) sleigh.forget();
    this.wasLens = !!lens;
    this.seen = null;
    this.show(true, far < MODEL_M);
    sleigh.update(at_, turn, {
      t: this.t, dt, beat: this.beat = 1.7 + (0.6 * Math.min(200, path.speed)) / 154, bend: [path.turn * bend, clamp(this.lift, -0.2, 0.2) * bend], night, shut: this.shut(), px, fine: far / px / SCALE, size: lens?.scaleK ?? 1,
      shed: lens ? 0 : 1, falls: path.state === 'falls', gold: shower, breath: clamp((16 - (runtime.sky.air.tempC ?? 0)) / 12, 0, 1), star: lens ? 0 : path.star * closeBy * (this.calm > 0 || path.away < 2000 || runtime.others?.mode ? 1 : 0.35), sun: day ? light.sun : light.moon, sky: light.sky,
    });
    if (this.mover && this.modelOn) setMover(this.mover, sleigh.group.matrixWorld);
  }

  sound(s) {
    const { path, bells } = this;
    if (!bells) return;
    at.set((path.x - s.pos.x) / s.k, path.y - s.pos.y, (path.z - s.pos.z) / s.k).sub(s.view.eye);
    vel.set(Math.sin(path.heading) * path.speed, path.climb, -Math.cos(path.heading) * path.speed);
    bells.update(at, vel, s.vel, s.view.right, { loud: this.greet < 7 ? 1.7 : 1, faint: path.state === 'falls' || path.state === 'comes' ? 0.07 : path.state === 'far' && path.age < 9 ? 0.05 : 0, beat: this.beat });
  }

  dispose() {
    if (this.track) this.runtime.traffic?.tracks.delete(HEX);
    if (this.runtime.map?.santa === this.map) this.runtime.map.santa = null;
    this.bells?.dispose();
    if (this.mover) freeMover(this.mover);
    this.sleigh.dispose();
    this.rush.dispose();
  }
}
