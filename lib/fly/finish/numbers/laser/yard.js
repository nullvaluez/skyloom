/**
 * Where the drive of a house leads, out of the finest photograph (.23 m a pixel): the wall its garage opens in and the way to the street. Four houses of five in a new American suburb have
 * their garage in front; a large one turns it to the side, and the photograph shows that plainer than anything else: eight metres of pale ground before a wall that no walk needs. Pure.
 *
 *   readYard(picture, ring, others, streets, tone)  ->  { x, z, nx, nz, wide, deep, way: [[x, z] ...], across, bright, sure } or null
 *
 * picture: { px (RGB or RGBA), n, stride, cell (m), x0, z0 (its corner) }, a square round the house; ring: its outline, others: those beside it, streets: [x0, z0, x1, z1, half its width] each: all in true
 * metres of the tile, as the photograph has them; tone: { grey, lawn }: how green a street and a lawn are there (homes/roofs.js readGround).
 * x, z: the middle of the garage doors on the outline; nx, nz: out of that wall; wide, deep: of the ground paved before it; way: from there to the street, across: how wide it is; bright: 0..255.
 */
const NONE = 0, PAVED = 1, STREET = 2, OWN = 3, LAWN = 4, SHADE = 5, HOUSE = 6;
/** m, unless said otherwise. */
export const K = {
  std: 13, warm: 0.075, cool: -0.09, // how restless, how yellow and how blue paved ground may be
  bright: 1.8, shade: 0.45, // so many times as bright as a lawn in the sun: concrete, however restless under the shade of a bare tree; what is less than so much as bright as a lawn in the sun lies in the shade: there a lawn and asphalt look alike, and concrete is blue
  close: 0.6, car: 16, // joints and the edge of a pavement that crosses are closed; a hole of so many m2 is a car
  lane: 0.7, doubt: 5, piece: 6, // half of the narrowest drive; how far it may be out of sight at one place; m2 of a piece one can stand on
  first: 1, deep: 7.6, step: 0.4, widths: [2.8, 3.6, 4.4, 5.2, 6, 6.8, 7.6, 8.4], // the window that is moved along each wall
  fill: 0.7, known: { front: 0.36, side: 0.5 }, bar: 0.62, least: { front: 2.8, side: 4.4 }, // shares of it that are paved and in sight, what they must be worth together, and the narrowest that counts
  close_: 3.2, touch: 0.6, // so near its wall as much of what is in sight must be paved: the court of a neighbour begins behind a strip of lawn
};

/** Distance of every cell to the nearest one with d = 0, in thirds of a cell, by two sweeps. */
function spread(d, n) {
  for (let y = 0; y < n; y++) for (let x = 0, i = y * n; x < n; x++, i++) { let v = d[i]; if (!v) continue; if (x && d[i - 1] + 3 < v) v = d[i - 1] + 3; if (y) { if (d[i - n] + 3 < v) v = d[i - n] + 3; if (x && d[i - n - 1] + 4 < v) v = d[i - n - 1] + 4; if (x < n - 1 && d[i - n + 1] + 4 < v) v = d[i - n + 1] + 4; } d[i] = v; }
  for (let y = n - 1; y >= 0; y--) for (let x = n - 1, i = y * n + x; x >= 0; x--, i--) { let v = d[i]; if (!v) continue; if (x < n - 1 && d[i + 1] + 3 < v) v = d[i + 1] + 3; if (y < n - 1) { if (d[i + n] + 3 < v) v = d[i + n] + 3; if (x < n - 1 && d[i + n + 1] + 4 < v) v = d[i + n + 1] + 4; if (x && d[i + n - 1] + 4 < v) v = d[i + n - 1] + 4; } d[i] = v; }
  return d;
}
const away = (n, open) => { const d = new Uint16Array(n * n); for (let i = 0; i < d.length; i++) d[i] = open(i) ? 0 : 60000; return spread(d, n); };

/** Marks every cell whose middle lies in a ring. */
function fill(kind, { n, cell, x0, z0 }, ring, value) {
  const rows = ring.map((p) => p[1]), a = Math.max(0, Math.floor((Math.min(...rows) - z0) / cell)), b = Math.min(n - 1, Math.ceil((Math.max(...rows) - z0) / cell));
  for (let y = a; y <= b; y++) {
    const Z = z0 + (y + 0.5) * cell, cuts = []; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; if (p[1] > Z !== q[1] > Z) cuts.push(p[0] + ((Z - p[1]) / (q[1] - p[1])) * (q[0] - p[0])); }); cuts.sort((p, q) => p - q);
    for (let k = 0; k + 1 < cuts.length; k += 2) for (let x = Math.max(0, Math.ceil((cuts[k] - x0) / cell - 0.5)); x < n && x0 + (x + 0.5) * cell < cuts[k + 1]; x++) kind[y * n + x] = value;
  }
}

/** What the map says of the square: OWN and HOUSE, STREET, and nothing. */
export function mapOf(q, ring, others, streets) {
  const { n, cell } = q, kind = new Uint8Array(n * n); for (const o of others) fill(kind, q, o, HOUSE); fill(kind, q, ring, OWN);
  for (const [a, b, c, d, half] of streets) { // a street, or a place where one turns: a line without length
    const ex = c - a, ez = d - b, l2 = ex * ex + ez * ez || 1, lo = (v, w, o) => Math.max(0, Math.floor((Math.min(v, w) - half - o) / cell)), hi = (v, w, o) => Math.min(n - 1, Math.ceil((Math.max(v, w) + half - o) / cell));
    for (let y = lo(b, d, q.z0); y <= hi(b, d, q.z0); y++) for (let x = lo(a, c, q.x0); x <= hi(a, c, q.x0); x++) { const X = q.x0 + (x + 0.5) * cell - a, Z = q.z0 + (y + 0.5) * cell - b, t = Math.max(0, Math.min(1, (X * ex + Z * ez) / l2)); if ((X - t * ex) ** 2 + (Z - t * ez) ** 2 < half * half && kind[y * n + x] !== OWN) kind[y * n + x] = STREET; }
  }
  return kind;
}

/** What lies round the house, written into kind: { kind, whole (paved, joints and cars closed), thick (thirds of a cell to its edge), sun: how bright a lawn is }. */
export function groundOf(q, kind, tone) {
  const { px, n, stride = 3, cell } = q, N = n * n, W = n + 1, luma = new Uint8Array(N), sums = [0, 1, 2, 3].map(() => new Float64Array(W * W)), [sR, sG, sB, s2] = sums;
  for (let y = 0, i = 0; y < n; y++) { let r = 0, g = 0, b = 0, l2 = 0; for (let x = 0; x < n; x++, i++) { const o = i * stride, R = px[o], G = px[o + 1], B = px[o + 2], l = (77 * R + 151 * G + 28 * B) >> 8, j = (y + 1) * W + x + 1; luma[i] = l; r += R; g += G; b += B; l2 += l * l; sR[j] = sR[j - W] + r; sG[j] = sG[j - W] + g; sB[j] = sB[j - W] + b; s2[j] = s2[j - W] + l2; } }
  const r = Math.max(1, Math.round(0.45 / cell)), cut = tone.grey + 0.42 * Math.max(0.03, tone.lawn - tone.grey);
  // How bright a lawn is in the sun of that day.
  const hist = new Uint32Array(256); let all = 0, sun = 80; for (let i = 0; i < N; i += 3) { const o = i * stride, s = px[o] + px[o + 1] + px[o + 2] + 1; if (!kind[i] && luma[i] > 45 && (2 * px[o + 1] - px[o] - px[o + 2]) / s > cut + 0.02) { hist[luma[i]]++; all++; } } if (all > 200) { let left = all / 2; for (sun = 0; sun < 255 && (left -= hist[sun]) > 0;) sun++; }
  const dim = Math.max(30, K.shade * sun);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    if (kind[i]) continue; const a = Math.max(0, x - r), b = Math.max(0, y - r), c = Math.min(n, x + r + 1), d = Math.min(n, y + r + 1), m = (c - a) * (d - b), p = d * W + c, u = b * W + c, v = d * W + a, w = b * W + a, R = (sR[p] - sR[u] - sR[v] + sR[w]) / m, G = (sG[p] - sG[u] - sG[v] + sG[w]) / m, B = (sB[p] - sB[u] - sB[v] + sB[w]) / m;
    const s = R + G + B + 1, l = 0.3 * R + 0.59 * G + 0.11 * B, green = (2 * G - R - B) / s, warm = (R - B) / s, rough = Math.sqrt(Math.max(0, (s2[p] - s2[u] - s2[v] + s2[w]) / m - l * l));
    kind[i] = l < dim ? SHADE : (l < 1.05 * sun && warm < -0.035 && green < 0) || (green < cut && warm < K.warm + (l > 150 ? 0.03 : 0) && warm > K.cool && (l > K.bright * sun || rough < K.std * (l > 120 ? 1.6 : 1))) ? PAVED : green > cut + 0.01 && l < 170 ? LAWN : NONE;
  }
  const house = (i) => kind[i] === OWN || kind[i] === HOUSE, is = (i) => kind[i] === PAVED || kind[i] === STREET, third = cell / 3, grown = away(n, is), back = away(n, (i) => grown[i] * third > K.close && !house(i)), whole = new Uint8Array(N);
  for (let i = 0; i < N; i++) whole[i] = is(i) || (kind[i] === NONE && grown[i] * third <= K.close && back[i] * third > K.close - 0.05) ? 1 : 0;
  // A hole in it as large as a car is one.
  const seen = new Uint8Array(N), list = []; for (let i = 0; i < N; i++) if (!whole[i] && !seen[i]) {
    list.length = 0; list.push(i); seen[i] = 1; let rim = false; for (let k = 0; k < list.length; k++) { const c = list[k], x = c % n; if (house(c) || !x || x === n - 1 || c < n || c >= N - n) { rim = true; continue; } for (const j of [c - 1, c + 1, c - n, c + n]) if (!whole[j] && !seen[j]) { seen[j] = 1; list.push(j); } }
    if (!rim && list.length * cell * cell < K.car) for (const c of list) whole[c] = 1;
  }
  return { ...q, kind, whole, thick: away(n, (i) => !whole[i] && !house(i)), sun };
}

/** Which of it a car reaches from the street, and how: { reach, from: the cell one comes from, -1 a street }. A drive is out of sight here and there, under a tree or its shade: every such stretch by itself may be so long, and whoever stands on a good piece of it again has none left. */
export function reachOf({ n, cell, kind, whole, thick }) {
  const N = n * n, third = cell / 3, wide = (i) => whole[i] && thick[i] * third >= K.lane && kind[i] !== OWN && kind[i] !== HOUSE, good = new Uint8Array(N), seen = new Uint8Array(N), list = [];
  for (let i = 0; i < N; i++) if (!seen[i] && wide(i)) { list.length = 0; list.push(i); seen[i] = 1; for (let k = 0; k < list.length; k++) { const c = list[k], x = c % n; for (const j of [x ? c - 1 : -1, x < n - 1 ? c + 1 : -1, c - n, c + n]) if (j >= 0 && j < N && !seen[j] && wide(j)) { seen[j] = 1; list.push(j); } } if (list.length * cell * cell > K.piece) for (const c of list) good[c] = 1; }
  const most = Math.round(K.doubt / cell), cost = new Uint16Array(N).fill(60000), next = Array.from({ length: most + 1 }, () => []); for (let i = 0; i < N; i++) if (kind[i] === STREET) { cost[i] = 0; next[0].push(i); }
  for (let c = 0; c <= most;) {
    const i = next[c].pop(); if (i === undefined) { c++; continue; } if (cost[i] !== c) continue; const x = i % n; let low = c;
    for (const j of [x ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n]) { if (j < 0 || j >= N || kind[j] === OWN || kind[j] === HOUSE) continue; const d = good[j] ? 0 : c + (wide(j) ? 0 : kind[j] === LAWN ? 3 : 1); if (d <= most && d < cost[j]) { cost[j] = d; next[d].push(j); if (d < low) low = d; } } c = low;
  }
  const near = away(n, (i) => cost[i] <= most && wide(i)), reach = new Uint8Array(N); for (let i = 0; i < N; i++) if (whole[i] && kind[i] !== STREET && near[i] * third <= K.lane + 0.35) reach[i] = 1; return { reach, cost, most };
}

/** The walls of a ring, those that lie in one line and look the same way together: { o: out of it, t: along it, c: how far out it lies, spans }. */
function wallsOf(ring) {
  const m = ring.length, area = ring.reduce((s, p, i) => { const q = ring[(i + 1) % m]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), way = area > 0 ? 1 : -1, out = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % m], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.4) return; const t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], o = [t[1] * way, -t[0] * way];
    let w = out.find((w) => w.o[0] * o[0] + w.o[1] * o[1] > 0.96 && Math.abs(((a[0] + b[0]) / 2) * w.o[0] + ((a[1] + b[1]) / 2) * w.o[1] - w.c) < 0.9); if (!w) out.push((w = { o, t, c: a[0] * o[0] + a[1] * o[1], spans: [] })); w.spans.push([a, b].map((p) => p[0] * w.t[0] + p[1] * w.t[1]).sort((p, q) => p - q));
  });
  return out;
}

/** The windows before each wall that look like the ground before a garage, the best first. look: where the house's front looks. */
export function windowsOf(g, reach, ring, look) {
  const { n, cell, x0, z0, kind } = g, third = cell / 3, mine = away(n, (i) => kind[i] === OWN), other = away(n, (i) => kind[i] === HOUSE), at = (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i; }, all = [];
  const middle = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]), ahead = ([x, z]) => (x - middle[0]) * look[0] + (z - middle[1]) * look[1], back = Math.min(...ring.map(ahead));
  for (const { o, t, c, spans } of wallsOf(ring)) {
    const s0 = Math.min(...spans.map((s) => s[0])), s1 = Math.max(...spans.map((s) => s[1])), cols = []; if (s1 - s0 < 2.4) continue;
    for (let s = s0 + K.step / 2; s < s1; s += K.step) {
      const on = spans.some((v) => s > v[0] - 0.3 && s < v[1] + 0.3); let hit = 0, know = 0, m = 0, h1 = 0, k1 = 0; for (let d = K.first; d < K.deep; d += K.step) { if (d < K.close_) { h1 = hit; k1 = know; } const i = at(t[0] * s + o[0] * (c + d), t[1] * s + o[1] * (c + d)); if (i < 0) break; m++; const k = kind[i]; if (k === STREET) { if (d < 3) know++; break; } if (k === OWN || k === HOUSE) { know++; continue; } if (reach[i]) { know++; if (mine[i] * third <= other[i] * third + 0.6) hit++; } else if (k !== SHADE) know += k === NONE ? 0.5 : 1; } // a car says little
      cols.push(on ? [hit, know, m, h1, k1] : [0, m, m, 0, 0]);
    }
    const front = o[0] * look[0] + o[1] * look[1], side = front > 0.7 ? 'front' : 'side'; let best = null; if (front < -0.7) continue; // behind the house lie terraces
    for (const w of K.widths) { const k = Math.round(w / K.step), kk = Math.min(k, cols.length); if (k > cols.length + 1) break; for (let a = 0; a + kk <= cols.length; a++) { let hit = 0, know = 0, m = 0, h1 = 0, k1 = 0; for (let j = a; j < a + kk; j++) { hit += cols[j][0]; know += cols[j][1]; m += cols[j][2]; h1 += cols[j][3]; k1 += cols[j][4]; } const share = hit / Math.max(1, know), known = know / Math.max(1, m); if (share < K.fill || h1 < K.touch * k1 || known < K.known[side === 'front' ? 'front' : 'side']) continue; const worth = w * share * (0.5 + 0.5 * known); if (!(best?.worth >= worth)) best = { worth, wide: w, share, known, s: s0 + (a + kk / 2) * K.step }; } }
    if (!best) continue; const p = [t[0] * best.s + o[0] * c, t[1] * best.s + o[1] * c]; let past = 0;
    if (side === 'side') { let hit = 0, m = 0; const deep = back - ahead(p); for (let v = 1; v < 6; v += K.step) for (let d = 0.6; d < 5; d += K.step) { const i = at(p[0] + o[0] * d + look[0] * (deep - v), p[1] + o[1] * d + look[1] * (deep - v)); if (i < 0) continue; m++; hit += reach[i] ? 1 : kind[i] === SHADE || kind[i] === NONE ? 0.3 : 0; } past = m ? hit / m : 0; } // does it run on past the back of the house, to a garage in the yard?
    all.push({ side, x: p[0], z: p[1], nx: o[0], nz: o[1], ...best, past });
  }
  for (const w of all) w.worth += w.side === 'front' ? (w.wide >= 4.4 && w.share > 0.8 ? 2.6 : 0.6) : 0; const strong = Math.max(0, ...all.map((w) => (w.side === 'front' ? w.worth : 0)));
  return all.filter((w) => w.side === 'front' || w.share * (0.7 + 0.3 * w.known) - 0.12 * w.past - 0.012 * strong >= K.bar).sort((p, q) => q.worth - p.worth);
}

/** Simpler: the points of a line that matter, none of the others farther than `by` beside it. */
function thin(line, by) {
  if (line.length < 3) return line; const [a, b] = [line[0], line.at(-1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let far = 0, at = 0;
  line.forEach((p, i) => { const d = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / L; if (d > far) { far = d; at = i; } }); return far <= by ? [a, b] : [...thin(line.slice(0, at + 1), by).slice(0, -1), ...thin(line.slice(at), by)];
}
/** The way from the doors to the street, along the middle of the paved ground: { way: [[x, z] ...] at most five points, across }, or null. w: of windowsOf. */
export function wayOf(g, w) {
  const { n, cell, x0, z0, kind, whole, thick } = g, N = n * n, third = cell / 3, at = (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i; };
  let first = -1; for (let d = 2.4; d > 0.4 && first < 0; d -= 0.4) { const i = at(w.x + w.nx * d, w.z + w.nz * d); if (i >= 0 && kind[i] !== OWN && kind[i] !== HOUSE) first = i; } if (first < 0) return null;
  const price = (i) => (kind[i] === OWN || kind[i] === HOUSE ? 0 : kind[i] === STREET ? 1 : whole[i] ? (thick[i] * third > 1.4 ? 1 : thick[i] * third > K.lane ? 2 : 4) : kind[i] === LAWN ? 14 : 6), cost = new Uint16Array(N).fill(65535), from = new Int32Array(N).fill(-1), TURNS = 16, rings = Array.from({ length: TURNS }, () => []); // the next cells by what the way to them costs
  cost[first] = 0; rings[0].push(first); let open = 1, end = -1; for (let c = 0; open > 0 && end < 0 && c < 6000; c++) { const ring = rings[c % TURNS]; for (let k = 0; k < ring.length; k++) { const i = ring[k]; open--; if (cost[i] !== c) continue; if (kind[i] === STREET) { end = i; break; } const x = i % n; for (const j of [x ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n]) { if (j < 0 || j >= N) continue; const p = price(j); if (p && c + p < cost[j]) { cost[j] = c + p; from[j] = i; rings[(c + p) % TURNS].push(j); open++; } } } ring.length = 0; }
  if (end < 0) return null; const cells = []; for (let i = end; i >= 0; i = from[i]) cells.push(i); cells.reverse(); const place = (i) => [x0 + ((i % n) + 0.5) * cell, z0 + (Math.floor(i / n) + 0.5) * cell];
  // Steps of cells are no line: the mean of a metre and a half of them is.
  const r = Math.round(0.9 / cell), line = cells.map((_, i) => { const a = Math.max(0, i - r), b = Math.min(cells.length, i + r + 1), s = [0, 0]; for (let k = a; k < b; k++) { const p = place(cells[k]); s[0] += p[0] / (b - a); s[1] += p[1] / (b - a); } return s; }); line[0] = [w.x + w.nx * 0.2, w.z + w.nz * 0.2];
  let way = thin(line, 0.6); for (let by = 0.9; way.length > 5; by *= 1.4) way = thin(line, by); const lane = cells.filter((i) => whole[i] && kind[i] !== STREET).slice(Math.round(4 / cell)).map((i) => 2 * thick[i] * third).sort((p, q) => p - q);
  return { way, across: Math.max(2.7, Math.min(8.4, lane.length ? lane[lane.length >> 1] + 0.3 : w.wide)) };
}

/** m a side of the square the photograph has to show round a house. */
export const SQUARE = 72;
export function readYard(q, ring, others, streets, tone) {
  // Its front looks to the nearest street, along one of its own axes: those of its walls.
  const mid = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]); let to = null, turn = [0, 0];
  for (const [a, b, c, d] of streets) { const ex = c - a, ez = d - b, t = Math.max(0, Math.min(1, ((mid[0] - a) * ex + (mid[1] - b) * ez) / (ex * ex + ez * ez || 1))), p = [a + t * ex - mid[0], b + t * ez - mid[1]], far = Math.hypot(...p); if (!(to?.far <= far)) to = { far, x: p[0] / (far || 1), z: p[1] / (far || 1) }; } if (!to || to.far > SQUARE) return null;
  ring.forEach((p, i) => { const b = ring[(i + 1) % ring.length], dx = b[0] - p[0], dz = b[1] - p[1], L = Math.hypot(dx, dz), a = 4 * Math.atan2(dz, dx); turn[0] += L * Math.cos(a); turn[1] += L * Math.sin(a); }); const a = Math.atan2(turn[1], turn[0]) / 4;
  const look = [0, 1, 2, 3].map((k) => [Math.cos(a + (k * Math.PI) / 2), Math.sin(a + (k * Math.PI) / 2)]).sort((p, r) => r[0] * to.x + r[1] * to.z - p[0] * to.x - p[1] * to.z)[0];
  const g = groundOf(q, mapOf(q, ring, others, streets), tone), { reach } = reachOf(g), [w] = windowsOf(g, reach, ring, look); if (!w || w.wide < K.least[w.side]) return null; const lane = wayOf(g, w); if (!lane) return null;
  // How far out the ground before the doors is paved, over a car that stands on it, and how bright it is.
  const { n, cell, x0, z0, kind } = g, at = (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i; }, luma = []; let deep = K.first;
  for (let d = K.first; d < 16; d += K.step) { let hit = 0, m = 0; for (let s = -w.wide / 2 + 0.2; s < w.wide / 2; s += K.step) { const i = at(w.x + w.nx * d - w.nz * s, w.z + w.nz * d + w.nx * s); if (i < 0) continue; m++; if (reach[i] || (d < 4 && kind[i] === SHADE)) hit++; if (reach[i]) { const o = i * (q.stride ?? 3), l = 0.3 * q.px[o] + 0.59 * q.px[o + 1] + 0.11 * q.px[o + 2]; if (l > g.sun) luma.push(l); } } if (m && hit >= 0.6 * m) deep = d; else if (d - deep > (deep < 4 ? 5 : 0.8)) break; } luma.sort((p, r) => p - r);
  return { x: w.x, z: w.z, nx: w.nx, nz: w.nz, wide: w.wide, deep, ...lane, bright: luma.length > 8 ? luma[luma.length >> 1] : 0, side: w.side, share: w.share };
}

/**
 * What the reading must know of a tile, from the worker of HOMES, which has built it: { roads: five floats each: from, to and half its width, a turning circle has no length; tone: how green a street and a lawn are there;
 * moved: { source: { dx, dy } }, how far its outlines lie beside the photograph }, true metres of the tile. site, ground: readSite, readGround; edge: m the site begins before the tile.
 */
export function landOf(site, ground, moved, edge) {
  const roads = []; for (const c of site.chains) {
    if (c.fenced || ['driveway', 'parking_aisle', 'drive-through'].includes(c.service)) continue; const half = c.widthM / 2 + (c.cls === 'service' ? 0.6 : 1.6), { pts } = c; let a = pts[0]; // what the map calls a drive leads to a garage like all others
    for (let i = 1; i < pts.length; i++) { const b = pts[i], q = pts[i + 1]; if (q && Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / (Math.hypot(q[0] - a[0], q[1] - a[1]) || 1) < 0.4 && Math.hypot(b[0] - a[0], b[1] - a[1]) < 60) continue; roads.push(a[0] - edge, a[1] - edge, b[0] - edge, b[1] - edge, half); a = b; }
  }
  for (const h of site.heads) if (h.r) roads.push(h.p[0] - edge, h.p[1] - edge, h.p[0] - edge, h.p[1] - edge, h.r + 1.5); return { roads: Float32Array.from(roads), tone: [ground.grey, ground.lawn], moved };
}
