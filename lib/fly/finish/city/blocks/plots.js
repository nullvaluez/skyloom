/**
 * The blocks between the streets of a tile, from the map alone: roads, rails,
 * water, parks and mapped houses are drawn into a raster, what is left falls into
 * pieces, and the outline of every piece comes back as a polygon.
 *
 *   plotsOf(vt, { m, widths }) -> { plots: [{ ring: [[x, y], ..], area, mapped }], solid(x, y), side }
 *
 * Metres from the tile's north-west corner, x east, y south. m: metres a tile
 * unit. widths: half the width of a road class in metres. mapped: share of the
 * plot that mapped houses cover. solid: what the raster holds at a point, HOUSE or other.
 */
const CELL = 2, ROAD = 1, SHUT = 3;
export const HOUSE = 2;
const HALF = { motorway: 13, trunk: 12, primary: 10, secondary: 8.5, tertiary: 6.5, minor: 3.6, service: 2.6, track: 2, path: 1.2, rail: 5, busway: 5, raceway: 6 };
/** Ground nobody builds houses on. */
const OPEN = new Set(['cemetery', 'pitch', 'stadium', 'track', 'playground', 'school', 'university', 'college', 'hospital', 'military', 'railway', 'quarry', 'dam', 'zoo', 'theme_park', 'garages', 'bus_station', 'library', 'kindergarten']);
const GREEN = new Set(['wood', 'grass', 'farmland', 'wetland', 'ice', 'sand', 'rock', 'forest', 'park']);

/** Fills the rings of a polygon by even-odd rule, row by row. */
function pour(grid, n, rings, k, value, over) {
  let y0 = Infinity, y1 = -Infinity; for (const r of rings) for (const p of r) { const y = p.y * k; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const xs = [];
  for (let j = Math.max(0, Math.floor(y0)); j <= Math.min(n - 1, Math.floor(y1)); j++) {
    const y = j + 0.5; xs.length = 0;
    for (const r of rings) for (let i = 0, q = r.length - 1; i < r.length; q = i++) { const a = r[q].y * k, b = r[i].y * k; if (a > y !== b > y) xs.push(r[q].x * k + ((y - a) / (b - a)) * (r[i].x - r[q].x) * k); }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) for (let c = Math.max(0, Math.round(xs[i])), e = Math.min(n, Math.round(xs[i + 1])); c < e; c++) { const at = j * n + c; if (over || !grid[at]) grid[at] = value; }
  }
}
/** A line `h` cells wide to each side. */
function stroke(grid, n, x0, y0, x1, y1, h, value) {
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-9, hh = h * h, a = Math.min(x0, x1) - h, b = Math.max(x0, x1) + h, slope = Math.abs(dy) > 1e-6 ? dx / dy : 0, wide = slope ? (h * Math.sqrt(l2)) / Math.abs(dy) + 1 : 0; // of a slanting line each row holds only a short piece
  for (let j = Math.max(0, Math.floor(Math.min(y0, y1) - h)), je = Math.min(n - 1, Math.ceil(Math.max(y0, y1) + h)); j <= je; j++) for (let at = x0 + slope * (j + 0.5 - y0), i = Math.max(0, Math.floor(slope ? Math.max(a, at - wide) : a)), ie = Math.min(n - 1, Math.ceil(slope ? Math.min(b, at + wide) : b)); i <= ie; i++) {
    const px = i + 0.5 - x0, py = j + 0.5 - y0, t = Math.max(0, Math.min(1, (px * dx + py * dy) / l2)), ex = px - dx * t, ey = py - dy * t; if (ex * ex + ey * ey <= hh) grid[j * n + i] = value;
  }
}
/** Douglas and Peucker on a closed line. */
function thin(ring, tol) {
  const keep = new Uint8Array(ring.length), far = (a, b) => { const A = ring[a], B = ring[b % ring.length], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy); let best = tol, at = -1; for (let i = a + 1; i < b; i++) { const p = ring[i], d = l > 1e-9 ? Math.abs((p[0] - A[0]) * dy - (p[1] - A[1]) * dx) / l : Math.hypot(p[0] - A[0], p[1] - A[1]); if (d > best) { best = d; at = i; } } return at; };
  let half = 0, most = -1; ring.forEach((p, i) => { const d = Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]); if (d > most) { most = d; half = i; } });
  keep[0] = keep[half] = 1; const todo = [[0, half], [half, ring.length]];
  while (todo.length) { const [a, b] = todo.pop(), i = far(a, b); if (i > 0) { keep[i] = 1; todo.push([a, i], [i, b]); } }
  return ring.filter((_, i) => keep[i]);
}

export function plotsOf(vt, { m, widths = {}, most = 400000, least = 90 }) {
  const side = 4096 * m, n = Math.ceil(side / CELL), k = m / CELL, grid = new Uint8Array(n * n), half = { ...HALF, ...widths };
  const each = (layer, f) => { const L = vt.layers[layer]; if (L) for (let i = 0; i < L.length; i++) { const q = L.feature(i); f(q, q.properties); } };
  each('landcover', (q, p) => { if (GREEN.has(p.class) && p.subclass !== 'garden') pour(grid, n, q.loadGeometry(), k, SHUT); });
  each('landuse', (q, p) => { if (OPEN.has(p.class)) pour(grid, n, q.loadGeometry(), k, SHUT); });
  each('water', (q) => pour(grid, n, q.loadGeometry(), k, SHUT, true));
  each('aeroway', (q) => { if (q.type === 3) pour(grid, n, q.loadGeometry(), k, SHUT, true); });
  each('building', (q) => pour(grid, n, q.loadGeometry(), k, HOUSE, true));
  each('transportation', (q, p) => {
    if (q.type !== 2 || p.brunnel === 'tunnel' || p.class === 'transit' && p.subclass === 'subway' || p.class === 'ferry') return;
    const h = (half[p.class] ?? (p.class === 'transit' ? 4 : 3)) * (p.ramp ? 0.6 : 1) / CELL; if (!h) return;
    for (const line of q.loadGeometry()) for (let i = 1; i < line.length; i++) stroke(grid, n, line[i - 1].x * k, line[i - 1].y * k, line[i].x * k, line[i].y * k, Math.max(0.75, h), ROAD);
  });
  // Pieces of open ground: a flood over runs, each with its box and what mapped houses stand in it.
  const seen = new Uint8Array(n * n), plots = [], stack = [], cells = most / CELL / CELL;
  for (let s = 0; s < n * n; s++) {
    if (seen[s] || grid[s] === ROAD || grid[s] === SHUT) continue;
    let count = 0, houses = 0, x0 = n, x1 = 0, y0 = n, y1 = 0; stack.length = 0; stack.push(s); seen[s] = 1; const start = s;
    while (stack.length) {
      const c = stack.pop(), x = c % n, y = (c - x) / n; count++; if (grid[c] === HOUSE) houses++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && !seen[c - 1] && (grid[c - 1] === 0 || grid[c - 1] === HOUSE)) { seen[c - 1] = 1; stack.push(c - 1); }
      if (x < n - 1 && !seen[c + 1] && (grid[c + 1] === 0 || grid[c + 1] === HOUSE)) { seen[c + 1] = 1; stack.push(c + 1); }
      if (y > 0 && !seen[c - n] && (grid[c - n] === 0 || grid[c - n] === HOUSE)) { seen[c - n] = 1; stack.push(c - n); }
      if (y < n - 1 && !seen[c + n] && (grid[c + n] === 0 || grid[c + n] === HOUSE)) { seen[c + n] = 1; stack.push(c + n); }
    }
    if (count * CELL * CELL < least || count > cells || Math.min(x1 - x0, y1 - y0) * CELL < 6) continue;
    // Its outline, along the edges of the cells, the piece on the right hand. `start` is its first cell in reading order, so its top edge is outline.
    const free = (x, y) => x >= 0 && y >= 0 && x < n && y < n && (grid[y * n + x] === 0 || grid[y * n + x] === HOUSE), sx = start % n, sy = (start - sx) / n, ring = [];
    let x = sx, y = sy, d = 0; // d: 0 east, 1 south, 2 west, 3 north; (x, y) a corner of the raster
    const right = [[0, 0], [-1, 0], [-1, -1], [0, -1]], left = [[0, -1], [0, 0], [-1, 0], [-1, -1]], step = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (let guard = 0; guard < 60000; guard++) {
      const ahead = free(x + left[d][0], y + left[d][1]), here = free(x + right[d][0], y + right[d][1]);
      if (ahead && here) { ring.push([x, y]); d = (d + 3) % 4; } else if (!here) { ring.push([x, y]); d = (d + 1) % 4; if (x === sx && y === sy && d === 0) break; continue; }
      x += step[d][0]; y += step[d][1];
      if (x === sx && y === sy && d === 3) break; if (x === sx && y === sy && d === 0) break;
    }
    if (ring.length < 4) continue;
    const out = thin(ring.map(([a, b]) => [a * CELL, b * CELL]), 1.7); if (out.length > 2) plots.push({ ring: out.map(([a, b]) => [Math.min(side, a), Math.min(side, b)]), area: count * CELL * CELL, mapped: houses / count });
  }
  return { plots, side, solid: (x, y) => { const i = Math.floor(x / CELL), j = Math.floor(y / CELL); return i < 0 || j < 0 || i >= n || j >= n ? SHUT : grid[j * n + i]; } };
}
