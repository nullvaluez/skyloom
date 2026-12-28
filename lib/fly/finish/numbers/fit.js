import { inside } from './open.js';

/**
 * A true outline as what the house of HOMES can be: a body and up to three wings, all of them rectangles in the frame of the front (u to the right of somebody
 * on the street who looks at the house, v towards the street, metres from the middle of the outline). Pure.
 *
 * The walls of the ring cut the plan into cells, every corner one line along and one across; a rectangle is a run of cells that are nearly all house. The
 * largest is the body, then the largest that touches it, three times. That is done twice, once with a small yard between two wings taken for house and once
 * without, and the one that leaves less of the plan out is it.
 */
export const LIMITS = {
  same: 0.7, share: [0.86, 0.96], least: 4.5, side: 1.5, touch: 1.4, // m between two walls that count as one; share of a rectangle that is house, both ways; m2 and m a wing adds at least; m of wall it shares with the body
  front: 6.3, x: 12.6, wing: 15, back: 12.6, deep: 25, body: 35.4, // what the row of a home can hold (homes/row.js), m
};

/** ring turned into the frame of a front that looks along (fx, fy), round (x, y). */
export const toFrame = (ring, x, y, fx, fy) => ring.map(([a, b]) => [(a - x) * fy - (b - y) * fx, (a - x) * fx + (b - y) * fy]);

/** Where walls lie, those closer than a step taken as one. A wall longer than any body is cut: what is left of it becomes a wing. */
function lines(list) {
  const s = list.sort((a, b) => a - b), out = []; let sum = s[0], n = 1;
  for (let i = 1; i <= s.length; i++) if (i < s.length && s[i] - sum / n < LIMITS.same) { sum += s[i]; n++; } else { out.push(sum / n); sum = s[i]; n = 1; }
  return out.flatMap((v, i) => (v - out[i - 1] > LIMITS.body ? [out[i - 1] + Math.min(LIMITS.body, v - out[i - 1] - LIMITS.side) - 0.01, v] : [v]));
}
/** Does a wing touch the body along a wall, so that its roof joins? */
function touches(b, r) {
  const u = Math.min(b[2], r[2]) - Math.max(b[0], r[0]), v = Math.min(b[3], r[3]) - Math.max(b[1], r[1]);
  return (u >= LIMITS.touch && v > -0.05) || (v >= LIMITS.touch && u > -0.05);
}

/** The rectangles [u0, v0, u1, v1] that make up a plan, the body first; null where there is none. */
export function split(plan, most = 4) {
  const U = lines(plan.map((p) => p[0])), V = lines(plan.map((p) => p[1])), nu = U.length - 1, nv = V.length - 1, w = nu + 1; if (nu < 1 || nv < 1 || nu > 40 || nv > 40) return null;
  const full = new Float64Array(nu * nv), NINE = [0.17, 0.5, 0.83]; // share of each cell that is house, by nine points
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const a of NINE) for (const b of NINE) if (inside(plan, U[i] + (U[i + 1] - U[i]) * a, V[j] + (V[j + 1] - V[j]) * b)) full[j * nu + i] += 1 / 9;
  // Sums over all cells before a corner: any rectangle is four of them.
  const sums = (of) => { const s = new Float64Array(w * (nv + 1)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) s[(j + 1) * w + i + 1] = s[j * w + i + 1] + s[(j + 1) * w + i] - s[j * w + i] + of(j * nu + i) * (U[i + 1] - U[i]) * (V[j + 1] - V[j]); return (i0, j0, i1, j1) => s[j1 * w + i1] - s[j0 * w + i1] - s[j1 * w + i0] + s[j0 * w + i0]; };
  const house = sums((c) => full[c]), cut = (share) => {
    const free = new Uint8Array(nu * nv).fill(1), rects = []; // not yet part of a rectangle
    while (rects.length < most) {
      const [body] = rects, fresh = sums((c) => (free[c] ? 2 * full[c] - 1 : 0)); let top = null; // what a rectangle adds: ground of the house less ground beside it
      for (let i0 = 0; i0 < nu; i0++) for (let j0 = 0; j0 < nv; j0++) for (let i1 = i0 + 1; i1 <= nu; i1++) for (let j1 = j0 + 1; j1 <= nv; j1++) {
        const wide = U[i1] - U[i0], deep = V[j1] - V[j0], all = wide * deep;
        if (Math.min(wide, deep) < (body ? LIMITS.side : 3.4) || Math.max(wide, deep) > LIMITS.body || house(i0, j0, i1, j1) < share * all) continue;
        const adds = fresh(i0, j0, i1, j1), worth = adds - (body ? 0 : 0.12 * Math.abs(wide - deep));
        if (top && !(worth > top.worth + 0.05 || (worth > top.worth - 0.05 && all < top.all))) continue;
        const r = [U[i0], V[j0], U[i1], V[j1]]; if (!body || touches(body, r)) top = { worth, all, adds, r, at: [i0, j0, i1, j1] };
      }
      if (!top || (body && top.adds < LIMITS.least)) break;
      rects.push(top.r); const [i0, j0, i1, j1] = top.at; for (let j = j0; j < j1; j++) free.fill(0, j * nu + i0, j * nu + i1);
    }
    return { rects, hits: sums((c) => (free[c] ? 0 : 2 * full[c] - 1))(0, 0, nu, nv) };
  };
  const [a, b] = LIMITS.share.map(cut), { rects } = b.hits > a.hits + 0.5 ? b : a; return rects.length ? rects : null;
}

/** The rectangles as the numbers of a row: { w, d, x, z (the body's middle), wings: [{ x, w, out, d }], rear: { x, w, out } }. grown: metres the roof reaches over the walls, for an outline seen from the air is that of the roof. */
export function toRow(rects, grown = 0) {
  const [b, ...rest] = rects.map((r) => [r[0] + grown, r[1] + grown, r[2] - grown, r[3] - grown]), o = { x: (b[0] + b[2]) / 2, z: (b[1] + b[3]) / 2, w: b[2] - b[0], d: b[3] - b[1], wings: [], rear: null }, L = LIMITS;
  for (const r of rest) {
    const x = (r[0] + r[2]) / 2 - o.x, w = r[2] - r[0], front = r[3] - b[3], back = b[1] - r[1], behind = r[3] <= b[1] + 1.2; if (w > L.wing || Math.abs(x) > L.x) continue;
    if (behind && !o.rear && back <= L.back) { o.rear = { x, w, out: back }; continue; }
    // Any other stands as a wing by its front edge, and reaches into the body when that lies too far back. One that stands out too far ends a little earlier.
    const out = Math.max(-L.front, Math.min(L.front, front)), d = b[3] + out - r[1];
    if (o.wings.length < 2 && d <= L.deep && (behind || (out - front < 0.4 && front - out < 0.35 * (r[3] - r[1])))) o.wings.push({ x, w, out, d });
  }
  return o;
}
