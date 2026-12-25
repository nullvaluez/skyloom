import { atmosphere, presetSpeed } from '../flight/core.js';
import { layLine } from './lay.js';
import { frameAt, toScene } from './line.js';

/**
 * The first line of a new pilot, laid at the moment the aircraft is theirs: from where it is and the way it flies, in
 * soft bends to the heart of the place. Everybody flies the same idea, nobody the same line.
 */
export const FIRST = {
  firstSec: 3.4, // to the first ring, dead ahead
  beatSec: 2.7, // from ring to ring
  burnerAt: 0.42, // the share of the rings after which the burner lights by itself
  kickSec: 1.5, // and once in the first moment: a push in the back, and light on an aircraft that hung dark over dark water
  lengthM: [5400, 7800],
  radius: [60, 52], // first ring to last: one flies slowly at first, and a ring must not fill the picture for a second
  bendM: 1250, // no tighter than this
  slope: 0.17,
  tries: 90, // ways judged, of some three hundred looked at
};
const RAD = Math.PI / 180;
const G = 9.81;
const EVERY = Array.from({ length: 16 }, (_, i) => i * 22.5);

/**
 * pose(): { lat, lon, y, track, gamma, speed } of this moment. hearts: catalog.js. floor(x, z) in scene coordinates:
 * the lowest height one may fly there, or null. lid: the highest, under clouds. A generator that stands still after every
 * small piece of work, so that no frame waits for it.
 */
export function* layFirstMinute(pose, all, F, floor, lid = Infinity) {
  let now = pose();
  const seen = all.filter((h) => h.at <= lid);
  const hearts = seen.length ? seen : all.map((h) => ({ ...h, at: lid }));
  const f = frameAt(now.lat, now.lon);
  const go = { x: Math.sin(now.track), z: -Math.cos(now.track) };
  const ways = [];
  for (const [n, heart] of hearts.entries()) for (const deg of heart.from ? heart.from.flatMap((a) => [a - 18, a, a + 18]) : EVERY) {
    const to = toScene(heart.lat, heart.lon);
    const h = { x: (to.x - f.x) / f.k, z: (to.z - f.z) / f.k };
    const d = { x: Math.sin(deg * RAD), z: -Math.cos(deg * RAD) };
    for (const side of heart.by ? [-1, 1] : [0]) {
      const g = { x: h.x - d.z * side * heart.by, z: h.z + d.x * side * heart.by };
      // Straight there, or out and round when the heart is close: a point some way ahead and to one side.
      for (const [out, wide] of [[0, 0], [2600, 0], [2400, -1800], [2400, 1800], [3400, -2600], [3400, 2600], [1500, -2900], [1500, 2900]]) {
        const mid = out ? [{ x: go.x * out - go.z * wide, z: go.z * out + go.x * wide, y: Math.min(lid, (now.y + heart.at) / 2 + 40), hold: 0.03, holdY: 0.001 }] : [];
        const knots = [
          { x: 0, z: 0, y: now.y }, { x: go.x * 500, z: go.z * 500, y: now.y, hold: 3 }, ...mid,
          { x: g.x - d.x * 1000, z: g.z - d.z * 1000, y: Math.min(lid, heart.at + 25), hold: 0.3 },
          { x: g.x, z: g.z, y: heart.at },
          { x: g.x + d.x * 1600, z: g.z + d.z * 1600, y: Math.min(lid, heart.at + 170), hold: 0.3 },
          { x: g.x + d.x * 4200, z: g.z + d.z * 4200, y: Math.min(lid, heart.at + 520), hold: 0.3 },
        ];
        ways.push({ knots, end: 3 + mid.length, heart, late: 0.4 * n, guess: guess(knots, 3 + mid.length) + 0.4 * n });
      }
    }
  }
  yield;
  let best = null;
  for (const w of ways.sort((a, b) => a.guess - b.guess).slice(0, FIRST.tries)) {
    w.cost = judge(w.knots, w.end) + w.late;
    if (!best || w.cost < best.cost) best = w;
    yield;
  }

  // Laid from where the aircraft is by now, and the way it flies: the hand has nothing to correct.
  now = pose();
  const at = toScene(now.lat, now.lon);
  const from = { x: (at.x - f.x) / f.k, z: (at.z - f.z) / f.k, y: now.y };
  const near = 0.8 * FIRST.firstSec * now.speed + 120;
  best.knots[0] = from;
  best.knots[1] = { x: from.x + Math.sin(now.track) * near, z: from.z - Math.cos(now.track) * near, y: now.y + Math.sin(now.gamma) * near * 0.6, hold: 3 };
  const lay = (low) => layLine(best.knots, { step: 40, smooth: 900, smoothY: 700, floor: low });
  let line = lay(null);
  if (floor) {
    // What stands below, asked for a few places at a time; then the line once more, over it.
    const low = [];
    const p = {};
    for (let i = 0; i <= line.count; i++) {
      line.at(i * line.step, p);
      low.push(floor(f.x + p.x * f.k, f.z + p.z * f.k));
      if (i % 4 === 3) yield;
    }
    line = lay((x, z, s) => Math.max(...low.slice(Math.max(0, Math.round(s / 40) - 1), Math.round(s / 40) + 2)));
  }
  const { at: places, burner } = beat(F, now, line.marks[best.end]);
  const gates = places.map((s, i) => line.gate(s, FIRST.radius[0] + ((FIRST.radius[1] - FIRST.radius[0]) * i) / (places.length - 1)));
  return { id: 'first', name: best.heart.name, heart: best.heart, frame: f, line, gates, burner, cost: best.cost };
}

/** Where the aircraft will be on every beat until `end`: it gathers speed to cruise, and from one ring on it has the burner. */
function beat(F, { speed, y }, end) {
  const cruise = presetSpeed(F, 'cruise', atmosphere(y));
  const [slow, fast] = [(F.dry ?? 0) / F.m, (F.wet ?? F.dry ?? 0) / F.m];
  const run = (rings, step) => {
    const at = [];
    const burner = Math.round((rings - 1) * FIRST.burnerAt);
    let v = speed;
    let s = 0;
    for (let t = 0, due = FIRST.firstSec; at.length < rings; t += 0.05) {
      if (t >= due) { at.push(s); due += step; }
      const lit = at.length > burner || t < FIRST.kickSec;
      v = lit ? Math.min(0.93 * F.ne, v + 0.05 * Math.max(fast * (1 - (v / F.ne) ** 2), 0)) : v < cruise ? Math.min(cruise, v + 0.05 * slow) : Math.max(cruise, v - 0.1 * G * 0.05);
      s += v * 0.05;
    }
    return { at, burner };
  };
  // As many beats as fit; what is left over stretches the distances, not the count.
  let rings = 5;
  while (rings < 14 && run(rings + 1, FIRST.beatSec).at.at(-1) < end) rings++;
  const r = run(rings, FIRST.beatSec);
  const [first, last] = [r.at[0], r.at.at(-1)];
  return { at: r.at.map((s) => first + ((s - first) * (end - first)) / (last - first)), burner: r.burner };
}

const k = {};
function price(end, bend, steep) {
  const [short, long] = FIRST.lengthM;
  return (end < 4200 ? 8 : 0) + 6 * Math.max(0, bend * FIRST.bendM - 1) + 10 * Math.max(0, steep - FIRST.slope) + Math.max(0, short - end) / 1200 + Math.max(0, end - long) / 2500 + 0.25 * bend * FIRST.bendM;
}
/** What a way will cost, from its corners alone. */
function guess(knots, last) {
  let end = 0;
  let bend = 0;
  let steep = 0;
  for (let i = 1; i <= last; i++) {
    const [a, b, c] = [knots[i - 1], knots[i], knots[i + 1]];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    const m = Math.hypot(c.x - b.x, c.z - b.z);
    const turn = Math.abs(Math.atan2((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z)));
    end += l;
    bend = Math.max(bend, turn / (0.5 * (l + m)));
    steep = Math.max(steep, Math.abs(b.y - a.y) / Math.max(l, 1));
  }
  return price(end, bend, steep);
}
function judge(knots, last) {
  const line = layLine(knots, { step: 200, smooth: 900, smoothY: 700, rough: true });
  const end = line.marks[last];
  let bend = 0;
  let steep = 0;
  for (let s = 200; s < end + 300; s += 200) {
    line.bend(s, k);
    bend = Math.max(bend, Math.hypot(k.x, k.y, k.z));
    steep = Math.max(steep, Math.abs(line.dir(s, k).y));
  }
  return price(end, bend, steep);
}
