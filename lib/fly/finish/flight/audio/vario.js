/** A sailplane's variometer: silent while it sinks, beeps where the air carries it up, higher and quicker the better it does. */
const FROM = 0.25; // m/s of climb that is worth a sound
const AHEAD = 0.12; // s of beeps laid out on the audio clock

export class Vario {
  constructor(ctx, to) {
    this.ctx = ctx;
    this.tone = ctx.createOscillator();
    this.tone.type = 'triangle';
    this.level = ctx.createGain();
    this.level.gain.value = 0;
    this.tone.connect(this.level).connect(to);
    this.tone.start();
    this.next = 0;
    this.climb = 0;
  }
  /** climb: m/s of energy height; level: how loud. Called some thirty times a second. */
  update(climb, level) {
    const { currentTime: t } = this.ctx;
    const { gain } = this.level;
    this.climb += 0.12 * (climb - this.climb); // the needle is a little lazy
    if (this.next < t) this.next = t;
    while (this.climb > FROM && this.next < t + AHEAD) {
      const every = 1 / Math.min(8, 1.7 + 1.1 * this.climb);
      this.tone.frequency.setValueAtTime(Math.min(1500, 480 * 2 ** (this.climb / 5)), this.next);
      gain.setTargetAtTime(level, this.next, 0.006);
      gain.setTargetAtTime(0, this.next + 0.5 * every, 0.012);
      this.next += every;
    }
  }
}
