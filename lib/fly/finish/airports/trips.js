import { hyp, onRunway, runwayAt } from './layout.js';
import { rounded } from './taxi.js';

/**
 * Ways over the ground for aircraft that come and go (plays.js): from the runway to a stand and from there to the runway,
 * along the mapped taxiways with curves an airliner can roll. Asked for one stand at a time, answered in the worker.
 * A way is [x, y, z, ...] every STEP metres of the nose wheel's path.
 */
export const STEP = 2;
const BACK = 240, ROOM = 115; // m: how far behind a stand its taxi lane may lie; how much of the lane one is pushed back onto

/** Every way as two directed ones, and who follows whom without turning on the spot. */
function net(f) {
  if (f.net) return f.net;
  const legs = [], from = new Map();
  for (const w of f.taxi.all) for (const back of [false, true]) {
    const p = back ? [...w.raw].reverse() : w.raw, n = p.length, one = (a, b) => { const l = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    const leg = { w, p, a: w.ends[back ? 1 : 0], b: w.ends[back ? 0 : 1], out: one(p[0], p[Math.min(n - 1, 1)]), into: one(p[Math.max(0, n - 2)], p[n - 1]) };
    legs.push(leg); if (from.has(leg.a)) from.get(leg.a).push(leg); else from.set(leg.a, [leg]);
  }
  return (f.net = { legs, from });
}
/** Cheapest chain of legs from any of `starts` ([leg, cost]) to one that `ends` accepts (returns its extra cost, or null). */
function route(f, starts, ends) {
  const { from } = net(f), cost = new Map(), before = new Map(), open = starts.map(([leg, c]) => { cost.set(leg, c); return [c, leg]; }), done = new Set();
  let best = null;
  for (let turn = 0; open.length && turn < 20000; turn++) {
    let k = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i;
    const [c, leg] = open.splice(k, 1)[0]; if (done.has(leg) || c > cost.get(leg)) continue; done.add(leg);
    if (best && c >= best[0]) break;
    const last = ends(leg); if (last !== null && (!best || c + last < best[0])) best = [c + last, leg];
    for (const next of from.get(leg.b) ?? []) {
      if (next.w === leg.w) continue;
      const bend = Math.acos(Math.min(1, Math.max(-1, leg.into[0] * next.out[0] + leg.into[1] * next.out[1]))); if (bend > 2.0) continue;
      const d = c + next.w.len * (next.w.runway ? 1.4 : 1) + (bend > 0.4 ? 60 * bend : 0); if (d < (cost.get(next) ?? Infinity)) { cost.set(next, d); before.set(next, leg); open.push([d, next]); }
    }
  }
  if (!best) return null;
  const chain = []; for (let l = best[1]; l; l = before.get(l)) chain.unshift(l);
  return chain;
}
/** Points at even steps, corners rounded, on the ground. */
function smooth(points, radius, height) {
  const p = points.filter((q, i) => !i || hyp(q[0] - points[i - 1][0], q[1] - points[i - 1][1]) > 0.5), thin = p.filter((q, i) => { if (!i || i === p.length - 1) return true; const [a, b] = [p[i - 1], p[i + 1]], u = Math.atan2(q[1] - a[1], q[0] - a[0]), v = Math.atan2(b[1] - q[1], b[0] - q[0]); return Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) > 0.012; });
  const r = rounded(thin, radius), out = []; let left = 0;
  for (let i = 1; i < r.length; i++) { const [ax, az] = r[i - 1], [bx, bz] = r[i], l = hyp(bx - ax, bz - az); for (; left < l; left += STEP) { const x = ax + ((bx - ax) * left) / l, z = az + ((bz - az) * left) / l, y = height(x, z); out.push(x, Number.isFinite(y) ? y : out.at(-2) ?? 0, z); } left -= l; }
  const [ex, ez] = r.at(-1), y = height(ex, ez); out.push(ex, Number.isFinite(y) ? y : out.at(-2) ?? 0, ez);
  return Float32Array.from(out);
}

/**
 * Over an apron without mapped lanes: the way from (x, z) round the stands to the nearest taxiway, cell by cell, then pulled
 * straight. -> { points, x, z, way } or null.
 */
const CELL = 12, FAR = 62; // m, cells
function across(f, x0, z0, skip) {
  if (!f.taken) { f.taken = new Set(); for (const s of f.stands) if (s.kind !== 'light') for (let b = -2; b <= s.length - 2; b += CELL * 0.6) for (let c = -s.span / 2 + 3; c <= s.span / 2 - 3; c += CELL * 0.6) f.taken.add(`${Math.round((s.x - s.ux * b - s.uz * c) / CELL)},${Math.round((s.z - s.uz * b + s.ux * c) / CELL)}`); }
  const i0 = Math.round(x0 / CELL), j0 = Math.round(z0 / CELL), W = FAR * 2 + 1, id = (i, j) => (j - j0 + FAR) * W + (i - i0 + FAR), open = (i, j) => f.edge.at(i * CELL, j * CELL) < -1.5 && !f.taken.has(`${i},${j}`);
  const cost = new Float64Array(W * W).fill(Infinity), from = new Int32Array(W * W).fill(-1); let ring = [[0, i0, j0]]; cost[id(i0, j0)] = 0; let goal = null;
  for (let turn = 0; ring.length && turn < 9000 && !goal; turn++) {
    let k = 0; for (let q = 1; q < ring.length; q++) if (ring[q][0] < ring[k][0]) k = q;
    const [c, i, j] = ring.splice(k, 1)[0]; if (c > cost[id(i, j)]) continue;
    const hit = f.taxi.index.nearest(i * CELL, j * CELL, CELL * 1.25, skip); if (hit && turn > 2) { goal = { i, j, hit }; break; }
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if ((!a && !b) || Math.abs(i + a - i0) > FAR || Math.abs(j + b - j0) > FAR || !open(i + a, j + b)) continue; const d = c + CELL * hyp(a, b) * (f.edge.at((i + a) * CELL, (j + b) * CELL) > -10 ? 1.7 : 1), n = id(i + a, j + b); if (d < cost[n] - 0.01) { cost[n] = d; from[n] = id(i, j); ring.push([d, i + a, j + b]); } }
  }
  if (!goal) { across.seen = cost.reduce((n, c) => n + (c < Infinity), 0); return null; }
  const cells = []; for (let n = id(goal.i, goal.j); n >= 0; n = from[n]) cells.unshift([((n % W) - FAR + i0) * CELL, (Math.floor(n / W) - FAR + j0) * CELL]);
  cells[0] = [x0, z0]; cells.push([goal.hit[2], goal.hit[3]]);
  const free = ([ax, az], [bx, bz]) => { const n = Math.ceil(hyp(bx - ax, bz - az) / 5); for (let t = 1; t < n; t++) { const x = ax + ((bx - ax) * t) / n, z = az + ((bz - az) * t) / n; if (f.edge.at(x, z) > -1 || f.taken.has(`${Math.round(x / CELL)},${Math.round(z / CELL)}`)) return false; } return true; }, points = [cells[0]];
  for (let i = 0; i < cells.length - 1;) { let k = cells.length - 1; while (k > i + 1 && !free(cells[i], cells[k])) k--; points.push(cells[k]); i = k; }
  // Room to stand in after the push, on the apron behind the first stretch.
  const l = hyp(points[1][0] - x0, points[1][1] - z0) || 1, vx = (points[1][0] - x0) / l, vz = (points[1][1] - z0) / l; let back = ROOM; while (back > 45 && !free([x0, z0], [x0 - vx * back, z0 - vz * back])) back -= 10;
  return { points, back: back > 45 ? [x0 - vx * back, z0 - vz * back] : null, x: goal.hit[2], z: goal.hit[3], way: f.taxi.all[goal.hit[1]] };
}
export const seen = () => across.seen;
const why = (reason) => { planTrip.reason = reason; return null; };
/** stand: number of the stand; runway, end: who lands and takes off there comes in over that end. -> { come, go, exit, hold } or null. */
export function planTrip(f, height, { stand, runway, end }) {
  const s = f.stands[stand], r = f.runways[runway], { legs } = net(f), lead = new Set([...(f.stands.leads ?? [])].map((i) => f.taxi.ways[i]));
  // The taxi lane behind the stand: where the line from its nose straight back meets one.
  let at = null;
  const skip = (i) => lead.has(f.taxi.all[i]);
  for (let d = s.length * 0.75; d < BACK && !at; d += 2) { const x = s.x - s.ux * d, z = s.z - s.uz * d; if (f.edge.at(x, z) > 1.5) break; const q = f.taxi.index.nearest(x, z, 3.5, skip); if (q && Math.abs((q[4] * s.ux + q[5] * s.uz) / hyp(q[4], q[5])) < 0.94) at = { x: q[2], z: q[3], way: f.taxi.all[q[1]] }; }
  // None straight behind: across the open apron to the nearest one.
  if (!at) at = across(f, s.x - s.ux * (s.length + 16), s.z - s.uz * (s.length + 16), skip);
  if (!at) return why('no lane');
  const cut = (leg, first) => { // the part of a leg before (first) or after the point at the lane
    let k = 0, best = 1e9; for (let i = 1; i < leg.p.length; i++) { const [ax, az] = leg.p[i - 1], [bx, bz] = leg.p[i], l = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.min(1, Math.max(0, ((at.x - ax) * (bx - ax) + (at.z - az) * (bz - az)) / l)), d = hyp(ax + (bx - ax) * t - at.x, az + (bz - az) * t - at.z); if (d < best) { best = d; k = i; } }
    return first ? [...leg.p.slice(0, k), [at.x, at.z]] : [[at.x, at.z], ...leg.p.slice(k)];
  };
  const run = (p) => p.reduce((q, c, i) => (i ? q + hyp(c[0] - p[i - 1][0], c[1] - p[i - 1][1]) : 0), 0), here = legs.filter((l) => l.w === at.way);
  /** The lane as one comes along leg l to the point, at least ROOM of it, over junctions straight on. */
  const before = (l) => { let p = cut(l, true), first = l; for (let turn = 0; turn < 8 && run(p) < ROOM; turn++) { const c = first, q = legs.filter((o) => o.b === c.a && o.w !== c.w && !o.w.runway).map((o) => [o.into[0] * c.out[0] + o.into[1] * c.out[1], o]).sort((u, v) => v[0] - u[0])[0]; if (!q || q[0] < 0.6) break; p = [...q[1].p.slice(0, -1), ...p]; first = q[1]; }
    for (let d = 0, i = p.length - 1; i > 0; i--) { const [ax, az] = p[i - 1], [bx, bz] = p[i], l = hyp(bx - ax, bz - az); if (d + l > ROOM) { const t = (ROOM - d) / l; return [[bx + (ax - bx) * t, bz + (az - bz) * t], ...p.slice(i)]; } d += l; }
    return p; };
  const lane = new Map(here.map((l) => [l, before(l)])), room = at.points ? (at.back ? here : []) : here.filter((l) => run(lane.get(l)) > ROOM * 0.7), sOf = (p) => { const [q] = runwayAt(r, ...p); return end ? r.len - q : q; }, on = (p) => Math.abs(runwayAt(r, ...p)[1]) < 2, mine = (l) => l.w.runway === runway + 1;
  // Out: from the lane, either way, onto the runway near the end one starts from.
  const goes = route(f, room.map((l) => [l, l.w.len * 0.5]), (l) => { if (l.w.runway || !on(l.p.at(-1))) return null; const q = sOf(l.p.at(-1)); return q < r.len * 0.3 ? q * 2 : null; });
  // In: from a runway exit well past the touchdown, to the lane.
  const wants = Math.min(1750, r.len * 0.62), comes = route(f, legs.filter((l) => !l.w.runway && !mine(l) && on(l.p[0]) && sOf(l.p[0]) > r.len * 0.36 && sOf(l.p[0]) < r.len - 60).map((l) => { const way = end ? [-r.ux, -r.uz] : [r.ux, r.uz], back = l.out[0] * way[0] + l.out[1] * way[1] < -0.45; return [l, l.w.len + Math.abs(sOf(l.p[0]) - wants) * 0.45 + (back ? 700 : 0)]; }), (l) => (l.w === at.way ? 0 : null));
  if (!goes || !comes) return why(!goes ? (room.length ? 'no way out' : 'no room') : 'no way in');
  const nose = [s.x, s.z], radius = f.spec.radius * 0.8, a = comes.at(-1), b = goes[0], start = sOf(goes.at(-1).p.at(-1)), exit = sOf(comes[0].p[0]), line = (q) => onRunway(r, end ? r.len - q : q, 0);
  const join = at.points ? [...[...at.points].reverse().slice(1), nose] : [nose], push = at.points ? [at.back, at.points[0], nose] : [...lane.get(b), nose];
  const come = [line(Math.max(0, exit - 260)), ...comes.slice(0, -1).flatMap((l) => l.p), ...cut(a, true), ...join];
  const go = [...(at.points ? [at.back, ...at.points.slice(0, -1)] : lane.get(b).slice(0, -1)), ...cut(b, false), ...goes.slice(1).flatMap((l) => l.p), line(Math.min(r.len, start + 90)), line(Math.min(r.len, start + 260))];
  // Pushed back, one stands on the lane beyond the stand, looking along the way out: the way in from that side, backwards.
  const g = smooth(go, radius, height), keep = f.spec.hold; let hold = 0;
  for (let i = 0; i < g.length; i += 3) { const [q, c] = runwayAt(r, g[i], g[i + 2]); if (Math.abs(c) < keep && q > -keep && q < r.len + keep) { hold = i / 3; break; } }
  return { stand, runway, end, come: smooth(come, radius, height), go: g, push: smooth(push, radius, height), exit, start, hold };
}
export const tripBuffers = (t) => (t ? [t.come.buffer, t.go.buffer, t.push.buffer] : []);
