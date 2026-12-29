/**
 * Any aircraft of the hangar as 999 lights over a runway of light, taken from its own model (public/finish/aircraft): first the lines that say
 * what it is (tips, leading and trailing edges, fins, nozzles), then rows that follow those lines inwards, so that wings and body are woven and
 * not strewn. Metres of the show: nose at +x, the right wing towards the player at +z; the longest side is LONG whatever the aircraft (the glider's thin wings need a little more).
 */
import fs from 'node:fs';
import { register } from 'node:module';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { COUNT, MID, PART } from '../../../lib/fly/finish/encounters/lights-show.js';
import { CLEAR, Figure, along, code, diceOf } from './figure.mjs';
register('../../../scripts/_node-resolve.mjs', import.meta.url);
const { unpackHero } = await import('../../../lib/fly/finish/aircraft/unpack.js'), { LAMP_GLASS } = await import('../../../lib/fly/finish/aircraft/models.js'), { default: FACTS } = await import('../../../lib/fly/finish/aircraft/facts.js');
await MeshoptDecoder.ready;
export const HANGAR = Object.keys(FACTS);

const LONG = 190, WIDER = { whisper: 1.32 }, HULL = 640, TRAILS = 96, REACH = 6, SAMPLES = 90000, GRID = 1.3, TAU = 2 * Math.PI;
/** The runway: so far under the lowest lamp before the aircraft climbs, half as wide, from where to where. */
const BELOW = 8, SIDE = 44, FROM = -168, TO = 188;
/** Height of the windows over the middle of the model, m, and from where to where they go, shares of the length; airliners.js says it for the others. */
const WINDOWS = { concorde: [0.3, 0.2, 0.78], stratoliner: [0.5, 0.12, 0.8] };
/** Not of the shape in the air: wheels and their doors, people, what turns. */
const GONE = /^(gear|wheel|leg|cabin|neck|head|hook|whirl|fan|prop|blades|door)/;

/** The upright sheet through some points: where it is, z for a height, from what height and what x on. */
function sheetOf(points) {
  if (points.length < 9) return null; let y = 0, z = 0; for (const p of points) { y += p[1] / points.length; z += p[2] / points.length; } let yy = 0, yz = 0; for (const p of points) { yy += (p[1] - y) ** 2; yz += (p[1] - y) * (p[2] - z); }
  return { y, z, lean: yz / yy, foot: Math.min(...points.map((p) => p[1])), front: Math.max(...points.map((p) => p[0])) };
}

/** The skin as random points, metres of the show, with the way it faces. */
function sampled(slug, dice) {
  const file = fs.readFileSync(new URL(`../../../public/finish/aircraft/${slug}/${slug}.glb`, import.meta.url)), meshes = unpackHero(file.buffer.slice(file.byteOffset, file.byteOffset + file.length)), { unit, parts } = JSON.parse(fs.readFileSync(new URL(`../../../public/finish/aircraft/${slug}/${slug}.json`, import.meta.url)));
  const faces = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], rudder = []; let sum = 0;
  for (const [name, m] of Object.entries(meshes)) {
    const { position: p, _rig: rig } = m.attributes, [at, n] = m.levels[1] ?? m.levels[0], corner = (v) => [-p.array[v * p.stride + 2], p.array[v * p.stride + 1], p.array[v * p.stride]].map((x) => (x / 32767) * unit);
    for (let i = at; i < at + n; i += 3) {
      const part = parts[rig.array[m.index[i] * rig.stride]]?.name ?? ''; if (GONE.test(part)) continue; const a = corner(m.index[i]), b = corner(m.index[i + 1]), c = corner(m.index[i + 2]), u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]), cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], twice = Math.hypot(...cross); if (!(twice > 1e-9)) continue;
      if (part.startsWith('rudder')) rudder.push(a, b, c); sum += twice; faces.push({ a, u, v, n: cross.map((x) => x / twice), sum, glass: name === 'glass' }); for (const q of [a, b, c]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); }
    }
  }
  const scale = (LONG * (WIDER[slug] ?? 1)) / Math.max(hi[0] - lo[0], hi[2] - lo[2]), middle = (lo[0] + hi[0]) / 2, put = ([x, y, z]) => [(x - middle) * scale, MID + y * scale, z * scale], points = []; let f = 0;
  for (let i = 0; i < SAMPLES; i++) { const want = ((i + dice()) / SAMPLES) * sum; while (faces[f].sum < want) f++; const { a, u, v, n, glass } = faces[f]; let s = dice(), t = dice(); if (s + t > 1) { s = 1 - s; t = 1 - t; } points.push({ p: put(a.map((x, k) => x + u[k] * s + v[k] * t)), n, glass }); }
  const fins = [-1, 0, 1].map((s) => sheetOf(rudder.map(put).filter((p) => (Math.abs(p[2]) < 0.4 * scale ? 0 : Math.sign(p[2])) === s))).filter(Boolean); return { points, put: ([x, y, z]) => put([-z, y, x]), scale, nose: (hi[0] - middle) * scale, tail: (lo[0] - middle) * scale, fins };
}

/** Only what the air touches: a grid is flooded from outside, and what no flooded cell lies beside is inside. */
function outer(points) {
  const lo = [0, 1, 2].map((k) => Math.min(...points.reduce((m, q) => [Math.min(m[0], q.p[k])], [Infinity])) - 3 * GRID), size = [0, 1, 2].map((k) => Math.ceil((points.reduce((m, q) => Math.max(m, q.p[k]), -Infinity) + 3 * GRID - lo[k]) / GRID)), at = (a, b, c) => (a * size[1] + b) * size[2] + c, cell = (p) => p.map((v, k) => Math.floor((v - lo[k]) / GRID)), full = new Uint8Array(size[0] * size[1] * size[2]);
  for (const { p } of points) full[at(...cell(p))] = 1; const stack = [[0, 0, 0]]; full[0] = 2;
  while (stack.length) { const [a, b, c] = stack.pop(); for (const [x, y, z] of [[a + 1, b, c], [a - 1, b, c], [a, b + 1, c], [a, b - 1, c], [a, b, c + 1], [a, b, c - 1]]) if (x >= 0 && y >= 0 && z >= 0 && x < size[0] && y < size[1] && z < size[2] && !full[at(x, y, z)]) { full[at(x, y, z)] = 2; stack.push([x, y, z]); } }
  return points.filter(({ p }) => { const [a, b, c] = cell(p); for (let x = a - 1; x <= a + 1; x++) for (let y = b - 1; y <= b + 1; y++) for (let z = c - 1; z <= c + 1; z++) if (full[at(x, y, z)] === 2) return true; return false; });
}

/** Says of every point what it is a piece of: how far it stands out from its neighbours (an edge), whether both faces of a thin sheet are there (wing or fin), and how that lies. */
function understood(points) {
  const cells = new Map(), key = (p) => p.map((v) => Math.floor(v / REACH)); points.forEach((q) => { const k = key(q.p).join(); (cells.get(k) ?? cells.set(k, []).get(k)).push(q); });
  for (const q of points) {
    const [a, b, c] = key(q.p), m = [0, 0, 0], f = [0, 0, 0], s = [0, 0, 0, 0, 0, 0]; let n = 0;
    for (let x = a - 1; x <= a + 1; x++) for (let y = b - 1; y <= b + 1; y++) for (let z = c - 1; z <= c + 1; z++) for (const o of cells.get(`${x},${y},${z}`) ?? []) { const d = [o.p[0] - q.p[0], o.p[1] - q.p[1], o.p[2] - q.p[2]]; if (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 > REACH ** 2) continue; n++; for (let k = 0; k < 3; k++) { m[k] += d[k]; f[k] += o.n[k]; } s[0] += d[0] * d[0]; s[1] += d[1] * d[1]; s[2] += d[2] * d[2]; s[3] += d[0] * d[1]; s[4] += d[0] * d[2]; s[5] += d[1] * d[2]; }
    q.out = m.map((v) => -v / n / REACH); q.edge = Math.hypot(...q.out); q.face = Math.hypot(...f) / n; q.near = n;
    // The direction in which its neighbours spread least: the way the sheet faces.
    const [xx, yy, zz] = [0, 1, 2].map((k) => s[k] / n - (m[k] / n) ** 2), xy = s[3] / n - (m[0] * m[1]) / n ** 2, xz = s[4] / n - (m[0] * m[2]) / n ** 2, yz = s[5] / n - (m[1] * m[2]) / n ** 2, big = xx + yy + zz; let w = [0.31, 0.53, 0.79];
    for (let i = 0; i < 40; i++) { w = [w[0] * (big - xx) - w[1] * xy - w[2] * xz, w[1] * (big - yy) - w[0] * xy - w[2] * yz, w[2] * (big - zz) - w[0] * xz - w[1] * yz]; const l = Math.hypot(...w); w = w.map((v) => v / l); } q.flat = w; q.thin = q.face < 0.45;
  }
  return points;
}

/** slug: which aircraft, whose own row of dice makes it come out the same every time. 999 points [x, y, z, part * 256 + a number of its own]. */
export function hullOf(slug) {
  const dice = diceOf([...slug].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261)), { points, put, scale, nose, tail, fins } = sampled(slug, dice), skin = understood(outer(points)), facts = FACTS[slug], figure = new Figure(), { list } = figure, from = (x) => (nose - x) / (nose - tail);
  const lamp = LAMP_GLASS[slug], set = (p, part, own = 0) => { if (figure.free(p)) list.push([...p, code(part, own)]); };
  set(put(lamp[0]), PART.starboard); set(put([-lamp[0][0], lamp[0][1], lamp[0][2]]), PART.port); set(put(lamp[1]), PART.strobe); set(put([0, facts.lights.beacon[1], facts.lights.beacon[2]]), PART.beacon);
  // A propeller is a ring in which light runs round; a jet's nozzle glows.
  if (facts.prop) { const { pos, radius } = facts.prop, c = put(pos); for (const r of [1, 0.66]) { const R = radius * scale * r, n = Math.floor((TAU * R) / (CLEAR * 1.12)); for (let i = 0; i < n; i++) set([c[0] + 1.5, c[1] + Math.sin((i / n) * TAU) * R, c[2] + Math.cos((i / n) * TAU) * R], PART.blade, i / n); } }
  for (const { pos } of facts.engines) { const c = put(pos), rim = skin.filter((q) => Math.hypot(q.p[1] - c[1], q.p[2] - c[2]) < 1.1 * scale * Math.max(0.5, facts.lengthM / 40) && q.p[0] < c[0] + 1.2 * scale && q.p[0] > c[0] - 1.6 * scale).sort((a, b) => a.p[0] - b.p[0]); for (const q of rim.slice(0, Math.ceil(rim.length * 0.35))) set(q.p, PART.lip, dice()); }

  // Who carries people has a line of windows on each side.
  const pane = WINDOWS[slug] ?? (facts.body && facts.lengthM > 25 ? [0.17 * facts.body[1], 0.13, 0.8] : null); if (pane) for (const s of [-1, 1]) { const y = put([0, pane[0], 0])[1], row = skin.filter((q) => !q.thin && q.p[2] * s > 0 && Math.abs(q.p[1] - y) < 0.35 && from(q.p[0]) > pane[1] && from(q.p[0]) < pane[2] && Math.abs(q.n[2]) > 0.5).sort((a, b) => b.p[0] - a.p[0]); let last = Infinity; for (const q of row) if (last - q.p[0] >= CLEAR * 1.02 && figure.free(q.p)) { set([q.p[0], y, q.p[2]], PART.window, from(q.p[0])); last = q.p[0]; } }

  /** Goes on where the last one stands: of all places far enough from everybody the one nearest to somebody, so rows follow the lines there are. */
  const weave = (offers, gap, most, partOf) => {
    const free = offers.map((q) => { let d = Infinity; for (const o of list) d = Math.min(d, Math.hypot(o[0] - q.p[0], o[1] - q.p[1], o[2] - q.p[2])); return d; });
    for (let n = 0; n < most; n++) { let i = -1; for (let j = 0; j < free.length; j++) if (free[j] >= gap && (i < 0 || free[j] < free[i])) i = j; if (i < 0) return n; const { p } = offers[i]; list.push([...p, partOf(offers[i])]); for (let j = 0; j < free.length; j++) { const q = offers[j].p, d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < free[j]) free[j] = d; } } return most;
  };
  const upright = (q) => q.thin && Math.abs(q.flat[2]) > Math.abs(q.flat[1]) && fins.some((f) => q.p[0] < f.front + 0.3 * LONG && q.p[1] > f.foot - 0.3 * scale && Math.abs(q.p[2] - f.z - (q.p[1] - f.y) * f.lean) < 0.3 * scale), kind = (q) => (q.glass ? code(PART.window, from(q.p[0])) : upright(q) ? code(PART.tail, from(q.p[0])) : q.thin ? (q.edge > 0.3 && q.out[0] > 0.1 ? code(PART.edge, Math.abs(q.p[2]) / 95) : code(PART.wing, Math.abs(q.p[2]) / 95)) : from(q.p[0]) < 0.03 ? code(PART.nose) : code(PART.hull, from(q.p[0])));
  const lines = skin.filter((q) => q.thin && q.edge > 0.36), sheets = skin.filter((q) => q.n[1] > -0.2 || !q.thin), start = list.length;
  /** Only what lies on a row: rings round a body, columns across a wing, floors of a fin, so far from one another that three neighbours are as near as two of one row. */
  const rowed = (gap) => sheets.filter((q) => { const v = (!q.thin ? nose - q.p[0] : upright(q) ? q.p[1] - fins[0].foot : Math.abs(q.p[2])) / (gap * 0.875); return Math.abs(v - Math.round(v)) * gap * 0.875 < 0.3; });
  weave(lines, CLEAR * 1.02, 330, kind); const edges = list.length - start;
  // The rest of the skin at the widest gap that uses up its share.
  const mark = list.length, room = HULL - mark; let lo = CLEAR, hi = 14; for (let i = 0; i < 8; i++) { const gap = (lo + hi) / 2, n = weave(rowed(gap), gap, room, kind); list.length = mark; if (n < room) hi = gap; else lo = gap; } const gap = lo, filled = weave(rowed(gap), gap, room, kind);
  const hull = list.length;

  // What the air does behind it: from the tips, and from the engines.
  const [tx, ty, tz] = put(facts.tips[1]), trail = (x, y, z, long, first) => figure.add(along((q) => [x - 7 - long * q, y + 2 * Math.sin(q * 5 + z), z * (1 + 0.03 * q)], 4.3), PART.trail, (p) => first + (1 - first) * p[3]), back = (x) => Math.min(100, x + 188);
  for (const s of [-1, 1]) { trail(tx, ty, s * tz, back(tx) * 0.95, 0); trail(tx + 3, ty - 0.6, s * (tz - 9), back(tx) * 0.7, 0.2); } for (const e of facts.engines) { const [x, y, z] = put(e.pos); trail(x - 2, y, z, Math.min(70, x + 186), 0.1); }
  if (list.length > hull + TRAILS) list.length = hull + TRAILS; const trails = list.length - hull;

  // The rest is a runway under it: edges, the broken line in the middle, green where it begins and red where it ends, bars where one touches down.
  const y = Math.min(MID - 30, Math.min(...list.map((p) => p[1])) - BELOW), left = COUNT - list.length, rows = [], add = (x, z, part, own) => rows.push([x, y, z, code(part, own)]); for (let z = -SIDE + 5; z < SIDE; z += (2 * SIDE) / 14) { add(TO + 6, z, PART.ends, 1); add(FROM - 6, z, PART.ends, 0); }
  const spare = left - rows.length, many = Math.max(3, Math.ceil(spare / 82) | 1), lanes = Array.from({ length: many }, (_, i) => -SIDE + (2 * SIDE * i) / (many - 1)); lanes.forEach((z, k) => { const n = Math.floor(spare / lanes.length) + (k < spare % lanes.length ? 1 : 0); for (let i = 0; i < n; i++) add(FROM + ((i + 0.5) / n) * (TO - FROM), z, k === 0 || k === many - 1 ? PART.side : PART.middle, Math.abs(z) / 100); });
  for (const p of rows) { if (!figure.free(p)) throw new Error(`${slug}: the runway has no room at ${p}`); list.push(p); }
  if (list.length !== COUNT) throw new Error(`${slug}: ${list.length}`); console.log(slug.padEnd(12), `${skin.length} points outside; lines ${edges}, woven ${filled} at ${gap.toFixed(2)} m, trails ${trails}, runway ${rows.length}`); return list;
}
