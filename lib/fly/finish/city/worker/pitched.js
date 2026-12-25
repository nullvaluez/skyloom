/**
 * Pitched roofs for houses and sheds: true ridges, hips and eaves instead of a
 * lid. A plan drawn along two axes becomes its main body and up to three wings,
 * each with a roof of its own; where they meet, the valleys come by themselves.
 */
const EAVE = 0.45, VERGE = 0.3; // metres the roof stands out over the wall and over the gable
const PITCH = { gable: 0.62, hip: 0.5, low: 0.12 }; // rise over run

/** Body and wings in metres along the plan's axes: [s0, s1, t0, t1] each, or null when the plan is not made of rectangles. */
function rectangles(pts) {
  let along = 0, all = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], ds = Math.abs(q[0] - p[0]), dt = Math.abs(q[1] - p[1]), l = Math.hypot(ds, dt); all += l; if (Math.min(ds, dt) < 0.16 * l || l < 0.9) along += l; });
  if (along < 0.9 * all) return null;
  const lines = (k) => { const v = pts.map((p) => p[k]).sort((a, b) => a - b), out = []; for (const x of v) if (!out.length || x - out.at(-1).x > 0.8) out.push({ x, n: 1 }); else { const o = out.at(-1); o.x = (o.x * o.n + x) / ++o.n; } return out.map((o) => o.x); };
  const S = lines(0), T = lines(1), ns = S.length - 1, nt = T.length - 1;
  if (ns < 1 || nt < 1 || ns > 9 || nt > 9) return null;
  const inside = (s, t) => { let hit = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[j][1] > t) !== (pts[i][1] > t) && s < ((pts[i][0] - pts[j][0]) * (t - pts[j][1])) / (pts[i][1] - pts[j][1]) + pts[j][0]) hit = !hit; return hit; };
  const cell = [], done = [];
  for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) { cell.push(inside((S[i] + S[i + 1]) / 2, (T[j] + T[j + 1]) / 2)); done.push(false); }
  const size = (i, j) => (S[i + 1] - S[i]) * (T[j + 1] - T[j]);
  let left = 0; cell.forEach((c, k) => { if (c) left += size(Math.floor(k / nt), k % nt); });
  const total = left, out = [];
  while (out.length < 4 && left > 0.07 * total) {
    let best = 0, pick = null;
    for (let i0 = 0; i0 < ns; i0++) for (let j0 = 0; j0 < nt; j0++) for (let i1 = i0; i1 < ns; i1++) for (let j1 = j0; j1 < nt; j1++) {
      let fresh = 0, ok = true;
      for (let i = i0; ok && i <= i1; i++) for (let j = j0; j <= j1; j++) { if (!cell[i * nt + j]) { ok = false; break; } if (!done[i * nt + j]) fresh += size(i, j); }
      const w = S[i1 + 1] - S[i0], d = T[j1 + 1] - T[j0];
      if (ok && Math.min(w, d) > 1.8 && fresh > best + 0.01) { best = fresh; pick = [i0, i1, j0, j1]; }
    }
    if (!pick || best < 5) break;
    const [i0, i1, j0, j1] = pick;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) done[i * nt + j] = true;
    out.push([S[i0], S[i1 + 1], T[j0], T[j1 + 1]]);
    left -= best;
  }
  return left < 0.14 * total ? out : null;
}

/**
 * rings  the plan in tile units. o: { m, H (ridge height), shape 'gable' | 'hip' | 'low', seed, party(x, y) is a neighbour there? }
 * Returns { eave, faces: [[{ x, y, h }, ..]], gables: [[foot, foot, tip]], ridges: [{ a, b, h }] } facing out and up, or null.
 */
export function pitchedRoofs(rings, { m, H, shape, seed, party }) {
  if (rings.length > 1 || rings[0].length > 26) return null;
  const ring = rings[0]; let ux = 1, uy = 0, best = 0;
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], d = Math.hypot(q.x - p.x, q.y - p.y); if (d > best) { best = d; ux = (q.x - p.x) / d; uy = (q.y - p.y) / d; } });
  const o = ring[0], pts = ring.map((p) => { const x = (p.x - o.x) * m, y = (p.y - o.y) * m; return [x * ux + y * uy, y * ux - x * uy]; });
  const plan = rectangles(pts);
  if (!plan) return null;
  const back = (s, t, h) => ({ x: o.x + (s * ux - t * uy) / m, y: o.y + (s * uy + t * ux) / m, h });
  const next = (s, t) => { const p = back(s, t); return party(p.x, p.y); };
  const [S0, S1, T0, T1] = plan[0], long = S1 - S0 >= T1 - T0;
  // A terrace carries its ridge from party wall to party wall, along the street.
  const sides = next(S0 - 1.2, (T0 + T1) / 2) && next(S1 + 1.2, (T0 + T1) / 2), ends = next((S0 + S1) / 2, T0 - 1.2) && next((S0 + S1) / 2, T1 + 1.2);
  const mainAlong = sides !== ends ? sides : long;
  const bodies = plan.map(([s0, s1, t0, t1], i) => {
    if (!i) return { s0, s1, t0, t1, along: mainAlong };
    // A wing runs away from the body, from the body's ridge to its own end.
    const out = mainAlong ? { s0, s1, t0: t0 < T0 - 0.3 ? t0 : (T0 + T1) / 2, t1: t1 > T1 + 0.3 ? t1 : (T0 + T1) / 2, along: false } : { t0, t1, s0: s0 < S0 - 0.3 ? s0 : (S0 + S1) / 2, s1: s1 > S1 + 0.3 ? s1 : (S0 + S1) / 2, along: true };
    return out.s1 - out.s0 > 1.5 && out.t1 - out.t0 > 1.5 ? out : { s0, s1, t0, t1, along: s1 - s0 > t1 - t0 };
  });
  const half = (b) => (b.along ? b.t1 - b.t0 : b.s1 - b.s0) / 2, pitch = PITCH[shape] * (0.85 + (seed % 7) * 0.05);
  const most = Math.max(...bodies.map(half)), rise = Math.min(most * pitch, H * 0.42, shape === 'low' ? 2.5 : 4.6), slope = rise / most, eave = H - rise;
  if (eave < 2.1 || rise < 0.35) return null;
  const faces = [], gables = [], ridges = [];
  for (const b of bodies) {
    // In the body's own frame: p along the ridge, q across it.
    const [p0, p1, q0, q1] = b.along ? [b.s0, b.s1, b.t0, b.t1] : [b.t0, b.t1, b.s0, b.s1], w = (q1 - q0) / 2, mid = (q0 + q1) / 2, h = eave + w * slope, flip = b.along ? 1 : -1;
    const at = (p, q, z) => (b.along ? back(p, q, z) : back(q, p, z));
    const face = (pts4) => faces.push(flip > 0 ? pts4 : pts4.slice().reverse());
    const hip = shape === 'hip' && p1 - p0 > 2 * w * 0.9, e = EAVE, low = eave - e * slope;
    const r0 = hip ? Math.min(p0 + w, (p0 + p1) / 2) : p0 - VERGE, r1 = hip ? Math.max(p1 - w, (p0 + p1) / 2) : p1 + VERGE, a0 = hip ? p0 - e : r0, a1 = hip ? p1 + e : r1;
    // Two long slopes, then hips or gables at the ends.
    face([at(r1, mid, h), at(r0, mid, h), at(a0, q1 + e, low), at(a1, q1 + e, low)]);
    face([at(r0, mid, h), at(r1, mid, h), at(a1, q0 - e, low), at(a0, q0 - e, low)]);
    if (hip) {
      face([at(r0, mid, h), at(p0 - e, q0 - e, low), at(p0 - e, q1 + e, low)]);
      face([at(r1, mid, h), at(p1 + e, q1 + e, low), at(p1 + e, q0 - e, low)]);
    } else {
      const g = (p, a, c) => gables.push(flip > 0 ? [at(p, a, eave), at(p, c, eave), at(p, mid, h)] : [at(p, c, eave), at(p, a, eave), at(p, mid, h)]);
      g(p0, q0, q1);
      g(p1, q1, q0);
    }
    ridges.push({ a: at(r0, mid, h), b: at(r1, mid, h), h });
  }
  return { eave, faces, gables, ridges };
}
