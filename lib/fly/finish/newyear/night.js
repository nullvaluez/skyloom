import { LANES, SALT, SHAPE, label, lifeOf, shell } from './shells.js';

/** How a town fires in the night of the year: by its clock, everyone for himself. since: seconds after midnight. Pure. */
const at = (x, points) => { let i = 1; while (i < points.length - 1 && points[i][0] < x) i++; const [a, b] = [points[i - 1], points[i]], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * t; };
/** The share of those with something to fire who are at it: a few from half past eleven, a swell in the last minute, everyone at once, an hour of stragglers. */
const BUSY = [[-1800, 0], [-1500, 0.012], [-300, 0.03], [-60, 0.06], [-12, 0.16], [0, 0.45], [4, 0.9], [14, 1], [240, 0.95], [600, 0.45], [1200, 0.1], [2400, 0.025], [3600, 0]];
export const busy = (since) => at(since, BUSY);
/** The smoke of it all: it gathers for minutes and hangs for most of an hour. */
const SMOKY = [[-1800, 0], [-60, 0.05], [0, 0.12], [30, 0.42], [120, 0.8], [420, 1], [2400, 0.45], [3500, 0]]; // before the show lets go of the night (show.js AFTER_S)
export const smoky = (since) => at(since, SMOKY);

const pick = (r, list) => { let sum = 0; for (const [w] of list) sum += w; let q = r() * sum; for (const [w, v] of list) if ((q -= w) < 0) return v; return list[0][1]; };
const COLOURS = [[2.4, 'brocade'], [1.6, 'gold'], [4, 'silver'], [4.4, 'red'], [4, 'green'], [1.4, 'amber'], [1.8, 'blue'], [0.7, 'violet'], [1, 'lemon'], [0.8, 'pink'], [0.6, 'aqua']];
const PAIRS = [['red', 'silver'], ['green', 'red'], ['blue', 'brocade'], ['violet', 'lemon'], ['gold', 'green'], ['gold', 'red'], ['silver', 'blue'], ['amber', 'violet'], ['brocade', 'silver']];

/** The effect every shot of a box, or one shell, has. */
const EFFECTS = [
  [3.4, (a, b, size) => ({ a, b, burn: 0.9 + 0.022 * size })], // peony
  [2.6, (a, b, size) => ({ a, b: b ?? SALT.white, change: -0.28, burn: 0.95 + 0.022 * size, bright: 1.1 })], // peony with a heart
  [3.4, (a, b, size) => ({ a: SALT.brocade, b: b && a, burn: 1.1 + 0.03 * size, tail: 0.4 + 0.008 * size, glitter: 0.75, bright: 0.85 })], // chrysanthemum
  [1.3, (a, b, size) => ({ a: SALT.gold, burn: 1.7 + 0.045 * size, tail: 0.95 + 0.02 * size, glitter: 0.7, bright: 0.65, uneven: 0.3 })], // willow
  [1, (a, b, size) => ({ shape: SHAPE.palm, a: SALT.brocade, burn: 1 + 0.03 * size, tail: 0.7, glitter: 0.5, stars: 11, bright: 1.25 })],
  [1.5, (a, b, size) => ({ shape: SHAPE.crackle, a, burn: 0.8 + 0.02 * size, tail: 0.12, glitter: 0.4 })],
  [1.1, (a) => ({ shape: SHAPE.strobe, a: a === SALT.green ? a : SALT.white, burn: 2.2, uneven: 0.4 })],
  [0.5, (a) => ({ shape: SHAPE.cross, a, burn: 1.25, tail: 0.16 })],
  [0.5, (a) => ({ shape: SHAPE.ring, a, burn: 1.2 })],
];
function effect(r, size, stars, more) {
  const [a, b] = r() < 0.35 ? PAIRS[Math.floor(r() * PAIRS.length)].map((n) => SALT[n]) : [SALT[pick(r, COLOURS)], null];
  return label({ stars, ...pick(r, EFFECTS)(a, b, size), ...more });
}

/** What somebody lights next: shots, seconds between them, their label, size and height, how far they lean, and whether they go to and fro like a fan. */
const ITEMS = [
  [36, (r) => { const size = 8 + 7 * r(); return { shots: 10 + Math.floor(26 * r()), gap: 0.3 + 0.8 * r() ** 1.5, label: effect(r, size, 20), size, high: 26 + 20 * r(), lean: 0.1, fan: r() < 0.4 ? 0.5 : 0 }; }], // a box
  [22, (r) => { const size = 16 + 10 * r(); return { shots: 1 + Math.floor(3 * r()), gap: 2.4 + 4 * r(), label: effect(r, size, 44), size, high: 48 + 34 * r(), lean: 0.12, fan: 0 }; }], // shells out of a tube
  [14, (r) => { const size = 7 + 8 * r(); return { shots: 1 + Math.floor(3 * r()), gap: 2.5 + 5 * r(), label: effect(r, size, 22), size, high: 42 + 36 * r(), lean: 0.3, fan: 0 }; }], // rockets
  [11, (r) => ({ shots: 5 + Math.floor(6 * r()), gap: 3, label: label({ shape: SHAPE.fountain, a: SALT[pick(r, [[4, 'silver'], [3, 'brocade'], [1, 'green'], [1, 'red']])], burn: 3, tail: 0.1, glitter: 0.5, stars: 44, rise: 0, bright: 0.5 }), size: 7, high: 0, lean: 0, fan: 0, steady: true })],
  [10, (r) => ({ shots: 6 + Math.floor(5 * r()), gap: 0.7 + 0.7 * r(), label: label({ shape: SHAPE.comet, a: SALT[pick(r, COLOURS)], b: SALT.gold, stars: 1, tail: 0.45, glitter: 0.5, rise: 0.9, bright: 1.5, burn: 0 }), size: 1, high: 16 + 14 * r(), lean: 0.25, fan: 0 })], // a roman candle
  [7, (r) => ({ shots: 1, gap: 1, label: label({ shape: SHAPE.bang, a: SALT.white, stars: r() < 0.5 ? 2 : 1, burn: 0.04 + 2.6 * r(), rise: 0 }), size: 1, high: 0, lean: 0, fan: 0 })],
];
/** One in twenty-five has spent a month's pay, and here and there a club or a village has a real show: rank 1, 2. */
function big(r, rank) {
  const real = rank > 1, size = real ? 34 + 26 * r() : 24 + 12 * r(), salvo = real && r() < 0.35;
  return { shots: salvo ? 5 : 3 + Math.floor(5 * r()), gap: salvo ? 0.22 : real ? 1.1 + 0.9 * r() : 1.3 + 2 * r(), label: effect(r, size, real ? 90 : 64), size, high: real ? 150 : 100, lean: real ? 0.2 : 0.1, fan: 0 };
}

const one = new Float32Array(LANES);
/** Those who fire: each a place, and what he is at. No shot makes garbage. */
export class Town {
  /** fire(numbers, site, break, until): somebody lets one go; the numbers are good until the next one. seen(site): does anybody see him? If not he waits. */
  constructor(most, fire, seen = () => true, random = Math.random) {
    this.most = most; this.n = 0; this.fire = fire; this.seen = seen; this.r = random;
    this.next = new Float64Array(most); this.at = new Array(most).fill(null); this.item = new Array(most).fill(null); this.shot = new Uint16Array(most); this.toward = new Float32Array(most);
  }
  /** site: { rank, ... }, whatever else fire() wants to know. */
  add(site, since) { const i = this.n++; this.at[i] = site; this.next[i] = since + 6 * this.r(); }
  /** much: how eager the people of this place are. */
  update(since, much = 1) {
    const { r, next, at, item, shot } = this;
    for (let i = 0; i < this.n; i++) {
      if (next[i] > since) continue;
      if (since - next[i] > 2) next[i] = since - 2 * r(); // a page that slept does not fire it all at once
      const it = item[i], site = at[i];
      if (!this.seen(site)) { item[i] = null; next[i] += 0.7 + r(); continue; }
      if (!it) { if (r() < busy(next[i]) * much * (site.rank ? 1.6 : 1)) { item[i] = site.rank ? big(r, site.rank) : pick(r, ITEMS)(r); shot[i] = 0; this.toward[i] = 6.2832 * r(); } else next[i] += 1.5 + 5 * r(); continue; }
      const own = it.steady ? 1 : 0.9 + 0.2 * r();
      shell(one, r, it.label, it.size * own, it.high * (0.88 + 0.24 * r()), it.fan ? it.fan * Math.sin(shot[i] * 1.35) : it.lean * r(), it.fan ? this.toward[i] : 6.2832 * r());
      this.fire(one, site, next[i] + one[23], next[i] + one[23] + lifeOf(one));
      if (++shot[i] >= it.shots) { item[i] = null; next[i] += 1.5 + 7 * r() * r(); } else next[i] += it.steady ? it.gap : it.gap * (0.85 + 0.3 * r());
    }
  }
}
