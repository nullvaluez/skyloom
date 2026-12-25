import { hyp, inside, onRunway, runwayAt } from './layout.js';
import { ringArea } from './outline.js';
import { BUILT } from './solid.js';

/**
 * Where one watches the airport from: the edge of a hall's roof with aircraft on their stands below it and a runway
 * beyond, nothing in the way. A field without a hall gets a clubhouse (buildings.js draws it like any other).
 */
const ROOM = 26, DEEP = 17; // m: the lounge is that wide and deep
export const BACK = 1.6; // m from the wall to the middle of its floor (LOUNGE_ROOM.glass.baseZ and a hand's width)

/** A house of our own beside the apron or the runway, in the form of sortOut's entries; null where one stands already. */
export function clubhouse(f) {
  if (f.sorted.some((q) => q.kind === BUILT.hall)) return null;
  const big = f.rank !== 'small', L = big ? 27 : 17, W = big ? 10 : 7, r = [...f.runways].sort((a, b) => b.len - a.len)[0];
  let best = null;
  for (let t = 0.2; t <= 0.81; t += 0.04) for (const side of [-1, 1]) for (let c = r.half + 62; c < r.half + 330; c += 14) {
    const s = r.len * t, at = (a, b) => onRunway(r, s + a, side * (c + b)), four = [[-L, -W], [L, -W], [L, W], [-L, W]], [x, z] = at(0, 0), near = f.edge.at(...at(0, -W - 9));
    const score = Math.abs(t - 0.5) * 70 + c * 0.22 + (near < 6 ? 0 : 60);
    if ((best && score >= best.score) || !four.every((q) => f.edge.at(...at(...q)) > 3) || f.runways.some((o) => { const [a, b] = runwayAt(o, x, z); return a > -300 && a < o.len + 300 && Math.abs(b) < o.half + 55; }) || (f.fences.length && !f.fences.some((q) => inside(q, x, z))) || f.buildings.some((b) => hyp(b.x - x, b.z - z) < 34 + Math.sqrt(b.area))) continue;
    best = { score, ring: four.map((q) => at(...q)), x, z };
  }
  if (!best) return null;
  const [ux, uz] = [r.ux, r.uz], area = 4 * L * W;
  return { b: { x: best.x, z: best.z, area, height: 0, pieces: [[best.ring]] }, kind: BUILT.hall, fill: 1, box: { x: best.x, z: best.z, ux, uz, long: L, wide: W, area }, tall: big ? 10.4 : 6.4 };
}

/** -> { x, z on the wall, nx, nz out of it, top: height of the roof's edge, foot: of the ground under the room, runway } or null. After measure() (buildings.js). */
export function balcony(f, height) {
  const halls = f.sorted.filter((q) => q.kind === BUILT.hall && q.top), S = 8, e = f.edge, nx = Math.ceil((e.nx * e.step) / S), nz = Math.ceil((e.nz * e.step) / S), tops = new Float32Array(nx * nz).fill(-1e4);
  for (const { b, top } of f.sorted) if (top) for (const p of b.pieces) {
    const xs = p[0].map((q) => q[0]), zs = p[0].map((q) => q[1]);
    for (let j = Math.max(0, Math.floor((Math.min(...zs) - e.z0) / S)); j <= Math.min(nz - 1, (Math.max(...zs) - e.z0) / S); j++) for (let i = Math.max(0, Math.floor((Math.min(...xs) - e.x0) / S)); i <= Math.min(nx - 1, (Math.max(...xs) - e.x0) / S); i++) if (inside(p, e.x0 + (i + 0.5) * S, e.z0 + (j + 0.5) * S)) tops[j * nx + i] = Math.max(tops[j * nx + i], top);
  }
  const sees = (x, y, z, tx, ty, tz) => { const l = hyp(tx - x, tz - z); for (let d = 14; d < l - 12; d += 8) { const k = Math.floor((z + ((tz - z) * d) / l - e.z0) / S) * nx + Math.floor((x + ((tx - x) * d) / l - e.x0) / S); if (tops[k] > y + ((ty - y) * d) / l) return false; } return true; };
  const spots = [];
  for (const { b, top } of halls) for (const p of b.pieces) {
    const r = p[0], way = ringArea(r) > 0 ? 1 : -1;
    r.forEach(([ax, az], i) => {
      const [bx, bz] = r[(i + 1) % r.length], l = hyp(bx - ax, bz - az);
      if (l < 15 || f.cut(ax, az, bx, bz)) return;
      const ux = (bx - ax) / l, uz = (bz - az) / l, ox = uz * way, oz = -ux * way; // out of the hall
      for (let s = Math.min(l / 2, ROOM / 2); s <= l - Math.min(l / 2, ROOM / 2) + 0.1; s += 12) {
        const x = ax + ux * s, z = az + uz * s, floor = [[-9, 5], [0, 5], [9, 5], [-9, DEEP - 3], [0, DEEP - 3], [9, DEEP - 3]].filter(([a, d]) => inside(p, x + ux * a - ox * d, z + uz * a - oz * d)).length;
        if (floor < 4 || f.edge.at(x + ox * 14, z + oz * 14) > 4) continue;
        const front = (tx, tz) => { const dx = tx - x, dz = tz - z, d = hyp(dx, dz); return [d, (dx * ox + dz * oz) / d]; };
        const y = top + 1.4;
        let score = Math.min(l, 60) * 0.004 + floor * 0.03, many = 0;
        for (const q of f.fleet) { const [d, c] = front(q.x, q.z); if (d > 22 && d < 300 && c > 0.42 && sees(x + ox, y, z + oz, q.x, q.matrix[13] + 1, q.z)) many += ((c > 0.8 ? 1 : 0.6) * (q.r > 22 ? 1.4 : q.r < 9 ? 0.12 : 1)) / (1 + (d / 110) ** 2); }
        for (const a of [-0.8, -0.4, 0, 0.4, 0.8]) { const dx = ox * Math.cos(a) - oz * Math.sin(a), dz = oz * Math.cos(a) + ox * Math.sin(a); if (sees(x + ox, y, z + oz, x + dx * 260, y - 9, z + dz * 260)) score += 0.45; } // room before the window
        spots.push({ x: x + ox * 0.45, z: z + oz * 0.45, nx: ox, nz: oz, top, score: score + Math.min(4, many) });
      }
    });
  }
  spots.sort((a, b) => b.score - a.score);
  let best = null;
  for (const q of spots.slice(0, 60)) {
    const y = q.top + 1.5;
    let far = 0, of = 0, most = 0;
    f.runways.forEach((r, k) => { let mine = 0; for (const t of [0.08, 0.22, 0.36, 0.5, 0.64, 0.78, 0.92]) { const [x, z] = onRunway(r, r.len * t, 0), d = hyp(x - q.x, z - q.z), c = ((x - q.x) * q.nx + (z - q.z) * q.nz) / d; if (c > 0.35 && d < 2400 && sees(q.x, y, q.z, x, r.ya + 5, z)) mine += (0.4 + 0.6 * c) / (1 + (d / 900) ** 2); } if (mine > most) { most = mine; of = k; } far += mine; });
    const score = q.score + 1.1 * Math.min(3, far);
    if (!best || score > best.score) best = { ...q, score, runway: of };
  }
  if (!best) return null;
  const foot = height(best.x - best.nx * BACK, best.z - best.nz * BACK);
  return { ...best, foot: Number.isFinite(foot) ? foot : best.top - 10 };
}
