import { clamp } from '../core.js';
import { flightSettings } from '../settings.js';
import { Band } from './band.js';
import { Calm } from './calm.js';

/**
 * The score of a run. The pilot conducts: every ring brings the next chord and is the first beat of a bar, and the
 * tempo bends a little so that the next ring falls on a beat too. At the pace of a gold medal four beats lie between
 * two rings. The band grows with the line, holds its breath after a missed ring and lands with the last one.
 * In a replay it plays to the recorded rings.
 */
const BEAT = 0.5875; // s, at gold pace
const TEMPO = [1.25, 2.25]; // beats a second the band is willing to play
const AHEAD = 0.2; // s it plans
/** Without a tune of the place: D, B minor, G, A, and home over F sharp and E minor. [bass, three notes], MIDI. */
export const TURN = [[50, 62, 69, 74], [47, 62, 66, 78], [43, 62, 67, 79], [45, 64, 69, 76], [42, 61, 66, 78], [47, 62, 69, 74], [40, 59, 67, 76], [45, 61, 64, 73]];
const NINTHS = new Set([2, 4, 7, 9, 11]); // roots whose ninth lies in the key

const FOUR = [0, 4, 8, 12];
/** Sixteenths: which one, how loud, an octave up. */
const LONG = { 0: [1, 0] };
const PULSE = { 0: [1, 0], 3: [0.7, 0], 6: [0.8, 0], 8: [0.6, 0], 11: [0.75, 0], 14: [0.7, 1] };
const DRIVE = { 0: [1, 0], 2: [0.62, 0], 4: [0.8, 0], 6: [0.7, 1], 8: [0.9, 0], 10: [0.62, 0], 12: [0.8, 0], 14: [0.75, 1] };
const FIGURES = [
  { 0: [0, 1], 2: [2, 0.5], 3: [1, 0.7], 5: [3, 0.6], 7: [2, 0.8], 8: [4, 0.55], 10: [1, 0.75], 12: [3, 0.6], 13: [2, 0.45], 15: [4, 0.7] },
  { 0: [2, 1], 2: [4, 0.55], 3: [3, 0.7], 5: [1, 0.6], 6: [2, 0.4], 7: [3, 0.8], 9: [5, 0.55], 10: [3, 0.7], 12: [1, 0.6], 14: [2, 0.7], 15: [0, 0.5] },
];
/** What plays, by the share of the rings behind the pilot. cut, spark: the tone of the pads and of the plucks, Hz. */
const PARTS = [
  { to: 0.1, kick: [0], clap: 0, hat: 0, open: 0, shake: 0.4, bass: LONG, pluck: 0.6, lead: 0, cut: 1200, spark: 2400 },
  { to: 0.36, kick: [0, 10], clap: 0.55, hat: 0.3, open: 0, shake: 0.75, bass: PULSE, pluck: 0.8, lead: 0, cut: 2000, spark: 4200 },
  { to: 0.56, kick: FOUR, clap: 0.8, hat: 0.6, open: 0.3, shake: 0.8, bass: PULSE, pluck: 0.9, lead: 0.75, cut: 3000, spark: 6500 },
  { to: 0.68, kick: [], clap: 0, hat: 0, open: 0, shake: 0.45, bass: LONG, pluck: 0.85, lead: 1, cut: 2400, spark: 5000 },
  { to: 2, kick: FOUR, clap: 1, hat: 0.8, open: 0.75, shake: 0.8, bass: DRIVE, pluck: 1, lead: 1, cut: 5200, spark: 11000 },
];
const partAt = (share) => PARTS.find((p) => share < p.to);

/** How many beats fit between two rings: four while that is a tempo, else two, three, or pairs. */
export function beatsFor(sec) {
  if (sec < 0.9) return 1;
  if (sec < 1.45) return 2;
  if (sec < 1.9) return 3;
  return sec < 3.3 ? 4 : 2 * Math.round(Math.min(sec, 20) / (2 * BEAT));
}

/** The notes of a chord on four places near A3 to F sharp 5, moving as little as they can from the last ones. */
export function voicing(chord, last = [57, 62, 66, 71]) {
  const kinds = [...new Set(chord.map((n) => n % 12))];
  const near = (kind, to) => to + ((((kind - to) % 12) + 18) % 12) - 6;
  let best = null;
  const all = kinds.length ** last.length;
  for (let i = 0; i < all; i++) {
    const notes = last.map((to, j) => near(kinds[Math.floor(i / kinds.length ** j) % kinds.length], to));
    const far = notes.reduce((sum, n, j) => sum + Math.abs(n - last[j]) + 4 * Math.max(0, 55 - n, n - 79), 0) + 30 * (last.length - new Set(notes).size) + 40 * (kinds.length - new Set(notes.map((n) => n % 12)).size);
    if (!best || far < best.far) best = { far, notes };
  }
  return best.notes;
}
/** Every note of the chord from `low` up, for the plucks to climb on. */
function ladder(chord, low, count = 7) {
  const kinds = new Set(chord.map((n) => n % 12));
  const notes = [];
  for (let n = low; notes.length < count; n++) if (kinds.has(n % 12)) notes.push(n);
  return notes;
}

export class Score {
  constructor(audio) {
    this.audio = audio;
    this.band = null;
    this.calm = new Calm(this);
    this.playing = false;
    this.at = this.missed = 0;
  }
  load() {
    this.band ??= new Band(this.audio.ctx, this.audio.music);
    return (this.loading ??= this.band.load((name) => this.audio.fetchSound(name)).catch((error) => console.warn('score', error)));
  }

  /**
   * With every set of numbers (flight-audio.js hear). s: runtime.flightState, news: the events since the last one,
   * run: runtime.run, marks: what the recording knows, for a replay, pace: the rate of time, sun: the height of the
   * sun, arrived: the aircraft has just been set down at another place, clock: the time of a film that is not the
   * flight's own (reel.js); its marks stand on it.
   */
  update(s, news, { run, marks, pace = 1, sun = null, arrived = false, clock = null }) {
    const now = this.audio.ctx.currentTime;
    const dt = clamp(now - this.at, 0, 0.12);
    this.at = now;
    const film = s.mode === 'replay';
    const rings = film && marks ? marks.filter((e) => e.type === 'ring') : null;
    const { music } = flightSettings();
    const on = music !== 'off' && (film ? rings?.length > 1 : !!run && run.state !== 'idle');
    if (!on && this.playing) this.stop(0.5);
    if (!on && !film && music === 'always') this.calm.update(now, sun, arrived);
    else this.calm.stop(now);
    if (!on) return;
    this.load();
    if (!this.band.ready) return;
    const t = clock ?? s.t;
    const next = film ? rings.find((e) => e.t > t + 1e-3) : run.next;
    const sec = !next ? Infinity : film ? (next.t - t) / (clock == null ? Math.max(0.1, pace) : 1) : Math.hypot((next.x - s.pos.x) / s.k, next.y - s.pos.y, (next.z - s.pos.z) / s.k) / Math.max(40, s.tas);
    if (!film && run.state === 'armed' && !this.playing && sec < 14) this.begin(sec);
    const count = film ? rings.at(-1).i + 1 : run.ringCount;
    for (const e of news) {
      if (e.type === 'ring') {
        this.ring(e, count, sec);
        // GAME strikes its bells while a run is flown; in a film of it the plucks do.
        if (film) this.chord.slice(1).forEach((n, i) => this.band.hit('pluck', now + 0.01 + 0.055 * i, { bus: 'pluck', midi: n + 12, level: 0.75, pan: 0.3 * (i - 1) }));
      }
      if (e.type === 'run-finish') this.finish();
    }
    if (this.playing && this.under !== (s.mode === 'rewind')) {
      // The world runs back: the band under water until it runs on.
      this.under = !this.under;
      this.band.out.gain.setTargetAtTime(this.under ? 0.16 : 1, now, this.under ? 0.03 : 0.25);
    }
    if (!this.playing || s.dt === 0) return;
    if (!film && run.missed > this.missed) this.miss(sec);
    if (!film) this.missed = run.missed;

    const left = this.count - this.beat;
    if (left > 0.3 && sec < 30) this.tempo += (clamp(left / Math.max(0.2, sec), ...TEMPO) - this.tempo) * (1 - Math.exp(-dt / 0.35));
    this.beat += dt * this.tempo;
    for (; this.step / 4 < this.count + 6 && (this.step / 4 - this.beat) / this.tempo < AHEAD; this.step++) this.play(this.step, now + Math.max(0, (this.step / 4 - this.beat) / this.tempo));
  }

  /** Before the first ring: a chord that opens, a clock that ticks. */
  begin(sec) {
    this.start();
    this.part = { ...PARTS[0], kick: [], bass: {}, pluck: 0.35, shake: 0 };
    this.bar(sec);
    this.ticking = true;
    this.harmony(TURN[0], this.at + 0.01, 0.9);
    this.band.hit('rise', this.at + Math.max(0, sec - 2.35), { bus: 'fx', level: 0.6 });
  }
  start() {
    this.playing = true;
    this.held = [];
    this.voices = undefined;
    this.lead = null;
    this.index = -1;
    this.tempo = 1 / BEAT;
    this.under = false;
    const { gain } = this.band.out;
    gain.cancelScheduledValues(this.at);
    gain.setTargetAtTime(1, this.at, 0.02);
  }
  /** From here to the next ring. */
  bar(sec) {
    this.count = Number.isFinite(sec) ? beatsFor(sec) : 4;
    this.beat = 0;
    this.step = 1;
    if (Number.isFinite(sec)) this.tempo = clamp(this.count / Math.max(0.2, sec), ...TEMPO);
    this.band.echoes.forEach((d) => d.delayTime.setTargetAtTime(Math.min(1.1, 0.75 / this.tempo), this.at, 0.03));
  }

  ring(e, count, sec) {
    if (!this.playing) this.start();
    const { band } = this;
    band.cancel();
    this.ticking = false;
    this.index = e.i;
    const last = Math.max(1, count - 1);
    const part = partAt(e.i / last);
    const opens = part !== this.part;
    this.part = part;
    this.then = e.i + 1 < last ? partAt((e.i + 1) / last) : null; // what the next ring brings; null: it is the last
    this.bar(sec);
    const at = this.at + 0.006;
    band.out.gain.setTargetAtTime(1, at, 0.03);
    band.tone('pad', part.cut);
    band.tone('pluck', part.spark);
    this.harmony(e.chord ?? TURN[e.i % TURN.length], at);
    if (opens && e.i > 0) band.hit('crash', at, { bus: 'fx', level: part.kick.length ? 0.9 : 0.45, pan: 0.2 });
    if (e.i === 0) { band.hit('drop', at, { bus: 'bass', level: 0.8 }); band.hit('crash', at, { bus: 'fx', level: 0.6 }); }
    if (part === PARTS[3] && opens) band.hit('drop', at, { bus: 'bass', level: 0.7 });
    if (part !== this.then && (this.then === PARTS[4] || !this.then) && sec < 6) band.hit('rise', at, { bus: 'fx', level: 0.7, rate: clamp(2.35 / sec, 0.55, 1.8) });
    this.play(0, at);
  }

  /** The chord changes hands: voices that stay, stay; the others move by a step or two. */
  harmony(chord, at, attack = 0.14) {
    const { band, part } = this;
    this.chord = chord;
    this.voices = voicing(chord, this.voices);
    const root = chord[0] % 12;
    this.root = chord[0] - (chord[0] < 43 ? 0 : 12); // G1 to F sharp 2: lower, and most speakers are silent
    const wanted = [...this.voices, ...(NINTHS.has(root) ? [this.voices[2] + ((((root + 2 - this.voices[2]) % 12) + 18) % 12) - 6] : [])];
    const keep = this.held.filter((v) => wanted.includes(v.midi));
    for (const v of this.held) if (!keep.includes(v)) v.let(0.16, at);
    this.held = [...keep, ...wanted.filter((n, i) => wanted.indexOf(n) === i && !keep.some((v) => v.midi === n)).map((n, i) => band.hold('pad', n, at, { level: i === 4 ? 0.22 : 0.4, attack }))];
    this.steps = ladder(chord, 62);
    if (!part.lead) return;
    const top = chord.at(-1);
    if (this.lead?.midi !== top) {
      this.lead?.let(0.09, at);
      this.lead = band.hold('lead', top, at, { level: 0.62 * part.lead, attack: 0.12, wave: 13 });
    }
  }

  /** One sixteenth of a bar. */
  play(step, at) {
    const { band, part, count } = this;
    const k = step % 16;
    const some = (level) => level * (0.92 + 0.16 * Math.random());
    if (this.ticking) {
      if (k % 4 === 0) band.hit('tick', at, { level: some(0.3 + 0.25 * (step / 4 / Math.max(1, count))), pan: k % 8 ? 0.25 : -0.25 });
    }
    const waits = step / 4 >= count; // the ring is late: the band treads water
    const fill = !waits && !this.ticking && this.then !== part && step / 4 >= count - 1 && count > 2 && part.kick.length > 0;
    if (!waits && part.kick.includes(k)) {
      band.hit('kick', at, { level: some(k ? 0.82 : 0.95) });
      band.duck(at, part.kick.length > 2 ? 0.5 : 0.35);
    }
    if (!waits && !fill && part.clap && (k === 4 || k === 12)) band.hit('clap', at, { level: some(0.62 * part.clap) });
    if (part.hat && k % 2 === 0 && k % 4) band.hit(part.open > 0.5 ? 'open' : 'hat', at, { level: some(0.46 * (part.open > 0.5 ? part.open : part.hat)), pan: 0.15 });
    if (part.hat > 0.5 && k % 2) band.hit('hat', at, { level: some(0.22 * part.hat), pan: 0.15 });
    if (part.shake) band.hit(k % 2 ? 'shake-2' : 'shake-1', at, { level: some((k % 4 === 2 ? 0.44 : k % 2 ? 0.17 : 0.28) * part.shake), pan: -0.3 });
    if (fill) band.hit(['tom-1', 'tom-1', 'tom-2', 'tom-3'][k % 4], at, { level: some(0.7), pan: [-0.35, -0.1, 0.15, 0.35][k % 4] });
    const low = !waits && part.bass[k];
    if (low) band.hit('bass', at, { bus: 'bass', midi: this.root + 12 * low[1], level: some(0.72 * low[0]), sec: part.bass === LONG ? (0.9 * count) / this.tempo : 0.36 / this.tempo });
    const figure = FIGURES[Math.max(0, this.index) % 2][k];
    if (figure && !fill) {
      const [i, level] = figure;
      band.hit('pluck', at, { bus: 'pluck', midi: this.steps[Math.min(this.steps.length - 1, i + (part === PARTS[4] ? 1 : 0))], level: some(0.6 * level * part.pluck * (waits ? 0.5 : 1)), pan: 0.35 * (i % 2 ? 1 : -1) });
    }
  }

  /** The hole one hears: the band is gone for a beat, then comes back from below. */
  miss(sec) {
    const { band } = this;
    band.cancel();
    this.index++;
    this.bar(sec);
    const { gain } = band.out;
    gain.setTargetAtTime(0.07, this.at, 0.015);
    gain.setTargetAtTime(0.6, this.at + 0.8 / this.tempo, 0.45);
    band.tone('pad', 420, 0.05);
    band.tone('pluck', 700, 0.05);
  }
  /** Home: one blow, and the chord rings out over the closing shot. */
  finish() {
    if (!this.playing) return;
    const { band } = this;
    const at = this.at + 0.006;
    band.cancel();
    for (const [name, bus, level] of [['kick', 'drums', 1], ['drop', 'bass', 1], ['crash', 'fx', 1.1]]) band.hit(name, at, { bus, level });
    band.hit('bass', at, { bus: 'bass', midi: this.root, level: 0.8 });
    band.tone('pad', 2600, 0.1);
    band.tone('pad', 700, 3);
    this.stop(1.5, 3.2);
  }
  stop(tau, after = 0) {
    this.band.cancel();
    const at = this.at + after;
    for (const v of this.held) v.let(tau, at);
    this.lead?.let(tau, at);
    this.held = [];
    this.lead = null;
    this.playing = false;
  }
}
