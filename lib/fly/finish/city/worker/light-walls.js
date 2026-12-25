import { KIND } from '../families.js';
import { DROP_M } from '../new-year.js';
import { LED_LETTERS, LED_LONG, LED_TALL, LED_WIDE, SQUARES, STEEL, toneOfShow } from '../signs.js';

/**
 * Squares made of light: Times Square, Shibuya Crossing, Piccadilly. A front that looks onto
 * the square is a wall of moving pictures from over the shops to `reach` metres: a band across
 * the whole front, running letters, then rows of one to three screens on a steel frame; low
 * houses carry theirs over the roof. The corner tower wears a belt of letters round all its
 * sides and pictures over them, up to its top on the narrow one. What runs on them: ../show.js.
 *
 * A front: { pts (tile units, the house on the left on the way from the first to the last), l (metres), z0, z1, k 0..1, tower }.
 */
const chance = (seed, k) => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

/** What a tile's houses ask: does a front look onto a square, how much (0..1), is it the corner tower? null where no square is near. z14 tile x, y. */
export function squaresNear({ z, x, y, extent, m }) {
  const n = 2 ** z, k = 111320 / m, lat0 = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n))) * 180) / Math.PI, lon0 = ((x + 0.5) / n) * 360 - 180, c = Math.cos((lat0 * Math.PI) / 180);
  const of = ([lat, lon]) => ({ x: extent / 2 + (lon - lon0) * k * c, y: extent / 2 - (lat - lat0) * k }), near = SQUARES.map((q) => ({ ...q, lines: q.lines.map((l) => l.map(of)), tower: q.tower && { ...of(q.tower), r: q.tower[2] / m } })).filter((q) => q.lines.some((l) => l.some((p) => Math.abs(p.x - extent / 2) < extent && Math.abs(p.y - extent / 2) < extent)));
  if (!near.length) return null;
  /** Metres from a point to the nearest line, and the way there. */
  const way = (q, px, py) => { let best = Infinity, wx = 0, wy = 0; for (const l of q.lines) for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], dx = b.x - a.x, dy = b.y - a.y, t = Math.min(1, Math.max(0, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy))), ex = a.x + dx * t - px, ey = a.y + dy * t - py, d = Math.hypot(ex, ey); if (d < best) { best = d; wx = ex; wy = ey; } } return { d: best * m, wx: wx / (best || 1), wy: wy / (best || 1) }; };
  /** pts of a front on its way with the house on the left; answers what light-walls hangs there, or null. to: the way to the square (one tile unit, metres), which must be free. */
  return (pts, l) => {
    const a = pts[0], b = pts.at(-1), mx = pts.length > 2 ? pts[pts.length >> 1].x : (a.x + b.x) / 2, my = pts.length > 2 ? pts[pts.length >> 1].y : (a.y + b.y) / 2, h = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / h, ny = (b.x - a.x) / h;
    for (const q of near) {
      if (q.tower && Math.hypot(mx - q.tower.x, my - q.tower.y) < q.tower.r) return { k: 1, tower: true, pts, to: [nx, ny, 6] };
      const w = way(q, mx, my), k = Math.min(1, Math.max(0, (q.wide * 1.3 - w.d) / (q.wide * 0.4)));
      if (k > 0 && w.wx * nx + w.wy * ny > 0.3) return { k, letters: q.letters, pts, to: [w.wx, w.wy, w.d] };
      // Round the corner of a side street the light goes on for some metres.
      if (pts.length === 2 && l > 12) for (const [p, o] of [[a, b], [b, a]]) if (way(q, p.x, p.y).d < q.wide * 1.1) { const s = Math.min(1, 17 / l), e = { x: p.x + (o.x - p.x) * s, y: p.y + (o.y - p.y) * s }; return { k: 0.7, letters: q.letters, pts: p === a ? [a, e] : [e, b], to: [nx, ny, 6] }; }
    }
    return null;
  };
}

export function hangLightWalls(tile, b, fronts) {
  const { m, detail, lamps } = tile, { put, face, anchorX, anchorZ, salt } = b;
  let turns = 0; // metres of letters so far round the house: they run on at its corners
  fronts.forEach((f, i) => {
    const r = (q) => chance(salt + i * 5.3, q), n = f.pts.length, far = [0];
    for (let j = 1; j < n; j++) far.push(far[j - 1] + Math.hypot(f.pts[j].x - f.pts[j - 1].x, f.pts[j].y - f.pts[j - 1].y) * m);
    const L = far[n - 1], side = f.pts.slice(1).map((p, j) => { const a = f.pts[j], l = Math.hypot(p.x - a.x, p.y - a.y) * m; return [(p.x - a.x) / l, (p.y - a.y) / l]; }); // one metre along each piece
    /** The point s metres along the front and o metres before it, on the mitre where the front bends. */
    const at = (s, o, j) => { const [ux, uy] = side[j], p = f.pts[j], d = s - far[j]; let nx = -uy, ny = ux; const k = d < 1e-3 && j ? j - 1 : d > far[j + 1] - far[j] - 1e-3 && j < n - 2 ? j + 1 : -1; if (k >= 0) { const [vx, vy] = side[k], q = 1 + (ux * vx + uy * vy) * m * m; nx = (nx - vy) / q; ny = (ny + vx) / q; } return [p.x + ux * d + nx * o, p.y + uy * d + ny * o]; };
    const strip = (s0, s1, z0, z1, sheet, pick, { u0 = 0, u1 = 1, out = 0.7, back = false, w = s1 - s0 } = {}) => {
      const q8 = (v) => Math.max(1, Math.min(255, Math.round(v * 4))), rgb = [(pick % 250) / 255, r(90 + pick + z0), 0.5];
      for (let j = 0; j < n - 1; j++) {
        const a = j ? Math.max(s0, far[j]) : s0, e = j < n - 2 ? Math.min(s1, far[j + 1]) : s1; if (e - a < 0.05) continue; // a picture may stand out past the corners
        const U = (s) => u0 + ((u1 - u0) * (s - s0)) / (s1 - s0), v = (s, z, t) => { const c = at(s, out, j); return put(c[0], c[1], z, rgb, U(s) / 4, t / 4, sheet, 9, 1, KIND.sign, q8(w), q8(z1 - z0)); };
        const q = [v(a, z0, 0), v(e, z0, 0), v(e, z1, 1), v(a, z1, 1)];
        if (back) face(detail, q[1], q[0], q[3], q[2]); else face(detail, ...q);
      }
    };
    const led = (s0, s1, z0, z1, sheet, pick, o = {}) => {
      strip(s0, s1, z0, z1, sheet, pick, o);
      const c = toneOfShow(sheet, pick), pieces = Math.max(1, Math.round((s1 - s0) / 9));
      for (let q = 0; q < pieces; q++) { const s = s0 + ((s1 - s0) * (q + 0.5)) / pieces, j = Math.min(n - 2, Math.max(0, far.findIndex((v) => v > s) - 1)), [x, y] = at(s, 1.5, j), [X, Z] = tile.toLocal(x, y); lamps.push(X, (z0 + z1) / 2, Z, c[0], c[1], c[2], ((s1 - s0) * (z1 - z0)) / pieces, anchorX, anchorZ); }
    };
    const channel = (q, of, j = 0) => Math.floor(chance(salt + i, q) * of + j * 5) % of;
    const w = f.tower && L < 15 ? L + 4 : L * 0.97, s0 = (L - w) / 2, low = f.z1 - f.z0 < 27 && !f.tower;
    const top = f.tower ? (L > 14 ? f.z0 + 0.64 * (f.z1 - f.z0) : f.z1 - 2) : low ? f.z1 + (f.k > 0.6 ? 7 + 8 * r(1) : 0) : Math.min(f.z1 - 1.2, f.z0 + (34 + 34 * r(1)) * (0.45 + 0.55 * f.k));
    let z = f.z0 + (f.over ? 0.8 : 5.2 + 1.1 * r(2));
    if (top - z < 4) return;
    const foot = z;
    if (f.tower && !f.over) { // letters round all sides, one line of news over one of prices
      for (const [h, pick] of [[3.1, 0], [2.1, 2]]) { led(0, L, z, z + h, LED_LETTERS, pick, { out: 1, u0: turns / (h * 64), u1: (turns + L) / (h * 64) }); z += h + 0.35; }
      turns += L;
    } else if (w > 15) {
      const h = Math.min(top - z, 11, Math.max(4.6, w / 8.5)), u = Math.max(0.12, w / (h * 16));
      led(s0, s0 + w, z, z + h, LED_LONG, r(4) < 0.55 ? 0 : 1, { u0: r(5), u1: r(5) + u }); z += h + 0.45;
      if (top - z > 6 && r(6) < 0.7) { led(s0, s0 + w, z, z + 1.7, LED_LETTERS, r(7) < 0.4 ? 1 : f.letters ?? (r(7) < 0.8 ? 0 : 2), { u0: r(8), u1: r(8) + w / (1.7 * 64), out: 0.85 }); z += 2.1; }
    }
    for (let c = 0; top - z > 3.6 && c < 12; c++) {
      const left = top - z, tall = w < 9 ? left > 1.5 * w : left > 11 && r(20 + c) < 0.34;
      if (tall) {
        let h = Math.min(left, w < 9 ? 2 * w : 12 + 10 * r(30 + c)); if (left - h < 5) h = left;
        const many = Math.max(1, Math.round(w / (h / 2))), each = w / many;
        for (let j = 0; j < many; j++) led(s0 + j * each + 0.12, s0 + (j + 1) * each - 0.12, z, z + h, LED_TALL, channel(40 + c, 16, j));
        z += h + 0.45;
      } else {
        const many = Math.max(1, Math.round(w / Math.min(2 * left, 17 + 22 * r(50 + c)))), each = w / many, h = Math.min(left, each / (left < each / 2 ? 2.6 : 1.9));
        for (let j = 0; j < many; j++) led(s0 + j * each + 0.12, s0 + (j + 1) * each - 0.12, z, z + h, LED_WIDE, channel(60 + c, 24, j));
        z += h + 0.45;
      }
    }
    // What carries them: a dark frame behind all of it, seen from both sides where it stands over a roof.
    strip(s0 - 0.2, s0 + w + 0.2, foot - 0.3, z - 0.1, STEEL, 0, { out: 0.45 });
    if (z > f.z1 + 1) strip(s0 - 0.2, s0 + w + 0.2, f.z1 - 1, z - 0.1, STEEL, 0, { out: 0.35, back: true });
  });
  const tall = fronts.filter((f) => f.tower && f.z1 > 100);
  if (tall.length) ball(tall.flatMap((f) => f.pts), tall[0].z1);

  /** The ball on the corner tower's mast, all year round: colour flows over it, and on the last evening of the year it comes down (new-year.js; material.js moves what is painted with a third byte of 255). */
  function ball(pts, roof) {
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length, R = 3.3, z = roof + DROP_M + 6;
    /** A ring of n faces round the mast between two heights, r0 metres wide at its foot and r1 at its top; u0..u1 by v0..v1 of the picture. */
    const ring = (n, r0, r1, z0, z1, sheet, pick, v0, v1) => {
      for (let j = 0; j < n; j++) {
        const v = (q, r, h, t) => { const a = (q / n) * 2 * Math.PI; return put(cx + (Math.cos(a) * r) / m, cy - (Math.sin(a) * r) / m, h, [pick / 255, 0.9, sheet === STEEL ? 0.5 : 1], q / n / 4, t / 4, sheet, 9, 1, KIND.sign, 64, 32); };
        face(detail, v(j, r0, z0, v0), v(j + 1, r0, z0, v0), v(j + 1, r1, z1, v1), v(j, r1, z1, v1));
      }
    };
    ring(4, 0.45, 0.25, roof, z, STEEL, 0, 0, 1);
    for (let i = 0; i < 6; i++) { const a = (i / 6 - 0.5) * Math.PI, b = ((i + 1) / 6 - 0.5) * Math.PI; ring(12, Math.cos(a) * R, Math.cos(b) * R, z + Math.sin(a) * R, z + Math.sin(b) * R, LED_WIDE, 1, i / 6, (i + 1) / 6); }
  }
}
