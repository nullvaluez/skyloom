import { clamp, smooth } from '../flight/core.js';

/**
 * What of a run one sees this moment: the numbers line-marks.js draws. Amber is the ring to fly through now, white the
 * ones after it, grey the missed. Nothing appears or goes in one frame, and the amber of the next ring is brought by the
 * pulse that ran ahead from the last one.
 */
const START_SEEN_M = 7000; // the start ring shows from here in free flight
const AHEAD = [1, 0.85, 0.55]; // the next ring, and the two after it
const PULSE = 1500; // m/s faster than the aircraft

export function createView() {
  const v = { course: null, alpha: 0, rings: [], lineAlpha: 0, s: 0, speed: 0, grow: Infinity, pulse: 0, pulseUp: 0, ghost: null, gain: 1 };
  const p = { x: 0, y: 0, z: 0 };
  let lit = [];

  function show(course) {
    Object.assign(v, { course, alpha: 0, lineAlpha: 0, pulseUp: 0, ghost: null });
    lit = course ? course.gates.map((_, i) => ({ i, light: 0, gold: 0, open: 0, grey: 0, hit: false, missed: false })) : [];
  }

  function rings(dt, run, flown) {
    v.rings.length = 0;
    for (const m of lit) {
      const k = run ? m.i - run.next : -9;
      const at = v.course.gates[m.i].s;
      let light = 0;
      if (run && (m.hit || m.missed)) light = k > -3 ? 1 : 0;
      else if (run && flown && k >= 0 && k < 3 && at <= v.grow) light = AHEAD[k];
      else if (run && !flown && m.i === 0) light = 0.8; // an offer, not an order: white
      if (!light && !m.light) continue;
      m.light += clamp(light - m.light, -dt / 0.25, dt / 0.2);
      const now = m.hit || m.missed || (flown && k === 0 && !(v.pulseUp > 0 && v.pulse < at));
      m.gold += clamp((now ? 1 : 0) - m.gold, -dt / 0.2, dt / 0.1);
      if (m.hit) m.open = Math.min(1, m.open + dt / 0.5);
      if (m.missed) m.grey = Math.min(1, m.grey + dt / 0.08);
      if (m.open < 1) v.rings.push(m);
    }
  }

  function ghost(dt, s, flown) {
    const g = v.ghost;
    if (!flown || !s.rival || s.run.state !== 'running') {
      if (g && (g.alpha -= dt / 0.4) <= 0) v.ghost = null;
      return;
    }
    const q = g?.rival === s.rival ? g : (v.ghost = { rival: s.rival, alpha: 0 });
    q.sec = s.run.sec;
    s.rival.at(q.sec, q);
    q.dist = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    // It never stands in the way: gone while it would fill the picture.
    q.alpha += clamp((q.on ? 0.95 * smooth(14, 40, q.dist) : 0) - q.alpha, -dt / 0.3, dt / 0.6);
  }

  return Object.assign(v, {
    /** A session begins: its line is there at once, or grows out of the nose (the first minute). */
    open(course, growing) {
      if (v.course !== course) show(course);
      v.grow = growing ? 0 : Infinity;
    },
    hit(i, s) { lit[i].hit = true; v.pulse = s; v.pulseUp = 1; },
    miss(i) { lit[i].missed = true; },
    /** It has not happened after all: a landing that was wound back. */
    undo(i) { Object.assign(lit[i], { hit: false, missed: false, open: 0, grey: 0 }); },

    /** s: the session flown, or the one waiting at its start ring, or null. photo: a photograph shows the place, not the game. */
    step(dt, s, { flown, live, flight, night, photo }) {
      v.gain = 1 - 0.45 * night;
      if (photo) { v.alpha = 0; return undefined; }
      if (v.course && v.course !== s?.course) {
        // One line leaves before the next one comes.
        v.alpha = Math.max(0, v.alpha - dt / 0.4);
        if (v.alpha > 0) return rings(dt, null, false);
        show(null);
      }
      if (!s) return undefined;
      if (!v.course) show(s.course);
      const { gates, frame, line } = s.course;
      p.x = (flight.pos.x - frame.x) / frame.k;
      p.y = flight.pos.y;
      p.z = (flight.pos.z - frame.z) / frame.k;
      v.speed = flight.speed / (s.loose ?? 1); // against the plan: what the hand would brake for is dashed too
      const { c } = gates[0];
      const goal = !live ? 0 : flown ? 1 : 0.75 * (1 - smooth(START_SEEN_M * 0.6, START_SEEN_M, Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z)));
      v.alpha += clamp(goal - v.alpha, -dt / 0.6, dt / 0.35);
      v.lineAlpha += clamp((flown && !s.closing && !s.run.touched ? 1 : 0) - v.lineAlpha, -dt / 0.5, dt / 0.6);
      if (flown) {
        v.s = s.run.state === 'running' ? s.run.s : line.nearest(p, s.s, 600, 900);
        if (v.grow !== Infinity) v.grow = Math.max(v.grow, v.s) + dt * 2400;
        if (v.pulseUp > 0) {
          v.pulse += dt * (v.speed + PULSE);
          v.pulseUp = Math.max(0, v.pulseUp - dt / (v.pulse > (gates[s.run.next]?.s ?? line.length) ? 0.12 : 1.6));
        }
      }
      rings(dt, s.run, flown);
      ghost(dt, s, flown);
      return undefined;
    },
  });
}
