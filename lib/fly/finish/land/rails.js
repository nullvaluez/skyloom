import { hash, place, railChains } from './streets.js';
import { BACK, BEGINS, CYCLE, ENDS, FRAMES, KIND_OF as K, liftAt, LONG, ROW, STRIDE, TRACK, WAY_STEP, wrap } from './traffic-lanes.js';

/**
 * Trains, as films like the cars' (traffic-lanes.js): where each wagon stands at
 * every moment of one cycle. One train a track and cycle. When it crosses a
 * tile's edge hangs on the place alone, so the next tile takes it over on time;
 * in between it hurries or takes it easy, and nobody has to know of the others.
 */
const TRAINS = { // speed at the edges and at most (m/s), carriages
  commuter: { v: 31, top: 47, cars: 8 }, bullet: { v: 58, top: 80, cars: 16 }, alpine: { v: 13, top: 21, cars: 7 }, metro: { v: 16, top: 26, cars: 8 }, tram: { v: 11, top: 18, cars: 3 }, freight: { v: 17, top: 26, cars: 46 },
};
const FREIGHT = [K.boxcar, K.well, K.hopper, K.tank, K.boxcar, K.well];

/** A train nose first: [kind, metres from its nose to the middle of the car]. It may not hang on the tile: the next one shows the same train. */
function consist(type, dice) {
  const out = []; let at = 0; const add = (kind) => { out.push([kind, at + LONG[kind] / 2]); at += LONG[kind]; };
  if (type === 'freight') {
    add(K.engine); add(K.engine); for (let i = 0; i < TRAINS.freight.cars; i++) add(FREIGHT[Math.floor(hash(dice, i >> 2, 4) * 6)]); // in cuts of four
  } else { add(K.head); for (let i = 2; i < TRAINS[type].cars; i++) add(K.coach); add(K.tail); }
  return { cars: out, long: at };
}

/** When a train crosses a tile's edge, 0 to CYCLE: hangs on where along the edge alone, and not steeply, for the two tiles' lines differ by a hand's breadth. */
const crossing = (along) => wrap(along * 1.9);

/**
 * How far a train's nose has come t seconds after it came in: the edge's pace while it passes there, then a
 * smooth hurry or delay so that it leaves `lasts` seconds later at the same pace. Much too early, it stops and waits.
 */
function runOf(L, long, v, lasts) {
  const x1 = Math.min(long, L * 0.4), t1 = x1 / v, T = lasts - t1, D = L - x1, brake = D / v;
  return (t) => {
    if (t <= t1) return v * t;
    if (t >= lasts) return L + v * (t - lasts);
    if (T > 2 * brake) { const s = t - t1, e = lasts - t; return s < brake ? x1 + v * s - (v * s * s) / (2 * brake) : e < brake ? L - v * e + (v * e * e) / (2 * brake) : x1 + D / 2; }
    const q = (t - t1) / T, q2 = q * q, q3 = q2 * q; return x1 + D * (3 * q2 - 2 * q3) + v * T * (2 * q3 - 3 * q2 + q);
  };
}

/** Adds trains, and the masts of the wire over them, to what trafficOf made: the same arrays, longer. */
export function addTrains(vt, m, u, region, traffic, { tile = [0, 0], tileM, wetAt = () => false } = {}) {
  const chains = railChains(vt, m).filter((c) => c.lenM > 30), points = [], rows = [], film = [], masts = []; if (!chains.length) return traffic;
  const base = traffic.points.length / 3, inside = (p) => p[0] >= 0 && p[1] >= 0 && p[0] <= tileM && p[1] <= tileM;
  /** Which way trains run at a place: on the side people here keep to among the tracks beside it, a single track always the same way. */
  const wayAt = (c, s) => {
    const p = place(c, s); let left = 0, right = 0;
    for (const o of chains) if (o !== c && o.cls === c.cls) { let best = 1e9, side = 0; for (let i = 1; i < o.pts.length; i++) { const a = o.pts[i - 1], b = o.pts[i], l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2)), dx = a[0] + (b[0] - a[0]) * t - p[0], dy = a[1] + (b[1] - a[1]) * t - p[1], d = Math.hypot(dx, dy); if (d < best) { best = d; side = -p[3] * dx + p[2] * dy; } } if (best < 17) { if (side > 0) right++; else left++; } }
    return left === right ? (p[2] * 0.83 + p[3] * 0.55 > 0 ? 1 : -1) : (right < left) === !region.left ? 1 : -1;
  };
  /** Where a chain that leaves the tile between s (inside) and s + step crosses its edge, in metres along that edge from the tile's corner. */
  const edgeAt = (c, s, step) => { let a = s, b = s + step; for (let i = 0; i < 24; i++) { const q = (a + b) / 2; if (inside(place(c, q))) a = q; else b = q; } const p = place(c, a); return Math.min(p[0], tileM - p[0]) < 0.02 ? p[1] : p[0] + 9; };
  for (const c of chains) {
    let from = 0, to = c.lenM; while (from < to && !inside(place(c, from))) from += 0.25; while (to > from && !inside(place(c, to))) to -= 0.25;
    const L = to - from, n = Math.max(2, Math.round(L / WAY_STEP)), first = base + points.length / 3; if (L < 30 || first + n >= 16384) continue;
    const opens = [!inside(place(c, 0)), !inside(place(c, c.lenM))], ways = [wayAt(c, from + 2), wayAt(c, to - 2)]; // does it go on beyond the tile, there and there
    const type = c.cls === 'rail' ? region.rail : 'metro', { v, top } = TRAINS[type];
    for (let i = 0; i <= n; i++) { const p = place(c, from + (L * i) / n); points.push(Math.round(p[0] * u), Math.round(p[1] * u), Math.round(liftAt(c, from + (L * i) / n, wetAt, inside) * 100)); }
    if (region.wire && c.cls === 'rail') for (let s = from + 25 - ((from + 25) % 55); s < to; s += 55) if (s > from && !c.decks.some(([a, b]) => s > a - 4 && s < b + 4)) { const p = place(c, s), q = wayAt(c, s) * (region.left ? -1 : 1); masts.push([p[0] * u, p[1] * u, -p[2] * q, -p[3] * q, K.mast + 0.5, 0, 0, 0]); }
    if (opens[0] && opens[1] ? ways[0] !== ways[1] : L < 260) continue;
    const way = opens[0] ? ways[0] : ways[1], p = place(c, (from + to) / 2), { cars, long } = consist(type, (p[2] * 0.83 + p[3] * 0.55) * way > 0 ? 1 : 2);
    const [comes, goes] = way > 0 ? opens : [opens[1], opens[0]], e0 = opens[0] && edgeAt(c, from, -0.25), e1 = opens[1] && edgeAt(c, to, 0.25), [at0, at1] = way > 0 ? [e0, e1] : [e1, e0]; let enter, lasts;
    if (comes && goes) { const x1 = Math.min(long, L * 0.4), least = x1 / v + (L - x1) / top; enter = crossing(at0); lasts = wrap(crossing(at1) - enter); while (lasts < least) lasts += CYCLE; }
    else { lasts = L / v; enter = comes ? crossing(at0) : goes ? wrap(crossing(at1) - lasts) : CYCLE * hash(Math.round(p[0]), Math.round(p[1])); }
    const x = runOf(L, long, v, lasts), ends = (comes ? 0 : BEGINS) | (goes ? 0 : ENDS);
    for (const [kind, back] of cars) for (let lag = 0; lag < 5; lag++) {
      const out = new Uint16Array(STRIDE); let seen = false;
      for (let j = 0; j < STRIDE; j++) { const t = lag * CYCLE + ((j - 1) * CYCLE) / FRAMES - enter, s = x(t) - back; if (t > -4 && s > 4 - TRACK.before && s < L + 60) { out[j] = Math.round((s + TRACK.before) * TRACK.scale); if (s > -2 && s < L + 2) seen = true; } }
      if (!seen) { if (lag * CYCLE - enter > lasts + long / v) break; continue; }
      rows.push([first, n, L / n, 0, hash(Math.round(back), 7) * 0.998, kind, lag, ends | (way < 0 ? BACK : 0)]); film.push(out);
    }
  }
  const join = (A, b, size) => { const out = new A.constructor(A.length + b.length * size); out.set(A); b.forEach((r, i) => out.set(r, A.length + i * size)); return out; };
  return { ...traffic, points: Int16Array.from([...traffic.points, ...points]), rows: join(traffic.rows, rows, ROW), track: join(traffic.track, film, STRIDE), masts, trainRows: rows.length };
}
