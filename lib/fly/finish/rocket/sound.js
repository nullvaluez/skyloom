/**
 * The roar: made here, nothing recorded. It is heard as late as it is far, so far away the light comes first and silence with it;
 * near by it is not a tone but a tearing, hundreds of small hard blows a second, and under it something one feels.
 */
const SPEED = 340, LONG = 7; // m/s; seconds of a loop
/** Two loops in slices: the deep body of the noise, and the crackle: blows with a hard front and a soft tail, few of them very strong. */
export function* loops(rate) {
  const n = Math.round(LONG * rate), out = { body: [new Float32Array(n), new Float32Array(n)], tear: [new Float32Array(n), new Float32Array(n)] }; let s = 11; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let c = 0; c < 2; c++) {
    const b = out.body[c]; let a1 = 0, a2 = 0, h = 0, m = 0; const k1 = 1 - Math.exp((-2 * Math.PI * 95) / rate), k2 = 1 - Math.exp((-2 * Math.PI * 60) / rate), kh = 1 - Math.exp((-2 * Math.PI * 24) / rate), km = 1 - Math.exp((-2 * Math.PI * 620) / rate), over = Math.round(0.4 * rate);
    const put = (i, v) => { if (i < n) b[i] += i < over ? v * (i / over) : v; else b[i - n] += v * (1 - (i - n) / over); }; // the end runs into the beginning
    for (let i = 0; i < n + over; i++) { const w = r() * 2 - 1, slow = 0.78 + 0.22 * Math.sin(i / rate * 5.3 + c) * Math.sin(i / rate * 1.7 + 2 * c); a1 += k1 * (w - a1); a2 += k2 * (a1 - a2); h += kh * (a2 - h); m += km * (w - m); put(i, (a2 - h) * 9.5 * slow + m * 0.34 * slow); if (i % 8192 === 8191) yield out; }
    const t = out.tear[c]; let next = 0;
    while (next < n) { // rate and strength wander: that is what makes it crackle and not hiss
      const at = Math.floor(next), wild = 0.5 + 0.5 * Math.sin((at / rate) * 8.1 + c * 1.3) * Math.sin((at / rate) * 3.7), a = Math.min(1, 0.045 / Math.max(0.02, r()) ** 0.62) * (0.45 + 0.75 * wild), tail = rate * (0.0011 + 0.0034 * r()), len = Math.min(n, Math.floor(tail * 6));
      for (let j = 0; j < len; j++) { const e = Math.exp(-j / tail); t[(at + j) % n] += a * (j < 3 ? (j + 1) / 3 : e * (1 - 1.35 * (j / tail) * e)); }
      next += (rate / 330) * -Math.log(Math.max(1e-6, r())); if (r() < 0.02) yield out;
    }
  }
  return out;
}
export class RocketSound {
  constructor(audio) { this.audio = audio; this.work = loops(audio.ctx.sampleRate); this.sources = null; this.q = {}; this.level = 0; this.booms = new Set(); }
  build(made) {
    const { ctx } = this.audio, bus = (this.bus = ctx.createDynamicsCompressor()); bus.threshold.value = -14; bus.ratio.value = 5; bus.attack.value = 0.004; bus.release.value = 0.22; bus.connect(this.audio.outside ?? this.audio.effects ?? ctx.destination);
    const pan = (this.pan = ctx.createStereoPanner()); pan.connect(bus);
    this.sources = Object.fromEntries(Object.entries(made).map(([name, list]) => {
      const b = ctx.createBuffer(2, list[0].length, ctx.sampleRate); list.forEach((c, i) => b.copyToChannel(c, i)); const src = Object.assign(ctx.createBufferSource(), { buffer: b, loop: true }), low = ctx.createBiquadFilter(), gain = ctx.createGain(); low.type = 'lowpass'; low.frequency.value = 400; gain.gain.value = 0;
      src.connect(low).connect(gain).connect(pan); src.start(0, name === 'tear' ? 1.3 : 0); return [name, { src, low, gain }];
    }));
  }
  /** t: seconds since lift-off; eye: m from the pad; side(x, z): -1 left .. 1 right; path, power: of the launch at a moment. Whoever listens hears the moment the sound left. */
  update(t, eye, side, path, power) {
    if (!this.sources) { const step = this.work?.next(); if (step?.done) { this.work = null; this.build(step.value); } return; }
    let te = t, d = 0; const { q } = this; for (let i = 0; i < 5; i++) { path(Math.max(0, te), q); d = Math.hypot(q.x - eye.x, q.y - eye.y, q.z - eye.z); te = t - d / SPEED; }
    const p = te > -3.2 ? power(te) : 0, now = this.audio.ctx.currentTime, near = 1 / (1 + d / 420), vr = d > 1 ? (q.vx * (q.x - eye.x) + q.vy * (q.y - eye.y) + q.vz * (q.z - eye.z)) / d : 0, rate = Math.min(1.25, Math.max(0.62, 1 / (1 + vr / SPEED)));
    const body = 0.95 * p ** 0.8 * near ** 0.72, tear = 0.85 * p * near ** 0.95 * (0.35 + 0.65 * Math.min(1, near * 2.2)); this.level = body;
    const set = (s, g, f) => { s.gain.gain.setTargetAtTime(g, now, 0.06); s.low.frequency.setTargetAtTime(f, now, 0.1); s.src.playbackRate.setTargetAtTime(rate, now, 0.12); };
    set(this.sources.body, body, 180 + 5200 / (1 + d / 700)); set(this.sources.tear, tear, 260 + 15000 / (1 + d / 900)); this.pan.pan.setTargetAtTime(0.75 * side(q.x, q.z) * Math.min(1, d / 250), now, 0.1);
  }
  /** Two blows, a tenth of a second apart, and what rolls after them: the first stage comes down faster than its own noise. */
  boom(d, side) {
    if (!this.sources) return; const { ctx } = this.audio, t0 = ctx.currentTime + 0.02, loud = 0.95 / (1 + d / 2600);
    for (const [i, late] of [0, 0.13, 0.19].entries()) { const n = Math.round(0.9 * ctx.sampleRate), b = ctx.createBuffer(1, n, ctx.sampleRate), x = b.getChannelData(0); let l = 0; for (let j = 0; j < n; j++) { const s = j / ctx.sampleRate; l += 0.03 * (Math.random() * 2 - 1 - l); x[j] = (s < 0.075 ? 1 - s / 0.0375 : 0) * 0.8 + l * 5 * Math.exp(-s * 5) * Math.min(1, s / 0.02); }
      const s = ctx.createBufferSource(), low = ctx.createBiquadFilter(), g = ctx.createGain(), pan = ctx.createStereoPanner(); s.buffer = b; low.type = 'lowpass'; low.frequency.value = 9000 / (1 + d / 900) + 300; g.gain.value = loud * [1, 0.85, 0.35][i]; pan.pan.value = 0.6 * side; s.connect(low).connect(g).connect(pan).connect(this.bus); s.start(t0 + late); s.onended = () => pan.disconnect(); }
  }
  quiet() { if (this.sources) for (const s of Object.values(this.sources)) s.gain.gain.setTargetAtTime(0, this.audio.ctx.currentTime, 0.2); }
  dispose() { if (this.sources) { for (const s of Object.values(this.sources)) s.src.stop(); this.bus.disconnect(); } this.work = null; }
}
