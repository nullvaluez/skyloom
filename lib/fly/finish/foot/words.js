import { placeAt } from '../screens/place.js';
import { AMBER } from '../screens/hud-batch.js';
import { drawPlace, thousands } from '../screens/hud-layout.js';
import { clamp, smooth } from './calc.js';
import { keepJump, known, told } from './book.js';

/**
 * What is said to a pilot who is out of his aircraft. Little: a word of advice twice in a life (runtime.prompts, one at a time); at the edge the name of the
 * place and the ring one can reach; a mark he has chosen, and how close he came. From the opening of the parachute to the last 60 m nothing at all.
 */
const FEET = 3.28084;
const RING = 40; // points of the ring on the ground
const LAST = 60; // m over the ground from which on something may be seen again
const ADVICE = {
  step: { key: 'J', pad: 'B', text: 'Step out of the aircraft', ttl: 7000, priority: 1 },
  jump: { key: 'J', pad: 'A', text: 'Jump', ttl: 6000 },
  mark: { key: 'Click', pad: 'Y', text: 'Mark where to land', ttl: 6000 },
  dive: { key: 'W', pad: 'RT', text: 'Dive where you look', ttl: 5000 },
  open: { key: 'Space', pad: 'A', text: 'Open the parachute', ttl: 5000 },
  away: { key: 'J', pad: 'B', text: 'Let it go and fall on', ttl: 6000, priority: 1 },
  flare: { key: 'Space', pad: 'A', text: 'Now, and hold your feet up', ttl: 3500 },
  home: { key: 'J', pad: 'B', text: 'Call your aircraft', ttl: 7000 },
  hurry: { key: 'Esc', pad: 'Menu', text: 'Up at once', ttl: 5000 },
  beside: { key: 'E', pad: 'X', text: 'Climb in', ttl: 700 },
  glasses: { key: 'B', pad: 'LB', text: 'Look up with binoculars', ttl: 7000 },
  closer: { key: '1 2 3', pad: 'D-pad', text: 'Closer. Q and E for the next aircraft', ttl: 7000 },
};
const toward = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

/** How close he came, in words: to the mark, or to a door. */
export function closeness(m, what = 'the mark') {
  const ft = m * FEET;
  if (m < 2) return what === 'the mark' ? 'On the mark' : `At ${what}`;
  if (ft < 1000) return `${thousands(ft < 60 ? Math.round(ft) : Math.round(ft / 10) * 10)} feet from ${what}`;
  return `${(m / 1609.34).toFixed(1)} miles from ${what}`;
}

export function createWords({ runtime, foot, S, body }) {
  const heights = new Float64Array(RING), xs = new Float64Array(RING), ys = new Float64Array(RING), seen = new Uint8Array(RING);
  const a = { name: 0, ring: 0, mark: 0, said: 0 };
  let place = null, asked = -9, here = '', since = 0, said = null, comes = false, advice = null, waits = 0, flown = 0, filled = 0, stood = 0;

  /** A word of advice, if he does not know it yet. Once an outing. */
  const once = new Set();
  function advise(id) {
    if (once.has(id) || known(id) || !runtime.prompts) return false;
    once.add(id); told(id);
    const { key, pad, text, ttl, priority = 8 } = ADVICE[id];
    runtime.prompts.push({ id: 'foot', key, pad, text, priority, ttlMs: ttl });
    advice = id; waits = ttl / 1000 + 1.2;
    return true;
  }
  const hush = () => { if (advice) { runtime.prompts?.drop('foot'); advice = null; waits = 0; } };
  const nameOf = () => { const geo = runtime.geo; return geo ? placeAt(geo.y, geo.x)?.name ?? '' : ''; };
  /** What is at a point of the map, in one line. */
  function line(x, z) { try { return (runtime.numbers?.ready && runtime.numbers.say?.(x, z)) || nameOf(); } catch { return nameOf(); } }

  return {
    /** The flight goes on without anybody leaving it: twice, after a while of level flight, he hears that he could. */
    hint(dt, free) {
      if (known('step') || !free) return;
      flown += dt;
      if (flown > 45 && runtime.flight.agl > 300) { flown = -600; advise('step'); }
    },
    begin() { once.clear(); Object.assign(a, { name: 0, ring: 0, mark: 0, said: 0 }); place = null; asked = -9; said = null; comes = false; stood = 0; filled = 0; hush(); },
    end() { hush(); },
    /** Once a picture, after the pilot has moved. */
    tell(dt) {
      const { mode, since: t, target } = foot;
      waits -= dt; since += dt;
      for (const e of foot.events) {
        if (e.type === 'out' || e.type === 'throw' || e.type === 'mark') hush();
        if (e.type === 'touch') { hush(); comes = e.own; const best = keepJump(e.own ? null : e.from); said = e.own || e.from == null ? null : { text: closeness(e.from), small: best ? 'Your closest yet' : '', sec: 0, best }; }
      }
      if (comes && mode === 'walk') { comes = false; said = { text: arrived(), small: '', sec: 0 }; } // before a house: from where he has come to stand
      if (waits > 0) return;
      if (mode === 'sill' && t > S.take.sec + 0.25 && (!foot.exit?.kind || foot.exit.phase === 'edge') && (!foot.run || foot.run.green)) { if (!advise('jump') && t > S.take.sec + 5 && !target) advise('mark'); }
      else if (mode === 'fall') { if (t > 3.2 && foot.agl > 700) advise('dive'); else if (t > 9 && foot.agl > 450) advise('open'); }
      else if (mode === 'canopy' && t > 1.5 && foot.agl > 520) advise('away');
      else if (mode === 'canopy' && foot.agl < 26 && !S.arms) advise('flare');
      else if (mode === 'walk') {
        if (foot.near && body.speed < 2.2 && runtime.prompts) { const { key, pad, text, ttl } = ADVICE.beside; runtime.prompts.push({ id: 'foot', key, pad, text, priority: 8, ttlMs: ttl }); advice = 'beside'; waits = 0.3; } else if (foot.glasses?.on) { if (foot.glasses.held > 0.9) advise('closer'); } else if (!(t > 9 && foot.glasses && stood > 9 && !known('glasses') && foot.glasses.any() && advise('glasses')) && t > 7 && !S.parked) advise('home');
      } else if (mode === 'rise' && foot.phase === 'calls' && t > 3) advise('hurry');
    },
    /** Into HudRig's batch, over the picture. */
    draw(h, v, { scale = 1, dt, project }) {
      if (foot.glasses?.up) foot.glasses.draw(h, v, { scale, project });
      const s = v.u * scale, { mode, target, reach } = foot, edge = mode === 'sill' && (foot.exit?.kind ? foot.exit.phase === 'edge' : foot.since > 0.55 * S.take.sec), low = mode === 'canopy' && foot.agl < LAST;
      a.name = toward(a.name, edge ? 1 : 0, dt / 0.5);
      a.ring = toward(a.ring, edge && reach ? 1 : 0, dt / 0.7);
      a.mark = toward(a.mark, target && !target.own && (edge || mode === 'fall' || low || S.points) ? 1 : 0, dt / 0.35);
      if (a.ring > 0) circle(h, s, reach ?? last, project);
      if (a.mark > 0 && (target ?? spot)) mark(h, s, target ?? spot, project);
      if (a.name > 0) {
        if (S.now - asked > 2.5) { asked = S.now; place = line(runtime.flight.pos.x, runtime.flight.pos.z); }
        if (place) drawPlace(h, v, place, a.name, scale);
      }
      // Where he stands, once, when he has come to rest.
      if (mode === 'walk' && !S.parked) {
        stood += dt;
        if (stood > 1.6 && stood < 1.7) here = line(foot.pos.x, foot.pos.z);
        const k = smooth(1.7, 2.3, stood) * smooth(7.6, 6.8, stood);
        if (k > 0 && here) drawPlace(h, v, here, k, scale);
      }
      if (said) {
        said.sec += dt;
        const k = smooth(0.5, 0.9, said.sec) * smooth(5, 4.3, said.sec);
        if (said.sec > 5) said = null;
        else if (k > 0) {
          h.alpha = k;
          const y = v.cy - 150 * s, w = h.width(said.text, 58 * s);
          h.group('said', v.cx - w / 2 - 8 * s, y - 52 * s, v.cx + w / 2 + 8 * s, y + (said.small ? 60 : 16) * s);
          h.phrase(said.text, v.cx, y, 58 * s, { align: 0, edge: 2 });
          if (said.small) h.text(said.small, v.cx, y + 48 * s, 34 * s, { align: 0, edge: 2, color: AMBER });
          h.alpha = 1;
        }
      }
    },
  };

  /** He stands before the house he has jumped for, or on its roof. */
  function arrived() {
    const { target } = foot, home = target?.home ? 'your' : 'the', d = S.run?.aim.door;
    if (body.on.roof && Math.hypot(body.x - target.x, body.z - target.z) < (target.half + 2) * S.k) return `On ${home} roof`;
    return d ? closeness(Math.hypot((body.x - S.base.x) / S.k - d.x, (body.z - S.base.z) / S.k - d.z), `${home} door`) : closeness(Math.hypot(body.x - target.x, body.z - target.z) / S.k, `${home} house`);
  }
  /** Stands his own aircraft before it? All this is drawn over the finished picture, cabin and legs too. */
  function hidden(x, y, z) { return foot.mode === 'sill' && foot.stage?.sees?.(x, y, z) === false; }
  /** The ring one can reach, laid on the land: two of its heights are asked in every picture. */
  function circle(h, s, r, project) {
    Object.assign(last, r);
    for (let n = 0; n < 2 || filled < RING; n++) { const i = filled++ % RING, w = (i / RING) * 2 * Math.PI; heights[i] = S.land(r.x + Math.sin(w) * r.r * S.k, r.z - Math.cos(w) * r.r * S.k); if (n > RING) break; }
    for (let i = 0; i < RING; i++) { const w = (i / RING) * 2 * Math.PI, p = project(r.x + Math.sin(w) * r.r * S.k, heights[i], r.z - Math.cos(w) * r.r * S.k); xs[i] = p.x; ys[i] = p.y; seen[i] = p.behind || hidden(r.x + Math.sin(w) * r.r * S.k, heights[i], r.z - Math.cos(w) * r.r * S.k) ? 0 : 1; }
    h.alpha = 0.5 * a.ring * a.ring;
    for (let i = 0; i < RING; i++) { const j = (i + 1) % RING; if (seen[i] && seen[j] && Math.hypot(xs[i] - xs[j], ys[i] - ys[j]) < 2600 * s) h.line(xs[i], ys[i], xs[j], ys[j], 2.6 * s, { edge: 0.8 }); }
    h.alpha = 1;
  }
  function mark(h, s, t, project) {
    Object.assign(spot, t);
    const p = project(t.x, t.y, t.z);
    if (p.behind || hidden(t.x, t.y, t.z)) return;
    const far = Math.hypot((t.x - foot.pos.x) / S.k, t.y - foot.pos.y, (t.z - foot.pos.z) / S.k), r = clamp(900 / Math.max(20, far), 0.5, 1.6) * 13 * s;
    h.alpha = a.mark;
    h.ring(p.x, p.y, r, 2.6 * s, { color: AMBER, edge: 1.4 });
    h.ring(p.x, p.y, 1.6 * s, 3.2 * s, { color: AMBER, edge: 1.4 });
    const name = t.number ? `${t.number}${t.street ? ` ${t.street}` : ''}` : '';
    if (name && foot.mode === 'sill') h.text(name, p.x + r + 10 * s, p.y + 9 * s, 26 * s, { edge: 2 });
    h.alpha = 1;
  }
}
const last = { x: 0, z: 0, r: 0 }, spot = { x: 0, y: 0, z: 0 };
