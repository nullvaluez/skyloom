/**
 * The sound of a line. Every ring plays the next chord of the place's own tune, broken upwards, and an echo in the
 * tune's own beat carries it to the next ring: flown at gold speed it is music, and a missed ring is a hole one hears.
 * Runs on the game's own sound graph (runtime.audio), so mute, volume and pause hold for it too.
 *
 * A tune comes with its course: { beat, chords: one a ring }, a chord is a bass note and three or four above it, MIDI
 * numbers, D major like FLIGHT's score. A line laid on the spot has none and goes through DEFAULT.
 */
const HZ = (midi) => 440 * 2 ** ((midi - 69) / 12);
const DEFAULT = { beat: 2.35, chords: [[50, 62, 66, 69], [43, 62, 67, 71], [47, 62, 66, 74], [45, 64, 69, 73], [43, 62, 67, 79], [45, 64, 73, 81], [50, 69, 74, 86]] };

export function createCues(runtime) {
  let bus = null;
  function graph() {
    const audio = runtime.audio;
    const ctx = audio?.ctx;
    if (!ctx || ctx.state !== 'running') return null;
    if (bus?.ctx === ctx) return bus;
    const dry = ctx.createGain();
    dry.gain.value = 1;
    dry.connect(audio.effects);
    // Two taps a dotted eighth apart, left and right, each a little darker than the last.
    const send = ctx.createGain();
    send.gain.value = 0.5;
    const left = ctx.createDelay(2);
    const right = ctx.createDelay(2);
    const dark = ctx.createBiquadFilter();
    dark.type = 'lowpass';
    dark.frequency.value = 2600;
    const back = ctx.createGain();
    back.gain.value = 0.52;
    const pl = ctx.createStereoPanner();
    const pr = ctx.createStereoPanner();
    pl.pan.value = -0.7;
    pr.pan.value = 0.7;
    send.connect(left);
    left.connect(pl).connect(dry);
    left.connect(right);
    right.connect(pr).connect(dry);
    right.connect(dark).connect(back).connect(left);
    bus = { ctx, dry, send, left, right };
    return bus;
  }
  /** A struck bar: a sine, its softer fourth and tenth partials, a short knock. */
  function strike(b, midi, at, gain, long = 1.1, pan = 0, wet = 1) {
    const { ctx } = b;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, at);
    out.gain.linearRampToValueAtTime(gain, at + 0.004);
    out.gain.exponentialRampToValueAtTime(0.0008, at + long);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    out.connect(p);
    p.connect(b.dry);
    if (wet) p.connect(b.send);
    for (const [ratio, level, fall] of [[1, 1, 1], [3.93, 0.16, 0.3], [9.6, 0.045, 0.1]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = Math.min(15000, HZ(midi) * ratio);
      g.gain.setValueAtTime(level, at);
      g.gain.exponentialRampToValueAtTime(0.0005, at + long * fall);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + long + 0.05);
    }
  }
  function bass(b, midi, at, gain, long) {
    const { ctx } = b;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(420, at);
    f.frequency.exponentialRampToValueAtTime(120, at + long);
    o.type = 'triangle';
    o.frequency.value = HZ(midi);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, at + long);
    o.connect(f).connect(g).connect(b.dry);
    o.start(at);
    o.stop(at + long + 0.05);
  }
  const beat = (b, tune) => {
    const t = tune.beat / 8;
    b.left.delayTime.setTargetAtTime(t * 1.5, b.ctx.currentTime, 0.05);
    b.right.delayTime.setTargetAtTime(t, b.ctx.currentTime, 0.05);
  };
  const tuneOf = (course) => course.tune ?? DEFAULT;
  const chordAt = ({ chords }, i) => chords[i % chords.length];

  return {
    ring(course, i, { clean, pan = 0 }) {
      const b = graph();
      if (!b) return;
      const tune = tuneOf(course);
      const [low, ...notes] = chordAt(tune, i);
      const t = b.ctx.currentTime;
      if (i === 0) beat(b, tune);
      bass(b, low - 12, t, 0.42, tune.beat * 0.95);
      bass(b, low, t, 0.22, tune.beat * 0.6); // for speakers that have no floor
      notes.forEach((n, j) => strike(b, n, t + j * 0.055, 0.26 - 0.03 * j, 1.3, pan * 0.5 + (j - 1) * 0.22));
      if (clean) strike(b, notes.at(-1) + 12, t + notes.length * 0.055, 0.12, 0.9, pan * 0.5);
    },
    /** The hole in the tune: a dull knock, nothing else. */
    miss() {
      const b = graph();
      if (!b) return;
      strike(b, 45, b.ctx.currentTime, 0.2, 0.22, 0, 0);
      strike(b, 44, b.ctx.currentTime + 0.02, 0.16, 0.2, 0, 0);
    },
    /** Two short notes in the last second before the first ring. */
    ready(course, k) {
      const b = graph();
      if (!b) return;
      const [low] = chordAt(tuneOf(course), 0);
      strike(b, low + (k ? 19 : 12), b.ctx.currentTime, 0.12, 0.25, 0, 0);
    },
    finish(course, medal) {
      const b = graph();
      if (!b) return;
      const [low, ...notes] = tuneOf(course).chords.at(-1);
      const t = b.ctx.currentTime;
      const run = { ace: 8, gold: 6, silver: 5, bronze: 4 }[medal] ?? 2;
      const all = [...notes, ...notes.map((n) => n + 12), ...notes.map((n) => n + 24)];
      bass(b, low - 12, t, 0.6, 5);
      bass(b, low - 5, t + 0.05, 0.3, 4.5);
      for (let j = 0; j < run; j++) strike(b, all[j], t + 0.12 + j * 0.085, 0.24, 2.6, ((j % 3) - 1) * 0.5);
    },
    dispose() {
      if (bus) { bus.dry.disconnect(); bus.send.disconnect(); }
      bus = null;
    },
  };
}
