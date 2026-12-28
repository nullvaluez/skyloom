import { ADVANCE, GLYPHS } from '../homes/glyphs.js';
import { CHIMNEY, FORM, NOBODY, PORCH, STEP, TOLD, bodyOf, writeRow } from '../homes/row.js';
import { solidsOf } from '../homes/solids.js';
import { clearRuns, place as along } from '../land/streets.js';
import { written } from './names.js';

/**
 * Where numbers and names stand, as rows for the drawing (sign-shader.js): laid into the roof, on the asphalt, beside the door, on the letter box. Pure, from
 * homes as styles.js leaves them. A sign is a line on a plane that belongs to something, nine letters a row, eight words of 32 bits:
 *
 *   0  place in the tile u16 v16
 *   1  where the front of what carries it looks 16 | slot 8 | kind 4 | ink 4 (1: dark)
 *   2  middle of the line, seen from that front: right 16, towards the street 16 (5 mm)
 *   3  up from the floor 14 (1 cm) | height of a capital 10 (5 mm) | how steep the plane is 8 (0 flat, 255 a wall)
 *   4  which way the foot of the plane looks 10 (a turn in 1024) | where the letters begin 11 (2 cm from the middle) | how the floor follows the ground: half its size 6 (m), how it climbs 5 (10 cm)
 *   5  whom it serves: from 6, to 6 (which way is up in his picture, seen from the front, a turn in 64; the same twice: everybody) | the ninth letter 8 | how the line is turned on its plane 2 (quarters, against the clock) | how light what it lies on is 8
 *   6  four letters   7  four letters
 */
export const SIGN = 8, LETTERS = 9, KIND = { roof: 0, door: 1, box: 2, road: 3 }, WAYS = 64;
const MOST = 3.8, LEAST = 0.9, GAP = 0.035, ASIDE = Math.PI / 9; // m; m between letters, in heights of a capital; how far beside square to a street its name turns round: nobody looks that way for long
const LOOKS = (55 / 180) * Math.PI, SI = Math.sin(LOOKS), CO = Math.cos(LOOKS); // how steeply one looks down on a town from a parachute, more or less
const q8 = (v, step) => Math.max(0, Math.min(255, Math.round(v / step))) * step; // as the row keeps it

export const codes = (text) => [...text].map((c) => GLYPHS.get(c) ?? GLYPHS.get(c.toUpperCase())).filter((g) => g !== undefined);
/** Is every letter of it on the sheet? A name with a hole in it is another name: it is not written at all. */
const whole = (text) => codes(text).length === [...text].length;
/** Width of a line in heights of a capital. */
export const widthOf = (list) => list.reduce((s, g) => s + ADVANCE[g] + GAP, -GAP);
/** Two numbers, or the first and the last of many ("3621\u20133631"), may stand one above the other: [text, text], or null. */
export const halves = (text) => { const [, a, dash, b] = /^(\S+?)([\u2013 ])(\S+)$/.exec(text) ?? []; return a ? [`${a}${dash.trim()}`, b] : null; };
const ABOVE = 1.24; // from one line to the next, in heights of a capital

/**
 * Every slope of every roof of a house that a line could lie on, out of the pieces it is drawn with (homes/solids.js):
 * { yaw: which way its foot looks, tilt, long: m from the gutter to the ridge, run: the same on the ground, y(t): m over the floor, half(t): m free to either side at t (0 gutter .. 1 ridge), at(p, t): the place p metres to the right of whoever looks at it }.
 */
export function slopesOf(solids) {
  const out = [];
  for (const s of solids) {
    if (s.kind || s.lean || s.foot > -9 || s.top - s.eave < 0.4) continue; // a floor, the roof of a porch, a deck
    const [L, B] = s.along ? [s.hw, s.hd] : [s.hd, s.hw], S = (s.top - s.eave) / B, run = B + s.over, ridge = s.hip ? L - B : L + s.verge, end = L + s.verge, long = run * Math.hypot(1, S), tilt = Math.atan(S), low = s.eave - s.over * S;
    const slope = (dx, dz, from, half) => out.push({ of: s, yaw: Math.atan2(dx, dz), tilt, long, run, half, y: (t) => low + run * S * t, at: (p, t) => { const q = from + run * (1 - t); return [s.x + dx * q + dz * p, low + run * S * t, s.z + dz * q - dx * p]; } });
    for (const side of [1, -1]) {
      slope(s.along ? 0 : side, s.along ? side : 0, 0, (t) => end + (ridge - end) * t);
      if (s.hip) slope(s.along ? side : 0, s.along ? 0 : side, L - B, (t) => run * (1 - t));
    }
  }
  return out;
}
/** m over the floor at which a piece's roof lies at a place, or -Infinity beside it. */
function roofOver(s, x, z) {
  const a = Math.abs(s.along ? x - s.x : z - s.z), b = Math.abs(s.along ? z - s.z : x - s.x), [L, B] = s.along ? [s.hw, s.hd] : [s.hd, s.hw]; if (a > L + s.verge || b > B + s.over) return -Infinity;
  const S = (s.top - s.eave) / B; return s.eave + Math.min(B - b, s.hip ? L - a : Infinity) * S;
}
/** What else stands on the roof of a home (hmStack, the dormers of hmPrism in homes/house-shader.js): [x, z, half its width, half its depth]. */
function clutter(h) {
  const out = [], n = h.dormers ?? 0, w = q8(h.w, STEP), d = q8(h.d, STEP), back = !!(h.form & FORM.back), dice = (k) => ((h.seed & 65535) / 65536 * k) % 1;
  if (n && !back) for (let i = 0; i < n; i++) out.push([((i - (n - 1) / 2) * w) / (n + 0.5), d / 4, (h.dormerM ?? 1.6) / 2 + 0.3, d / 4]);
  const c = h.chimney ?? 0; if (c === CHIMNEY.left || c === CHIMNEY.right) out.push([(c === CHIMNEY.left ? -1 : 1) * (w / 2 + 0.26), -d * (0.08 + 0.1 * dice(13)), 0.4, 0.7]);
  else if (c) out.push(back ? [-0.25, d * (dice(5) - 0.5) * 0.5, 0.55, 0.45] : [w * (dice(5) - 0.5) * 0.5, c === CHIMNEY.rear ? -d * 0.28 : -0.25, 0.55, 0.45]);
  return out;
}

const ROWS = [-1, 0, 1], PLACES = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1], TOGETHER = 4; // where a line is looked at, in halves of its height and its length; so many ways are asked as one what hides it
/** Does a piece of the house stand between a place on its roof and somebody who looks down on it at 45 degrees from the side (dx, dz)? */
function veiled(others, [x, y, z], dx, dz) {
  for (const s of others) for (let far = 0.7; far < s.top - y; far += 0.7) if (roofOver(s, x + dx * far, z + dz * far) > y + far) return true;
  return false;
}
/** Does a rectangle on the ground (its middle, half its size: walls and lines all run along x or z) touch that of a piece? */
const under = (s, x, z, ex, ez) => Math.abs(x - s.x) < s.hw + (s.along ? s.verge : s.over) + ex && Math.abs(z - s.z) < s.hd + (s.along ? s.over : s.verge) + ez;
/** The largest place for a line on a slope that is free of all else on it, so that nothing of the house stands before it for whoever reads it; where there is none such the largest that is free. turn: as in roofPlaces. */
function placeOn(f, turn, wide, others, things, lines = 1) {
  const over = turn % 2 === 1, right = [Math.cos(f.yaw), -Math.sin(f.yaw)], down = [Math.sin(f.yaw), Math.cos(f.yaw)], [dx, dz] = (over ? right : down).map((v) => (turn > 1 ? -v : v)); let second = null; // whoever reads it stands at its foot
  const tall = 1 + (lines - 1) * ABOVE;
  for (let size = Math.min(MOST, over ? (0.86 * f.long) / wide : ((lines > 1 ? 0.8 : 0.62) * f.long) / tall); size >= LEAST; size *= 0.88) {
    const rise = (over ? wide : tall) * size / f.long, half = (over ? tall : wide) * size / 2 + 0.25, deep = (rise * f.run) / 2, ex = Math.abs(right[0]) * half + Math.abs(down[0]) * deep, ez = Math.abs(right[1]) * half + Math.abs(down[1]) * deep;
    for (const mid of over ? [0.49, 0.44, 0.54] : [0.46, 0.54, 0.38, 0.62]) {
      const room = f.half(mid + rise / 2) - half; if (mid - rise / 2 < 0.05 || mid + rise / 2 > 0.94 || room < 0) continue;
      for (let k = 0; k < 9; k++) { // the middle first, then to either side
        const p = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (room / 4), [x, y, z] = f.at(p, mid), at = (i, j) => f.at(p + (over ? j : i) * half, mid + ((over ? i : j) / 2) * rise);
        if (things.some(([a, b, u, v]) => Math.abs(x - a) < u + ex && Math.abs(z - b) < v + ez)) continue;
        const near = others.filter((s) => under(s, x, z, ex, ez)); if (near.length && (lines > 1 ? PLACES : ROWS).some((j) => [...PLACES, 1 - 0.25 / half, 0.25 / half - 1].some((i) => { const [a, b, c] = at(i, j); return near.some((s) => roofOver(s, a, c) > b - 0.1); }))) continue;
        const nine = ROWS.flatMap((j) => ROWS.map((i) => at(i, j))), seen = !nine.some((q) => veiled(others, q, dx, dz)); if (!seen && second) continue;
        const place = { x, y, z, yaw: f.yaw, tilt: f.tilt, turn, size, lines }; if (others.length) place.clear = clearOf(place, nine, others); if (seen) return place; second = place;
      }
    }
  }
  return second;
}
/** How much is left of a line for whoever looks from the side of it, by TOGETHER ways: a figure behind a gable makes another number of it. */
function clearOf(place, nine, others) {
  return Float32Array.from({ length: WAYS / TOGETHER }, (_, i) => { const w = i * TOGETHER + TOGETHER / 2; return worth(place, w) < 0.1 || nine.filter((q) => veiled(others, q, -AHEAD[w][0], -AHEAD[w][1])).length < 2 ? 1 : 0.45; });
}
/**
 * The places where a line can stand on the slopes of a house: along the gutter, for whoever looks at the slope (turn 0), and up and down it, for whoever looks along the ridge from either end (1, 3): his
 * picture has the slopes to the left and right, and a line along the gutter would lie on its side there. 2: head down, for whoever looks over the ridge from behind.
 * half: how wide the text is when it stands in two lines (halves), where it can: the larger letters win. [{ x, y, z, yaw, tilt, turn, size, lines, clear }].
 */
export function roofPlaces(h, solids, wide, turns = [0, 1, 3], half = 0) {
  const things = clutter(h), pieces = solids.filter((s) => !s.kind && !s.lean);
  return slopesOf(solids).flatMap((f) => { const low = f.y(0), others = pieces.filter((s) => s !== f.of && s.top > low); return turns.map((turn) => { const one = placeOn(f, turn, wide, others, things), two = half ? placeOn(f, turn, half, others, things, 2) : null; return two && !(one?.size * 1.1 > two.size) ? two : one; }).filter(Boolean); });
}

const AHEAD = Array.from({ length: WAYS }, (_, w) => { const a = ((w + 0.5) / WAYS) * 2 * Math.PI; return [Math.sin(a), Math.cos(a)]; }); // the ways on the ground, x and z in the frame of the house
/** Which way a line runs and which way its letters stand, turned as it is on its slope: x right, y up, z to the street. */
export function axes({ yaw, tilt, turn = 0 }) {
  const ct = Math.cos(tilt), st = Math.sin(tilt), right = [Math.cos(yaw), 0, -Math.sin(yaw)], up = [-Math.sin(yaw) * ct, st, -Math.cos(yaw) * ct], c = [1, 0, -1, 0][turn], s = [0, 1, 0, -1][turn];
  return [right.map((v, i) => v * c + up[i] * s), up.map((v, i) => v * c - right[i] * s)];
}
/** What a line is in the picture of whoever looks down at LOOKS: [x, z, y, u, v]: a letter goes up by x * ahead x + z * ahead z + y, the line goes to the right by u * ahead x + v * ahead z. */
function viewOf(p) {
  const [along, tall] = axes(p); return [SI * tall[0], SI * tall[2], CO * tall[1], along[2], -along[0]];
}
/** How large a line stands for somebody in whose picture the way w (a turn in WAYS, seen from the front) is up, m: its height as he sees it, less for how far it leans. The slope before him is the best, those to the left and right are good, the far one is hardly to be seen. */
export function worth(p, w) {
  const [x, z, y, u, v] = (p.view ??= viewOf(p)), [ax, az] = AHEAD[w], rises = x * ax + z * az + y, runs = u * ax + v * az;
  return (rises > 0 && runs > 0 ? p.size * rises * runs * (p.clear?.[(w / TOGETHER) | 0] ?? 1) : 0) + 1e-6 * (2 + rises + runs);
}
/** Is there a side from which no line of a house can be read? */
export const blind = (places) => { for (let w = 0; w < WAYS; w++) if (!places.some((p) => worth(p, w) > 0.4)) return true; return false; };
/** One line of a house for every direction, never two: [[place, from, to], ...] all round. */
export function shareOut(places) {
  if (places.length < 2) return places.map((p) => [p, 0, 0]);
  const best = Array.from({ length: WAYS }, (_, w) => { let top = null, much = -1; for (const p of places) { const v = worth(p, w); if (v > much) { much = v; top = p; } } return top; }), runs = [];
  const start = best.findIndex((p, i) => p !== best[(i || WAYS) - 1]); if (start < 0) return [[best[0], 0, 0]];
  for (let i = 0; i < WAYS; i++) { const w = (start + i) % WAYS, last = runs.at(-1); if (last?.[0] === best[w]) last[2]++; else runs.push([best[w], w, 1]); }
  // What serves less than a sixteenth of the round only makes the change a longer one: a neighbour takes it that is nearly as good there.
  const take = (i) => { const [p, from, n] = runs[i], sides = [runs[(i || runs.length) - 1], runs[(i + 1) % runs.length]], good = ([q]) => Math.min(...Array.from({ length: n }, (_, j) => worth(q, (from + j) % WAYS) / worth(p, (from + j) % WAYS))), [a, b] = sides, to = good(a) >= good(b) ? a : b; if (n > 1 && good(to) < 0.65) return false; to[2] += n; if (to === b) b[1] = from; runs.splice(i, 1); if (a !== b && a[0] === b[0]) { a[2] += b[2]; runs.splice(runs.indexOf(b), 1); } return true; };
  for (let i = 0; i < runs.length && runs.length > 2;) i = runs[i][2] < WAYS / 16 && take(i) ? 0 : i + 1;
  return runs.length < 2 ? [[runs[0][0], 0, 0]] : runs.map(([p, from, n]) => [p, from, (from + n) % WAYS]);
}

/**
 * Where a house wears its number, so that whoever stands on the pavement sees it: on the beam of the porch, in the gable of the portico, or beside the door
 * clear of its lamp. Posts stand before the wall behind them, so nothing hangs there under a roofed porch. Null where there is no room.
 */
export function doorPlace(h, wide, size = 0.14) {
  const P = h.porch; if (!P) return null; const on = P.on ?? 0, own = bodyOf(h, on), at = (P.x0 + P.x1) / 2, D = q8(h.d, STEP) / 2 + own.out, wall = { yaw: 0, tilt: Math.PI / 2 };
  if (P.kind === PORCH.shed || P.kind === PORCH.wide) { const ya = Math.min(own.H + 0.16, 3.1), yb = ya - (own.H < 3.6 ? P.deep * own.pitch * 0.5 : 0.16 * P.deep + 0.06); return { ...wall, x: at, y: yb - 0.12, z: D + P.deep + 0.325, size, ink: 0 }; }
  if (P.kind === PORCH.portico) return { ...wall, x: at, y: 2.85, z: D + P.deep + 0.01, size, ink: 0 };
  const half = (wide * size) / 2 + 0.03, block = [on && { x: 0, w: h.w, out: 0 }, on !== 1 && h.wingA, on !== 2 && h.wingB, h.style === TOLD && on !== 3 && h.rear].filter((w) => w && w.out > own.out - 0.2).map((w) => [w.x - w.w / 2 - 0.1, w.x + w.w / 2 + 0.1]), near = h.garage && h.wingA ? Math.sign(h.wingA.x - at) || 1 : 1;
  for (const side of [near, -near]) { const x = at + side * (1.08 + half); if (Math.abs(x - own.x) + half > own.w / 2 - 0.14 || block.some(([p, q]) => x + half > p && x - half < q)) continue; return { ...wall, x, y: 1.62, z: D, size: 0.125, ink: h.seed % 3 }; }
  return null;
}

/** How light a paint is, 0..255: a line on it is as much paler or darker as it takes to be read. */
const lightOf = (rgb) => (rgb[0] + rgb[1] + rgb[2]) / 3;
/** What is written on a place, line by line: [[place, text], ...]; of two, one half a step up and one half a step down. */
export function linesOn(p, text) {
  if (!(p.lines > 1)) return [[p, text]]; const [, tall] = axes(p);
  return halves(text).map((t, i) => { const far = (0.5 - i) * ABOVE * p.size; return [{ ...p, x: p.x + tall[0] * far, y: p.y + tall[1] * far, z: p.z + tall[2] * far }, t]; });
}
const bits = (v, n) => Math.max(0, Math.min(2 ** n - 1, Math.round(v))), turn = (a, n) => ((Math.round((a / (2 * Math.PI)) * 2 ** n) % 2 ** n) + 2 ** n) % 2 ** n;
/** Appends a line on a plane. carrier: { u, v (0..1 in the tile), look: where its front looks (radians, atan2(east, south)), half: metres to the sides at which its floor asks for the ground, climb: how far it follows that, 1.6 a home, 0 the ground itself, floor }. */
export function put(out, carrier, place, text, kind, { ink = 0, from = 0, to = 0, tone = 0 } = {}) {
  const list = codes(text), S = place.size, wide = widthOf(list) * S; let x = -wide / 2;
  for (let i = 0; i < list.length; i += LETTERS) {
    const part = list.slice(i, i + LETTERS), four = (k) => ((part[k] ?? 0) | ((part[k + 1] ?? 0) << 8) | ((part[k + 2] ?? 0) << 16) | ((part[k + 3] ?? 0) << 24)) >>> 0;
    out.push((bits(carrier.u * 65536, 16) | (bits(carrier.v * 65536, 16) << 16)) >>> 0, (turn(carrier.look, 16) | (kind << 24) | (ink << 28)) >>> 0, (bits(place.x * 200 + 32768, 16) | (bits(place.z * 200 + 32768, 16) << 16)) >>> 0,
      (bits((place.y + (carrier.floor ?? 0)) * 100, 14) | (bits(S * 200, 10) << 14) | (bits((place.tilt / (Math.PI / 2)) * 255, 8) << 24)) >>> 0, (turn(place.yaw, 10) | (bits(x * 50 + 1024, 11) << 10) | (bits(carrier.half ?? 0, 6) << 21) | (bits((carrier.climb ?? 0) * 10, 5) << 27)) >>> 0, (from | (to << 6) | ((part[8] ?? 0) << 12) | ((place.turn ?? 0) << 20) | (bits(tone, 8) << 22)) >>> 0, four(0), four(4));
    x += part.reduce((s, g) => s + ADVANCE[g] + GAP, 0) * S;
  }
}

/** The pieces of a name, a word each and no longer than a row holds: [letters, m from the middle of the name to that of the piece, its width], for a capital of 1 m. */
function pieces(text) {
  const out = []; let x = -widthOf(codes(text)) / 2;
  for (const word of text.split(' ')) { const long = Math.ceil(word.length / Math.ceil(word.length / LETTERS)); for (let i = 0; i < word.length; i += long) { const t = word.slice(i, i + long), w = widthOf(codes(t)); out.push([t, x + w / 2, w]); x += w + GAP; } x += ADVANCE[0] + GAP; }
  return out;
}
/** A name on its street, for whoever reads it along the street (way 1) or against it (-1): every piece as the street lies there, so that a name goes round the bend with it. at(s): the line it lies on. { x, y, look, bend: how far the piece that turns away most lies askew (radians), list: [[place, letters]] }, or null where even a piece would leave the street. */
function laid(at, s, way, parts, size) {
  const [x, y] = at(s), half = -parts[0][1] * size + (parts[0][2] * size) / 2, a = at(s - way * half), b = at(s + way * half), long = Math.hypot(b[0] - a[0], b[1] - a[1]), ex = (b[0] - a[0]) / long, ey = (b[1] - a[1]) / long, list = []; let bend = 0;
  for (const [text, mid, wide] of parts) {
    const [p, m, q] = [-0.5, 0, 0.5].map((e) => at(s + way * (mid + e * wide) * size)), cx = (p[0] + q[0]) / 2, cy = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1]; if (Math.hypot(m[0] - cx, m[1] - cy) > 0.7) return null;
    const px = (cx + m[0]) / 2 - x, py = (cy + m[1]) / 2 - y, yaw = Math.atan2(dx * ey - dy * ex, dx * ex + dy * ey); bend = Math.max(bend, Math.abs(yaw)); list.push([{ x: px * ex + py * ey, y: 0, z: py * ex - px * ey, yaw, tilt: 0, size }, text]);
  }
  return bend < 0.9 ? { x, y, look: Math.atan2(-ey, ex), bend, list } : null;
}
const APART = 180, ASKEW = [0, 9, -9, 18, -18, 27, -27, 36, -36]; // m from one name of a street to the next, about; m to either side at which a straighter place is looked for
/** The names of the streets on their asphalt, as large as it is broad: clear of crossings and bridges, round the bends, no nearer than `every` metres to the last of the same street. T, edge: metres of the tile, and of the site beside it. */
export function roadSigns(chains, T, edge, english = false, every = 110) {
  const out = [];
  for (const c of chains) {
    if (!c.name || c.lenM < 45 || c.cls === 'service' || c.ramp) continue; const text = written(c.name, english); if (!whole(text)) continue;
    // Where a line runs down the middle each way has its own half: nothing is painted across that line.
    const broad = c.street?.wide ?? c.widthM, half = !c.oneway && c.lanes > 1 && c.rank > 1, parts = pieces(text), wide = widthOf(codes(text)), most = Math.min(5, half ? Math.max(2.6, 0.34 * broad) : Math.max(2.4, 0.37 * broad)), tone = lightOf(c.street?.rgb ?? [100, 100, 100]); let last = -1e9;
    for (const [from, to] of clearRuns(chains, c, (o) => (o.cls === 'service' ? 0.5 : 3), 12)) {
      const size = Math.min(most, (to - from - 2) / wide), n = Math.max(1, Math.round((to - from) / APART)), room = (size * wide) / 2 + 1; if (size < 1.9) continue;
      for (let k = 0; k < n; k++) {
        const s0 = from + ((to - from) * (k + 0.5)) / n; let best = null;
        for (const by of ASKEW) { const s = s0 + by; if (s - room < from || s + room > to || s - last < every) continue; const two = [1, -1].map((way) => laid((v) => along(c, v, (c.street?.off ?? 0) + (half ? (way * broad) / 4 : 0)), s, way, parts, size)), bend = two.every(Boolean) ? Math.max(two[0].bend, two[1].bend) : Infinity; if (bend < (best?.bend ?? Infinity) - 0.1) best = { s, two, bend }; }
        if (!best) continue; const [x, y] = along(c, best.s, c.street?.off ?? 0), X = x - edge, Y = y - edge; if (X < 0 || Y < 0 || X >= T || Y >= T) continue;
        const own = []; for (const q of best.two) for (const [place, part] of q.list) put(own, { u: (q.x - edge) / T, v: (q.y - edge) / T, look: q.look }, place, part, KIND.road, { tone, from: ROAD[0], to: ROAD[1] }); out.push([X, Y, own]); last = best.s;
      }
    }
  }
  return out;
}
/** Half the round for each of the two ways a name lies on its street, with the change where the slopes of a roof have it. */
const ROAD = [WAYS / 4 - Math.round((ASIDE / (2 * Math.PI)) * WAYS), (3 * WAYS) / 4 - Math.round((ASIDE / (2 * Math.PI)) * WAYS)];

/** Where the number of a home stands on its roof. Where one side has no slope for it the slope behind the ridge serves that one too; and dormers, drawn by lot, are not built where they would leave somebody without a number. */
export function numberPlaces(h, text) {
  const wide = widthOf(codes(text)), half = Math.max(0, ...(halves(text) ?? []).map((t) => widthOf(codes(t)))), row = new Uint32Array(16), places = (turns) => { writeRow(row, 0, h, 0, 0); return roofPlaces(h, solidsOf(row, 0), wide, turns, half); }, first = places(); if (!blind(first)) return first;
  const all = first.concat(places([2])); if (!h.dormers || h.open?.fact?.dormers || !blind(all)) return all;
  h.dormers = 0; return places([0, 1, 2, 3]);
}
/**
 * All that is written on a tile, sorted into 8 x 8 cells as HOMES' things are, each { rows, from, words: of a row }: signs, for whoever looks from above, and
 * plates, for whoever stands before the house. T: the tile's side (m). number(h): the text of a home, or null. roads: roadSigns(). Before the homes are packed.
 */
export function signsOf(homes, T, number, roads = []) {
  const above = roads.slice(), near = [];
  for (const [no, h] of homes.entries()) { // one that the photograph shows a step over the line of the tile stands on that line (writeRow), and so does its number
    const text = !h.quarter && number(h), u = h.x / T, v = h.y / T; if (!text || !whole(text)) continue;
    const wide = widthOf(codes(text)), carrier = { u, v, look: Math.atan2(h.fx, h.fy), half: Math.max(q8(h.w, STEP), q8(h.d, STEP)) * 0.42, climb: 1.6, floor: q8(h.floor, 0.02) }, roof = [], plates = [], tone = lightOf(h.roofRgb);
    for (const [p, from, to] of shareOut(numberPlaces(h, text))) for (const [q, t] of linesOn(p, text)) put(roof, carrier, q, t, KIND.roof, { tone, from, to });
    const door = doorPlace(h, wide); if (door) put(plates, carrier, door, text, KIND.door, { ink: door.ink });
    if (h.box) { const post = { u: h.box[0] / T, v: h.box[1] / T, look: carrier.look }; for (const side of [1, -1]) put(plates, post, { x: side * 0.123, y: 1.05, z: 0, yaw: (side * Math.PI) / 2, tilt: Math.PI / 2, size: Math.min(0.088, 0.44 / wide) }, text, KIND.box); }
    if (roof.length) above.push([h.x, h.y, roof, no]); if (plates.length) near.push([h.x, h.y, plates, no]);
  }
  return { signs: sorted(above, T), plates: sorted(near, T) };
}
function sorted(list, T) {
  const at = (v) => Math.min(7, Math.max(0, Math.floor((v / T) * 8))), cell = (q) => at(q[1]) * 8 + at(q[0]), from = new Uint32Array(65), rows = new Uint32Array(list.reduce((s, q) => s + q[2].length, 0)); let o = 0;
  const of = new Uint16Array(rows.length / SIGN); list.sort((a, b) => cell(a) - cell(b)); for (const q of list) { rows.set(q[2], o); of.fill(q[3] ?? NOBODY, o / SIGN, (o + q[2].length) / SIGN); o += q[2].length; from[cell(q) + 1] = o / SIGN; } for (let i = 1; i < 65; i++) from[i] = Math.max(from[i], from[i - 1]);
  return { rows, from, words: SIGN, of }; // of: which of the homes each belongs to
}
