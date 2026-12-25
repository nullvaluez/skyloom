import { FAMILIES, KIND } from '../families.js';
import { BLADE, BOARD, LED_TALL, LED_WIDE, NEON, SHOW_ROWS, STEEL, STREETS, TALL, WIDE, placesAt, toneOf, toneOfShow } from '../signs.js';

/**
 * Hangs signs on the street fronts of a building: moving pictures over each other,
 * upright signs with a panel for every tenant, tubes over the street, boards over the
 * shops, billboards on the roof. How thick, and in what manner, is the habit of the
 * place (../signs.js). The same house always gets the same signs.
 *
 * A front: { a, b (tile units, the house on the left of a -> b), l (metres), z0, z1, storey, busy (class of its street) }.
 */
const chance = (seed, k) => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const BUSY = new Set(['primary', 'secondary', 'tertiary', 'trunk', 'pedestrian', 'busy']);

/** The habit of a tile: at(x, y) in tile units -> { habit, k (0..1 how thick) } or null. z14 tile x, y. */
export function signHabits({ z, x, y, extent, m, region }) {
  const n = 2 ** z, lonOf = (px) => ((x + px / extent) / n) * 360 - 180, latOf = (py) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py / extent)) / n))) * 180) / Math.PI;
  const lat = latOf(extent / 2), lon = lonOf(extent / 2), k = 111320 / m, near = placesAt(lat, lon, extent * m * 0.75)
    .map((q) => ({ ...q, x: extent / 2 + (q.lon - lon) * k * Math.cos((lat * Math.PI) / 180), y: extent / 2 - (q.lat - lat) * k }));
  const sparse = STREETS[region] ?? 0;
  if (!near.length && !sparse) return null;
  return (px, py) => {
    let best = null;
    for (const q of near) { const d = (Math.hypot(px - q.x, py - q.y) * m) / q.r, t = Math.min(1, Math.max(0, (1 - d) / 0.45)); if (t > (best?.k ?? 0)) best = { habit: q.habit, k: t }; }
    return best ?? (sparse ? { habit: 'street', k: sparse } : null);
  };
}

export function hangSigns(tile, b, fronts) {
  const { m, detail, lamps } = tile, { put, face, H, floor, seed, family, anchorX, anchorZ, flat } = b;
  if (!fronts.length) return;
  fronts.sort((p, q) => q.l - p.l);
  const salt = seed * 7.31 + anchorX * 0.013 + anchorZ * 0.017, deep = [0.10, 0.105, 0.11];
  fronts.slice(0, 5).forEach((f, i) => {
    const here = tile.habit((f.a.x + f.b.x) / 2, (f.a.y + f.b.y) / 2);
    if (!here) return;
    const { habit, k } = here, r = (q) => chance(salt + i * 3.7, q), high = f.z1 - f.z0;
    if (high < 5 || f.l < 4 || (habit === 'street' && (!BUSY.has(f.busy) || high > 46 || FAMILIES[family].use === 3))) return;
    const lx = (f.b.x - f.a.x) / f.l, ly = (f.b.y - f.a.y) / f.l; // one metre along; outward is (-ly, lx)
    const at = (s, o) => [f.a.x + lx * s - ly * o, f.a.y + ly * s + lx * o];
    /** An upright panel from p to q that faces right of p -> q: `n` pictures high, w by h metres each. */
    /** A picture that moves is a channel of the show, not a page of the sheets. */
    const moving = (sheet, pick) => { const to = sheet === TALL ? LED_TALL : LED_WIDE; return [to, pick % SHOW_ROWS[to - LED_WIDE][4]]; };
    const panel = (p, q, z0, z1, sheet, pick, { n = 1, led = 0, w = 1, own = r(90 + pick) } = {}) => {
      if (led) [sheet, pick] = moving(sheet, pick);
      const rgb = [(pick % 250) / 255, own, 0.5], q8 = (v) => Math.max(1, Math.min(255, Math.round(v * 4))), h = (z1 - z0) / n;
      const v = (c, z, u, t) => put(c[0], c[1], z, rgb, u / 4, t / 4, sheet, 9, n, KIND.sign, q8(w), q8(h));
      face(detail, v(p, z0, 0, 0), v(q, z0, 1, 0), v(q, z1, 1, n), v(p, z1, 0, n));
    };
    const steel = (p, q, z0, z1) => panel(p, q, z0, z1, STEEL, 0, { w: Math.max(0.3, Math.hypot(q[0] - p[0], q[1] - p[1]) * m) });
    const lid = (c, z) => { const v = c.map((p, j) => put(p[0], p[1], z, deep, j & 1 ? 0.25 : 0, j & 2 ? 0.25 : 0, STEEL, 9, 1, KIND.sign, 4, 4)); face(detail, v[0], v[1], v[2], v[3]); };
    const shine = (s, o, z, area, sheet, pick, power, led = 0) => { const [x, y] = at(s, o), [X, Z] = tile.toLocal(x, y), c = led ? toneOfShow(...moving(sheet, pick)) : toneOf(sheet, pick); lamps.push(X, z, Z, c[0], c[1], c[2], area * power, anchorX, anchorZ); };
    /** A box against the wall with a picture on its front. */
    const board = (s0, s1, z0, z1, sheet, pick, led, out = 0.45) => {
      panel(at(s0, out), at(s1, out), z0, z1, sheet, pick, { w: s1 - s0, led });
      steel(at(s0, 0.02), at(s0, out), z0, z1); steel(at(s1, out), at(s1, 0.02), z0, z1); lid([at(s0, out), at(s1, out), at(s1, 0.02), at(s0, 0.02)], z1);
      shine((s0 + s1) / 2, out + 1, (z0 + z1) / 2, (s1 - s0) * (z1 - z0), sheet, pick, led ? 1.5 : 0.8, led);
    };
    /** Upright, square to the wall, legible from both ends of the street. */
    const blade = (s, z0, z1, wide, sheet, n, pick) => {
      const t = 0.17, a = 0.35, o = a + wide;
      panel(at(s - t, a), at(s - t, o), z0, z1, sheet, pick, { n, w: wide }); panel(at(s + t, o), at(s + t, a), z0, z1, sheet, pick, { n, w: wide });
      steel(at(s - t, o), at(s + t, o), z0, z1); lid([at(s - t, o), at(s + t, o), at(s + t, a), at(s - t, a)], z1);
      shine(s, o + 0.6, (z0 + z1) / 2, 2 * wide * (z1 - z0), sheet, pick, sheet === NEON ? 2.2 : 0.75);
    };
    const pick = (q, j = 0) => (Math.floor(chance(salt, q) * 240) + i * 3 + j * 7) % 240 /* no two alike round a house or side by side */, first = f.z0 + (r(1) < 0.5 ? 3.7 : 4.4);

    // Pictures over each other, as in Times Square.
    const share = habit === 'screens' ? (tile.lights ? 0.55 : 0.95) : habit === 'mixed' ? 0.42 : habit === 'blades' ? 0.16 : 0;
    if (r(2) < share * k && f.l > 8 && high > 13) {
      let z = f.z0 + 6.2 + r(3) * 2, c = 0;
      const top = Math.min(f.z1 - 0.8, f.z0 + (habit === 'screens' ? (tile.lights ? 40 : 58) : 30)), most = habit === 'screens' ? (tile.lights ? 2 : 5) : 1 + (r(4) < 0.3);
      if (habit !== 'screens') z = Math.max(z, Math.min(top - 9, f.z0 + high * (0.3 + 0.3 * r(5))));
      for (; c < most && top - z > 4.5; c++) {
        const led = tile.lights && r(10 + c) < (habit === 'screens' ? 0.82 : 0.66) ? 1 : 0, room = f.l * (0.78 + 0.18 * r(20 + c)), mid = f.l / 2, left = top - z;
        if (r(30 + c) < 0.36 && left > 10 && room > 7) { // tall ones side by side
          const n = Math.min(4, Math.max(1, Math.floor(room / Math.min(9, left / 2)))), w = Math.min(room / n, left / 2, 11);
          for (let j = 0; j < n; j++) board(mid + (j - n / 2) * w + 0.15, mid + (j + 1 - n / 2) * w - 0.15, z, z + 2 * w - 0.3, TALL, pick(40 + c, j), led);
          z += 2 * w + 0.5;
        } else {
          const w = Math.min(room, 2 * left, 27), h = w / 2;
          board(mid - w / 2, mid + w / 2, z, z + h, WIDE, pick(60 + c), led);
          z += h + 0.7;
        }
      }
    }
    // Over the shops.
    if (r(6) < (habit === 'street' ? 0.25 * k : 0.62 * k) && f.l > 5) { const h = Math.min(1.9, f.l / 5), w = Math.min(f.l * 0.94, h * 6); board((f.l - w) / 2, (f.l + w) / 2, first - h * 0.6, first + h * 0.4, BOARD, pick(70), 0, 0.3); }
    // Upright ones at the ends of the front, tubes further out.
    const tubes = habit === 'neon', end = f.z0 + Math.min(high - 0.6, 24 + 8 * r(7));
    if (r(8) < (habit === 'screens' ? 0.3 : habit === 'street' ? 1 : 0.86) * k) {
      const both = f.l > 13 && r(9) < 0.4 * k ? 2 : 1;
      for (let j = 0; j < both; j++) { const s = (r(11) < 0.5) === !j ? 0.55 : f.l - 0.55, z0 = first + 0.7, n = Math.max(1, Math.round((end - z0) / 2.9)); if (end - z0 > 2.4) blade(s, z0, end, 1.15 + 0.3 * r(12), BLADE, n, pick(80 + j)); }
    }
    if (tubes) for (let j = 0, n = Math.min(3, Math.round(k * (0.6 + f.l / 11 * r(13)))); j < n; j++) { const wide = 1.5 + 1.9 * r(100 + j), z0 = f.z0 + 5 + 5.5 * r(110 + j) + j * 1.4; if (z0 + 2 * wide < f.z1) blade(f.l * (0.2 + 0.6 * r(120 + j)), z0, z0 + 2 * wide, wide, NEON, 1, pick(130 + j)); }
    // A billboard on the roof of the longest front.
    if (!i && flat && f.l > 9 && H > 11 && H < 62 && f.z1 > H - 2 && r(14) < (habit === 'street' ? 0.10 : habit === 'screens' ? 0.5 : 0.34) * Math.min(1, k * 1.5)) {
      const w = Math.min(f.l * 0.9, 19), h = w / 2, s0 = (f.l - w) / 2, z0 = floor + 1.5, z1 = z0 + h, o = -1.1, back = -1.5, which = pick(15), led = tile.lights && r(16) < 0.35 ? 1 : 0;
      panel(at(s0, o), at(s0 + w, o), z0, z1, WIDE, which, { w, led }); steel(at(s0 + w, back), at(s0, back), z0, z1); steel(at(s0, back), at(s0, o), z0, z1); steel(at(s0 + w, o), at(s0 + w, back), z0, z1); lid([at(s0, o), at(s0 + w, o), at(s0 + w, back), at(s0, back)], z1);
      for (let j = 0; j < 4; j++) { const s = s0 + w * (0.08 + 0.28 * j); steel(at(s - 0.13, o), at(s + 0.13, o), floor, z0); steel(at(s, o), at(s, back - 1.4), floor, z0); steel(at(s, back - 1.4), at(s, o), floor, z0); steel(at(s + 0.13, back), at(s - 0.13, back), floor, z1); }
      shine(f.l / 2, 1, z0 + h / 2, w * h, WIDE, which, led ? 1.5 : 0.7, led);
    }
  });
}
