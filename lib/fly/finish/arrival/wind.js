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
  constructor(Context = window.AudioContext) {
    const c = this.context = new Context(), n = c.sampleRate * 4, one = breath(n, 1), two = breath(n, 2), air = c.createBuffer(2, one.length, c.sampleRate); air.copyToChannel(one, 0); air.copyToChannel(two, 1);
    const node = (kind, set) => { const x = c[`create${kind}`](); for (const [k, v] of Object.entries(set)) x[k]?.setValueAtTime ? x[k].setValueAtTime(v, 0) : (x[k] = v); return x; };
    this.source = node('BufferSource', { buffer: air, loop: true }); this.low = node('BiquadFilter', { type: 'lowpass', frequency: 170, Q: 0.4 }); this.gain = node('Gain', { gain: 0 }); this.band = node('BiquadFilter', { type: 'bandpass', frequency: 900, Q: 5 }); this.high = node('Gain', { gain: 0 }); this.all = node('Gain', { gain: LOUD });
    this.source.connect(this.low).connect(this.gain).connect(this.all); this.source.connect(this.band).connect(this.high).connect(this.all); this.all.connect(c.destination); this.source.start();
  }
  hear(state) {
    const t = this.context.currentTime, { level, open, whistle } = windFor(state); this.gain.gain.setTargetAtTime(level, t, 0.22); this.low.frequency.setTargetAtTime(open, t, 0.22); this.high.gain.setTargetAtTime(whistle, t, 0.3); this.band.frequency.setTargetAtTime(700 + open * 0.5, t, 0.4);
  }
  /** Into the cloud: more felt than heard. */
  thump() {
    const c = this.context, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(58, t); o.frequency.exponentialRampToValueAtTime(31, t + 0.5); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.6, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75); o.connect(g).connect(this.all); o.start(t); o.stop(t + 0.8);
  }
  end() { const t = this.context.currentTime; this.all.gain.setTargetAtTime(0, t, 0.5); setTimeout(() => { this.source.stop(); this.context.close(); }, 2600); }
}
