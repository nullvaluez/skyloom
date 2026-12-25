import { RAD, add } from './kit.mjs';

/** Parts of domes and porticos. Round things stand about [0, 0] of the current frame; far levels leave the small parts out. */
const seen = (k, near, mid, far) => [near, mid, far][k.lod];

/** A round wall or moulding: [radius, y] from the foot up. */
export const turned = (k, surface, profile, { sides = 48, hard = true } = {}) => k.use(surface).lathe(profile, { sides: seen(k, sides, Math.ceil(sides * 0.4), Math.max(8, Math.ceil(sides * 0.22))), hard });
/** A cornice that stands `out` from radius r, `h` high, its top at y + h. */
export const cornice = (k, surface, r, y, h, out, sides = 48) => turned(k, surface, k.lod > 1 ? [[r + out, y], [r + out, y + h], [r - 0.6, y + h]] : [[r - 0.1, y], [r + out * 0.4, y + h * 0.3], [r + out, y + h * 0.6], [r + out, y + h], [r - 0.6, y + h]], { sides });
/** One column from y0 to y1, d thick. */
export function column(k, surface, x, z, y0, y1, d) {
  const s = seen(k, 10, 5, 4), profile = k.lod ? [[d * 0.5, y0], [d * 0.45, y1]] : [[d * 0.66, y0], [d * 0.66, y0 + d * 0.3], [d * 0.5, y0 + d * 0.45], [d * 0.49, y0 + (y1 - y0) * 0.35], [d * 0.42, y1 - d * 1.05], [d * 0.62, y1 - d * 0.25], [d * 0.66, y1]];
  k.use(surface).lathe(profile, { sides: s, cx: x, cz: z, hard: false });
}
/** n columns in a circle; `pairs`: metres between the two of a pair. */
export function ring(k, surface, n, r, y0, y1, d, { pairs = 0, turn = 0.5 } = {}) {
  if (k.lod > 1) return;
  for (let i = 0; i < n; i++) for (const s of pairs ? [-0.5, 0.5] : [0]) { const a = ((i + turn) / n) * 2 * Math.PI + (s * pairs) / r; column(k, surface, r * Math.sin(a), r * Math.cos(a), y0, y1, d); }
}
/** n openings round a drum: dark panes that stand 5 cm before the wall, with a frame near by. round: an arched head. */
export function windows(k, n, r, y0, w, h, { turn = 0, frame, glass = { sheet: 'lampglass', tint: '#24282c' }, arched = true } = {}) {
  if (k.lod > 1) return;
  for (let i = 0; i < n; i++) k.at([0, 0, 0], ((i + turn) / n) * 360, () => {
    const z = r * Math.cos(Math.asin(Math.min(0.9, w / 2 / r))) + 0.06, m = k.lod ? 3 : 7, head = arched ? Array.from({ length: m + 1 }, (_, j) => [(w / 2) * Math.cos((j * Math.PI) / m), y0 + h - w / 2 + (w / 2) * Math.sin((j * Math.PI) / m), z]) : [[w / 2, y0 + h, z], [-w / 2, y0 + h, z]];
    k.use(glass).face([[-w / 2, y0, z], [w / 2, y0, z], ...head]);
    if (frame && !k.lod) { k.use(frame); for (const s of [-1, 1]) k.box(0.35, h, 0.5, [s * (w / 2 + 0.17), y0, z]); k.box(w + 1.3, 0.4, 0.8, [0, y0 + h + 0.1, z], { bottom: true }); k.box(w + 0.9, 0.3, 0.6, [0, y0 - 0.3, z], { bottom: true }); }
  });
}
/** A dome along [radius, y] points, with n ribs standing out from it. */
export function dome(k, surface, profile, { sides = 48, ribs = 0, rib = surface, wide = 0.5, proud = 0.25 } = {}) {
  turned(k, surface, profile, { sides, hard: false });
  if (!ribs || k.lod > 1) return;
  k.use(rib);
  for (let i = 0; i < ribs; i++) { const a = ((i + 0.5) / ribs) * 2 * Math.PI, at = ([r, y], o) => [(r + o) * Math.sin(a), y, (r + o) * Math.cos(a)], pts = profile.filter((_, j) => !k.lod || j % 2 === 0 || j === profile.length - 1); for (let j = 0; j + 1 < pts.length; j++) { const f = (p) => wide * Math.max(0.45, p[0] / profile[0][0]); k.beam(at(pts[j], proud * 0.4), at(pts[j + 1], proud * 0.4), (f(pts[j]) + f(pts[j + 1])) / 2, proud * 2, { up: [Math.sin(a), 0, Math.cos(a)], sides: 'tlr' }); } }
}
/** The points of an arc: from radius r0 at y0 to r1 at y1, bulging like a quarter of an ellipse. */
export const quarter = (r0, y0, r1, y1, n = 9, power = 1) => Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * 90 * RAD; return [r1 + (r0 - r1) * Math.cos(t) ** power, y0 + (y1 - y0) * Math.sin(t)]; });
/** A portico of n columns on the +z side: its floor at y0, columns h high, d thick, `deep` before the wall at z = 0, with a pediment `rise` high. */
export function portico(k, stone, { n, w, y0, h, d, deep, rise = w * 0.17, roof = stone, beam = d * 1.6 }) {
  const y1 = y0 + h, top = y1 + beam; if (k.lod < 2) for (let i = 0; i < n; i++) column(k, stone, -w / 2 + d * 0.7 + ((w - d * 1.4) * i) / (n - 1), deep - d * 0.7, y0, y1, d);
  k.use(stone); if (k.lod > 1) k.box(w, h, deep * 0.6, [0, y0, deep * 0.3], { top: false });
  k.box(w, beam, deep, [0, y1, deep / 2], { bottom: true });
  k.box(w + d, d * 0.45, deep + d * 0.6, [0, top, deep / 2 + d * 0.15], { bottom: true });
  const e = top + d * 0.45, z = deep + d * 0.1; k.face([[-w / 2, e, z - 0.5], [w / 2, e, z - 0.5], [0, e + rise, z - 0.5]]);
  for (const s of [-1, 1]) { const a = [s * (w / 2 + d * 0.5), e, 0], b = [0, e + rise + d * 0.45, 0], f = [a, add(a, [0, 0, z + d * 0.3]), add(b, [0, 0, z + d * 0.3]), b]; k.use(roof).face(s > 0 ? f.slice().reverse() : f, null); if (k.lod < 2) k.use(stone).beam(add(a, [0, -d * 0.1, z]), add(b, [0, -d * 0.35, z]), d * 0.7, d * 0.45); }
}
