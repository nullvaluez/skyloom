import { circle, rect } from '../kit.mjs';
import { pointed, range } from '../span.mjs';

/**
 * Elizabeth Tower, Pugin and Barry 1859, "Big Ben": 316 ft (96.3 m), 40 ft (12.2 m) square; four dials of opal glass, 23 ft (6.9 m) across,
 * their middle 180 ft (54.9 m) over the ground, numerals 2 ft high; since 2022 hands and numerals Prussian blue and gold again
 * (Wikipedia, parliament.uk). Width of its stages: the map's building parts. The hands are landmarks of their own that show the time (sites.js `hand`).
 */
const HONEY = '#cdb68b', LIT = [0.62, 4, 58], STONE = { sheet: 'limestone', tint: HONEY, lit: LIT }, IRON = { sheet: 'metal', tint: '#55565a', lit: 0.12, crown: 0.1 }, DARK = { sheet: 'lampglass', tint: '#23272b' }, GOLD = { sheet: 'metal', tint: '#e0ab3b', metal: 1, rough: 0.9, lit: 0.35, crown: 0.5 }, BLUE = { sheet: 'plain', tint: '#18223f' };
export const DIAL = 54.9, OUT = 7.02;

/** Something for each of the four sides: its frame has x to the right, z out of the wall. */
const sides = (k, fn) => { for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => fn(s)); };
function dial(k) {
  const z = OUT - 0.32, near = k.lod === 0, n = near ? 36 : 16, disc = (r, y) => Array.from({ length: n }, (_, i) => [r * Math.sin((-i / n) * 2 * Math.PI), DIAL + r * Math.cos((i / n) * 2 * Math.PI), y]);
  k.use({ sheet: 'plain', tint: '#f3eedd', glow: 1.5, group: 1 }).face(disc(3.45, z)); if (k.lod > 1) return;
  const band = (surface, r0, r1, y) => { k.use(surface); for (let i = 0; i < n; i++) { const a = (-i / n) * 2 * Math.PI, b = (-(i + 1) / n) * 2 * Math.PI, p = (r, t) => [r * Math.sin(t), DIAL + r * Math.cos(t), y]; k.face([p(r0, a), p(r1, a), p(r1, b), p(r0, b)]); } };
  band(GOLD, 3.45, 3.85, z + 0.1); band(BLUE, 3.18, 3.28, z + 0.03); if (!near) return;
  band(BLUE, 2.28, 2.36, z + 0.03); band(BLUE, 1.12, 1.2, z + 0.03);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * Math.PI, at = (r, o) => [r * Math.sin(a) + o * Math.cos(a), DIAL + r * Math.cos(a) - o * Math.sin(a), z + 0.04], bar = (r0, r1, o, w) => k.face([at(r0, o - w), at(r0, o + w), at(r1, o + w), at(r1, o - w)]); k.use(BLUE); for (const o of i % 3 ? [-0.13, 0.13] : [-0.24, 0, 0.24]) bar(2.42, 3.08, o, 0.055); bar(0.35, 1.12, 0, 0.03); bar(1.2, 2.28, 0, 0.025); }
  for (let i = 0; i < 60; i++) { const a = (i / 60) * 2 * Math.PI, at = (r, o) => [r * Math.sin(a) + o * Math.cos(a), DIAL + r * Math.cos(a) - o * Math.sin(a), z + 0.04]; k.face([at(3.28, -0.03), at(3.28, 0.03), at(3.42, 0.03), at(3.42, -0.03)]); }
}
export default function build(k, site) {
  if (site.hand) return hands(k, site);
  const near = k.lod === 0, far = k.lod > 1, course = (w, y, h, out) => { const o = rect(w + out * 2, w + out * 2); k.walls(o, y, y + h); if (!far) k.cap(o, y + h).cap(o, y, { down: true }); };
  k.solid('shaft', () => {
    k.use(STONE).walls(rect(13.4, 13.4), -2, 3.6).cap(rect(13.4, 13.4), 3.6); k.walls(rect(12.0, 12.0), 3.6, 48); if (far) return;
    for (const y of range(9.2, 48, near ? 5.55 : 11)) course(12.0, y - 0.3, 0.55, 0.28);
    sides(k, () => {
      const z = 6.0; for (const x of near ? [-4.05, -2.05, 0, 2.05, 4.05] : [-2.05, 2.05]) k.use(STONE).box(0.42, 44.4, 0.34, [x, 3.6, z + 0.12]);
      if (near) for (const y of range(4.4, 42, 5.55)) for (const x of [-3.05, -1.02, 1.02, 3.05]) k.use(DARK).face(pointed(x, 0.62, y + 1.1, y + 3.9, { steps: 3 }).map(([u, v]) => [u, v, z + 0.05]));
    });
    for (const x of [-1, 1]) for (const z of [-1, 1]) { k.use(STONE).box(1.5, 46, 1.5, [x * 5.75, 1.5, z * 5.75]); }
  });
  k.solid('clock', () => {
    k.use(STONE).taper(rect(12.4, 12.4), 46.6, rect(13.4, 13.4), 48.6); k.walls(rect(13.34, 13.34), 48.6, 60.6); sides(k, () => dial(k)); k.use(GOLD); if (!far) { course(13.4, 60.4, 0.7, 0.45); course(13.4, 49.0, 0.5, 0.3); }
    if (near) sides(k, () => { // the gilded frame round a dial: a square with leaves in its corners
      const z = OUT - 0.3; k.use(GOLD); for (const [x, y, w, h] of [[0, DIAL + 4.05, 8.6, 0.3], [0, DIAL - 4.35, 8.6, 0.3], [-4.2, DIAL - 4.2, 0.3, 8.4], [4.2, DIAL - 4.2, 0.3, 8.4]]) k.box(w, h, 0.22, [x, y, z], { bottom: true });
      for (const a of [-1, 1]) for (const b of [-1, 1]) { const q = [[a * 4, DIAL + b * 3.98, z + 0.02], [a * 2.3, DIAL + b * 3.98, z + 0.02], [a * 4, DIAL + b * 2.3, z + 0.02]]; k.face(a * b > 0 ? q : [q[0], q[2], q[1]]); }
      k.use(STONE); for (const x of [-5.6, -4.95, 4.95, 5.6]) k.box(0.36, 11.2, 0.3, [x, 49, OUT - 0.25]);
    });
    if (!far) for (const x of [-1, 1]) for (const z of [-1, 1]) { k.use(STONE).box(1.5, 13, 1.5, [x * 6.5, 48.4, z * 6.5]); k.taper(rect(1.7, 1.7, 0, x * 6.5, z * 6.5), 61.4, rect(0.1, 0.1, 0, x * 6.5, z * 6.5), 68.5); }
  });
  // The belfry behind its arches, lit in a pale green, and the iron roofs with their gilded dormers and the lantern between them.
  k.solid('roof', () => {
    const W = 11.4; k.use({ sheet: 'plain', tint: '#e6f2cf', glow: 0.55, group: 1 }).walls(rect(W - 1.6, W - 1.6), 61.1, 66.4); k.use(STONE); if (far) k.walls(rect(W, W), 61, 66.6); else sides(k, () => { const n = near ? 7 : 4, w = W / n; k.plate([[-W / 2, 61], [W / 2, 61], [W / 2, 66.8], [-W / 2, 66.8]], Array.from({ length: n }, (_, i) => pointed(-W / 2 + (i + 0.5) * w, w * 0.6, 61.3, 65.9, { steps: near ? 4 : 2 })), 0.7, { origin: [0, 0, W / 2 - 0.35], back: false }); });
    k.use(GOLD); if (!far) course(W, 66.6, 0.6, 0.35); k.use(IRON).taper(rect(W + 0.2, W + 0.2), 67.0, rect(6.2, 6.2), 76.6);
    if (near) sides(k, () => { for (const [y, xs, s] of [[68.2, [-3.3, -1.1, 1.1, 3.3], 1], [71.6, [-1.9, 0, 1.9], 0.85]]) for (const x of xs) { const z = 5.8 - ((y - 67) / 9.6) * 2.7; k.use(GOLD).box(0.95 * s, 1.5 * s, 1.2, [x, y, z - 0.45]); k.taper(rect(1.15 * s, 1.3, 0, x, z - 0.4), y + 1.5 * s, rect(0.05, 0.6, 0, x, z - 0.9), y + 2.7 * s); k.use(DARK).face(pointed(x, 0.5 * s, y + 0.25, y + 1.35 * s, { steps: 2 }).map(([u, v]) => [u, v, z + 0.17])); } });
    k.use({ sheet: 'plain', tint: '#f4f7e4', glow: 0.8, group: 1 }).walls(rect(4.8, 4.8), 76.6, 81.4); k.use(GOLD); if (far) k.walls(rect(5.6, 5.6), 76.6, 81.6); else sides(k, () => { const n = 4, w = 6 / n; k.plate([[-3, 76.6], [3, 76.6], [3, 81.8], [-3, 81.8]], Array.from({ length: n }, (_, i) => pointed(-3 + (i + 0.5) * w, w * 0.62, 77.1, 81, { steps: near ? 4 : 2 })), 0.4, { origin: [0, 0, 2.8], back: false }); });
    if (!far) course(6, 81.7, 0.4, 0.3); k.use(IRON).taper(rect(6.6, 6.6), 82, rect(0.5, 0.5), 93.4); k.use(GOLD).lathe([[0.1, 93], [0.55, 93.7], [0.1, 94.3], [0.06, 96.3]], { sides: 6 }); if (near) k.box(0.9, 0.12, 0.12, [0, 95.4, 0]);
    if (near) sides(k, () => { for (const x of [-1.1, 1.1]) k.use(GOLD).box(0.5, 1.1, 0.6, [x, 84.2, 2.55]); });
  });
  if (!near) return;
  for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => { for (const x of [-4, 4]) k.lamp([x * 1.4, 2, 20], [x * 0.5, 40, 5], { angle: 26, power: 7 }); });
}
/** The hands of the four dials at twelve: `long` of the minute hand, else those of the hour. y counts from the middle of the dials. */
function hands(k, site) {
  const long = site.hand === 'minute', z = OUT + (long ? 0.12 : 0), R = long ? 4.2 - 0.95 : 2.7, w = long ? 0.17 : 0.3; k.use(BLUE);
  sides(k, () => { k.box(w * 2, R + 0.7, 0.07, [0, -0.7, z - 0.04], { bottom: true }); if (!long && !k.lod) k.use(BLUE).box(0.9, 0.5, 0.07, [0, 1.6, z - 0.04], { bottom: true }); });
}
