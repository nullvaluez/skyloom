/**
 * Free flight with music "Always": one quiet piece after an arrival, one at sunset, and after minutes of nothing now
 * and then another. Sixteen bars, two to a chord, played by the band of the runs without its drums.
 */
const BEAT = 0.7; // s
const FIRST = 5; // s after an arrival
const PAUSE = [150, 270]; // s of nothing between two
const AHEAD = 0.25;
/** [bass, four notes], MIDI. It opens on the fourth, so it hangs in the air instead of sitting on the ground. */
const CHORDS = [[43, 59, 62, 66, 69], [42, 57, 62, 64, 66], [40, 55, 59, 62, 66], [47, 57, 62, 64, 66], [43, 59, 62, 66, 69], [45, 59, 62, 64, 69], [38, 57, 62, 64, 66], [45, 55, 59, 62, 64]];
/** The tune: beat, beats, note. A rising fourth, a held sixth, an answer that lands. */
const TUNE = [[16, 3, 71], [19, 1, 74], [20, 4, 78], [24, 2, 76], [26, 2, 74], [28, 4, 71], [32, 3, 74], [35, 1, 76], [36, 4, 78], [40, 3, 83], [43, 1, 81], [44, 4, 76], [48, 3, 78], [51, 1, 76], [52, 4, 74], [56, 6, 76], [64, 7, 74]];
/** Eighths of a chord the plucks touch, and which of its notes. */
const TOUCH = [[0, 1], [3, 3], [5, 2], [7, 4], [10, 2], [12, 3], [15, 4]];

/** Everything that is played, in order: { beat, play(band, at) }. */
function sheet() {
  const notes = [];
  const add = (beat, play) => notes.push({ beat, play });
  CHORDS.forEach((chord, c) => {
    const at = c * 8;
    const [bass, ...tones] = chord;
    tones.forEach((n, i) => add(at, (band, t) => band.hold('pad', n, t, { level: 0.34, attack: 1.1 }).let(0.7, t + (i % 2 ? 7.6 : 7.2) * BEAT)));
    if (c) add(at, (band, t) => band.hit('bass', t, { bus: 'bass', midi: bass, level: 0.5 }));
    for (const [e, i] of TOUCH) add(at + e / 2, (band, t) => band.hit('pluck', t, { bus: 'pluck', midi: tones[i - 1] + 12, level: (c < 1 ? 0.26 : 0.36) * (0.85 + 0.3 * Math.random()), pan: i % 2 ? 0.4 : -0.4 }));
  });
  for (const n of [50, 57, 64, 66]) add(64, (band, t) => band.hold('pad', n, t, { level: 0.34, attack: 0.9 }).let(1.8, t + 5));
  for (const [beat, long, midi] of TUNE) add(beat, (band, t) => band.hold('lead', midi, t, { level: 0.42, attack: 0.2, wave: 11 }).let(0.22, t + (long - 0.15) * BEAT));
  return notes.sort((a, b) => a.beat - b.beat);
}

export class Calm {
  constructor(score) {
    this.score = score;
    this.notes = null; // the piece while it plays
    this.held = []; // its last held notes
    this.next = 0; // s, when the next one may start
    this.sun = null;
  }
  /** now: s of the sound card; sun: the height of the sun, -1 to 1. */
  update(now, sun, arrived) {
    if (arrived) this.next = Math.min(this.next || Infinity, now + FIRST);
    this.next ||= now + FIRST;
    if (sun != null) {
      if (this.sun > 0.03 && sun <= 0.03) this.next = now;
      this.sun = sun;
    }
    const { band } = this.score;
    if (!this.notes) {
      if (now < this.next) return;
      this.score.load();
      if (!band?.ready) return;
      this.notes = sheet();
      this.from = now + 0.3;
      band.tone('pad', 1700, 0.05);
      band.tone('pluck', 3600, 0.05);
      band.out.gain.setTargetAtTime(1.35, now, 0.05); // no drums to carry it over the engine
      band.echoes.forEach((d) => d.delayTime.setTargetAtTime(0.75 * BEAT, now, 0.03));
    }
    while (this.notes.length && this.from + this.notes[0].beat * BEAT < now + AHEAD) {
      const { beat, play } = this.notes.shift();
      const voice = play(this.score.band, Math.max(now, this.from + beat * BEAT));
      if (voice) this.held = [...this.held.slice(-7), voice];
    }
    if (!this.notes.length) this.rest(now);
  }
  rest(now) {
    this.notes = null;
    this.next = now + 12 + PAUSE[0] + (PAUSE[1] - PAUSE[0]) * Math.random();
  }
  /** Something with a music of its own begins, or the player wants none. */
  stop(now) {
    if (!this.notes) return;
    this.score.band.cancel();
    for (const voice of this.held) voice.let(0.3, now);
    this.rest(now);
  }
}
