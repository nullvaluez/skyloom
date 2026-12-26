import { features, fillRings, hash, place, roadChains } from './streets.js';

/**
 * The lights of a whole z12 tile (7 km of town), each one point: lamps along
 * its streets, lit houses behind them, floodlights over yards and car parks,
 * and the cars of the bigger roads as rows that move on by themselves
 * (carpet-shader.js). Of a z9 tile (60 km), for the land behind, the big roads
 * and the yards, and on the land between them places for a light that the
 * satellite's picture thins out. Nothing stands on water. Pure: no DOM, no flags.
 *
 * at    4 int16 a point: x z in SPAN-ths of the tile, and the way to the next place of a row of cars
 * look  4 bytes a point: when a far view gives it up (0 last; of a car's place: how often one is there), light in 64ths, what it is, dice
 */
export const NEAR = 12, FAR = 9, SPAN = 28672, CAP = 40960; // CAP: the most of a near tile, half the most of a far one
/** What a point is: a colour, or a car and how fast its road is. */
export const HUE = { sodium: 0, warm: 1, neutral: 2, white: 3, window: 4, red: 5, green: 6, blue: 7 }, CAR = 8, FIRST = 16, LAST = 32, SEEN = 64; // SEEN: only where the satellite saw light
/** Metres between two cars at their fullest, and metres a second, by the class in the low bits of a car. */
export const FLOW = [[52, 28], [46, 19], [42, 13]];
/** How many of those places hold a car in the evening, by the kind of road: in the middle of a town, and in a country full of villages. Where nobody lives a road is empty but for one car now and then. */
const TRAFFIC = { motorway: [0.95, 0.5], trunk: [0.8, 0.34], primary: [0.66, 0.2], secondary: [0.5, 0.1], tertiary: [0.32, 0.05] }, ALONE = 0.012;

const GRID = 32, GRAIN = 270; // m between two places of the land behind
//            metres between lamps in town and out of it, light, how soon a far view drops them, metres from the middle, cars (FLOW)
const ROADS = {
  motorway: { gap: [46, 70], light: 1.5, early: 0.34, off: 9, flow: 0 }, trunk: { gap: [40, 60], light: 1.4, early: 0.32, off: 8, flow: 1 },
  primary: { gap: [34, 60], light: 1.25, early: 0.36, off: 8.5, flow: 1 }, secondary: { gap: [34, 66], light: 1.05, early: 0.5, off: 6.5, flow: 2 },
  tertiary: { gap: [36, 76], light: 0.85, early: 0.72, off: 5.5, flow: 2 }, minor: { gap: [38, 92], light: 0.62, early: 1, off: 4.5 },
};
/** Ground that is lit from masts: metres between them, light, share that burns, colours. */
const YARDS = {
  industrial: { gap: 84, light: 1.5, share: 0.4, hues: [HUE.white, HUE.neutral, HUE.sodium] }, railway: { gap: 96, light: 1.9, share: 0.55, hues: [HUE.white, HUE.neutral] },
  retail: { gap: 44, light: 1.25, share: 0.7, hues: [HUE.white, HUE.neutral] }, commercial: { gap: 58, light: 1.1, share: 0.5, hues: [HUE.neutral, HUE.white, HUE.warm] },
  stadium: { gap: 34, light: 2.6, share: 0.8, hues: [HUE.white] }, hospital: { gap: 40, light: 1.2, share: 0.6, hues: [HUE.white, HUE.neutral] }, bus_station: { gap: 30, light: 1.3, share: 0.8, hues: [HUE.white] },
};
/** Every second point of a row goes first, then every fourth ..., so a row that thins out stays a row. */
const turnOf = (i, dice) => { let t = 1; for (let n = i; t > 0.05 && !(n & 1); n >>= 1) t /= 2; return t * (0.5 + 0.5 * dice); };
/** Lamps are put up alike and seen unlike: behind a crown, askew, new. */
const shine = (dice) => 0.5 + 1.5 * dice ** 3;
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** m: true metres a unit of the tile (of 4096); led: the town has changed its lamps (night-palette.js); seed: two whole numbers that name the tile. */
export function buildLights(vt, { m, led, seed: [tx, ty], far = false }) {
  const chains = roadChains(vt, m), size = 4096 * m, cell = size / GRID, tile = hash(tx, ty, 12) * 1e6, coarse = far ? 5.5 : 1, crowd = far ? 6 : 1; // far: how much farther apart its lamps are, and how much thicker a town is than its big roads alone
  const at = [], look = [], scale = SPAN / size, inside = (x, y) => x >= 0 && y >= 0 && x < size && y < size;
  const add = (x, y, early, light, what, dice, dx = 0, dy = 0) => {
    at.push(Math.round(x * scale), Math.round(y * scale), Math.round(dx * scale), Math.round(dy * scale));
    look.push(Math.min(255, Math.round(early * 255)), Math.min(255, Math.round(light * 64)), what, Math.floor(dice * 255.99));
  };

  // How thick the streets lie: km a square km, over 700 m.
  const raw = new Float32Array(GRID * GRID), town = new Float32Array(GRID * GRID);
  for (const c of chains) {
    if (c.cls === 'motorway') continue;
    const step = 40 * coarse; for (let s = step / 2; s < c.lenM; s += step) { const [x, y] = place(c, s); if (inside(x, y)) raw[Math.floor(y / cell) * GRID + Math.floor(x / cell)] += (step / 1000) * crowd; }
  }
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    let sum = 0, n = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (x + i >= 0 && y + j >= 0 && x + i < GRID && y + j < GRID) { sum += raw[(y + j) * GRID + x + i]; n++; }
    town[y * GRID + x] = sum / n / ((cell / 1000) ** 2);
  }
  const townAt = (x, y) => town[Math.min(GRID - 1, Math.max(0, Math.floor(y / cell))) * GRID + Math.min(GRID - 1, Math.max(0, Math.floor(x / cell)))];
  const settled = ease(0.12, 1.5, raw.reduce((sum, km) => sum + km, 0) / (size / 1000) ** 2); // the whole tile: 0 a desert with a road through it, 1 farms and villages as in Ohio
  // A quarter's lamps were all put up in one go: patches of a kilometre or two, a big road its own.
  const patches = far ? 34 : 4.3, patch = (x, y, salt) => { const u = (tx + x / size) * patches, v = (ty + y / size) * patches; return hash(Math.floor(u + 0.35 * Math.sin(v * 2.1)), Math.floor(v + 0.35 * Math.sin(u * 1.7)), salt); };
  const lampHue = (x, y, big, dice) => { const p = big < 0 ? patch(x, y, 5) : big, old = led ? 0.24 : 0.7; return dice > 0.97 ? HUE.neutral : p < old ? HUE.sodium : p < old + (1 - old) * 0.68 ? HUE.warm : HUE.neutral; };

  const nodes = new Map(); // corners of the bigger roads: how many ways meet there
  const meet = (p, big) => { const k = Math.round(p[0]) * 65536 + Math.round(p[1]), n = nodes.get(k) ?? nodes.set(k, [0, 0, p]).get(k); n[0]++; n[1] += big; };
  chains.forEach((c, id) => {
    const r = ROADS[c.cls]; if (!r || c.lenM < 12) return;
    const seed = tile + id, big = r.flow !== undefined, own = big && hash(seed, 1) < 0.6 ? hash(seed, 2) : -1; let i = Math.floor(hash(seed, 3) * 16);
    if (far) { /* no corners */ } else if (big && c.cls !== 'motorway') for (const p of c.pts) meet(p, 1); else if (!c.ramp) { meet(c.pts[0], 0); meet(c.pts.at(-1), 0); }
    for (let s = hash(seed, 4) * 30 * coarse; s < c.lenM; i++) {
      const [x, y] = place(c, s), near = townAt(x, y), full = ease(2.5, 11, near), lived = ease(2.1, 4.6, near), gap = (r.gap[1] + (r.gap[0] - r.gap[1]) * full) * coarse, dice = hash(seed, i, 6), here = s; s += gap * (0.94 + 0.12 * dice);
      if (!inside(x, y) || c.decks.some(([a, b]) => b - a > 150 && here > a && here < b)) continue; // a long bridge has lamps of its own
      const side = i & 1 ? 1 : -1, [lx, ly] = place(c, here, side * (c.ramp ? 4 : r.off));
      // Lamps stand where people live, and at a crossing now and then. A road that runs alone through the land has none.
      if (dice < lived * ((big ? 0.4 : 0.5) + (big ? 0.85 : 0.62) * full)) add(lx, ly, r.early * turnOf(i, dice), r.light * shine(hash(seed, i, 7)) * (big ? 1 : 0.75 + 0.25 * full), lampHue(x, y, own, dice), hash(seed, i, 8));
      if (far || c.cls === 'motorway' || c.ramp) continue;
      // A house or two behind each lamp: a porch, a window, on a big road a shop's sign.
      const h = hash(seed, i, 9), homes = big ? 0.42 : 0.55, lone = h < homes * lived ? 0 : SEEN; // away from a village a farm is lit only where the satellite saw light
      if (h < homes && (!lone || hash(seed, i, 14) < 0.06 + 0.4 * settled)) { const [hx, hy] = place(c, Math.min(c.lenM, here + gap * hash(seed, i, 10)), -side * (r.off + 6 + 16 * hash(seed, i, 11))), sign = big && !lone && h < 0.07 + 0.07 * full; if (inside(hx, hy)) add(hx, hy, sign ? 0.3 + 0.5 * dice : 0.55 + 0.45 * dice, sign ? 1.1 * shine(hash(seed, i, 13)) : 0.16 + 0.5 * dice ** 4, lone | (sign ? [HUE.red, HUE.white, HUE.blue, HUE.white, HUE.green, HUE.red][Math.floor(dice * 5.99)] : h > homes * 0.8 ? HUE.neutral : HUE.window), hash(seed, i, 12)); }
    }
  });
  // Where big roads cross, more light than anywhere along them.
  let n = 0;
  for (const [ways, bigs, [x, y]] of nodes.values()) {
    n++; if (ways < 2 || !bigs || !inside(x, y) || townAt(x, y) < 3 || (ways < 4 && hash(tile, n, 21) > 0.45)) continue;
    for (let i = 0; i < 2 + (ways > 3); i++) { const a = 6.28 * hash(tile, n, 22 + i), d = 8 + 9 * hash(tile, n, 26 + i); add(x + d * Math.cos(a), y + d * Math.sin(a), 0.16 + 0.3 * i, 1.7, hash(tile, n, 30) < 0.6 ? HUE.neutral : HUE.warm, hash(tile, n, 31 + i)); }
  }
  // Yards, car parks, stadiums.
  const mask = new Uint8Array(512 * 512), step = size / 512, kinds = Object.keys(YARDS), WET = 99, maskAt = (x, y) => mask[Math.min(511, Math.floor(y / step)) * 512 + Math.min(511, Math.floor(x / step))];
  for (const f of features(vt, 'landuse', m)) { const k = kinds.indexOf(f.props.class); if (k >= 0 && f.type === 3) fillRings(mask, 512, step, f.rings, k + 1); }
  for (const f of features(vt, 'water', m)) if (f.type === 3 && f.props.brunnel !== 'tunnel') fillRings(mask, 512, step, f.rings, WET);
  kinds.forEach((name, k) => {
    const { light, share, hues } = YARDS[name], gap = YARDS[name].gap * coarse, g = Math.floor(size / gap);
    for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) {
      const id = j * 512 + i, x = (i + 0.2 + 0.6 * hash(tile, id, 41)) * gap, y = (j + 0.2 + 0.6 * hash(tile, id, 42)) * gap; if (maskAt(x, y) !== k + 1) continue;
      const block = hash(tile, (j >> 2) * 512 + (i >> 2), 43); // neighbours belong to one firm: it is lit or it is not
      if (block < share) add(x, y, 0.1 + 0.6 * hash(tile, id, 44), light * shine(hash(tile, id, 45)) * 1.1, hues[Math.floor((block / share) * hues.length * 0.999)], hash(tile, id, 46));
    }
  });
  if (far) for (let j = 0, g = Math.floor(size / GRAIN); j < g; j++) for (let i = 0; i < g; i++) {
    const id = j * 512 + i, x = (i + hash(tile, id, 51)) * GRAIN, y = (j + hash(tile, id, 52)) * GRAIN, dice = hash(tile, id, 53); if (maskAt(x, y) === WET || hash(tile, id, 56) > ease(0.2, 3, townAt(x, y))) continue; // no light on a mountain without a road, however bright the plain below it
    add(x, y, 0.3 + 0.7 * dice, 0.3 + 1.6 * hash(tile, id, 54) ** 4, SEEN | lampHue(x, y, -1, dice), hash(tile, id, 55));
  }
  const lamps = look.length / 4;

  // Cars: each place of a row is where one stands at the turn of the clock, and it drives to the next.
  chains.forEach((c, id) => {
    const r = ROADS[c.cls]; if (far || r?.flow === undefined || c.ramp || c.lenM < 120) return;
    const gap = FLOW[r.flow][0], n = Math.floor(c.lenM / gap), [most, some] = TRAFFIC[c.cls], often = (x, y) => Math.max(ALONE, some * settled + (most - some * settled) * ease(2.5, 11, townAt(x, y)));
    for (const back of c.oneway ? [false] : [false, true]) {
      const off = c.oneway ? 0 : 3.4 + r.off * 0.2; let open = false;
      for (let i = 0; i < n; i++) {
        const s = (i + 0.5) * gap, t = Math.min(c.lenM, s + gap), [x, y] = place(c, back ? c.lenM - s : s, back ? -off : off), [u, v] = place(c, back ? c.lenM - t : t, back ? -off : off);
        const skip = !inside(x, y) || c.decks.some(([a, b]) => b - a > 150 && (back ? c.lenM - s : s) > a - gap && (back ? c.lenM - s : s) < b + gap); if (skip) { if (open) look[look.length - 2] |= LAST; open = false; continue; }
        add(x, y, often(x, y), 1, CAR | r.flow | (open ? 0 : FIRST) | (i === n - 1 ? LAST : 0), 0, u - x, v - y); open = i < n - 1;
      }
    }
  });

  // Too many for one place on the card: a quarter that thick loses what a far view would drop first.
  let count = look.length / 4, kept = lamps, rows = null; const most = far ? CAP * 2 : CAP;
  if (count > most) {
    const drop = Math.min(lamps, count - most); kept -= drop; const order = Array.from({ length: lamps }, (_, i) => i).sort((a, b) => look[b * 4] - look[a * 4]).slice(0, drop), out = new Uint8Array(count); for (const i of order) out[i] = 1;
    rows = Array.from({ length: count }, (_, i) => i).filter((i) => !out[i]).slice(0, most); count = rows.length;
  }
  const A = new Int16Array(count * 4), L = new Uint8Array(count * 4);
  if (rows) rows.forEach((q, i) => { for (let j = 0; j < 4; j++) { A[i * 4 + j] = at[q * 4 + j]; L[i * 4 + j] = look[q * 4 + j]; } }); else { A.set(at); L.set(look); }
  if (!far) return { at: A, look: L, count, lamps: kept };
  // How much of each of 128 x 128 cells is land, 0 to 255: the satellite's lights run out over the water (night-lights-atlas.js).
  const land = new Uint8Array(128 * 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { let dry = 0; for (let i = 0; i < 16; i++) dry += mask[(y * 4 + (i >> 2)) * 512 + x * 4 + (i & 3)] !== WET; land[y * 128 + x] = Math.round((dry * 255) / 16); }
  return { at: A, look: L, count, lamps: kept, land };
}
