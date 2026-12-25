import { crossingHalf, hash, place } from './streets.js';

/**
 * The traffic of one tile, driven once and then played back for ever. Every
 * lane is simulated in the worker with its signals over whole cycles until it
 * repeats (car following: Treiber's intelligent driver); what is kept is where
 * each car stands at FRAMES even moments of one cycle. The graphics card reads
 * that like a film (traffic-state.js), so a moving city costs the main thread
 * nothing, and queues, platoons and gaps are the ones real streets have.
 */
export const CYCLE = 90, FRAMES = 60, STRIDE = 64, WAY_STEP = 8, ROW = 8;
/**
 * A car's film is STRIDE numbers: the moment before the cycle, its FRAMES, and two after it. A place on the
 * way is stored in sixteenths of a metre, 64 m further on so that a car may begin before the way does; 0 means not there.
 */
export const TRACK = { scale: 16, before: 64 };
/** What the flags of a row say: its way begins or ends inside the tile, so the car grows and shrinks there; it drives against the way; it comes or goes at the turn of the cycle. */
export const BEGINS = 1, ENDS = 2, BACK = 4, COMES = 8, GOES = 16;

/** Kinds of still things beside the vehicles. */
export const SIGNAL = 14, LAMP = 15;
const DT = 0.75, GHOST = 48, YELLOW = 3, CLEAR = 2;
//  by rank:       -  minor tertiary secondary primary trunk motorway
const SPEED = [0, 9, 11, 12.5, 13.5, 20.5, 26];
/** Cars a lane and cycle at the busiest hour, in the middle of a city and in the country. */
const FLOW = { town: [0, 6, 8, 11, 14.5, 23, 56], open: [0, 0.5, 2, 4, 6.5, 15, 30] };
/** Vehicles: car, large car, van, lorry, bus, pickup, tractor, trailer; boats at a dock; what stands in a port; from 16 on what runs on rails (rails.js). Lengths as in vehicle-models.js, a tractor with its trailer. */
export const KIND_OF = { car: 0, suv: 1, van: 2, lorry: 3, bus: 4, pickup: 5, tractor: 6, trailer: 7, launch: 8, sloop: 9, cruiser: 10, stack: 11, highStack: 12, crane: 13, coach: 16, head: 17, tail: 18, engine: 19, boxcar: 20, well: 21, tank: 22, hopper: 23, mast: 24, person: 25, parasol: 26, block: 27 };
export const LONG = [4.6, 4.9, 5.7, 8.6, 12.2, 5.8, 21, 14.6, 7.4, 11.2, 16.5, 12.2, 12.2, 112, 1, 1, 25, 25.6, 25.6, 22.3, 17.4, 19.4, 17.2, 16.4, 0.4, 0.42, 2.3];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function kindOf(r, rank, region) {
  const mix = region.vehicles ?? [0.5, 0.26, 0.11, 0.05, 0.03, 0.04, 0.01], heavy = [1, 1, 1, 1, rank > 1 && rank < 6 ? 1 : 0.1, 1, rank > 5 ? 6 : rank > 4 ? 3 : 0];
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += mix[i] * heavy[i];
  for (let i = 0, at = r * sum; i < 7; i++) { at -= mix[i] * heavy[i]; if (at < 0) return i; }
  return 0;
}

/**
 * The junctions of a tile: crossings within 26 m of one another are one, and all
 * its streets obey one rhythm, led by the biggest (else the one that runs most
 * north and south). Each crossing of a chain gets its junction as `q.node`:
 * { from, green } for who runs with the leader, the rest of the cycle for who
 * crosses it, or no lights at all (sign).
 */
function setJunctions(chains, origin, denseAt) {
  const cells = new Map(), R = 26, key = (x, y) => x * 4096 + y, drives = (o) => o.cls !== 'service' && o.cls !== 'motorway' && !o.ramp;
  for (const c of chains) if (drives(c)) for (const q of c.cross) {
    q.node = null; if (!drives(chains[q.other])) continue;
    const p = place(c, clamp(q.s, 0, c.lenM)), i = Math.floor(p[0] / R) + 8, j = Math.floor(p[1] / R) + 8;
    for (let y = j - 1; y <= j + 1 && !q.node; y++) for (let x = i - 1; x <= i + 1 && !q.node; x++) q.node = (cells.get(key(x, y)) ?? []).find((n) => Math.hypot(n.x - p[0], n.y - p[1]) < R) ?? null;
    if (!q.node) { q.node = { x: p[0], y: p[1], roads: [] }; (cells.get(key(i, j)) ?? cells.set(key(i, j), []).get(key(i, j))).push(q.node); }
    q.node.roads.push({ c, s: q.s, dir: [p[2], p[3]] });
  }
  for (const list of cells.values()) for (const n of list) {
    const lead = n.roads.reduce((a, b) => (b.c.rank > a.c.rank || (b.c.rank === a.c.rank && Math.abs(b.dir[1]) > Math.abs(a.dir[1])) ? b : a)), d = lead.dir;
    const across = Math.max(0, ...n.roads.filter((r) => Math.abs(r.dir[0] * d[0] + r.dir[1] * d[1]) < 0.7).map((r) => r.c.rank)), big = lead.c.rank;
    n.dir = d; n.lead = lead.c;
    n.sign = !across || !((big >= 2 && denseAt(n.x, n.y)) || (big >= 3 && across >= 2));
    if (n.sign) continue;
    // The lights of a one-way street follow one another at the speed of its traffic: a green wave, as on the avenues of New York. A road with both ways, or with its other half beside it, favours one of them.
    const twin = lead.c.oneway && n.roads.some((r) => r.c.cross.some((q) => { const t = chains[q.other]; if (t === lead.c || !t.oneway || t.cls !== lead.c.cls || Math.abs(q.s - r.s) > 45) return false; const p = place(r.c, clamp(q.s, 0, r.c.lenM)), k = t.cross.find((w) => chains[w.other] === r.c), e = k && place(t, clamp(k.s, 0, t.lenM)); return e && Math.hypot(e[0] - p[0], e[1] - p[1]) < 9 && e[2] * d[0] + e[3] * d[1] < -0.8; }));
    const turn = (twin || !lead.c.oneway) && d[0] * 0.6 - d[1] < 0 ? -1 : 1;
    n.from = (((origin[0] + n.x) * d[0] + (origin[1] + n.y) * d[1]) * turn) / (big > 4 ? 19 : 11.6); n.green = CYCLE * (big - across > 1 ? 0.56 : 0.5) - YELLOW;
  }
}

/**
 * Where the cars of a street stop: [{ at, far, from, green } | { at, sign }], metres along
 * the direction of travel; far: across the junction, where the lights hang.
 */
function stopsOf(chains, c, way) {
  const groups = [], out = [];
  if (c.ramp) return out;
  for (const q of [...c.cross].sort((a, b) => a.s - b.s)) {
    if (!q.node) continue;
    const last = groups.at(-1);
    if (last && (q.node === last.at(-1).node || q.s - last.at(-1).s < 34)) last.push(q); else groups.push([q]);
  }
  for (const g of groups) {
    const first = way > 0 ? g[0] : g.at(-1), last = way > 0 ? g.at(-1) : g[0], n = g.find((q) => !q.node.sign)?.node ?? first.node, reach = crossingHalf(chains, c, first, 0) + 6;
    const at = way > 0 ? first.s - reach : c.lenM - first.s - reach, far = (way > 0 ? last.s : c.lenM - last.s) + reach - 5;
    if (at < -GHOST + 8) continue;
    const p = place(c, clamp(first.s, 0, c.lenM)), along = Math.abs(p[2] * n.dir[0] + p[3] * n.dir[1]) > 0.7;
    if (n.sign) { if (!along) out.push({ at, sign: true }); } else out.push(along ? { at, far, from: n.from, green: n.green } : { at, far, from: n.from + n.green + YELLOW + CLEAR, green: CYCLE - n.green - 2 * (YELLOW + CLEAR) });
  }
  return way > 0 ? out : out.reverse();
}

/** Metres of clearance a bridge gives its road at s, by the rule of the drawn decks (worker/ground-bridges.js); 0 on the ground, negative on the lower of two decks. For bridges too far to be drawn. */
export function liftAt(c, s, wetAt, inside) {
  const deck = c.decks.find(([a, b]) => s >= a && s <= b); if (!deck) return 0;
  const [a, b] = deck, long = b - a;
  if (deck[2] === undefined) { let wet = 0; for (let q = a + 10; q < b; q += 20) if (wetAt(...place(c, q))) wet += 20; deck[2] = wet > 20 ? Math.min(45, Math.max(6, 5.5 + 0.035 * wet)) * (c.rank > 3 ? 1 : 0.6) : long < 25 ? 2.5 : 5.5; }
  const ramp = Math.min(deck[2] / 0.06, long * 0.45), ease = (t) => { const q = clamp(t, 0, 1); return q * q * (3 - 2 * q); };
  const up = a < 1 && !inside(place(c, 0)) ? 1 : ease((s - a) / ramp), down = b > c.lenM - 1 && !inside(place(c, c.lenM)) ? 1 : ease((b - s) / ramp);
  return (deck.low ? -1 : 1) * Math.max(0.02, deck[2] * up * down);
}

/** How fast each part of a way may be driven: corners are taken at 2.4 m/s2, and braked for in time. */
function limitsOf(c, way, v0) {
  const n = Math.max(1, Math.ceil(c.lenM / WAY_STEP)), out = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const s = clamp(i * WAY_STEP, 0, c.lenM), a = place(c, Math.max(0, s - 9)), b = place(c, Math.min(c.lenM, s + 9)), bend = Math.acos(clamp(a[2] * b[2] + a[3] * b[3], -1, 1));
    out[way > 0 ? i : n - i] = Math.min(v0, Math.max(3.5, Math.sqrt((2.4 * 18) / Math.max(1e-3, bend))));
  }
  for (let i = n - 1; i >= 0; i--) out[i] = Math.min(out[i], Math.sqrt(out[i + 1] ** 2 + 2 * 1.6 * WAY_STEP));
  return out;
}

export const wrap = (t) => t - CYCLE * Math.floor(t / CYCLE);

/**
 * One lane over whole cycles, until the next is like the last. enter: moments of
 * the cycle at which a car arrives; long: its length. Returns the cars seen in
 * one cycle, [{ car, lag, flags, at: Float32Array(FRAMES + 1) }] with NaN where it is
 * not there, or null when the lane fills up instead of settling.
 */
function drive(lenM, limits, stops, enter, long) {
  const every = Math.round(CYCLE / FRAMES / DT), steps = FRAMES * every, cars = [], order = enter.map((_, i) => i).sort((a, b) => enter[a] - enter[b]), lastLimit = limits.length - 1;
  const who = (cycle) => cars.map((q) => `${q.car}.${cycle - q.born}`).join();
  const waiting = [];
  for (let cycle = 0; cycle < 7; cycle++) {
    const seen = [], begin = who(cycle);
    let next = 0;
    for (let step = 0; step <= steps; step++) {
      const t = step * DT, frame = step % every ? -1 : step / every;
      if (frame >= 0) for (const q of cars) { if (q.film?.cycle !== cycle) seen.push(q.film = { cycle, car: q.car, lag: cycle - q.born, flags: 0, at: new Float32Array(FRAMES + 1).fill(NaN) }); q.film.at[frame] = q.x; }
      if (step === steps) break;
      while (next < order.length && enter[order[next]] < t + DT) waiting.push(order[next++]);
      const last = cars.at(-1);
      if (waiting.length && (!last || last.x - last.long > -GHOST + 9)) { const car = waiting.shift(), v = Math.min(limits[0], last ? Math.max(2, last.v + 1.5) : 99); cars.push({ car, born: cycle, x: -GHOST - v * Math.max(0, enter[car] - t), v, long: long[car], stop: 0, held: 0, film: null }); }
      let ahead = 1e5, pace = 0; // the tail of the car in front, and its speed
      for (let i = 0; i < cars.length; i++) {
        const q = cars[i], v = q.v, x = q.x, cell = (x / WAY_STEP + 0.5) | 0, top = limits[cell < 0 ? 0 : cell > lastLimit ? lastLimit : cell];
        let gap = ahead - x, dv = v - pace;
        while (q.stop < stops.length && stops[q.stop].at < x - 0.5) { q.stop++; q.held = 0; }
        const s = stops[q.stop], d = s ? s.at - x : 1e4;
        if (d < 130) {
          let shut;
          if (s.sign) { if (d < 2.5 && v < 0.5) q.held += DT; shut = q.held < 1.8; } else shut = d > (v * v) / 7 - 1 && wrap(t - s.from) > s.green;
          if (shut && d + 1.8 < gap) { gap = d + 1.8; dv = v; }
        }
        const near = Math.max(1.4, 2 + v * 1.15 + (v * dv) / 3.9) / Math.max(0.4, gap), r = (v / top) * (v / top);
        const to = Math.max(0, v + Math.max(-6, 1.9 * (1 - r * r - near * near)) * DT);
        q.v = to; q.x = x + Math.max(0, Math.min((v + to) * 0.5 * DT, gap - 0.6));
        ahead = q.x - q.long; pace = to;
      }
      while (cars.length && cars[0].x > lenM + GHOST) cars.shift();
    }
    // Settled: who stands on the lane at the end is who stood there at the start, one cycle on, at nearly the same place.
    const same = begin === who(cycle + 1), miss = same ? Math.max(0, ...seen.map((r) => Math.abs(nextOf(seen, r)?.at[0] - r.at[FRAMES] || 0))) : 1e9;
    if (cycle && (miss < (cycle < 3 ? 6 : 16) || cycle === 5)) return seen;
    if (waiting.length > enter.length * 0.6) return null;
  }
  return null;
}
/**
 * When the cars of a motorway's lane cross a tile's edge: the same moments on
 * both sides, for they hang on the place alone. p: where, in tiles; n: how many a cycle.
 */
function crossingTimes(p, lane, n) {
  const seed = Math.round(p[0] * 300) * 19301 + Math.round(p[1] * 300), first = hash(seed, lane, 21);
  return Array.from({ length: n }, (_, i) => wrap(CYCLE * (first + (i + 0.75 * hash(seed, lane, 22 + i)) / n)));
}
/** Hurries or holds the cars a little on their last stretch, so that each leaves at the moment the next tile's car comes. */
function meet(rows, lenM, times) {
  const out = new Map(); // car -> when its nose is at the edge, and its speed there
  for (const r of rows) for (let i = 1; i <= FRAMES; i++) if (r.at[i - 1] < lenM && r.at[i] >= lenM) out.set(r.car, [((i - 1 + (lenM - r.at[i - 1]) / (r.at[i] - r.at[i - 1])) * CYCLE) / FRAMES, ((r.at[i] - r.at[i - 1]) * FRAMES) / CYCLE]);
  if (out.size !== times.length) return;
  const cars = [...out].sort((a, b) => a[1][0] - b[1][0]), want = [...times].sort((a, b) => a - b), near = (d) => wrap(d + CYCLE / 2) - CYCLE / 2;
  let best = null;
  for (let turn = 0; turn < want.length; turn++) { const late = cars.map(([, [t]], i) => near(want[(i + turn) % want.length] - t)), worst = Math.max(...late.map(Math.abs)); if (!best || worst < best.worst) best = { worst, late }; }
  if (best.worst > 7) return;
  cars.forEach(([car, [, v]], i) => { for (const r of rows) if (r.car === car) for (let f = 0; f <= FRAMES; f++) { const w = clamp((r.at[f] - lenM * 0.35) / (lenM * 0.65), 0, 1); if (w > 0) r.at[f] -= v * best.late[i] * w * w * (3 - 2 * w); } });
}

const nextOf = (rows, r) => rows.find((n) => n.car === r.car && n.lag === r.lag + 1);

/** The end of a car's film runs into the beginning of its next one. Where there is none, the car leaves or comes by itself. */
function close(rows) {
  for (const r of rows) {
    const n = nextOf(rows, r), miss = n ? n.at[0] - r.at[FRAMES] : NaN;
    if (Number.isFinite(miss) && Math.abs(miss) < 16) for (let i = 0; i <= FRAMES; i++) { const w = Math.max(0, (i - FRAMES * 0.25) / (FRAMES * 0.75)); r.at[i] += miss * w * w * (3 - 2 * w); }
    else if (!Number.isNaN(r.at[FRAMES])) { r.flags |= GOES; if (n) n.flags |= COMES; }
    if (r.lag > 0 && !Number.isNaN(r.at[0]) && !rows.some((q) => q.car === r.car && q.lag === r.lag - 1)) r.flags |= COMES;
  }
  return rows;
}

/**
 * { points: Int16 x z of every way, WAY_STEP metres apart (kit units), and how high a bridge carries it there (cm, 0 on the ground),
 *   rows: Float32, ROW a car: first point, segments, metres a segment, metres to the right of the centre line, dice 0..1, kind, cycles since it entered, flags,
 *   track: Uint16, STRIDE a car,
 *   signals: rows of still things, x z heading | kind, start of green, -, seconds of green }
 * origin: the tile's corner in metres, the same for all tiles around, so that the lights of a street fit together.
 * tile: its number on the map. metroAt: how busy the wider area is, 0 to 1.
 */
export function trafficOf(chains, u, region, districtAt, { origin = [0, 0], tile = [0, 0], tileM, wetAt = () => false, metroAt = () => 1, most = 12288 } = {}) {
  const t0 = performance.now(), points = [], rows = [], films = [], signals = [], hand = region.left ? -1 : 1, inside = (p) => p[0] >= 0 && p[1] >= 0 && p[0] <= tileM && p[1] <= tileM;
  setJunctions(chains, origin, (x, y) => districtAt(x, y) > 0.18);
  const roads = chains.filter((c) => c.rank && c.lenM > 40).sort((a, b) => b.rank - a.rank || b.lenM - a.lenM);
  for (const c of roads) {
    // Only what lies in this tile: beyond its edge the neighbour's cars go on.
    let from = 0, to = c.lenM;
    while (from < to && !inside(place(c, from))) from += 0.25;
    while (to > from && !inside(place(c, to))) to -= 0.25;
    const lenM = to - from; if (lenM < 40) continue;
    const mid = place(c, (from + to) / 2), townAt = (p) => clamp((districtAt(p[0], p[1]) - 0.05) / 0.22, 0, 1), town = townAt(mid);
    const half = c.widthM / 2, left = -half + (c.park === 2 ? 2.1 : 0), right = half - (c.park ? 2.1 : 0), lane = (right - left) / c.lanes;
    const n = Math.max(2, Math.round(lenM / WAY_STEP)), first = points.length / 3;
    if (first + n >= 32768) break;
    for (let i = 0; i <= n; i++) { const p = place(c, from + (lenM * i) / n); points.push(Math.round(p[0] * u), Math.round(p[1] * u), Math.round(liftAt(c, from + (lenM * i) / n, wetAt, inside) * 100)); }
    const busyAt = (p) => (c.rank > 3 ? Math.max(townAt(p), 0.8 * metroAt(p[0], p[1])) : townAt(p)), flowAt = (p) => Math.round(FLOW.open[c.rank] + ((FLOW.town[c.rank] - FLOW.open[c.rank]) * Math.round(busyAt(p) * 3)) / 3); // in steps, so that it seldom changes between two edges
    const flow = (FLOW.open[c.rank] + (FLOW.town[c.rank] - FLOW.open[c.rank]) * busyAt(mid)) * (c.ramp ? 0.45 : 1), v0 = SPEED[c.rank] * (c.ramp ? 0.6 : 1) * (1 + 0.15 * (1 - town));
    const id = Math.floor(hash(Math.round(mid[0]), Math.round(mid[1]), 3) * 1e6);
    for (const way of c.oneway ? [1] : [1, -1]) {
      const stops = stopsOf(chains, c, way).map((s) => ({ ...s, at: s.at - (way > 0 ? from : c.lenM - to) })).filter((s) => s.at > -GHOST + 8), limits = limitsOf(c, way, v0).slice(Math.floor((way > 0 ? from : c.lenM - to) / WAY_STEP));
      const ends = (inside(place(c, 0)) ? (way > 0 ? BEGINS : ENDS) : 0) | (inside(place(c, c.lenM)) ? (way > 0 ? ENDS : BEGINS) : 0);
      // A motorway goes on beyond the tile: both sides of the edge know the same cars.
      const edge = c.rank > 5 && c.oneway && !c.ramp && ((s) => { const p = place(c, s); return [tile[0] + p[0] / tileM, tile[1] + p[1] / tileM]; });
      for (const s of stops) if (!s.sign) for (const off of c.lanes > 2 ? [half * hand * way, 0] : [half * hand * way]) {
        const at = clamp(way > 0 ? s.far + from : to - s.far, 0, c.lenM), p = place(c, at, off);
        if (inside(p)) signals.push([p[0] * u, p[1] * u, -p[2] * way, -p[3] * way, SIGNAL, wrap(s.from), 0, s.green]);
      }
      for (let l = 0; l < c.lanes; l++) {
        const side = left + lane * (l + 0.5);
        if (!c.oneway && c.lanes > 1 && (side * hand > 0 ? 1 : -1) !== way) continue;
        if (!c.oneway && c.lanes === 1 && way < 0) continue;
        const dice = (i, j) => hash(id + l * 7 + (way > 0 ? 0 : 3), i, j), slow = side * hand * way > 0 ? Math.abs(side) / half : 0;
        const pace = limits.map((q) => q * (0.94 + 0.1 * dice(0, 6)));
        let count = edge && !(ends & BEGINS) ? flowAt(place(c, from)) : Math.floor(flow * (0.75 + 0.5 * dice(0, 1)) + dice(0, 2)), film = null, long, kinds;
        for (let tries = 0; tries < 4 && count > 0 && !film; tries++, count = Math.floor(count * 0.8)) {
          // Cars come as the last green light let them go: most of them close together.
          const enter = [], spread = c.rank > 5 || c.ramp ? 1 : 0.62, start = CYCLE * dice(1, 3);
          if (edge && !(ends & BEGINS)) enter.push(...crossingTimes(edge(from), l, count).map((t) => wrap(t - GHOST / pace[0]))); else for (let i = 0; i < count; i++) enter.push(wrap(start + CYCLE * spread * ((i + 0.85 * dice(i, 4)) / count)));
          kinds = enter.map((_, i) => { const k = kindOf(dice(i, 5), c.rank, region); return k > 5 && c.lanes > 2 && slow < 0.3 ? 0 : k; }); long = kinds.map((k) => LONG[k]);
          film = drive(lenM, pace, stops, enter, long);
        }
        if (!film) continue;
        if (edge && !(ends & ENDS)) meet(film, lenM, crossingTimes(edge(to), l, flowAt(place(c, to))));
        for (const r of close(film)) {
          const kind = kinds[r.car], seed = dice(r.car, 7);
          const put = (k, back) => { rows.push([first, n, lenM / n, side + (dice(r.car, 8) - 0.5) * Math.min(0.5, lane - 2.6), seed, k, r.lag, r.flags | ends | (way < 0 ? BACK : 0)]); films.push([r, back, film]); };
          put(kind, LONG[kind] / 2);
          if (kind === KIND_OF.tractor) put(KIND_OF.trailer, 6.2 + LONG[7] / 2);
        }
      }
    }
  }
  const n = Math.min(most, rows.length), out = new Float32Array(n * ROW), track = new Uint16Array(n * STRIDE);
  for (let i = 0; i < n; i++) {
    out.set(rows[i], i * ROW);
    const [r, back, film] = films[i], after = nextOf(film, r), before = film.find((q) => q.car === r.car && q.lag === r.lag - 1);
    for (let j = 0; j < STRIDE; j++) {
      const f = j - 1, x = f < 0 ? before?.at[FRAMES - 1] : f <= FRAMES ? r.at[f] : after?.at[f - FRAMES];
      track[i * STRIDE + j] = x === undefined || Number.isNaN(x) ? 0 : clamp(Math.round((x - back + TRACK.before) * TRACK.scale), 1, 65535);
    }
  }
  return { points: Int16Array.from(points), rows: out, track, signals, ms: performance.now() - t0 };
}
