/**
 * The curtain opens on a finished picture.
 *
 * Whoever brings something that belongs into the first picture says so once:
 *
 *   const off = runtime.arrivals.expect('landmarks', (view) => near.every((p) => p.mesh));
 *
 * Behind every curtain (first load, title, jump) `ready` is asked about ten
 * times a second and answers true when all that this view shows of it stands.
 * It is late after waitMs: then its name goes to the console, the curtain opens
 * without it, and it comes in with its own fade. must: the picture is nothing
 * without it (sky, ground, aircraft), so the curtain waits on.
 * After a jump the far towers and the woods have less time: they come and go in
 * every flight, softly. So do the true homes: simple ones stand in their place
 * within seconds (HOMES, far-supply.js). The streets of the first kilometre have more.
 * view: { x, y, z, heading, latDeg } of the aircraft, scene units and radians.
 */
const JUMP_MS = { 'far city': 9000, skyline: 10000, trees: 8000, streets: 16000, homes: 9000, houses: 8000 };
const MUST_MS = 90000;
export class Arrivals {
  /** where: the view from the aircraft as it is now, for whoever asks without one. */
  constructor(where = () => null) { this.list = new Map(); this.where = where; this.jump = false; }

  /** How many jumps this visit has had. */
  after(jumps) { this.jump = jumps > 0; }

  expect(name, ready, { waitMs = 20000, must = false } = {}) {
    const item = { ready, waitMs, must, late: false };
    this.list.set(name, item);
    return () => { if (this.list.get(name) === item) this.list.delete(name); };
  }

  /** Names of what does not stand yet. heldMs: how long the curtain has been down; what is late by then is left out. */
  missing(view, heldMs = 0) {
    view ??= this.where();
    if (!view) return [...this.list.keys()]; // nobody flies yet
    const out = [];
    for (const [name, item] of this.list) {
      if (item.ready(view) === true) { item.late = false; continue; }
      if (item.must || heldMs <= (this.jump && JUMP_MS[name] || item.waitMs)) { out.push(name); continue; }
      if (!item.late) console.warn(`[arrivals] ${name} is late, the curtain opens without it after ${Math.round(heldMs / 1000)} s`);
      item.late = true;
    }
    return out;
  }

  /** What the curtain's own time limits do not open without. After MUST_MS something has failed for good (a file that never comes, a program that never links): better a picture without it than none. */
  musts(view, heldMs = 0) {
    view ??= this.where();
    const out = [...this.list].filter(([, i]) => i.must && (!view || i.ready(view) !== true)).map(([name]) => name);
    if (!view || heldMs < MUST_MS || !out.length) return out;
    console.warn(`[arrivals] ${out.join(', ')} did not come in ${Math.round(heldMs / 1000)} s, the curtain opens`);
    return [];
  }
}

export const viewOf = (runtime) => { const f = runtime.flight; return f ? { x: f.pos.x, y: f.pos.y, z: f.pos.z, heading: f.heading, latDeg: f.latDeg } : null; };
