/**
 * The figures of the jet made of lights (lib/fly/finish/encounters/lights-show.js): a carpet, the fan of an engine, an airliner, and the order in which they come home;
 * and every aircraft of the hangar over a runway of light, from its own hull (public/finish/aircraft).
 *
 *   node art/finish/encounters/lights.mjs [slug,slug]            writes public/finish/encounters/lights.bin, 32 kB, and lights/<slug>.bin, 16 kB each
 *
 * No two lights of a figure stand nearer than CLEAR (figure.mjs) to one another. Who goes where from one figure to the next is changed about until no pair
 * could do better by changing places; then all of them can go at once on straight lines and stay at least CLEAR / sqrt 2 apart.
 */
import fs from 'node:fs';
import { ALWAYS, COUNT, HANGS, LAID, MID, PART, ROW, WIDE } from '../../../lib/fly/finish/encounters/lights-show.js';
import { Figure, along, code, diceOf, mix } from './figure.mjs';

const TAU = 2 * Math.PI, dice = diceOf(90909);

/** 37 by 27, 2.5 m apart on the water. */
function carpet() { const out = []; for (let r = 0; r < 27; r++) for (let c = 0; c < 37; c++) out.push([(c - 18) * 2.5 * LAID, HANGS, (r - 13) * 2.5 * LAID, code(PART.hull, r / 26)]); return out; }

/** An engine from before: two rings of the lip, blades that are only light running round, and the cone in the middle, which stands out. */
function fan() {
  const f = new Figure(), ring = (r, gap, z, part, own) => f.add(Array.from({ length: Math.round((TAU * r) / gap) }, (_, i, n = Math.round((TAU * r) / gap)) => { const a = (i / n) * TAU + r * 0.7; return [Math.cos(a) * r, MID - 6 + Math.sin(a) * r, z, a / TAU]; }), part, own);
  ring(97, 5.1, 0, PART.lip, () => 0); ring(91.6, 5.1, 4.5, PART.lip, () => 1);
  for (let r = 25; r <= 85; r += 6) ring(r, 5.35, -5 + 0.05 * r, PART.blade, () => r / 97);
  for (const [r, gap] of [[0, 1], [6, 6], [12, 5.6], [18.4, 5.6]]) if (r) ring(r, gap, 15 - 0.95 * r, PART.spinner, () => r / 97); else f.add([[0, MID - 6, 15.5, 0]], PART.spinner);
  const more = []; for (let i = 0; i < 9000; i++) { const a = dice() * TAU, r = Math.sqrt(mix(25 ** 2, 85 ** 2, dice())); more.push([Math.cos(a) * r, MID - 6 + Math.sin(a) * r, -5 + 0.05 * r - 3.5, code(PART.blade, r / 97)]); }
  return f.fill(more).list;
}

/** An airliner three times as large as one, nose at +x, its right wing towards the player. */
function jet() {
  const f = new Figure(), up = MID, LONG = 100, R = 9.2, sides = [-1, 1];
  const round = (x) => R * Math.min(Math.sqrt(Math.max(0, 1 - (Math.max(0, x - 74) / 26) ** 2)), x < -40 ? 1 - 0.86 * ((-40 - x) / 60) ** 1.35 : 1), lift = (x) => (x < -40 ? 6.4 * ((-40 - x) / 60) ** 1.6 : x > 74 ? -1.6 * ((x - 74) / 26) ** 2 : 0);
  const line = (angle, x0 = -LONG, x1 = LONG) => (s) => { const x = mix(x1, x0, s), r = round(x); return [x, up + lift(x) + Math.sin(angle) * r, Math.cos(angle) * r]; };
  const from = (p) => (LONG - p[0]) / (2 * LONG);
  // Wings first, for they say what it is: leading and trailing edge with its bend, the tip drawn back.
  const SPAN = 97, le = (z) => 38 - 0.665 * z - (z > 84 ? ((z - 84) ** 2) * 0.035 : 0), te = (z) => (z < 34 ? 1 - 0.22 * z : -6.5 - 0.44 * (z - 34)) - (z > 84 ? ((z - 84) ** 2) * 0.03 : 0), rise = (z) => up - 4.6 + 0.085 * z + 6.5 * (z / SPAN) ** 2;
  for (const s of sides) {
    f.add([[le(SPAN) - 1, rise(SPAN), s * SPAN, 0]], s < 0 ? PART.port : PART.starboard); f.add([[te(SPAN) - 3.2, rise(SPAN), s * (SPAN - 0.4), 0]], PART.strobe);
    f.add(along((q) => { const z = mix(R - 1.6, SPAN - 3.7, q); return [le(z), rise(z), s * z]; }, 3.75), PART.edge, (p) => Math.abs(p[2]) / SPAN); f.add(along((q) => { const z = mix(R - 1, SPAN - 4, q); return [te(z), rise(z), s * z]; }, 3.9), PART.wing, (p) => Math.abs(p[2]) / SPAN);
    const z = 31.5, x = le(z) + 9, y = rise(z) - 9.6; for (const [dx, r, n] of [[0, 6.6, 11], [-8, 6.9, 11], [-16.5, 4.7, 7]]) f.add(Array.from({ length: n }, (_, i) => { const a = ((i + dx * 0.03) / n) * TAU; return [x + dx, y + Math.sin(a) * r, s * z + Math.cos(a) * r, i / n]; }), dx ? PART.engine : PART.lip, (p) => p[3]);
    const tz = (q) => mix(3.4, 29, q), tl = (z) => -74 - 0.79 * z, tt = (z) => -92.5 - 0.42 * z, ty = (z) => up + 6.4 + 0.11 * z; f.add(along((q) => [tl(tz(q)), ty(tz(q)), s * tz(q)], 3.75), PART.edge, () => 0.9); f.add(along((q) => [tt(tz(q)), ty(tz(q)), s * tz(q)], 3.9), PART.wing, () => 0.9);
  }
  const fy = (q) => mix(8, 36.5, q), fl = (y) => -58 - 1.02 * y, ft = (y) => -91.5 - 0.27 * y; f.add(along((q) => [fl(fy(q)), up + fy(q), 0], 3.75), PART.tail, () => 1); f.add(along((q) => [mix(fl(36.5), ft(36.5), q), up + 36.5, 0], 3.75), PART.tail, () => 1); f.add(along((q) => [ft(fy(q)), up + fy(q), 0], 3.9), PART.tail, (p) => (p[1] - up) / 36.5);
  f.add([[2, up + R + 0.6, 0, 0], [6, up - R - 0.6, 0, 0]], PART.beacon); f.add([[99.5, up - 1.5, 0, 0]], PART.nose); f.add(along((q) => [87 - 1.5 * Math.abs(q - 0.5), up + 3.4, mix(-5.4, 5.4, q)], 3.7), PART.nose);
  // The body: crown and keel, a line of windows on each side, and between them as many lines as there is room for.
  for (const s of sides) f.add(along((q) => line(s > 0 ? 0.16 : Math.PI - 0.16, -66, 78)(q), 3.75), PART.window, from);
  for (let i = 1; i < 6; i++) f.add(along(line(mix(0.16, Math.PI - 0.16, i / 6)), 3.8), PART.hull, from); for (let i = 1; i < 7; i++) f.add(along(line(mix(0.16, -Math.PI - 0.16, i / 7)), 3.8), PART.hull, from);
  // What the air does behind its wings.
  for (const s of sides) {
    f.add(along((q) => [te(SPAN) - 8 - 112 * q, rise(SPAN) + 2.4 * Math.sin(q * 5), s * (SPAN + 3 * q)], 4), PART.trail, (p) => p[3]);
    f.add(along((q) => [te(84) - 6 - 84 * q, rise(84) - 1.6 * Math.sin(q * 4), s * (84 + 1.5 * q)], 4.4), PART.trail, (p) => 0.2 + 0.8 * p[3]);
    for (const [side, long] of [[-2.2, 62], [2.2, 62]]) f.add(along((q) => { const z = 31.5 + side * (1 + 0.6 * q); return [le(31.5) - 14 - long * q, rise(31.5) - 9.6 + 1.5 * q, s * z]; }, 4.4), PART.trail, (p) => 0.35 + 0.65 * p[3]);
  }
  const more = []; for (let i = 0; i < 26000; i++) { const s = i & 1 ? 1 : -1, q = dice(), u = 0.1 + 0.8 * dice(); if (i % 9 < 7) { const z = mix(R, SPAN - 4, 1 - Math.sqrt(1 - q * 0.93)); more.push([mix(le(z), te(z), u), rise(z), s * z, code(PART.wing, z / SPAN)]); } else if (i % 9 < 8) { const y = mix(9, 35, q); more.push([mix(fl(y), ft(y), u), up + y, 0, code(PART.tail, y / 36.5)]); } else { const z = mix(4, 27, q); more.push([mix(-74 - 0.79 * z, -92.5 - 0.42 * z, u), up + 6.4 + 0.11 * z, s * z, code(PART.wing, 0.9)]); } }
  return f.fill(more).list;
}

/** Puts the lights of b in such an order that light i of a goes to light i of b, and no two could change places and both have it shorter together. */
function matched(a, b) {
  const order = b.map((_, i) => i), key = (p) => p[0] + 0.31 * p[1] + 0.17 * p[2], ia = a.map((_, i) => i).sort((i, j) => key(a[i]) - key(a[j])), ib = order.slice().sort((i, j) => key(b[i]) - key(b[j])); ia.forEach((i, n) => { order[i] = ib[n]; });
  for (let round = 0, changed = 1; changed; round++) { changed = 0; if (round > 400) throw new Error('no end'); for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) { const p = b[order[i]], q = b[order[j]]; if ((a[i][0] - a[j][0]) * (p[0] - q[0]) + (a[i][1] - a[j][1]) * (p[1] - q[1]) + (a[i][2] - a[j][2]) * (p[2] - q[2]) < -1e-9) { [order[i], order[j]] = [order[j], order[i]]; changed++; } } }
  return order.map((i) => b[i]);
}

const rows = []; rows[ROW.carpet] = carpet(); rows[ROW.fan] = matched(rows[ROW.carpet], fan()); rows[ROW.jet] = matched(rows[ROW.fan], jet());
rows[ROW.home] = matched(rows[ROW.jet].map((p) => [p[0] * WIDE, MID + (p[1] - MID) * WIDE, p[2] * WIDE]), carpet()); // they come home from where they have burst to
const place = new URL('../../../public/finish/encounters/', import.meta.url), write = (name, list) => { const out = new Int16Array(list.length * COUNT * 4); list.forEach((row, r) => { if (row.length !== COUNT) throw new Error(`${row.length} lights in row ${r} of ${name}`); row.forEach((p, i) => out.set([Math.round(p[0] * 100), Math.round(p[1] * 100), Math.round(p[2] * 100), p[3]], (r * COUNT + i) * 4)); }); const file = new URL(name, place); fs.mkdirSync(new URL('.', file), { recursive: true }); fs.writeFileSync(file, Buffer.from(out.buffer)); return out.byteLength; };
if (rows.length !== ALWAYS) throw new Error('rows'); const bytes = write('lights.bin', rows);
const near = (list) => { let d = Infinity; for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) d = Math.min(d, Math.hypot(list[i][0] - list[j][0], list[i][1] - list[j][1], list[i][2] - list[j][2])); return d.toFixed(2); }; console.log('nearest two in each figure, m:', rows.map(near).join(', '));
const count = {}; for (const p of rows[ROW.jet]) { const n = Object.keys(PART)[p[3] >> 8]; count[n] = (count[n] ?? 0) + 1; } console.log('lights.bin', bytes, 'bytes; the airliner:', JSON.stringify(count));

// The aircraft of the hangar.
const { hullOf, HANGAR } = await import('./hull-lights.mjs'), want = process.argv[2]?.split(',') ?? HANGAR;
for (const slug of want) {
  const own = matched(rows[ROW.jet], hullOf(slug)), home = matched(own.map((p) => [p[0] * WIDE, MID + (p[1] - MID) * WIDE, p[2] * WIDE]), carpet()), n = {}; for (const p of own) { const k = Object.keys(PART)[p[3] >> 8]; n[k] = (n[k] ?? 0) + 1; }
  write(`lights/${slug}.bin`, [own, home]); console.log(slug.padEnd(12), 'nearest two', near(own), JSON.stringify(n));
}
