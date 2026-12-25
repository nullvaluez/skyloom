/**
 * The painted sheets of the ship, drawn here and nowhere else:
 *
 *   node art/finish/physics/ship/sheets.mjs [deck] [steel] [grit]
 *
 * paint  two halves of 4096 x 2048, the flight deck from above, aft to the right, starboard down: white, yellow and red paint, how open it lies (0: a slot)
 * wear   4096 x 1024, all of it: what the deck looks like under the paint; alpha: the light of the lamps on it (root of a share of FLOOD_MAX)
 * grit   1024 x 1024, three metres of deck, repeating: where paint has gone, scratches, the ridges of the coat, grain
 * steel  1024 x 1024, twelve metres of the grey side, repeating: rust that has run down, seams, patches of other grey, grain
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { CARRIER } from '../../../../lib/fly/finish/physics/deck.js';
import { HALF, SHEET, SHIELD } from '../../../../lib/fly/finish/physics/ship/plan.js';
import { digits } from './digits.mjs';
import { EDGE, LIFTS, half, HANGAR } from './hull.mjs';
import { FLOOD_MAX, hemisphere, tracer } from './light.mjs';
import { clamp, edgeAt, inset, mix, smooth } from './shape.mjs';
import { ship } from './ship.mjs';

export const OUT = path.resolve(import.meta.dirname, '../../../../../../../.graphics-review/finish/physics/ship');
const W = 4096, H = 1024, S = W / (SHEET.z1 - SHEET.z0), { strip, wires, cats } = CARRIER;
const random = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Smooth noise -1..1 with cells of `cell` pixels; repeats over the sheet when `loop`. */
function noise(w, h, cell, seed, loop = false, long = 1) { // long: how much wider than high the cells are
  const rnd = random(seed), nx = loop ? Math.max(1, Math.round(w / cell / long)) : Math.ceil(w / cell) + 2, ny = loop ? Math.max(1, Math.round(h / cell)) : Math.ceil(h / cell) + 2, grid = Float32Array.from({ length: nx * ny }, () => rnd() * 2 - 1), out = new Float32Array(w * h), ease = (t) => t * t * (3 - 2 * t);
  const cx = loop ? w / nx : cell, cy = loop ? h / ny : cell;
  for (let y = 0; y < h; y++) {
    const v = y / cy, j = Math.floor(v), fy = ease(v - j), j0 = (j % ny) * nx, j1 = ((j + 1) % ny) * nx;
    for (let x = 0; x < w; x++) { const u = x / cx, i = Math.floor(u), fx = ease(u - i), i0 = i % nx, i1 = (i + 1) % nx; out[y * w + x] = (grid[j0 + i0] * (1 - fx) + grid[j0 + i1] * fx) * (1 - fy) + (grid[j1 + i0] * (1 - fx) + grid[j1 + i1] * fx) * fy; }
  }
  return out;
}
function clouds(w, h, cell, octaves, seed, loop) { const out = new Float32Array(w * h); let a = 1, sum = 0; for (let o = 0; o < octaves; o++) { const n = noise(w, h, Math.max(1.5, cell / 2 ** o), seed + o * 101, loop); for (let i = 0; i < out.length; i++) out[i] += a * n[i]; sum += a; a *= 0.55; } for (let i = 0; i < out.length; i++) out[i] /= sum; return out; }

/** Draws an SVG in the metres of the deck (x to starboard, z aft), from z0 on, and gives one channel, 0 to 1. */
async function draw(body, w = W, h = H, z0 = SHEET.z0, long = SHEET.z1 - SHEET.z0) {
  const k = w / long, across = h / (SHEET.x1 - SHEET.x0), svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#000"/><g transform="matrix(0 ${across} ${k} 0 ${-z0 * k} ${-SHEET.x0 * across})" stroke-linecap="butt" stroke-linejoin="miter">${body}</g></svg>`;
  const { data, info } = await sharp(Buffer.from(svg), { limitInputPixels: false }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return Float32Array.from({ length: w * h }, (_, i) => data[i * info.channels] / 255);
}
const f = (v) => v.toFixed(3), poly = (p, a = 1) => `<path fill="#fff" fill-opacity="${a}" d="M${p.map(([x, z]) => `${f(x)} ${f(z)}`).join('L')}Z"/>`;
const line = (pts, w, { dash, a = 1, off } = {}) => `<path fill="none" stroke="#fff" stroke-opacity="${a}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}${off ? ` stroke-dashoffset="${off}"` : ''} d="M${pts.map(([x, z]) => `${f(x)} ${f(z)}`).join('L')}"/>`;
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** A place along the landing strip: m past the ramp, m to the right. */
const along = (l) => (d, off) => [l.x - d * Math.sin(l.turn) + off * Math.cos(l.turn), l.z - d * Math.cos(l.turn) - off * Math.sin(l.turn)];
const on = along(strip), WIDE = strip.width / 2;
const smoothLine = (p, n = 24) => { const out = []; for (let i = 0; i + 1 < p.length; i++) { const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]]; for (let k = 0; k < n; k++) { const t = k / n; out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); } } out.push(p.at(-1)); return out; };

const BLOCKS = 13, block = (i) => { const at = (k) => 6.8 - WIDE + (k * strip.width) / BLOCKS; return poly(rect(at(i), 163.5, at(i + 1), 165.7)); };
function white() {
  let s = '';
  for (const e of [-1, 1]) s += line([on(-0.6, e * WIDE), on(strip.length, e * WIDE)], 0.9);
  s += line([on(0.6, 0), on(strip.length, 0)], 0.8, { dash: '9 4.5' });
  s += line([on(strip.length, -WIDE), on(strip.length, WIDE)], 0.6, { a: 0.9 });
  // The ramp: a broad bar across, and blocks that tell the eye how the deck lies.
  for (let i = 0; i < BLOCKS; i += 2) s += block(i);
  // Behind the strip's right edge runs the line behind which one is safe: red with white between.
  s += line([on(6, WIDE + 4.2), on(215, WIDE + 4.2)], 0.45, { dash: '2.4 2.4' });
  for (const l of LIFTS) if (!l.down) { const x0 = half(HANGAR, 0) + 0.4, x1 = edgeAt(EDGE, (l.z0 + l.z1) / 2, 1) - 0.6, r = [...rect(x0, l.z0 + 0.5, x1, l.z1 - 0.5)]; s += line([r[1], r[0], r[3], r[2]], 0.35, { dash: '1.2 1.2' }); }
  // Beside the catapults: how far a wing reaches.
  for (const c of cats) { const p = along(c); for (const e of [-1, 1]) s += line([p(-6, e * 7.6), p(c.length - 4, e * 7.6)], 0.16, { dash: '1.1 1.1', a: 0.8 }); s += line([p(-1.5, -1.6), p(-1.5, 1.6)], 0.4); }
  // The number at the bow, for who comes over it.
  for (const rings of digits()) s += `<path fill="#fff" fill-rule="evenodd" d="${rings.map((r) => `M${r.map(([x, y]) => `${f(1.6 + x * 9.2)} ${f(-135 - y * 15.5)}`).join('L')}Z`).join('')}"/>`;
  s += line(inset(EDGE, 0.55).filter(([, z]) => z < -100), 0.3, { a: 0.9 });
  // Where the noses of the parked jets go.
  for (let z = -62; z < 8; z += 11.5) s += line([[20.8, z], [18.6, z - 3.2]], 0.18, { a: 0.7 });
  return s;
}
const LEAD = [ // yellow lines from the strip to each catapult
  [on(150, 5), on(158, 9), [-1.5, -5], [7, -17], [10.6, -30], [11, -42], [11, -60]],
  [on(166, 5), on(172, 7.5), [-11, -19.5], [-8.2, -31], [-7.1, -42], [-7, -60]],
];
function yellow() {
  let s = '';
  for (const p of LEAD) s += line(smoothLine(p), 0.28);
  s += line(smoothLine([[17, -10], [18.4, 12], [18.2, 44], [15.6, 66], [14.6, 104]]), 0.24, { dash: '3 1.4' });
  for (const c of cats) { const p = along(c); s += line([p(0, 0), p(0, 0.01)], 0.1); for (const e of [-1, 1]) s += line([p(2, e * 1.25), p(c.length, e * 1.25)], 0.14, { a: 0.9 }); }
  s += line(rect(24.9, 14.6, 25, 48).slice(0, 1).concat([[24.2, 15], [24.2, 53]]), 0.22, { dash: '1.6 0.8' });
  return s;
}
function red() {
  let s = line([on(6, WIDE + 4.2), on(215, WIDE + 4.2)], 0.45, { dash: '2.4 2.4', off: 2.4 });
  for (let i = 1; i < BLOCKS; i += 2) s += block(i);
  for (const c of cats) { const p = along(c), b = -SHIELD.back, q = SHIELD.wide / 2 + 0.7; s += line([p(b + 0.7, -q), p(b + 0.7, q), p(b - SHIELD.long - 0.7, q), p(b - SHIELD.long - 0.7, -q), p(b + 0.7, -q), p(b + 0.7, q)], 0.4, { dash: '1 1' }); }
  for (const l of LIFTS) { const x0 = half(HANGAR, 0) + 0.4, x1 = edgeAt(EDGE, (l.z0 + l.z1) / 2, 1) - 0.6, r = rect(x0, l.z0 + (l.down ? -0.6 : 0.5), x1, l.z1 - (l.down ? -0.6 : 0.5)); s += line([r[1], r[0], r[3], r[2]], 0.35, { dash: '1.2 1.2', off: 1.2 }); }
  return s;
}

async function deck() {
  const t0 = performance.now(), R = random(77), gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
  // Rubber: hundreds of touches one over the other, each two dark lines that begin sharply and fade out.
  let skids = '', hooks = '', oil = '', plates = '', cups = '', holes = '';
  for (let i = 0; i < 300; i++) { const d = 58 + 22 * Math.abs(gauss()) * 0.9, l = 10 + 40 * R(), o = gauss() * 1.5, a = 0.05 + 0.13 * R(), w = 0.3 + 0.16 * R(), g = 1.55 + 0.8 * R(), turn = gauss() * 0.35; for (const e of [-1, 1]) for (const [p, q, k] of [[0, 0.45, 1], [0.45, 0.75, 0.6], [0.75, 1, 0.28]]) skids += line([on(d + l * p, o + e * g + turn * p), on(d + l * q, o + e * g + turn * q)], w, { a: a * k }); if (R() < 0.4) skids += line([on(d + 12, o + turn * 0.3), on(d + 12 + l * 0.7, o + turn)], 0.25, { a: a * 0.6 }); }
  for (let i = 0; i < 150; i++) { const d = 40 + 40 * R(), l = 4 + 26 * R(), o = gauss() * 1.2; hooks += line([on(d, o), on(d + l, o + 0.02 * gauss())], 0.07, { a: 0.2 + 0.4 * R() }); }
  for (let i = 0; i < 420; i++) { const lane = R() < 0.55, x = lane ? 14 + 18 * R() : -22 + 44 * R(), z = lane ? -70 + 200 * R() : -150 + 290 * R(), r = 0.15 + 0.8 * R() ** 3; oil += `<ellipse cx="${f(x)}" cy="${f(z)}" rx="${f(r * (0.6 + R()))}" ry="${f(r * (0.8 + 1.8 * R()))}" fill="#fff" fill-opacity="${f(0.15 + 0.4 * R())}"/>`; if (R() < 0.3) oil += line([[x, z], [x + gauss(), z + 2 + 6 * R()]], r * 0.7, { a: 0.18 }); }
  for (let i = 0; i < 130; i++) { const w = 3 + 11 * R(), h = 3 + 16 * R(), x = -42 + 78 * R(), z = -165 + 325 * R(); plates += `<rect x="${f(x)}" y="${f(z)}" width="${f(w)}" height="${f(h)}" fill="${R() < 0.5 ? '#fff' : '#888'}" fill-opacity="${f(0.5 + 0.5 * R())}"/>`; }
  for (let i = 0, z = -164; z < 164; z += 3.05, i++) for (let x = -42 + (i % 2) * 1.525; x < 37; x += 3.05) cups += `<circle cx="${f(x)}" cy="${f(z)}" r="0.13" fill="#fff"/>`;
  for (const c of cats) { const p = along(c); holes += line([p(-3, 0), p(c.length + 1.5, 0)], 0.13); }
  for (const l of LIFTS) if (!l.down) { const x0 = half(HANGAR, 0) + 0.1; holes += line([[40, l.z0], [x0, l.z0], [x0, l.z1], [40, l.z1]], 0.16); }
  let steel = ''; for (const c of cats) { const p = along(c); steel += poly([p(-3.5, -0.95), p(-3.5, 0.95), p(c.length + 2, 0.95), p(c.length + 2, -0.95)]); steel += poly([p(c.length + 1, -1.9), p(c.length + 1, 1.9), p(c.length + 7.5, 1.9), p(c.length + 7.5, -1.9)], 0.8); steel += poly([p(-SHIELD.back + 0.3, -SHIELD.wide / 2 - 0.3), p(-SHIELD.back + 0.3, SHIELD.wide / 2 + 0.3), p(-SHIELD.back - SHIELD.long - 0.3, SHIELD.wide / 2 + 0.3), p(-SHIELD.back - SHIELD.long - 0.3, -SHIELD.wide / 2 - 0.3)]); }
  for (const w of wires) for (const e of [-1, 1]) steel += `<circle cx="${f(on(w, e * (WIDE + 2.6))[0])}" cy="${f(on(w, e * (WIDE + 2.6))[1])}" r="0.75" fill="#fff"/>` + poly([on(w - 0.35, e * (WIDE + 1.6)), on(w - 0.35, e * (WIDE + 0.1)), on(w + 0.35, e * (WIDE + 0.1)), on(w + 0.35, e * (WIDE + 1.6))], 0.7);
  const [rub, scratch, stain, patch, cup, gap, metal] = await Promise.all([skids, hooks, oil, plates, cups, holes, steel].map((s) => draw(s)));
  const big = clouds(W, H, 190, 5, 11), mid = clouds(W, H, 46, 4, 23), fine = clouds(W, H, 7, 2, 37), smear = noise(W, H, 12, 41);

  // Light from the open sky and from the lamps, by ray, a third of a metre fine.
  const lw = 1024, lh = 256, s = ship(0), trace = tracer(s), rays = hemisphere(48), open = new Float32Array(lw * lh), flood = new Float32Array(lw * lh);
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const p = [SHEET.x0 + ((y + 0.5) / lh) * (SHEET.x1 - SHEET.x0), 0.01, SHEET.z0 + ((x + 0.5) / lw) * (SHEET.z1 - SHEET.z0)], i = y * lw + x;
    if (p[0] < edgeAt(EDGE, p[2], -1) - 1 || p[0] > edgeAt(EDGE, p[2], 1) + 1 || Number.isNaN(edgeAt(EDGE, p[2], 1))) { open[i] = 1; continue; }
    open[i] = trace.open(p, [0, 1, 0], rays); flood[i] = Math.sqrt(Math.min(1, trace.lamps(p, [0, 1, 0], s.floods, 0) / FLOOD_MAX));
  }
  const wide = async (a) => { const { data } = await sharp(Buffer.from(Uint8Array.from(a, (v) => Math.round(v * 255))), { raw: { width: lw, height: lh, channels: 1 } }).blur(0.6).resize(W, H, { kernel: 'cubic' }).extractChannel(0).raw().toBuffer({ resolveWithObject: true }); return data; };
  const [ao, lamps] = [await wide(open), await wide(flood)];

  const wear = Buffer.alloc(W * H * 4), srgb = (v) => Math.round(255 * clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, px = SHEET.x0 + (y + 0.5) / S, pz = SHEET.z0 + (x + 0.5) / S, dx = px - strip.x, dz = pz - strip.z, d = -dx * Math.sin(strip.turn) - dz * Math.cos(strip.turn), off = dx * Math.cos(strip.turn) - dz * Math.sin(strip.turn);
    // Where everybody comes down the deck is black.
    const run = smooth(44, 74, d) * (1 - 0.72 * smooth(98, 200, d)) * Math.exp(-((Math.abs(off) - 1.6) ** 2) / 5.4), black = clamp(0.62 * run * (0.75 + 0.5 * big[i] + 0.3 * smear[i]) + 0.95 * rub[i]);
    let shade = 1 + 0.46 * big[i] + 0.34 * mid[i] + 0.16 * fine[i] + 0.20 * (patch[i] > 0.4 ? patch[i] - 0.62 : 0) * 0.9;
    shade *= 1 - 0.55 * black; shade *= 1 - 0.42 * stain[i];
    let c = [0.092, 0.095, 0.097].map((v) => v * shade);
    // The way to the catapults and along the island is trodden pale, salt lies towards the bow.
    const pale = 0.022 * smooth(0.05, 0.7, mid[i] + 0.35 * big[i] + 0.3 * smooth(-60, -160, pz)); c = c.map((v, k) => v + pale * [1, 1.02, 1.03][k] * (1 - black));
    const rust = clamp(0.9 * smooth(0.30, 0.75, 0.6 * mid[i] - 0.5 * big[i] + 0.4 * smear[i]) * 0.55 + 0.35 * cup[i] * smooth(-0.1, 0.5, big[i])); c = c.map((v, k) => v * mix(1, [1.5, 1.02, 0.66][k], rust));
    if (metal[i]) { const m = metal[i], q = 0.165 * (1 + 0.35 * smear[i] + 0.3 * fine[i]); c = c.map((v, k) => mix(v, q * [1.1, 1, 0.84][k], 0.9 * m)); }
    // Grease along the catapults; soot behind the deflectors.
    for (const t of cats) { const q = along(t), o = q(0, 0), a = (px - o[0]) * Math.cos(t.turn) - (pz - o[1]) * Math.sin(t.turn), b = -(px - o[0]) * Math.sin(t.turn) - (pz - o[1]) * Math.cos(t.turn); if (b > -4 && b < t.length + 6 && Math.abs(a) < 6) { const g = Math.exp(-((Math.abs(a) - 1.1) ** 2) / 0.9) * (0.5 + 0.35 * smear[i]); c = c.map((v) => v * (1 - 0.5 * clamp(g))); } if (b < -7 && b > -46 && Math.abs(a) < 12) { const g = Math.exp(-((a / (2.4 + 0.10 * -b)) ** 2)) * smooth(-7, -15, b) * (1 - smooth(-28, -46, b)) * (0.75 + 0.4 * mid[i]); c = c.map((v, k) => mix(v, v * [0.52, 0.47, 0.43][k], clamp(g))); } }
    c = c.map((v) => v * (1 - 0.4 * cup[i]) * (1 - 0.6 * gap[i]) + 0.055 * scratch[i]);
    for (let k = 0; k < 3; k++) wear[i * 4 + k] = srgb(c[k]); wear[i * 4 + 3] = lamps[i];
  }
  for (const [n, z0] of HALF.from.entries()) {
    const w = 4096, h = 2048, inks = [], out = Buffer.alloc(w * h * 4); for (const s of [white(), yellow(), red(), holes]) inks.push(await draw(s, w, h, z0, HALF.long));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(255 * inks[c][i]); out[i * 4 + 3] = Math.round((1 - inks[3][i]) * Math.max(50, ao[(y >> 1) * W + Math.min(W - 1, Math.floor((z0 + ((x + 0.5) / w) * HALF.long - SHEET.z0) * S))])); }
    await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 6 }).toFile(path.join(OUT, `paint-${n}.png`));
  }
  await sharp(wear, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 6 }).toFile(path.join(OUT, 'wear.png'));
  console.log(`deck: ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}

async function steel() {
  const n = 1024, k = n / 12, R = random(5), out = Buffer.alloc(n * n * 4), rust = new Float32Array(n * n), seam = new Float32Array(n * n).fill(1), tone = new Float32Array(n * n), broad = clouds(n, n, 256, 5, 3, true), mid = clouds(n, n, 64, 4, 9, true), grain = clouds(n, n, 5, 2, 15, true), wob = noise(n, n, 48, 19, true);
  const put = (a, x, y, v, how) => { const i = (((y % n) + n) % n) * n + (((x % n) + n) % n); a[i] = how(a[i], v); };
  // Plates 2.4 m high and 6 m long, joints broken from row to row, each its own grey.
  for (let row = 0; row < 5; row++) for (let q = 0; q < 2; q++) { const x0 = Math.round((q * 6 + (row % 2) * 3) * k), y0 = Math.round(row * 2.4 * k), g = 0.5 + 0.34 * (R() - 0.5); for (let y = 0; y < 2.4 * k; y++) for (let x = 0; x < 6 * k; x++) put(tone, x0 + x, y0 + y, g, (_, v) => v); for (let x = 0; x < 6 * k; x++) for (let t = -2; t <= 2; t++) put(seam, x0 + x, y0 + t, 0.45 + 0.27 * Math.abs(t), Math.min); for (let y = 0; y < 2.4 * k; y++) for (let t = -2; t <= 2; t++) put(seam, x0 + t, y0 + y, 0.45 + 0.27 * Math.abs(t), Math.min); }
  // Repainted squares.
  for (let i = 0; i < 9; i++) { const x0 = Math.round(R() * n), y0 = Math.round(R() * n), w = (0.5 + 1.8 * R()) * k, h = (0.4 + 1.2 * R()) * k, g = 0.5 + 0.5 * (R() - 0.5); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(tone, x0 + x, y0 + y, g, (a, v) => mix(a, v, 0.8)); }
  // What has run down from seams and fittings: narrow, long, thinning.
  for (let i = 0; i < 150; i++) { const x0 = R() * n, y0 = Math.round(R() < 0.6 ? Math.floor(R() * 5) * 2.4 * k : R() * n), l = (0.4 + 3.4 * R() ** 2) * k, w = (0.02 + 0.10 * R() ** 2) * k, a = 0.3 + 0.7 * R(); for (let y = 0; y < l; y++) { const t = y / l, half_ = w * (0.5 + 0.7 * t) + 0.6, c = x0 + 1.4 * wob[(((y0 + y) % n) * n + Math.floor(x0)) % (n * n)]; for (let x = -Math.ceil(half_ * 2); x <= half_ * 2; x++) put(rust, Math.round(c + x), y0 + y, a * (1 - t) ** 1.2 * Math.exp(-((x / half_) ** 2)), (p, v) => Math.min(1, p + v)); } }
  for (let i = 0; i < n * n; i++) { out[i * 4] = Math.round(255 * clamp(rust[i] * (0.7 + 0.5 * mid[i]) + 0.10 * smooth(0.35, 0.8, mid[i]))); out[i * 4 + 1] = Math.round(255 * clamp(seam[i] + 0.10 * grain[i])); out[i * 4 + 2] = Math.round(255 * clamp(tone[i] + 0.22 * broad[i] + 0.12 * mid[i])); out[i * 4 + 3] = Math.round(255 * clamp(0.5 + 0.5 * grain[i])); }
  await sharp(out, { raw: { width: n, height: n, channels: 4 } }).png().toFile(path.join(OUT, 'steel.png')); console.log('steel');
}

async function grit() {
  const n = 1024, R = random(91), out = Buffer.alloc(n * n * 4), loss = clouds(n, n, 190, 6, 51, true), grain = clouds(n, n, 4, 2, 57, true), rolled = noise(n, n, 3.5, 61, true, 9), again = noise(n, n, 8, 67, true, 5), lines = new Float32Array(n * n);
  for (let i = 0; i < 260; i++) { let [x, y] = [R() * n, R() * n]; const a = (R() < 0.7 ? 0 : 1) * Math.PI * R() + 0.12 * (R() - 0.5), l = 40 + 420 * R() ** 2, k = 0.25 + 0.75 * R(); for (let t = 0; t < l; t++) { x += Math.cos(a); y += Math.sin(a); const o = (((Math.floor(y) % n) + n) % n) * n + (((Math.floor(x) % n) + n) % n); lines[o] = Math.min(1, lines[o] + k * Math.sin((Math.PI * t) / l)); } }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, ridge = 0.5 + 0.34 * rolled[i] + 0.24 * again[i] + 0.12 * grain[i]; out[i * 4] = Math.round(255 * clamp(0.5 + 0.8 * loss[i])); out[i * 4 + 1] = Math.round(255 * lines[i]); out[i * 4 + 2] = Math.round(255 * clamp(ridge)); out[i * 4 + 3] = Math.round(255 * clamp(0.5 + 0.55 * grain[i])); }
  await sharp(out, { raw: { width: n, height: n, channels: 4 } }).png().toFile(path.join(OUT, 'grit.png')); console.log('grit');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync(OUT, { recursive: true });
  const want = process.argv.slice(2);
  if (!want.length || want.includes('steel')) await steel();
  if (!want.length || want.includes('grit')) await grit();
  if (!want.length || want.includes('deck')) await deck();
}
