import { LANES, SALT, SHAPE, label, lifeOf, shell } from './shells.js';

/**
 * How a show is written down. Places are metres east, up and north of its middle; times are seconds after midnight, for a
 * shell the moment it breaks. Verbs put many shells at once; what makes a show is the order in which they come. Pure.
 */
const dice = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** From a place in degrees to metres round another one. */
export const around = ([lat0, lon0]) => (lat, lon, up = 0) => [(lon - lon0) * 111320 * Math.cos((lat0 * Math.PI) / 180), up, (lat - lat0) * 110950];

/** Shells of great shows: 100 mm to 300 mm across, size is what they fly in the first second. */
export const KIND = {
  peony: (a, b, size = 60) => ({ l: label({ a, b, stars: 130, burn: 2.1, uneven: 0.12, tail: 0.05 }), size }),
  dahlia: (a, size = 66) => ({ l: label({ a, stars: 36, burn: 2.2, uneven: 0.1, tail: 0.12, bright: 1.7 }), size }),
  chrys: (a, b, size = 64) => ({ l: label({ a: SALT.brocade, b: a, change: 0.45, stars: 130, burn: 2.5, tail: 0.8, glitter: 0.7, bright: 0.9 }), size, b }),
  crown: (size = 68, heart = null) => ({ l: label({ a: SALT.brocade, b: heart, change: -0.3, stars: 150, burn: 3.6, uneven: 0.2, tail: 1.5, glitter: 0.8, bright: 1 }), size }),
  heart: (a, b, size = 60) => ({ l: label({ a, b, change: -0.3, stars: 140, burn: 2.3, uneven: 0.1, tail: 0.05, bright: 1.8 }), size }), // a small ball of the second colour in the middle of the first
  ghost: (a, b, size = 66) => ({ l: label({ a, b, change: 2.46, stars: 140, burn: 2.9, uneven: 0.08, tail: 0.05, bright: 1.8 }), size }), // the second colour wanders through it
  giant: (a, b, size = 150) => ({ l: label({ a: SALT.brocade, b: a, change: 0.4, stars: 150, burn: 4.6, uneven: 0.12, tail: 1.5, glitter: 0.7, bright: 1.5, drag: 0.017 }), size, solo: true, b }), // one of a yard across: it opens over a whole quarter, by itself
  tree: (heart = null, size = 150) => ({ l: label({ a: SALT.gold, b: heart, change: -0.22, stars: 150, burn: 6.4, uneven: 0.2, tail: 2.6, glitter: 0.75, bright: 1.1, drag: 0.018 }), size, solo: true }), // its gold branches hang down to the roofs
  willow: (size = 58) => ({ l: label({ a: SALT.gold, stars: 120, burn: 5, uneven: 0.22, tail: 2.2, glitter: 0.7, bright: 0.7, drag: 0.034 }), size }),
  palm: (a = SALT.brocade, size = 60) => ({ l: label({ shape: SHAPE.palm, a, stars: 16, burn: 2.4, tail: 1.2, glitter: 0.6, bright: 1.6 }), size }),
  ring: (a, size = 52) => ({ l: label({ shape: SHAPE.ring, a, stars: 44, burn: 2, tail: 0.08, bright: 1.2 }), size }),
  cross: (a, size = 50) => ({ l: label({ shape: SHAPE.cross, a, stars: 56, burn: 2, tail: 0.3, bright: 1.2 }), size }),
  snow: (size = 56) => ({ l: label({ shape: SHAPE.strobe, a: SALT.white, stars: 120, burn: 4.2, uneven: 0.4 }), size }),
  crackle: (a, size = 54) => ({ l: label({ shape: SHAPE.crackle, a, stars: 80, burn: 2, tail: 0.3, glitter: 0.5 }), size }),
  comet: (a, b = SALT.gold) => ({ l: label({ shape: SHAPE.comet, a, b, stars: 1, tail: 0.9, glitter: 0.5, rise: 1.5, bright: 2.4, burn: 0 }), size: 1, own: true }),
  mine: (a, size = 46) => ({ l: label({ shape: SHAPE.mine, a, stars: 60, burn: 1.9, uneven: 0.25, tail: 0.4, glitter: 0.5, rise: 0, bright: 1.1 }), size, ground: true }),
  fall: (a = SALT.silver) => ({ l: label({ shape: SHAPE.fall, a, stars: 80, burn: 3, tail: 0.22, glitter: 0.6, rise: 0, bright: 1 }), size: 9, ground: true }),
};

export class Score {
  /** scale: how much greater than KIND its shells are, and how much higher they go. thick: so many mortars stand at every place; the others go off beside the first, a breath later. */
  constructor(seed, scale = 1, thick = 1) { this.r = dice(seed); this.cues = []; this.scale = scale; this.thick = thick; }
  /** One shell from `place`, to break at t, so many metres above it. lean: how far over, a share of the height; toward: compass, degrees. */
  shoot(t, place, kind, high = 180, lean = 0.05 * this.r(), toward = 360 * this.r()) {
    const { r } = this, k = kind.own || kind.ground ? 1 : this.scale, n = shell(new Float32Array(LANES), r, kind.l, k * kind.size * (0.95 + 0.1 * r()), kind.ground ? 0 : k * high * (this.thick > 1 && !kind.solo ? 0.82 + 0.42 * r() : 0.97 + 0.06 * r()), lean, ((90 - toward) * Math.PI) / 180);
    if (kind.l.rise === null) n[23] = 1.1 + 0.0085 * high; // a big mortar is slower than a tube in a garden
    n[21] = -n[21]; // the picture counts its z to the south
    n[0] = place[0] + n[20]; n[1] = place[1] + n[22]; n[2] = -place[2] + n[21]; n[3] = t;
    this.cues.push(n);
    if (this.thick > 1 && !kind.own && !kind.ground && !kind.solo && !this.more) { this.more = true; for (let i = 1; i < this.thick; i++) this.shoot(t + 0.08 + 0.5 * r(), [place[0] + 190 * (r() - 0.5), place[1], place[2] + 190 * (r() - 0.5)], { ...kind, size: kind.size * (0.72 + 0.2 * r()) }, high * (0.62 + 0.8 * r()), lean + 0.12 * r()); this.more = false; }
  }
  /** All of them at once. */
  salvo(t, places, kind, high, lean, toward) { for (const p of places) this.shoot(t, p, kind, high, lean, toward); }
  /** One after the other, `step` seconds apart; kind: one, or a function of the number. */
  run(t, places, step, kind, high, lean, toward) { places.forEach((p, i) => { const of = (v) => (typeof v === 'function' ? v(i, places.length) : v); this.shoot(t + i * step, p, of(kind), of(high), of(lean), of(toward)); }); }
  /** A fan of n comets from one place, `spread` degrees either side of straight up, across a line that runs toward `across`. step: from one side to the other, 0 all at once. */
  fan(t, place, n, spread, across, kind, high = 110, step = 0) {
    for (let i = 0; i < n; i++) { const a = ((n > 1 ? (2 * i) / (n - 1) - 1 : 0) * spread * Math.PI) / 180; this.shoot(t + i * step, place, kind, high * Math.cos(a), Math.abs(Math.tan(a)), a < 0 ? across + 180 : across); }
  }
  /** From t to t1 one every `every` seconds, the places in turn or by chance. */
  keep(t, t1, every, places, kind, high) { let i = 0; for (let at = t; at < t1; at += every * (0.8 + 0.4 * this.r())) { const p = places[Math.floor(this.r() * places.length)], of = (v) => (typeof v === 'function' ? v(i, 0) : v); this.shoot(at, p, of(kind), of(high)); i++; } }

  /** In the order they leave the ground: rows for stars.js, and when each is fired and over. */
  done() {
    this.cues.sort((a, b) => a[3] - a[23] - (b[3] - b[23]));
    return this.cues.map((n) => ({ n, from: n[3] - n[23], until: n[3] + lifeOf(n) }));
  }
}
