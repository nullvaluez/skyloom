import { AIRFRAMES } from '../flight/airframes.js';

/**
 * What one hears in the hall: leaves of steel rolling on their rail, the contactor of the lamps, the engines coming up
 * and the shot of the catapult. Built from noise and a few tones on the flight's own effects bus, so volume and mute hold.
 */
const ENGINES = { // seconds to run up, and the whine: from, to in Hz
  ab: { sec: 2.5, from: 160, to: 1500, whine: 0.05, roar: 0.5 },
  fan: { sec: 2.6, from: 90, to: 820, whine: 0.055, roar: 0.36 },
  prop: { sec: 1.6, from: 14, to: 46, whine: 0, roar: 0.55 },
};

export class HallSound {
  constructor(runtime) { this.runtime = runtime; this.live = []; }

  /** The bus, or null while there is none (no gesture yet, sound off). */
  bus() {
    const a = this.runtime.audio;
    return a?.ctx && a.effects && !a.muted && a.ctx.state === 'running' ? { ctx: a.ctx, to: a.effects } : null;
  }

  noise(ctx) {
    if (this.buffer?.sampleRate !== ctx.sampleRate) {
      this.buffer = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate);
      const d = this.buffer.getChannelData(0);
      let low = 0;
      for (let i = 0; i < d.length; i++) { low = 0.96 * low + 0.04 * (Math.random() * 2 - 1); d[i] = 3 * low + 0.35 * (Math.random() * 2 - 1); }
    }
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = true;
    return src;
  }

  /** src -> filter -> gain -> bus; `shape(gain.gain, filter.frequency, t0)` writes the curves. Ends by itself. */
  voice(src, type, hz, q, sec, shape) {
    const b = this.bus();
    if (!b) return;
    const f = b.ctx.createBiquadFilter();
    const g = b.ctx.createGain();
    const t = b.ctx.currentTime;
    Object.assign(f, { type });
    f.frequency.value = hz;
    f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t);
    shape(g.gain, f.frequency, t);
    src.connect(f).connect(g).connect(b.to);
    src.start(t, src.buffer ? Math.random() : undefined);
    src.stop(t + sec);
    this.live.push(g);
    src.onended = () => { g.disconnect(); this.live.splice(this.live.indexOf(g), 1); };
  }

  tone(type, hz, sec, level, delay = 0) {
    const b = this.bus();
    if (!b) return;
    const o = b.ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    this.voice(o, 'lowpass', 6000, 0.3, delay + sec, (g, f, t) => {
      g.setValueAtTime(0.0001, t + delay);
      g.linearRampToValueAtTime(level, t + delay + 0.004);
      g.exponentialRampToValueAtTime(0.0001, t + delay + sec);
    });
  }

  /** The leaves roll for `sec`, over the joints of their rail, and meet the stop. */
  doors(sec) {
    const b = this.bus();
    if (!b) return;
    this.voice(this.noise(b.ctx), 'lowpass', 210, 1.2, sec + 0.25, (g, f, t) => {
      g.linearRampToValueAtTime(0.34, t + 0.16);
      f.linearRampToValueAtTime(330, t + 0.6 * sec);
      g.setValueAtTime(0.34, t + sec - 0.12);
      g.exponentialRampToValueAtTime(0.0001, t + sec + 0.2);
    });
    for (let i = 1; i < 6; i++) this.tone('triangle', 96 + 13 * (i % 3), 0.09, 0.07, (i / 6) * sec);
    [[104, 0.5, 0.2], [233, 0.42, 0.06], [391, 0.3, 0.03]].forEach(([hz, long, level]) => this.tone('triangle', hz, long, level, sec));
  }

  lamps() {
    this.tone('square', 1900, 0.018, 0.03);
    this.tone('triangle', 142, 0.09, 0.16);
  }

  /** Engines from standstill to full power. */
  start(id) {
    const b = this.bus();
    const e = ENGINES[AIRFRAMES[id]?.eng];
    if (!b || !e) return;
    const prop = e.whine === 0;
    this.voice(this.noise(b.ctx), prop ? 'lowpass' : 'bandpass', prop ? 90 : 180, 0.7, e.sec + 2.2, (g, f, t) => {
      g.exponentialRampToValueAtTime(e.roar, t + e.sec);
      f.exponentialRampToValueAtTime(prop ? 520 : 760, t + e.sec);
      g.setValueAtTime(e.roar, t + e.sec + 1.2);
      g.exponentialRampToValueAtTime(0.0001, t + e.sec + 2.1);
    });
    for (const detune of prop ? [0] : [0, 14]) {
      const o = b.ctx.createOscillator();
      o.type = prop ? 'sawtooth' : 'triangle';
      const t = b.ctx.currentTime;
      o.frequency.setValueAtTime(e.from, t);
      o.frequency.exponentialRampToValueAtTime(e.to, t + e.sec);
      o.detune.value = detune;
      this.voice(o, 'lowpass', prop ? 700 : 4200, 0.4, e.sec + 1.8, (g, f, at) => {
        g.exponentialRampToValueAtTime(prop ? 0.22 : e.whine, at + 0.7 * e.sec);
        g.setValueAtTime(prop ? 0.22 : e.whine, at + e.sec + 0.7);
        g.exponentialRampToValueAtTime(0.0001, at + e.sec + 1.7);
      });
    }
  }

  /** The catapult lets go: a blow in the floor, then the walls run past. */
  shot() {
    const b = this.bus();
    if (!b) return;
    [[52, 0.55, 0.5], [38, 0.8, 0.4]].forEach(([hz, long, level]) => this.tone('sine', hz, long, level));
    this.voice(this.noise(b.ctx), 'bandpass', 260, 0.6, 2, (g, f, t) => {
      g.linearRampToValueAtTime(0.5, t + 1.5);
      f.exponentialRampToValueAtTime(1500, t + 1.5);
      g.exponentialRampToValueAtTime(0.0001, t + 1.95);
    });
  }

  /** Let everything that sounds fade: the player left. */
  stop() {
    for (const g of this.live) {
      const t = g.context.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0.0001, t, 0.12);
    }
  }
}
