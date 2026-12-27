import { transfer } from 'comlink';
import { buffersOf } from '../../toy-world/worker/stand-in-group.js';
import { farHands } from '../city/hands.js';
import { inHand } from '../city/crew.js';

/**
 * The far city stands when the curtain opens (sat-skyline-engine.js asks here).
 *
 * New York is 376 tiles and a minute of work. Three workers with eight tiles on their way took half a minute for it, in rings
 * round the aircraft, so half of the first of it lay behind one's back. Behind a curtain now only what one looks at is asked
 * for, the nearest first, by eight workers with twenty-four tiles on their way (fewer on a smaller processor); the rest comes in
 * flight, as ever.
 *
 * And a group's boxes are put together by a worker, not by the page: that took a quarter of a second over Manhattan.
 */
const MOST = 3 + Math.max(0, Math.min(5, Math.floor((globalThis.navigator?.hardwareConcurrency ?? 8) / 4) - 1)), HANDS = Math.max(0, MOST - farHands(3)), ON_THE_WAY = 3 * MOST, IN_WORK = 6;
const WIDE = 0.12; // radians beside the picture: the first turn
const WORLD = 40075016.68557849;

export class FarRing {
  constructor(engine) {
    Object.assign(this, { engine, covered: false, eye: null, hire: null, hands: [], alone: false });
    this.stats = { hired: 0, grouped: 0, failed: 0 };
  }

  /** Once a frame, before the engine. at: the aircraft; look: { x, z } the way one looks, over the ground; half: half the picture's width, radians. */
  frame(covered, at, look, half) {
    this.covered = covered;
    const l = Math.hypot(look.x, look.z);
    this.eye = { x: at.x, z: at.z, dx: look.x / l, dz: look.z / l, half: l > 0.3 ? half + WIDE : Math.PI }; // straight down: all round
    const pool = this.engine._pool, { hands } = this;
    if (!pool) return;
    if (covered) {
      if (!hands.length && this.hire && this.engine.queue.length) {
        for (let i = 0; i < HANDS; i++) hands.push({ ...this.hire(), n: 0 });
        this.stats.hired++;
      }
      if (hands.length && !pool.includes(hands[0])) pool.push(...hands); // also those of the last curtain, if they have not gone yet
    } else if (hands.length) { // they finish what they have in hand
      if (pool.includes(hands[0])) this.engine._pool = pool.filter((w) => !hands.includes(w));
      if (hands.every((w) => !w.n)) this.dismiss();
    }
  }

  dismiss() { for (const w of this.hands.splice(0)) w.end(); }

  cap(usual) { return this.covered ? Math.max(ON_THE_WAY, usual) : usual; }

  /** Is any of the square round (x, z) in the picture? */
  sees(x, z, span) {
    const { eye } = this;
    if (!eye) return true;
    const cx = x - eye.x, cz = z - eye.z, r = Math.hypot(cx, cz), corner = span * Math.SQRT1_2;
    return r <= corner || Math.acos(Math.max(-1, Math.min(1, (cx * eye.dx + cz * eye.dz) / r))) < eye.half + Math.asin(corner / r);
  }
  _seen({ z, gx, gy }) {
    const { eye, engine } = this, span = (WORLD / 2 ** z) * (engine._horizon?.groupN ?? 4), x = (gx + 0.5) * span - WORLD / 2, y = (gy + 0.5) * span - WORLD / 2;
    return { near: Math.hypot(Math.max(Math.abs(x - eye.x) - span / 2, 0), Math.max(Math.abs(y - eye.z) - span / 2, 0)), ahead: this.sees(x, y, span) };
  }

  /** Behind a curtain: the groups one looks at, the nearest first, and none of the others yet. */
  next(queue) {
    if (!this.covered || !this.eye) return queue;
    const seen = queue.map((e) => ({ e, ...this._seen(e) })).sort((a, b) => b.ahead - a.ahead || a.near - b.near);
    queue.splice(0, queue.length, ...seen.map((s) => s.e));
    return seen.filter((s) => s.ahead).map((s) => s.e);
  }

  /** For the curtain: do all groups one looks at stand? keep: the groups this place will have, as z/x/y; at: where they were chosen. */
  stands({ keep, at, chunks }) {
    const { eye } = this;
    if (!eye || !keep || Math.hypot(at.x - eye.x, at.z - eye.z) > 4000) return false;
    for (const key of keep) {
      const [z, gx, gy] = key.split('/').map(Number), state = chunks.get(key)?.state;
      if (state !== 'ready' && state !== 'empty' && this._seen({ z, gx, gy }).ahead) return false;
    }
    return true;
  }

  /** A worker puts the tiles of p together. Null: nobody can, the page does it itself. A job is { away, done, result } or { away, failed }. */
  group(p, { gridN, gspan, side, radii, halls }) {
    const pool = this.engine._pool, worker = pool?.length ? pool.reduce((a, b) => (b.n < a.n ? b : a)) : null;
    if (this.alone || typeof worker?.api.groupStandIns !== 'function') return null;
    if (this.engine.pendingFinalize.filter((q) => q.standInPrep?.away && !q.standInPrep.done).length >= IN_WORK) return WAIT;
    const job = { away: true, done: false, failed: false, result: null, bytes: 0 };
    const parts = p.parts.map(({ si, dx, dz }) => ({ si: { n: si.n, pos: si.pos, dim: si.dim, col: si.col, gnd: si.gnd, size: si.size, bottom: si.bottom, parentOffsets: si.parentOffsets }, dx, dz }));
    p.parts = null; // their arrays are the worker's now
    worker.n++;
    inHand(worker, worker.api.groupStandIns(transfer({ parts, grid: p.grid, gridN, gspan, side, radii, halls }, buffersOf(parts))), 'group')
      .then((result) => { job.result = result; job.done = true; this.stats.grouped++; }, (err) => { job.failed = true; if (!err?.gone) this.alone = true; this.stats.failed++; }) // the tiles are asked for again, and the page does it
      .finally(() => { worker.n--; });
    return job;
  }
}
/** All workers have enough groups in hand: ask again in the next frame. */
export const WAIT = Object.freeze({ wait: true });
