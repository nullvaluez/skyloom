import { clamp, smooth } from '../core.js';

const LOAD = { least: 3.4, share: 0.42, off: 0.62, sec: 0.3 }; // g at which a pilot begins to fight it: at least, share of what the airframe gives; let go at so much of that; s it lasts, for a side-step is not worth a breath
const USED = [2, 16]; // s since the last pull: soon after it he makes less of it
const CHANGE = [2.5, 3]; // s he holds a breath before he changes it
const LEVEL = { breath: 0.3, suit: 0.28, heart: 0.5, outside: 0.9 };
const DULL = { at: 0.05, outside: 0.7 }; // share of the high notes left at the rim of a blackout; how much of it is heard from outside
const PULSE = 0.52; // s

/**
 * What a pilot hears of himself under load: the suit squeezes his legs, he takes a gulp of air, holds it against the
 * load and changes it every three seconds; the blood leaves his head, the world goes dull and his heart is all there is
 * left of it. Then the stick is let go, the suit breathes out, he breathes out, and the world opens again.
 */
export class Body {
  constructor(audio) {
    this.audio = audio;
    const { ctx, limiter } = audio;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(limiter);
    this.sigh = ctx.createGain(); // the long breath at the end is six seconds long: a new pull cuts it short, softly
    this.sigh.connect(this.out);
    this.held = this.next = this.low = this.pulse = this.turn = this.load = 0;
    this.rest = 99; // s since he let go
  }
  /** dt: s since the last call. here: how near the ear is to him, 1 in the seat, 0 on a tripod. volume: of the effects. Returns how dull the world is to him, 0..1. */
  update(s, F, dt, here, volume, glide) {
    const { audio, out, sigh } = this;
    const { currentTime: t } = audio.ctx;
    const on = Math.max(LOAD.least, LOAD.share * F.nmax);
    const effort = smooth(on, 0.95 * F.nmax, s.n);
    const fresh = 0.55 + 0.45 * smooth(...USED, this.rest);
    const breath = LEVEL.breath * (0.45 + 0.55 * effort) * (this.held ? 1 : fresh);
    glide(out.gain, here * volume, 0.05);
    this.load = s.n > on ? this.load + dt : 0;
    if (!this.held) this.rest += dt;
    if (here && !this.held && this.load > LOAD.sec) {
      this.held = this.load;
      this.next = CHANGE[0];
      this.low = 0;
      sigh.gain.setTargetAtTime(0, t, 0.03);
      if (F.nhi) audio.cue('suit-in', { level: LEVEL.suit * (0.6 + 0.4 * effort) * fresh, to: out, rate: 0.92 + 0.16 * Math.random() });
      audio.cue('gulp', { level: breath, to: out, rate: 0.9 + 0.2 * Math.random() });
    } else if (this.held) {
      this.held += dt;
      this.next -= dt;
      this.low = s.n < LOAD.off * on ? this.low + dt : 0;
      if (this.low > 0.12 || !here) {
        const hard = clamp(this.held / 4, 0.25, 1);
        sigh.gain.cancelScheduledValues(t);
        sigh.gain.setTargetAtTime(1, t, 0.01);
        if (F.nhi) audio.cue('suit-out', { level: LEVEL.suit * (0.4 + 0.5 * hard), to: out, rate: 0.92 + 0.16 * Math.random() });
        audio.cue('relief', { level: LEVEL.breath * 0.75 * hard, to: sigh, wait: 0.1, rate: 0.95 + 0.08 * Math.random() });
        this.held = this.rest = 0;
      } else if (this.next <= 0) {
        this.next = CHANGE[0] + (CHANGE[1] - CHANGE[0]) * Math.random();
        this.turn = (this.turn % 3) + 1;
        audio.cue(`hold-${this.turn}`, { level: breath, to: out, rate: 0.95 + 0.1 * Math.random() });
      }
    }
    const faint = smooth(0.15, 0.9, s.grey) * here;
    this.pulse = faint ? this.pulse - dt : 0;
    if (faint && this.pulse <= 0) {
      this.pulse = PULSE;
      audio.cue('heart', { level: LEVEL.heart * faint, to: out });
    }
    return s.grey * (here < 1 ? (here ? DULL.outside : 0) : 1);
  }
  /** How near the pilot is, for a camera that rides along but does not sit with him. */
  static get outside() { return LEVEL.outside; }
}
/** The highest note, Hz, that is left to an ear so dull. */
export const hearing = (dull) => 20000 * DULL.at ** dull;
