/** His voice: the key of a radio pressed twice, as pilots do who have understood and say no more. Made here, no recording. */
const CLICKS = [0, 0.21]; // s
const OPEN = 0.085; // s the key stays down
let made = null;
function make(ctx) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(rate * 0.42), rate);
  const d = buffer.getChannelData(0);
  let low = 0;
  let deep = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / rate;
    let x = 0;
    for (const at of CLICKS) {
      const u = t - at;
      if (u < 0 || u > OPEN + 0.05) continue;
      const hiss = u < OPEN ? Math.min(1, u / 0.002) : Math.exp(-(u - OPEN) / 0.007);
      x += 0.34 * hiss * (Math.random() * 2 - 1); // the empty channel
      x += 0.9 * Math.exp(-u / 0.0016) * Math.sin(2 * Math.PI * 1900 * u); // the key goes down
      if (u > OPEN) x -= 0.7 * Math.exp(-(u - OPEN) / 0.0022) * Math.sin(2 * Math.PI * 1300 * (u - OPEN)); // and up
    }
    low += (x - low) * 0.32; // a headset ends at three kilohertz
    deep += (low - deep) * 0.045; // and begins at three hundred hertz
    d[i] = low - deep;
  }
  return buffer;
}
export function clicks(audio, level = 0.5) {
  const { ctx, effects } = audio ?? {};
  if (!ctx || ctx.state !== 'running' || !effects) return;
  if (made?.sampleRate !== ctx.sampleRate) made = make(ctx);
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = made;
  gain.gain.value = level;
  source.connect(gain).connect(effects);
  source.start();
}
