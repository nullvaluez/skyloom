/**
 * What one hears while falling to Earth: nothing in space, then wind that opens with speed and with the thickness of the air, a soft
 * thump and a hush in the cloud. Begun by the first touch or key, as browsers ask; everything is told to the audio thread ahead of
 * time, so it runs on while the page stands still.
 */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** How the wind stands for a state of the fall: level 0..1 and how far its band is open, Hz. high in metres, v in falls a second. */
export function windFor({ high = 4e6, v = 0, out = 0 }) {
  const air = clamp(1 - Math.log(Math.max(high, 1) / 7000) / Math.log(22)), rush = 0.35 + clamp(v / 0.3) * 0.65, level = air ** 1.4 * rush * (out ? Math.exp(-out * 2.2) * 0.5 + 0.12 : 1);
  return { level, open: 170 + 1500 * air * rush, whistle: level * clamp((air - 0.55) / 0.45) * 0.10 };
}
/** Two loops of air, left and right not the same: each sample leans on the last ones, so the low end carries it. */
export function breath(length, seed = 1) {
  const out = new Float32Array(length); let r = seed * 7919 + 1, a = 0, b = 0; const next = () => ((r = (r * 48271) % 2147483647) / 1073741823.5 - 1);
  for (let i = 0; i < length; i++) { const w = next(); a = 0.985 * a + 0.12 * w; b = 0.86 * b + 0.18 * w; out[i] = a * 0.7 + b * 0.55; }
  const seam = Math.min(4000, length >> 2); for (let i = 0; i < seam; i++) { const k = i / seam; out[i] = out[i] * k + out[length - seam + i] * (1 - k); } return out.subarray(0, length - seam);
}
const LOUD = 0.16;
export class Wind {
  /** On a desk of its own, or on somebody else's: then that one's context and where to go in. */
  constructor(c = new window.AudioContext(), to = null) {
    this.context = c; this.lent = !!to; const n = c.sampleRate * 4, one = breath(n, 1), two = breath(n, 2), air = c.createBuffer(2, one.length, c.sampleRate); air.copyToChannel(one, 0); air.copyToChannel(two, 1);
    const node = (kind, set) => { const x = c[`create${kind}`](); for (const [k, v] of Object.entries(set)) x[k]?.setValueAtTime ? x[k].setValueAtTime(v, 0) : (x[k] = v); return x; };
    this.source = node('BufferSource', { buffer: air, loop: true }); this.low = node('BiquadFilter', { type: 'lowpass', frequency: 170, Q: 0.4 }); this.gain = node('Gain', { gain: 0 }); this.band = node('BiquadFilter', { type: 'bandpass', frequency: 900, Q: 5 }); this.high = node('Gain', { gain: 0 }); this.all = node('Gain', { gain: LOUD });
    this.source.connect(this.low).connect(this.gain).connect(this.all); this.source.connect(this.band).connect(this.high).connect(this.all); this.all.connect(to ?? c.destination); this.source.start();
  }
  hear(state) {
    const t = this.context.currentTime, { level, open, whistle } = windFor(state); this.gain.gain.setTargetAtTime(level, t, 0.22); this.low.frequency.setTargetAtTime(open, t, 0.22); this.high.gain.setTargetAtTime(whistle, t, 0.3); this.band.frequency.setTargetAtTime(700 + open * 0.5, t, 0.4);
  }
  /** Into the cloud: more felt than heard. */
  thump(t = this.context.currentTime) {
    const c = this.context, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(58, t); o.frequency.exponentialRampToValueAtTime(31, t + 0.5); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.6, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75); o.connect(g).connect(this.all); o.start(t); o.stop(t + 0.8);
  }
  end() { const t = this.context.currentTime; this.all.gain.setTargetAtTime(0, t, 0.5); setTimeout(() => { this.source.stop(); if (this.lent) this.all.disconnect(); else this.context.close(); }, 2600); }
}

/**
 * A jump, on the flight's own desk (flight/audio): its engines and its wind go dull and quiet as the cloud closes, above the air one low note stands for as long as
 * the way takes, and with the plunge the roar comes back, a blow at the cloud, and the flight is there again. What must fall on a moment is told to the audio thread
 * as soon as the worker names it, so no hang of the page moves it.
 */
const NOTE = [[49, 0.5], [73.42, 0.3], [98.1, 0.16], [146.9, 0.05]], SPACE = 0.024; // a low G with its fifth, a little apart from pure so that it breathes; how loud
export class JumpSound {
  constructor(audio) {
    const c = this.c = audio.ctx, t = c.currentTime; this.audio = audio; this.hush = c.createGain(); this.dull = c.createBiquadFilter(); this.dull.type = 'lowpass'; this.dull.frequency.value = 20000;
    audio.effects.disconnect(audio.ear); audio.effects.connect(this.dull).connect(this.hush).connect(audio.ear);
    this.out = c.createGain(); this.out.gain.value = audio.effects.gain.value * 2.2; this.out.connect(audio.limiter); this.wind = new Wind(c, this.out);
    this.note = c.createGain(); this.note.gain.value = 0; this.note.connect(this.out); this.tones = NOTE.map(([hz, much], i) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz * (1 + 0.0013 * (i - 1.5)); g.gain.value = much; o.connect(g).connect(this.note); o.start(t); return o; });
  }
  /** Up: the flight is left below. cloud: one bursts through it, else the map was open and it is gone already. */
  leave(cloud) {
    const t = this.c.currentTime; if (cloud) { this.wind.hear({ high: 900, v: 0.3 }); this.wind.thump(); } this.dull.frequency.setTargetAtTime(240, t, cloud ? 0.12 : 0.2); this.hush.gain.setTargetAtTime(0.0001, t + (cloud ? 0.15 : 0), cloud ? 0.22 : 0.3); this.note.gain.setTargetAtTime(SPACE, t + 0.5, 0.9);
  }
  hear(state) { if (!this.falls) this.wind.hear(state); }
  /** The plunge, second by second, ahead of time: seconds from now to the cloud. */
  fall(sec) {
    if (this.falls) return; this.falls = true; const t = this.c.currentTime, w = this.wind, end = t + Math.max(0.2, sec), curve = (p, from, to, k) => { p.cancelScheduledValues(t); p.setValueAtTime(Math.max(from, 1e-4), t); for (let i = 1; i <= 8; i++) p.linearRampToValueAtTime(from + (to - from) * (i / 8) ** k, t + ((end - t) * i) / 8); };
    curve(w.gain.gain, 0.0001, 3.4, 2); curve(w.low.frequency, 170, 2100, 2); curve(w.high.gain, 0.0001, 0.12, 3); this.note.gain.setTargetAtTime(0, end - 0.9, 0.3);
    w.thump(Math.max(t, end - 0.06)); w.gain.gain.setTargetAtTime(0.3, end, 0.14); w.low.frequency.setTargetAtTime(420, end, 0.12); w.high.gain.setTargetAtTime(0, end, 0.1); // a breath of hush in the white
    this.back(end + 0.25);
  }
  /** The flight again. */
  back(at = this.c.currentTime) { this.dull.frequency.setTargetAtTime(20000, at, 0.35); this.hush.gain.setTargetAtTime(1, at, 0.3); this.wind.gain.gain.setTargetAtTime(0, at + 0.5, 0.5); }
  end() {
    if (this.over) return; this.over = true; const { audio } = this, t = this.c.currentTime; if (!this.falls) this.back(); this.note.gain.setTargetAtTime(0, t, 0.3); this.wind.end();
    setTimeout(() => { for (const o of this.tones) o.stop(); this.out.disconnect(); audio.effects.disconnect(this.dull); audio.effects.connect(audio.ear); this.hush.disconnect(); }, 3000);
  }
}
