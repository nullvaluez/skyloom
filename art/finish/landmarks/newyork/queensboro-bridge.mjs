import { rect } from '../kit.mjs';
import { laced, level, open, profile, range, round, streetLamps, viaduct } from '../span.mjs';

/**
 * Queensboro Bridge, Gustav Lindenthal and Henry Hornbostel, 1909.
 * Sources: Wikipedia "Queensboro Bridge" and F. Griggs in STRUCTURE (Nov. 2015): spans of 469.5, 1,182, 630, 984 and
 * 459 ft, two trusses 60 ft apart and 45 to 118 ft deep, steel towers 185 ft above the lower chord, eyebars in the top
 * chord, granite piers of 130 x 40 ft whose two shafts carry an elliptical arch 50 ft wide, lower deck 86 ft with
 * paths outside the trusses, upper deck 67 ft, 130 ft clear, brown and tan paint. The spires of the towers came down
 * with age; their ornamental heads stand. Piers and axis are measured on the map: -456.3, -95.6, 95.6, 396.2 m.
 */
const T = [-456.3, -95.6, 95.6, 396.2], WEST = -599.4, EAST = 536.1, NORTH = -925, SOUTH = 1190;
const PAINT = '#93826a', DARK = '#4a4339', STONE = { sheet: 'ashlar', tint: '#b0a797' };
const Z = 9.15, HALF = 15.4, UP = 7.6;
const deck = profile([[-1100, 18], [NORTH, 18.5], [WEST, 37], [-456, 41.6], [-100, 43.4], [100, 43.4], [396, 41.4], [EAST, 37.5], [900, 22], [SOUTH, 7], [1400, 6]], 40);
const ground = (x) => profile([[-1100, 18.5], [-620, 17.6], [-560, 11], [-440, 5], [-380, 1], [-110, 1], [-60, 6], [60, 6], [100, 6], [130, 1], [350, 1], [500, 3.3], [900, 5.2], [1400, 7]], 12)(x);
/** Height of the top chord over the road: steep eyebars from the tower heads, shallow in the middle of the channels. */
const LOW = -2.2, HEAD = 54.2;
function chord(x) {
  const fall = (d, L, low) => low + (HEAD - low) * Math.max(0, 1 - d / L) ** 2;
  if (x < T[0]) return fall(T[0] - x, T[0] - WEST, 11.6);
  if (x < T[1]) return fall(Math.min(x - T[0], T[1] - x), (T[1] - T[0]) / 2, 11.6);
  if (x < T[2]) return fall(95.6 - Math.abs(x), 95.6, 32);
  if (x < T[3]) return fall(Math.min(x - T[2], T[3] - x), (T[3] - T[2]) / 2, 11.6);
  return fall(x - T[3], EAST - T[3], 11.6);
}
const SPANS = [[WEST, T[0], 9], [T[0], T[1], 22], [T[1], T[2], 12], [T[2], T[3], 18], [T[3], EAST, 9]];

function trusses(k) {
  const at = (x, y, z) => [x, deck(x) + y, z];
  for (const [a, b, n] of SPANS) {
    const xs = range(a, b, (b - a) / n), mid = (a + b) / 2, anchor = a === WEST || b === EAST;
    for (const s of [1, -1]) for (let i = 0; i < n; i++) {
      const [x0, x1] = [xs[i], xs[i + 1]], z = s * Z, h0 = chord(x0), h1 = chord(x1), m = (x0 + x1) / 2;
      const rises = anchor ? a === WEST : m > mid; // the diagonals fall away from the towers
      if (k.lod) { open(k, [at(x0, LOW, z), at(x1, LOW, z), at(x1, h1, z), at(x0, h0, z)], { sheet: h0 + h1 > 60 ? 'lattice' : 'warren', paint: PAINT, lit: 0.10 }); k.use({ sheet: 'steel', tint: PAINT, lit: 0.10 }).beam(at(x0, h0, z), at(x1, h1, z), 0.9, 1.1).beam(at(x0, LOW, z), at(x1, LOW, z), 1.1, 1.3); continue; }
      k.use({ sheet: 'steelwork', tint: PAINT, lit: 0.10 }).beam(at(x0, LOW, z), at(x1, LOW, z), 1.15, 1.5); // the box of the lower chord
      for (const o of [-0.45, 0.45]) k.use({ sheet: 'steel', tint: PAINT, lit: 0.10 }).beam(at(x0, h0, z + o), at(x1, h1, z + o), 0.32, 0.9); // the eyebars
      const [lo, hi, hh] = rises ? [x0, x1, h1] : [x1, x0, h0], tall = hh - LOW > 22, main = [at(lo, LOW, z), at(hi, hh, z)], half = at(m, (LOW + hh) / 2, z);
      if (i) laced(k, at(x0, LOW, z), at(x0, h0, z), 1.0, 0.8, { up: [1, 0, 0], paint: PAINT, lit: 0.10 });
      laced(k, main[0], main[1], 0.95, 0.7, { up: [0, 0, 1], paint: PAINT, lit: 0.10 });
      if (tall) { // the panels near the towers are halved
        const thin = (p, q, w = 0.45) => k.use({ sheet: 'steel', tint: PAINT, lit: 0.10 }).beam(p, q, w, w);
        thin(at(m, LOW, z), half); thin(half, at(hi, LOW, z)); thin(half, at(m, (h0 + h1) / 2, z), 0.35); thin(at(x0, (LOW + hh) / 2, z), at(x1, (LOW + hh) / 2, z), 0.5);
      } else thin2(k, at(m, LOW, z), half);
    }
    // across the bridge: portals over the upper road, struts between the top chords
    if (k.lod < 2) for (let i = 1; i < n; i++) { const x = xs[i], h = chord(x); if (h < UP + 6.4) continue; k.use({ sheet: 'steel', tint: PAINT, lit: 0.10 }).beam(at(x, h - 0.4, -Z), at(x, h - 0.4, Z), 0.5, 0.8); if (!k.lod && h > UP + 15) { k.beam(at(x, UP + 6.6, -Z), at(x, UP + 6.6, Z), 0.5, 0.9); for (const s of [1, -1]) k.beam(at(x, UP + 6.8, s * Z), at(x, h - 0.6, -s * Z), 0.4, 0.4); } }
  }
}
const thin2 = (k, p, q) => k.use({ sheet: 'steel', tint: PAINT, lit: 0.10 }).beam(p, q, 0.4, 0.4);

function tower(k, x) {
  const at = (y, u, z) => [x + u, deck(x) + y, z], near = k.lod === 0;
  for (const s of [1, -1]) {
    const z = s * Z;
    k.use({ sheet: 'steelwork', tint: PAINT, lit: 0.12 }).taper(rect(4.4, 2.6, 0, x, z), deck(x) + LOW - 1.2, rect(3.0, 2.2, 0, x, z), deck(x) + HEAD - 2);
    // the head: a cornice, a drum and a dome
    const y = deck(x) + HEAD - 2;
    k.prism(rect(4.2, 3.6, 0, x, z), y, y + 1.4); k.cap(rect(4.2, 3.6, 0, x, z), y, { down: true });
    k.lathe([[1.7, y + 1.4], [1.7, y + 3.6], [2.1, y + 3.8], [2.1, y + 4.3], [1.5, y + 5.2], [0.95, y + 6.4], [0.45, y + 7.4], [0.35, y + 9.6], [0.08, y + 12.4]], { sides: near ? 16 : 6, cx: x, cz: z });
    if (near) for (const u of [1.35, -1.35]) for (const v of [1.05, -1.05]) k.lathe([[0.3, y + 1.4], [0.3, y + 3], [0.05, y + 5]], { sides: 6, cx: x + u, cz: z + v });
  }
  // portal frames between the posts
  for (const [y0, y1] of [[HEAD - 7.5, HEAD - 2.2], [UP + 6.8, UP + 11.5]]) {
    k.use({ sheet: 'steelwork', tint: PAINT, lit: 0.12 }); for (const y of [y0, y1]) k.beam(at(y, 0, -Z), at(y, 0, Z), 1.4, 1.0);
    open(k, [at(y0, 0, -Z), at(y0, 0, Z), at(y1, 0, Z), at(y1, 0, -Z)], { sheet: 'xbrace', paint: PAINT, lit: 0.12, nu: 3 });
  }
  if (near) for (const s of [1, -1]) laced(k, at(UP + 11.5, 0, s * (Z - 1)), at(HEAD - 7.5, 0, -s * (Z - 1)), 1.0, 0.7, { up: [1, 0, 0], paint: PAINT, lit: 0.12 });
}
/** A granite pier: two shafts under an elliptical arch. */
function pier(k, x, width = 12) {
  const top = deck(x) + LOW - 1.2, lo = Math.min(ground(x), 1) - 8, arch = round(0, 15.2, lo + 0.1, top - 6.5, k.lod ? 6 : 16);
  k.use(STONE).plate([[-19.8, lo], [19.8, lo], [18.6, top - 2], [-18.6, top - 2]], [arch], width, { origin: [x, 0, 0], right: [0, 0, 1], smoothHoles: true });
  for (const [y, w] of [[top - 2, 1.2], [top - 1, 0.5]]) { const r = rect(width + w, 37.2 + w, 0, x, 0); k.walls(r, y, y + 1); k.cap(r, y + 1); k.cap(r, y, { down: true }); }
  if (k.lod < 2) for (const s of [1, -1]) k.taper(rect(width + 2.4, 14.4, 0, x, s * 13.6), lo, rect(width + 0.6, 12.4, 0, x, s * 13.6), ground(x) + 4.5);
}
function floors(k, a, b, step) {
  level(k, deck, a, b, HALF, step, { paint: PAINT, floor: DARK, deep: 1.7, roads: [[-8, -0.7, 2], [0.7, 8, 2]], walks: [[-15, -10.6], [10.6, 15]] });
  level(k, deck, a, b, 8.4, step, { dy: UP, deep: 1.0, paint: PAINT, floor: DARK, roads: [[-7.4, -0.5, 2], [0.5, 7.4, 2]] });
}
export default (k) => {
  const step = [16.4, 33, 82][k.lod];
  for (const x of T) { k.solid(`tower${Math.round(x)}`, () => tower(k, x)); k.solid(`pier${Math.round(x)}`, () => pier(k, x)); }
  for (const x of [WEST, EAST]) k.solid(`pier${Math.round(x)}`, () => pier(k, x, 15));
  for (const [a, b] of SPANS) for (const xs = range(a, b, 98), i = { v: 0 }; i.v + 1 < xs.length; i.v++) k.solid(`deck${Math.round(xs[i.v])}`, () => floors(k, xs[i.v], xs[i.v + 1], step));
  k.solid('trusses', () => trusses(k));
  // Manhattan: stone and tile vaults. Queens: a steel viaduct, the upper road coming down beside the lower.
  k.solid('approach-a', () => { viaduct(k, deck, ground, NORTH, WEST, HALF, { bay: 17, pier: 5, recess: 5, stone: STONE }); level(k, deck, NORTH, WEST, HALF - 0.1, 24, { paint: PAINT, floor: DARK, deep: 0.3, roads: [[-8, -0.7, 2], [0.7, 8, 2]] }); level(k, deck, -760, WEST, 8.4, 24, { dy: UP, deep: 1, paint: PAINT, floor: DARK, roads: [[-7.4, -0.5, 2], [0.5, 7.4, 2]] }); });
  k.solid('approach-b', () => {
    level(k, deck, EAST, SOUTH, HALF, 30, { paint: PAINT, floor: DARK, deep: 1.7, roads: [[-8, -0.7, 2], [0.7, 8, 2]] }); level(k, deck, EAST, 880, 8.4, 30, { dy: UP, deep: 1, paint: PAINT, floor: DARK, roads: [[-7.4, -0.5, 2], [0.5, 7.4, 2]] });
    for (const x of range(EAST, SOUTH, k.lod > 1 ? 80 : 20).slice(1, -1)) { const y = ground(x) - 3, h = deck(x) - 1.7 - y; if (h < 5) continue; for (const z of [-13.5, -7.4, 7.4, 13.5]) k.use({ sheet: 'steelwork', tint: PAINT }).box(0.9, Math.abs(z) < 8 && x < 880 ? h + UP + 0.7 : h, 0.9, [x, y, z], { top: false }); k.beam([x, deck(x) - 2.5, -14.6], [x, deck(x) - 2.5, 14.6], 0.8, 1.7); }
  });
  if (k.lod) return;
  // Lamps along the top chords draw the bridge at night; the piers and heads are washed from below.
  for (const [a, b] of SPANS) for (const x of range(a, b, 13).slice(1, -1)) for (const s of [1, -1]) k.point([x, deck(x) + chord(x) + 1, s * Z], '#fff0d2', { power: 1.5, size: 0.3 });
  for (const x of T) for (const s of [1, -1]) {
    for (const t of [1, -1]) k.lamp([x + t * 14, deck(x) + 2, s * 15], [x, deck(x) + 44, s * 9], { angle: 28, power: 6 }), k.lamp([x + t * 22, 3, s * 12], [x, 30, s * 12], { angle: 34, power: 5 });
    k.lamp([x, 3, s * 42], [x, 28, s * 17], { angle: 34, power: 6 }); k.point([x, deck(x) + HEAD + 11, s * Z], '#ff2a12', { power: 1.6, kind: 1 });
  }
  streetLamps(k, deck, WEST, SOUTH - 20, 32, [-10, 10], { up: 6 }); streetLamps(k, deck, WEST, 860, 32, [-8, 8], { dy: UP, up: 7 });
};
