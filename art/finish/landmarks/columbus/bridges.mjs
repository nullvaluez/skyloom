import { add, rect } from '../kit.mjs';
import { level, profile, range, streetLamps } from '../span.mjs';

/**
 * The three bridges of downtown Columbus over the Scioto (213 m above the sea, which is y = 0 here).
 * Frame: x along the bridge to the east, y above the water, z to the south.
 */
const WHITE = { sheet: 'steel', tint: '#e9ebea' }, CONCRETE = { sheet: 'concrete', tint: '#cfc9bd' }, SMOOTH = { sheet: 'plain', tint: '#d3cdc1' };
const box = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];

/**
 * Main Street Bridge, Spiro Pollalis with DLZ and HNTB, 2010: 700 ft in three spans, the middle one 400 ft under a single
 * rib that leans 10 degrees, 1 : 6.6 high; a roadway of 35 ft on one side of it, a footway of 18 ft that swings out over the river
 * on the other, north side; the rib leans away from the road, nine struts and seventeen pairs of cables (Wikipedia, ENR, Smart Growth America).
 */
function mainStreet(k) {
  const near = k.lod === 0, deck = profile([[-130, 7.4], [-61, 9.8], [0, 11.2], [61, 9.8], [130, 7.6]], 22), step = [6, 14, 40][k.lod], L = 108, M = 61, LEAN = Math.tan((10 * Math.PI) / 180);
  const walk = (x) => [x, deck(x) + 0.7, -9 - 11.5 * (1 - (x / L) ** 2)], rib = (x) => { const y = deck(M) - 1.5 + (18.5 + 2.9) * (1 - (x / M) ** 2); return [x, y, -7.4 - (y - deck(0)) * LEAN]; };
  k.solid('road', () => { level(k, deck, -L - 9, L + 9, 6.0, step, { roads: [[-5.3, 5.3, 3]], deep: 1.7, paint: '#dfe1df' }); });
  k.solid('walk', () => {
    const path = range(-L, L, step).map(walk); k.use(WHITE).sweep([[-2.75, -0.55], [-1.6, -0.95], [1.6, -0.95], [2.75, -0.55], [2.75, 0.12], [-2.75, 0.12]], path, { rights: path.map(() => [0, 0, 1]), smooth: true }); k.use({ sheet: 'planks', tint: '#a08a72' }).sweep([[2.5, 0.14], [-2.5, 0.14]], path, { closed: false, rights: path.map(() => [0, 0, 1]), smooth: true });
    if (k.lod < 2) for (const s of [-1, 1]) for (const y of near ? [1.25, 0.95, 0.65, 0.4] : [1.2]) k.use({ sheet: 'steel', tint: '#c9cdce' }).tube(path.map((p) => add(p, [0, y, s * 2.65])), near ? 0.035 : 0.05, { sides: 4 });
  });
  k.solid('rib', () => k.use({ ...WHITE, crown: [0.5, 9, 13] }).sweep([[-1.0, -0.65], [1.0, -0.65], [0.7, 0.75], [-0.7, 0.75]], range(-M, M, [5, 10, 20][k.lod]).map(rib), { rights: range(-M, M, [5, 10, 20][k.lod]).map(() => [0, -LEAN, 1]), smooth: true }));
  // struts under both decks and the stays that carry them
  if (k.lod < 2) for (let i = 0; i < 9; i++) { const x = -52 + (i * 104) / 8, a = [x, deck(x) - 1.1, 3], b = walk(x), c = [x, deck(x) - 1.3, -8]; k.use(WHITE).beam(a, c, 0.5, 0.9).beam(c, add(b, [0, -0.9, -1.8]), 0.45, 0.75); }
  if (near) for (let i = 0; i < 17; i++) { const x = -52 + (i * 104) / 16, r = rib(x), b = walk(x); for (const d of [-0.5, 0.5]) { k.wire([r[0], r[1], r[2]], [x + d, deck(x) + 0.2, -6.0], 0.045, '#e6e8e8'); k.wire([r[0], r[1], r[2]], [x + d, b[1] + 0.2, b[2] + 2.6], 0.045, '#e6e8e8'); } }
  // the crescents, and the abutments
  for (const s of [-1, 1]) k.solid(`pier${s}`, () => {
    const y = deck(s * M) - 1.7, n = [10, 6, 3][k.lod], arm = Array.from({ length: n + 1 }, (_, i) => { const t = -1 + (2 * i) / n; return [17 * t, -1 + (y + 1) * Math.abs(t) ** 1.7]; }), under = arm.map(([x, h]) => [x * 0.93, h - 2.2 - 1.6 * (1 - Math.abs(x) / 17)]).reverse();
    k.use(CONCRETE); for (let i = 0; i < n; i++) k.plate([under[n - i], under[n - 1 - i], arm[i + 1], arm[i]], [], 13, { origin: [s * M, 0, -3.5] }); k.prism(rect(9, 15, 0, s * M, -3.5), -9, 0.6);
    k.prism(rect(12, 26, 0, s * (L + 5), -5), -4, deck(s * (L + 9)) - 1.2);
  });
  if (!near) return;
  for (const x of range(-L, L, 9)) { const p = walk(x); k.point(add(p, [0, 1.3, -2.6]), '#fff2da', { power: 0.35, size: 0.14 }); }
  streetLamps(k, deck, -L, L, 30, [5.6], { up: 8, color: '#fff0d8', power: 1 }); for (const x of range(-L, L, 14)) k.lamp([x, walk(x)[1] + 3, walk(x)[2] - 2], [x, walk(x)[1], walk(x)[2]], { angle: 60, power: 0.12 });
}
/** Rich Street Bridge, 2012: 563 ft in five spans, ribbons of precast concrete that dip under the deck at every pier and rise over it between them. */
function richStreet(k) {
  const near = k.lod === 0, deck = profile([[-120, 8.4], [-40, 10.6], [40, 10.6], [120, 9.4]], 25), L = 86, spans = [-86, -54, -18.5, 18.5, 54, 86], step = [6, 14, 40][k.lod];
  k.solid('deck', () => { level(k, deck, -L - 7, L + 7, 9.6, step, { roads: [[-5.4, 5.4, 3]], walks: [[-9.4, -7.2], [7.2, 9.4]], deep: 1.3, paint: '#d9d5cb' }); });
  k.solid('ribbons', () => { for (const z of [-6.4, 6.4]) for (let i = 0; i < 5; i++) { const a = spans[i], b = spans[i + 1], path = range(a, b, k.lod > 1 ? 12 : 3.2).map((x) => { const t = (x - a) / (b - a), up = Math.sin(Math.PI * t) ** 0.8, end = i === 0 && t < 0.5 ? 0.7 : i === 4 && t > 0.5 ? 0.7 : 0; return [x, deck(x) - 6.6 + Math.max(up, end) * 8.7, z]; }); k.use({ ...SMOOTH, crown: 0.35 }).sweep(box(1.15, 1.0), path, { rights: path.map(() => [0, 0, 1]), smooth: true }); } });
  k.solid('piers', () => { for (const x of spans.slice(1, -1)) k.use(CONCRETE).prism(rect(3.2, 17, 0, x, 0), -6, deck(x) - 6.2); for (const s of [-1, 1]) k.use(CONCRETE).prism(rect(9, 22, 0, s * (L + 4), 0), -4, deck(s * (L + 7)) - 1.1); });
  if (near) streetLamps(k, deck, -L, L, 24, [-6.9, 6.9], { up: 6, color: '#ffe9c8', power: 0.9 });
}
/** Discovery Bridge, Broad Street, 1992: five flat arches of pale concrete, bays with lamps over every pier. */
function broadStreet(k) {
  const near = k.lod === 0, deck = profile([[-140, 9.6], [-60, 11.2], [60, 11.4], [140, 10.2]], 25), L = 104, cuts = [-104, -77.5, -32, 18, 63, 104], half = 13.2, step = [6, 14, 40][k.lod], stone = { sheet: 'limestone', tint: '#cfc4b0' };
  k.solid('deck', () => level(k, deck, -L - 7, L + 7, half, step, { roads: [[-10, 10, 6]], walks: [[-13, -10.4], [10.4, 13]], deep: 0.8, paint: '#cfc4b0', rail: 0 }));
  k.solid('arches', () => {
    for (let i = 0; i < 5; i++) { const a = cuts[i] + 1.6, b = cuts[i + 1] - 1.6, c = (a + b) / 2, n = [14, 8, 4][k.lod], arc = Array.from({ length: n + 1 }, (_, j) => { const t = -1 + (2 * j) / n; return [c + (t * (b - a)) / 2, 2.4 + (deck(c) - 4.2) * Math.sqrt(1 - t * t)]; });
      for (const s of [1, -1]) { const outline = [[a - 1.6, 2.4], ...arc, [b + 1.6, 2.4], [b + 1.6, deck(b) + 1.05], [a - 1.6, deck(a) + 1.05]].map(([x, y]) => [s * x, y]); k.use(stone).plate(s > 0 ? outline : outline.reverse(), [], 0.6, { origin: [0, 0, s * half], right: [s, 0, 0] }); }
      for (let j = 0; j < n; j++) k.use({ sheet: 'concrete', tint: '#b9b0a0' }).face([[arc[j][0], arc[j][1], -half], [arc[j + 1][0], arc[j + 1][1], -half], [arc[j + 1][0], arc[j + 1][1], half], [arc[j][0], arc[j][1], half]], null, undefined); }
  });
  k.solid('piers', () => { for (const x of cuts.slice(1, -1)) { k.use(stone).prism(rect(4.4, 2 * half + 1, 0, x, 0), -6, 3); for (const s of [1, -1]) { k.prism(rect(5.6, 2.4, 0, x, s * (half + 0.9)), 1, deck(x) + 1.15); if (k.lod < 2) k.prism(rect(1.5, 1.5, 0, x, s * (half + 1.1)), deck(x) + 1.1, deck(x) + 4.6); } } for (const s of [-1, 1]) k.use(stone).prism(rect(9, 2 * half + 2, 0, s * (L + 4), 0), -4, deck(s * (L + 7)) - 0.7); });
  if (!near) return;
  for (const x of cuts.slice(1, -1)) for (const s of [1, -1]) k.point([x, deck(x) + 5.2, s * (half + 1.1)], '#ffe7c2', { power: 1.3, size: 0.4 }), k.lamp([x, 2, s * (half + 9)], [x, 9, s * half], { angle: 56, power: 1.6 });
  streetLamps(k, deck, -L, L, 26, [-10.2, 10.2], { up: 8, color: '#ffe3ba', power: 1 });
}
const MAKE = { 'cmh-main-street': mainStreet, 'cmh-rich-street': richStreet, 'cmh-broad-street': broadStreet };
export default (k, site) => MAKE[site.id](k);
