import { longer, sweep } from './mesh.js';
import { bar } from './shade.js';
import { SLOT } from './slots.js';
import { cross, dot, faceOf, over, runs, unit } from './solid.js';

/**
 * The shell of a house from simple bodies: each a rectangle (or a convex ring)
 * under a roof of its own, a hip where a side has a slope, a gable where it has
 * none. What one sees is the outside of all of them together (skin, solid.js):
 * so valleys, hips and ridges are true edges and carry their metal, caps and
 * gutters, and nothing is open. Pure.
 *
 * Frame: x to the right of somebody on the street, y up from the ground, z to
 * the street, metres. The sides of a body: f front, r right, b back, l left.
 */
export const NAMES = ['f', 'r', 'b', 'l'];
export const DROP = 0.2; // m from the edge of the shingles down to the boxed eave
const THICK = 0.17, LIP = 0.45, DEEP = 0.8, LEAST = 0.004; // from the shingles down to the board under them; a roof that stands farther out than that covers a porch, and only its edge is boxed
const UP = [0, 1, 0];
const pick = (v, k, name, d) => (v === undefined || v === null ? d : typeof v === 'object' ? v[name] ?? v[k] ?? d : v);
const meet = (a, ca, b, cb) => { const det = a[0] * b[1] - a[1] * b[0]; return [(ca * b[1] - cb * a[1]) / det, (a[0] * cb - b[0] * ca) / det]; };
/** A solid whose planes know what they are made of: [[plane, tag], ...]. */
export const tagged = (list, more) => Object.assign(list.map(([h]) => h), { tags: list.map(([, t]) => t ?? null) }, more);
const turned = (h) => [-h[0], -h[1], -h[2], -h[3]];

/**
 * b: { at: [x0, z0, x1, z1], the edges of its roof in plan, or ring: corners from the front left on, counter-clockwise from above;
 *      eave: height of the shingles' edge; slope: rise over run, one number or by side, a side without one is a gable; tip: { side: [from what height on, slope] }, a gable whose tip is cut off;
 *      over: how far the roof stands over the walls, one number or by side, over a porch as far as the porch is deep; foot: where its walls begin; open: a roof on posts;
 *      shell: thickness of its walls, where one can look into it: a tower on columns; end: what the gable of a roof on posts, or over a porch, is made of }
 */
export function bodyOf(b, rank) {
  const ring = b.ring ?? [[b.at[0], b.at[3]], [b.at[2], b.at[3]], [b.at[2], b.at[1]], [b.at[0], b.at[1]]], N = ring.length, foot = b.foot ?? 0;
  const edges = ring.map((p, k) => {
    const q = ring[(k + 1) % N], l = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], n = [-d[1], d[0]], name = NAMES[k], t = pick(b.slope, k, name), tip = b.tip?.[name] ?? b.tip?.[k];
    return { k, name, p, q, l, d, n, N3: [n[0], 0, n[1]], D3: [d[0], 0, d[1]], t, tip, eave: t !== undefined, y: pick(b.eave, k, name), over: pick(b.over, k, name, t !== undefined ? 0.4 : 0.3) };
  });
  const lowest = Math.min(...edges.filter((e) => e.eave).map((e) => e.y)), outer = edges.map((e) => [e.n[0], 0, e.n[1], e.n[0] * e.p[0] + e.n[1] * e.p[1]]), inner = outer.map((h, k) => [h[0], h[1], h[2], h[3] - edges[k].over]), lip = outer.map((h, k) => [h[0], h[1], h[2], h[3] - (edges[k].over > DEEP ? LIP : edges[k].over)]);
  const top = (e, t, y) => { const n = unit([t * e.n[0], 1, t * e.n[1]]); return Object.assign([...n, dot(n, [e.p[0], y, e.p[1]])], { k: e.k, t }); };
  const tops = edges.flatMap((e) => [...(e.eave ? [top(e, e.t, e.y)] : []), ...(e.tip ? [Object.assign(top(e, e.tip[1], e.tip[0]), { tip: true })] : [])]), under = tops.map((h) => [h[0], h[1], h[2], h[3] - THICK * h[1]]);
  const corners = (line) => edges.map((e, k) => { const o = (k + N - 1) % N; return meet(edges[o].n, line[o][3], e.n, line[k][3]); }), corner = corners(inner); // of the walls
  const soffit = lowest - DROP, floor = [0, -1, 0, -foot], roofed = [...outer, ...tops, [0, -1, 0, -(b.open ? soffit : foot)]], roof = [...outer, ...tops, [0, -1, 0, -soffit]];
  // Between its walls it is solid up to the shingles; at each eave stands a box, out over each gable a slab as thick as the roof.
  const first = edges.find((e) => e.eave), bare = tops.map((h) => [h]), low = (e) => [0, -1, 0, -(e.y - DROP)], end = { slot: SLOT[b.end ?? (b.open ? 'trim' : 'gable')] }, trim = { slot: SLOT.trim }, below = { slot: SLOT.soffit };
  const beside = (k, from = inner) => [[outer[k], trim], [turned(from[k]), below], ...outer.filter((_, i) => i !== k).map((h) => [h, trim])];
  const less = (h, g) => { const n = [h[0] / h[1] - g[0] / g[1], 0, h[2] / h[1] - g[2] / g[1]], l = Math.hypot(...n); return l < 1e-6 ? null : [-n[0] / l, 0, -n[2] / l, -(h[3] / h[1] - g[3] / g[1]) / l]; }; // where h lies lower than g
  const block = b.open ? tagged([...inner.map((h) => [h, end]), ...bare, [[0, -1, 0, -soffit], { slot: SLOT.ceiling, along: first.N3 }]]) : tagged([...inner.map((h, k) => [h, { wall: true, side: edges[k] }]), ...bare, [floor, foot > 0.05 ? { ...below, along: first.D3 } : null]]);
  const boxes = edges.filter((e) => e.eave && e.over > LEAST).flatMap((e) => [
    tagged([...beside(e.k, lip), ...bare, [low(e), { slot: b.open ? SLOT.ceiling : SLOT.soffit, along: b.open ? e.N3 : e.D3 }]]),
    ...(e.over > DEEP && !b.open ? [tagged([[outer[e.k], trim], [turned(inner[e.k]), below], ...inner.filter((_, i) => i !== e.k).map((h) => [h, end]), ...bare, [low(e), { slot: SLOT.ceiling, along: e.N3 }]])] : []), // over a porch: its ceiling, and the gables go on out to the edge
  ]);
  /** Does slope h need a slab of its own on side e? At a gable where it is the roof there; at an eave where it goes down lower than that. */
  const rules = (h, e) => { const f = !(e.eave && h.k === e.k && !h.tip) && faceOf(h, [...outer, turned(inner[e.k]), ...tops]); return !!f && (!e.eave || f.p.some((p) => p[1] < e.y - 1e-3)); };
  const slabs = edges.filter((e) => e.over > LEAST).flatMap((e) => tops.filter((h) => rules(h, e)).map((h) => tagged([...beside(e.k), [h], [[-h[0], -h[1], -h[2], -h[3] + THICK * h[1]], below], ...tops.filter((g) => g !== h).map((g) => less(h, g)).filter(Boolean).map((g) => [g])])));
  if (b.shell) { const back = inner.map((h, i) => [h[0], h[1], h[2], h[3] - (edges[i].eave ? b.shell : 0)]); block.less = tagged([...back.map((h, k) => [h, { slot: SLOT.inner, side: edges[k] }]), [[0, 1, 0, soffit - 0.02], { slot: SLOT.ceiling }], [[0, -1, 0, 0.3 - foot]]]); } // one looks into it
  const solids = [block, ...boxes, ...slabs]; for (const s of solids) s.body = rank;
  const slopes = tops.map((h) => faceOf(h, roofed)), ridge = Math.max(...slopes.flatMap((f) => (f ? f.p.map((p) => p[1]) : [0])));
  return { ...b, rank, N, foot, edges, outer, inner, lip, tops, under, corner, soffit, ridge, roofed, roof, block, eaves: [...boxes, ...slabs], solids, slopes: slopes.flatMap((f, i) => (f ? [{ ...f, slot: SLOT.roof, top: tops[i], body: rank }] : [])) };
}
/** The upper edge of a face on side e as somebody before it sees it, from the right to the left: [[x, y, z], ...]; from: what lies lower is its foot. */
export function rim(f, e, from) { const u = (p) => p[0] * e.d[0] + p[2] * e.d[1], p = f.p.filter((q) => q[1] > from + 1e-3), a = Math.min(...p.map(u)), b = Math.max(...p.map(u)), at = (v) => Math.max(...p.filter((q) => Math.abs(u(q) - v) < 1e-4).map((q) => q[1])); return p.filter((q) => (Math.abs(u(q) - a) > 1e-4 && Math.abs(u(q) - b) > 1e-4) || q[1] === at(Math.abs(u(q) - a) < 1e-4 ? a : b)).sort((q, r) => u(r) - u(q)); }
/** How far along side e an edge lies level at height y: [from, to], metres from its left end; null: nowhere. */
export function level(path, e, y) { const u = path.filter((p) => Math.abs(p[1] - y) < 2e-3).map((p) => (p[0] - e.p[0]) * e.d[0] + (p[2] - e.p[1]) * e.d[1]); return u.length > 1 && Math.max(...u) - Math.min(...u) > 0.05 ? [Math.min(...u), Math.max(...u)] : null; }
/** The outline of a body's wall on side e, up to the board under its eave or its gable. */
export const wallOf = (B, e) => faceOf(B.inner[e.k], [...B.inner, [0, -1, 0, -B.foot], ...B.under, ...(e.eave ? [[0, 1, 0, e.y - DROP]] : [])]);
/** How high the roofs lie over a place: what stands on one takes its foot from here. -Infinity: there is none. */
export function roofAt(bodies, x, z) { let y = -Infinity; for (const B of bodies) if (B.outer.every((h) => h[0] * x + h[2] * z <= h[3] + 1e-6)) y = Math.max(y, Math.min(...B.tops.map((h) => (h[3] - h[0] * x - h[2] * z) / h[1]))); return y; }

/**
 * What stands in the way of a board along side e of body B: the other bodies. Of two that have their walls or eaves in one line the first one's board goes on
 * and the other's ends there, so that none lies in another. all: neither has one where they go on in one line, as a board at a corner that is none.
 */
export function rest(bodies, B, e, all = false) {
  const lines = [B.outer[e.k][3], B.inner[e.k][3]];
  return bodies.flatMap((o) => (o === B ? [] : !(all || o.rank < B.rank) ? o.solids : o.solids.map((s) => { const i = s.findIndex((h) => h[0] * e.n[0] + h[2] * e.n[1] > 0.9999 && lines.some((l) => Math.abs(h[3] - l) < 0.012)); return i < 0 ? s : s.map((h, k) => (k === i ? [h[0], h[1], h[2], h[3] + 0.2] : h)); })));
}

/** What the solids leave of a line of corners: paths, whole round a corner where both sides reach it. ask: how far beside the line one asks; solids: one list, or for each side its own; least: a piece shorter than that is left out, and so is an end of it that goes less far round a corner: there a board would lie in itself. */
export function paths(points, closed, solids, ask = [0, 0, 0], least = 0) {
  const N = points.length, out = []; let now = null;
  for (let i = 0; i < (closed ? N : N - 1); i++) {
    const a = points[i], b = points[(i + 1) % N], v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...v), d = v.map((x) => x / l), q = typeof ask === 'function' ? ask(i) : ask, on = (t) => [0, 1, 2].map((k) => a[k] + d[k] * t), list = runs([a[0] + q[0], a[1] + q[1], a[2] + q[2]], d, 0, l, typeof solids === 'function' ? solids(i) : solids).reduce((p, r) => { const n = p[p.length - 1]; if (n && r[0] - n[1] < 0.05) n[1] = r[1]; else p.push(r); return p; }, []); // what is thinner than a board does not cut it
    if (now && !(list.length && list[0][0] < 1e-3)) { out.push(now); now = null; }
    for (const [s, e] of list) { if (now && s < 1e-3) now.push(on(e)); else { if (now) out.push(now); now = [on(s), on(e)]; now.first = i === 0 && s < 1e-3; } if (e < l - 1e-3) { out.push(now); now = null; } }
  }
  if (now) { const head = closed && out.length && out[0].first ? out.shift() : null; if (head) now.push(...head.slice(1)); out.push(now); if (closed && out.length === 1 && !head && now.first && now.length === N + 1) { now.pop(); now.closed = true; } }
  if (!least) return out; const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  for (const p of out) if (!p.closed) { while (p.length > 2 && far(p[0], p[1]) < least) p.shift(); while (p.length > 2 && far(p[p.length - 1], p[p.length - 2]) < least) p.pop(); }
  return out.filter((p) => p.closed || p.slice(1).reduce((s, q, i) => s + far(q, p[i]), 0) > least);
}

const EDGE = 0.02; // the shingles stand so far over the board
/** m the boards of a body lie before those of the one before it: where two of them meet, neither lies in the other's plane. */
export const apart = (B) => 0.002 * (B.rank % 6);
/** Boards, gutters, metal and caps along the edges of the roofs. bodies: all; M: the mesh. -> the gutters, as solids that throw shade. */
export function edgesOf(M, bodies, { gutter = 'gutter' } = {}) {
  const bars = [];
  for (const B of bodies) {
    const { edges: E, N } = B, at = (q, y) => [q[0], y, q[1]], by = apart(B), hang = (p) => p.map(([s, t]) => [s < -0.05 ? s - by : s, t > 0.01 ? t + by : t]), rake = (p) => p.map(([s, t]) => [s > 0.01 ? s + by : s, t < -0.1 ? t - by : t]);
    // Eaves: neighbours that both have one share the corner. Towards a lower neighbour the edge falls: only where it lies level hangs a gutter.
    const rims = E.map((e) => { const f = faceOf(B.outer[e.k], B.roofed), path = f && rim(f, e, B.open ? B.soffit : B.foot); return path?.length > 1 ? { path, flat: e.eave ? level(path, e, e.y) : null } : { path: null, flat: null }; });
    const round = (k) => { const a = E[k], b = E[(k + 1) % N], p = rims[k].flat, q = rims[(k + 1) % N].flat; return !!p && !!q && a.y === b.y && p[1] > a.l - 1e-3 && q[0] < 1e-3; }, start = E.findIndex((e, k) => rims[k].flat && !round((k + N - 1) % N)), all = start < 0 && rims.every((r) => r.flat), chains = [];
    if (all) chains.push({ p: E.map((e) => at(e.p, e.y)), e: E, closed: true });
    else for (let i = 0, c = null; i < N; i++) { const k = (Math.max(0, start) + i) % N, e = E[k], w = rims[k].flat; if (!w) { c = null; continue; } const end = (u) => at([e.p[0] + e.d[0] * u, e.p[1] + e.d[1] * u], e.y); if (c && i && round((k + N - 1) % N)) { c.p.push(end(w[1])); c.e.push(e); } else chains.push((c = { p: [end(w[0]), end(w[1])], e: [e] })); }
    for (const c of chains) {
      const t = c.e[0].t, ask = (i) => { const n = c.e[i % c.e.length].n; return [n[0] * 0.04, -0.06, n[1] * 0.04]; }, hung = bars.slice(), others = c.e.map((e) => [...rest(bodies, B, e), ...hung]); // where two gutters meet the later one ends
      for (const p of paths(c.p, c.closed, (i) => others[i % others.length], ask, 0.12)) {
        const o = { closed: !!p.closed, caps: [true, true] };
        sweep(M, p, UP, hang([[-0.016 - EDGE * t, 0], [-0.016 - EDGE * t, EDGE], [-EDGE * t, EDGE], [0, 0]]), SLOT.cap, { ...o, b: 1 });
        if (B.gutter === false || gutter === null || (p.length === 2 && Math.hypot(p[1][0] - p[0][0], p[1][2] - p[0][2]) < 0.14)) continue;
        for (let i = 0; i < p.length - (p.closed ? 0 : 1); i++) { const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l > 0.1) bars.push(bar(a, b, [-(b[2] - a[2]) / l, 0, (b[0] - a[0]) / l], -0.02, 0.122, -0.112, -0.014)); }
        // A gutter as they are bent from sheet: flat at the back, an ogee in front, a lip; its floor is seen from the air.
        sweep(M, p, UP, hang([[-0.112, -0.001], [-0.112, 0.074], [-0.1, 0.083], [-0.078, 0.087], [-0.058, 0.1], [-0.042, 0.119], [-0.022, 0.125], [-0.016, 0.125], [-0.016, 0.113], [-0.05, 0.106], [-0.055, -0.001]]), SLOT.gutter, { ...o, round: 0.62 });
      }
    }
    // Gables: from the right eave over the top to the left one, as seen from before them.
    for (const e of E) {
      const { path, flat } = rims[e.k]; if (e.over <= LEAST || !path) continue; const u = (p) => (p[0] - e.p[0]) * e.d[0] + (p[2] - e.p[1]) * e.d[1];
      for (const part of flat ? [path.filter((p) => u(p) > flat[1] - 1e-3), path.filter((p) => u(p) < flat[0] + 1e-3)] : [path]) if (part.length > 1) for (const q of paths(part, false, rest(bodies, B, e), [e.n[0] * -0.02, -0.08, e.n[1] * -0.02], 0.25)) {
        const p = longer(q, 0.028); // it runs a little past the board of the eave
        sweep(M, p, e.N3, rake([[0, -0.013], [0.026, -0.013], [0.026, -0.052], [0.018, -0.058], [0.018, -0.2], [0, -0.2]]), SLOT.trim, { caps: [true, true] });
        sweep(M, p, e.N3, rake([[-0.014, 0], [-0.012, 0.003], [0.026 + EDGE, 0.003], [0.026 + EDGE, -0.0125], [0, -0.0125]]), SLOT.cap, { caps: [true, true], b: 1 });
      }
    }
    // Ridges and hips: where two slopes of one body meet.
    for (let i = 0; i < B.tops.length; i++) for (let j = i + 1; j < B.tops.length; j++) crease(M, bodies, B, B.tops[i], B.tops[j], [B.roofed], true);
  }
  // Valleys: where slopes of two bodies meet.
  for (let a = 0; a < bodies.length; a++) for (let b = a + 1; b < bodies.length; b++) { const A = bodies[a], B = bodies[b]; for (const g of A.tops) for (const h of B.tops) crease(M, bodies, B, g, h, [A.roof, B.roof], false, A); }
  return bars;
}
const twin = (g, h) => dot(g, h) > 0.9999 && Math.abs(g[3] - h[3]) < 0.02;
/** The line in which two slopes meet, where both are the outside: a cap over it, or metal in it. */
function crease(M, bodies, B, g, h, inside, cap, A = null) {
  const d = cross(g, h), l = Math.hypot(...d); if (l < 0.12) return; /* two slopes that nearly go on in one another have neither ridge nor valley */ const D = d.map((v) => v / l), m = unit([g[0] + h[0], g[1] + h[1], g[2] + h[2]]), c = dot(g, h), k = (g[3] - h[3] * c) / (1 - c * c), q = (h[3] - g[3] * c) / (1 - c * c), o = [0, 1, 2].map((i) => g[i] * k + h[i] * q);
  let lo = -60, hi = 60; for (const s of inside) for (const p of s) { if (p === g || p === h) continue; const a = over(p, o) + (cap ? -1e-3 : 0.01), b = dot(p, D); /* a valley lies inside both roofs, not on a ridge that goes on from one to the other */ if (Math.abs(b) < 1e-9) { if (a > 0) return; } else if (b > 0) hi = Math.min(hi, -a / b); else lo = Math.max(lo, -a / b); } if (hi - lo < 0.06) return;
  const others = bodies.filter((b) => b !== A && b !== B).flatMap((b) => (b.rank < B.rank ? b.solids.map((s) => (s.some((p) => twin(p, g) || twin(p, h)) ? s.map((p) => [p[0], p[1], p[2], p[3] + (twin(p, g) || twin(p, h) ? 0.05 : 0.02)]) : s)) : b.solids)); // of two ridges in one line the first has the cap, up to its very end
  const x = cross(D, m), right = (dot(x, g) > 0) === cap ? g : h, bend = -dot(right, x) / dot(right, m); // how the slope on the right falls away from m, a metre across
  for (const [a, b] of runs(o, D, lo, hi, others, -0.02)) {
    const p = [a, b].map((t) => [0, 1, 2].map((i) => o[i] + D[i] * t)), w = cap ? 0.15 : 0.062, s = bend * w;
    let lift = 0; if (!cap) { const mid = [0, 1, 2].map((i) => (p[0][i] + p[1][i]) / 2), lies = ([q, e, l]) => { const v = mid.map((c, i) => c - q[i]), t = dot(v, e); return Math.abs(dot(e, D)) > 0.98 && t > 0 && t < l && Math.hypot(v[0] - e[0] * t, v[1] - e[1] * t, v[2] - e[2] * t) < 0.1; }; if ((M.valleys ??= []).some(lies)) continue; lift = 0.002 * (M.valleys.push([p[0], D, b - a]) % 5); } // where three roofs meet in one valley it has its metal once, and where two valleys meet one lies over the other
    if (cap && M.level) sweep(M, p, m, [[s, w], [0.022, 0], [s, -w]], SLOT.cap, { round: 2 }); else if (cap) sweep(M, p, m, [[s, w], [s + 0.013, w], [0.02, 0.012], [0.02, -0.012], [s + 0.013, -w], [s, -w]], SLOT.cap, { caps: [true, true], seat: [[0, 0]], round: 2 });
    else sweep(M, p, m, [[s, w], [bend * 0.012, 0.012], [bend * 0.012 + 0.01, 0], [bend * 0.012, -0.012], [s, -w]].map(([u, v]) => [u + 0.006 + lift, v]), SLOT.metal, { round: 2 });
  }
}
