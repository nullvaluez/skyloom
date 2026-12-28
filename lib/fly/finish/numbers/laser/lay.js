import { split } from '../fit.js';
import { inside } from '../open.js';

/**
 * The simple roofs of a house (roof.js) as the four bodies the row of a home can hold (homes/row.js): each a rectangle of walls under a gable or a hip of one slope,
 * with a height, a slope and a place of its own. The ridges, slopes and heights stay as measured; what cannot be said so (a side that reaches farther down, a hip
 * at one end only) is said in the way that comes nearest, and of ten roofs the four are taken that tell most of the whole. What a tree hid from the laser the outline
 * knows: there the bodies reach to its walls, or a further one stands under a roof like the others; and none stands where neither of the two has a house. Pure.
 *
 *   bodiesOf(laser, ring)  ->  [{ dir, hip, s, half, from, to, ridge, top }], once, beside the solver (roofs.jobs.js), and kept with the roofs (keep.js): numbers as roof.js has them, half: m from the ridge to either gutter, s: the slope
 *   layRoofs(laser, { x, y, fx, fy })  ->  { fx, fy, x, z, bodies: [{ x, z, w, d, along, hip, low, top, s }], roofs, at } or null
 *
 * laser: { turn, x, z, roofs, land, off, bodies } in metres of the tile; ring: the outline as it was drawn, or null; off: how far the house lies beside that. x, y: the middle of the home, fx, fy: where its front looks.
 * What layRoofs gives is in the frame of the front (x to the right of somebody on the street who looks at the house, z towards him), which is turned to the axes the laser has found; bodies: whoever is seen
 * most first, their outer edges, heights over the land at the middle; roofs: all of them in the same frame, for whoever builds the house whole.
 */
const C = 0.6, TELLS = 1.6, SWAP = 0.4, STEP = 0.4, FAR = 7, SNAP = 0.5; // m between the places that judge; m2 a further body must win, another one in its place, or one that reaches to another wall; m to such a wall; m within which a gable stands on the outline's wall
const LACKS = 0.8, HIDES = 0.05, STRAY = 1.3; // what a place costs, a roof nobody draws being 1: house by its outline that no laser saw, left bare; the same under a body; a body where neither has a house

/** Height and slope of a roof at a place of its own frame, u along the ridge and v across, written into O; false beside it. */
const O = [0, 0, 0];
function over(q, u, v) {
  if (u < q.from || u > q.to || v < q.near || v > q.far) return false; const side = v < q.ridge ? 0 : 1, w = side ? q.far - q.ridge : q.ridge - q.near, s = w > 1e-6 ? (q.top - q.low[side]) / w : 0; let y = q.top - s * Math.abs(v - q.ridge), g = 0, h = side ? -s : s;
  if (u < q.start) { const e = (q.top - q.low[2]) / (q.start - q.from), t = q.top - e * (q.start - u); if (t < y) { y = t; g = e; h = 0; } } if (u > q.end) { const e = (q.top - q.low[3]) / (q.to - q.end), t = q.top - e * (u - q.end); if (t < y) { y = t; g = -e; h = 0; } }
  O[0] = y; O[1] = q.along ? g : h; O[2] = q.along ? h : g; return true;
}
/** The highest of several at (x, z): [y, climb along x, along z] or null. */
export function roofAt(roofs, x, z) { let best = null; for (const q of roofs) if (over(q, q.along ? x : z, q.along ? z : x) && !(best?.[0] >= O[0])) best = [...O]; return best; }

/** A roof of roof.js in the frame of the front. a, b: the axes of the laser there, each [x, z] of 0 and 1. */
function turned(q, a, b) {
  const [u, v] = q.dir ? [b, a] : [a, b], along = Math.abs(u[0]) > 0.5, su = along ? u[0] : u[1], sv = along ? v[1] : v[0], [y0, y1, e0, e1] = q.low;
  const [from, to, start, end] = su > 0 ? [q.from, q.to, q.start, q.end] : [-q.to, -q.from, -q.end, -q.start], [near, far, ridge] = sv > 0 ? [q.near, q.far, q.ridge] : [-q.far, -q.near, -q.ridge];
  return { along, from, to, start, end, near, far, ridge, top: q.top, low: [...(sv > 0 ? [y0, y1] : [y1, y0]), ...(su > 0 ? [e0, e1] : [e1, e0])] };
}
/** What a body could be that stands for a roof: as wide as either side or the middle of both, hipped or not. */
function forms(q) {
  const out = [], wide = [q.ridge - q.near, q.far - q.ridge], slope = wide.map((w, i) => (w > 0.4 ? (q.top - q.low[i]) / w : null)), hips = [q.start > q.from + 0.3, q.end < q.to - 0.3], L = q.to - q.from;
  for (const mid of new Set([q.ridge, (q.near + q.far) / 2])) for (const h of new Set([wide[0], wide[1], (wide[0] + wide[1]) / 2].map((v) => Math.round(v * 50) / 50))) for (const s of new Set(slope)) {
    const y = q.top - s * h; if (s === null || h < 0.7 || y < 1.8) continue; const put = (from, to, hip) => { const e = hip ? Math.min(h, (to - from) / 2) : 0; out.push({ along: q.along, hip, s, half: h, from, to, near: mid - h, far: mid + h, ridge: mid, top: q.top, start: from + e, end: to - e, low: [y, y, hip ? y : q.top, hip ? y : q.top] }); };
    put(q.from, q.to, false); if (hips[0] || hips[1]) { const long = Math.max(L, 2 * h); if (hips[0] && hips[1]) put((q.from + q.to - long) / 2, (q.from + q.to + long) / 2, true); else if (hips[0]) put(q.from, q.from + long, true); else put(q.to - long, q.to, true); } // hipped at one end only: the other one hides in its neighbour or it does not
  }
  return out;
}

/** What a wing that nobody saw from the air is likely to be: a rectangle of the outline under a roof like those round it, its gutter as high as one of theirs. */
function hidden(roofs, plan) {
  const lows = []; for (const r of roofs.map((q) => ({ q, a: (q.to - q.from) * (q.far - q.near), s: (q.top - q.low[0]) / Math.max(0.4, q.ridge - q.near), low: Math.min(q.low[0], q.low[1]) })).sort((p, q) => q.a - p.a)) if (lows.length < 3 && lows.every((l) => Math.abs(l.low - r.low) > 0.5)) lows.push(r);
  return (split(plan) ?? []).flatMap(([x0, z0, x1, z1]) => lows.flatMap(({ q, s, low }) => [true, false].flatMap((along) => { const [from, to, near, far] = along ? [x0, x1, z0, z1] : [z0, z1, x0, x1], half = (far - near) / 2, L = to - from; return s > 0.05 && L > 1.2 * half ? shaped({ along, hip: q.start > q.from + 0.3 && q.end < q.to - 0.3 && L >= 2 * half, s }, from, to, (near + far) / 2, half, low + s * half) ?? [] : []; })));
}
/** The body f with its ends, its ridge or its gutters elsewhere; null where that is no roof. */
function shaped(f, from, to, ridge, half, top) {
  const low = top - f.s * half, e = f.hip ? half : 0; if (half < 0.7 || low < 1.8 || to - from < Math.max(1.5, 2 * e)) return null;
  return { ...f, from, to, half, near: ridge - half, far: ridge + half, ridge, top, start: from + e, end: to - e, low: [low, low, f.hip ? low : top, f.hip ? low : top] };
}
/** The same body reaching to other walls: A lie along its ridge, B across it. */
function changes(f, A, B) {
  const out = [], near = (v, list) => list.filter((e) => Math.abs(e - v) > 0.05 && Math.abs(e - v) < FAR), { from, to, ridge, half, top, low, s } = f;
  for (const e of near(from, A)) out.push(shaped(f, e, to, ridge, half, top)); for (const e of near(to, A)) out.push(shaped(f, from, e, ridge, half, top));
  for (const [v, w] of [[f.near, f.far], [f.far, f.near]]) for (const e of near(v, B)) if ((e - w) * (v - w) > 0) { const h = Math.abs(e - w) / 2, mid = (e + w) / 2; out.push(shaped(f, from, to, mid, h, top), shaped(f, from, to, mid, h, low[0] + s * h), shaped(f, from, to, ridge, Math.abs(e - ridge), top)); }
  return out.filter(Boolean);
}

/** The bodies that together come nearest to the roofs, and to the outline where nobody saw a roof. plan: that outline in the same frame, or null. */
function choose(roofs, most, plan) {
  const span = (q) => (q.along ? [q.from, q.to, q.near, q.far] : [q.near, q.far, q.from, q.to]), all = roofs.flatMap(forms).concat(plan ? hidden(roofs, plan) : []), U = (plan ?? []).map((p) => p[0]), V = (plan ?? []).map((p) => p[1]), boxes = all.concat(roofs).map(span);
  const x0 = Math.min(...U, ...boxes.map((q) => q[0])) - 1.6, z0 = Math.min(...V, ...boxes.map((q) => q[2])) - 1.6, nx = Math.ceil((Math.max(...U, ...boxes.map((q) => q[1])) + 1.6 - x0) / C) + 1, nz = Math.ceil((Math.max(...V, ...boxes.map((q) => q[3])) + 1.6 - z0) / C) + 1, n = nx * nz;
  const real = new Float32Array(n), gx = new Float32Array(n), gz = new Float32Array(n), bare = new Float32Array(n), under = new Float32Array(n).fill(STRAY); // the roof measured there and its slope; what it costs to leave the place bare, and a body where no roof was seen
  for (let c = 0; c < n; c++) { const u = x0 + (c % nx) * C, v = z0 + Math.floor(c / nx) * C, r = roofAt(roofs, u, v); if (r) { [real[c], gx[c], gz[c]] = r; bare[c] = 1; } else if (plan && inside(plan, u, v)) { bare[c] = LACKS; under[c] = HIDES; } }
  const cell = new Int32Array(n), H = new Float32Array(n), P = new Float32Array(n), Y = new Float32Array(n), cost = new Float32Array(n);
  /** Of a body the places it covers, its height there, and what it costs to be the one seen. */
  const stamp = (f) => {
    const { along, hip, s, from, to, near, far, ridge, top, half } = f, [a0, b0, da, db, ga, gb] = along ? [x0, z0, 1, nx, gx, gz] : [z0, x0, nx, 1, gz, gx], i0 = Math.ceil((from - a0) / C), i1 = Math.floor((to - a0) / C), j1 = Math.floor((far - b0) / C); let m = 0;
    for (let j = Math.ceil((near - b0) / C); j <= j1; j++) for (let i = i0, b = b0 + j * C - ridge, deep = half - Math.abs(b); i <= i1; i++) {
      const c = i * da + j * db, a = a0 + i * C, e = hip ? Math.min(a - from, to - a) : deep, end = e < deep, y = top - s * (half - (end ? e : deep)), r = real[c]; cell[m] = c; H[m] = y; if (r === 0) { P[m++] = under[c]; continue; }
      const g = (end ? (a - from < to - a ? s : -s) : 0) - ga[c], h = (end ? 0 : b < 0 ? s : -s) - gb[c], d = Math.abs(y - r); P[m++] = d > 0.8 ? 1 : 0.75 * d + Math.min(0.6, Math.sqrt(g * g + h * h));
    }
    return { f, cell: cell.slice(0, m), H: H.slice(0, m), P: P.slice(0, m) };
  };
  /** Lays the envelope of a set into Y and cost, and says what it costs, m2; then what one more would cost. */
  const lay = (set) => { Y.fill(0); cost.set(bare); for (const q of set) for (let j = 0; j < q.cell.length; j++) { const i = q.cell[j]; if (q.H[j] > Y[i]) { Y[i] = q.H[j]; cost[i] = q.P[j]; } } let sum = 0; for (let i = 0; i < n; i++) sum += cost[i]; return sum * C * C; };
  const more = (q) => { let sum = 0; for (let j = 0; j < q.cell.length; j++) { const i = q.cell[j]; if (q.H[j] > Y[i]) sum += q.P[j] - cost[i]; } return sum * C * C; };
  const parts = all.map(stamp), walls = [U, V].map((w, k) => roofs.flatMap((q) => span(q).slice(2 * k, 2 * k + 2)).concat(w).sort((a, b) => a - b).filter((v, i, l) => i === 0 || v - l[i - 1] > 0.3)); let set = [], now = lay(set);
  for (let go = 0; go < 2; go++) {
    for (;;) {
      let best = null; if (set.length < most) for (const q of parts) { const v = now + more(q); if (v < (best?.v ?? now - TELLS)) best = { v, t: [...set, q] }; }
      if (!best) set.forEach((_, j) => { const rest = set.filter((_, i) => i !== j), base = lay(rest); for (const q of parts) { const v = base + more(q); if (v < (best?.v ?? now - SWAP)) best = { v, t: [...rest, q] }; } }); // last, as it was reckoned: of two equally high the first is seen
      if (!best) break; set = best.t; now = lay(set);
    }
    if (!plan) break; let moved = false;
    for (let k = 0; k < set.length; k++) for (let n = 0; n < 3; n++) { // each to the walls that suit it best
      const { f } = set[k], base = lay(set.filter((_, i) => i !== k)); let best = null; for (const g of changes(f, walls[f.along ? 0 : 1], walls[f.along ? 1 : 0])) { const q = stamp(g), v = base + more(q); if (v < (best?.v ?? now - STEP)) best = { v, q }; }
      if (best) { set = set.with(k, best.q); moved = true; } now = lay(set); if (!best) break;
    }
    for (let k = set.length - 1; k >= 0 && set.length > 1; k--) { const rest = set.filter((_, i) => i !== k), v = lay(rest); if (v < now + TELLS) { set = rest; now = v; moved = true; } } // whoever has become needless goes
    if (!moved) break; now = lay(set);
  }
  if (plan) set = set.map((q) => { const w = q.f.along ? U : V, on = (v) => { const l = w.filter((e) => Math.abs(e - v) < SNAP); return l.length ? l.reduce((s, e) => s + e, 0) / l.length : v; }, g = q.f.hip ? null : shaped(q.f, on(q.f.from), on(q.f.to), q.f.ridge, q.f.half, q.f.top); return g ? stamp(g) : q; });
  // how much of the picture each of them is
  const seen = new Map(set.map((q) => [q, 0])), who = new Array(n).fill(null); Y.fill(0); for (const q of set) for (let j = 0; j < q.cell.length; j++) if (q.H[j] > Y[q.cell[j]]) { Y[q.cell[j]] = q.H[j]; who[q.cell[j]] = q; } for (const q of who) if (q) seen.set(q, seen.get(q) + 1);
  return set.sort((p, q) => seen.get(q) - seen.get(p)).map((q) => q.f);
}

/** A body as it is kept, with its gutters and ends. */
const whole = ({ hip, half, from, to, ridge, top, s, dir }) => { const e = hip ? half : 0, low = top - s * half; return { dir, hip, s, from, to, near: ridge - half, far: ridge + half, ridge, top, start: from + e, end: to - e, low: [low, low, hip ? low : top, hip ? low : top] }; };
export function bodiesOf(laser, ring = null, most = 4) {
  const c = Math.cos(laser.turn), s = Math.sin(laser.turn), [dx, dz] = laser.off ?? [0, 0], plan = ring && ring.map(([a, b]) => { const u = a + dx - laser.x, v = b + dz - laser.z; return [u * c + v * s, v * c - u * s]; });
  return choose(laser.roofs.map((q) => turned(q, [1, 0], [0, 1])), most, plan).map(({ along, hip, s, half, from, to, ridge, top }) => ({ dir: along ? 0 : 1, hip, s, half, from, to, ridge, top }));
}

export function layRoofs(laser, { x, y, fx, fy }) {
  const c = Math.cos(laser.turn), s = Math.sin(laser.turn), ways = [[c, s], [-s, c], [-c, -s], [s, -c]], [gx, gy] = ways.reduce((p, q) => (q[0] * fx + q[1] * fy > p[0] * fx + p[1] * fy ? q : p)), frame = (a, b) => [Math.round(a * gy - b * gx), Math.round(a * gx + b * gy)];
  const A = frame(c, s), B = frame(-s, c), roofs = laser.roofs.map((q) => turned(q, A, B)), bodies = (laser.bodies ?? bodiesOf(laser)).map((q) => ({ ...turned(whole(q), A, B), hip: q.hip, s: q.s })); if (!bodies.length) return null;
  const dx = laser.x - x, dy = laser.z - y, [cx, cz] = [dx * gy - dy * gx, dx * gx + dy * gy]; // the middle of the laser's axes, seen from the home's
  const land = [laser.land[0] * gy - laser.land[1] * gx, laser.land[0] * gx + laser.land[1] * gy];
  return { fx: gx, fy: gy, x: cx, z: cz, land, roofs, bodies: bodies.map(({ along, hip, s: slope, from, to, near, far, top, low }) => { const [x0, x1, z0, z1] = along ? [from, to, near, far] : [near, far, from, to]; return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, along, hip, low: low[0], top, s: slope }; }) };
}

/** What the shader puts round the walls of a home (hmPrism in homes/house-shader.js): the roof beyond the eaves and beyond a gable, and its thickness. */
const EAVES = 0.42, VERGE = 0.28, THICK = 0.13;
/** What the row of a home told by a laser can hold, m: a body's width and depth; how far beside, before or behind its middle that of a wing lies and a wing's width and depth, in steps of UNIT, on a large house of twice that; high. And where a gutter lies as high as TALL it is a house and not its garage. */
const HOLDS = { body: 35.4, off: 122, wing: 244, high: 12.7 }, UNIT = 0.1, TALL = 4.4;
const step = (v, by) => Math.round(v / by) * by, up = (v, by) => Math.ceil(v / by - 1e-6) * by, size = (q) => q.w * q.d;

/** The slopes of a body as planes: way (0 to the right, 1 to the street, 2 to the left, 3 to the garden) and height = k - s * (how far that way), k over the middle of the body. */
const slopesOf = ({ x, z, w, d, along, hip, H, s }) => [0, 1, 2, 3].flatMap((way) => (hip || way % 2 === (along ? 1 : 0) ? [{ way, k: H + s * ((way % 2 ? d : w) / 2 + (way % 2 ? z : x) * (way < 2 ? 1 : -1)) }] : []));
const gap = (p, q) => [Math.abs(p.x - q.x) - (p.w + q.w) / 2, Math.abs(p.z - q.z) - (p.d + q.d) / 2], AXES = [['x', 'w', 'z', 'd'], ['z', 'd', 'x', 'w']];
/** For every pair of walls of p and q that look the same way and pass each other: visit(move, how far p's lies inside q's, how far p stands out of q on the other side). move(by): p's wall steps back. */
function facing(p, q, visit) { for (const [c, l, o, m] of AXES) if (Math.abs(p[o] - q[o]) - (p[m] + q[m]) / 2 < -0.3) for (const side of [1, -1]) visit((by) => { p[l] -= by; p[c] -= (side * by) / 2; }, (q[c] - p[c]) * side + (q[l] - p[l]) / 2, (q[c] - p[c]) * side + (p[l] - q[l]) / 2, { c, l, o, m }); }
/** A lower one ends soon after it has gone into a higher one, its hip out of sight. */
const end = (p, q, by2) => { if (p.H < q.H - 0.3) facing(p, q, (move, into, comes, { l, o, m }) => { const half = (p.along ? p.d : p.w) / 2, deep = 0.45 + (p.hip ? half : 0) + Math.max(0, p.H + half * p.s - q.H) / q.s, by = q[l] - into - deep; if (by > 0 && into > 0 && comes > 0.4 && Math.abs(p[o] - q[o]) + p[m] / 2 < q[m] / 2 + 0.5) move(Math.floor(by / by2 + 1e-6) * by2); }); };
/** Two walls nearly in one plane would flicker, and through a wall that stands just before a lower one the gutter of that one would look out: p's steps back, as far as it takes. */
function stepBack(p, q, by2) { let moved = false; const low = p.H < q.H - 0.3, least = p.H > q.H + 0.3 ? -0.45 : -0.09, most = low ? 0.45 : 0.1; facing(p, q, (move, into) => { if (into > least && into < most - 1e-6) { move(up(most - into, by2)); moved = true; } }); return moved; }
/** Two slopes nearly in one plane would flicker too: p goes seven centimetres under q. */
function goUnder(p, q) { if (Math.abs(p.s - q.s) > 0.015 || Math.max(...gap(p, q)) > 1) return false; const off = slopesOf(p).flatMap((m) => slopesOf(q).flatMap((n) => (m.way === n.way && m.k - n.k > -0.069 && m.k - n.k < 0.25 ? [m.k - n.k] : []))); if (off.length) p.H -= up(Math.max(...off) + 0.07, 0.05); return off.length > 0; }

/**
 * Brings bodies that stand in each other to terms, the first as it is, each further one with all before it: its slope is theirs where it nearly is, and neither walls nor slopes lie in one plane;
 * what stands beside the house by a step comes to it, for no house has a piece of itself on the lawn. All on the steps of the row, or its rounding would undo it: unit of the places, twice that of the sizes.
 */
function settle([first, ...rest], unit) {
  const out = [first], beside = (b) => out.map((q) => [q, Math.max(...gap(b, q))]).sort((m, n) => m[1] - n[1])[0]; for (;;) { // from the first outwards: the last house of a row touches it only through the others
    const i = rest.findIndex((b) => beside(b)[1] < 3); if (i < 0) return out; const [p] = rest.splice(i, 1), [near, by] = beside(p);
    if (by > -0.3) AXES.forEach(([c, l], i) => { const g = gap(p, near)[i] + 0.3; if (g > 0) { p[c] -= (Math.sign(p[c] - near[c]) * g) / 2; p[l] += g; } });
    for (const l of ['w', 'd']) p[l] = Math.max(1.2, step(p[l], 2 * unit)); p.x = step(p.x, unit); p.z = step(p.z, unit);
    const like = out.find((q) => Math.abs(q.s - p.s) < 0.06); if (like) { p.H += ((p.s - like.s) * (p.along ? p.d : p.w)) / 2; p.s = like.s; } p.H = Math.floor(p.H / 0.05 + 1e-6) * 0.05;
    for (const q of out) end(p, q, 2 * unit); for (let n = 0; n < 12 && out.map((q) => [stepBack(p, q, 2 * unit), goUnder(p, q)]).flat().some(Boolean);) n++;
    if (p.hip && (p.along ? p.w < p.d : p.d < p.w)) p.along = !p.along; // a hipped roof has its ridge along the longer side
    if (p.w > 1.1 && p.d > 1.1) out.push(p);
  }
}

/**
 * The bodies as the numbers of a row (homes/row.js, TOLD): { w, d, x, z (the middle of the body in the frame of the home), H, pitch, form, wings: [{ x, w, out, d, H, pitch, form }], rear }: walls and wall tops, out: how far the front of a wing lies before that of the body, heights over
 * the floor, which lies `over` m over the land. FORM: homes/row.js. drives(wing, x): how much a wing looks like the garage, x: where the middle of the body lies, seen from the home's; the best goes first. Null where the house does not go into a row.
 */
export function asRow(laid, over, FORM, drives) {
  const { land } = laid, most = (q) => Math.max(q.w, q.d), least = (q) => Math.min(q.w, q.d), holds = (first, unit) => (q) => most(q) < HOLDS.wing * unit && Math.max(Math.abs(q.x - first.x), Math.abs(q.z - first.z)) < HOLDS.off * unit, sum = (list) => list.reduce((n, q) => n + size(q), 0);
  // The body is a large one with tall walls from which the row reaches all others: of a long block the middle one, not that at the end.
  const worth = (q) => sum(laid.bodies.filter(holds(q, 2 * UNIT))) + 0.5 * size(q) * (q.low > TALL ? 1.4 : 1), first = laid.bodies.filter((q) => most(q) < HOLDS.body && least(q) > 3.3).reduce((p, q) => (p && worth(p) >= worth(q) ? p : q), null); if (!first) return null;
  // The floor follows the higher side of the house (hmRead), the laser counts from the land at the middle of its outline.
  const floor = land[0] * first.x + land[1] * first.z + 0.8 * Math.min(1.6, most(first) * 0.42 * Math.max(Math.abs(land[0]), Math.abs(land[1]))) + over;
  const walls = ({ x, z, w, d, along, hip, s, low }) => { const side = hip ? EAVES : VERGE; return { x: x - first.x, z: z - first.z, w: w - 2 * (along ? side : EAVES), d: d - 2 * (along ? EAVES : side), along, hip, s: step(s, 0.01), H: Math.min(HOLDS.high, Math.max(1.9, low + EAVES * s - THICK - floor)) }; };
  const B = walls(first), mid = { x: 0, z: 0 }, rest = laid.bodies.filter((q) => q !== first).map(walls).filter((p) => least(p) > 1.2).sort((p, q) => size(q) - size(p)), unit = rest.every(holds(mid, UNIT)) ? UNIT : 2 * UNIT; B.w = step(B.w, 0.14); B.d = step(B.d, 0.14); B.H = step(B.H, 0.05);
  const bodies = settle([B, ...rest.filter(holds(mid, unit)).slice(0, 3)], unit); if (sum(bodies) < 0.8 * sum([B, ...rest])) return null; // a stump of a house is none
  const wing = (p) => ({ x: p.x, w: p.w, out: p.z + p.d / 2 - B.d / 2, d: p.d, H: p.H, pitch: p.s, form: (p.along ? 0 : FORM.back) | (p.hip ? FORM.hip : 0) }), [A, ...left] = bodies.slice(1).map(wing).sort((p, q) => drives(q, laid.x + first.x) - drives(p, laid.x + first.x) || size(q) - size(p)), [rear, second] = left.sort((p, q) => size(q) - size(p));
  return { w: B.w, d: B.d, x: laid.x + first.x, z: laid.z + first.z, H: B.H, pitch: B.s, form: wing(B).form | (unit > UNIT ? FORM.wide : 0), wings: [A, second].filter(Boolean), rear: rear ?? null }; // the garage is the first, and the smallest the last: from afar it is not drawn (house-model.js)
}
