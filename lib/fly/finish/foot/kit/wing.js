import { CELLS, COLS, HALVES, LINES_AT, LIP, LOW, PARTS, ROWS, TAIL, TOP, at } from './pattern.js';
import { CORD, CORDS, HANGS, POUCH, RINGS, SHOULDERS } from './pose.js';

/**
 * What is drawn of the wing, as numbers: every vertex says which nodes it hangs between and by how much, so the vertex program
 * (cloth-glsl.js) needs no tables. Pure.
 *
 *   position  u (half cells from the left end), v (share of the chord), kind, number of the half cell
 *   aRows, aWeight, aSlope   four rows of nodes, their shares in the place and in the way along the chord
 *   aRows2, aWeight2         the same for the other edge of what hangs between two (ribs, stabilizers)
 * A line has: its two nodes, how far from the first to the second, which side | half its width there, its yarn | how far its ends stand off their nodes; and if it is a curve the nodes before and after them, and a 1.
 * A strap has: its two nodes, how far along | half its width there, how far out of its middle | how much short of the second node it ends | which way it looks there, across and out.
 * A hard thing (a link) has: the node it hangs on and the one it is drawn from | its place | the way it looks, both turned with that pull.
 */
export const KIND = { TOP: 0, LOW: 1, RIB: 2, STAB: 3, LINE: 4, SLIDER: 5, CHUTE: 6, BAG: 7, STRAP: 8, HARD: 9 };
export const YARN = { WHITE: 0, GOLD: 1, BLACK: 2, STEEL: 3, CORD: 4 };
const ACROSS = 9, ALONG = 20; // points of a half cell
const { STAB, CASC, SLACK, BRAKE, SLIDER, BRIDLE, BAG, PILOT } = PARTS;
const UPPER = { rows: [...TOP.keys()], places: TOP }, LOWER = { rows: [...LOW.keys()].map((i) => LIP + i).concat(TAIL), places: [...LOW, 1] };
const HUNG = { rows: [0, 1, 2, 3], places: LINES_AT.map((r) => LOW[r - LIP]) }; // the lower edge of a stabilizer

/** A curve through uneven places (Catmull and Rom): which four rows make the point at x, and with which shares; and its slope. */
export function curveAt({ rows, places }, x) {
  let i = 0;
  while (i < places.length - 2 && x > places[i + 1]) i++;
  const d = places[i + 1] - places[i], t = (x - places[i]) / d, last = places.length - 1, ids = [i - 1, i, i + 1, i + 2].map((j) => Math.min(last, Math.max(0, j)));
  const share = (p, q, m, n) => { // of the point: both places, both slopes
    const w = [0, p, q, 0];
    for (const [j, k] of [[i, m], [i + 1, n]]) { const a = Math.max(0, j - 1), b = Math.min(last, j + 1), g = (k * d) / (places[b] - places[a]); w[ids.lastIndexOf(b)] += g; w[ids.indexOf(a)] -= g; }
    return w;
  };
  const t2 = t * t, t3 = t2 * t;
  return {
    rows: ids.map((j) => rows[j]),
    weight: share(2 * t3 - 3 * t2 + 1, -2 * t3 + 3 * t2, t3 - 2 * t2 + t, t3 - t2),
    slope: share(6 * t2 - 6 * t, -6 * t2 + 6 * t, 3 * t2 - 4 * t + 1, 3 * t2 - 2 * t).map((w) => w / d),
  };
}

const NONE = [0, 0, 0, 0];
/** Round a piece of webbing: across and out, in halves of its width and thickness, and which way it looks. */
const TAPE = [[-1, -0.3, -1, -0.2], [-1, 0.3, -1, 0.2], [-0.94, 1, -0.5, 0.87], [-0.86, 1, 0, 1], [0.86, 1, 0, 1], [0.94, 1, 0.5, 0.87], [1, 0.3, 1, 0.2], [1, -0.3, 1, -0.2], [0.94, -1, 0.5, -0.87], [0.86, -1, 0, -1], [-0.86, -1, 0, -1], [-0.94, -1, -0.5, -0.87], [-1, -0.3, -1, -0.2]];
const STEEL = 0.0017, WIDE = 0.0082, HIGH = 0.0125; // m: the wire of a link, half as wide and half as high as that is
/** The middle of the wire, j = 0..1 round a rectangle with round corners, and which way is out. */
const LINK = (j) => { const a = 2 * Math.PI * j, root = (x) => Math.sign(x) * Math.sqrt(Math.abs(x)), x = root(Math.cos(a)), y = root(Math.sin(a)), nx = x ** 3 / WIDE, ny = y ** 3 / HIGH, l = Math.hypot(nx, ny); return [WIDE * x, HIGH * y, nx / l, ny / l]; };
/** -> { position, aRows, aWeight, aSlope, aRows2, aWeight2: Float32Array of four a vertex; index, lines: Uint16Array: what is cloth, webbing and steel, and the lines, which are drawn for themselves (kit.js) } */
export function wingShape() {
  const out = { position: [], aRows: [], aWeight: [], aSlope: [], aRows2: [], aWeight2: [] }, index = [], lines = [];
  const vertex = (position, aRows = NONE, aWeight = NONE, aSlope = NONE, aRows2 = NONE, aWeight2 = NONE) => { out.position.push(...position); out.aRows.push(...aRows); out.aWeight.push(...aWeight); out.aSlope.push(...aSlope); out.aRows2.push(...aRows2); out.aWeight2.push(...aWeight2); };
  /** n rows of m points each; put(i, j) in 0..1 makes one. */
  const sheet = (n, m, put, into = index) => {
    const first = out.position.length / 4;
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) put(i / (m - 1), j / (n - 1));
    for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < m; i++) { const a = first + j * m + i; into.push(a, a + 1, a + m + 1, a, a + m + 1, a + m); }
  };

  for (const [kind, skin] of [[KIND.TOP, UPPER], [KIND.LOW, LOWER]]) for (let h = 0; h < HALVES; h++) sheet(ALONG, ACROSS, (i, j) => {
    const v = skin.places[0] + (1 - skin.places[0]) * (kind === KIND.TOP ? j ** 1.25 : j), c = curveAt(skin, v); // the nose is rounder than the rest
    vertex([h + i, v, kind, h], c.rows, c.weight, c.slope);
  });
  for (let rib = 0; rib <= HALVES; rib++) sheet(14, 4, (i, j) => {
    const v = TOP[0] + (1 - TOP[0]) * j ** 1.25, a = curveAt(LOWER, v), b = curveAt(UPPER, v), of = (r) => at(2 * rib, r);
    vertex([rib, v, KIND.RIB, i], a.rows.map(of), a.weight, a.slope, b.rows.map(of), b.weight);
  });
  for (const end of [0, 1]) sheet(12, 4, (i, j) => {
    const v = HUNG.places[0] + (HUNG.places[3] - HUNG.places[0]) * j, a = curveAt(LOWER, v), b = curveAt(HUNG, v), col = end * (COLS - 1);
    vertex([end * HALVES, v, KIND.STAB, i], a.rows.map((r) => at(col, r)), a.weight, a.slope, b.rows.map((r) => STAB + end * 4 + r), b.weight);
  });

  const NO = [0, 0, 0];
  /** A hard thing at node a, its upper end away from node b: put(i, j) -> [place, way it looks], m, x across the strap, y along its pull. */
  const hard = (a, b, yarn, n, m, put) => sheet(n, m, (i, j) => { const [p, look] = put(i, j); vertex([i, j, KIND.HARD, 0], [a, b, yarn, 0], [...p, 0], [...look, 0]); });
  /** A line from one node to another. ways: [how far along, half as wide there]; off, off2: how far its ends stand off the nodes; short: so much before the second it ends, m. */
  const line = (a, b, ways, yarn, { off = NO, off2 = NO } = {}) => {
    const w = Array.isArray(ways) ? ways : [[0, ways], [1, ways]];
    sheet(w.length, 2, (i, j) => { const [t, wide] = w[Math.round(j * (w.length - 1))]; vertex([2 * i - 1, t, KIND.LINE, 0], [a, b, t, 2 * i - 1], [wide, yarn, 0, 0], [...off, 0], NONE, [...off2, 0]); }, lines);
  };
  /** Webbing from one node to another, as thick as it is, its edges round: ways: [how far along, half as wide there, how many times as thick: sewn back on itself]; short: so much before the second it ends, m. */
  const strap = (a, b, ways, thick, short = 0) => sheet(ways.length, TAPE.length, (i, j) => { const [t, wide, folds = 1] = ways[Math.round(j * (ways.length - 1))], [x, y, nx, ny] = TAPE[Math.round(i * (TAPE.length - 1))]; vertex([x, t, KIND.STRAP, 0], [a, b, t, 0], [wide, y * thick * folds, 0, 0], [...NO, short], [nx, ny, 0, 0]); });
  for (let i = 0; i <= CELLS; i++) for (const back of [0, 1]) {
    const c = i * 4, fork = CASC + i * 2 + back, down = SLACK + (i * 2 + back) * 2, link = HANGS[(back ? 'b' : 'f') + (c < COLS / 2 ? 'l' : 'r')];
    for (const j of [back * 2, back * 2 + 1]) line(fork, c === 0 ? STAB + j : c === COLS - 1 ? STAB + 4 + j : at(c, LINES_AT[j]), 0.0009, YARN.WHITE);
    line(fork, down, 0.0012, YARN.WHITE); line(down, down + 1, 0.0012, YARN.WHITE);
    line(down + 1, link, [[0, 0.0012], [0.90, 0.0012], [0.915, 0.0016], [1, 0.0016]], YARN.WHITE, { off2: [0, 0.001, ((i % 5) - 2) * 0.0026] }); // side by side on their link, each spliced back into itself
  }
  for (const end of [0, 1]) {
    const k = BRAKE + end * 3;
    for (const c of [0, 4, 8, 12]) line(k, at(end ? COLS - 1 - c : c, TAIL), 0.0007, YARN.GOLD);
    line(k, k + 1, 0.0010, YARN.GOLD); line(k + 1, k + 2, 0.0010, YARN.GOLD); line(k + 2, HANGS[end ? 'br' : 'bl'], 0.0010, YARN.GOLD);
  }
  for (const e of ['l', 'r']) for (let j = 0; j + 1 < CORD; j++) sheet(4, 2, (i, k) => vertex([2 * i - 1, k, KIND.LINE, 0], [CORDS[e] + j, CORDS[e] + j + 1, k, 2 * i - 1], [0.0019, YARN.CORD, 0, 0], NONE, [CORDS[e] + Math.max(j - 1, 1), CORDS[e] + Math.min(j + 2, CORD - 1), j ? 1 : 0, 0]), lines); // soft and thick: a curve through its nodes, not a chain of rods
  line(at((COLS - 1) / 2, 4), BRIDLE, 0.0125, YARN.BLACK); line(BRIDLE, BAG, 0.0125, YARN.BLACK); line(BAG, PILOT, 0.0125, YARN.BLACK);
  for (const e of ['l', 'r']) {
    strap(SHOULDERS[e], RINGS[e], [[0, 0.0215], [1, 0.0215]], 0.0026);
    for (const n of ['f', 'b']) { // a riser, sewn round the lower bar of a steel link; the lines hang on its upper bar
      strap(RINGS[e], HANGS[n + e], [[0, 0.0112], [0.84, 0.0112], [0.86, 0.0112, 1.5], [0.96, 0.0104, 1.5], [1, 0.0082, 1.2]], 0.0014, 2 * HIGH);
      hard(HANGS[n + e], RINGS[e], YARN.STEEL, 25, 7, (i, j) => { const [x, y, nx, ny] = LINK(j), a = 2 * Math.PI * i, c = Math.cos(a), s = Math.sin(a); return [[x + STEEL * c * nx, y + STEEL * c * ny - HIGH, STEEL * s], [c * nx, c * ny, s]]; });
    }
  }

  sheet(29, 37, (i, j) => vertex([i, j, KIND.SLIDER, 0], [SLIDER, 0, 0, 0]));
  sheet(7, 21, (i, j) => vertex([i, j, KIND.CHUTE, 0], [PILOT, BAG, 0, 0]));
  sheet(7, 13, (i, j) => vertex([i, j, KIND.BAG, 0], [POUCH, BRIDLE, 0, 0]));
  return { ...Object.fromEntries(Object.entries(out).map(([name, list]) => [name, new Float32Array(list)])), index: new Uint16Array(index), lines: new Uint16Array(lines) };
}
