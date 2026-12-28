import { clamp, smooth } from '../calc.js';
import { COLS, EARS, LETS_GO, LINKS, LIP, LOW, NODES, PACKED, PARTS, ROWS, STANDS, TAIL, TOP, UP, UPRIGHT, at, riserEnd, turned } from './pattern.js';

/**
 * Where every node of the wing is in this picture: the films (films.js), blended by what the hands do. Pure, 10 to 30 us a picture.
 * It writes one row of four numbers a node, in the frame of the canopy: place in metres, and in the fourth how high the cell stands there
 * (m, the fraction) and how far the node went since the last picture (mm, the whole number), for wing.js.
 */
const { SKIN, STAB, CASC, SLACK, BRAKE, SLIDER, BRIDLE, BAG } = PARTS, UNIT = 1 / 1600;
export const HANGS = { fl: NODES, bl: NODES + 1, fr: NODES + 2, br: NODES + 3 }; // after the nodes of the films: where the lines meet the risers
export const RINGS = { l: NODES + 4, r: NODES + 5 }, SHOULDERS = { l: NODES + 6, r: NODES + 7 }; // and where the risers are held: three rings at each ear, the harness under them
export const POUCH = NODES + 8; // the bag itself: it slides down the bridle and lies on the wing
export const CORD = 20, CORDS = { l: NODES + 9, r: NODES + 9 + CORD }; // the lower brake lines: from the link through the ring on the riser to the toggle (cords in arms.js)
export const POINTS = NODES + 9 + 2 * CORD;
const MADE_AT = { fly: 12.6, brake: 8.6, dive: 16.7 }; // m/s of air in which the loops were flown: they run by the way through it
const FLIES = [3.4, 4.3], SWEEPS = [2.55, 2.76], STOWS = [2.66, 2.92]; // s of the opening: it ends in plain flight; the slider comes down, the wind of the first flight sweeps it back over the head, and it ends behind the neck
// Its corners, front left and round, and its middle on the way there: above the back of the head. Straight down it went past the eyes and was two thirds of the picture just when the cells fill.
const SWEPT = [[-0.25, 0.86, 0.60], [0.25, 0.86, 0.60], [0.22, 0.52, 0.86], [-0.22, 0.52, 0.86], [0, 0.78, 0.80]];
const STOWED = [[-0.13, 0.05, 0.20], [0.13, 0.05, 0.20], [0.15, -0.09, 0.24], [-0.15, -0.09, 0.24], [0, -0.02, 0.27]]; // its corners there, and its middle: behind the neck, lower than the eyes of one who lays his head back
const LAID = [[-0.30, 0.03, 0.42], [0.26, 0.03, 0.38], [0.31, 0.02, 0.74], [-0.25, 0.02, 0.78], [0.01, 0.10, 0.58]]; // and over the ground, once he has let go of it all
const PULLS = 0.16; // m the front risers come down in a dive
const RUNS = [0.86, 0.9, 2.55, 2.7]; // s of the opening in which every line runs through its ring of the slider
/** The two nodes on every line's way down, where it begins, its ring and its link. */
const WAYS = [];
for (let i = 0; i <= 9; i++) for (const back of [0, 1]) { const left = i < 5, down = SLACK + (i * 2 + back) * 2; WAYS.push([down, down + 1, SLIDER + (back ? (left ? 3 : 2) : left ? 0 : 1), HANGS[(back ? 'b' : 'f') + (left ? 'l' : 'r')]]); }
for (const e of [0, 1]) WAYS.push([BRAKE + e * 3 + 1, BRAKE + e * 3 + 2, SLIDER + (e ? 2 : 3), HANGS[e ? 'br' : 'bl']]);
const CROWN = at((COLS - 1) / 2, 4); // where the bridle is sewn on

/** Which hand a node belongs to, 1 left .. 0 right: it goes over smoothly in the middle of the span. */
const LEFT = Float32Array.from({ length: NODES }, (_, i) => {
  const rib = (n) => (2 * n) / 9 - 1;
  const side = i < SKIN ? (2 * Math.floor(i / ROWS)) / (COLS - 1) - 1 : i < CASC ? (i - STAB < 4 ? -1 : 1) : i < SLACK ? rib((i - CASC) >> 1) : i < BRAKE ? rib((i - SLACK) >> 2) : i < SLIDER ? (i - BRAKE < 3 ? -1 : 1) : 0;
  return 1 - smooth(-0.3, 0.3, side);
});
/** For every node of a skin the two of the other skin beside it, and the way between them: how high the cell stands there. */
const chain = [...LOW.keys()].map((i) => LIP + i).concat(TAIL), low = [...LOW, 1], NEAR = new Uint16Array(SKIN), NEXT = new Uint16Array(SKIN), SHARE = new Float32Array(SKIN);
for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
  const up = r >= LIP, x = up ? LOW[r - LIP] : TOP[r], rows = up ? [...TOP.keys()] : chain, places = up ? TOP : low, i = at(c, r);
  let j = 0;
  while (j < places.length - 2 && x > places[j + 1]) j++;
  NEAR[i] = at(c, rows[j]); NEXT[i] = at(c, rows[j + 1]); SHARE[i] = clamp((x - places[j]) / (places[j + 1] - places[j]), 0, 1);
}

export function createPose({ films }) {
  const half = NODES * 3, out = new Float32Array(half), other = new Float32Array(half), brakes = new Float32Array(half), row = new Float32Array(POINTS * 4);
  let fresh = true;
  const ears = { l: [-0.155, -0.02, -0.035], r: [0.155, -0.02, -0.035] }; // the harness under the rings

  /** to = share * (a film at t) + keep * to */
  function lay(to, name, t, share = 1, keep = 0) {
    const f = films[name], x = f.loop ? (((t * f.hz) % f.n) + f.n) % f.n : clamp(t * f.hz, 0, f.n - 1), i = Math.min(f.n - 1, Math.floor(x)), j = f.loop ? (i + 1) % f.n : Math.min(f.n - 1, i + 1);
    const a = i * half, b = j * half, p = share * (1 - x + i) * UNIT, q = share * (x - i) * UNIT, d = f.data;
    if (keep) for (let o = 0; o < half; o++) to[o] = to[o] * keep + d[a + o] * p + d[b + o] * q;
    else for (let o = 0; o < half; o++) to[o] = d[a + o] * p + d[b + o] * q;
  }
  const blend = (to, from, w) => { for (let o = 0; o < half; o++) to[o] += (from[o] - to[o]) * w; };
  /** In the air: plain flight, a dive laid over it, and on each side as much of the full brakes as that hand pulls. */
  function flies(to, { way, left, right, front }) {
    lay(to, 'fly', way / MADE_AT.fly);
    if (front > 0.004) lay(to, 'dive', way / MADE_AT.dive, front, 1 - front);
    if (left < 0.004 && right < 0.004) return;
    lay(brakes, 'brake', way / MADE_AT.brake);
    for (let i = 0, o = 0; i < NODES; i++, o += 3) { const w = right + (left - right) * LEFT[i]; for (let a = 0; a < 3; a++) to[o + a] += (brakes[o + a] - to[o + a]) * w; }
  }

  const middle = { x: 0, y: 0, z: 0 }, end = [0, 0, 0], hang = (i, p) => row.set(p, i * 4);
  /** What hangs at his ears, and falls when he lets go of it. */
  function risers({ front, down }) {
    for (const name in HANGS) { riserEnd(name, down, end); if (name[0] === 'f') end[1] -= PULLS * front * (down < 0 ? 1 : 1 - smooth(0, 0.25, down)); hang(HANGS[name], end); }
    for (const e in RINGS) { hang(RINGS[e], riserEnd(e, down, end)); hang(SHOULDERS[e], down < LETS_GO ? ears[e] : end); }
  }
  return {
    row,
    /** The middle of the cloth, from its nodes over the ribs with lines. */
    middle() {
      let x = 0, y = 0, z = 0, n = 0;
      for (let c = 0; c < COLS; c += 4) for (const r of [3, 6, LIP + 3]) { const q = at(c, r) * 4; x += row[q]; y += row[q + 1]; z += row[q + 2]; n++; }
      middle.x = x / n; middle.y = y / n; middle.z = z / n;
      return middle;
    },
    /** The next pose is a new beginning: nothing has moved. */
    cut() { fresh = true; },
    /**
     * What is between the wing and him. cords: the lower brake lines, three numbers a node in his own frame, or null while there are none; turn: how the wing is turned against him, or null when it
     * stands over him. Until the lines have torn them out the risers lie on his shoulders.
     */
    ties(cords, { down, film }, turn = null) {
      const his = turn && { x: -turn.x, y: -turn.y, z: -turn.z, w: turn.w }, out = down < 0 ? smooth(...UP, film) : 1;
      if (down < 0 && film < UPRIGHT) for (const e of ['l', 'r']) { // later he only turns his trunk under them
        const lies = turned(his, PACKED[e]), ear = turned(his, EARS[e]); hang(SHOULDERS[e], turned(his, ears[e])); hang(RINGS[e], lies.map((x, k) => x + (ear[k] - x) * out));
        for (const n of ['f', 'b']) { const q = HANGS[n + e] * 4; for (let k = 0; k < 3; k++) row[q + k] = lies[k] + (row[q + k] - lies[k]) * out; }
      }
      for (const [i, e] of ['l', 'r'].entries()) {
        const p = HANGS[`b${e}`] * 4; let q = CORDS[e] * 4;
        for (let j = 0; j < CORD; j++, q += 4) if (down < 0.25 && cords) row.set(turned(his, [cords[i][j * 3], cords[i][j * 3 + 1], cords[i][j * 3 + 2]]), q); else { row[q] = row[p]; row[q + 1] = row[p + 1]; row[q + 2] = row[p + 2]; }
      }
    },
    /** s: { film: s of the opening, way: m flown, left, right, front: 0..1 of the hands, down: s since the feet stood, below 0 in the air } */
    step(s) {
      risers(s);
      if (s.down >= 0) {
        const long = films.fall.n / films.fall.hz, lies = s.down - long;
        lay(out, 'fall', s.down);
        if (lies > 0) lay(out, 'rest', lies, smooth(0, 0.6, lies), 1 - smooth(0, 0.6, lies));
        else if (s.down < 0.25) { flies(other, s); blend(out, other, 1 - smooth(0, 0.25, s.down)); }
      } else if (s.film < FLIES[1]) {
        lay(out, 'open', s.film);
        if (s.film > FLIES[0]) { flies(other, s); blend(out, other, smooth(...FLIES, s.film)); }
      } else flies(out, s);
      const runs = s.down < 0 ? smooth(RUNS[0], RUNS[1], s.film) * (1 - smooth(RUNS[2], RUNS[3], s.film)) : 0;
      if (runs > 0) for (const [a, b, ring, link] of WAYS) for (let k = 0; k < 3; k++) { const r = out[ring * 3 + k], l = row[link * 4 + k]; out[a * 3 + k] += (r - out[a * 3 + k]) * runs; out[b * 3 + k] += ((r + l) / 2 - out[b * 3 + k]) * runs; }
      const back = smooth(...SWEEPS, s.film), away = smooth(...STOWS, s.film), sinks = Math.max(0, s.down - LETS_GO), laid = smooth(0, 0.8, sinks);
      if (back > 0) for (let i = 0; i < 5; i++) {
        const o = (SLIDER + i) * 3, a = STOWED[i], b = LAID[i]; for (let k = 0; k < 3; k++) out[o + k] += (SWEPT[i][k] - out[o + k]) * back; const y = Math.max(b[1] - STANDS, a[1] - 3.2 * sinks * sinks);
        out[o] += (a[0] + (b[0] - a[0]) * laid - out[o]) * away; out[o + 1] += (y - out[o + 1]) * away; out[o + 2] += (a[2] + (b[2] - a[2]) * laid - out[o + 2]) * away;
      }

      for (let i = 0, o = 0, q = 0; i < NODES; i++, o += 3, q += 4) {
        const x = out[o], y = out[o + 1], z = out[o + 2], dx = x - row[q], dy = y - row[q + 1], dz = z - row[q + 2];
        row[q] = x; row[q + 1] = y; row[q + 2] = z; row[q + 3] = fresh ? 0 : Math.min(4000, Math.floor(1000 * Math.sqrt(dx * dx + dy * dy + dz * dz)));
      }
      for (let i = 0, o = 0; i < SKIN; i++, o += 3) {
        const a = NEAR[i] * 3, b = NEXT[i] * 3, w = SHARE[i];
        const x = out[a] + (out[b] - out[a]) * w - out[o], y = out[a + 1] + (out[b + 1] - out[a + 1]) * w - out[o + 1], z = out[a + 2] + (out[b + 2] - out[a + 2]) * w - out[o + 2];
        row[i * 4 + 3] += Math.min(0.99, Math.sqrt(x * x + y * y + z * z));
      }
      const slid = smooth(1, 1.9, s.film);
      for (let k = 0; k < 3; k++) { const from = out[BAG * 3 + k], to = out[CROWN * 3 + k] + (k === 1 ? 0.05 : 0), by = out[BRIDLE * 3 + k]; row[POUCH * 4 + k] = from + (to + (by - to) * 0.2 - from) * slid; }
      fresh = false;
      return row;
    },
  };
}
