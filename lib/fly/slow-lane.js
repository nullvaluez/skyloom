/**
 * Plain http has six lines to a host, for the page and all its workers together.
 * A data route whose source takes nine seconds an answer held all six, and the
 * game's own files waited behind it: no tree stood after ninety seconds. So the
 * routes that wait for a far source share SLOW_LINES of them, by named locks,
 * which a page and its workers have in common. The height survey has lines of its
 * own: the far city stands on it and must not wait for the land cover. Over https (http/2 and later) all
 * calls travel on one line and nobody waits.
 */
export const SLOW_LINES = { cover: 2, height: 2 };
let turn = Math.floor(Math.random() * 2);

/** Runs `task` (a fetch and the reading of its answer) once a line is free. A time limit belongs inside the task, or it runs out in the queue. */
export function slowLane(task, lane = 'cover') {
  const locks = globalThis.navigator?.locks;
  return locks && String(globalThis.origin).startsWith('http:') ? locks.request(`fly-slow-${lane}-${turn++ % SLOW_LINES[lane]}`, task) : task();
}
