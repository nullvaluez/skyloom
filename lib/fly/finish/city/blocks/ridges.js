/**
 * Roofs over any plan, with its courts and wings: every eave moves inward at one
 * pace, gables stand still, and where the fronts meet lie hips, valleys and
 * ridges (a straight skeleton with two weights). Pure geometry in metres.
 *
 *   rings   the outline, then its courts: [[x, y], ...] in any direction
 *   gable   (ring, edge) => does this edge stand upright, as on a party wall?
 *   breaks  distances from the eaves at which the slope changes: no face crosses one
 *   cap     distance at which what is left becomes a flat top
 *
 * Returns { faces: [{ up, dx, dy, pts: [[x, y, t], ...] }], tops: [[outline, ...courts]], far }:
 * t is the distance from the eaves, dx, dy the way the front runs with the solid on
 * its left, `up` marks a gable's upright face, `far` the greatest t. Null when the plan is not sound; the caller has a plainer roof.
 */
const EPS = 1e-6, MOST = 96;
const area2 = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a; };

export function ridges(rings, { gable = () => false, breaks = [], cap = Infinity }) {
  const faces = [], tops = [], live = new Set(); let plan = 0, count = 0;
  const edge = (dx, dy, x, y, w) => ({ dx, dy, nx: -dy, ny: dx, c: -dy * x + dx * y, w }); // the solid lies left of it
  /** A corner between two fronts: p + v * t. `fold`: the fronts run against each other. */
  const corner = (a, b, q, t) => {
    const det = a.nx * b.ny - a.ny * b.nx, z = { a, b, prev: null, next: null, L: null, R: null, with: null, ends: 0, fold: false, dent: a.dx * b.dy - a.dy * b.dx < -1e-4, x: 0, y: 0, u: 0, v: 0 };
    if (Math.abs(det) > 1e-4) { z.x = (a.c * b.ny - b.c * a.ny) / det; z.y = (a.nx * b.c - b.nx * a.c) / det; z.u = (a.w * b.ny - b.w * a.ny) / det; z.v = (a.nx * b.w - b.nx * a.w) / det; }
    else if (a.nx * b.nx + a.ny * b.ny < 0) { z.fold = true; [z.x, z.y] = q; }
    else { const w = Math.min(a.w, b.w); z.u = a.nx * w; z.v = a.ny * w; z.x = q[0] - z.u * t; z.y = q[1] - z.v * t; }
    live.add(z);
    return z;
  };
  const at = (z, t) => [z.x + z.u * t, z.y + z.v * t, t];
  const link = (p, q) => { p.next = q; q.prev = p; };
  const start = (z, t) => { z.L = [at(z, t)]; z.R = [at(z.next, t)]; };
  /** The face over the front that begins at z, as far as it has come. */
  const close = (z) => {
    const pts = z.R.slice(); for (let i = z.L.length - 1; i >= 0; i--) pts.push(z.L[i]);
    const out = pts.filter((p, i) => { const q = pts[(i + pts.length - 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-3; });
    if (out.length > 2) faces.push({ up: z.b.w === 0, dx: z.b.dx, dy: z.b.dy, pts: out });
  };

  for (const [r, ring] of rings.entries()) {
    let pts = ring.filter((p, i) => { const q = ring[(i + ring.length - 1) % ring.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02; });
    if (pts.length < 3) return null;
    const n = pts.length, turned = area2(pts) > 0 === (r > 0), stands = ring.length === n ? (i) => gable(r, i) : () => false;
    const own = pts.map((_, i) => (stands(i) ? 0 : 1)); // edge i runs from corner i to the next
    if (turned) { pts = pts.reverse(); own.reverse(); own.push(own.shift()); }
    plan += area2(pts) / 2; count += n;
    if (count > MOST) return null;
    const E = [];
    pts.forEach((p, i) => { const q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); E.push(edge((q[0] - p[0]) / l, (q[1] - p[1]) / l, p[0], p[1], own[i])); });
    // Where an eave runs on in the line of a gable, a small upright side stands between the two.
    const all = []; E.forEach((e, i) => { const f = E[(i + 1) % n], p = pts[(i + 1) % n]; all.push(e); if (e.w !== f.w && Math.abs(e.dx * f.dy - e.dy * f.dx) < 0.09 && e.dx * f.dx + e.dy * f.dy > 0) all.push(e.w ? edge(-e.nx, -e.ny, p[0], p[1], 0) : edge(f.nx, f.ny, p[0], p[1], 0)); });
    const ring0 = all.map((e, i) => corner(all[(i + all.length - 1) % all.length], e, [0, 0], 0));
    if (ring0.some((z) => z.fold)) return null;
    ring0.forEach((z, i) => link(z, ring0[(i + 1) % ring0.length]));
    for (const z of ring0) start(z, 0);
  }

  const drop = (...z) => { for (const q of z) live.delete(q); };
  /** Two fronts left, or one point: the last ridge. */
  const pair = (z, t) => {
    const o = z.next; if (o === z) { drop(z); return true; }
    if (o.next !== z) return false;
    const p = z.fold ? [z.x, z.y, t] : at(z, t), q = o.fold ? [o.x, o.y, t] : at(o, t);
    z.L.push(p); z.R.push(q); close(z); o.L.push(q); o.R.push(p); close(o); drop(z, o);
    return true;
  };
  /** The fronts beside z lie on each other: the shorter ends here, the longer goes on from there. */
  const fold = (z, t) => {
    for (let n = 0; z.fold && n < 40; n++) {
      if (pair(z, t)) return;
      const a = z.prev, b = z.next, q = [z.x, z.y, t], pa = at(a, t), pb = at(b, t), la = Math.hypot(pa[0] - q[0], pa[1] - q[1]), lb = Math.hypot(pb[0] - q[0], pb[1] - q[1]); let y;
      a.L.push(pa); a.R.push(q); close(a); z.L.push(q); z.R.push(pb); close(z); drop(z);
      if (Math.abs(la - lb) < 1e-3) {
        if (a.prev === b) { b.L.push(pb); b.R.push(pa); close(b); drop(a, b); return; }
        y = corner(a.a, b.b, pa, t); y.L = b.L; y.R = b.R; y.L.push(pa); a.prev.R.push(pa); link(a.prev, y); link(y, b.next); drop(a, b);
      } else if (la < lb) { y = corner(a.a, z.b, pa, t); y.L = [pa]; y.R = [pb]; a.prev.R.push(pa); link(a.prev, y); link(y, b); drop(a); }
      else { y = corner(z.a, b.b, pb, t); y.L = b.L; y.R = b.R; y.L.push(pb); a.L = [pa]; a.R = [pb]; link(a, y); link(y, b.next); drop(b); }
      if (y.fold) { [y.x, y.y] = la <= lb ? pa : pb; }
      z = y;
    }
    pair(z, t);
  };
  /** The front from z to its next corner has shrunk to a point. */
  const vanish = (z, t) => {
    const u = z.next, a = z.prev, b = u.next, q = at(u, t);
    if (pair(z, t)) return;
    z.L.push(q); close(z);
    if (a === b) { const pa = at(a, t); a.L.push(pa); a.R.push(q); close(a); u.L.push(q); u.R.push(pa); close(u); drop(a, z, u); return; }
    const y = corner(z.a, u.b, q, t); y.L = u.L; y.R = u.R; y.L.push(q); a.R.push(q); link(a, y); link(y, b); drop(z, u);
    if (y.fold) fold(y, t);
  };
  /** The dent z runs into the front that begins at a. */
  const split = (z, a, t) => {
    const b = a.next, x = z.prev, y = z.next, q = at(z, t), pa = at(a, t), pb = at(b, t);
    a.L.push(pa); a.R.push(pb); close(a);
    const f = a.b, m = corner(f, z.b, q, t), n = corner(z.a, f, q, t);
    m.L = z.L; m.R = z.R; m.L.push(q); x.R.push(q); a.L = [pa]; a.R = [q]; n.L = [q]; n.R = [pb];
    link(a, m); link(m, y); link(x, n); link(n, b); drop(z);
    for (const w of [m, n]) { if (!live.has(w) || pair(w, t)) continue; if (w.fold) { [w.x, w.y] = q; fold(w, t); } }
  };

  let now = 0, far = 0; const stops = [...breaks.filter((b) => b < cap), cap].filter(Number.isFinite).sort((a, b) => a - b);
  for (let guard = 0; live.size; guard++) {
    if (guard > 12 * MOST) return null;
    let when = Infinity, what = null, into = null;
    for (const z of live) { // fronts that shrink; when each does changes only with its corners
      const u = z.next; if (z.with !== u) { const e = z.b, l0 = (u.x - z.x) * e.dx + (u.y - z.y) * e.dy, l1 = (u.u - z.u) * e.dx + (u.v - z.v) * e.dy; z.ends = l1 > -1e-9 ? Infinity : -l0 / l1; z.with = u; }
      const t = z.ends > now ? z.ends : now; if (t < when - EPS) { when = t; what = z; into = null; }
    }
    if (stops.length && stops[0] < when) when = stops[0]; // later ones do not count yet
    for (const z of live) if (z.dent) for (const a of live) { // dents that run into a front
      const f = a.b, pace = f.nx * z.u + f.ny * z.v - f.w; if (pace > -1e-9) continue;
      const t = (f.c - f.nx * z.x - f.ny * z.y) / pace; if (t < now - EPS || t > when - EPS) continue;
      const b = a.next; if (a === z || b === z) continue;
      const s = (z.x + z.u * t) * f.dx + (z.y + z.v * t) * f.dy; if (s < (a.x + a.u * t) * f.dx + (a.y + a.v * t) * f.dy - 1e-5 || s > (b.x + b.u * t) * f.dx + (b.y + b.v * t) * f.dy + 1e-5) continue;
      when = t > now ? t : now; what = z; into = a;
    }
    if (stops.length && stops[0] <= when) {
      now = far = stops.shift();
      for (const z of live) { z.L.push(at(z, now)); z.R.push(at(z.next, now)); }
      for (const z of live) close(z);
      if (now < cap) { for (const z of live) start(z, now); continue; }
      const loops = []; while (live.size) { const [z] = live, loop = []; let q = z; do { loop.push(at(q, now)); live.delete(q); q = q.next; } while (q !== z && loop.length < 400); loops.push(loop); }
      const inside = (p, r) => { let hit = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[j][1] > p[1] !== r[i][1] > p[1] && p[0] < ((r[i][0] - r[j][0]) * (p[1] - r[j][1])) / (r[i][1] - r[j][1]) + r[j][0]) hit = !hit; return hit; };
      for (const l of loops) if (area2(l) > 0) tops.push([l]);
      for (const l of loops) if (area2(l) <= 0) tops.find((q) => inside(l[0], q[0]))?.push(l);
      break;
    }
    if (!what) return null;
    now = far = when;
    if (into) split(what, into, when); else vanish(what, when);
  }
  let sum = 0; for (const f of faces) { if (f.up) continue; const a = area2(f.pts) / 2; if (!Number.isFinite(a) || a < -0.4) return null; sum += a; }
  for (const q of tops) for (const l of q) sum += area2(l) / 2;
  return Math.abs(sum - plan) < 0.6 + 0.012 * plan ? { faces, tops, far } : null;
}
