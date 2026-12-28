import { FORM } from '../homes/row.js';
import { solidsOf } from '../homes/solids.js';

/**
 * The bodies of a house, each a rectangle of walls under a roof of its own: out of the row of a home, where the shader of the homes draws them, or out of the
 * simple roofs a laser has told of it (numbers/laser/roof.js, laid into the frame of the front by lay.js). A mass:
 *
 *   { id, x0, x1, z0, z1      its walls, metres, x to the right of somebody on the street, z to him
 *     f, r, b, l              its sides: { y: height of the edge of its roof, t: rise over run of the slope over it, 0: a gable, over: how far the roof stands out } }
 *
 * settle() brings them to terms: what was measured or packed in steps lies some centimetres apart where a builder made one line, and a house cut out of such
 * bodies has slivers for walls and two boards in one place. Pure.
 */
export const SIDES = ['f', 'r', 'b', 'l'];
const EDGE = { f: ['z1', 1], b: ['z0', -1], r: ['x1', 1], l: ['x0', -1] }, ACROSS = { f: ['x0', 'x1'], b: ['x0', 'x1'], r: ['z0', 'z1'], l: ['z0', 'z1'] };
const LINE = 0.16, LEVEL = 0.13, PLANE = 0.09, SLOPE = 0.035; // m between walls, eaves and slopes that are one, and between pitches
const GAP = 0.65; // m; a lower roof that ends so near before a higher wall goes on to it

/** Where the wall of a side lies, and which way is out. */
export const wallAt = (m, s) => m[EDGE[s][0]];
/** Where the edge of its roof lies there. */
export const edgeAt = (m, s) => m[EDGE[s][0]] + EDGE[s][1] * m[s].over;
/** Height of a mass's roof at a place, beyond its edges -Infinity. */
export function heightAt(m, x, z) {
  let y = Infinity;
  for (const s of SIDES) { const [k, way] = EDGE[s], out = way * ((k[0] === 'x' ? x : z) - edgeAt(m, s)); if (out > 1e-6) return -Infinity; if (m[s].t) y = Math.min(y, m[s].y - out * m[s].t); }
  return y;
}
/** Does a place lie between the walls of a mass? */
export const within = (m, x, z) => x > m.x0 && x < m.x1 && z > m.z0 && z < m.z1;
const size = (m) => (m.x1 - m.x0) * (m.z1 - m.z0), long = (m, s) => m[ACROSS[s][1]] - m[ACROSS[s][0]];
/** m of a side one sees: the share of its edge that lies in no higher roof. */
function bare(m, s, all) {
  const [a, b] = ACROSS[s], at = edgeAt(m, s) - EDGE[s][1] * 0.02; let n = 0;
  for (let i = 0; i < 9; i++) { const u = m[a] + ((m[b] - m[a]) * (i + 0.5)) / 9, [x, z] = a === 'x0' ? [u, at] : [at, u], y = heightAt(m, x, z); if (!all.some((q) => q !== m && heightAt(q, x, z) > y + 0.05)) n++; }
  return n / 9;
}

/** Would the roof of a mass, without its slope on side s, still lie in higher ones as far as that slope goes? */
function sunk(m, s, all) {
  if (!SIDES.some((e) => e !== s && m[e].t)) return false; const without = { ...m, [s]: { ...m[s], t: 0 } }, [a, b] = ACROSS[s], [k, way] = EDGE[s], deep = Math.min((k[0] === 'x' ? m.x1 - m.x0 : m.z1 - m.z0) * 0.95, (m[b] - m[a]) / 2);
  for (const d of [0.02, 0.35, 0.7, 1]) for (const f of [0.02, 0.25, 0.5, 0.75, 0.98]) { const u = m[a] + (m[b] - m[a]) * f, v = m[k] - way * (0.02 + d * deep), [x, z] = a === 'x0' ? [u, v] : [v, u], y = heightAt(without, x, z); if (!all.some((q) => q !== m && heightAt(q, x, z) > y + 0.05)) return false; }
  return true;
}

/** The bodies of a row's home (homes/solids.js), over the ground of its sheet, which lies F under the floor. Null: a flat roof, another country, an old quarter. */
export function massesOf(rows, o, F) {
  const solids = solidsOf(rows, o); if (!solids) return null; const b = (i, n) => (rows[o + i] >>> (8 * n)) & 255, ids = ['main', ...(b(12, 2) & FORM.on ? ['garage'] : []), ...(b(12, 3) & FORM.on ? ['wing'] : []), 'rear'], out = [];
  for (const [i, s] of solids.entries()) {
    if (s.kind || s.lean || s.foot > -10 || i >= ids.length) break; if (s.top - s.eave < 0.1 || s.hw < 0.7 || s.hd < 0.6) { if (!i) return null; continue; }
    const t = (s.top - s.eave) / (s.along ? s.hd : s.hw), side = (slope) => ({ y: F + s.eave - s.over * t, t: slope ? t : 0, over: slope ? s.over : s.verge }), ends = side(s.hip), long_ = side(true);
    out.push({ id: ids[i], x0: s.x - s.hw, x1: s.x + s.hw, z0: s.z - s.hd, z1: s.z + s.hd, f: s.along ? long_ : ends, b: s.along ? { ...long_ } : { ...ends }, r: s.along ? { ...ends } : { ...long_ }, l: s.along ? { ...ends } : { ...long_ } });
  }
  return out.length ? out : null;
}

const EAVE = 0.38, VERGE = 0.3;
/**
 * The bodies under simple roofs: { along: its ridge runs along x, from to: its ends along the ridge, start end: where the ridge itself begins and ends, near far: its
 * gutters, ridge: where the ridge lies between them, top, low: heights over the floor at near, far, from and to }.
 */
export function massesOfRoofs(roofs, F) {
  const out = roofs.map((q) => {
    const slope = (run, low) => (run > 0.35 && q.top - low > 0.12 ? { y: F + low, t: (q.top - low) / run, over: EAVE } : { y: F + low, t: 0, over: VERGE });
    const near = slope(q.ridge - q.near, q.low[0]), far = slope(q.far - q.ridge, q.low[1]), from = slope(q.start - q.from, q.low[2]), to = slope(q.to - q.end, q.low[3]);
    const m = q.along ? { b: near, f: far, l: from, r: to } : { l: near, r: far, b: from, f: to }, [x0, x1, z0, z1] = q.along ? [q.from, q.to, q.near, q.far] : [q.near, q.far, q.from, q.to];
    return { id: 'body', x0: x0 + m.l.over, x1: x1 - m.r.over, z0: z0 + m.b.over, z1: z1 - m.f.over, top: F + q.top, ...m };
  }).filter((m) => SIDES.some((s) => m[s].t) && m.x1 - m.x0 > 0.5 && m.z1 - m.z0 > 0.5);
  // What is narrower than a room and stands out before the others is a scrap of a roof the laser could not place: as a wall it would be a chimney with windows.
  return out.filter((m) => { const w = m.x1 - m.x0, d = m.z1 - m.z0, low = Math.min(...SIDES.filter((s) => m[s].t).map((s) => m[s].y)) < F + 3.7; return w * d > (low ? 1.5 : 3) && (Math.min(w, d) > (low ? 0.8 : 1.35) || out.some((q) => q !== m && within(q, m.x0 + 0.1, m.z1) && within(q, m.x1 - 0.1, m.z1) && within(q, m.x0 + 0.1, m.z0) && within(q, m.x1 - 0.1, m.z0))); });
}

/** Values that lie nearer than `by` become one, the heaviest first. list: [{ v, w, put(v) }] */
function gather(list, by) { const kept = []; for (const q of list.sort((a, b) => b.w - a.w)) { const k = kept.reduce((p, v) => (Math.abs(v - q.v) < Math.abs((p ?? Infinity) - q.v) ? v : p), null); if (k !== null && Math.abs(k - q.v) < by) { if (k !== q.v) q.put(k); } else kept.push(q.v); } }

/** One line where a builder made one: slopes of one pitch, walls and eaves in line, roofs in one plane, a lower roof that goes on to the wall it leans on. Changes the masses, largest first. */
export function settle(masses) {
  const all = masses.sort((a, b) => size(b) - size(a)), sides = (f) => all.flatMap((m) => SIDES.filter((s) => f(m[s])).map((s) => [m, s]));
  // A pitch: the height in the middle of the slope stays.
  gather(sides((e) => e.t > 0).map(([m, s]) => ({ v: m[s].t, w: size(m), put(t) { const run = (s === 'f' || s === 'b' ? m.z1 - m.z0 : m.x1 - m.x0) / 4; m[s].y += (m[s].t - t) * run; m[s].t = t; } })), SLOPE);
  // Walls in one line; the roof over them moves along in its own plane.
  for (const axis of ['x', 'z']) gather(sides(() => true).filter(([, s]) => EDGE[s][0][0] === axis).map(([m, s]) => ({ v: wallAt(m, s), w: long(m, s) * (m.f.y > 4.5 ? 1.5 : 1), put(v) { const [k, way] = EDGE[s]; m[s].y -= m[s].t * way * (v - m[k]); m[k] = v; } })), LINE);
  // Slopes in one plane: the plane is told by its height at the zero of its axis.
  const planes = (by) => { for (const s of SIDES) for (const t of new Set(all.map((m) => m[s].t).filter(Boolean))) { const way = EDGE[s][1], zero = (m) => m[s].y + t * way * edgeAt(m, s); gather(all.filter((m) => m[s].t === t).map((m) => ({ v: zero(m), w: size(m), put(v) { m[s].y += v - zero(m); } })), by); } }; planes(PLANE);
  // Gutters at one height: the edge of the roof moves in its plane, as far as there is board under it, else the plane does.
  gather(sides((e) => e.t > 0).map(([m, s]) => ({ v: m[s].y, w: size(m), put(y) { const by = (m[s].y - y) / m[s].t; if (m[s].over + by > 0.18 && m[s].over + by < 0.62) m[s].over += by; m[s].y = y; } })), LEVEL);
  // Gutters that run in one line at one height hang in one line.
  for (const s of SIDES) for (const y of new Set(all.map((m) => (m[s].t ? m[s].y : null)))) if (y !== null) gather(all.filter((m) => m[s].t && m[s].y === y).map((m) => ({ v: edgeAt(m, s), w: size(m), put(v) { const over = m[s].over + EDGE[s][1] * (v - edgeAt(m, s)); if (over > 0.12 && over < 0.7) m[s].over = over; } })), LEVEL);
  for (const s of SIDES) gather(all.filter((m) => m[s].over > 0).map((m) => ({ v: edgeAt(m, s), w: size(m) + (m[s].t ? 1e3 : 0), put(v) { if (!m[s].t) m[s].over += EDGE[s][1] * (v - edgeAt(m, s)); } })), 0.06); // and a gable's board in the line of the gutter beside it
  planes(PLANE / 3); // what lies so near has to lie in one plane, or the two flicker
  // What leans on a higher house goes on into its wall, in the plane it has. A porch leans on its house, never the house on its porch.
  for (const m of all) for (const s of SIDES) {
    const [k, way] = EDGE[s], [a, b] = ACROSS[s], edge = edgeAt(m, s), at = (u, out) => (a === 'x0' ? [u, edge + way * out] : [edge + way * out, u]), u = [0.2, 0.5, 0.8].map((f) => m[a] + (m[b] - m[a]) * f); let to = null;
    for (const q of all) { if (q === m || q[a] > u[0] || q[b] < u[2]) continue; const back = { f: 'b', b: 'f', l: 'r', r: 'l' }[s], gap = way * (wallAt(q, back) - edge); if (gap < -0.06 || gap > GAP || all.some((p) => p !== m && p !== q && u.every((v) => within(p, ...at(v, gap / 2))))) continue; const high = Math.min(...u.map((v) => heightAt(q, ...at(v, gap + 0.05)) - heightAt(m, ...at(v, -0.02)))); if (high > (size(q) < size(m) ? 1.5 : 0.15)) { const w = wallAt(q, back) + way * 0.4; if (to === null || way * (w - to) < 0) to = w; } }
    if (to !== null) { m[s].y -= m[s].t * way * (to - edge); m[k] = to; m[s].over = 0; }
  }
  // A side that lies in a higher roof has no eave, and no hip where the whole end of the roof lies in there.
  for (const m of all) for (const s of SIDES) if (m[s].over && bare(m, s, all) === 0) { m[s].y += m[s].t * m[s].over; m[s].over = 0; if (m[s].t && sunk(m, s, all)) m[s].t = 0; }
  return all;
}

/** A mass as a body of a sheet (bodyOf in shell.js). */
export function bodyFrom(m) {
  const r = (v) => Math.round(v * 1e4) / 1e4, of = (f) => Object.fromEntries(SIDES.map((s) => [s, f(m[s])]).filter(([, v]) => v !== null)), at = [edgeAt(m, 'l'), edgeAt(m, 'b'), edgeAt(m, 'r'), edgeAt(m, 'f')].map(r);
  return { id: m.id, at, eave: of((e) => (e.t ? r(e.y) : null)), slope: of((e) => (e.t ? r(e.t) : null)), over: of((e) => r(e.over)), ...(m.foot && { foot: r(m.foot) }), ...(m.open && { open: true }) };
}
