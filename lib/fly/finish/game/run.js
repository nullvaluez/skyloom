/**
 * The rules of a timed line. Pure: positions in course metres and simulated seconds in, events out; no three, no
 * window, no clock of its own. Crossings are solved inside the step, so a run takes the same time at any frame rate.
 */
export const RULES = Object.freeze({
  missMs: 2000, // added for every ring not flown through
  medals: [['ace', 1.03, 3], ['gold', 1.12, 3], ['silver', 1.25, 4], ['bronze', 1.5, 7]], // times the bot's own time (tools: a careful player at the keys needs 1.45, a good one with a mouse 1.14), and rings that may be missed
  clean: 0.4, // within this share of the radius a ring counts as clean
  touch: 1.06, // what looks like a hit is one
  look: 3, // rings one may skip and still be on the line
  sayMs: 250, // a pace is only spoken of when it is this clear
  reachM: 900, // a ring's plane is felt this far to the side
  leaveM: 1300, leaveSec: 4, // further from the line than this, for this long, and the run lets go
});

/** 'ace' 'gold' 'silver' 'bronze' or null for a time (ms, penalties in it) against the bot's. */
export function medalFor(timeMs, aceMs, misses = 0) {
  if (!(aceMs > 0)) return null;
  return RULES.medals.find(([, k, most]) => timeMs <= aceMs * k && misses <= most)?.[0] ?? null;
}
/** The medal to fly for after this one: { medal, ms, most } (rings missed), or null above ace. */
export function nextMedal(medal, aceMs) {
  const i = medal ? RULES.medals.findIndex(([m]) => m === medal) : RULES.medals.length;
  if (!(i > 0 && aceMs > 0)) return null;
  const [name, k, most] = RULES.medals[i - 1];
  return { medal: name, ms: aceMs * k, most };
}

/**
 * What there is to say about the pace at a ring, once it has changed since `said`: { medal } it is good for, or null.
 * A run on the border between two medals says nothing until it has clearly left it.
 */
export function paceCall(said, timeMs, aceMs, misses) {
  const rank = (m) => (m ? RULES.medals.findIndex(([n]) => n === m) : RULES.medals.length);
  const sure = medalFor(timeMs + RULES.sayMs, aceMs, misses);
  const hope = medalFor(timeMs - RULES.sayMs, aceMs, misses);
  if (said === undefined || rank(sure) < rank(said)) return { medal: sure };
  return rank(hope) > rank(said) ? { medal: hope } : null;
}

/** Where the segment a to b goes through a gate's plane: { t 0..1, off, dist } or null. off: 0 centre, 1 rim. */
export function crossing(gate, a, b) {
  const { c, n, u, v } = gate;
  const da = (a.x - c.x) * n.x + (a.y - c.y) * n.y + (a.z - c.z) * n.z;
  const db = (b.x - c.x) * n.x + (b.y - c.y) * n.y + (b.z - c.z) * n.z;
  if (!(da < 0 && db >= 0)) return null;
  const t = da / (da - db);
  const x = a.x + (b.x - a.x) * t - c.x;
  const y = a.y + (b.y - a.y) * t - c.y;
  const z = a.z + (b.z - a.z) * t - c.z;
  const h = x * u.x + z * u.z;
  const w = x * v.x + y * v.y + z * v.z;
  const { power } = gate;
  const off = (Math.abs(h / gate.rx) ** power + Math.abs(w / gate.ry) ** power) ** (1 / power);
  return { t, off, dist: Math.hypot(h, w), side: Math.sign(h), h, w };
}

export class Run {
  /**
   * gates: line.gate() objects, the first starts the clock, the last stops it.
   * par: { aceMs, splits } of this aircraft's bot; best: { ms, splits } of the player, or null.
   */
  constructor({ line, gates, par = null, best = null, rolling = false }) {
    this.line = line;
    this.gates = gates;
    this.par = par;
    this.best = best;
    this.rolling = rolling; // placed before the first ring: passing beside it starts the clock too
    this.reset();
  }

  reset() {
    this.state = 'armed'; // 'armed' 'running' 'finished' 'left'
    this.next = 0;
    this.sec = 0; // simulated seconds since the first ring
    this.misses = this.hits = this.clean = 0;
    this.marks = new Uint8Array(this.gates.length); // 0 open, 1 hit, 2 clean, 3 missed
    this.splits = new Float64Array(this.gates.length).fill(NaN); // ms, penalties in them
    this.s = this.gates[0].s;
    this.away = 0;
    this.result = null;
  }

  get timeMs() { return this.sec * 1000 + this.misses * RULES.missMs; }
  /** The clock goes on while the aircraft is being set back (a rewind). */
  wait(sec) { if (this.state === 'running') this.sec += sec; }

  /** The aircraft moved from a to b in dt simulated seconds. Returns the events of this step (a shared array). */
  step(a, b, dt) {
    const out = this.events ??= [];
    out.length = 0;
    if (!(dt > 0) || this.state === 'finished' || this.state === 'left') return out;
    let from = 0; // share of the step already spent
    for (let guard = 0; guard < 8 && this.next < this.gates.length; guard++) {
      let hit = null;
      let index = -1;
      const last = this.state === 'armed' ? 0 : Math.min(this.gates.length - 1, this.next + RULES.look);
      for (let i = this.next; i <= last; i++) {
        const x = crossing(this.gates[i], a, b);
        if (!x || x.t < from) continue;
        const inside = x.off <= RULES.touch;
        // Only the next ring can be missed by passing beside it; a later one counts when it is flown through.
        if (!inside && (i !== this.next || x.dist > RULES.reachM || (this.state === 'armed' && !this.rolling))) continue;
        if (!hit || x.t < hit.t) { hit = x; index = i; }
      }
      if (!hit) break;
      this.pass(index, hit, this.state === 'armed' ? 0 : this.sec + dt * hit.t, out);
      from = hit.t;
      if (this.state === 'running' && index === 0) { this.sec = -dt * hit.t; }
      if (this.state === 'finished') return out;
    }
    if (this.state === 'running') {
      this.sec += dt;
      this.s = this.line.nearest(b, this.s, 150, 500);
      const p = this.line.at(this.s, probe);
      const off = Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z);
      this.away = off > RULES.leaveM ? this.away + dt : 0;
      if (this.away > RULES.leaveSec) { this.state = 'left'; out.push({ type: 'left' }); }
    }
    return out;
  }

  pass(index, x, sec, out) {
    for (let i = this.next; i < index; i++) this.miss(i, sec, out);
    this.next = index + 1;
    if (x.off > RULES.touch) this.miss(index, sec, out, x);
    else {
      const clean = x.off <= RULES.clean;
      this.marks[index] = clean ? 2 : 1;
      this.hits++;
      if (clean) this.clean++;
      const ms = sec * 1000 + this.misses * RULES.missMs;
      this.splits[index] = ms;
      const mine = index ? this.best?.splits?.[index] : null; // a split is against oneself: nobody knows another number
      out.push({ type: 'ring', i: index, off: Math.min(1, x.off), clean, splitMs: mine == null ? null : ms - mine, h: x.h, w: x.w });
    }
    if (index === 0) {
      this.state = 'running';
      out.push({ type: 'start' });
    } else if (this.next === this.gates.length) this.finish(sec, out);
  }

  miss(i, sec, out, x = null) {
    this.marks[i] = 3;
    if (i) this.misses++; // passing beside the first ring only starts the clock
    this.splits[i] = sec * 1000 + this.misses * RULES.missMs;
    out.push({ type: 'miss', i, dist: x?.dist ?? null, side: x?.side ?? 0 });
  }

  finish(sec, out) {
    this.state = 'finished';
    this.sec = sec;
    const { timeMs } = this;
    const ace = this.par?.aceMs ?? 0;
    const medal = medalFor(timeMs, ace, this.misses);
    const better = !this.best || timeMs < this.best.ms;
    this.result = {
      timeMs, medal, misses: this.misses, hits: this.hits, clean: this.clean, count: this.gates.length,
      bestMs: this.best?.ms ?? null, better, splits: Array.from(this.splits, Math.round), marks: Array.from(this.marks),
      next: nextMedal(medal ?? this.best?.medal ?? null, ace),
    };
    out.push({ type: 'finish', result: this.result });
  }
}
const probe = {};
