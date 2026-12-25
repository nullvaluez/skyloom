const LOOP_S = 2; // four strides of the team's harness
const TAIL_S = 0.6;
const SOUND = 343; // m/s
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** The bells of nine harnesses, computed once and off the main thread: each a few high tones that do not fit together, shaken at every stride. */
async function jingle(rate) {
  const ctx = new OfflineAudioContext(1, Math.ceil((LOOP_S + TAIL_S) * rate), rate);
  let s = 11;
  const random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const bell = (t, f, level, ring) => {
    for (const [ratio, part, hold] of [[1, 1, 1], [1.483, 0.62, 0.8], [2.09, 0.5, 0.55], [2.76, 0.3, 0.4]]) {
      if (f * ratio > rate * 0.45) continue;
      const tone = ctx.createOscillator(), gain = ctx.createGain();
      tone.frequency.value = f * ratio;
      gain.gain.setValueAtTime(level * part, t);
      gain.gain.exponentialRampToValueAtTime(1e-4, t + ring * hold);
      tone.connect(gain).connect(ctx.destination);
      tone.start(t);
      tone.stop(t + ring * hold);
    }
  };
  for (let step = 0; step < 8; step++) {
    const beat = (step * LOOP_S) / 8, strong = step % 2 === 0;
    for (let i = 0; i < (strong ? 9 : 5); i++) bell(Math.max(0, beat + 0.045 * random() + 0.004), 2300 + 2900 * random() ** 1.4, (strong ? 0.10 : 0.05) * (0.4 + 0.6 * random()), 0.16 + 0.34 * random());
  }
  const long = (await ctx.startRendering()).getChannelData(0), loop = new Float32Array(Math.round(LOOP_S * rate));
  for (let i = 0; i < long.length; i++) loop[i % loop.length] += long[i]; // what still rings at the end rings on at the beginning
  return loop;
}

/** Heard as other aircraft are (flight/audio/flybys.js): by distance, side and Doppler, through the canopy when one sits inside. */
export class SleighBells {
  constructor(audio) {
    this.audio = audio;
    const { ctx } = audio;
    this.level = ctx.createGain();
    this.level.gain.value = 0;
    this.far = ctx.createBiquadFilter();
    this.far.type = 'lowpass';
    this.side = ctx.createStereoPanner();
    this.far.connect(this.level).connect(this.side).connect(audio.outside ?? audio.effects ?? ctx.destination);
    jingle(ctx.sampleRate).then((loop) => {
      if (this.gone) return;
      const buffer = ctx.createBuffer(1, loop.length, ctx.sampleRate);
      buffer.copyToChannel(loop, 0);
      this.source = ctx.createBufferSource();
      Object.assign(this.source, { buffer, loop: true });
      this.source.connect(this.far);
      this.source.start();
    }).catch(() => {});
  }

  /** at: metres from the camera, true frame; its and one's own velocity, m/s; loud: 0..2; faint: the least that is heard of it from far away; beat: strides a second. */
  update(at, vel, own, right, { loud, faint, beat }) {
    if (!this.source) return;
    const t = this.audio.ctx.currentTime, far = Math.max(8, Math.hypot(at.x, at.y, at.z)), toward = (v) => (v.x * at.x + v.y * at.y + v.z * at.z) / far;
    this.level.gain.setTargetAtTime(Math.max(faint, loud * 1.3 * (46 / (far + 26)) ** 1.05), t, 0.12);
    this.far.frequency.setTargetAtTime(clamp(26000 / (1 + far / 420) ** 0.6, 3200, 19000), t, 0.1);
    this.side.pan.setTargetAtTime(clamp((0.85 * (at.x * right.x + at.y * right.y + at.z * right.z)) / far, -0.85, 0.85), t, 0.08);
    this.source.playbackRate.setTargetAtTime(clamp((SOUND + toward(own)) / Math.max(90, SOUND + toward(vel)), 0.6, 1.8) * clamp(beat / 2, 0.8, 1.25), t, 0.08);
  }
  quiet() { this.level.gain.setTargetAtTime(0, this.audio.ctx.currentTime, 0.4); }
  dispose() {
    this.gone = true;
    this.quiet();
    const { source, side } = this;
    source?.stop(this.audio.ctx.currentTime + 2);
    setTimeout(() => side.disconnect(), 2500);
  }
}
