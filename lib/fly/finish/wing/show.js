import { Group, Quaternion, Scene, Vector3 } from 'three';
import { AIRFRAMES } from '../flight/airframes.js';
import { atmosphere, smooth } from '../flight/core.js';
import { createFlightState } from '../flight/state.js';
import { projectModelMatrix } from '../../render-scale.js';
import { aircraftFacts } from '../aircraft/manifest.js';
import { createRig } from '../aircraft/hero-rig.js';
import { lampGlass } from '../aircraft/models.js';
import { aeroOf } from '../effects/airframe.js';
import { beaconTurn, flashes, playerLamps } from '../effects/lamps.js';
import { hotMetal, updateWorldLight } from '../effects/light.js';
import { FILM, ICE, PLAYER_ROWS, PlayerFx } from '../effects/player-fx.js';
import { Ropes } from '../effects/ropes.js';
import { allocMover, freeMover, picture, setMover, tagMover } from '../image/api.js';
import { heartsNear } from '../game/catalog.js';
import { closingShot } from '../game/closing.js';
import { mercatorScale } from '../../coords.js';
import { WingFilm } from './film.js';
import { drawWing } from './words.js';
import { Games } from './games.js';
import { handle } from './hand.js';
import { airframeOf, mateOf, paintOfMate } from './mates.js';
import { best } from './saves.js';
import { Wingman } from './wingman.js';
import { linked } from '../pace/when-linked.js';

const one = new Vector3(1, 1, 1);
const eye = new Vector3();
const back = new Quaternion();
const none = () => 0;
const nothing = { step: none, clear: none, forget: none, tear: none, lay: none, dispose: none, late: none, surface: () => null, level: 0, blow: 0, wade: 0 };
const FLIES = new Set(['free', 'auto']);
const SHOWN = 6000; // m

/** runtime.wing: the one who flies with the player, drawn and heard. mounts.jsx calls frame once a picture. */
export class WingShow {
  constructor({ runtime, id, hero, world, engine }) {
    const mate = this.mate = mateOf(id);
    const facts = this.facts = aircraftFacts(mate);
    Object.assign(this, { runtime, hero, world, film: new WingFilm(), state: createFlightState(), rig: createRig(facts.gear?.radius), wait: 2, heardAll: [], seen: 0 });
    this.man = new Wingman(airframeOf(mate, id), AIRFRAMES[mate].b, AIRFRAMES[id]?.b ?? 15, 1 + (Date.now() % 9973));
    this.track = { archetype: ['warbird-prop', 'prop'].includes(mate) ? 7 : mate === 'bizjet' ? 1 : 4, opacity: 0, fix1: { vE: 0, vN: 0, vUp: 0 }, rx: 0, ry: 0, rz: 0, ryd: 0 };
    this.games = new Games({ on: (what, kind, how) => this.over(what, kind, how), man: this.man, plain: AIRFRAMES[mate], best, goals: (s) => this.heart(s), tell: (p) => { this.line = p && { ...p, at: performance.now() }; } });
    this.engine = engine;
    this.world = world;
    this.half = (AIRFRAMES[mate].b + (hero.asset?.model.lengthM ?? AIRFRAMES[mate].b)) / 4; // m
    this.pressed = false;
    this.company = null;
    this.beside = { rel: this.man.rel, together: 0, at: 0.61 }; // at: his place in the picture, outside the figures of the HUD, share of its half width (flight/camera/chase-rig.js)
    this.group = new Group();
    this.group.matrixAutoUpdate = false;
    this.group.visible = false;
    this.group.name = 'wingman';
    this.group.add(hero.object);
    hero.wear(mate === id ? paintOfMate(mate) : null); // another type comes in its house colours
    this.mover = allocMover();
    if (this.mover != null) tagMover(this.group, this.mover);
    this.parts = { id: mate, tips: facts.tips, engines: facts.engines.map((e) => e.pos), lights: { tail: facts.lights?.tail, landing: [] }, glass: lampGlass(mate) };
    this.ropes = new Ropes(PLAYER_ROWS, 2 * FILM, ICE);
    this.fx = new PlayerFx(mate, this.parts.engines, { ropes: this.ropes, spray: nothing, wash: nothing, bits: nothing, marks: nothing, birds: nothing });
    Object.assign(this.fx, { touch: nothing, tatters: nothing, skim: nothing, rime: nothing, static: nothing, crash: nothing });
    this.own = { fire: 0, flashes: [] };
    this.holder = new Scene();
    this.holder.matrixWorldAutoUpdate = false;
    this.shows = this.fx.objects.map(() => false);
    this.air = Object.create(runtime, { smoke: { value: { on: false } }, finishFlight: { value: null }, aircraftFx: { value: this.own } });
  }
  /**
   * Flame, hot air and vapour are drawn at once, before anything of the player's is copied: the copies of depth and picture
   * they read (effects/grab.js) exist once, and whoever copies last has them. In the scene they stay hidden.
   */
  volumes(gl, camera) {
    const { fx, holder, shows } = this;
    if (!this.group.visible) return;
    let any = false;
    fx.objects.forEach((o, i) => { o.visible = shows[i]; any ||= shows[i]; });
    if (any) {
      fx.before(gl, camera);
      holder.children = fx.objects;
      const { autoClear } = gl;
      gl.autoClear = false;
      if (linked(gl, holder, camera, gl.getRenderTarget())) gl.render(holder, camera); // his flame waits for its programs, not the picture for his flame
      gl.autoClear = autoClear;
    }
    for (const o of fx.objects) o.visible = false;
  }

  /** He has something else to do while we stand, land, race the clock or read a menu. */
  wanted(s, store) {
    const run = this.runtime.run?.state;
    return store.screen === 'flight' && FLIES.has(s.mode) && !s.grounded && s.surf.gear < 0.5 && (!run || run === 'idle') && !store.airportWatch;
  }
  /** The heart of this place that lies ahead of us and far enough for a race (game/catalog.js), scene units. */
  heart(s) {
    const { geo } = this.runtime;
    if (!geo) return null;
    let found = null;
    let least = Infinity;
    for (const h of heartsNear(geo.y, geo.x, 18)) {
      const at = this.engine.geoToWorld(h.lon, h.lat, 0);
      const x = at.x - s.pos.x;
      const z = at.z - s.pos.z;
      const far = Math.hypot(x, z) / mercatorScale(h.lat);
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(x, -z) - s.track), Math.cos(Math.atan2(x, -z) - s.track)));
      if (far > 4500 && far + 4000 * off < least) { least = far + 4000 * off; found = { name: h.name, x: at.x, z: at.z, y: h.at, by: Math.max(120, h.by) }; }
    }
    return found;
  }
  /** A race is over: the place we raced to and the two who raced, in one picture, while we fly on. */
  over(what, kind, how) {
    const { flightState: s, finishFlight } = this.runtime;
    const g = this.games.goal;
    if (what !== 'end' || kind !== 'race' || !how || !g || s.agl < 110 || s.gamma < -0.06 || Math.abs(s.bank) > 1) return;
    finishFlight?.film.beat('finish', { sec: 4.8, first: closingShot({ x: g.x, z: g.z, y: 0.55 * g.y, tall: g.y }) });
  }
  /** Review pages only: a hand that flies us after him, or to the goal, as well as `skill`. command: the frame's stick. */
  pursue(command, skill = 0.8) {
    const { games, man } = this;
    const { flight, flightState: s } = this.runtime;
    if (!games.playing || !flight.dynamics.core) return;
    const g = games.goal;
    const race = games.state === 'race';
    const to = (this.sees ??= new Vector3());
    eye.set(race ? (g.x - s.pos.x) / s.k : man.rel.x, race ? Math.max(s.ground + 260, g.y) - s.pos.y : man.rel.y + 8, race ? (g.z - s.pos.z) / s.k : man.rel.z);
    to.lerp(eye, 0.03 + 0.09 * skill);
    const { core, F } = flight.dynamics;
    const d = to.length();
    const want = eye.copy(to).multiplyScalar(core.speed / Math.max(1, d)).sub(core.vel).multiplyScalar(1.3).clampLength(0, (3 + 4.5 * skill) * 9.8);
    if (s.agl < 90) want.y = Math.max(want.y, 12);
    if (s.danger > 0.1) want.y = Math.max(want.y, 12 + 50 * s.danger); // something stands there (physics/lookout.js)
    this.cmd = handle(core, F, want, this.cmd ?? {});
    command.fly = this.cmd.fly;
    command.speedPreset = race || d > 300 ? 'boost' : 'cruise';
    command.brake = !race && d < 170 ? 1 : 0;
  }
  /** The side on which a low sun lies on the flank we see: the one away from it. */
  sunSide(s) {
    const d = this.runtime.sky?.light?.sunDir;
    if (!d || d[1] < -0.03 || d[1] > 0.42) return 0;
    const side = d[0] * Math.cos(s.track) + d[2] * Math.sin(s.track);
    return Math.abs(side) < 0.25 * Math.hypot(d[0], d[2]) ? 0 : -Math.sign(side);
  }

  frame(dt, store) {
    const s = this.runtime.flightState;
    const { man, state: m, film } = this;
    if (!s) return false;
    if (this.epoch !== store.warpEpoch) { this.epoch = store.warpEpoch; film.clear(); this.ropes.clear(); man.away = true; this.wait = Math.min(this.wait, 2.5); this.fx.now = null; }
    const filmed = s.mode === 'replay' || s.mode === 'rewind';
    let there = false;
    if (this.runtime.worldLoading) { man.away = true; this.wait = 2; }
    if (filmed) there = film.read(s.t, m);
    else if (s.dt > 0) {
      const jump = Math.hypot(s.pos.x - man.was.x, s.pos.z - man.was.z) / s.k;
      if (!man.away && jump > 60 + 3 * s.tas * s.dt) this.again(s);
      if (!this.wanted(s, store)) { if (!man.away) this.leave(s); } else if (man.away) {
        this.wait -= s.dt;
        if (this.wait < 0) { man.join(s, this.sunSide(s) || (man.rnd() < 0.5 ? -1 : 1), { world: this.world }); man.lead = null; this.wait = 7; }
      } else if (man.lead === this.goes) { man.lead = null; man.phase = 'settle'; man.since = 0; }
      this.games.frame(s.dt, s, this.pressed);
      this.pressed = false;
      if (!man.away) { man.step(s.dt, s, this.world, (this.sky ??= {}, this.sky.side = this.sunSide(s), this.sky)); this.fill(s); film.keep(s.t, m); }
      if (man.told) { const what = man.told; man.told = null; this.say?.(what); }
      there = !man.away;
    } else there = !man.away && this.group.visible;
    if (there) this.complete(s);
    const { beside } = this;
    // The picture opens to his side before he comes into it, and closes when he has gone.
    const near = there && !filmed && !this.games.playing && man.lead !== this.goes && man.seat !== 'trail' && man.dist < (man.phase === 'join' ? 330 : 240);
    beside.together += ((near ? 1 : 0) - beside.together) * (1 - Math.exp(-1.1 * dt));
    this.company = beside.together > 0.01 ? beside : null;
    return (this.there = there);
  }
  /** Up and away, and out of sight. */
  leave(s) {
    const { man } = this;
    this.goes ??= (w, dt, at) => {
      const { goal } = w;
      const h = at.track + w.side * 0.9;
      goal.v.x = Math.sin(h) * (at.tas + 60); goal.v.z = -Math.cos(h) * (at.tas + 60); goal.v.y = 70;
      goal.p.x = w.rel.x; goal.p.y = w.rel.y; goal.p.z = w.rel.z;
      goal.a.x = goal.a.y = goal.a.z = 0;
      if (w.dist > 1500) w.away = true;
      return true;
    };
    if (this.games.playing) this.games.end(null);
    this.games.state = 'idle';
    man.lead = this.goes;
    this.wait = 6;
  }
  /** Our flight goes on from another moment: so does his, if he was there. */
  again(s) {
    const { man, state: m, film } = this;
    if (!film.read(s.t, m)) { man.away = true; this.wait = 2; return; }
    man.pos.x = m.pos.x; man.pos.y = m.pos.y; man.pos.z = m.pos.z;
    man.core.q.copy(m.q); man.core.vel.copy(m.vel); man.core.pathRate.copy(m.pathRate);
    Object.assign(man.was, { x: s.pos.x, y: s.pos.y, z: s.pos.z });
    man.primed = false;
  }
  fill(s) {
    const { state: m, man: { core: c, pos, F } } = this;
    m.pos.set(pos.x, pos.y, pos.z);
    m.q.copy(c.q);
    m.vel.copy(c.vel);
    m.pathRate.copy(c.pathRate);
    Object.assign(m, { p: c.p, qr: c.qr, r: c.r, alpha: c.alpha, n: c.n, spool: c.spool, reheat: c.reheat, bank: c.bank });
    Object.assign(m.surf, { aileron: c.aileron, elevator: c.elevator, rudder: c.rudder, brake: c.brakeOut, slat: smooth(0.3, 0.7, c.alpha / c.alphaMax) });
    m.alphaMax = c.alphaMax;
    m.speed01 = Math.min(1, Math.max(0, (c.eas - F.ias.cruise) / (F.ne - F.ias.cruise)));
    m.wind.copy(s.wind);
  }
  complete(s) {
    const { state: m } = this;
    const at = atmosphere(m.pos.y);
    Object.assign(m, { t: s.t, dt: s.dt, k: s.k, mode: s.mode, rho: at.rho, oat: at.T, rh: s.rh, cloud: s.cloud, rain: s.rain, drops: s.drops, ground: s.ground, agl: m.pos.y - s.ground, overWater: s.overWater, frame: s.frame });
    m.airVel.subVectors(m.vel, m.wind);
    m.tas = m.airVel.length();
    m.mach = m.tas / at.a;
    m.qbar = 0.5 * at.rho * m.tas * m.tas;
    m.eas = m.tas * Math.sqrt(at.rho / 1.225);
    m.transonic = smooth(0.9, 0.96, m.mach) * (1 - smooth(1.04, 1.12, m.mach));
    m.track = Math.atan2(m.vel.x, -m.vel.z);
    m.gamma = Math.atan2(m.vel.y, Math.hypot(m.vel.x, m.vel.z));
    m.events.length = 0;
    Object.assign(m.sweep, s.sweep);
    const { track } = this;
    track.rx = m.pos.x; track.ry = track.ryd = m.pos.y; track.rz = m.pos.z;
    track.fix1.vE = m.vel.x; track.fix1.vN = -m.vel.z; track.fix1.vUp = m.vel.y;
  }

  /** The hull, its light and what it does to the air. view: { camera, origin, height, scene, gain, night, dt } */
  draw({ camera, origin, height, scene, dt }) {
    const { group, hero, state: m, runtime, rig, parts, own, ropes, fx } = this;
    const { sky, cinemaEnvironment: e } = runtime;
    const shown = this.there && !!sky && this.man.dist < SHOWN;
    group.visible = shown;
    this.track.opacity = shown ? 1 : 0;
    if (!shown) { if (this.drew) { fx.hide(); ropes.begin(m.t); ropes.end(1); } this.drew = false; return; }
    this.drew = true;
    projectModelMatrix(group.matrix.compose(m.pos, m.q, one), m.k);
    group.updateWorldMatrix(true, true);
    if (this.mover != null) setMover(this.mover, group.matrixWorld);
    // He looks across to us: when he comes level, when he asks, and now and then for a moment.
    const { man } = this;
    const k = rig.update(m, Math.min(0.1, m.dt), null);
    const looks = !this.games.playing && (['dare', 'asks', 'close'].includes(man.seat) || (man.home && (man.held % 11) > 8.6) || man.rocks > 0.4);
    this.gaze = (this.gaze ?? 0) + ((looks ? 1 : 0) - (this.gaze ?? 0)) * (1 - Math.exp(-7 * m.dt));
    const own_ = k.look;
    k.look += (-0.95 * (man.side ?? 1) - k.look) * this.gaze;
    hero.pose(k, dt);
    k.look = own_;
    const night = e?.night ?? 0;
    const gain = e?.exposure ?? 1;
    const { u } = hero;
    const { light, air } = sky;
    const clock = performance.now() / 1000 + 0.37; // his lamps keep their own time
    hero.setRain(Math.max(air.rain, 0.5 * air.inCloud), m.dt, m.tas);
    hotMetal(u.uHeat.value, rig.heat);
    const phase = (clock * 1.05) % 1;
    u.uLamp.value.set(2.5 + 16 * night, phase < 0.05 || (phase > 0.16 && phase < 0.21) ? 40 : 0, 5 * night, 0.012 * (light.sky[1] + 0.02));
    const red = 22 + 20 * night;
    u.uBeacon.value.set(0.12 + red * beaconTurn(clock, 0), 0.12 + red * beaconTurn(clock, 0.5));
    u.uSheen.value = Math.min(1.7, 0.32 / Math.max(1e-6, night ** 3)) / picture.exposure;
    const day = light.sunDir[1] > -0.02;
    u.uSunHull.value.fromArray(night > 0.5 ? light.moonDir : light.sunDir).applyQuaternion(back.copy(m.q).invert());
    u.uCabin.value = 0.03 + 1.1 * night;
    u.uPaintGlow.value = 1.2 * night;
    u.uExposure.value = gain;
    u.uGlintDir.value.fromArray(day ? light.sunDir : light.moonDir);
    u.uGlint.value.fromArray(day ? light.sun : light.moon).multiplyScalar(air.sunEye * (1 - 0.8 * night));
    hero.mesh.glass.material.envMap = scene.environment;
    hero.mesh.glass.material.envMapIntensity = scene.environmentIntensity;
    hero.setFire(own.fire, group.matrixWorld, camera);
    flashes(own.flashes, parts, fx.aero, null, clock);
    hero.setFlashes(own.flashes, group.matrixWorld, camera);
    const far = Math.max(1, camera.position.distanceTo(eye.setFromMatrixPosition(group.matrixWorld)));
    const px = height / (2 * Math.tan((camera.fov * Math.PI) / 360) * far);
    hero.level = px * Math.max(1, hero.asset.model.lengthM / 20) > (hero.level ? 75 : 60) ? 0 : 1;
    // In a game he draws his way into the air, like at a show: a line to follow round the corner one has just lost him behind.
    this.air.smoke.on = this.games.playing;
    ropes.begin(m.t);
    eye.copy(camera.position).add(origin.anchor);
    ropes.near(eye.x, eye.z);
    fx.update({ s: m, runtime: this.air, matrix: group.matrix, gain, night });
    own.fire = fx.lit;
    fx.objects.forEach((o, i) => { this.shows[i] = o.visible; o.visible = false; });
    updateWorldLight(ropes.u, sky, gain);
    ropes.end(0.5 * height * camera.projectionMatrix.elements[5]);
  }
  /** Where he is at the time t, true metres from us, or null: for the cameras of a film (flight/camera/both.js). m: we ourselves at that time; filmed: from the recording. */
  placeAt(t, m, filmed, into) {
    if (!filmed) return this.there && this.man.lead !== this.goes ? into.copy(this.man.rel) : null;
    const his = (this.probe ??= createFlightState());
    return this.film.read(t, his) ? into.set((his.pos.x - m.pos.x) / m.k, his.pos.y - m.pos.y, (his.pos.z - m.pos.z) / m.k) : null;
  }
  /** His position lamps, among those of everybody (effects/mounts.jsx). */
  lamps(lights, anchor) { if (this.group.visible) playerLamps(lights, this.state, this.parts, aeroOf(this.mate), null, anchor); }
  /** His sentence, or how the game stands (screens' HudRig.jsx). */
  words(h, v, scale, seated) {
    const { line } = this;
    const age = line ? performance.now() - line.at : Infinity;
    if (line && age > line.ttlMs) this.line = null;
    drawWing(h, v, this.line && { text: line.text, key: line.key, alpha: Math.min(1, age / 180, (line.ttlMs - age) / 400) }, this.games, scale, seated);
  }
  /** Everybody one can hear, and him (flight/service.js). */
  heard(items) {
    const { heardAll: all } = this;
    all.length = 0;
    if (items) for (const t of items) all.push(t);
    if (this.track.opacity) all.push(this.track);
    return all;
  }
  dispose() {
    this.group.removeFromParent();
    if (this.mover != null) freeMover(this.mover);
    this.fx.dispose();
    this.ropes.dispose();
  }
}
