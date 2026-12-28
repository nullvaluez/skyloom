/** Somebody who walks by, and a dog, made from round shapes that melt into each other, with bones in them.
 *
 *    node art/finish/foot/world/people.mjs [LOOK.jpg] [name,name] [OUT.bin]        (half a minute; LOOK: a picture of them, drawn by the lines at the end; OUT: those named go into a file of their own, to look at)
 *
 * Writes public/finish/foot/world/people.bin, read by lib/fly/finish/foot/world/people.js: a head in JSON (figures, clips), corners (ten int16: x y z in tenths of a millimetre from the middle of
 * the figure, the normal folded into two, two bones, the share of the first, part x 256 + sky), three numbers a triangle, and the clips: for every frame and bone a turn (x y z w) and a place (int16).
 * A figure is a list of shapes, each on a bone. Shapes of one piece of clothing flow together; two pieces only touch. The skin is laid by surface nets and pulled onto the shape, its normal is
 * asked of the shape with its folds, so a jacket has creases no triangle has to carry. Gait by the angles of hip, knee and ankle as gait laboratories print them.
 * x to the right hand's side as he looks to -z, y up, metres.
 */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

export const PARTS = ['skin', 'hair', 'coat', 'legs', 'shoes', 'gloves', 'hat', 'scarf', 'shirt', 'fur', 'dark', 'strap', 'eye', 'lips'];
const P = Object.fromEntries(PARTS.map((n, i) => [n, i]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const cell = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), c = (a, b, d) => cell(i + a, j + b, k + d); return 2 * mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w) - 1; };

// ---- shapes: how far a point is from them ------------------------------------------------------------------------------------------------------
/** A rod with round ends, ra thick at a, rb at b; flat: how much thinner from front to back. */
const rod = (a, b, ra, rb, flat = 1) => { const d = sub(b, a), l2 = dot(d, d) || 1e-9; return (p) => { const q = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / l2, 0, 1), x = q[0] - d[0] * t, y = q[1] - d[1] * t, z = (q[2] - d[2] * t) / flat; return (Math.hypot(x, y, z) - mix(ra, rb, t)) * Math.min(1, flat); }; };
const egg = (c, r) => (p) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], a = Math.hypot(x / r[0], y / r[1], z / r[2]), b = Math.hypot(x / (r[0] * r[0]), y / (r[1] * r[1]), z / (r[2] * r[2])); return b < 1e-9 ? -Math.min(...r) : (a * (a - 1)) / b; };
const slab = (c, h, r) => (p) => { const x = Math.abs(p[0] - c[0]) - h[0] + r, y = Math.abs(p[1] - c[1]) - h[1] + r, z = Math.abs(p[2] - c[2]) - h[2] + r; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r; };
/** A tube round the body that opens downward: a coat's skirt. r0 at y0 (above), r1 at y1, wall w. */
const skirt = (y0, y1, r0, r1, flat, w, z = 0) => (p) => { const t = clamp((y0 - p[1]) / (y0 - y1), 0, 1), r = mix(r0, r1, t ** 1.2), d = Math.hypot(p[0], (p[2] - z) / flat) - r; return Math.max(Math.abs(d + w) - w, p[1] - y0 - 0.02, y1 - p[1]); };

/** A line through [place, value] points, round at each of them. */
const through = (pts) => (x) => { const n = pts.length - 1; if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[n][0]) return pts[n][1]; let i = 0; while (pts[i + 1][0] < x) i++; const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n, i + 2)], h = c[0] - b[0], u = (x - b[0]) / h, m0 = ((c[1] - a[1]) / (c[0] - a[0])) * h, m1 = ((d[1] - b[1]) / (d[0] - b[0])) * h; return b[1] * (2 * u ** 3 - 3 * u * u + 1) + m0 * (u ** 3 - 2 * u * u + u) + c[1] * (3 * u * u - 2 * u ** 3) + m1 * (u ** 3 - u * u); };
const smax = (a, b, k) => -smin(-a, -b, k);
/**
 * A head without hair, a grown one 22 cm high, metres from its middle, its face to -z: a skull, and under it a face laid through how wide, how far forward and how far back it is at each height
 * (thirds: hairline, brow, foot of the nose, chin, as painters are taught them). jaw, brow, nose, chin: 1 is a woman's; young: a child's, all forehead and cheeks.
 * Lids, lips, brows and nostrils are painted on it (lib/fly/finish/foot/world/people.js ppFace, the same numbers).
 */
function headSkin({ jaw = 1, brow = 1, nose = 1, chin = 1, young = 0 } = {}) {
  const wide = through([[-0.110, 0.008], [-0.104, 0.020 * chin], [-0.094, 0.031 * chin], [-0.080, 0.043 * jaw], [-0.063, 0.0525 * jaw], [-0.042, 0.0600 * mix(1, jaw, 0.5)], [-0.018, 0.0655], [0.010, 0.0665], [0.040, 0.0660]]), fore = through([[-0.110, -0.058], [-0.104, -0.075], [-0.094, -0.0830], [-0.080, -0.0800], [-0.063, -0.0820], [-0.042, -0.0790], [-0.018, -0.0775], [0.010, -0.0790], [0.040, -0.0790]]), mid = through([[-0.110, -0.050], [-0.094, -0.044], [-0.080, -0.026], [-0.063, -0.009], [-0.042, 0.001], [-0.018, 0.008], [0.040, 0.010]]), rear = through([[-0.110, 0.008], [-0.094, 0.016], [-0.080, 0.024], [-0.063, 0.034], [-0.042, 0.048], [-0.018, 0.064], [0.040, 0.086]]);
  const skull = egg([0, 0.022, 0.010], [0.0735, 0.089, 0.094]), bone = egg([0.0435, -0.014, -0.0450], [0.0205, 0.016, 0.0225]), ridge = rod([0.005, 0.0205, -0.0785 - 0.002 * (brow - 1)], [0.037, 0.0235, -0.0655], 0.0078 * brow, 0.0060 * brow), ball = egg([0.0315, 0.0030, -0.0655], [0.0152, 0.0118, 0.0132]), n = nose * (1 - 0.22 * young), s = 0.0045 * young, bridge = rod([0, 0.014 - s, -0.0820 + 1.3 * s], [0, -0.031 + s, -0.0835 - 0.0165 * n], 0.0056 * n, 0.0076 * n), tip = egg([0, -0.0335 + s, -0.0840 - 0.0170 * n], [0.0090 * n, 0.0085 * n, 0.0095 * n]), wing = egg([0.0115 * n, -0.0375 + s, -0.0820 - 0.0080 * n], [0.0064 * n, 0.0064 * n, 0.0098]), post = rod([0, -0.0395 + s, -0.0835 - 0.0165 * n], [0, -0.0440 + s, -0.086], 0.0034, 0.0045), upper = egg([0, -0.0592, -0.0808], [0.0205, 0.0054, 0.0085]), lower = egg([0, -0.0682, -0.0800], [0.0175, 0.0060, 0.0085]), point = egg([0, -0.0935, -0.0715], [0.0185 * chin, 0.0135, 0.0140]), ear = egg([0.0745, -0.010, 0.014], [0.0080, 0.0305, 0.0175]), cheek = egg([0.037, -0.044, -0.050], [0.027, 0.028, 0.027]);
  return (p) => {
    const x = Math.abs(p[0]), y = p[1], q = [x, y, p[2]], W = wide(y), m = mid(y), D = p[2] < m ? m - fore(y) : rear(y), g = ((x / W) ** 2.25 + (Math.abs(p[2] - m) / D) ** 2.25) ** (1 / 2.25);
    let d = smin(skull(q), Math.max((g - 1) * Math.min(W, D), -0.109 - y, y - 0.045), 0.018);
    d = smin(d, bone(q), 0.024); if (young) d = smin(d, cheek(q), 0.02 * young); d = smin(d, ridge(q), 0.013); d = smin(d, point(q), 0.014);
    d = smax(d, 0.0165 - Math.hypot(x - 0.0315, y - 0.0040, p[2] + 0.0915), 0.011); d = smin(d, ball(q), 0.0035);
    d = smin(d, bridge(q), 0.013); d = smin(d, tip(q), 0.006); d = smin(d, wing(q), 0.0045); d = smin(d, post(q), 0.004);
    d = smin(d, upper(q), 0.006); d = smin(d, lower(q), 0.006); d = smax(d, 0.0085 - Math.hypot(x * 0.5, y + 0.0790, p[2] + 0.0930), 0.008);
    return smin(d, ear([x + 0.25 * (p[2] - 0.014), y - 0.2 * (p[2] - 0.014), p[2]]), 0.004);
  };
}

const BONES = ['pelvis', 'spine', 'chest', 'head', 'armR', 'armL', 'foreR', 'foreL', 'handR', 'handL', 'thighR', 'thighL', 'shinR', 'shinL', 'footR', 'footL', 'toeR', 'toeL'], B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const PARENT = [-1, 0, 1, 2, 2, 2, 4, 5, 6, 7, 0, 0, 10, 11, 12, 13, 14, 15];
const OUT = 34, WIDE = 6, rad = Math.PI / 180; // degrees arms and legs stand off while the skin is laid, so that a sleeve does not melt into the coat; every pose takes it back
/** Where the joints are on somebody `tall` metres tall. broad: shoulders, hips. */
function joints(tall, broad = 1, hips = 1) { const k = tall / 1.76, j = { pelvis: [0, 0.95, 0.005], spine: [0, 1.06, 0.01], chest: [0, 1.24, 0.012], head: [0, 1.50, 0.008], arm: [0.164 * broad, 1.412, 0.018], fore: [0.164 * broad + 0.283 * Math.sin(OUT * rad), 1.412 - 0.283 * Math.cos(OUT * rad), 0.028], hand: [0.164 * broad + 0.533 * Math.sin(OUT * rad), 1.412 - 0.533 * Math.cos(OUT * rad), 0.0], thigh: [0.088 * hips, 0.925, 0.0], shin: [0.088 * hips + 0.42 * Math.tan(WIDE * rad), 0.505, -0.008], foot: [0.088 * hips + 0.837 * Math.tan(WIDE * rad), 0.088, 0.022], toe: [0.094 * hips + 0.837 * Math.tan(WIDE * rad), 0.024, -0.105] }; const o = {}; for (const [n, p] of Object.entries(j)) if (['pelvis', 'spine', 'chest', 'head'].includes(n)) o[n] = p.map((v) => v * k); else { o[`${n}R`] = p.map((v) => v * k); o[`${n}L`] = [-p[0] * k, p[1] * k, p[2] * k]; } return BONES.map((n) => o[n]); }

/** Who there is. Each: tall, and pieces: [part, how far its shapes flow into each other, folds (m), [[bone or [bone, share, bone], shape], ...]]. */
function figure(o) {
  const J = joints(o.tall, o.broad, o.hips), k = o.tall / 1.76, at = (n, x = 0, y = 0, z = 0) => add(J[B[n]], [x * k, y * k, z * k]), g = o.girth ?? 1, pieces = [], S = ['R', 'L'], sign = (s) => (s === 'R' ? 1 : -1);
  // legs
  const legs = []; for (const s of S) { const w = o.legs.wide; legs.push([[B.pelvis, 0.5, B[`thigh${s}`]], egg(at(`thigh${s}`, 0, 0.02, 0.012), [0.098 * k * g, 0.12 * k, 0.112 * k * g])], [B[`thigh${s}`], rod(at(`thigh${s}`, 0, -0.02), at(`shin${s}`, 0, 0.03), 0.086 * k * w * g, 0.060 * k * w)], [B[`shin${s}`], rod(at(`shin${s}`, 0, 0.02), at(`shin${s}`, 0, -0.13, 0.012), 0.058 * k * w, 0.058 * k * w)], [B[`shin${s}`], rod(at(`shin${s}`, 0, -0.13, 0.012), at(`foot${s}`, 0, o.legs.ends ?? 0.05, 0), 0.057 * k * w, o.legs.hem * k)]); }
  legs.push([B.pelvis, egg(at('pelvis', 0, 0.02, 0.012), [0.152 * k * g, 0.115 * k, 0.112 * k * g])]);
  if (o.legs.short) { // shorts: what hangs below is skin
    const cut = J[B.shinR][1] + o.legs.short * k; pieces.push(['legs', 0.045 * k, 0.010, legs.slice(0).map(([b, f], i) => [b, (p) => Math.max(f(p) - (i === 8 ? 0 : 0.016 * k), cut - p[1])])]); pieces.push(['skin', 0.04 * k, 0, legs.filter((_, i) => i % 4 !== 0 && i < 8).map(([b, f], i) => [b, (p) => f(p) + (i % 3 === 0 ? 0.012 : 0.013) * k])]);
  } else pieces.push(['legs', 0.045 * k, o.legs.folds ?? 0.009, legs]);
  // shoes: sole, toe cap, shaft
  const shoes = []; for (const s of S) { const x = sign(s) * 0.008; shoes.push([B[`foot${s}`], slab(at(`foot${s}`, x, -0.062, 0.018), [0.040 * k, 0.027 * k, 0.070 * k], 0.024 * k)], [B[`foot${s}`], egg(at(`foot${s}`, x * 0.5, -0.022, -0.028), [0.041 * k, 0.044 * k, 0.082 * k])], [B[`toe${s}`], egg(at(`toe${s}`, x, 0.012, -0.022), [0.046 * k, 0.034 * k, 0.070 * k])], [B[`toe${s}`], slab(at(`toe${s}`, x, -0.010, -0.018), [0.046 * k, 0.016 * k, 0.072 * k], 0.014 * k)]); if (o.shoes > 0) shoes.push([B[`shin${s}`], rod(at(`foot${s}`, 0, 0, 0), at(`foot${s}`, -sign(s) * o.shoes * Math.tan(WIDE * rad), o.shoes, 0.008), 0.050 * k, 0.061 * k)]); shoes.push([[B[`foot${s}`], 0.5, B[`toe${s}`]], egg(at(`foot${s}`, x * 0.8, -0.044, -0.072), [0.0435 * k, 0.037 * k, 0.066 * k])]); }
  pieces.push(['shoes', 0.022 * k, 0, shoes.map(([b, f]) => [b, (p) => Math.max(f(p), -p[1] + 0.001)])]);
  // the upper body
  const c = o.coat, th = c.thick * k, top = [], arm = (s, thick) => [[B[`arm${s}`], rod(at(`arm${s}`), at(`fore${s}`, 0, 0.01), (0.046 + thick) * k, (0.037 + thick) * k)], [B[`fore${s}`], rod(at(`fore${s}`), at(`hand${s}`, 0, 0.035), (0.037 + thick) * k, (0.028 + thick * 0.9) * k)]];
  top.push([B.chest, egg(at('chest', 0, 0.066, 0.008), [(0.150 * (o.broad ?? 1)) * k + th, 0.150 * k + th * 0.5, 0.104 * k * g + th])], [B.spine, egg(at('spine', 0, 0.04, 0.0), [(c.sleeve === 'short' || c.thick < 0.015 ? 0.138 : 0.150) * k * g + th, 0.15 * k, 0.098 * k * g * (o.belly ?? 1) + th])], [B.pelvis, egg(at('pelvis', 0, 0.045, 0.008), [0.150 * k * g + th, 0.10 * k, 0.108 * k * g + th])]);
  for (const s of S) top.push([[B.pelvis, 0.7, B[`thigh${s}`]], egg(at(`thigh${s}`, 0, 0.02, 0.012), [0.092 * k * g + th * 0.8, 0.11 * k, 0.106 * k * g + th * 0.9])]);
  for (const s of S) top.push([[B.chest, 0.6, B[`arm${s}`]], egg(at(`arm${s}`, -sign(s) * 0.034, -0.008, 0), [(0.066 + 0.7 * c.thick) * k, (0.050 + 0.7 * c.thick) * k, (0.052 + 0.7 * c.thick) * k])], ...(c.sleeve === 'short' ? [[B[`arm${s}`], (p) => Math.max(arm(s, 0.016)[0][1](p), J[B[`fore${s}`]][1] + 0.11 * k - p[1])]] : arm(s, c.thick * 0.72)));
  top.push([[B.chest, 0.7, B.head], rod(at('chest', 0, 0.20, 0.018), at('head', 0, c.neck ?? 0.0, 0.012), (0.058 + c.thick * 0.5) * k, (c.collar ?? 0.052) * k)]);
  if (c.hem) for (const s of S) top.push([[B.pelvis, 0.45, B[`thigh${s}`]], (p) => { const q = sign(s) * p[0]; return Math.max(skirt(J[0][1] + 0.05 * k, J[0][1] - c.hem * k, 0.150 * k * g + th, (0.168 + 0.10 * c.hem) * k * g + th, 0.82, 0.018 * k, 0.01)(p), -q - 0.004); }]);
  pieces.push([c.part ?? 'coat', 0.05 * k, c.folds, top.map(([b, f]) => [b, c.hem ? f : (p) => Math.max(f(p), J[0][1] - (c.ends ?? 0.055) * k - p[1])])]);
  if (c.sleeve === 'short') pieces.push(['skin', 0.02 * k, 0, S.flatMap((s) => arm(s, 0.0))]);
  if (c.hood) pieces.push([c.part ?? 'coat', 0.03 * k, 0.012, [[B.chest, egg(at('chest', 0, 0.225, 0.092), [0.098 * k, 0.052 * k, 0.058 * k])], [B.chest, egg(at('chest', 0, 0.19, 0.115), [0.075 * k, 0.07 * k, 0.04 * k])]]]);
  if (o.scarf) pieces.push(['scarf', 0.02 * k, 0.012, [[[B.chest, 0.5, B.head], (p) => { const y = p[1] - J[B.head][1] + 0.028 * k, r = Math.hypot(p[0], (p[2] - J[B.head][2] + 0.004) / 0.92) - 0.076 * k; return Math.hypot(r, y * 0.75) - 0.030 * k; }], [B.chest, slab(at('chest', 0.035, 0.095, -0.128), [0.034 * k, 0.115 * k, 0.012 * k], 0.010 * k)]]]);
  if (o.pack) pieces.push(['strap', 0.03 * k, 0.008, [[B.chest, slab(at('chest', 0, 0.045, 0.172), [0.125 * k, 0.165 * k, 0.062 * k], 0.045 * k)], [B.chest, slab(at('chest', 0, -0.03, 0.245), [0.09 * k, 0.075 * k, 0.03 * k], 0.022 * k)]]]);
  // hands, slightly closed, in the line of the arm
  const hands = []; for (const s of S) { const x = sign(s), t = o.gloves ? 0.004 : 0, cs = Math.cos(OUT * rad), sn = x * Math.sin(OUT * rad), at = (n, a = 0, b = 0, c0 = 0) => add(J[B[n]], [(a * cs - b * sn) * k, (a * sn + b * cs) * k, c0 * k]); hands.push([B[`hand${s}`], rod(at(`hand${s}`, 0, 0.03), at(`hand${s}`, 0, -0.01), (0.026 + t) * k, (0.030 + t) * k, 0.9)], [B[`hand${s}`], rod(at(`hand${s}`, 0, -0.022, -0.012), at(`hand${s}`, 0, -0.074, -0.012), (0.021 + t) * k, (0.020 + t) * k)], [B[`hand${s}`], rod(at(`hand${s}`, 0, -0.030, 0.014), at(`hand${s}`, 0, -0.076, 0.016), (0.020 + t) * k, (0.018 + t) * k)]); for (let f = 0; f < 4; f++) hands.push([B[`hand${s}`], rod(at(`hand${s}`, -x * 0.001, -0.088, -0.030 + f * 0.0195), at(`hand${s}`, -x * 0.016, -0.142 + 0.010 * Math.abs(f - 1.3), -0.026 + f * 0.0165), (0.0095 + t) * k, (0.0078 + t) * k)]); hands.push([B[`hand${s}`], rod(at(`hand${s}`, -x * 0.004, -0.030, -0.034), at(`hand${s}`, -x * 0.022, -0.082, -0.054), (0.0125 + t) * k, (0.0095 + t) * k)]); }
  pieces.push([o.gloves ? 'gloves' : 'skin', 0.010 * k, 0, hands]);
  // the head: 1 is a grown one; a child's is larger against the rest
  const h = k ** 0.55 * (o.head ?? 1), Hh = add(J[B.head], [0, 0.128 * h, -0.012 * h]), H = (x, y, z) => add(Hh, [x * h, y * h, z * h]);
  const skin = headSkin(o.face), slim = o.face?.jaw > 1 ? 1 : 0.92; pieces.push(['skin', 0.016 * h, 0, [[B.head, (p) => skin([(p[0] - Hh[0]) / h, (p[1] - Hh[1]) / h, (p[2] - Hh[2]) / h]) * h], [[B.chest, 0.4, B.head], rod(at('head', 0, -0.09, 0.02), H(0, -0.05, 0.010), 0.052 * k * slim, 0.049 * h * slim)]]]);
  const cap = (low, front, out) => (p) => { const q = sub(p, H(0, 0.022, 0.010)), line_ = low + (front - low) * ss(0.02, -0.075, q[2] / h); return Math.max(egg([0, 0, 0], [(0.0735 + out) * h, (0.090 + out) * h, (0.094 + out) * h])(q), line_ * h - q[1]); };
  if (o.hat === 'knit') pieces.push(['hat', 0.012, 0.003, [[B.head, cap(-0.004, 0.026, 0.014)], [B.head, (p) => { const q = sub(p, H(0, 0.022, 0.010)), y = q[1] / h - mix(0.004, 0.034, ss(0.02, -0.075, q[2] / h)); return Math.max(egg([0, 0, 0], [0.093 * h, 0.110 * h, 0.113 * h])(q), (Math.abs(y - 0.012) - 0.018) * h); }], ...(o.bob ? [[B.head, egg(H(0, 0.142, 0.018), [0.030 * h, 0.028 * h, 0.030 * h])]] : [])]]);
  if (o.hat === 'cap') pieces.push(['hat', 0.010, 0, [[B.head, cap(0.012, 0.026, 0.009)], [B.head, (p) => { const q = sub(p, H(0, 0.052, -0.120)); return Math.max(Math.hypot(q[0] / (0.070 * h), q[2] / (0.062 * h)) - 1, 0) * 0.05 + Math.abs(q[1] + 0.9 * q[0] * q[0] / h + 0.10 * q[2]) - 0.0035 * h; }]]]);
  if (o.hat === 'band') pieces.push(['hat', 0.004, 0, [[B.head, (p) => { const q = sub(p, H(0, 0.022, 0.010)), y = q[1] / h - mix(0.002, 0.036, ss(0.03, -0.075, q[2] / h)); return Math.max(egg([0, 0, 0], [0.083 * h, 0.100 * h, 0.103 * h])(q), (Math.abs(y) - 0.022) * h); }]]]);
  const grows = (thick, back, front, from, to, shape) => (p) => { const q = [(p[0] - Hh[0]) / h, (p[1] - Hh[1]) / h, (p[2] - Hh[2]) / h], z = q[2] + 0.12 * Math.abs(q[0]) + 0.004 * noise(q[0] * 60, 3, q[1] * 60), over = q[1] - mix(back, front, ss(from, to, z)), n = thick * ss(-0.002, 0.030, over); return Math.max(shape(q) - n, -0.003 - over) * h; }, bald = egg([0, 0.022, 0.010], [0.0735, 0.089, 0.094]); // where it begins at the back and over the brow
  if (o.hair === 'long') pieces.push(['hair', 0.02, 0.004, [[B.head, grows(0.0125, -0.105, 0.066, 0.012, -0.066, (q) => smin(bald(q), egg([0, -0.030, 0.020], [0.0765, 0.075, 0.078])(q), 0.02))], [[B.head, 0.6, B.chest], rod(H(0, -0.05, 0.062), H(0, -0.165, 0.074), 0.066 * h, 0.050 * h, 0.62)]]]);
  else if (o.hair !== 'none') pieces.push(['hair', 0.006, 0.002, [[B.head, grows(0.0085, -0.062, 0.070, 0.036, -0.058, bald)]]]);
  return { name: o.name, tall: o.tall, J, pieces, face: [...Hh, h], fineCoat: !!c.hem, fine: Hh[1] - 0.135 * h };
}

function dog() { // a retriever, 58 cm at the shoulder, on the same bones: arms are its forelegs
  const J = BONES.map(() => [0, 0, 0]), set = (n, p) => { J[B[n]] = p; }, pieces = [], S = [['R', 1], ['L', -1]];
  set('pelvis', [0, 0.50, 0.26]); set('spine', [0, 0.50, 0.05]); set('chest', [0, 0.49, -0.13]); set('head', [0, 0.70, -0.36]);
  for (const [s, x] of S) { set(`arm${s}`, [x * 0.072, 0.42, -0.17]); set(`fore${s}`, [x * 0.078, 0.27, -0.13]); set(`hand${s}`, [x * 0.076, 0.075, -0.145]); set(`thigh${s}`, [x * 0.072, 0.45, 0.27]); set(`shin${s}`, [x * 0.082, 0.28, 0.21]); set(`foot${s}`, [x * 0.080, 0.15, 0.34]); set(`toe${s}`, [x * 0.080, 0.045, 0.315]); }
  const f = [[B.chest, egg([0, 0.455, -0.13], [0.108, 0.145, 0.165])], [B.spine, egg([0, 0.475, 0.06], [0.098, 0.115, 0.20])], [B.pelvis, egg([0, 0.475, 0.24], [0.092, 0.110, 0.130])], [[B.chest, 0.5, B.head], rod([0, 0.55, -0.23], [0, 0.69, -0.345], 0.088, 0.064)], [B.head, egg([0, 0.735, -0.385], [0.064, 0.060, 0.074])], [B.head, rod([0, 0.712, -0.435], [0, 0.700, -0.525], 0.034, 0.026)], [B.head, egg([0, 0.690, -0.47], [0.026, 0.018, 0.055])]];
  for (const [s, x] of S) f.push([B[`arm${s}`], rod([x * 0.066, 0.44, -0.18], [x * 0.076, 0.28, -0.13], 0.058, 0.036)], [B[`fore${s}`], rod([x * 0.076, 0.28, -0.13], [x * 0.076, 0.085, -0.145], 0.034, 0.024)], [B[`hand${s}`], egg([x * 0.076, 0.030, -0.168], [0.030, 0.028, 0.042])], [B[`thigh${s}`], rod([x * 0.062, 0.45, 0.26], [x * 0.080, 0.29, 0.215], 0.082, 0.046)], [B[`shin${s}`], rod([x * 0.080, 0.29, 0.215], [x * 0.080, 0.155, 0.335], 0.040, 0.024)], [B[`foot${s}`], rod([x * 0.080, 0.155, 0.337], [x * 0.080, 0.050, 0.316], 0.023, 0.021)], [B[`toe${s}`], egg([x * 0.080, 0.028, 0.293], [0.028, 0.027, 0.040])]);
  pieces.push(['fur', 0.055, 0.007, f]); pieces.push(['fur', 0.02, 0.006, [[B.pelvis, rod([0, 0.52, 0.345], [0, 0.47, 0.52], 0.034, 0.030)], [B.pelvis, rod([0, 0.47, 0.52], [0, 0.49, 0.66], 0.034, 0.012)]]]);
  pieces.push(['fur', 0.012, 0.003, S.flatMap(([, x]) => [[B.head, rod([x * 0.052, 0.772, -0.372], [x * 0.076, 0.705, -0.385], 0.018, 0.026, 0.7)]])]); pieces.push(['dark', 0.004, 0, [[B.head, egg([0, 0.712, -0.545], [0.016, 0.013, 0.012])]]]); pieces.push(['eye', 0.001, 0, S.map(([, x]) => [B.head, egg([x * 0.034, 0.748, -0.437], [0.010, 0.010, 0.009])])]);
  pieces.push(['strap', 0.004, 0, [[[B.chest, 0.5, B.head], (p) => { const a = unit([0, 0.14, -0.115]), q = sub(p, [0, 0.625, -0.292]), t = dot(q, a), r = Math.hypot(...sub(q, a.map((v) => v * t))); return Math.max(Math.abs(r - 0.079) - 0.004, Math.abs(t) - 0.013); }]]]);
  return { name: 'dog', tall: 0.8, J, pieces, fine: 0.60 };
}

const HIS = { jaw: 1.07, brow: 1.28, nose: 1.10, chin: 1.18 }, HER = { jaw: 0.95, brow: 0.66, nose: 0.80, chin: 0.90 };
export const FIGURES = {
  man: () => figure({ name: 'man', tall: 1.79, broad: 1.04, girth: 1.04, coat: { thick: 0.024, folds: 0.012, collar: 0.070, hood: true, ends: 0.11 }, legs: { wide: 1.0, hem: 0.060, folds: 0.010 }, shoes: 0.09, gloves: true, hat: 'knit', face: HIS }),
  woman: () => figure({ name: 'woman', tall: 1.67, broad: 0.92, hips: 1.02, girth: 0.95, coat: { thick: 0.024, folds: 0.009, collar: 0.068, hem: 0.40 }, legs: { wide: 0.80, hem: 0.040, folds: 0.004 }, shoes: 0.24, gloves: true, scarf: true, hat: 'knit', hair: 'long', face: HER }),
  child: () => figure({ name: 'child', tall: 1.24, broad: 0.96, girth: 1.12, head: 1.0, coat: { thick: 0.038, folds: 0.012, collar: 0.080, hood: true, ends: 0.09 }, legs: { wide: 1.12, hem: 0.070, folds: 0.012 }, shoes: 0.10, gloves: true, hat: 'knit', bob: true, pack: true, face: { jaw: 1.06, brow: 0.6, nose: 0.92, chin: 0.95, young: 1 } }),
  runner: () => figure({ name: 'runner', tall: 1.75, broad: 1.0, girth: 0.94, coat: { thick: 0.010, folds: 0.005, collar: 0.060, ends: 0.03 }, legs: { wide: 0.84, hem: 0.036, folds: 0.003 }, shoes: 0, gloves: true, hat: 'band', face: HIS }),
  summer: () => figure({ name: 'summer', tall: 1.78, broad: 1.03, girth: 1.03, belly: 1.05, coat: { part: 'shirt', thick: 0.020, folds: 0.009, sleeve: 'short', neck: -0.062, collar: 0.060, ends: 0.085 }, legs: { wide: 1.02, hem: 0.050, short: 0.07 }, shoes: 0, hat: 'cap', face: HIS }),
  summerher: () => figure({ name: 'summerher', tall: 1.66, broad: 0.90, hips: 1.03, girth: 0.92, coat: { part: 'shirt', thick: 0.013, folds: 0.006, sleeve: 'short', neck: -0.066, collar: 0.056, ends: 0.06 }, legs: { wide: 0.86, hem: 0.044, folds: 0.005 }, shoes: 0, hair: 'long', face: HER }),
  dog,
};

// ---- the skin --------------------------------------------------------------------------------------------------------------------------------------
const WORN = new Set(['hat', 'scarf', 'strap']); // not everybody has them on (people.js ppWorn): what they hide stays
function lay(fig, coarse) {
  const { pieces, J } = fig, corners = [], tris = [];
  for (const [i, [part, flow, folds, shapes, after]] of pieces.entries()) {
    const f = (p) => { let d = 9; for (const [, s] of shapes) d = d > 8 ? s(p) : smin(d, s(p), flow); return after ? after(d, p) : d; }, small = part === 'eye' || part === 'lips' || (part === 'hair' && shapes.length === 2 && flow < 0.004) || part === 'dark', hand = part === 'gloves' || (part === 'skin' && shapes.length === 16), head = !small && !hand && shapes.every(([b]) => b === B.head || (Array.isArray(b) && b.includes(B.head)));
    const h = small ? 0.0036 : hand ? 0.0095 : head ? (part === 'skin' ? 0.0058 : 0.0100) : part === 'shoes' ? 0.014 : fig.fineCoat && part === 'coat' && flow > 0.04 * 0.9 ? 0.0165 : coarse;
    const fold = (p) => { if (!folds) return 0; let near = 1; for (const e of [B.foreR, B.foreL, B.shinR, B.shinL, B.armR, B.armL, B.spine]) near = Math.min(near, ss(0.03, 0.20, Math.hypot(...sub(p, J[e])))); const a = noise(p[0] * 7 + i * 7, p[1] * 13 + 2 * p[0], p[2] * 7), b = noise(p[0] * 12, p[1] * 15 + 5 * p[2], p[2] * 12 + i); return folds * ((0.7 * a + 0.35 * b) * (1.3 - 0.75 * near)); }, g = (p) => f(p) - fold(p);
    // the box it lies in
    const lo = [9, 9, 9], hi = [-9, -9, -9], step = 0.05; for (let x = -0.5; x <= 0.5; x += step) for (let y = -0.05; y <= 1.95; y += step) for (let z = -0.75; z <= 0.8; z += step) if (f([x, y, z]) < step) [x, y, z].forEach((v, a) => { lo[a] = Math.min(lo[a], v - step); hi[a] = Math.max(hi[a], v + step); });
    if (small || hi[0] < lo[0]) { for (let a = 0; a < 3; a++) { lo[a] = 9; hi[a] = -9; } for (const [b] of shapes) { const c = J[Array.isArray(b) ? b[0] : b]; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], c[a] - 0.22); hi[a] = Math.max(hi[a], c[a] + 0.32); } } }
    const n = lo.map((v, a) => Math.ceil((hi[a] - v) / h) + 2), at = (x, y, z) => x + n[0] * (y + n[1] * z), D = new Float32Array(n[0] * n[1] * n[2]).fill(9);
    for (let z = 0; z < n[2]; z += 4) for (let y = 0; y < n[1]; y += 4) for (let x = 0; x < n[0]; x += 4) { const mid = f([lo[0] + (x + 1.5) * h, lo[1] + (y + 1.5) * h, lo[2] + (z + 1.5) * h]); if (Math.abs(mid) > 7 * h + 0.03) { for (let c = z; c < Math.min(z + 4, n[2]); c++) for (let b = y; b < Math.min(y + 4, n[1]); b++) for (let a = x; a < Math.min(x + 4, n[0]); a++) D[at(a, b, c)] = mid; continue; } for (let c = z; c < Math.min(z + 4, n[2]); c++) for (let b = y; b < Math.min(y + 4, n[1]); b++) for (let a = x; a < Math.min(x + 4, n[0]); a++) D[at(a, b, c)] = g([lo[0] + a * h, lo[1] + b * h, lo[2] + c * h]); }
    const slope = (p, e = 0.0025) => unit([g([p[0] + e, p[1], p[2]]) - g([p[0] - e, p[1], p[2]]), g([p[0], p[1] + e, p[2]]) - g([p[0], p[1] - e, p[2]]), g([p[0], p[1], p[2] + e]) - g([p[0], p[1], p[2] - e])]);
    const id = new Int32Array(D.length).fill(-1), EDGE = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
    for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
      const v = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => D[at(x + (q & 1), y + (q >> 1 & 1), z + (q >> 2))]), m = v.reduce((s, d, q) => s | (d < 0 ? 1 << q : 0), 0); if (m === 0 || m === 255) continue;
      let c = [0, 0, 0], k = 0; for (const [a, b] of EDGE) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); c = add(c, [(a & 1) + ((b & 1) - (a & 1)) * t, (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t, (a >> 2) + ((b >> 2) - (a >> 2)) * t]); k++; }
      let p = [lo[0] + (x + c[0] / k) * h, lo[1] + (y + c[1] / k) * h, lo[2] + (z + c[2] / k) * h]; for (let q = 0; q < 2; q++) { const s = slope(p), d = g(p); if (Math.abs(d) < 1.5 * h) p = add(p, s, -d); }
      // whose bones: the shapes that are nearest here
      const w = new Map(); let best = 9; for (const [, s] of shapes) best = Math.min(best, s(p)); for (const [b, s] of shapes) { const e = Math.exp(-(s(p) - best) / 0.022); if (Array.isArray(b)) { w.set(b[0], (w.get(b[0]) ?? 0) + e * b[1]); w.set(b[2], (w.get(b[2]) ?? 0) + e * (1 - b[1])); } else w.set(b, (w.get(b) ?? 0) + e); }
      const two = [...w].sort((a, b) => b[1] - a[1]).slice(0, 2), all = two.reduce((s, q) => s + q[1], 0); id[at(x, y, z)] = corners.length; corners.push({ p, n: slope(p), b: [two[0][0], (two[1] ?? two[0])[0]], w: two[0][1] / all, part: P[part] });
    }
    const quad = (a, b, c, d, flip) => { if (Math.min(a, b, c, d) < 0) return; if (flip) tris.push([a, c, b], [a, d, c]); else tris.push([a, b, c], [a, c, d]); };
    for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) { const s = D[at(x, y, z)] < 0; if (s !== D[at(x + 1, y, z)] < 0) quad(id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)], !s); if (s !== D[at(x, y + 1, z)] < 0) quad(id[at(x - 1, y, z - 1)], id[at(x - 1, y, z)], id[at(x, y, z)], id[at(x, y, z - 1)], !s); if (s !== D[at(x, y, z + 1)] < 0) quad(id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)], !s); }
  }
  // What nobody sees goes: the corners that lie deep in another piece that is always there. And how open the rest is: a few looks along the normal into the whole figure.
  const whole = (p, bare) => { let d = 9; for (const [part, flow, , shapes, after] of pieces) { if (bare && WORN.has(part)) continue; let e = 9; for (const [, s] of shapes) e = e > 8 ? s(p) : smin(e, s(p), flow); d = Math.min(d, after ? after(e, p) : e); } return d; };
  const deep = corners.map((c) => whole(add(c.p, c.n, 0.004), true) < -0.012), keep = tris.filter((t) => !t.every((i) => deep[i])), used = new Map(), out = []; const index = []; for (const t of keep) for (const i of t) { let j = used.get(i); if (j === undefined) { j = out.length; used.set(i, j); out.push(corners[i]); } index.push(j); }
  for (const c of out) { let o = 0, s = 0; for (const [e, k] of [[0.012, 1], [0.03, 0.8], [0.07, 0.6], [0.15, 0.45]]) { o += k * clamp((e - whole(add(c.p, c.n, e))) / e, 0, 1); s += k; } c.s = clamp(1 - 0.92 * (o / s), 0.06, 1) * (0.72 + 0.28 * ss(-0.9, 0.3, c.n[1])); }
  return { ...fig, corners: out, index };
}

// ---- how they move --------------------------------------------------------------------------------------------------------------------------------------
const wave = (pts) => (t) => { const x = ((t % 1) + 1) % 1, n = pts.length; let i = 0; while (i < n - 1 && pts[i + 1][0] <= x) i++; const at = (k) => { const w = Math.floor(k / n), q = pts[((k % n) + n) % n]; return [q[0] + w, q[1]]; }, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), h = c[0] - b[0], u = (x - b[0]) / h, m0 = ((c[1] - a[1]) / (c[0] - a[0])) * h, m1 = ((d[1] - b[1]) / (d[0] - b[0])) * h; return b[1] * (2 * u ** 3 - 3 * u * u + 1) + m0 * (u ** 3 - 2 * u * u + u) + c[1] * (3 * u * u - 2 * u ** 3) + m1 * (u ** 3 - u * u); };
const GAIT = { // degrees by the share of a cycle from one touch of a heel to the next: gait laboratories' means
  walk: { hip: wave([[0, 27], [0.12, 22], [0.3, 5], [0.5, -11], [0.6, -5], [0.75, 22], [0.87, 31]]), knee: wave([[0, 5], [0.13, 17], [0.3, 8], [0.42, 5], [0.52, 14], [0.63, 40], [0.73, 60], [0.86, 30], [0.95, 4]]), ankle: wave([[0, 0], [0.07, -6], [0.22, 4], [0.45, 10], [0.55, 1], [0.63, -17], [0.76, -4], [0.88, 1]]), toe: wave([[0, 8], [0.08, 0], [0.4, 0], [0.55, 26], [0.64, 12], [0.75, 4]]), bob: 0, arm: 21, elbow: [16, 9], yaw: 5, roll: 2.6, lean: 2, chest: 7, sec: 1.08 },
  jog: { hip: wave([[0, 34], [0.12, 27], [0.25, 6], [0.38, -9], [0.5, 2], [0.7, 40], [0.86, 44]]), knee: wave([[0, 17], [0.14, 40], [0.3, 24], [0.38, 20], [0.52, 62], [0.66, 92], [0.82, 56], [0.94, 18]]), ankle: wave([[0, 4], [0.14, 21], [0.3, 6], [0.4, -20], [0.55, -10], [0.75, 4], [0.9, 5]]), toe: wave([[0, 4], [0.1, 0], [0.24, 4], [0.36, 26], [0.46, 6], [0.8, 4]]), bob: 0.055, arm: 32, elbow: [82, 14], yaw: 8, roll: 4, lean: 8, chest: 12, sec: 0.74 },
  stand: { hip: () => 1, knee: () => 3, ankle: () => 2, toe: () => 0, bob: 0, arm: 0, elbow: [14, 0], yaw: 0, roll: 0, lean: 0, chest: 0, sec: 6 },
};
const D2 = Math.PI / 180, qMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], qAx = (x, y, z, deg) => { const s = Math.sin((deg * D2) / 2); return [x * s, y * s, z * s, Math.cos((deg * D2) / 2)]; }, turn = (q, v) => { const t = cross([q[0], q[1], q[2]], v).map((e) => 2 * e); return add(add(v, t, q[3]), cross([q[0], q[1], q[2]], t)); }, E = (x = 0, y = 0, z = 0) => qMul(qMul(qAx(0, 1, 0, y), qAx(0, 0, 1, z)), qAx(1, 0, 0, x));
/** One frame: a turn for each bone against the figure at rest, and where its joint is. x turns forward: what hangs goes to -z. */
function pose(J, local, root) { const q = [], p = []; BONES.forEach((_, i) => { const a = PARENT[i], l = local[i] ?? [0, 0, 0, 1]; if (a < 0) { q[i] = l; p[i] = add(J[i], root); } else { q[i] = qMul(q[a], l); p[i] = add(p[a], turn(q[a], sub(J[i], J[a]))); } }); return { q, p }; }
function clip(J, kind, frames, hold) {
  const g = GAIT[kind], out = [], soles = [[14, [0, -0.085, 0.075]], [14, [0, -0.085, -0.03]], [16, [0, -0.022, 0]], [16, [0, -0.022, -0.075]], [15, [0, -0.085, 0.075]], [15, [0, -0.085, -0.03]], [17, [0, -0.022, 0]], [17, [0, -0.022, -0.075]]], k = J[0][1] / 0.95;
  for (let f = 0; f < frames; f++) {
    const t = f / frames, c = Math.cos(2 * Math.PI * t), s = Math.sin(2 * Math.PI * t), L = {}, still = kind === 'stand', breathes = still ? Math.sin(2 * Math.PI * t * 2) : 0;
    L[B.pelvis] = E(-g.lean * 0.4, g.yaw * c, -g.roll * s + (still ? 1.6 * s : 0)); L[B.spine] = E(-g.lean * 0.6 + 0.8 * breathes, -0.5 * g.chest * c, 0.6 * g.roll * s - (still ? 1 * s : 0)); L[B.chest] = E(-0.6 * breathes, -0.6 * g.chest * c, 0.4 * g.roll * s); L[B.head] = E(g.lean * 0.8, 0.45 * g.yaw * c, still ? -0.6 * s : 0);
    for (const [side, x, sh] of [['R', 1, 0], ['L', -1, 0.5]]) {
      const u = t + sh, cc = Math.cos(2 * Math.PI * u); const leg = E(g.hip(u), still ? -x * 7 : -x * 3, still ? x * 2 : -x * 1.2), off = qAx(0, 0, 1, -x * WIDE), down = qAx(0, 0, 1, -x * OUT), fa = [Math.cos(OUT * rad), x * Math.sin(OUT * rad), 0], hang = (q) => qMul(q, down), bend = (deg, y = 0) => qMul(qAx(-fa[1], fa[0], 0, y), qAx(...fa, deg)); L[B[`thigh${side}`]] = qMul(leg, off); L[B[`shin${side}`]] = E(-g.knee(u)); L[B[`foot${side}`]] = qMul(E(g.ankle(u)), qAx(0, 0, 1, x * WIDE * 0.9)); L[B[`toe${side}`]] = E(g.toe(u));
      if (hold === 'pockets') { L[B[`arm${side}`]] = hang(E(-20 - 3 * cc, 0, x * 15)); L[B[`fore${side}`]] = bend(58, x * 42); L[B[`hand${side}`]] = bend(-10); }
      else if (hold === 'leash' && side === 'R') { L[B.armR] = hang(E(14 + 4 * cc, 0, 7)); L[B.foreR] = bend(40 + 3 * cc); L[B.handR] = bend(6); }
      else { L[B[`arm${side}`]] = hang(E(-(g.arm * cc) + (kind === 'jog' ? -10 : 0) + (still ? 2 : 0), 0, x * (kind === 'jog' ? 10 : 7))); L[B[`fore${side}`]] = bend(g.elbow[0] - g.elbow[1] * cc, x * (kind === 'jog' ? 28 : 8)); L[B[`hand${side}`]] = bend(6); }
    }
    const sway = still ? 0.012 * s : 0.017 * s * (kind === 'jog' ? 0.5 : 1); let q = pose(J, L, [sway * k, 0, 0]); const low = Math.min(...soles.map(([b, o]) => add(q.p[b], turn(q.q[b], o.map((v) => v * k)))[1])); q = pose(J, L, [sway * k, -low + g.bob * k * Math.max(0, Math.sin(2 * Math.PI * (2 * t - 0.36))) ** 1.5, 0]); out.push(q);
  }
  // How far he comes in a cycle: as far as the foot that stands goes back under him.
  let way = 0; if (kind !== 'stand') for (let f = 0; f < frames; f++) { const a = out[f], b = out[(f + 1) % frames], foot = [16, 17].map((i) => [a.p[i][1], b.p[i][2] - a.p[i][2]]).sort((x, y) => x[0] - y[0])[0]; way += Math.max(0, foot[1]); }
  return { frames: out, sec: g.sec * Math.sqrt(k), way };
}
function dogClip(J, frames, still) {
  const out = []; let way = 0;
  for (let f = 0; f < frames; f++) {
    const t = f / frames, L = {}, s2 = Math.sin(4 * Math.PI * t), s = Math.sin(2 * Math.PI * t); L[B.pelvis] = E(0, still ? 0 : 3 * s, still ? 0 : 1.5 * s); L[B.spine] = E(0, still ? 0 : -3 * s, 0); L[B.chest] = E(0, still ? 0 : -2.5 * s, 0); L[B.head] = E(still ? 6 * Math.sin(2 * Math.PI * t) : -4 + 3 * s2, still ? 14 * s : 3 * s, 0);
    for (const [side, fore, hind] of [['R', 0.25, 0], ['L', 0.75, 0.5]]) {
      const w = (u) => { const x = (((t + u) % 1) + 1) % 1, st = 0.62; return still ? [0, 0] : x < st ? [mix(33, -33, x / st), 0] : [mix(-33, 33, ss(0, 1, (x - st) / (1 - st))), Math.sin((Math.PI * (x - st)) / (1 - st))]; }, [a, la] = w(fore), [h, lh] = w(hind);
      L[B[`arm${side}`]] = E(a * 0.75 - 14 * la); L[B[`fore${side}`]] = E(a * 0.25 + 52 * la * 1); L[B[`hand${side}`]] = E(-60 * la * -1 * 0.6); L[B[`thigh${side}`]] = E(h * 0.72 + 12 * lh); L[B[`shin${side}`]] = E(h * 0.1 - 40 * lh); L[B[`foot${side}`]] = E(h * 0.18 + 34 * lh); L[B[`toe${side}`]] = E(-24 * lh);
    }
    let q = pose(J, L, [0, 0, 0]); const low = Math.min(...[8, 9, 16, 17].map((b) => add(q.p[b], turn(q.q[b], b < 10 ? [0, -0.072, 0] : [0, -0.044, 0]))[1])); q = pose(J, L, [0, -low, 0]); out.push(q);
  }
  if (!still) for (let f = 0; f < frames; f++) { const a = out[f], b = out[(f + 1) % frames]; const [, v] = [8, 9, 16, 17].map((i) => [a.p[i][1] - (i < 10 ? 0.075 : 0.045), b.p[i][2] - a.p[i][2]]).filter(([, d]) => d > 0).sort((x, y) => x[0] - y[0])[0] ?? [0, 0]; way += v; }
  return { frames: out, sec: still ? 5 : 0.86, way };
}

export function make(name) { const fig = lay(FIGURES[name](), name === 'dog' ? 0.0155 : name === 'child' ? 0.019 : 0.0215), clips = {}; if (name === 'dog') { clips.walk = dogClip(fig.J, 24, false); clips.stand = dogClip(fig.J, 24, true); } else { clips.walk = clip(fig.J, 'walk', 24); clips.stand = clip(fig.J, 'stand', 24); if (name === 'runner' || name === 'summer') clips.jog = clip(fig.J, 'jog', 24); if (name === 'man' || name === 'woman') clips.leash = clip(fig.J, 'walk', 24, 'leash'); if (name === 'man') clips.pockets = clip(fig.J, 'walk', 24, 'pockets'); } return { ...fig, clips }; }

function pack(all) {
  const figures = [], corners = [], index = [], rows = [];
  for (const f of all) {
    const first = corners.length / 10, from = index.length, tops = f.corners.reduce((h, c) => Math.max(h, c.p[1]), 0);
    for (const c of f.corners) { const s = Math.abs(c.n[0]) + Math.abs(c.n[1]) + Math.abs(c.n[2]); let x = c.n[0] / s, y = c.n[2] / s; if (c.n[1] < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; corners.push(Math.round(c.p[0] * 1e4), Math.round((c.p[1] - 1) * 1e4), Math.round(c.p[2] * 1e4), Math.round(x * 32000), Math.round(y * 32000), c.b[0], c.b[1], Math.round(c.w * 32000), c.part * 256 + Math.round(clamp(c.s, 0, 1) * 255), 0); }
    for (const i of f.index) index.push(i); if (f.corners.length > 65535) throw Error('too many corners');
    const clips = {}; for (const [n, c] of Object.entries(f.clips)) { clips[n] = { row: rows.length / (BONES.length * 8), frames: c.frames.length, sec: +c.sec.toFixed(3), way: +c.way.toFixed(3) }; for (const q of c.frames) BONES.forEach((_, b) => { const r = q.q[b], o = sub(q.p[b], turn(r, f.J[b])); rows.push(...r.map((v) => Math.round(v * 32000)), ...o.map((v) => Math.round(v * 1e4)), 0); }); } // a corner: turn(q, p) + o
    figures.push({ name: f.name, corner: first, corners: f.corners.length, first: from, count: index.length - from, tall: +tops.toFixed(3), clips, hand: f.J[B.handR].map((v) => +v.toFixed(4)), head: f.J[B.head].map((v) => +v.toFixed(4)), face: (f.face ?? [0, 9, 0, 1]).map((v) => +v.toFixed(4)) }); // face: the middle of the head at rest and how large it is, for what is painted on it
  }
  const head = Buffer.from(JSON.stringify({ parts: PARTS, bones: BONES.length, corners: corners.length / 10, index: index.length, rows: rows.length / 8, figures })), pad = (4 - (head.length % 4)) % 4, size = Buffer.alloc(4); size.writeUInt32LE(head.length + pad);
  return Buffer.concat([size, head, Buffer.alloc(pad, 32), Buffer.from(Int16Array.from(corners).buffer), Buffer.from(Int16Array.from(rows).buffer), Buffer.from(Uint16Array.from(index).buffer)]);
}

// ---- a picture, to look at -----------------------------------------------------------------------------------------------------------------------------------
const INK = { skin: [0.62, 0.40, 0.29], hair: [0.10, 0.06, 0.035], coat: [0.08, 0.13, 0.22], legs: [0.07, 0.09, 0.14], shoes: [0.09, 0.06, 0.04], gloves: [0.04, 0.04, 0.045], hat: [0.35, 0.06, 0.05], scarf: [0.55, 0.42, 0.25], shirt: [0.55, 0.55, 0.50], fur: [0.50, 0.33, 0.16], dark: [0.02, 0.02, 0.02], strap: [0.25, 0.05, 0.05], eye: [0.05, 0.04, 0.035], lips: [0.45, 0.20, 0.17] };
export function posed(f, clipName, t) { const c = f.clips[clipName], q = c.frames[Math.floor((((t % 1) + 1) % 1) * c.frames.length)], M = BONES.map((_, b) => ({ r: q.q[b], o: sub(q.p[b], turn(q.q[b], f.J[b])) })); return f.corners.map((v) => { const p = [0, 0, 0], n = [0, 0, 0]; [[v.b[0], v.w], [v.b[1], 1 - v.w]].forEach(([b, w]) => { const m = M[b], a = add(turn(m.r, v.p), m.o), d = turn(m.r, v.n); for (let i = 0; i < 3; i++) { p[i] += a[i] * w; n[i] += d[i] * w; } }); return { p, n: unit(n), part: v.part, s: v.s }; }); }
export function draw(list, { eye, at, fov = 30, w = 900, h = 700 }) {
  const f = unit(sub(at, eye)), r = unit(cross(f, [0, 1, 0])), u = cross(r, f), k = h / 2 / Math.tan((fov * Math.PI) / 360), Z = new Float32Array(w * h).fill(1e9), img = new Float32Array(w * h * 3), sun = unit([0.6, 0.45, -0.66]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = unit(add(add(f, r, (x - w / 2) / k), u, (h / 2 - y) / k)), o = (y * w + x) * 3, c = d[1] < 0 ? 0.22 : 0.55 + 0.2 * (1 - d[1]); img[o] = c; img[o + 1] = c; img[o + 2] = c * (d[1] < 0 ? 0.95 : 1.1); }
  for (const { corners, index, move = [0, 0], ink = {} } of list) {
    const V = corners.map((v) => { const e = sub([v.p[0] + move[0], v.p[1], v.p[2] + move[1]], eye), z = dot(e, f); return [w / 2 + (dot(e, r) / z) * k, h / 2 - (dot(e, u) / z) * k, z]; });
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]], A = V[a], Bb = V[b], C = V[c]; if (Math.min(A[2], Bb[2], C[2]) < 0.05) continue; const area = (Bb[0] - A[0]) * (C[1] - A[1]) - (Bb[1] - A[1]) * (C[0] - A[0]); if (area >= 0) continue; const x0 = Math.max(0, Math.floor(Math.min(A[0], Bb[0], C[0]))), x1 = Math.min(w - 1, Math.ceil(Math.max(A[0], Bb[0], C[0]))), y0 = Math.max(0, Math.floor(Math.min(A[1], Bb[1], C[1]))), y1 = Math.min(h - 1, Math.ceil(Math.max(A[1], Bb[1], C[1])));
      const col = ink[PARTS[corners[a].part]] ?? INK[PARTS[corners[a].part]];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const q = x + 0.5, s = y + 0.5, wa = ((Bb[0] - q) * (C[1] - s) - (Bb[1] - s) * (C[0] - q)) / area, wb = ((C[0] - q) * (A[1] - s) - (C[1] - s) * (A[0] - q)) / area, wc = 1 - wa - wb; if (wa < 0 || wb < 0 || wc < 0) continue; const z = 1 / (wa / A[2] + wb / Bb[2] + wc / C[2]), o = y * w + x; if (z >= Z[o]) continue; Z[o] = z; const n = unit([0, 1, 2].map((j) => wa * corners[a].n[j] + wb * corners[b].n[j] + wc * corners[c].n[j])), sky = wa * corners[a].s + wb * corners[b].s + wc * corners[c].s, l = 0.75 * sky * (0.62 + 0.38 * n[1]) + 1.7 * clamp(dot(n, sun), 0, 1) * ss(0.15, 0.5, sky); for (let j = 0; j < 3; j++) img[o * 3 + j] = col[j] * l * [1, 0.99, 0.97][j]; }
    }
  }
  return { data: Uint8Array.from(img, (v) => Math.round(255 * clamp(v, 0, 1) ** (1 / 2.2))), w, h };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const only = process.argv[3]?.split(','), names = only ?? Object.keys(FIGURES), all = []; for (const n of names) { const t0 = Date.now(), f = make(n); all.push(f); console.log(n.padEnd(10), f.corners.length, 'corners', f.index.length / 3, 'triangles', Object.entries(f.clips).map(([c, q]) => `${c} ${q.way.toFixed(2)} m in ${q.sec.toFixed(2)} s`).join(', '), Date.now() - t0, 'ms'); }
  if (process.argv[2]) {
    const { default: sharp } = await import('sharp'), cells = [], w = 1500, h = 620, views = [[[-1.9, 1.5, -4.6], 0, 0], [[4.7, 1.45, -0.5], 0.3, 1], [[0.9, 1.6, -1.75], 0.6, 2]]; let y = 0;
    for (const [eye, t, v] of views) { const list = v === 2 ? all.slice(0, 1).concat(all.slice(1, 3)) : all, gap = v === 2 ? 0.62 : 0.95, sc = list.map((f, i) => ({ corners: posed(f, f.name === 'runner' ? 'jog' : v === 2 ? 'stand' : 'walk', t + i * 0.13), index: f.index, move: v === 1 ? [0, (i - (list.length - 1) / 2) * 1.15] : [(i - (list.length - 1) / 2) * gap, 0] })), p = draw(sc, { eye: v === 1 ? [7.4, 1.45, 0] : v === 0 ? [0, 1.5, -6.6] : [0, 1.55, -2.1], at: v === 1 ? [0, 0.88, 0] : v === 0 ? [0, 0.88, 0] : [0, 1.36, 0], fov: v === 2 ? 26 : 24, w: w * 2, h: h * 2 }); cells.push({ input: await sharp(Buffer.from(p.data), { raw: { width: p.w, height: p.h, channels: 3 } }).resize({ width: w }).png().toBuffer(), left: 0, top: y }); y += h + 4; }
    await sharp({ create: { width: w, height: y, channels: 3, background: '#111' } }).composite(cells).jpeg({ quality: 88 }).toFile(process.argv[2]); console.log(process.argv[2]);
  }
  if (!only || process.argv[4]) { const out = path.resolve(process.argv[4] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../../public/finish/foot/world/people.bin')), b = pack(all); fs.writeFileSync(out, b); console.log(out, (b.length / 1024).toFixed(0), 'KB'); }
}
