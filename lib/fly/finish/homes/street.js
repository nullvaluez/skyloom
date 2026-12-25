import { place } from '../land/streets.js';

/**
 * The streets people live on as the photograph shows them: how wide between
 * the kerbs, how far beside the map's line, how pale, and where a pavement
 * runs beside them. A line too thin to see in one place shows in the middle
 * value of a whole street. Pure; coordinates and offsets as in ../land/streets.js.
 */
const REACH = 12, STEP = 0.5, MID = REACH / STEP, ROW = 2 * MID + 1;
const middle = (list) => { if (!list.length) return 0; const l = Float32Array.from(list).sort(); return l[l.length >> 1]; };

/** Sets c.street = { wide, off, rgb, walks: [left, right] } on every small street the picture shows clearly, walks as offsets or 0. */
export function measureStreets(site, ground) {
  const { chains, cell, n } = site, { rgb, stride, luma, made, seen } = ground, read = [], ASPHALT = [100, 99, 97];
  // The aisle of a car park: its asphalt between the cars.
  for (const c of chains) if (c.service === 'parking_aisle' && !c.fenced && c.lenM > 13 && Math.hypot(c.pts[0][0] - c.pts.at(-1)[0], c.pts[0][1] - c.pts.at(-1)[1]) > 0.75 * c.lenM) {
    const tone = [[], [], []]; for (let s = 2; s < c.lenM; s += 2) for (const off of [-1, 0, 1]) { const [x, y] = place(c, s, off), i = Math.floor(y / cell) * n + Math.floor(x / cell); if (x >= 0 && y >= 0 && x < site.T && y < site.T) for (let q = 0; q < 3; q++) tone[q].push(seen(i) ? rgb[i * stride + q] : ASPHALT[q]); }
    if (tone[0].length > 6) c.lot = tone.map(middle);
  }
  for (const c of chains) {
    const small = c.cls === 'service'; // a condominium's own streets
    if ((c.cls !== 'minor' && !small) || !c.lived || c.lenM < 24) continue;
    const light = Array.from({ length: ROW }, () => []), built = new Uint16Array(ROW), tone = [[], [], []]; let rows = 0;
    for (let s = 7; s < c.lenM - 5; s += 3.5) {
      if (c.cross.some((q) => Math.abs(q.s - s) < 11)) continue;
      rows++;
      for (let k = 0; k < ROW; k++) {
        const [x, y] = place(c, s, (k - MID) * STEP), i = Math.floor(y / cell) * n + Math.floor(x / cell);
        if (x < 0 || y < 0 || x >= site.T || y >= site.T || !seen(i)) continue;
        light[k].push(luma[i]); if (made[i] > 8) built[k]++;
        if (Math.abs(k - MID) < 4) { const o = i * stride; for (let q = 0; q < 3; q++) tone[q].push(rgb[o + q]); }
      }
    }
    if (rows < 4 || tone[0].length < 12) continue; // no picture, no tone: LAND paints it
    const v = light.map(middle), at = (v[MID - 1] + v[MID] + v[MID + 1]) / 3;
    const edge = (way) => { for (let j = 4; j < 15; j++) { const k = MID + way * j; if (built[k] < rows * 0.5 || Math.abs(v[k] - at) > 30) return j * STEP; } return 7.5; };
    const l = edge(-1), r = edge(1);
    if (l + r < (small ? 3.5 : 5) || l + r > (small ? 9.5 : 13)) continue;
    // A pavement: a pale line in the grass, two to five metres behind the kerb.
    const walk = (way, from) => { let best = 0, most = 7; for (let j = Math.round((from + 1.5) / STEP); j <= MID - 3; j++) { const k = MID + way * j, over = v[k] - (v[k - 3] + v[k + 3]) / 2; if (over > most && v[k] >= v[k - 1] && v[k] >= v[k + 1]) { most = over; best = way * j * STEP; } } return best; };
    // Shade of trees falls on many a street: its own tone is the brighter half.
    c.street = { wide: small ? Math.min(7.6, Math.max(4, l + r)) : Math.min(10.4, Math.max(6.6, l + r)), off: Math.max(-1.6, Math.min(1.6, (r - l) / 2)), rgb: tone.map((q) => Float32Array.from(q).sort()[Math.floor(q.length * 0.62)]), walks: small ? [0, 0] : [walk(-1, l), walk(1, r)] };
    if (!small) read.push(c);
  }
  if (!read.length) return;
  // The same street is measured in the next tile over other metres: lean on what the neighbourhood is like, and the seam stays small.
  const wide = middle(read.map((c) => c.street.wide)), rgb0 = [0, 1, 2].map((q) => middle(read.map((c) => c.street.rgb[q]))), pave = read.reduce((s, c) => s + (c.street.walks[0] ? 1 : 0) + (c.street.walks[1] ? 1 : 0), 0) / (2 * read.length), kerb = middle(read.flatMap((c) => c.street.walks.map((w, i) => (w ? Math.abs(w - c.street.off) - c.street.wide / 2 : null)).filter((w) => w !== null))) || 2.6;
  for (const { street: s } of read) { s.wide = s.wide * 0.6 + wide * 0.4; s.rgb = s.rgb.map((v, q) => v * 0.6 + rgb0[q] * 0.4); }
  // Pavements stand in one line from house to house, and from street to street.
  for (const { street: s } of read) s.walks = s.walks.map((w, i) => (w ? (i ? 1 : -1) * (s.wide / 2 + kerb * 0.6 + (Math.abs(w - s.off) - s.wide / 2) * 0.4) + s.off : 0));
  site.streets = { wide, rgb: rgb0, pave, kerb };
}
