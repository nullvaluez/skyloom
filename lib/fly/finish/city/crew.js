import { FINISH_CITY_CFG, FINISH_CITY_ON } from '../../finish-line.js';

/**
 * One crew for the near and the far city.
 *
 * Two workers build the houses below, three the city far off, and each engine knew only its own. At 780 knots over Tokyo the two had six
 * tiles in hand, three deep. On a busy PC the third was given up after twenty seconds, though its turn had only just come; its worker, deep in
 * the work, did not answer within five more, was taken for dead and replaced, and everything began again: whole squares of the town stayed
 * bare while the same work was done over and over. So:
 *   - a hand has one tile in work and one on the way. The next is chosen when it is due, where the aircraft is by then;
 *   - what stands below borrows the far city's hands, the far city asks for less meanwhile, and takes the others' while they stand idle;
 *   - a tile's time runs from the moment its hand can begin, and is as long as this PC needs (Pace); far tiles stand in the same line (inHand),
 *     so none is lost with a worker that is replaced;
 *   - where a tile takes long, the ring reaches farther ahead, nothing waits in a hand, and what will be passed before it stands comes last.
 * No more workers than before: each may hold half a gigabyte once it has built below. So those hired behind a curtain (pace/far-ring.js) are not
 * borrowed. And while a finished tile waits to be laid on the ground, late pictures do not
 * cut the time for it below LAY of what it is in a second of sixty: two brakes together left a tenth, and it waited for seconds.
 */
export const CREW_ON = FINISH_CITY_ON && FINISH_CITY_CFG.crew === true;
export const LAY = 0.5;
const SLOW_S = 2.5; // a tile below that takes longer than on a PC with nothing else to do
const LONGEST = 160000; // ms: nobody waits longer for a tile
const crew = { near: null, far: null }, FAR = 1, NEAR = 3; // what a tile weighs: two seconds of work below, .6 far off

/** The engines of both cities, each with its hands (_pool: { api, n, below }) and what waits for one (queue). */
export function joinCrew(side, engine) { if (CREW_ON) crew[side] = engine; }
export function leaveCrew(side, engine) { if (crew[side] === engine) crew[side] = null; }

/** What a hand has before it. n: all its tiles, below: the near ones among them. One that is being asked whether it lives comes after all others. */
const load = (hand) => hand.n + (NEAR - FAR) * (hand.below ?? 0) + (hand.checking ? NEAR + 1 : 0);
const least = (hands) => hands.reduce((a, b) => (load(b) < load(a) ? b : a));

/** By the work alone: a slow line is no slow PC, and there more on the way is what helps. */
const slow = () => (crew.near?._pace?.work ?? 0) > SLOW_S;

/** Who comes first to the next tile below, one of its own at equal load. Null: all have enough. */
export function handBelow(own) {
  const hand = least([...own, ...(crew.far?._pool ?? []).filter((q) => !q.end)]);
  return load(hand) < NEAR || (load(hand) === NEAR && !slow()) ? hand : null;
}

/**
 * Which of the waiting tiles is due (its place in the queue). It stands `sec` from now: where is the aircraft by then? Nearest to that place
 * first, a little more ahead than to the side; what is behind by then comes last. at(e): the middle of a tile; half: half its side.
 */
export function dueNext(queue, { x, z, vx, vz, sec, half, at }) {
  const v = Math.hypot(vx, vz);
  if (v < 40) return 0;
  let best = 0, least = Infinity;
  queue.forEach((e, i) => {
    const [ex, ez] = at(e), dx = ex - x, dz = ez - z, ahead = (dx * vx + dz * vz) / v - v * sec, side = Math.abs(dx * vz - dz * vx) / v;
    const cost = ahead < -1.1 * half ? 1e8 - ahead : Math.hypot(Math.max(ahead, 0), 1.3 * side);
    if (cost < least) { least = cost; best = i; }
  });
  return best;
}

/** Who comes first to the next far tile. */
export function handAfar(own) {
  const { near } = crew;
  return least(near?._pool && !near.queue.length ? [...own, ...near._pool.filter((hand) => !hand.n)] : own);
}

/** A far tile in a hand (null: there is no pool): its place in the line, its end, and given up with its worker. */
export const inHand = (hand, call, key) => (CREW_ON && hand && crew.near?._arr?.on ? crew.near._guardBuild(call, hand, key, false) : call);

/** How many far tiles may be on their way: one a hand while something below waits, a single one where tiles take long. */
export const farAtOnce = (usual, hands) => (crew.near?.queue.length ? Math.min(usual, slow() ? 1 : hands) : usual);

/** What a near tile takes here (mean: s, with its way through the net; work: s, without), how long it may take (ms) before its worker is asked whether it lives, and how long that may take. */
export class Pace {
  constructor(least) { this.first = this.least = least; this.slowest = this.mean = this.work = 0; }
  /** work: ms the worker was at it, as it says. A PC that slept or was busy for a while gets its first patience back, tile by tile. */
  took(ms, work = 0) {
    ms = Math.min(ms, this.patience); this.least = Math.max(this.first, 0.9 * this.least);
    this.slowest = Math.max(ms, this.slowest * 0.97); this.mean += (ms / 1000 - this.mean) * (this.mean ? 0.2 : 1);
    if (work > 0) this.work += (work / 1000 - this.work) * (this.work ? 0.2 : 1);
  }
  /** How far ahead the ring's middle lies: seconds of flight, and at most this share of its radius. */
  lead(sec, share) { return [Math.min(14, Math.max(sec, 2 * this.mean + 1)), Math.min(1.3, share + 0.09 * Math.max(0, this.mean - SLOW_S))]; }
  /** Given up: the next one gets twice the time, for a slow PC must get there. */
  late() { this.least = Math.min(2 * this.least, LONGEST); }
  get patience() { return Math.min(LONGEST, Math.max(this.least, 4 * this.slowest)); }
  ping(least) { return Math.max(least, 2 * this.slowest, this.least / 4); }
}
