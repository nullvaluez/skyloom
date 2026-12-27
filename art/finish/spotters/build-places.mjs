// The way of the low flyers through a valley, and where one can stand above it with a camera.
//   TILES=<folder> node art/finish/spotters/build-places.mjs [mach|rainbow] [--write]
// The way: a rough line drawn by hand, pulled to the bottom of the valley, smoothed, and flown `agl` above the ground in
// front. A stand: near the way, above it, with the way in sight for as long as one swings a lens after it, a hillside
// behind the aircraft, and ground flat enough to put a tripod on.
import fs from 'node:fs';
import { createRelief, metres } from './relief.mjs';

export const WAYS = {
  mach: { agl: 85, lookKm: 1.1, rough: [[52.7400, -3.8290], [52.7290, -3.8330], [52.7180, -3.8375], [52.7105, -3.8395], [52.7062, -3.8435], [52.7015, -3.8530], [52.6950, -3.8640], [52.6880, -3.8760], [52.6790, -3.8900], [52.6700, -3.9020]] },
  rainbow: { agl: 95, lookKm: 1.1, rough: [[36.3560, -117.5900], [36.3595, -117.5720], [36.3585, -117.5640], [36.3568, -117.5560], [36.3580, -117.5500], [36.3600, -117.5440], [36.3625, -117.5380], [36.3655, -117.5320], [36.3665, -117.5250], [36.3640, -117.5160], [36.3640, -117.5000]] },
};
const lerp = (a, b, t) => a + (b - a) * t;
export async function build(id, dir) {
  const { agl, rough } = WAYS[id], relief = createRelief(dir), lats = rough.map((p) => p[0]), lons = rough.map((p) => p[1]);
  await relief.load([Math.min(...lats) - 0.012, Math.min(...lons) - 0.02, Math.max(...lats) + 0.012, Math.max(...lons) + 0.02]);
  const lat0 = (Math.min(...lats) + Math.max(...lats)) / 2, lon0 = (Math.min(...lons) + Math.max(...lons)) / 2, [my, mx] = metres(lat0);
  const toXY = ([la, lo]) => [(lo - lon0) * mx, (la - lat0) * my], toGeo = (x, y) => [lat0 + y / my, lon0 + x / mx], H = (x, y) => relief.height(...toGeo(x, y));
  // every 40 m, pulled to the lowest ground within 170 m to either side
  let P = []; const R = rough.map(toXY);
  for (let i = 0; i < R.length - 1; i++) { const L = Math.hypot(R[i + 1][0] - R[i][0], R[i + 1][1] - R[i][1]), n = Math.round(L / 40); for (let j = 0; j < n; j++) P.push([lerp(R[i][0], R[i + 1][0], j / n), lerp(R[i][1], R[i + 1][1], j / n)]); }
  P.push(R.at(-1));
  const side = (Q, i) => { const a = Q[Math.max(0, i - 2)], b = Q[Math.min(Q.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }; // to the right of the way
  for (let round = 0; round < 6; round++) {
    P = P.map((p, i) => { const r = side(P, i); let best = 0, low = Infinity; for (let d = -170; d <= 170; d += 10) { const h = H(p[0] + r[0] * d, p[1] + r[1] * d) + 0.0006 * d * d; if (h < low) { low = h; best = d; } } return [p[0] + r[0] * best * 0.6, p[1] + r[1] * best * 0.6]; });
    for (let k = 0; k < 10; k++) P = P.map((p, i) => (i && i < P.length - 1 ? [(P[i - 1][0] + 2 * p[0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * p[1] + P[i + 1][1]) / 4] : p));
  }
  for (let k = 0; k < 24; k++) P = P.map((p, i) => (i && i < P.length - 1 ? [(P[i - 1][0] + 2 * p[0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * p[1] + P[i + 1][1]) / 4] : p));
  // height: over the highest ground within 60 m of the way, smoothed, never lower than agl over it
  const floor = P.map((p, i) => { const r = side(P, i); let h = -Infinity; for (let d = -45; d <= 45; d += 15) h = Math.max(h, H(p[0] + r[0] * d, p[1] + r[1] * d)); return h; });
  let y = floor.map((h) => h + agl);
  for (let k = 0; k < 400; k++) y = y.map((v, i) => Math.max(floor[i] + agl, i && i < y.length - 1 ? (y[i - 1] + 2 * v + y[i + 1]) / 4 : v));
  const way = P.map((p, i) => ({ x: p[0], y: p[1], h: y[i], floor: floor[i], geo: toGeo(p[0], p[1]) }));
  return { id, way, H, toGeo, toXY, side: (i) => side(P, i), lat0, lon0 };
}
/** Does the ground stand between two points? */
export const clear = (H, a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(L / 15); for (let i = 1; i < n; i++) { const t = i / n; if (H(lerp(a.x, b.x, t), lerp(a.y, b.y, t)) > lerp(a.h, b.h, t) - 1) return false; } return true; };
export function stands({ way, H, side, toGeo }) {
  const found = [];
  way.forEach((w, i) => {
    if (i < 14 || i > way.length - 15) return;
    const r = side(i);
    for (const s of [-1, 1]) for (let d = 90; d <= 330; d += 15) {
      const x = w.x + r[0] * d * s, y = w.y + r[1] * d * s, g = H(x, y), eye = { x, y, h: g + 1.7 }, up = eye.h - w.h;
      if (up < 8 || up > 130) continue;
      const slope = Math.hypot(H(x + 12, y) - H(x - 12, y), H(x, y + 12) - H(x, y - 12)) / 24;
      // how far along the way, both ways, he sees the aircraft without a break
      let back = 0, on = 0;
      while (i - back - 1 >= 0 && clear(H, eye, way[i - back - 1])) back++;
      while (i + on + 1 < way.length && clear(H, eye, way[i + on + 1])) on++;
      if (back < 8 || on < 6) continue;
      // what is behind the aircraft from here: ground within 2.5 km, or sky
      const el = (w.h - eye.h) / d; let behind = 0;
      for (let q = d + 30; q < 2600; q += 20) if (H(x - r[0] * q * s, y - r[1] * q * s) > eye.h + el * q) { behind = q - d; break; }
      const dist = Math.hypot(d, up);
      found.push({ i, side: s < 0 ? 'left' : 'right', d, up: Math.round(up), slope: +slope.toFixed(2), back: back * 40, on: on * 40, behind, dist: Math.round(dist), geo: toGeo(x, y).map((v) => +v.toFixed(5)), ground: Math.round(g),
        score: Math.min(back, 25) * 0.05 + Math.min(on, 20) * 0.03 + (behind ? 1 : 0) + (behind > 250 && behind < 1500 ? 0.6 : 0) - Math.abs(dist - 210) / 160 - Math.max(0, slope - 0.35) * 2.5 + Math.min(up, 70) / 70 });
    }
  });
  return found.sort((a, b) => b.score - a.score);
}
if (process.argv[1]?.endsWith('build-places.mjs')) for (const id of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  const b = await build(id, process.env.TILES), all = stands(b);
  console.log(id, 'way', b.way.length, 'points; height', b.way.filter((_, i) => i % 8 === 0).map((w) => `${w.h.toFixed(0)}/${w.floor.toFixed(0)}`).join(' '));
  for (const s of ['left', 'right']) { const kept = []; for (const c of all.filter((q) => q.side === s)) if (kept.length < 5 && kept.every((k) => Math.abs(k.i - c.i) > 5)) kept.push(c); console.table(kept); }
  fs.writeFileSync(`${process.env.TILES}/../way-${id}.json`, JSON.stringify({ id, step: 40, way: b.way.map((w) => [+w.geo[0].toFixed(6), +w.geo[1].toFixed(6), +w.h.toFixed(1)]) }));
}
