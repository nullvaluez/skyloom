import { SHAPE } from './shells.js';

/**
 * What one hears of it: the mortar's cough, the break in the chest, as late as it is far, what rains down after it, and the
 * whole town throwing all of that back; from everywhere the murmur of a land that fires. Made here, nothing recorded.
 */
const SPEED = 343, A_SECOND = 6.5; // m/s; so many single ones are told apart in a second, more is a roar
const LONG_S = 9; // of the murmur, which begins again without a seam

const noiseOf = (ctx, seconds) => { const b = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate), d = b.getChannelData(0); let s = 7; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741824 - 1; } return b; };
/** One report into a context at t: a tone that falls from f, and the tear of air before it. */
function report(ctx, to, noise, t, { f, hold, level, tear, cut }) {
  const tone = ctx.createOscillator(), body = ctx.createGain(), hiss = ctx.createBufferSource(), low = ctx.createBiquadFilter(), edge = ctx.createGain();
  tone.frequency.setValueAtTime(f, t); tone.frequency.exponentialRampToValueAtTime(f * 0.38, t + hold);
  body.gain.setValueAtTime(level, t); body.gain.exponentialRampToValueAtTime(1e-4, t + hold); tone.connect(body).connect(to); tone.start(t); tone.stop(t + hold);
  hiss.buffer = noise; low.type = 'lowpass'; low.frequency.value = cut; edge.gain.setValueAtTime(level * tear, t); edge.gain.exponentialRampToValueAtTime(1e-4, t + hold * 0.55);
  hiss.connect(low).connect(edge).connect(to); hiss.start(t, (t * 0.37) % 0.4, hold);
}
async function made(rate) {
  const draw = (channels, seconds, put) => { const ctx = new OfflineAudioContext(channels, Math.ceil(seconds * rate), rate); put(ctx, noiseOf(ctx, 1.2)); return ctx.startRendering(); };
  let s = 5; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // A small shell cracks, a great one has a second, deeper breath behind the crack that one feels more than hears.
  const thumps = await Promise.all([[128, 0], [104, 0.4], [88, 1]].map(([f, deep]) => draw(1, 1.6, (ctx, n) => {
    const all = ctx.createBiquadFilter(); all.type = 'highpass'; all.frequency.value = 42; all.connect(ctx.destination); // what lies lower only fills the ear
    report(ctx, all, n, 0.004, { f: f * 2.4, hold: 0.07, level: 0.55, tear: 1.9, cut: 9000 }); report(ctx, all, n, 0.007, { f, hold: 0.34 + 0.2 * deep, level: 0.7, tear: 1.1, cut: 1700 });
    if (deep) report(ctx, all, n, 0.05, { f: f * 0.75, hold: 1.25, level: 0.26 * deep, tear: 1.5, cut: 380 });
  })));
  const lift = await draw(1, 0.6, (ctx, n) => report(ctx, ctx.destination, n, 0.004, { f: 84, hold: 0.3, level: 0.6, tear: 0.7, cut: 700 }));
  const crackle = await draw(1, 1.1, (ctx, n) => { for (let i = 0; i < 46; i++) report(ctx, ctx.destination, n, 0.01 + 0.95 * r() ** 0.8, { f: 900 + 1500 * r(), hold: 0.012 + 0.02 * r(), level: 0.12 + 0.2 * r(), tear: 2.2, cut: 11000 }); });
  // Gold that falls: fine dry sparks, more and more, then fewer.
  const rain = await draw(1, 3, (ctx, n) => { for (let i = 0; i < 260; i++) { const t = 1.5 + 1.4 * (r() + r() - 1); report(ctx, ctx.destination, n, t, { f: 2400 + 2600 * r(), hold: 0.006 + 0.01 * r(), level: 0.05 + 0.1 * r() ** 3, tear: 2.4, cut: 14000 }); } });
  const long = await draw(2, LONG_S + 1, (ctx, n) => {
    for (let i = 0; i < 520; i++) { const side = ctx.createStereoPanner(), near = r() ** 5; side.pan.value = 1.7 * r() - 0.85; side.connect(ctx.destination); report(ctx, side, n, LONG_S * r(), { f: 48 + 60 * r(), hold: 0.2 + 0.4 * r(), level: 0.012 + 0.09 * near, tear: 0.5 + near, cut: 240 + 900 * near }); }
  });
  const murmur = [0, 1].map((c) => { const all = long.getChannelData(c), loop = new Float32Array(LONG_S * rate); for (let i = 0; i < all.length; i++) loop[i % loop.length] += all[i]; return loop; });
  // The answer of the town: a few hard walls, then a long roll that loses its edge.
  const answer = [0, 1].map(() => {
    const out = new Float32Array(Math.ceil(2.6 * rate)); let low = 0;
    for (let i = 0; i < out.length; i++) { const t = i / rate, k = Math.min(1, 0.02 + 0.32 * Math.exp(-t * 2.2)); low += k * ((r() * 2 - 1) - low); out[i] = low * Math.exp(-t * 1.9) * Math.min(1, Math.max(0, (t - 0.07) / 0.12)) * 0.9; }
    for (let i = 0; i < 9; i++) { const at = Math.floor((0.12 + 1.3 * r() ** 1.3) * rate), much = 1.1 * Math.exp(-at / rate * 1.6) * (r() < 0.5 ? -1 : 1); for (let j = 0; j < 60; j++) out[at + j] += much * Math.exp(-j / 14) * 0.5; }
    return out;
  });
  return { thumps, lift, crackle, rain, murmur, answer };
}

export class NightSound {
  constructor(audio) {
    const { ctx } = (this.audio = audio);
    this.out = ctx.createGain(); this.out.connect(audio.outside ?? audio.effects ?? ctx.destination);
    this.level = ctx.createGain(); this.level.gain.value = 0; this.level.connect(this.out);
    this.room = 3; this.at = ctx.currentTime;
    made(ctx.sampleRate).then((all) => {
      if (this.gone) return;
      const buffer = (list) => { const b = ctx.createBuffer(2, list[0].length, ctx.sampleRate); list.forEach((c, i) => b.copyToChannel(c, i)); return b; };
      this.loop = Object.assign(ctx.createBufferSource(), { buffer: buffer(all.murmur), loop: true }); this.loop.connect(this.level); this.loop.start();
      this.town = Object.assign(ctx.createConvolver(), { normalize: true, buffer: buffer(all.answer) }); this.wet = Object.assign(ctx.createGain()); this.wet.gain.value = 0.42; this.town.connect(this.wet).connect(this.out);
      this.made = all;
    }).catch(() => {});
  }
  /** A shell that breaks in so many seconds, so far away; side: -1 left, 1 right. Of many at once the loudest are heard. */
  shell(numbers, inS, far, side) {
    if (!this.made || numbers[10] === SHAPE.fountain || numbers[10] === SHAPE.comet || numbers[10] === SHAPE.fall) return;
    // Its powder, 1 for a tube in a garden, 15 for the greatest over a harbour; and what is left of it on the way.
    const power = Math.min(16, numbers[4] / 21), p = (power * 120) / (far + 120);
    if (p < 0.05) return;
    const { ctx } = this.audio, now = ctx.currentTime;
    this.room = Math.min(3, this.room + (now - this.at) * A_SECOND); this.at = now;
    if (this.room < 1 || Math.random() > (p / 0.22) ** 2) return;
    this.room--;
    const start = now + Math.max(0, inS) + far / SPEED, level = 0.8 * p ** 0.62, made_ = this.made;
    const play = (buffer, t, gain, rate, dry = true) => {
      const s = ctx.createBufferSource(), low = ctx.createBiquadFilter(), g = ctx.createGain(), pan = ctx.createStereoPanner();
      s.buffer = buffer; s.playbackRate.value = rate; low.type = 'lowpass'; low.frequency.value = 15000 / (1 + far / 420); g.gain.value = gain; pan.pan.value = 0.8 * side;
      s.connect(low).connect(g).connect(pan).connect(this.out); if (dry) pan.connect(this.town); s.start(t); s.onended = () => pan.disconnect();
    };
    play(made_.thumps[power > 5 ? 2 : power > 1.8 ? 1 : 0], start, level, 0.9 + 0.22 * Math.random());
    if (p > 0.3 && numbers[23] > 0 && inS > numbers[23] * 0.6) play(made_.lift, start - numbers[23], level * 0.4, 0.9 + 0.2 * Math.random(), false);
    if (numbers[10] === SHAPE.crackle) play(made_.crackle, start + 0.8 * numbers[6], level * 0.7, 0.9 + 0.2 * Math.random());
    else if (numbers[9] > 0.4 && far < 1600) play(made_.rain, start + 0.35 * numbers[6], level * 0.55, 0.85 + 0.3 * Math.random(), false);
  }
  /** busy: 0..1, how many fire; lived: how many live round here; high: metres over them. */
  update(busy, lived, high) { this.level.gain.setTargetAtTime((0.55 * busy * lived) / (1 + high / 900), this.audio.ctx.currentTime, 0.6); }
  dispose() { this.gone = true; this.loop?.stop(); this.out.disconnect(); }
}
