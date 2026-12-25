import { boxChangedSince } from '../../terrain-ground-query.js';

/**
 * The ground under the far city, for the two rings that stand on it (sat-skyline-engine.js, carpet-engine.js).
 *
 * A terrain tile of level 2 answers every question too, with the mean height of half a country: a group born
 * on that was a plate of houses in the sky, at 150 m over Paris and at 850 over Rio. So a group waits until
 * the land under every point of its lattice is as fine as its distance asks for, and when the land changes
 * later, the nearest group that has changed goes first.
 */
const PATIENCE = 4; // seconds for one level less: behind the eye the land stays coarser
const GIVE_UP = 20; // after these the houses whose ground is known go without the others
const SUNK = -5000; // where a house waits for its ground: under the land
const STEP_M = 20; // while somebody looks, no house moves further than this at once

/** Two or three levels under what the terrain shows there once it has settled in view, about one under what it keeps behind the eye. */
const levelFor = (km, waited) => Math.max(7, Math.min(10, Math.round(13 - Math.log2(Math.max(1, km)))) - Math.floor(waited / PATIENCE));

/**
 * Asks for the ground at w x w points, ask(column, row) as { elev, tileZ }, and goes on where it stopped at `until`.
 * True: all are known. False: later, and then the point that had none is asked first, so waiting costs one question.
 * group keeps { from, done }; km: its distance; waited: seconds since its houses were ready.
 */
export function askLattice(group, grid, zoom, w, km, waited, ask, until = Infinity) {
  const n = w * w, least = levelFor(km, waited);
  group.from ??= 0;
  for (group.done ??= 0; group.done < n; group.done++) {
    if (group.done % 16 === 15 && performance.now() > until) return false;
    const i = (group.from + group.done) % n, s = ask(i % w, Math.floor(i / w)), known = !!s && Number.isFinite(s.elev) && s.tileZ >= least;
    if (!known && waited < GIVE_UP) { group.from = i; group.done = 0; return false; }
    grid[i] = known ? s.elev : SUNK;
    if (zoom) zoom[i] = known ? s.tileZ : 1;
  }
  group.done = 0;
  return true;
}

/** Has the land under a group changed since its last sweep began? group keeps { seat, stirred }; box from worldBoxLonLat; now: changes.epoch(), asked once a frame. */
export function stirred(changes, group, box, now) {
  if (group.stirred) return true;
  if (group.seat === now) return false;
  if (boxChangedSince(changes, group.seat ?? -1, box)) return (group.stirred = true);
  group.seat = now;
  return false;
}
/** Its next sweep begins. */
export function sweepBegins(changes, group) { group.stirred = false; group.seat = changes.live() ? changes.epoch() : -1; }

/** Where a house goes from `was` when its ground is `to`: all the way, or in steps while somebody looks, and then the group is swept once more. */
export function stepTo(group, was, to, looked) {
  if (!looked || was < SUNK / 2 || Math.abs(to - was) <= STEP_M) return to;
  group.stirred = true;
  return was + Math.sign(to - was) * STEP_M;
}
