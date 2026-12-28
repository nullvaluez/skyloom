/**
 * How the photograph lies to the outlines. Each source of outlines was drawn over a picture of its own; over the one the game shows it lies up to two metres
 * beside. A house has to stand on its own roof in the picture, or a strip of roof lies on the lawn beside it. So all outlines of one source in a tile move
 * together by the shift at which their walls lie best on edges of the picture. Pure.
 */
const R = 5, W = 2 * R + 1, LEAST = 25, MOST = 260; // pixels tried to each side; outlines it takes; enough of them
const clear = (s) => !!s && !s.rim && s.gain > 0.12 && s.gain - s.here > 0.01;

/**
 * site, ground: as readSite and readGround leave them (metres of the padded square). edge: metres that square reaches past the tile. outlines: metres of the tile.
 * Returns { dx, dy, gain, here (how much better there, and unmoved, than farther off), rim (the best lies on the rim of what was tried) } or null where it cannot say.
 */
export function shiftOf(outlines, { n, cell }, { made, luma }, edge) {
  if (outlines.length < LEAST) return null;
  const sum = new Float64Array(W * W), pts = []; // along every wall: a place in pixels, and a step across the wall
  for (const { ring } of outlines) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), k = Math.floor(l / 1.4); if (k < 2) continue;
    const nx = (-dy / l) * 1.3 / cell, ny = (dx / l) * 1.3 / cell;
    for (let t = 0; t < k; t++) { const s = (t + 0.5) / k, x = (a[0] + dx * s + edge) / cell, y = (a[1] + dy * s + edge) / cell; if (x > R + 3 && y > R + 3 && x < n - R - 3 && y < n - R - 3) pts.push(x, y, nx, ny); }
  }
  const at = (map, x, y) => map[(y | 0) * n + (x | 0)];
  for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) {
    let s = 0;
    for (let i = 0; i < pts.length; i += 4) {
      const x = pts[i] + u, y = pts[i + 1] + v, nx = pts[i + 2], ny = pts[i + 3];
      s += Math.min(60, Math.abs(at(luma, x + nx, y + ny) - at(luma, x - nx, y - ny))) + 0.35 * Math.abs(at(made, x + nx, y + ny) - at(made, x - nx, y - ny));
    }
    sum[(v + R) * W + u + R] = s;
  }
  let best = 0, all = 0, far = 0, m = 0; for (let i = 0; i < sum.length; i++) { all += sum[i]; if (sum[i] > sum[best]) best = i; }
  const mean = all / sum.length, u = best % W, v = (best - u) / W, top = sum[best]; if (!mean) return null;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) if (Math.hypot(i - u, j - v) > 3) { far += sum[j * W + i]; m++; }
  far /= m;
  const peak = (a, c) => { const d = a - 2 * top + c; return d < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / d)) : 0; }, rim = u < 1 || v < 1 || u > W - 2 || v > W - 2;
  return { dx: (u - R + (rim ? 0 : peak(sum[best - 1], sum[best + 1]))) * cell, dy: (v - R + (rim ? 0 : peak(sum[best - W], sum[best + W]))) * cell, gain: (top - far) / mean, here: (sum[R * W + R] - far) / mean, rim };
}

/** At most `n` of a list, spread over all of it. */
const sample = (list, n) => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]));

/** Gives every outline dx, dy: how far it lies beside its roof in the photograph. Returns { source: shift } of those that moved. */
export function register(outlines, site, ground, edge) {
  const from = (o) => o.from || o.highFrom, moved = {};
  for (const src of new Set(outlines.map(from))) { const s = shiftOf(sample(outlines.filter((o) => from(o) === src && o.area > 60 && o.area < 900), MOST), site, ground, edge); if (clear(s)) moved[src] = s; }
  for (const o of outlines) { const s = moved[from(o)]; o.dx = s?.dx ?? 0; o.dy = s?.dy ?? 0; }
  return moved;
}
