import { range, round } from '../span.mjs';

/**
 * Colosseum, Rome, AD 70 to 80, as it stands: an ellipse of 189 by 156 m, eighty bays, 48.5 m to the top of the attic. The outer ring is left in the
 * north only, held at its ends by the buttresses of Stern (1807, brick) and Valadier (1826); in the south one looks at the ring behind it,
 * two and a half storeys high. Storeys of 10.5, 11.9, 11.6 and 13.9 m, arches 4.2 m wide between half columns, corbels for the awning's masts;
 * arena 87 by 55 m, a third of it floored, below the rest the walls of the hypogeum (Wikipedia; Parco archeologico del Colosseo).
 * Centre, axis and what is left of each ring: the map's outlines. x along the long axis to the east-south-east, z to the south.
 */
const STONE = { sheet: 'ashlar', tint: '#cfc0a2' }, OLD = { sheet: 'ashlar', tint: '#b9a583' }, BRICK = { sheet: 'brickwork', tint: '#b48a68' }, EARTH = { sheet: 'brickwork', tint: '#a88f72' }, SAND = { sheet: 'planks', tint: '#b8a27c' }, GRASS = { sheet: 'rock', tint: '#8f8a66' };
const BAYS = 80, at = (a, b, t, y = 0) => [a * Math.cos(t), y, b * Math.sin(t)];
/** Angles at which an ellipse is cut into equal lengths; the first lies on the long axis in the east, then south, west, north. */
const cuts = (() => { const memo = new Map(); return (a, b, n) => { const key = `${a},${b},${n}`; if (memo.has(key)) return memo.get(key); const m = 4000, L = [0]; for (let i = 1; i <= m; i++) { const p = at(a, b, ((i - 1) / m) * 2 * Math.PI), q = at(a, b, (i / m) * 2 * Math.PI); L.push(L[i - 1] + Math.hypot(q[0] - p[0], q[2] - p[2])); } const out = []; for (let i = 0, j = 0; i <= n; i++) { while (j < m && L[j] < (L[m] * i) / n - 1e-9) j++; out.push((j / m) * 2 * Math.PI); } memo.set(key, out); return out; }; })();
const noise = (i, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const STOREYS = [[0, 10.5, 7.1], [10.5, 22.4, 17.0 - 10.5], [22.4, 34, 6.4]]; // foot, head, height of the arch

/** One bay of an arcaded wall from p to q: arches through it, half columns and beams on its outer face. up: storeys that stand, attic: with the closed storey on top. */
function bay(k, p, q, { a, b, up, attic, thick = 2.4, stone = STONE, top, window: small, columns = true, lit = 0.05 }) {
  const near = k.lod === 0, L = Math.hypot(q[0] - p[0], q[2] - p[2]), r = [(q[0] - p[0]) / L, 0, (q[2] - p[2]) / L], n = [r[2], 0, -r[0]], out = n[0] * p[0] + n[2] * p[2] > 0 ? n : n.map((v) => -v), right = out === n ? [-r[0], 0, -r[2]] : r, from = out === n ? q : p, S = { ...stone, lit };
  void a; void b;
  const head = attic ? 48.4 : top ?? STOREYS[up - 1][1], w = 4.2 * (L / 6.7);
  if (k.lod > 1) { const g = (x, y, d) => [from[0] + right[0] * x + out[0] * d, y, from[2] + right[2] * x + out[2] * d]; k.use(S).face([g(0, 0, 0), g(L, 0, 0), g(L, head, 0), g(0, head, 0)], null, out); k.face([g(L, 0, -thick), g(0, 0, -thick), g(0, head, -thick), g(L, head, -thick)], null, out.map((v) => -v)); k.face([g(0, head, 0), g(L, head, 0), g(L, head, -thick), g(0, head, -thick)], null, [0, 1, 0]); k.use({ sheet: 'plain', tint: '#4a3f30' }); for (let i = 0; i < up; i++) { const [y0, , h] = STOREYS[i]; k.face([g((L - w) / 2, y0 + 1, 0.05), g((L + w) / 2, y0 + 1, 0.05), g((L + w) / 2, y0 + 0.6 + h, 0.05), g((L - w) / 2, y0 + 0.6 + h, 0.05)], null, out); } return; }
  const holes = []; for (let i = 0; i < up; i++) { const [y0, y1, h] = STOREYS[i], foot = i ? y0 + 1.1 : 0.05; if (y0 + h + 1.2 < head) holes.push(round(L / 2, w, foot, Math.min(y1 - 1.6, foot + h), near ? 10 : 5)); }
  if (attic && small) holes.push([[L / 2 - 0.75, 39.2], [L / 2 + 0.75, 39.2], [L / 2 + 0.75, 41.6], [L / 2 - 0.75, 41.6]]);
  k.use(S).plate([[0, 0], [L, 0], [L, head], [0, head]], holes, thick, { origin: [from[0] - (out[0] * thick) / 2, 0, from[2] - (out[2] * thick) / 2], right, holeSurface: { ...OLD, crown: [0.18, 2, 60] }, smoothHoles: true });
  const spot = (x, y, d) => [from[0] + right[0] * x + out[0] * d, y, from[2] + right[2] * x + out[2] * d], yaw = (Math.atan2(right[2], right[0]) * 180) / Math.PI;
  for (let i = 0; i < up + (attic ? 1 : 0); i++) { const y1 = i < 3 ? STOREYS[i][1] : 48.4, y0 = i < 3 ? STOREYS[i][0] : 34; if (y1 > head + 0.1) break; const c = spot(L / 2, 0, 0.32); k.use(S).box(L + 0.3, 1.5, 0.95, [c[0], y1 - 1.55, c[2]], { yaw, bottom: true }); if (near) { k.box(L + 0.4, 0.4, 1.4, [c[0], y1 - 0.45, c[2]], { yaw, bottom: true }); if (columns) { const m = spot(0, 0, i < 3 ? 0.28 : 0.12); if (i < 3) k.lathe([[0.62, y0 + (i ? 1.05 : 0)], [0.56, y0 + 1.6], [0.48, y1 - 2.2], [0.72, y1 - 1.55]], { sides: 8, cx: m[0], cz: m[2], hard: false }); else k.box(0.95, y1 - y0 - 1.5, 0.5, [m[0], y0, m[2]], { yaw }); } } }
  if (attic && near) for (const x of [0.2, 0.5, 0.8]) { const c = spot(x * L, 0, 0.5); k.box(0.42, 0.7, 0.9, [c[0], 42.6, c[2]], { yaw, bottom: true }); }
}
/** A flat ring between two ellipses at one height, over some of its bays. */
function floor(k, e0, e1, y0, y1, from, to, n = BAYS) { const u = cuts(...e0, n); for (let i = from; i < to; i++) { const [s, t] = [u[i % n], u[(i % n) + 1]]; k.face([at(...e0, s, y0), at(...e1, s, y1), at(...e1, t, y1), at(...e0, t, y0)]); } }

const OUTER = [94.5, 78], SECOND = [81, 64.6], THIRD = [70, 53.8], POD = [47.4, 31.4], ARENA = [43.6, 27.6];
export default (k) => {
  const near = k.lod === 0, u = cuts(...OUTER, BAYS), FIRST = 41, LAST = 76; // the bays of the outer ring that stand, from the west over the north to the east
  k.solid('outer-ring', () => { for (let i = FIRST; i < LAST; i++) bay(k, at(...OUTER, u[i]), at(...OUTER, u[i + 1]), { up: 3, attic: true, window: i % 2 === 0 }); });
  k.solid('buttresses', () => { // Stern's wedge of brick in the east, Valadier's stepped arches in the west
    for (const [i, s, tint] of [[LAST, 1, BRICK], [FIRST, -1, STONE]]) {
      const p = at(...OUTER, u[i]), t = u[i], dir = [-Math.sin(t) * OUTER[0] * s, 0, Math.cos(t) * OUTER[1] * s], l = Math.hypot(...dir), d = dir.map((v) => v / l), n = [d[2] * s, 0, -d[0] * s], thick = 4.6, prof = s > 0 ? [[0, 0], [11.5, 0], [10.2, 11], [7, 27], [2.4, 45], [0, 48.4]] : [[0, 0], [13.6, 0], [13.6, 10.5], [7.4, 10.5], [7.4, 22.4], [2.6, 22.4], [2.6, 36], [0, 48.4]];
      const c = [p[0] - (Math.cos(t) * thick) / 2, 0, p[2] - (Math.sin(t) * thick) / 2]; void n;
      k.use({ ...tint, lit: 0.05 }).plate(s > 0 ? prof : prof, s > 0 || k.lod ? [] : [round(10.4, 3.6, 0.1, 7.2, 8), round(4.6, 3.2, 11.6, 18, 8)], thick, { origin: c, right: d });
    }
  });
  k.solid('second-ring', () => { // behind the outer ring two storeys and a gallery, in the south the face of the ruin, its top worn to different heights
    const v = cuts(...SECOND, BAYS); for (let i = 0; i < BAYS; i++) { const hidden = i > FIRST + 1 && i < LAST - 1, worn = hidden ? 33 : 23.6 + 8.6 * Math.max(0, Math.sin((i / BAYS) * 2 * Math.PI * 2 + 0.8)) * noise(Math.floor(i / 3), 2) + 1.4 * noise(i, 1); bay(k, at(...SECOND, v[i]), at(...SECOND, v[i + 1]), { up: worn > 31.5 ? 3 : 2, top: worn, stone: hidden ? OLD : i % 7 === 3 ? BRICK : OLD, thick: 1.8, columns: !hidden }); }
  });
  k.solid('galleries', () => { // the floors over the two passages behind the outer ring, and the terrace round the seats
    k.use(OLD); for (const y of [10.4, 22.2]) floor(k, [OUTER[0] - 2.3, OUTER[1] - 2.3], SECOND, y, y, FIRST, LAST); k.use(GRASS); floor(k, [SECOND[0] - 1.7, SECOND[1] - 1.7], THIRD, 22.6, 22.2, 0, BAYS);
    k.use(BRICK); const w = cuts(...THIRD, BAYS); for (let i = 0; i < BAYS; i++) { const [p, q] = [at(...THIRD, w[i]), at(...THIRD, w[i + 1])], h = 24.4 + 3.4 * noise(i, 5) * (i % 3 ? 1 : 0.2); const f = (o, a, b) => [[o[0], a, o[2]], [o[0], b, o[2]]]; const [a0, a1] = f(p, 15, h), [b0, b1] = f(q, 15, h); k.face([b0, a0, a1, b1]); k.face([a0, b0, b1, a1]); }
  });
  k.solid('seats', () => { // what is left of the stands: walls that run down towards the arena with the vaults between them broken open
    const w = cuts(...THIRD, BAYS), v = cuts(...POD, BAYS), step = near ? 1 : 2;
    for (let i = 0; i < BAYS; i += step) {
      const p = (t, y, j = i) => { const o = at(...THIRD, w[j % BAYS]), m = at(...POD, v[j % BAYS]); return [o[0] + (m[0] - o[0]) * t, y, o[2] + (m[2] - o[2]) * t]; }, high = 21.6 - 2.6 * noise(i, 3), mid = 12.6 + 2 * noise(i, 4);
      const rim = [[0, high], [0.22, high - 1.6], [0.5, mid], [0.55, mid - 2.4 * (i % 4 === 0)], [1, 5.2]]; k.use(i % 5 ? BRICK : OLD);
      for (let j = 0; j + 1 < rim.length; j++) { const [[t0, y0], [t1, y1]] = [rim[j], rim[j + 1]], a = p(t0, 0), b = p(t1, 0), c = p(t1, y1), d = p(t0, y0), n = [b[2] - a[2], 0, a[0] - b[0]], l = Math.hypot(...n), h = 0.55, g = (q, s) => [q[0] + (n[0] / l) * h * s, q[1], q[2] + (n[2] / l) * h * s]; k.face([g(a, -1), g(b, -1), g(c, -1), g(d, -1)]).face([g(b, 1), g(a, 1), g(d, 1), g(c, 1)]).face([g(d, 1), g(d, -1), g(c, -1), g(c, 1)]); }
      // a floor of rubble and grass between two walls, lower where a vault has gone; marble seats rebuilt in one corner of the east
      const sink = i % 4 === 1 ? 4.5 : 1.7, white = i > 1 && i < 5; k.use(white ? { sheet: 'limestone', tint: '#ddd6c6' } : i % 3 ? EARTH : GRASS); for (const [t0, y0, t1, y1] of [[0, high - sink, 0.5, mid - sink * 0.8], [0.5, mid - sink * 0.8, 1, 4.8]]) k.face([p(t0, y0), p(t1, y1), p(t1, y1, i + step), p(t0, y0, i + step)]);
    }
    const e = cuts(...POD, BAYS); k.use({ ...OLD, lit: 0.06 }); for (let i = 0; i < BAYS; i++) { const [p, q] = [at(...POD, e[i]), at(...POD, e[i + 1])]; k.face([[p[0], 0.2, p[2]], [q[0], 0.2, q[2]], [q[0], 5.2, q[2]], [p[0], 5.2, p[2]]]); } floor(k, POD, ARENA, 3.9, 3.9, 0, BAYS); k.use(BRICK); const g = cuts(...ARENA, BAYS); for (let i = 0; i < BAYS; i++) { const [p, q] = [at(...ARENA, g[i]), at(...ARENA, g[i + 1])]; k.face([[p[0], 0.2, p[2]], [q[0], 0.2, q[2]], [q[0], 3.9, q[2]], [p[0], 3.9, p[2]]]); }
  });
  k.solid('arena', () => { // open passages under the arena, a floor over its eastern third
    const inside = (x, a = ARENA[0] - 0.4, b = ARENA[1] - 0.4) => b * Math.sqrt(Math.max(0, 1 - (x / a) ** 2)), X = 17; k.use({ sheet: 'concrete', tint: '#8f8570' }).cap(cuts(ARENA[0], ARENA[1], 48).slice(0, -1).map((t) => { const p = at(...ARENA, t); return [p[0], p[2]]; }).reverse(), 0.25);
    const deck = [...range(X, ARENA[0] - 0.5, 3)]; k.use(SAND); for (let i = 0; i + 1 < deck.length; i++) { const [a, b] = [deck[i], deck[i + 1]]; k.face([[a, 3.75, inside(a)], [b, 3.75, inside(b)], [b, 3.75, -inside(b)], [a, 3.75, -inside(a)]], null, [0, 1, 0]); } k.use(BRICK).box(0.6, 3.6, 2 * inside(X), [X, 0.2, 0]);
    if (k.lod > 1) return; k.use(BRICK); for (const f of [0, 0.13, 0.26, 0.42, 0.58, 0.74, 0.9]) for (const s of f ? [1, -1] : [1]) { const xs = range(-ARENA[0] * (1 - f * 0.1) + 3, X, near ? 6 : 12); for (let i = 0; i + 1 < xs.length; i++) { if (noise(i, f * 10 + s) < 0.1) continue; const z = (x) => s * f * inside(x), [a, b] = [xs[i], xs[i + 1]]; k.beam([a, 1.8, z(a)], [b, 1.8, z(b)], 0.9, 3 + 0.8 * noise(i, f * 7), { ends: true }); } }
    if (near) for (const x of range(-36, 12, 6)) for (const s of [1, -1]) k.box(0.7, 2.6 + noise(x, s), 5, [x, 0.2, s * inside(x) * 0.5]);
  });
  if (k.lod) return;
  // at night the light stands in the arches: warm lamps in the passages, a low wash from the street
  const mid = (e, t, y, f = 1) => at(e[0] * f, e[1] * f, t, y);
  for (let i = FIRST; i < LAST; i += 1) { const t = (u[i] + u[i + 1]) / 2; for (const y of [1, 11.8, 23.6]) if ((i + Math.round(y)) % 2 === 0) k.lamp(mid(OUTER, t, y, 0.93), mid(OUTER, t, y + 6, 0.99), { group: 1, angle: 80, power: 1.5, size: 1 }); if (i % 3 === 0) k.lamp(mid(OUTER, t, 1, 1.16), mid(OUTER, t, 26, 1), { angle: 44, power: 9, size: 1.4 }); }
  for (let i = 0; i < FIRST; i += 1) { const t = cuts(...SECOND, BAYS)[i] + 0.04; for (const y of [1, 11.8]) k.lamp(mid(SECOND, t, y, 0.94), mid(SECOND, t, y + 6, 0.99), { group: 1, angle: 80, power: 1.3, size: 1 }); if (i % 3 === 0) k.lamp(mid(SECOND, t, 1, 1.2), mid(SECOND, t, 15, 1), { angle: 46, power: 6, size: 1.4 }); }
  for (let i = 0; i < 16; i++) k.lamp(mid(ARENA, (i / 16) * 2 * Math.PI, 4.6, 0.92), mid(THIRD, (i / 16) * 2 * Math.PI, 14), { angle: 50, power: 3.4, size: 1.4 });
};
