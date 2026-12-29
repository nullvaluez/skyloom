import { Vector3 } from 'three';
import { FlyAudio } from '../../../audio-engine.js';
import { explorerPreferences } from '../../../explorer-preferences.mjs';
import { clamp, smooth } from '../core.js';
import { rough } from '../camera/shake.js';
import { flightSettings } from '../settings.js';
import { onSoftGround } from '../state.js';
import { Body, hearing } from './body.js';
import { EngineVoice } from './engine-voice.js';
import { FLYBY_LOOPS, Flybys } from './flybys.js';
import { Places } from './places.js';
import { SurfVoice } from '../../sea/surf-voice.js';
import { FINISH_FLIGHT_DETAIL_ON, FINISH_LANDING_ON } from '../../../finish-line.js';
import { LandingSound } from '../../landing/sound.js';
import { Score } from './score.js';
import { Vario } from './vario.js';

const URL = '/finish/flight/audio/';
const SOUND = 340; // m/s
const STEP = 0.035; // s between two sets of numbers; every glide ends when the next begins
/** Levels set by measurement (finish/flight/tools/listen), as a film would be mixed: cruise -24 LUFS, the burner -16, a run with its band -17, nothing over -1 dB; the seat 5 dB below the outside. */
const MIX = { master: 0.75, panel: 0.55, engine: 0.17, rumble: 0.5, tear: 0.5, calm: 0.3, fast: 0.85, buffet: 0.6, skin: 0.28, whoosh: 0.55, traffic: 2, roll: 0.36, skid: 0.3, groan: 0.32 };
const LOOPS = ['wind-calm', 'wind-fast', 'wind-buffet', 'cabin', 'rain', 'scrape', 'horn', 'shaker', 'rumble', 'tear'];
const GROUND_LOOPS = ['roll', 'skid', 'spray']; // fetched when the wheels come out or something is touched
const FIRST = ['audio.json', 'cues.ogg', ...LOOPS.map((name) => `loop-${name}.ogg`)]; // what every flight begins with
const PAVED = new Set(['runway', 'concrete', 'asphalt']);
/** The fighters: the jets whose exhaust ../../encounters/sound.js knows. */
export const fighter = ({ eng, nhi }) => eng === 'ab' && !!nhi;

const nose = new Vector3();
/** Does the camera fly with the aircraft? Then it hears the air it flies through; a tripod hears the day, and a jet that comes, passes and goes. */
const rides = (view) => view.id !== 'flyby' && view.id !== 'tower';

/**
 * What the flight sounds like from where the camera is. It keeps the names of FlyAudio (../../../audio-engine.js) for
 * everybody who clicks, chimes or ducks, and replaces the bed under them:
 *
 *   engine, airframe, burner blow, wheels -> two taps (delay = distance / speed of sound, air, loudness, side) -> outside
 *   the three loudest other aircraft (flybys.js), and the land below (places.js) -> outside
 *   wind at the ear, whooshes past walls, booms -> outside -> canopy (only when seated) -> effects
 *   the walls' answer (each side's own, then an echo; as loud as they stand close) -> outside
 *   the ground's answer: the same roar once more, as late as its way down and up again; close above the sea the two beat -> outside
 *   cabin air, creaks, rain, horn -> effects -> the pilot's ear, dull under load      ear, music (score.js), his own body (body.js) -> limiter -> master
 *
 * Pitch falls by itself when something passes, because the delay grows. A cut changes to the other tap in 40 ms.
 */
export class FlightAudio extends FlyAudio {
  /** sounds: decoded files another instance already holds. */
  constructor(sounds = {}) {
    super();
    this.sounds = sounds; // file -> promise
    this.recording = new EngineVoice();
    this.table = null;
    this.loops = {};
    this.fetched = {}; // name -> promise
    this.landing = FINISH_LANDING_ON ? new LandingSound(this) : null;
    this.detail = null; // ../../encounters/sound.js, once it is there; dry: the wheels stand on dry paving; jumps: this picture does not follow the last one
    this.dry = this.jumps = false;
    this.news = []; // what has happened since the last set of numbers
    this.last = { gust: 0, blown: 0, top: 0, mist: 0, cut: -1, n: 1, at: -1, creak: 0, groan: 0, passed: 0, over: 0, thrown: [0, 0], beyond: false, time: null, out: 0 };
  }

  _ensure(given) {
    if (this.ctx) return true;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC && !given) return false;
    const ctx = (this.ctx = given ?? new AC());
    const prefs = explorerPreferences();
    const gain = (value, to) => {
      const g = ctx.createGain();
      g.gain.value = value;
      g.connect(to);
      return g;
    };
    this.master = gain(this.muted ? 0 : MIX.master * prefs.master, ctx.destination);
    this.limiter = ctx.createDynamicsCompressor();
    Object.entries({ threshold: -9, knee: 8, ratio: 14, attack: 0.004, release: 0.18 }).forEach(([k, v]) => { this.limiter[k].value = v; });
    this.limiter.connect(this.master);
    this.ear = ctx.createBiquadFilter(); // the pilot's: wide open until the load drains it (body.js)
    this.ear.type = 'lowpass';
    this.ear.frequency.value = 20000;
    this.ear.Q.value = 0.4;
    this.ear.connect(this.limiter);
    this.effects = gain(prefs.effects, this.ear);
    this.music = gain(prefs.music * this.musicDuck, this.limiter);
    this.panel = gain(this.uiMuted ? 0 : MIX.panel * prefs.master * prefs.effects, ctx.destination); // interface: heard in a pause too

    this.hull = ctx.createGain(); // how much of the outside a canopy lets through
    this.canopy = ctx.createBiquadFilter();
    this.canopy.type = 'lowpass';
    this.canopy.frequency.value = 20000;
    this.canopy.Q.value = 0.5;
    this.outside = gain(1, this.canopy);
    this.canopy.connect(this.hull).connect(this.effects);
    this.inside = gain(0, this.effects);
    this.engine = ctx.createGain(); // everything that comes from the aircraft itself
    this.motor = gain(MIX.engine, this.engine);
    this.walls = gain(0, this.echo(ctx));
    this.facades = [-1, 1].map((side) => this.facade(ctx, side));
    this.below = this.ground(ctx);
    this.taps = [0, 1].map(() => {
      const delay = ctx.createDelay(4);
      const far = ctx.createBiquadFilter();
      far.type = 'lowpass';
      far.Q.value = 0.3;
      const level = ctx.createGain();
      level.gain.value = 0;
      const side = ctx.createStereoPanner();
      this.engine.connect(delay).connect(far).connect(level).connect(side).connect(this.outside);
      level.connect(this.walls);
      for (const wall of [...this.facades, this.below.level]) level.connect(wall);
      return { delay, far, level, side };
    });
    this.tap = 0;
    this.loading = this.load();
    if (FINISH_FLIGHT_DETAIL_ON) this.extra = import('../../encounters/sound.js').then(({ flightDetail }) => { if (this.ctx === ctx) this.detail = flightDetail(this); }).catch((error) => console.warn('flight detail', error));
    this._applyProfile();
    return true;
  }

  /** The first answer of a wall, 1 to the right, -1 to the left: bright, from its own side, a twentieth of a second late. Returns its level. */
  facade(ctx, side) {
    const level = ctx.createGain();
    const delay = ctx.createDelay(0.2);
    const dull = ctx.createBiquadFilter();
    const from = ctx.createStereoPanner();
    level.gain.value = 0;
    delay.delayTime.value = side < 0 ? 0.047 : 0.059;
    dull.type = 'lowpass';
    dull.frequency.value = 4600;
    from.pan.value = 0.8 * side;
    level.connect(delay).connect(dull).connect(from).connect(this.outside);
    return level;
  }
  /** What comes back from the ground or the water below: { level, delay, dull }. */
  ground(ctx) {
    const level = ctx.createGain();
    const delay = ctx.createDelay(0.6);
    const dull = ctx.createBiquadFilter();
    level.gain.value = 0;
    dull.type = 'lowpass';
    level.connect(delay).connect(dull).connect(this.outside);
    return { level, delay, dull };
  }
  /** Two walls answering each other: short, dull, and a little different left and right. */
  echo(ctx) {
    const input = ctx.createGain();
    const merge = ctx.createChannelMerger(2);
    [0.083, 0.117].forEach((sec, i) => {
      const delay = ctx.createDelay(0.5);
      const dull = ctx.createBiquadFilter();
      const again = ctx.createGain();
      delay.delayTime.value = sec;
      dull.type = 'lowpass';
      dull.frequency.value = 2100;
      again.gain.value = 0.46;
      input.connect(delay).connect(dull).connect(again).connect(delay);
      dull.connect(merge, 0, i);
    });
    merge.connect(this.outside);
    return input;
  }

  fetchSound(name) {
    return (this.sounds[name] ??= (async () => {
      const r = await fetch(URL + name);
      if (!r.ok) throw Error(`sound ${name}: ${r.status}`);
      return name.endsWith('.json') ? r.json() : (this.ctx ?? this.decoder).decodeAudioData(await r.arrayBuffer());
    })().catch((error) => {
      delete this.sounds[name]; // another day, another try
      throw error;
    }));
  }
  /**
   * While the title stands idle: the next of the files a flight begins with, one after the other. A browser gives sound
   * only after a gesture, and that is the click on "Fly now": seventy megabytes were decoded in the very second the
   * world began to move. An offline context needs no gesture.
   */
  prepare() {
    if (this.ctx || this.preparing || !globalThis.OfflineAudioContext) return;
    this.decoder ??= new OfflineAudioContext(2, 1, 48000);
    const name = FIRST.find((n) => !this.sounds[n]);
    const next = this.recording.prepare(this.decoder) ?? (name && this.fetchSound(name));
    if (!next) return;
    this.preparing = true;
    next.catch(() => {}).finally(() => { this.preparing = false; });
  }
  /** Fetch loops, each once, and let them run in silence: this.loops[name] = { source, level }, connected to nothing yet. */
  bring(names, start = true) {
    return Promise.all(names.map((name, i) => (this.fetched[name] ??= this.fetchSound(`loop-${name}.ogg`).then((buffer) => {
      const { ctx } = this;
      const { from, sec } = this.table.loops[name];
      const loop = (this.loops[name] = { buffer, from, sec, source: null, level: null });
      if (!start) return;
      loop.source = ctx.createBufferSource();
      Object.assign(loop.source, { buffer, loop: true, loopStart: from, loopEnd: from + sec });
      loop.level = ctx.createGain();
      loop.level.gain.value = 0;
      loop.source.connect(loop.level);
      loop.source.start(0, from + (i * 0.37) % sec);
    }))));
  }
  async load() {
    try {
      const [table, cues] = await Promise.all([this.fetchSound('audio.json'), this.fetchSound('cues.ogg')]);
      this.table = table;
      this.cues = cues;
      await this.bring(LOOPS);
      const { loops } = this;
      // The hiss of the air on the airframe belongs to the aircraft: it passes with it.
      this.skin = this.ctx.createGain();
      this.skin.gain.value = 0;
      loops['wind-fast'].source.connect(this.skin).connect(this.engine);
      for (const n of ['wind-calm', 'wind-fast', 'wind-buffet', 'rain']) loops[n].level.connect(this.outside);
      this.glass = this.ctx.createGain(); // rain on the canopy, a hand from the ear
      this.glass.gain.value = 0;
      loops.rain.source.connect(this.glass).connect(this.inside);
      for (const n of ['rumble', 'tear']) loops[n].level.connect(this.engine);
      for (const n of ['cabin', 'horn', 'shaker']) loops[n].level.connect(this.inside);
      loops.scrape.level.connect(this.effects);
      this.ready = true;
    } catch (error) {
      console.warn('flight sounds', error); // the engine and the interface still sound
    }
  }
  /** Wheels, water and other aircraft: only once they are near. */
  later(name, bring) {
    return (this.fetched[name] ??= bring().catch((error) => console.warn('flight sounds', error)));
  }
  hearWheels() {
    return this.later('ground', async () => {
      await Promise.all([this.bring(GROUND_LOOPS), this.landing?.bring()]);
      for (const n of ['roll', 'skid']) this.loops[n].level.connect(this.engine);
      this.loops.spray.level.connect(this.effects);
      this.wheels = true;
    });
  }
  hearOthers() {
    this.flybys ??= new Flybys(this.ctx, this.outside);
    return this.later('traffic', async () => {
      await this.bring(FLYBY_LOOPS, false);
      this.flybys.loops = this.loops;
    });
  }
  byTheGround(s) { return s.grounded || s.surf.gear > 0 || s.agl < 40; }
  /** The master level at full volume. */
  get loudness() { return MIX.master; }

  /** A clock that turns: a live context after the first click, or one that renders to a file. */
  get running() { return this.ctx?.state === 'running' || !!this.ctx?.startRendering; }

  /** One of the short sounds of audio.json. to: a node, by default everything the ear hears. Returns the source. */
  cue(name, { level = 1, pan = 0, rate = 1, to = this.effects, wait = 0 } = {}) {
    const at = this.table?.cues[name];
    if (!at || !this.running) return null;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    const side = this.ctx.createStereoPanner();
    source.buffer = at.buffer ?? this.cues;
    source.playbackRate.value = rate;
    gain.gain.value = level;
    side.pan.value = clamp(pan, -1, 1);
    source.connect(gain).connect(side).connect(to);
    source.onended = () => side.disconnect();
    source.start(this.ctx.currentTime + wait, at.from, at.sec);
    return source;
  }
  /** Interface sounds, for SCREENS and COCKPIT: focus confirm back toggle tab error launch contactor door shutter stamp. */
  ui(name) {
    return this.cue(name, { level: { focus: 0.1, tab: 0.16, toggle: 0.18 }[name] ?? 0.32, to: this.panel });
  }
  click() { this.ui('confirm'); }
  uiFocus() { this.ui('focus'); }
  uiConfirm() { this.ui('confirm'); }
  uiBack() { this.ui('back'); }
  uiToggle() { this.ui('toggle'); }
  uiTab() { this.ui('tab'); }
  flapTick() { this.ui('toggle'); }
  stampThunk() { this.ui('stamp'); }
  passTear() { this.ui('tab'); }
  setMuted(muted, uiMuted = muted) {
    this.muted = muted;
    this.uiMuted = uiMuted;
    if (!this.ctx) return;
    const { master, effects, music } = explorerPreferences();
    const set = (node, value, sec) => node.gain.setTargetAtTime(value, this.ctx.currentTime, sec);
    set(this.master, muted ? 0 : MIX.master * master, 0.08);
    set(this.panel, uiMuted ? 0 : MIX.panel * master * effects, 0.015);
    set(this.effects, effects, 0.08);
    set(this.music, music * this.musicDuck, this.musicDuck < 1 ? 0.6 : 0.08);
  }

  setProfile(profile, speeds) {
    this.detail?.reset();
    this.profile = { mode: 'jet', ...profile };
    this.speeds = speeds;
    this.recording.select(this.profile.recording ?? null);
  }
  _applyProfile() {}
  /** The old bed, driven by the hook's clock. hear() has taken its place. */
  update() {}
  warpSweep() {
    this.detail?.reset();
    this.cue('launch', { level: 0.5 });
    this.arrived = true;
  }
  /** Get the band ready: a film is offered, or about to begin. True once it is, and where nobody will hear it. */
  tune() {
    if (!this.running || this.muted || flightSettings().music === 'off') return true;
    this.score ??= new Score(this);
    this.score.load();
    return this.score.band.ready;
  }
  /** The camera comes down to the aircraft in `sec` seconds: the air it falls through. */
  arrivalSwell(sec) { this.cue('whoosh-3', { level: 0.4, rate: 1 / sec }); }
  /** A stroke of lightning, as runtime.sky.onLightning tells it: a crack from close by, a roll from far off, and as late as sound is. */
  thunder({ distanceM: far, bearingRad: way }, { view: { right } }) {
    if (far > 15000) return;
    const name = far < 900 ? 'thunder-1' : far < 3600 ? 'thunder-2' : 'thunder-3';
    this.cue(name, { level: 1.1 / (1 + far / 1500) ** 0.9, pan: 0.7 * (Math.sin(way) * right.x - Math.cos(way) * right.z), rate: 0.88 + 0.24 * Math.random(), wait: far / SOUND, to: this.outside });
  }
  crashThud(wet) { this.cue(wet ? 'splash' : 'impact', { level: 0.9 }); }

  /**
   * One frame. s: runtime.flightState with this frame's camera in it (view.eye, view.pan), around: surroundings.js,
   * dt: real seconds, live: somebody is flying (not the title, not the hangar). others: runtime.traffic.items, run:
   * runtime.run, marks: what the recording knows, while a replay shows it, clock: the time they stand on, if it is not
   * that of the flight, sun: its height, -1 to 1, place: what lies round here (../place-ear.js), foot: runtime.foot, wet: 0..1, the ground.
   */
  hear(s, flight, around, dt, live = true, { others = null, run = null, marks = null, clock = null, sun = null, place = null, landing = null, foot = null, wet = 0 } = {}) {
    const { ctx, last, loops } = this;
    if (!this.running || this.muted) return;
    if (!this.recording.voice) this.recording.load(ctx, this.motor);
    const { view } = s;
    const cut = view.cut !== last.cut;
    this.jumps = last.time !== null && Math.abs(s.t - last.time - s.dt) > 0.25; // a seek, a reel's cut, a replay that opens or closes
    last.time = s.t;
    this.dry = PAVED.has(s.surface) && wet < 0.15 && s.rain < 0.05;
    if (this.jumps) this.detail?.cut();
    for (const e of s.events) this.happen(e, s);
    this.news.push(...s.events);
    if (live) this.landing?.each(s, landing, s.mode === 'replay' ? s.dt : dt, flight.dynamics.F);
    if (!cut && ctx.currentTime - last.at < STEP - 0.004) return;
    this.outside.gain.setTargetAtTime(live ? 1 : 0, ctx.currentTime, 0.15); // the title and the hangar have their own quiet
    this.inside.gain.setTargetAtTime(live && s.view.inside ? 1 : 0, ctx.currentTime, 0.05);
    const news = this.news.splice(0);
    if (!live) {
      this.detail?.reset();
      return void this.flybys?.quiet();
    }
    const step = clamp(ctx.currentTime - last.at, 0, 0.2); // s since the last time
    last.at = ctx.currentTime;
    last.cut = view.cut;
    const t = ctx.currentTime;
    const { shut = 0 } = view, inside = view.inside || shut > 0.02; // FOOT: he stands in his cabin, its door still shut so far
    const glide = (p, v, sec = 0.06) => p.setTargetAtTime(v, t, sec);

    // ---- the aircraft, from where the camera stands ----
    const far = inside ? 5 : Math.max(8, view.eye.length());
    const ahead = inside ? 0.2 : nose.set(0, 0, -1).applyQuaternion(s.q).dot(view.eye) / Math.max(1, view.eye.length());
    const pace = s.mode === 'replay' ? clamp(s.dt / Math.max(1e-3, dt), 0, 1) : 1;
    const strain = smooth(1.7, 9, s.n);
    // What the air does to the aircraft one hears before one sees it: the wind on it swells and falls, and whoever holds the speed is never quite done with the lever.
    last.blown += step * pace;
    const { lively, load: tossed } = s.ride;
    last.gust *= Math.exp((-step * pace) / 1.1);
    const swells = Math.min(1, lively) * rough(0.42 * last.blown, 71);
    const flutters = Math.min(1, lively) * rough(1.7 * last.blown, 72);
    const hunts = 0.035 * Math.min(1, lively) * rough(0.2 * last.blown, 73) - 0.05 * tossed;
    const { F } = flight.dynamics;
    const jet = fighter(F) && !foot?.on;
    const lent = (jet && !view.inside && this.detail?.leaves('exhaust', s.reheat)) || 1; // it makes room for the layer over it; in the seat there is none
    this.recording.play(ctx, { lent, power: flight.enginePower ?? 0.5, spool: clamp((flight.engineSpool ?? 0.5) + hunts, 0, 1.02), reheat: s.reheat, strain, ahead, pace });
    const riding = rides(view);
    // Faster than its own sound: a tripod hears nothing until the cone has passed, and then everything at once.
    const cone = s.mach > 1 && !riding && view.eye.dot(s.vel) > -Math.cos(Math.asin(1 / s.mach)) * far * s.tas;
    if (!cut && last.beyond && !cone && s.mach > 1) this.cue('boom', { level: 1, pan: view.pan });
    last.beyond = cone;
    this.score ??= new Score(this);
    this.score.update(s, news, { run, marks, clock, pace, sun, arrived: this.arrived });
    this.arrived = false;
    const room = this.score.playing ? 0.8 : 1; // the band needs some
    glide(this.motor.gain, MIX.engine * room * (this.landing?.hush ?? 1), 0.4);
    // Thin air carries less: two decibels at 14,000 feet, five where the airliners fly.
    const thin = Math.min(1, s.rho / 1.225) ** (inside ? 0.25 : 0.45);
    const quiet = thin * (s.mode === 'rewind' ? 0.12 : s.mode === 'replay' && pace === 0 ? 0 : 1);
    const passes = 2.2 + 2.4 * Math.max(s.reheat, smooth(0.45, 0.95, flight.engineSpool ?? 0.5)); // louder for a tripod than for a camera that flies along; an aircraft that lands does not roar
    const level = quiet * (cone ? 0 : Math.min(1.15, (34 / far) ** 0.8) * (riding ? 1 : passes)) * (inside ? (this.recording.profile?.cabin ?? 0.54) * (1 + 0.9 * s.reheat) : 1); // a burner comes through the seat
    if (cut) this.tap = 1 - this.tap;
    this.taps.forEach((tap, i) => {
      const on = i === this.tap;
      if (!on) {
        if (cut) tap.level.gain.setTargetAtTime(0, t, 0.014);
        return;
      }
      const delay = Math.min(3.9, far / SOUND);
      const d = tap.delay.delayTime;
      if (cut) {
        d.cancelScheduledValues(t);
        d.setValueAtTime(delay, t);
      } else d.linearRampToValueAtTime(delay, t + STEP);
      glide(tap.level.gain, level, cut ? 0.014 : 0.04);
      glide(tap.far.frequency, clamp(21000 / (1 + far / 150) ** 0.95, 900, 20000), cut ? 0.005 : 0.05);
      glide(tap.side.pan, inside ? 0 : clamp(0.85 * view.pan, -1, 1), cut ? 0.005 : 0.05);
    });
    const close = around.near < 160 ? smooth(150, 25, around.near) : 0;
    glide(this.walls.gain, inside ? 0.05 * close : 0.5 * close + 0.12 * s.low, 0.12);
    // No two houses stand equally far back: what they throw at the ear beats with the speed one passes them at.
    last.passed += (s.tas * step) / 24;
    const beats = close * (0.7 + 0.6 * rough(last.passed, 51));
    this.facades.forEach((wall, i) => {
      const at = beats * ((i ? 1 : -1) * around.nearSide > 0 ? 1 : 0.35);
      glide(wall.gain, at * (inside ? 0.1 : 0.75), at > last.thrown[i] ? 0.025 : 0.1);
      last.thrown[i] = at;
    });

    // The ground throws it back as well, the sooner the lower one flies.
    const { below } = this;
    const breath = this.landing?.breath ?? 1; // held in the flare: the ground and the roofs have nothing to say then (../../landing/sound.js)
    const over = Math.max(1, s.agl + (inside ? 0 : view.eye.y));
    const late = Math.min(0.59, (Math.hypot(2 * over, far) - far) / SOUND);
    if (cut) below.delay.delayTime.setValueAtTime(late, t);
    else below.delay.delayTime.linearRampToValueAtTime(late, t + STEP);
    glide(below.dull.frequency, s.overWater ? 3200 : 1300, 0.3);
    glide(below.level.gain, riding && !s.grounded ? (inside ? 0.12 : 0.7) * smooth(110, 12, over) * breath : 0, 0.08);

    // ---- glass ----
    // Drops in the air swallow the high notes: in a cloud, and for the moment a shred of one takes to go by, the world is behind wool.
    last.mist += (s.cloud - last.mist) * (1 - Math.exp(-step * 9));
    const wall = view.inside ? 1 : shut;
    glide(this.canopy.frequency, (inside ? (1150 + 700 * smooth(100, 380, s.eas)) ** wall * 20000 ** (1 - wall) : 20000) * (inside ? 1 - 0.35 * last.mist : 0.16 ** last.mist), 0.05);
    glide(this.hull.gain, inside ? 1 - 0.4 * wall : 1, 0.05);
    if (!this.ready) return;

    // ---- what the recordings leave out: the weight under the roar, and the tearing of a burner, loudest a little off the tail ----
    const { eng } = F;
    const lobe = 0.6 + 0.55 * Math.exp(-(((Math.acos(clamp(-ahead, -1, 1)) - 0.61) / 0.6) ** 2));
    const spool = flight.engineSpool ?? 0.5;
    const works = eng === 'none' ? 0 : eng === 'prop' ? 0.22 * spool : 0.12 + 0.42 * spool ** 2;
    const touch = news.find((e) => e.type === 'touch');
    const grinds = touch && touch.kind !== 'water' && touch.kind !== 'tree' ? 0.4 + touch.force : 0; // metal on stone: one feels it more than one hears it
    const race = s.race * flightSettings().strain * (riding ? 1 : 0); // the weight of the air between him and the ground
    glide(loops.rumble.level.gain, MIX.rumble * (lobe * room ** 2 * (works + 0.9 * s.reheat) + grinds + 0.4 * race) * pace, grinds ? 0.02 : 0.12);
    glide(loops.tear.level.gain, MIX.tear * lent * lobe * s.reheat * pace, 0.08);
    glide(loops.tear.source.playbackRate, (0.94 + 0.12 * strain) * Math.max(0.4, pace), 0.12);

    // ---- the air ----
    const fast = clamp(s.eas / flight.dynamics.F.ne, 0, 1.15);
    const ground = s.grounded ? 0.25 : 1;
    const push = 0.4 * strain + 0.25 * s.low + 0.45 * race + 0.3 * s.surf.brake;
    // Above the clouds there is nothing left to push at the aircraft, and the wind falls to a whisper.
    last.top += (smooth(0.2, 0.04, lively) * smooth(700, 2600, s.agl) - last.top) * (1 - Math.exp(-step / 3));
    // FOOT: whoever has left his aircraft does not hear the wind that blows round it; in its door he still does.
    if (this.detail?.on('foot')) last.out += ((s.mode === 'away' && foot?.on && foot.mode !== 'sill' ? 1 : 0) - last.out) * (1 - Math.exp(-1.4 * step));
    const ear = quiet * (riding ? 1 : 0.1) * (1 - 0.32 * last.top) * (1 - last.out);
    const dirt = this.landing?.dirt ?? 0; // wheels and flaps out: from a hiss to a rumble (../../landing/sound.js)
    // It comes round the nose from the side and from below: louder and rougher with every degree the aircraft does not fly straight through it.
    const askew = smooth(0.015, 0.16, Math.abs(s.beta) + 0.55 * Math.max(0, s.alpha - 0.05) + 0.25 * Math.abs(s.ride.roll));
    const lives = 1 + 0.5 * swells + 0.16 * flutters + 0.65 * last.gust + 0.7 * Math.abs(tossed) + 0.3 * askew;
    last.over += (s.tas * step) / 38;
    const skim = s.grounded ? 0 : smooth(75, 12, s.agl) * fast * (s.overWater ? 0.35 : 1 + 0.55 * rough(last.over, 61)); // roofs and trees chop the air that comes back from the ground, no two of them alike
    glide(loops['wind-calm'].level.gain, ear * MIX.calm * (riding ? smooth(8, 60, s.tas) * (1 - 0.6 * fast) * (1 + 0.35 * swells) : 3));
    glide(loops['wind-fast'].level.gain, ear * MIX.fast * fast ** 1.5 * (1 + push) * lives * (1 - 0.3 * last.mist) * ground * (1 - 0.4 * dirt) * (0.4 + 0.6 * breath), 0.09);
    glide(loops['wind-buffet'].level.gain, ear * MIX.buffet * (s.buffet + 0.35 * s.transonic + 0.3 * s.turb + 0.24 * Math.min(1, lively) * (0.75 + 0.6 * flutters) + 0.9 * Math.abs(tossed) + 0.25 * askew * fast + 0.9 * smooth(4, 22, s.wake) + 0.45 * strain ** 2 + 0.4 * s.surf.brake * fast + 0.2 * fast ** 3 + 0.8 * skim + 0.9 * beats * fast) * ground * breath, 0.05);
    glide(loops['wind-fast'].source.playbackRate, (0.72 + 0.55 * fast + 0.16 * strain + 0.035 * swells + 0.03 * askew - 0.09 * dirt) * Math.max(0.4, pace), 0.12);
    glide(loops['wind-buffet'].source.playbackRate, 0.85 + 0.4 * fast + 0.5 * skim, 0.2);
    glide(this.skin.gain, MIX.skin * fast ** 2 * (1 + push), 0.08);
    glide(loops.rain.level.gain, 0.16 * s.rain, 0.3);
    glide(this.glass.gain, 0.3 * s.drops, 0.12);

    // ---- the cabin ----
    glide(loops.cabin.level.gain, inside ? 0.09 * ((jet && this.detail?.leaves('cabin')) || 1) : 0, 0.1);
    const horn = inside && !s.grounded ? smooth(0.72, 0.9, s.alpha / s.alphaMax) : 0;
    const heavy = (this.heavy = flight.dynamics.F.m > 12000 && flight.dynamics.F.nmax < 5);
    glide(loops.horn.level.gain, !heavy && flight.dynamics.F.eng === 'prop' ? 0.3 * horn : 0, 0.03);
    glide(loops.shaker.level.gain, heavy ? 0.7 * horn : 0, 0.03);
    const jerk = Math.abs(s.n - last.n) / Math.max(STEP, step);
    last.n = s.n;
    last.creak -= step;
    if (inside && last.creak <= 0 && jerk > 9 && s.n > 2.2) {
      last.creak = 0.35 + 0.9 * Math.random();
      this.cue(`creak-${1 + Math.floor(4 * Math.random())}`, { level: 0.1 + 0.16 * smooth(9, 40, jerk), pan: 1.4 * Math.random() - 0.7, rate: 0.85 + 0.3 * Math.random(), to: this.inside });
    }
    // What carries it all groans: as the load comes, and every second or two for as long as it lasts. A big aircraft lower, and earlier.
    const bent = smooth(0.5, 0.95, (s.n - 1) / (F.nmax - 1)) * (s.grounded ? 0 : pace);
    last.groan -= step;
    // The wing bites: a soft blow of air as the load comes on, not again before it has gone.
    if (!last.bitten && bent > 0.3 && riding) this.cue('whoosh-3', { level: MIX.whoosh * (0.35 + 0.65 * smooth(6, 30, jerk)), rate: F.m > 40000 ? 0.45 : 0.62, to: this.engine });
    last.bitten = bent > (last.bitten ? 0.08 : 0.3);
    if (bent > 0.05 && last.groan <= 0 && riding) {
      last.groan = 1.1 + 1.6 * Math.random();
      this.cue(`groan-${1 + Math.floor(4 * Math.random())}`, { level: (inside ? MIX.groan : 0.8 * MIX.groan) * (0.35 + 0.65 * bent), pan: 0.8 * Math.random() - 0.4, rate: (F.m > 40000 ? 0.62 : F.m < 6000 ? 1.3 : 0.92) + 0.16 * Math.random(), to: inside ? this.inside : this.engine });
    }
    this.body ??= new Body(this);
    // A film is seen by somebody else: there he is only heard from his own seat.
    const near = quiet < thin || s.grounded ? 0 : inside ? 1 : riding && s.mode !== 'replay' ? Body.outside : 0;
    const felt = flightSettings().strain;
    const dull = felt * this.body.update(s, F, step, felt && near, felt * this.effects.gain.value, glide);
    glide(this.ear.frequency, hearing(dull), 0.2);
    this.touching(s, touch, glide, quiet);
    this.landing?.hear(s, landing, { F, glide, step, quiet, spool });
    if (this.detail) {
      if (jet) this.detail.prepare('jet');
      if (foot?.on) this.detail.prepare('foot'); // he stands in the door
      const runs = cut && pace === 0 ? 1 : pace; // the cut of a film stands still for one picture (replay.js): that is no pause
      this.detail.update({ s, flight, foot, jet, dry: this.dry && !!this.landing, v: Math.hypot(s.vel.x, s.vel.z), quiet: quiet === 0 && !runs, pace: runs, aft: lobe * room * runs * (this.landing?.hush ?? 1) });
    }
    if (flight.dynamics.F.eng === 'none') {
      this.vario ??= new Vario(ctx, this.effects);
      // Height and speed together: a pull that only trades one for the other is no climb.
      this.vario.update(s.grounded || quiet < thin ? 0 : s.vel.y + s.tas * s.ax, inside ? 0.11 : 0.05);
    }
    if (place) {
      const land = { high: s.agl + (inside ? 0 : view.eye.y), step, quiet: s.mode === 'rewind' || pace === 0 ? 0 : 1, glide };
      // SEA: where the swell is known its breakers are heard one by one, and the bed of surf that knows none of them stands back.
      place.breakers = place.near ? (this.surf ??= new SurfVoice(this)).update(place.near, { ...land, right: view.right }) : 0;
      (this.places ??= new Places(this)).update(place, land);
    }
    this.traffic(s, others, { riding, gain: quiet * MIX.traffic * (riding ? 1 : 1.8) });
  }

  /** Wheels on the ground and whatever else scrapes along it. */
  touching(s, touch, glide, quiet) {
    const { loops } = this;
    if (this.byTheGround(s)) this.hearWheels();
    const wet = touch?.kind === 'water';
    const force = touch ? touch.force ?? 0.4 : 0;
    glide(loops.scrape.level.gain, wet ? 0 : 0.6 * force, touch ? 0.01 : 0.06);
    if (!this.wheels) return;
    // PHYSICS tells the load and the slip of every wheel; without it a grounded aircraft rolls on all of them.
    const on = s.wheels ? Math.min(1, s.wheels.reduce((sum, w) => sum + w.load, 0) / 1.5) : s.grounded ? 1 : 0;
    const speed = Math.hypot(s.vel.x, s.vel.z);
    const soft = onSoftGround(s);
    // The engine bus is quiet by itself (MIX.engine sits before it): a wheel is as loud as the machine that carries it.
    glide(loops.roll.level.gain, this.landing?.ready ? 0 : quiet * MIX.roll * on * smooth(1, 75, speed) * (soft ? 1.4 : 1), 0.05);
    glide(loops.roll.source.playbackRate, clamp(0.35 + speed / 75, 0.35, 1.7) * (soft ? 0.7 : 1), 0.08);
    // Tyres on wet paving hiss.
    glide(loops.spray.level.gain, wet ? 0.8 * force : soft ? 0 : 0.16 * quiet * on * s.rain ** 0.5 * smooth(8, 70, speed), wet ? 0.01 : 0.12);
    const skid = s.wheels ? Math.max(...s.wheels.map((w) => (w.load > 0 ? w.skid : 0))) : 0;
    glide(loops.skid.level.gain, soft ? 0 : quiet * MIX.skid * smooth(0.15, 0.7, skid) * smooth(4, 25, speed), 0.03);
    glide(loops.skid.source.playbackRate, 0.8 + 0.35 * smooth(10, 70, speed), 0.1);
  }
  /** A voice of the land, { far m, pan, level, rate, wait s } (places.js): for whoever has something that calls. */
  say(name, where) { return this.places?.say(name, where) ?? false; }
  /** Three voices for the other aircraft. */
  traffic(s, others, mix) {
    if (!others?.length) return void this.flybys?.quiet();
    this.hearOthers();
    this.flybys.update(s, others, { ...mix, cue: (name, o) => this.cue(name, { ...o, to: this.outside }) });
  }

  happen(e, s) {
    if (this.landing?.takes(e)) return;
    const seat = s.view.inside;
    if (e.type === 'burner-on') this.cue('light', { level: 0.75, to: this.engine });
    if (e.type === 'burner-off') this.cue('shut', { level: 0.5, to: this.engine });
    if (e.type === 'sonic-up' && rides(s.view)) this.cue('boom', { level: seat ? 0.55 : 0.8, to: this.outside });
    if (e.type === 'whoosh' && rides(s.view)) {
      const near = smooth(70, 12, e.distM);
      this.cue(`whoosh-${1 + Math.floor(4 * Math.random())}`, { level: MIX.whoosh * (0.25 + 0.75 * near) * smooth(40, 180, s.tas), pan: 0.8 * e.side, rate: 0.7 + s.tas / 420, to: this.outside });
    }
    if (e.type === 'touchdown' || e.type === 'bounce') {
      // Rubber that has to reach the speed of the ground in a tenth of a second, one main wheel after the other, and the struts under it.
      const hard = smooth(0.3, 3.5, Math.abs(e.sink ?? 1));
      const fast = smooth(20, 80, Math.hypot(s.vel.x, s.vel.z));
      const to = seat ? this.inside : this.engine;
      const first = e.side || (Math.random() < 0.5 ? -1 : 1);
      if (e.kind === 'water') this.cue('splash', { level: 0.5 + 0.4 * hard });
      else if (!onSoftGround({ surface: e.kind ?? s.surface })) [0, 0.06 + 0.12 * Math.random()].forEach((wait, i) => this.cue(`chirp-${1 + Math.floor(3 * Math.random())}`, { level: (seat ? 0.3 : 0.7) * (0.55 + 0.45 * hard) * fast, pan: (i ? -0.35 : 0.35) * first, rate: 0.9 + 0.25 * Math.random(), to, wait }));
      this.cue('strut', { level: 0.5 + 0.6 * hard, rate: this.heavy ? 0.7 : 1, to, wait: 0.02 });
      if (hard > 0.4) this.cue('strut', { level: hard, rate: this.heavy ? 0.45 : 0.62, to, wait: 0.05 }); // and what hangs on them
      if (hard > 0.4 && seat) this.cue('creak-3', { level: 0.5 * hard, to, wait: 0.12 });
    }
    if (e.type === 'nose-down') this.cue('strut', { level: (seat ? 0.6 : 0.3) * (0.3 + 0.7 * smooth(0.2, 2, e.sink)), rate: this.heavy ? 0.85 : 1.25, to: seat ? this.inside : this.engine });
    if (e.type === 'liftoff') this.cue('strut', { level: seat ? 0.14 : 0.07, rate: 1.3, to: seat ? this.inside : this.engine });
    if (e.type === 'trap') this.cue('trap', { level: seat ? 1 : 0.9, to: seat ? this.inside : this.engine });
    if (e.type === 'bolter') this.cue('hook', { level: seat ? 0.6 : 0.8, to: seat ? this.inside : this.engine });
    if (e.type === 'shot') this.cue('shot', { level: seat ? 1 : 0.9, to: seat ? this.inside : this.engine });
    if (e.type === 'tyre') this.cue('bang', { level: seat ? 0.6 : 0.5, to: seat ? this.inside : this.engine });
    if (e.type === 'splash') this.cue('splash', { level: 0.75 });
    if (e.type === 'scrape') this.cue('impact', { level: 0.22 + 0.3 * (e.force ?? 0.4), rate: 1.4 });
    if (e.type === 'bump' && rides(s.view)) {
      this.last.gust = Math.max(this.last.gust, 0.4 + 0.6 * e.force);
      const force = 0.3 + 0.7 * e.force;
      const heavy = this.heavy ? 0.74 : 1;
      this.cue(`bump-${1 + Math.floor(3 * Math.random())}`, { level: (seat ? 0.85 : 1) * force, rate: heavy * (0.9 + 0.2 * Math.random()), to: seat ? this.inside : this.outside });
      if (seat) this.cue(`rattle-${1 + Math.floor(2 * Math.random())}`, { level: 0.13 * force, rate: 0.85 + 0.3 * Math.random(), pan: 0.8 * Math.random() - 0.4, to: this.inside, wait: 0.03 });
    }
    if (e.type === 'answer') for (const wait of [0.3, 0.62]) this.cue('toggle', { level: 0.4, rate: 0.8, wait }); // two clicks of his microphone
    if (e.type === 'cloud-in' && rides(s.view)) this.cue('shred', { level: 0.5 * smooth(40, 200, s.tas), rate: 0.7 + s.tas / 480, to: this.outside });
    if (e.type === 'wake') this.cue('wake', { level: (seat ? 0.7 : 0.45) * (0.5 + 0.5 * (e.force ?? 0.6)), pan: 0.5 * (e.side ?? 0), to: this.outside });
    if (e.type === 'touch' && e.kind === 'tree') this.leaves(e, seat);
    if (e.type === 'gear-down' || e.type === 'gear-up') this.cue(e.type, { level: seat ? 0.3 : 0.15, to: seat ? this.inside : this.engine });
    if (e.type === 'rewind') this.cue('rewind', { level: 0.4 });
  }
  /** Branches, one after the other for as long as they are touched. */
  leaves(e, seat) {
    if (this.ctx.currentTime < (this.last.leaves ?? 0)) return;
    this.last.leaves = this.ctx.currentTime + 0.11;
    this.cue('leaves', { level: (seat ? 0.34 : 0.22) * (0.4 + (e.force ?? 0.4)), pan: e.part === 'left' ? -0.6 : e.part === 'right' ? 0.6 : 0, rate: 0.8 + 0.5 * Math.random() });
  }
  dispose() {
    this.detail?.dispose();
    this.detail = null;
    super.dispose();
  }
}
