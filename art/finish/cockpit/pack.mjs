/** Turn work/<id>.* from interior.py into public/finish/cockpit/<id>.bin, and write the shared font field.
 *  node art/finish/cockpit/pack.mjs vector
 *  Blender axes (x right, y forward, z up) become cabin axes (x right, y up, z aft) here. */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
const here = import.meta.dirname;
const root = path.resolve(here, '../../..');
register(pathToFileURL(path.join(root, 'scripts/_node-resolve.mjs')), pathToFileURL(root + '/'));
const { FONT, fontField, layoutText, textUnits } = await import('../../../lib/fly/finish/cockpit/font.js');
const { ATLAS, PAGES } = await import('../../../lib/fly/finish/cockpit/displays/atlas.js');
const id = process.argv[2];
const into = { peek: 'art/finish/cockpit/work/peek', baked: 'art/finish/cockpit/work/baked' }[process.argv[3]] ?? 'public/finish/cockpit'; // neither a peek nor a bake on hold lands in what the game ships
const out = path.join(root, into);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(out, { recursive: true });
// The font texture holds the engraver's strokes (font.js) and, above them, the printed letters of lettering.py.
const print = JSON.parse(fs.readFileSync(path.join(here, 'work/print.json'), 'utf8'));
fs.writeFileSync(path.join(out, 'font.bin'), Buffer.concat([Buffer.from(fontField().data), fs.readFileSync(path.join(here, 'work/print.field'))]));
const PRINT0 = FONT.cols * FONT.strokeRows;
const printed = { units: (s) => [...s].reduce((w, c) => w + (print.advance[c] ?? 1.4) + 0.12, 0), layout(s, put) { let x = 0; for (const c of s) { const i = print.chars.indexOf(c); const a = print.advance[c] ?? 1.4; if (i >= 0) put(PRINT0 + i, x, a); x += a + 0.12; } } };

const info = JSON.parse(fs.readFileSync(path.join(here, 'work', id + '.json'), 'utf8'));
const floats = (f) => { const b = fs.readFileSync(f); return new Float32Array(b.buffer, b.byteOffset, b.length / 4); };
const src = floats(path.join(here, 'work', id + '.vert'));
const COLS = src.length / info.vertices;
const tri = fs.readFileSync(path.join(here, 'work', id + '.index'));
const index = [...new Uint32Array(tri.buffer, tri.byteOffset, tri.length / 4)];
const materials = Object.entries(info.materials);
const SKIN = materials.findIndex(([n]) => n === 'skin'); // its wear says how thick the hair stands, 1 is a nail

const rows = []; // cabin axes
const axes = (a, i) => [a[i], a[i + 2], -a[i + 1]];
const row = (a) => {
  const page = a[14];
  let uv = [a[6] / 8, a[7] / 8]; // metres, 0..8
  if (page) {
    const [x, y, w, h] = PAGES[info.pages[page - 1]];
    uv = [(x + a[6] * w) / ATLAS.width, 1 - (y + (1 - a[7]) * h) / ATLAS.height];
  }
  const p = axes(a, 0);
  // Where hands and boots go the paint is polished: 0..1 over the piece's own readiness to wear.
  const rub = info.rubs.reduce((m, [c, r, k]) => Math.max(m, k * Math.max(0, 1 - Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) / r)), 0);
  return { p, n: axes(a, 3), uv, map: [a[8], a[9]], wear: a[12] === SKIN ? a[10] : a[10] * (0.35 + 0.65 * rub), bend: a[11], mat: a[12], part: a[13], T0: a[18], T1: axes(a, 19), B0: a[22], B1: axes(a, 23), g: [a[26], a[27], a[28]], rgb: [a[15], a[16], a[17]] };
};
for (let v = 0; v < info.vertices; v++) rows.push(row(src.subarray(v * COLS, (v + 1) * COLS)));

// Lettering: one quad a glyph, lit like the surface under it.
// material 40 on: the engraver's inks first, then the printed ones
const INKS = { ink: [0.80, 0.83, 0.78], shade: [0.012, 0.012, 0.014], stencil: [0.30, 0.31, 0.30], print: [0.70, 0.71, 0.68], printShade: [0.016, 0.016, 0.018], printRed: [0.42, 0.03, 0.02] };
const [W, H] = info.map;
const light = floats(path.join(here, 'work', id + '.map'));
const cells = new Map();
const keyOf = (p) => p.map((x) => Math.floor(x / 0.03));
for (let t = 0; t < index.length; t += 3) {
  const m = [0, 1, 2].map((k) => (rows[index[t]].p[k] + rows[index[t + 1]].p[k] + rows[index[t + 2]].p[k]) / 3);
  const k = keyOf(m).join();
  if (!cells.has(k)) cells.set(k, []);
  cells.get(k).push(t);
}
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The surface a letter lies on, with the light of that very spot: corners of small keys are too dark to stand for their face. */
function under(p, n) {
  let best = null;
  let d = 0.004;
  const c = keyOf(p);
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const t of cells.get([c[0] + x, c[1] + y, c[2] + z].join()) ?? []) {
    const [A, B, C] = [rows[index[t]], rows[index[t + 1]], rows[index[t + 2]]];
    if (dot(A.n, n) < 0.8) continue;
    const u = minus(B.p, A.p);
    const v = minus(C.p, A.p);
    const w = minus(p, A.p);
    const [uu, uv, vv, wu, wv] = [dot(u, u), dot(u, v), dot(v, v), dot(w, u), dot(w, v)];
    const q = uu * vv - uv * uv;
    if (q < 1e-16) continue;
    const b = (vv * wu - uv * wv) / q;
    const e = (uu * wv - uv * wu) / q;
    if (b < -0.03 || e < -0.03 || b + e > 1.03) continue;
    const off = Math.hypot(...[0, 1, 2].map((k) => w[k] - b * u[k] - e * v[k]));
    if (off >= d) continue;
    d = off;
    const mix = (f) => f(A) * (1 - b - e) + f(B) * b + f(C) * e;
    const [i, j] = [Math.floor(mix((r) => r.map[0]) * W), Math.floor(mix((r) => r.map[1]) * H)];
    best = { ...A, T0: light[(Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))) * 3], g: [0, 1, 2].map((k) => Math.max(A.g[k], B.g[k], C.g[k])) };
  }
  return best;
}
// Pieces that came after the bake (late.py) take the light of the cloth round them: a mean of what faces their way within
// six centimetres, and of the baked picture the one spot that is nearest to that mean.
const sinceBake = (end) => { const f = path.join(here, 'work', id + end); return fs.existsSync(f) && fs.statSync(f).mtimeMs > fs.statSync(path.join(here, 'work', id + '.vert')).mtimeMs ? f : null; };
const [afterwards, mended] = [sinceBake('.late.json'), sinceBake('.mend')]; // mended: triangles the bake had left out although they are in sight (interior.py mend)
if (afterwards || mended) {
  const spot = (r, channel) => light[(Math.min(H - 1, Math.floor(r.map[1] * H)) * W + Math.min(W - 1, Math.floor(r.map[0] * W))) * 3 + channel];
  const near = (p, n, part) => {
    const pool = new Map();
    const c = keyOf(p);
    for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) for (const t of cells.get([c[0] + x, c[1] + y, c[2] + z].join()) ?? []) for (let k = 0; k < 3; k++) {
      const r = rows[index[t + k]];
      const facing = dot(r.n, n);
      if (r.part === part && facing > 0.5 && spot(r, 2) > 0.7) pool.set(r, Math.exp(-((Math.hypot(...minus(r.p, p)) / 0.03) ** 2)) * facing * facing);
    }
    if (!pool.size) return rows.reduce((x, r) => { const d = Math.hypot(...minus(r.p, p)) + (dot(r.n, n) > 0.3 ? 0 : 1); return d < x.d ? { d, r } : x; }, { d: Infinity, r: rows[0] }).r;
    const all = [...pool.values()].reduce((x, y) => x + y, 1e-9);
    const mean = (f) => [...pool].reduce((sum, [r, w]) => sum + f(r) * w, 0) / all;
    const three = (key) => [0, 1, 2].map((i) => mean((r) => r[key][i]));
    const sky = mean((r) => spot(r, 0));
    const best = [...pool.keys()].reduce((x, y) => (Math.abs(spot(y, 0) - sky) < Math.abs(spot(x, 0) - sky) ? y : x));
    return { ...best, T0: mean((r) => r.T0), T1: three('T1'), B0: mean((r) => r.B0), B1: three('B1'), g: three('g') };
  };
  const baked = index.length;
  const made = [];
  for (const g of afterwards ? JSON.parse(fs.readFileSync(afterwards, 'utf8')) : []) {
    const P = g.V.map((p) => axes(p, 0));
    const N = P.map(() => [0, 0, 0]);
    const cross = (f) => { const [u, v] = [minus(P[f[1]], P[f[0]]), minus(P[f[2]], P[f[0]])]; return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; };
    for (const f of g.F) { const n = cross(f); for (const v of f) n.forEach((x, i) => { N[v][i] += x; }); }
    N.forEach((n) => { const l = Math.hypot(...n) || 1; n.forEach((x, i) => { n[i] = x / l; }); });
    g.F.forEach((f, i) => {
      const m = [0, 1, 2].map((k) => f.reduce((sum, v) => sum + P[v][k], 0) / f.length);
      const base = near(m, N[f[0]], g.part);
      const first = rows.length;
      f.forEach((v, j) => rows.push({ ...base, p: P[v], n: N[v], uv: g.U[i][j].map((x) => (((x % 8) + 8) % 8) / 8), wear: 0.2, bend: 1, mat: g.mat, part: g.part, rgb: g.rgb }));
      for (let j = 1; j + 1 < f.length; j++) made.push(first, first + j, first + j + 1);
    });
  }
  const m = mended ? floats(mended) : [];
  for (let t = 0; t < m.length; t += 54) {
    const corners = [0, 18, 36].map((k) => row(m.subarray(t + k, t + k + 18)));
    const base = near([0, 1, 2].map((k) => corners.reduce((sum, r) => sum + r.p[k], 0) / 3), corners[0].n, corners[0].part);
    for (const { p, n, uv, wear, bend, mat, part, rgb } of corners) { made.push(rows.length); rows.push({ ...base, p, n, uv, wear, bend, mat, part, rgb }); }
  }
  for (const i of made) index.push(i);
  console.log(`${id}: ${made.length / 3} triangles added after the bake (${baked / 3} before)`);
}
const opaque = index.length;
let hidden = 0;
const lost = [];
for (const t of info.labels) {
  const k = t.h / 6;
  const face = t.ink.startsWith('print') ? printed : { units: textUnits, layout: layoutText };
  const w = face.units(t.s);
  const x0 = t.align === 'left' ? 0 : -w / 2;
  const M = t.m;
  const at = (x, y) => { const X = x * k; const Y = (y - 3) * k; const q = [M[0] * X + M[1] * Y + M[3], M[4] * X + M[5] * Y + M[7], M[8] * X + M[9] * Y + M[11]]; return axes(q, 0); };
  const n = axes([M[2], M[6], M[10]], 0);
  const base = under(at(x0 + w / 2, 3), n);
  if (!base) { hidden++; lost.push(t.s); continue; } // the surface below it is never seen
  face.layout(t.s, (cell, x, adv) => {
    const first = rows.length;
    const box = [[-1, -1.4], [adv + 1, -1.4], [adv + 1, 7], [-1, 7]];
    for (const [gx, gy] of box) {
      const u = ((cell % FONT.cols) + (gx - FONT.x0) / FONT.span) / FONT.cols;
      const v = (Math.floor(cell / FONT.cols) + (gy - FONT.y0) / FONT.span) / FONT.rows;
      rows.push({ ...base, p: at(x0 + x + gx, gy), n, uv: [u, v], wear: 0, bend: 1, mat: 40 + Object.keys(INKS).indexOf(t.ink), part: t.part, rgb: INKS[t.ink] });
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  });
}

const lettered = index.length;
// Glass is drawn over the finished picture: its own ranges at the end, lit by nothing that was baked. `caster` only throws shadows.
const clear = {};
for (const [slot, kind] of ['glass', 'canopy', 'caster'].entries()) {
  const from = index.length;
  // A visor's smoked plate (53) is drawn with the canopy, after its panes.
  for (const g of info.clear.filter((c) => c.kind === kind).concat(kind === 'canopy' ? info.clear.filter((c) => c.kind === 'smoke') : [])) {
    const P = g.V.map((p) => axes(p, 0));
    const N = P.map(() => [0, 0, 0]);
    const first = rows.length;
    const uv = [];
    let at = 0;
    const flip = (n, p) => (kind === 'glass' && n[0] * p[0] + n[1] * p[1] + n[2] * p[2] > 0 ? -1 : 1); // the combiner faces the eye
    for (const f of g.F) {
      f.forEach((v, j) => { uv[v] = g.U[at + j]; });
      at += f.length;
      for (let j = 1; j + 1 < f.length; j++) {
        const [a, b, c] = [f[0], f[j], f[j + 1]];
        const e = [0, 1, 2].map((i) => P[b][i] - P[a][i]);
        const d = [0, 1, 2].map((i) => P[c][i] - P[a][i]);
        const n = [e[1] * d[2] - e[2] * d[1], e[2] * d[0] - e[0] * d[2], e[0] * d[1] - e[1] * d[0]];
        const s = flip(n, P[a]);
        for (const v of [a, b, c]) n.forEach((x, i) => { N[v][i] += x * s; });
        index.push(first + a, first + (s < 0 ? c : b), first + (s < 0 ? b : c));
      }
    }
    P.forEach((p, v) => { const l = Math.hypot(...N[v]) || 1; rows.push({ p, n: N[v].map((x) => x / l), uv: uv[v].map((x) => x / 8), map: g.extra?.[v] ?? [0, 0], wear: 0, bend: 1, mat: g.kind === 'smoke' ? 53 : 50 + slot, part: 0, T0: 1, T1: [0, 0, 0], B0: 0, B1: [0, 0, 0], g: [0, 0, 0], rgb: [0, 0, 0] }); });
  }
  clear[kind] = index.length - from;
}

const lo = [0, 1, 2].map((i) => rows.reduce((a, r) => Math.min(a, r.p[i]), Infinity));
const hi = [0, 1, 2].map((i) => rows.reduce((a, r) => Math.max(a, r.p[i]), -Infinity));
const centre = lo.map((a, i) => (a + hi[i]) / 2);
const half = lo.map((a, i) => (hi[i] - a) / 2 + 1e-4);
const N = rows.length;
const top = (f) => { const s = rows.map(f).sort((a, b) => a - b); return Math.max(1e-4, s[Math.floor(N * 0.998)]); };
const sunScale = top((r) => r.B0);
const groupScale = [0, 1, 2].map((i) => top((r) => r.g[i]));
const byte = (x) => Math.round(255 * Math.min(1, Math.max(0, x)));
const root8 = (x) => byte(Math.sqrt(Math.max(0, x)));
const pos = new Int16Array(N * 4);
const nrm = new Int16Array(N * 2);
const uv = new Uint16Array(N * 2);
const map = new Uint16Array(N * 2);
const [alb, sky, sun, grp] = Array.from({ length: 4 }, () => new Uint8Array(N * 4));
rows.forEach((r, i) => {
  r.p.forEach((x, k) => { pos[i * 4 + k] = Math.round(32767 * ((x - centre[k]) / half[k])); });
  pos[i * 4 + 3] = r.part + 64 * Math.round(r.bend * 511); // six bits of part, nine of how far it follows
  const [x, y, z] = r.n;
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z);
  const o = y >= 0 ? [x / s, z / s] : [(1 - Math.abs(z / s)) * Math.sign(x || 1), (1 - Math.abs(x / s)) * Math.sign(z || 1)];
  o.forEach((q, k) => { nrm[i * 2 + k] = Math.round(32767 * q); });
  r.uv.forEach((q, k) => { uv[i * 2 + k] = Math.round(65535 * q); });
  r.map.forEach((q, k) => { map[i * 2 + k] = Math.round(65535 * q); });
  r.rgb.forEach((q, k) => { alb[i * 4 + k] = root8(q); });
  alb[i * 4 + 3] = r.mat;
  r.T1.forEach((q, k) => { sky[i * 4 + k] = byte(0.5 + (0.5 * q) / Math.max(r.T0, 1e-3)); });
  sky[i * 4 + 3] = root8(r.T0);
  r.B1.forEach((q, k) => { sun[i * 4 + k] = byte(0.5 + (0.5 * q) / Math.max(r.B0, 1e-5)); });
  sun[i * 4 + 3] = root8(r.B0 / sunScale);
  r.g.forEach((q, k) => { grp[i * 4 + k] = root8(q / groupScale[k]); });
  grp[i * 4 + 3] = byte(r.wear);
});
const parts = Object.fromEntries(Object.entries(info.parts).map(([name, a]) => [name, a && { at: axes(a, 0), x: axes(a, 3), y: axes(a, 6), z: axes(a, 9) }]));
const KINDS = 32;
const mat = Array(KINDS * 4).fill(0);
const wear = Array(KINDS * 4).fill(0);
materials.forEach(([, m], i) => { mat.splice(i * 4, 4, m[1], m[2], m[3], m[4]); wear.splice(i * 4, 4, ...m[5], m[6]); });
const glow = materials.map(([, m]) => m[7]).concat(Array(KINDS - materials.length).fill(0));
const header = { id, eye: axes(info.seat.eye ?? [0, 0, 0], 0), reach: info.reach ? axes(info.reach, 0) : null, grip: info.reach && info.grip ? axes(info.grip, 0) : null, wiper: info.wiper ?? null, vertices: N, opaque, labels: lettered - opaque, ...clear, centre, half, sunScale, groupScale, parts, mat, wear, glow };
// Vertices in the order they are first used, every number as the step from the one before, low bytes apart from high ones: half the size once zipped.
const place = new Uint32Array(N).fill(0xffffffff);
let used = 0;
for (const i of index) if (place[i] === 0xffffffff) place[i] = used++;
place.forEach((q, i) => { if (q === 0xffffffff) place[i] = used++; });
const { stepsOf } = await import('../../../lib/fly/finish/cockpit/steps.js');
const sorted = (a, n) => { const o = new a.constructor(a.length); for (let i = 0; i < N; i++) for (let k = 0; k < n; k++) o[place[i] * n + k] = a[i * n + k]; return stepsOf(o, n); };
const buffers = [...[[pos, 4], [nrm, 2], [uv, 2], [map, 2], [alb, 4], [sky, 4], [sun, 4], [grp, 4]].map(([a, n]) => sorted(a, n)), stepsOf(Uint32Array.from(index, (i) => place[i]), 1)];
let head = JSON.stringify(header);
head += ' '.repeat((4 - (Buffer.byteLength(head) % 4)) % 4);
const start = Buffer.alloc(8);
start.write('FCK3');
start.writeUInt32LE(Buffer.byteLength(head), 4);
const whole = Buffer.concat([start, Buffer.from(head), ...buffers]);
const { gzipSync } = await import('node:zlib');
const file = gzipSync(whole, { level: 9 });
fs.writeFileSync(path.join(out, id + '.bin'), file);
console.log(`${id}: ${N} vertices, ${opaque / 3} triangles, ${(lettered - opaque) / 6} glyphs (${hidden} labels without a surface), ${(whole.length / 1e6).toFixed(2)} MB, ${(file.length / 1e6).toFixed(2)} MB to load, box ${half.map((x) => (2 * x).toFixed(2)).join(' x ')} m`);
// The picture: how much sky (square root), worn edges, creases.
const png = Buffer.alloc(W * H * 4, 255);
for (let i = 0; i < W * H; i++) { png[i * 4] = root8(light[i * 3]); png[i * 4 + 1] = byte(light[i * 3 + 1]); png[i * 4 + 2] = byte(light[i * 3 + 2]); }
const { default: sharp } = await import('sharp');
await sharp(png, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 3 }).toFile(path.join(here, 'work', id + '-map.png'));
const { packTextures } = await import('../../../scripts/finish/pack-textures.mjs');
// raw: on the graphics card in a third of a second instead of three seconds of encoding, for 45 MB there
await packTextures({ out: `${into}/${id}-map`, root, maps: { light: { kind: 'data', size: [W, H], quality: 84, raw: true, array: false, wrap: 'clamp' } }, layers: [{ name: id, light: id + '-map.png' }] }, path.join(here, 'work'));
if (lost.length) console.log('without a surface:', lost.join(' | '));
if (index.length / 3 > 320000) { console.error('over the triangle budget'); process.exitCode = 1; }
