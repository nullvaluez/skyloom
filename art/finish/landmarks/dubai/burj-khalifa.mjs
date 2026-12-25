import { ccw, circle, inset } from '../kit.mjs';

/**
 * Burj Khalifa, Adrian Smith (SOM), 2010: 828 m, three wings round a core that step back in a spiral, 26 terraces.
 * Sources: CTBUH and Wikipedia "Burj Khalifa" (828 m, top occupied floor 585 m, 26,000 panes of silver glass, spandrels of
 * textured stainless steel, vertical fins, a spire of steel tubes); the tiers and their heights are the map's own building
 * parts, metres from the tower's middle. Plant floors after the published section: storeys 17, 40, 73, 109, 136, 155.
 */
const TIERS = [ // top, plan
  [710, [[-1.1,10.1],[-5.4,4.2],[-7.6,-3.9],[0.6,-5],[8.1,-2.3],[4.9,4.7]]],
  [700, [[-6.5,8.5],[-10.3,6.3],[-9.7,1.5],[-7.6,-3.9],[-5.4,4.2],[-1.1,10.1]]],
  [680, [[9.2,5.3],[9.2,8],[-1.1,10.1],[4.9,4.7],[8.1,-2.3]]],
  [660, [[-3.2,-5],[-7.6,-3.9],[1.1,-10.4],[8.1,-2.3],[4.3,-3.9]]],
  [645, [[-5.4,-6.1],[-9.2,-0.7],[-10.3,6.3],[-12.4,-0.1],[-12.4,-7.7],[-3.8,-10.4],[1.1,-10.4]]],
  [625, [[3.3,13.4],[-2.1,16.1],[-7,11.7],[-10.3,6.3],[-1.1,10.1],[9.2,8]]],
  [605, [[11.4,-7.2],[14.1,-5.5],[14.1,-3.9],[11.9,3.6],[9.2,8],[8.1,-2.3],[1.1,-10.4],[6,-9.3]]],
  [580, [[-11.9,12.3],[-16.7,9],[-15.7,-0.1],[-12.4,-7.7],[-12.4,-0.1],[-10.3,6.3],[-7,11.7],[-2.1,16.1]]],
  [560, [[9.7,7.4],[13,-0.1],[14.1,-5.5],[15.7,2],[15.1,11.7],[5.4,15.5],[-2.1,16.1],[3.3,13.4]]],
  [545, [[3.8,-15.8],[9.2,-11.5],[14.1,-5.5],[6,-9.3],[1.1,-10.4],[-3.8,-10.4],[-12.4,-7.7],[-7,-12.6],[1.6,-17.4]]],
  [520, [[-15.1,10.7],[-9.2,13.9],[-2.1,16.1],[5.4,15.5],[11.9,12.8],[11.9,17.2],[10.3,20.9],[3.3,24.7],[-2.7,26.9],[-8.6,23.6],[-14.6,18.2],[-15.7,14.5]]],
  [460, [[15.1,9],[15.1,-0.7],[14.1,-5.5],[9.2,-11.5],[3.8,-15.8],[7.6,-18],[11.9,-18],[14.6,-16.9],[23.2,-9.9],[23.8,-3.4],[22.2,4.7],[18.9,7.4]]],
  [405, [[-1.1,-15.8],[-9.2,-10.9],[-12.4,-7.7],[-15.7,-0.1],[-16.7,6.3],[-20,4.7],[-22.7,0.9],[-22.7,-7.2],[-21.1,-13.1],[-15.7,-16.9],[-8.1,-19.6],[-4.3,-18.5]]],
  [360, [[10.3,20.9],[10.3,25.8],[8.1,29.6],[1.6,33.9],[-3.8,36.1],[-7,33.9],[-12.4,29.6],[-14.6,27.4],[-15.7,23.1],[-14.6,18.2],[-8.6,23.6],[-2.7,26.9],[3.3,24.7]]],
  [315, [[22.2,4.7],[23.8,-3.4],[23.2,-9.9],[18.4,-14.2],[11.9,-18],[15.7,-20.7],[20.5,-20.7],[22.7,-19.6],[31.9,-13.6],[31.9,-7.2],[29.7,-0.1],[26.5,3.6]]],
  [270, [[-11.3,-18.5],[-21.1,-13.1],[-22.7,-7.2],[-22.7,0.9],[-26.5,-1.2],[-29.2,-5.5],[-29.7,-7.7],[-28.6,-18.5],[-23.8,-21.8],[-16.2,-23.9],[-11.3,-22.8],[-8.1,-19.6]]],
  [235, [[-14.6,27.4],[-9.2,32.8],[-3.8,36.1],[1.6,33.9],[8.1,29.6],[8.1,34.4],[7,36.6],[3.3,40.4],[-4.8,44.2],[-8.6,42],[-14,37.1],[-15.7,32.3]]],
  [200, [[29.7,-0.1],[31.9,-7.2],[31.9,-13.6],[27,-17.4],[20.5,-20.7],[24.9,-22.8],[27,-23.4],[31.9,-21.8],[39.5,-16.9],[39.5,-12.6],[37.8,-5],[34.6,-1.2]]],
  [160, [[-16.2,-23.9],[-23.8,-21.8],[-28.6,-18.5],[-29.7,-12.6],[-29.2,-5.5],[-33.5,-7.7],[-34.6,-9.9],[-36.2,-14.7],[-35.6,-23.4],[-31.9,-25.5],[-24.8,-27.7],[-20,-27.2]]],
  [130, [[-14,37.1],[-8.6,42],[-4.8,44.2],[-1.1,43.1],[5.4,38.8],[6,41.5],[5.4,44.7],[-0.5,50.7],[-5.9,53.4],[-10.8,49.6],[-14.6,44.7],[-15.7,40.9]]],
  [105, [[37.8,-5],[39.5,-12.6],[39.5,-16.9],[36.2,-19.6],[29.7,-22.8],[31.9,-24.5],[35.1,-25.5],[41.1,-25],[48.1,-20.1],[47.6,-14.2],[44.9,-8.2],[41.6,-5.5]]],
  [70, [[-24.8,-27.7],[-31.9,-25.5],[-35.6,-23.4],[-36.2,-19.6],[-35.6,-12],[-38.4,-12.6],[-41.1,-14.7],[-43.2,-22.8],[-42.7,-29.3],[-37.3,-31.5],[-31.3,-32.6],[-27.5,-30.9]]],
  [35, [[-2.7,60.4],[-7.6,63.6],[-11.3,59.8],[-14.6,52.3],[-15.1,49.6],[-13.5,46.3],[-10.8,49.6],[-5.9,53.4],[-0.5,50.7],[2.7,48],[3.3,51.2],[2.7,53.9]]],
  [35, [[45.9,-10.4],[47.6,-14.2],[48.1,-20.1],[43.2,-23.9],[38.9,-25],[41.6,-27.2],[47.6,-27.7],[52.4,-26.6],[57.8,-24.5],[56.2,-19.1],[53.5,-14.7],[49.2,-10.9]]],
  [35, [[-35.1,-32],[-42.7,-29.3],[-43.2,-22.8],[-42.7,-18.5],[-43.8,-19.1],[-47.5,-21.8],[-49.2,-25],[-50.8,-29.3],[-51.3,-35.3],[-45.9,-36.9],[-37.8,-36.3],[-35.6,-35.3],[-32.9,-32.6]]],
];
const PLANT = [[63, 72], [146, 156], [264, 275], [391, 402], [485, 496], [562, 571], [640, 645]];
const GLASS = { facade: 'burj', tint: '#b4c4d2', seed: 20 }, STEEL = { sheet: 'stainless', tint: '#c3c9ce' }, ROOF = { sheet: 'metal', tint: '#7d848a' }, WHITE = 0.85;

/** The noses are curves the map draws with a few corners: a spline through them, sharp corners kept. */
function round(ring, n) {
  const N = ring.length, turn = (i) => { const [a, b, c] = [ring[(i + N - 1) % N], ring[i], ring[(i + 1) % N]], u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - b[1], c[0] - b[0]); return Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))); }, out = [];
  for (let i = 0; i < N; i++) {
    const p1 = ring[i], p2 = ring[(i + 1) % N], p0 = turn(i) > 1 ? p1 : ring[(i + N - 1) % N], p3 = turn((i + 1) % N) > 1 ? p2 : ring[(i + 2) % N];
    for (let s = 0; s < n; s++) { const t = s / n, c = (k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3); out.push([c(0), c(1)]); }
  }
  return out;
}
const inside = (ring, x, z) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > z !== ring[j][1] > z && x < ((ring[j][0] - ring[i][0]) * (z - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) hit = !hit; return hit; };

/** Polished fins from terrace to terrace, one to every second joint: what one reads of the wall from any side. */
function fins(k, ring, top, tiers) {
  const L = [0]; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); });
  for (let s = 1.4, i = 0; s < L[L.length - 1]; s += 2.8) {
    while (L[i + 1] < s) i++;
    const a = ring[i], b = ring[(i + 1) % ring.length], l = L[i + 1] - L[i], t = (s - L[i]) / l, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-d[1], d[0]], p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], x = p[0] + n[0] * 0.9, z = p[1] + n[1] * 0.9;
    const mx = (a[0] + b[0]) / 2 + n[0] * 0.9, mz = (a[1] + b[1]) / 2 + n[1] * 0.9, from = Math.max(3, ...tiers.filter(([, r]) => r !== ring && (inside(r, x, z) || inside(r, mx, mz))).map(([h]) => h)); if (from > top - 6) continue;
    const q = (u, w) => [p[0] + d[0] * u + n[0] * w, p[1] + d[1] * u + n[1] * w];
    k.use({ ...STEEL, tint: '#dfe4e8', ...(from > 20 ? { crown: [WHITE, from, 17] } : {}) }); const rows = Math.max(1, Math.round((top - from) / 60));
    k.wall(q(-0.07, 0), q(-0.07, 0.42), from, top, { rows }); k.wall(q(-0.07, 0.42), q(0.07, 0.42), from, top, { rows }); k.wall(q(0.07, 0.42), q(0.07, 0), from, top, { rows });
  }
}
export default function build(k) {
  const near = k.lod === 0, tiers = TIERS.map(([top, ring]) => [top, ccw(k.lod > 1 ? ring.filter((_, i) => i % 2 === 0 || ring.length < 8) : round(ring, near ? 3 : 1))]);
  k.solid('podium', () => { k.use({ sheet: 'granite', tint: '#a79c8c' }).prism(circle(62, 48), -3, 1.2); k.use({ facade: 'curtain', tint: '#9db0bd', seed: 7, storey: 5 }).prism(circle(40, near ? 48 : 16), 1.2, 13, { roof: { sheet: 'granite', tint: '#9a9184' } }); });
  tiers.forEach(([top, ring], t) => k.solid(`tier${t}`, () => {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05) return;
      // What stands before this piece of wall hides it up to its own terrace.
      const x = (a[0] + b[0]) / 2 - ((b[1] - a[1]) / l) * 0.9, z = (a[1] + b[1]) / 2 + ((b[0] - a[0]) / l) * 0.9, from = Math.max(-2, ...tiers.filter(([h, r]) => r !== ring && inside(r, x, z)).map(([h]) => h - 0.3)); if (from >= top) return;
      const terrace = from > 20 ? [from + 5, from + 12, from + 24, from + 42] : [], cuts = [from, ...(k.lod > 1 ? [340] : [...PLANT.flat(), ...terrace]).filter((y) => y > from + 0.5 && y < top - 0.5).sort((p, q) => p - q), top], light = from > 20 ? { crown: [WHITE, from, 17] } : {};
      for (let c = 0; c + 1 < cuts.length; c++) {
        const [y0, y1] = [cuts[c], cuts[c + 1]], plant = k.lod < 2 && PLANT.some(([p, q]) => y0 >= p - 0.1 && y1 <= q + 0.1);
        if (plant) k.use({ sheet: 'louvres', tint: '#626b72', ...light }).wall(a, b, y0, y1); else k.use({ ...GLASS, raised: y0 > 3, ...light }).wall(a, b, y0, y1);
      }
    });
    if (near) fins(k, ring, top, tiers);
    k.use(ROOF).cap(ring, top - (near ? 1.1 : 0)); if (near) k.use(STEEL).walls(inset(ring, 0.25).reverse(), top - 1.1, top);
  }));
  // The spire: tubes that slide out of each other, polished, washed with light from its foot.
  k.solid('spire', () => k.use({ ...STEEL, crown: [0.8, 700, 60] }).lathe([[5.4, 700], [5.4, 713], [4.3, 716], [4.3, 737], [3.3, 740], [3.3, 763], [2.3, 766], [2.3, 788], [1.4, 791], [1.2, 811], [0.35, 814], [0.2, 828]], { sides: [20, 10, 6][k.lod] }));
  if (k.lod) return;
  k.point([0, 828.5, 0], '#ff2a12', { power: 2.4, kind: 1, size: 0.5 });
  for (const y of [360, 545, 700]) for (const a of [67, 187, 307]) { const r = y > 600 ? 7 : y > 500 ? 13 : 24; k.point([Math.sin(a * Math.PI / 180) * r, y + 2, -Math.cos(a * Math.PI / 180) * r], '#ffffff', { power: 1.4, kind: 2, size: 0.5 }); }
}
