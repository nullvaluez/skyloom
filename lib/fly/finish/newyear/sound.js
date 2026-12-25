import { SHAPE } from './shells.js';

/**
 * What one hears of it: near by a thump in the chest, as late as it is far, farther out only its low end, and from
 * everywhere the murmur of a whole land. Made here, nothing recorded.
 */
const SPEED = 343, HEARD_M = 1500, A_SECOND = 14; // m/s; so far single ones are told apart; so many of them at most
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
  const thumps = await Promise.all([92, 74, 61].map((f) => draw(1, 1, (ctx, n) => report(ctx, ctx.destination, n, 0.004, { f, hold: 0.42 + 14 / f, level: 0.8, tear: 0.9, cut: 5200 }))));
  const crackle = await draw(1, 1.1, (ctx, n) => { for (let i = 0; i < 46; i++) report(ctx, ctx.destination, n, 0.01 + 0.95 * r() ** 0.8, { f: 900 + 1500 * r(), hold: 0.012 + 0.02 * r(), level: 0.12 + 0.2 * r(), tear: 2.2, cut: 11000 }); });
  const long = await draw(2, LONG_S + 1, (ctx, n) => {
    for (let i = 0; i < 520; i++) { const side = ctx.createStereoPanner(), near = r() ** 5; side.pan.value = 1.7 * r() - 0.85; side.connect(ctx.destination); report(ctx, side, n, LONG_S * r(), { f: 48 + 60 * r(), hold: 0.2 + 0.4 * r(), level: 0.012 + 0.09 * near, tear: 0.5 + near, cut: 240 + 900 * near }); }
  });
  const murmur = [0, 1].map((c) => { const all = long.getChannelData(c), loop = new Float32Array(LONG_S * rate); for (let i = 0; i < all.length; i++) loop[i % loop.length] += all[i]; return loop; });
  return { thumps, crackle, murmur };
}

export class NightSound {
  constructor(audio) {
    const { ctx } = (this.audio = audio);
    this.out = ctx.createGain(); this.out.connect(audio.outside ?? audio.effects ?? ctx.destination);
    this.level = ctx.createGain(); this.level.gain.value = 0; this.level.connect(this.out);
    this.room = A_SECOND; this.at = ctx.currentTime;
    made(ctx.sampleRate).then((all) => {
      if (this.gone) return;
      const b = ctx.createBuffer(2, all.murmur[0].length, ctx.sampleRate); all.murmur.forEach((c, i) => b.copyToChannel(c, i));
      this.loop = Object.assign(ctx.createBufferSource(), { buffer: b, loop: true }); this.loop.connect(this.level); this.loop.start(); this.made = all;
    }).catch(() => {});
  }
  /** A shell that breaks in so many seconds, so far away; side: -1 left, 1 right. Of many at once the nearest are heard. */
  shell(numbers, inS, far, side) {
    if (!this.made || far > HEARD_M * (1 + numbers[4] / 45) || numbers[10] === SHAPE.fountain || numbers[10] === SHAPE.comet) return;
    const { ctx } = this.audio, now = ctx.currentTime;
    this.room = Math.min(A_SECOND, this.room + (now - this.at) * A_SECOND); this.at = now;
    if (this.room < 1 || Math.random() > (420 / far) ** 2) return;
    this.room--;
    const crackles = numbers[10] === SHAPE.crackle, start = now + Math.max(0, inS) + far / SPEED, big = Math.min(1, numbers[4] / 90), level = ((0.5 + 0.9 * big) * 70) / (far + 70);
    const play = (buffer, t, gain, rate) => {
      const s = ctx.createBufferSource(), low = ctx.createBiquadFilter(), g = ctx.createGain(), pan = ctx.createStereoPanner();
      s.buffer = buffer; s.playbackRate.value = rate; low.type = 'lowpass'; low.frequency.value = 15000 / (1 + far / 130); g.gain.value = gain; pan.pan.value = 0.8 * side;
      s.connect(low).connect(g).connect(pan).connect(this.out); s.start(t); s.onended = () => pan.disconnect();
    };
    play(this.made.thumps[big > 0.6 ? 2 : big > 0.3 ? 1 : 0], start, level, 0.9 + 0.25 * Math.random());
    if (crackles) play(this.made.crackle, start + 0.8 * numbers[6], level * 0.7, 0.9 + 0.2 * Math.random());
  }
  /** busy: 0..1, how many fire; lived: how many live round here; high: metres over them. */
  update(busy, lived, high) { this.level.gain.setTargetAtTime((0.55 * busy * lived) / (1 + high / 900), this.audio.ctx.currentTime, 0.6); }
  dispose() { this.gone = true; this.loop?.stop(); this.out.disconnect(); }
}
