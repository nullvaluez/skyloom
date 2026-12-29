import { clamp, smooth } from '../flight/core.js';
import { onSoftGround, rollSpeed } from '../flight/state.js';

const FROM = '../../landing/sound/'; // seen from the sounds of the flight
const LOOPS = ['rough', 'wells', 'pump', 'tyres', 'rub', 'reverse', 'flutter'];
/** Levels set by measurement (finish/landing/tools): the whole of it under the engines at cruise, only a hard touch over them. */
const MIX = { yes: 0.2, slot: 0.15, no: 0.24, good: 0.17, step: 0.13, breath: 0.16, rough: 0.16, wells: 0.2, pump: 0.1, lock: 0.21, doors: 0.2, thump: 0.36, sigh: 0.2, frame: 0.5, boards: 0.28, tyres: 0.22, joints: 0.55, rub: 0.26, groan: 0.36, reverse: 0.26, flutter: 0.3, refused: 0.3, squeak: 0.12, settle: 0.34, tink: 0.05, far: 0.1, breeze: 0.1, away: 0.26, chute: 0.5 };
/** ft -> [rate, level]: steps to a door, each a little higher; under ten feet there is only the wind. */
const STEPS = { 500: [0.8, 0.6], 100: [0.88, 0.75], 50: [0.96, 0.8], 40: [1.03, 0.86], 30: [1.1, 0.92], 20: [1.18, 1], 10: [1.27, 1] };

/**
 * What a landing sounds like. The wheels, the air and the machinery go by the flight state alone, so that a replay sounds
 * like the landing it shows; the three tones and the steps to the ground are the game's words and go by runtime.landing (L).
 * Everything that lasts is there before the wheels are, silent; what happens is one of the short sounds.
 */
export class LandingSound {
  constructor(audio) {
    Object.assign(this, { audio, told: new Map(), ready: false, hush: 1, breath: 1, dirt: 0, rest: 0, still: 0, slows: 0 });
    this.was = { on: [false, false, false], air: [9, 9, 9], gear: -1, flap: 0, moved: 0, spoiler: 0, reverse: 0, sink: 0, v: 0, rolls: 0, tink: 0, far: 0, hot: 0, squeaked: false };
  }
  /** Fetch it all, once, and let it run in silence. */
  bring() {
    return (this.fetched ??= this.load().catch((error) => console.warn('landing sounds', error)));
  }
  async load() {
    const { audio } = this;
    const { ctx } = audio;
    const [table, cues, loops] = await Promise.all(['sound.json', 'cues.ogg', 'loops.ogg'].map((n) => audio.fetchSound(FROM + n)));
    await audio.loading;
    for (const [name, at] of Object.entries(table.cues)) audio.table.cues[`landing-${name}`] = { ...at, buffer: cues };
    const level = (to, ...from) => { const g = ctx.createGain(); g.gain.value = 0; for (const [node, port] of from) node.connect(g, port ?? 0); g.connect(to); return g; };
    this.loops = Object.fromEntries(LOOPS.map((name, i) => {
      const { from, sec } = table.loops[name];
      const source = ctx.createBufferSource();
      Object.assign(source, { buffer: loops, loop: true, loopStart: from, loopEnd: from + sec });
      source.start(0, from + (i * 0.41) % sec);
      return [name, { source, level: level(audio.engine, [source]) }];
    }));
    if (audio.loops['wind-calm']) this.breeze = level(audio.outside, [audio.loops['wind-calm'].source]);
    if (ctx.audioWorklet) {
      await ctx.audioWorklet.addModule('/finish/landing/sound/wheels.js');
      const wheels = new AudioWorkletNode(ctx, 'landing-wheels', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [1, 1] });
      this.wheels = { set: Object.fromEntries([...wheels.parameters]), joints: level(audio.engine, [wheels, 0]), groan: level(audio.engine, [wheels, 1]), felt: level(audio.inside, [wheels, 0], [wheels, 1]) };
    }
    this.ready = true;
  }
  say(name, o) { return this.audio.cue(`landing-${name}`, o); }
  /** What the flight would have sounded by itself and this does better. */
  takes(e) { return this.ready && (['gear-down', 'gear-up', 'nose-down', 'liftoff'].includes(e.type) || (['touchdown', 'bounce'].includes(e.type) && !['water', 'deck'].includes(e.kind))); }

  /** Every frame: what happens. dt: s. */
  each(s, L, dt, F) {
    if (L?.strip || L?.events.length || this.audio.byTheGround(s)) {
      this.bring();
      this.audio.detail?.prepare('landing');
    }
    if (!this.ready) return;
    const { was, audio } = this;
    const seat = s.view.inside;
    const to = seat ? audio.inside : audio.engine;
    const v = rollSpeed(s);
    const heavy = F.m > 40000 ? 0.74 : F.m < 6000 ? 1.32 : 1;
    const { gear, flap, spoiler, reverse } = s.surf;
    if (L?.events.length && s.mode !== 'replay' && s.mode !== 'rewind') this.words(L, s);

    // ---- wheels, one by one, as they meet the ground ----
    for (let i = 0; i < 3; i++) {
      const w = s.wheels[i];
      if (w.on && !was.on[i] && was.air[i] > 0.25 && !['water', 'deck'].includes(s.surface)) this.touch(i, s, Math.hypot(s.vel.x, s.vel.z), heavy, seat, to); // the wheel itself still stands
      was.air[i] = w.on ? 0 : was.air[i] + dt;
      was.on[i] = w.on;
    }
    if (!s.grounded) was.sink = Math.max(0, -s.vel.y);
    // ---- off again: the brakes let go, and at the other end of the runway the legs drop to their stops and the rumble is gone ----
    const metal = seat ? 1 : 0.7;
    if (this.still > 0.8 && v > 0.45) { this.say('lock', { level: 0.45 * MIX.lock * metal, rate: 0.72 * heavy, to }); this.say('sigh', { level: 0.5 * MIX.sigh, rate: 1.3 * heavy, to }); }
    if (was.rolls > 1.5 && !s.wheels[0].on && !s.wheels[1].on && s.vel.y > 0) { was.rolls = 0; for (const [wait, pan] of [[0.02, -0.5], [0.09, 0.5]]) this.say('lock', { level: 0.5 * MIX.lock * metal, rate: 1.2 * heavy, pan, to, wait }); }
    was.rolls = s.wheels[0].on || s.wheels[1].on ? was.rolls + dt : s.vel.y > 0 ? 0 : was.rolls;

    // ---- machinery: a door, a motor for as long as something moves, and locks ----
    if (was.gear < 0) was.gear = gear;
    if (gear !== was.gear) {
      if (was.gear === 0) this.say('doors', { level: MIX.doors * metal, rate: heavy, to });
      if (was.gear === 1) this.say('lock', { level: 0.6 * MIX.lock * metal, rate: 0.86 * heavy, to });
      if (gear === 1) [[0, 1, -0.5], [0.13, 1.07, 0.5], [0.31, 1.25, 0]].forEach(([wait, rate, pan], i) => this.say('lock', { level: MIX.lock * metal * (i === 2 ? 0.6 : 1), rate: rate * heavy, pan, to, wait }));
      if (gear === 0) this.say('doors', { level: 0.7 * MIX.doors * metal, rate: 1.2 * heavy, to });
    }
    const turns = Math.abs(flap - was.flap) > 0.006 * dt * 60 * 0.2 ? 1 : 0;
    was.moved = turns ? Math.min(1, was.moved + dt) : was.moved > 0.4 ? (this.say('lock', { level: 0.22 * MIX.lock * metal, rate: 1.8 * heavy, to }), 0) : 0;
    this.motor = gear > 0 && gear < 1 ? 1 : turns ? 0.55 : reverse > 0.05 && reverse < 0.95 ? 0.7 : 0;
    if (s.grounded && spoiler > 0.25 && was.spoiler <= 0.25) this.say('boards', { level: MIX.boards * (F.m < 6000 ? 0.4 : 1), rate: heavy, to });
    if (reverse > 0.12 !== was.reverse > 0.12) this.say('lock', { level: 0.8 * MIX.lock * metal, rate: 0.62, to });
    Object.assign(was, { gear, flap, spoiler, reverse });

    // ---- the last metre: a squeak just before it stands, the rock back, and then the quiet ----
    if (s.grounded) {
      const slows = dt > 0 ? (was.v - v) / dt : 0;
      this.slows += (slows - this.slows) * Math.min(1, dt * 8);
      if (v > 6) was.squeaked = false;
      was.hot = Math.max(was.hot, Math.min(1, v / 50));
      if (!was.squeaked && v > 0.05 && v < 4 && s.surface !== 'deck' && this.slows > 0.5 && v / this.slows < 0.42) {
        was.squeaked = true;
        const hard = smooth(0.5, 3.5, this.slows);
        this.say('squeak', { level: MIX.squeak * (0.45 + 0.55 * hard) * (seat ? 0.5 : 1), rate: heavy * (0.96 + 0.08 * Math.random()), to: audio.engine });
        this.say('settle', { level: MIX.settle * (0.4 + 0.6 * hard), rate: heavy, to, wait: v / this.slows + 0.05 });
      }
    }
    this.still = s.grounded && v < 0.4 ? this.still + dt : 0;
    if (this.still > 1.6 && was.hot > 0.4 && F.eng !== 'none' && (was.tink -= dt) <= 0) { // hot metal, slower and slower
      was.tink = (0.35 + 1.3 * Math.random()) * (1 + this.still / 9);
      if (this.still < 45) this.say(`tink-${1 + Math.floor(3 * Math.random())}`, { level: MIX.tink * (0.35 + 0.65 * Math.random()) * Math.exp(-this.still / 30), pan: 1.2 * Math.random() - 0.6, rate: 0.9 + 0.2 * Math.random() });
    }
    if (this.still > 5 && !was.far && was.hot > 0.4) { was.far = 1; this.say('far-jet', { level: MIX.far, to: audio.outside }); }
    if (v > 30) was.far = 0;
    if (!s.grounded) was.hot = was.hot > 0 && was.air[0] > 5 ? 0 : was.hot;
    was.v = v;
  }

  /** Wheel i, 0 left, 1 right, 2 the third: rubber that has to run, what the leg gives, and what goes through the airframe. */
  touch(i, s, v, heavy, seat, to) {
    const { was, audio } = this;
    const hard = smooth(0.45, 3.4, was.sink);
    const pan = [-0.5, 0.5, 0][i];
    const third = i === 2;
    const fast = smooth(12, 62, v);
    // On dry paving a recorded wheel lies over them (../encounters/sound.js) and takes a part of both: not for a wheel under the tail, nor where the aircraft only stands there when its files have come.
    const own = !!audio.detail && audio.dry && !audio.jumps && s.mode !== 'rewind' && v > 8 && !(third && s.wheels[2].body.z > s.wheels[0].body.z) && audio.detail.contact({ index: i, sink: was.sink, inside: seat, rate: heavy ** 0.4, fast });
    const left = (name) => (own ? audio.detail.leaves(name) : 1);
    if (!onSoftGround(s)) audio.cue(`chirp-${1 + i}`, { level: left('chirp') * (seat ? 0.2 : 0.42) * (0.6 + 0.4 * hard) * fast * (third ? 0.5 : 1), pan, rate: (0.92 + 0.12 * Math.random()) * (third ? 1.15 : heavy ** 0.4), to });
    this.say('thump', { level: left('thump') * MIX.thump * (third ? 0.3 : 0.3 + 0.7 * hard) * (seat ? 1 : 0.8), rate: heavy * (third ? 1.5 : 1.06 - 0.12 * hard), pan: 0.5 * pan, to });
    if (third) return;
    const first = !was.on[1 - i];
    if (first) this.say('sigh', { level: MIX.sigh * (1.15 - 0.6 * hard), rate: heavy, to, wait: 0.05 });
    if (first && hard > 0.3) {
      this.say('airframe', { level: MIX.frame * hard * (seat ? 1 : 0.6), rate: heavy, to, wait: 0.015 });
      if (seat) audio.cue('creak-3', { level: 0.4 * hard, to, wait: 0.14 });
    }
  }

  /** What the game says: that it has understood, that it is right, that it will not work; the steps to the ground; and how it was. */
  words(L, s) {
    const tone = (name, o) => this.say(name, { level: MIX[name] ?? MIX.good, ...o });
    for (const e of L.events) {
      if (e.type === 'taken') { tone('yes'); this.say('breath', { level: MIX.breath, to: s.view.inside ? this.audio.inside : this.audio.engine, wait: 0.08 }); }
      if (e.type === 'slot') tone('slot');
      if (e.type === 'doubt') tone('no');
      if (e.type === 'call' && STEPS[e.ft]) this.say('step', { level: MIX.step * STEPS[e.ft][1], rate: STEPS[e.ft][0] });
      if (e.type === 'refused') this.say('refused', { level: MIX.refused });
      if (e.type === 'round') this.say('away', { level: MIX.away });
      if (e.type === 'chute') this.say('chute', { level: MIX.chute * (s.view.inside ? 0.35 : 1), to: s.view.inside ? this.audio.inside : this.audio.engine });
      if (e.type === 'chute-drop') this.say('chute-drop', { level: 0.5 * MIX.chute * (s.view.inside ? 0.3 : 1), to: this.audio.engine });
      if (e.type === 'stopped') { const how = { Smooth: 'good-1', Good: 'good-2' }[L.result?.quality]; if (how && !this.judged) tone(how, { wait: 0.75 }); }
    }
  }

  /** Every set of numbers: what lasts. quiet: as the flight sounds count it; glide(param, value, sec). */
  hear(s, L, { F, glide: move, step, quiet, spool }) {
    if (!this.ready) return;
    const { told } = this;
    const glide = (param, to, sec) => { // only what has changed: most of it is silent for minutes
      const was = told.get(param) ?? 0;
      if (to === was || Math.abs(to - was) < 0.004 * Math.abs(was)) return;
      told.set(param, to);
      move(param, to, sec);
    };
    const { loops, wheels } = this;
    const v = rollSpeed(s);
    const set = (name, value, sec) => glide(loops[name].level.gain, quiet * MIX[name] * value, sec);
    const { gear, flap, spoiler, reverse, brake } = s.surf;
    const push = Math.min(2.4, (s.eas / F.ias.slow) ** 2);
    const holds = L?.phase === 'flare' && !s.grounded ? 0.15 : 1; // a held breath, and out with it at the touch
    this.breath += (holds - this.breath) * (1 - Math.exp(-step / (holds < 1 ? 0.45 : 0.05)));
    const held = this.breath;
    const hung = F.eng === 'prop' && F.m < 6000 ? 0.35 : 1; // small wheels, always out
    const hammers = L?.gear?.warn ?? 0; // too fast for the legs that are out: one hears it before the lock takes them in
    this.dirt = s.grounded ? 0 : 0.6 * gear * hung + 0.4 * flap;
    set('rough', push * held * (0.85 * brake + (s.grounded ? 0.75 : 0.35) * spoiler + 0.4 * hammers), 0.12);
    set('wells', push * held * hung * (0.62 * gear + 0.38 * flap) * (s.grounded ? 0.45 : 1), 0.25);
    set('pump', this.motor ?? 0, this.motor ? 0.06 : 0.09);
    glide(loops.pump.source.playbackRate, (gear > 0 && gear < 1 ? 1 : 1.3) * (F.m > 40000 ? 0.84 : F.m < 6000 ? 1.5 : 1), 0.1);
    const soft = onSoftGround(s);
    const on = s.grounded ? clamp((s.wheels[0].load + s.wheels[1].load + s.wheels[2].load) / 1.5, 0, 1.3) : 0;
    const foot = s.grounded ? clamp(L && L.phase !== 'none' ? L.foot : 1.15 * -s.ax / Math.max(0.2, F.stop), 0, 1) : 0;
    const lent = (this.audio.dry && this.audio.detail?.leaves('tyres', smooth(1, 44, Math.hypot(s.vel.x, s.vel.z)))) || 1; // to the tyres of encounters/sound.js
    set('tyres', on * lent * smooth(1, 70, v) ** 0.8 * (soft ? 1.5 : 1), 0.05);
    glide(loops.tyres.source.playbackRate, clamp(0.42 + v / 95, 0.42, 1.25) * (soft ? 0.7 : 1), 0.1);
    set('rub', soft ? 0 : on * foot * smooth(1.5, 26, v), 0.08);
    glide(loops.rub.source.playbackRate, 0.6 + 0.5 * smooth(2, 60, v), 0.12);
    set('reverse', reverse * smooth(0.18, 0.7, spool) * (0.45 + 0.55 * smooth(20, 60, v)), reverse > 0.5 ? 0.35 : 0.16);
    set('flutter', (L?.chute ?? 0) ** 2 * smooth(6, 60, v) ** 0.7 * (s.view.inside ? 0.4 : 1), 0.08);
    glide(loops.flutter.source.playbackRate, clamp(v / 56, 0.24, 1.3), 0.1);
    if (wheels) {
      const { set: to } = wheels;
      const main = (s.wheels[0].load + s.wheels[1].load) / 2;
      glide(to.speed, s.grounded ? v : 0, 0.02);
      glide(to.load, clamp(main, 0, 1.4), 0.03);
      glide(to.nose, clamp(s.wheels[2].load, 0, 1.4), 0.03);
      glide(to.foot, soft ? 0 : foot, 0.06);
      to.rough.value = +soft;
      to.pitch.value = F.m > 40000 ? 0.76 : F.m < 6000 ? 1.4 : 1;
      to.base.value = clamp(0.42 * F.L, 2, 30);
      glide(wheels.joints.gain, quiet * MIX.joints, 0.05);
      glide(wheels.groan.gain, quiet * MIX.groan, 0.05);
      glide(wheels.felt.gain, s.view.inside ? quiet * 0.45 * MIX.joints : 0, 0.05);
    }
    // It stands: the engines go down to a murmur, and the place comes in.
    const rests = this.still > 0.5 && spool < 0.5 ? 1 : 0;
    this.rest += (rests - this.rest) * (1 - Math.exp(-step / (rests ? 1.8 : 0.25)));
    this.hush = (1 - 0.55 * this.rest) * (0.5 + 0.5 * held);
    if (this.breeze) glide(this.breeze.gain, quiet * MIX.breeze * this.rest, 0.3);
  }
}
