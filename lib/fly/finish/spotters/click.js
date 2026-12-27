/**
 * What one hears of it: the shutters of the hill as one flies by, thin and far through the noise, and the sheet that is
 * handed over. Both are made here, no recordings. ctx: the game's own audio context; without one there is silence.
 */
function noise(ctx, sec) {
  const b = ctx.createBuffer(1, Math.max(1, Math.round(sec * ctx.sampleRate)), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function tick(ctx, to, at, freq, sec, gain) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise(ctx, sec * 4); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 2.4;
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.0008); g.gain.exponentialRampToValueAtTime(0.0001, at + sec);
  s.connect(f).connect(g).connect(to); s.start(at); s.stop(at + sec * 4);
}
/** A motor drive: mirror up, mirror down, eleven times a second. side: -1 left to 1 right. */
export function shutters(ctx, out, { many = 7, side = 0, loud = 1 } = {}) {
  if (!ctx || ctx.state !== 'running') return;
  const pan = ctx.createStereoPanner(); pan.pan.value = side * 0.7; pan.connect(out);
  for (let i = 0; i < many; i++) {
    const at = ctx.currentTime + 0.01 + i * 0.09 + Math.random() * 0.004;
    tick(ctx, pan, at, 3400, 0.012, 0.16 * loud); tick(ctx, pan, at + 0.034, 2300, 0.018, 0.11 * loud);
  }
  setTimeout(() => pan.disconnect(), many * 90 + 400);
}
/** A sheet of heavy paper comes across a table: a soft rush, and it lies. */
export function sheet(ctx, out) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.02, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise(ctx, 0.7); f.type = 'bandpass'; f.Q.value = 0.7; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(4200, t + 0.34); f.frequency.exponentialRampToValueAtTime(1600, t + 0.6);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.075, t + 0.22); g.gain.linearRampToValueAtTime(0.02, t + 0.46); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.66);
  s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + 0.7);
  tick(ctx, out, t + 0.5, 420, 0.05, 0.1);
}
