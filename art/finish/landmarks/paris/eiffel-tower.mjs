import { add, ccw, circle, inset, rect } from '../kit.mjs';
import { along } from '../lattice.mjs';
import { laced, open } from '../span.mjs';

/**
 * Eiffel Tower, Koechlin, Nouguier, Sauvestre and Eiffel 1889. Sources: Wikipedia (330 m to the tip, 300 m of architecture, base
 * 125 m square, top platform at 276 m, three shades of paint darkest at the foot, 20,000 bulbs that sparkle five minutes on the
 * hour, searchlights on top); toureiffel.paris (platforms at 57, 115 and 276 m, 336 projectors of golden light inside the frame);
 * arches 74 m wide with their crown 39 m up. Platforms, pillar feet, pavilions, hole in the first floor, widths of the pillars at
 * each floor and the bearing (45 degrees): the map's building parts. The sides follow x and z here.
 */
const H = along([[0, 62.4], [57.6, 33], [115.7, 18.6], [130, 16.2], [150, 13.5], [170, 11.4], [190, 9.7], [210, 8.3], [230, 7.1], [250, 6.1], [276, 5]]); // half the outer side
const W = along([[0, 25], [57.6, 14.6], [115.7, 10.4], [182, 10.2]]); // width of a pillar
const JOIN = 182, FLOOR1 = 57.6, FLOOR2 = 115.7, FLOOR3 = 276;
const PILLAR = [3.6, 14.5, 25.4, 36, 46, 54, 61, 72, 83, 94, 104, 112.6, 120, 130, 139.5, 148.6, 157.2, 165.6, 173.8, JOIN], SHAFT = [JOIN, 189, 196, 203, 210, 216.6, 223, 229.4, 235.6, 241.6, 247.4, 253, 258.4, 263.6, 268.6];
const tint = (y) => (y < 60 ? '#7d6a54' : y < 140 ? '#8a765d' : '#97826a'), lit = (y) => [0.9 - 0.25 * (y > 200), -60, 500], paint = (y) => ({ tint: tint(y), lit: lit(y) });
const CORNERS = [[1, 1], [1, -1], [-1, -1], [-1, 1]], RING = [[0, 0], [1, 0], [1, 1], [0, 1]], STONE = { sheet: 'ashlar', tint: '#b9ad97' };

export default function build(k) {
  const near = k.lod === 0, steel = (y) => k.use({ sheet: 'steel', ...paint(y) }), rod = (a, b, w, y, h = w * 0.55, up = [0, 1, 0]) => laced(k, a, b, w, h, { up, paint: tint(y), lit: lit(y) });
  const at = (s, u, y) => [s[0] * (H(y) - u[0] * W(y)), y, s[1] * (H(y) - u[1] * W(y))];
  CORNERS.forEach((s, c) => {
    k.solid(`foot${c}`, () => k.use(STONE).box(26.4, 9, 26.4, [s[0] * 48.8, -5, s[1] * 48.8]));
    k.solid(`pillar${c}`, () => {
      const levels = near ? PILLAR : k.lod > 1 ? [3.6, 55, 113, 145, JOIN] : [3.6, 28, 54, 61, 87, 112.6, 120, 135, 150, 166, JOIN];
      for (let i = 0; i + 1 < levels.length; i++) {
        const [y0, y1] = [levels[i], levels[i + 1]], ym = (y0 + y1) / 2, bar = ym < 58 ? 1.1 : ym < 116 ? 0.85 : 0.62;
        for (let j = 0; j < 4; j++) {
          const p = RING[j], q = RING[(j + 1) % 4], a0 = at(s, p, y0), b0 = at(s, q, y0), a1 = at(s, p, y1), b1 = at(s, q, y1);
          steel(ym).beam(a0, a1, bar * (near ? 1 : 1.25), bar * (near ? 1 : 1.25), { up: [s[0], 0, s[1]] });
          if (!near) { open(k, [a0, b0, b1, a1], { sheet: 'lattice', paint: tint(ym), nv: Math.max(1, Math.round((y1 - y0) / W(ym))), lit: lit(ym) }); continue; }
          rod(a0, b1, bar * 1.15, ym); rod(b0, a1, bar * 1.15, ym); rod(a1, b1, bar * 1.1, ym);
          if (ym < 116) { const m0 = add(a0, a1).map((v) => v / 2), m1 = add(b0, b1).map((v) => v / 2); steel(ym).beam(m0, m1, bar * 0.4); }
        }
      }
    });
  });
  // Above the junction one shaft of four posts; the lifts run up its middle from the second floor.
  k.solid('shaft', () => {
    const levels = near ? SHAFT : k.lod > 1 ? [JOIN, 222, 268.6] : [JOIN, 200, 222, 245, 268.6];
    for (let i = 0; i + 1 < levels.length; i++) for (let c = 0; c < 4; c++) {
      const [y0, y1] = [levels[i], levels[i + 1]], ym = (y0 + y1) / 2, P = CORNERS[c], Q = CORNERS[(c + 1) % 4], w = (g, y) => [g[0] * H(y), y, g[1] * H(y)], a0 = w(P, y0), b0 = w(Q, y0), a1 = w(P, y1), b1 = w(Q, y1);
      steel(ym).beam(a0, a1, 0.85, 0.85, { up: [P[0], 0, P[1]] });
      if (!near) { open(k, [b0, a0, a1, b1], { sheet: 'lattice', paint: tint(ym), nv: Math.max(1, Math.round((y1 - y0) / (2 * H(ym)))), lit: lit(ym) }); continue; } rod(a0, b1, 0.7, ym); rod(b0, a1, 0.7, ym); rod(a1, b1, 0.75, ym);
    }
    if (near) { for (const [x, z] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) for (let y = 121; y < 270; y += 50.4) rod([x, y, z], [x, y + 50.4, z], 1.1, y + 25, 1.1); for (let i = 12; i < 19; i += 2) for (let c = 0; c < 4; c++) { const y = PILLAR[i], P = CORNERS[c], Q = CORNERS[(c + 1) % 4], g = H(y) - W(y); if (g > 0.6) rod([P[0] * (P[0] === Q[0] ? H(y) : g), y, P[1] * (P[1] === Q[1] ? H(y) : g)], [Q[0] * (P[0] === Q[0] ? H(y) : g), y, Q[1] * (P[1] === Q[1] ? H(y) : g)], 0.9, y); } }
  });
  for (let i = 0; i < 4; i++) k.at([0, 0, 0], i * 90, () => {
    // An arch under each side, leaning in with the pillars: a ribbon of lattice between two rims, more lattice up to the girder.
    k.solid(`arch${i}`, () => {
      const n = [30, 14, 6][k.lod], R0 = 37.1, R1 = 40.9, a0 = 0.25, p = (r, t) => { const a = a0 + (Math.PI - 2 * a0) * t, y = 1.9 + r * Math.sin(a); return [r * Math.cos(a), y, H(y) - 0.7]; }, top = 50;
      for (let j = 0; j < n; j++) {
        const [t0, t1] = [j / n, (j + 1) / n], q = [p(R0, t1), p(R0, t0), p(R1, t0), p(R1, t1)]; open(k, q, { sheet: 'lattice', paint: tint(30), nu: near ? 1 : 2, nv: 1, lit: lit(30) });
        if (k.lod < 2) { steel(30).beam(p(R0, t0), p(R0, t1), 0.9, 0.5, { up: [0, 0, 1] }); k.beam(p(R1, t0), p(R1, t1), 0.9, 0.45, { up: [0, 0, 1] }); }
        const [a, b] = [p(R1, t1), p(R1, t0)], edge = (x, y) => Math.max(-(H(y) - W(y)) - 1, Math.min(H(y) - W(y) + 1, x));
        if (Math.min(a[1], b[1]) > 27) open(k, [a, b, [edge(b[0], top), top, H(top) - 0.7], [edge(a[0], top), top, H(top) - 0.7]], { sheet: 'lattice', paint: tint(30), nu: 1, nv: Math.max(1, Math.round((top - (a[1] + b[1]) / 2) / 4)), lit: lit(30) });
      }
    });
    // The girders that carry the floors, with the frieze of names, and the brackets under it.
    k.solid(`girder${i}`, () => {
      const zone = (y0, y1, g0, g1, nu) => open(k, [[-g0, y0, g0], [g0, y0, g0], [g1, y1, g1], [-g1, y1, g1]], { sheet: 'lattice', paint: tint(y0), nu, nv: 1, lit: lit(y0) });
      zone(49.6, 54.2, H(49.6) - 0.3, H(54.2) - 0.2, 16); zone(108.6, 113, H(108.6) - 0.2, H(113) - 0.2, 9);
      const m = near ? 18 : 0, w = 70.4 / 18, holes = Array.from({ length: m }, (_, j) => { const x = -35.2 + (j + 0.5) * w, r = w * 0.38; return [[x - r, 51.3], [x + r, 51.3], ...[0, 1, 2, 3, 4, 5, 6].map((s) => [x + r * Math.cos((s * Math.PI) / 6), 53 + r * Math.sin((s * Math.PI) / 6)])]; });
      k.use({ sheet: 'steelwork', ...paint(50) }).plate([[-35.2, 51], [35.2, 51], [35.2, 57.9], [-35.2, 57.9]], holes, 0.3, { origin: [0, 0, 35.2] });
      if (near) { k.box(70.8, 0.35, 0.8, [0, 57.6, 35.2], { bottom: true }); k.box(70.8, 0.3, 0.6, [0, 54.6, 35.4], { bottom: true }); for (let x = -34.8; x <= 35; x += 1.45) k.use({ sheet: 'steel', ...paint(50) }).box(0.09, 1.2, 0.09, [x, 57.9, 35.2], { top: false }); k.box(70.4, 0.12, 0.12, [0, 59.1, 35.2], { bottom: true }); }
      k.use({ sheet: 'steelwork', ...paint(110) }).wall([-15.4, 20.1], [15.4, 20.1], 112.8, 116.4); k.wall([15.4, 20.1], [20.1, 15.4], 112.8, 116.4);
      if (near) { for (let x = -15; x <= 15.4; x += 1.45) k.use({ sheet: 'steel', ...paint(110) }).box(0.09, 1.2, 0.09, [x, 116.4, 20], { top: false }); k.box(30.8, 0.12, 0.12, [0, 117.6, 20], { bottom: true }); k.box(23, 0.12, 0.12, [0, 121.6, 14.2], { bottom: true }); }
    });
  });
  k.solid('floors', () => {
    const oct = (h, c) => ccw([[-h + c, h], [h - c, h], [h, h - c], [h, -h + c], [h - c, -h], [-h + c, -h], [-h, -h + c], [-h, h - c]]), DECK = { sheet: 'concrete', tint: '#8f8a80' }, UNDER = { sheet: 'floorbeams', ...paint(40) };
    k.use(DECK).cap(rect(70.4, 70.4), FLOOR1, { holes: [circle(14.7, near ? 20 : 8)] }); k.use(UNDER).cap(rect(70.4, 70.4), 54.4, { holes: [circle(14.7, near ? 20 : 8)], down: true }); k.use({ sheet: 'steelwork', ...paint(50) }).walls(circle(14.7, near ? 20 : 8).reverse(), 54.4, 58.8); if (near) k.walls(circle(14.9, 20), FLOOR1, 58.8);
    for (const yaw of [0, 90, 180]) k.at([0, 0, 0], yaw, () => { const r = rect(26, 13.2, 0, 0, 24.2); k.use({ sheet: 'panes', tint: '#ffd9a0', glow: 0.3, group: 1 }).walls(r, FLOOR1, 62.4); k.use({ sheet: 'steelwork', tint: '#5d463a', lit: 0.3 }).walls(inset(r, -0.4), 62.4, 63.8); k.cap(inset(r, -0.4), 62.4, { down: true }); k.use({ sheet: 'metal', tint: '#6e5f50' }).cap(inset(r, -0.4), 63.8); });
    k.use(DECK).cap(oct(20.1, 4.7), FLOOR2); k.use(UNDER).cap(oct(20.1, 4.7), 112.8, { down: true }); k.use({ facade: 'curtain', tint: '#6f5a46', seed: 7, storey: 4, bay: 2.4, lit: 0.25 }).prism(oct(13.6, 3), FLOOR2, 120.2, { roof: DECK });
  });
  // The top: the platform on its brackets, a gallery behind mesh, four ribs that carry the lantern, the mast.
  k.solid('head', () => {
    k.use({ sheet: 'steelwork', ...paint(270) }).taper(rect(10.6, 10.6), 268.6, rect(17.2, 17.2), 275); k.cap(rect(10.6, 10.6), 268.6, { down: true }); k.walls(rect(17.4, 17.4), 275, 276.4);
    k.use({ sheet: 'panes', tint: '#ffd59a', glow: 0.35, group: 1 }).walls(rect(16.6, 16.6), 276.4, 279); k.use({ sheet: 'steelwork', ...paint(270) }).walls(rect(17.2, 17.2), 279, 280); k.cap(rect(17.2, 17.2), 280);
    k.walls(rect(10.4, 10.4), 280, 284.4); k.cap(rect(11.4, 11.4), 284.4); if (near) for (let i = 0; i < 4; i++) k.at([0, 0, 0], i * 90, () => { for (let x = -8.4; x <= 8.5; x += 1.4) steel(270).box(0.1, 3.4, 0.1, [x, 280, 8.5], { top: false }); k.box(17.2, 0.14, 0.14, [0, 283.3, 8.5], { bottom: true }); });
    for (const [x, z] of CORNERS) { const path = Array.from({ length: 6 }, (_, j) => { const a = (j / 5) * (Math.PI / 2); return [x * (5.2 * Math.cos(a) + 1.1 * Math.sin(a)), 284.4 + 9.4 * Math.sin(a), z * (5.2 * Math.cos(a) + 1.1 * Math.sin(a))]; }); if (k.lod < 2) for (let j = 0; j < 5; j++) steel(280).beam(path[j], path[j + 1], 0.7, 0.45); }
    const n = [14, 8, 5][k.lod]; k.use({ sheet: 'steelwork', ...paint(290) }).lathe([[0.1, 293.4], [2.4, 293.4], [2.6, 294.2], [2.6, 297.6], [2.9, 298], [2.2, 299.4], [1.1, 300.4]], { sides: n }); k.use({ sheet: 'steel', tint: '#8d8476', lit: 0.5 }).lathe([[1.1, 300], [1.0, 309], [0.62, 309.6], [0.62, 319], [0.3, 319.6], [0.22, 330]], { sides: Math.min(n, 8) });
  });
  if (!near) return;
  // The bulbs of the sparkle, along the posts, the arches and the edges of the floors.
  const bulb = (p) => k.point(p, '#f3f6ff', { power: 2.6, kind: 3, size: 0.3 });
  for (const s of CORNERS) { for (const u of RING) for (let y = 6 + (u[0] + 2 * u[1]) * 0.8; y < JOIN; y += 3.4) bulb(at(s, u, y)); for (let y = JOIN; y < 274; y += 1.7) bulb([s[0] * H(y), y, s[1] * H(y)]); }
  for (let i = 0; i < 4; i++) k.at([0, 0, 0], i * 90, () => { for (let j = 1; j < 26; j++) { const a = 0.25 + ((Math.PI - 0.5) * j) / 26, y = 1.9 + 39 * Math.sin(a); bulb([39 * Math.cos(a), y, H(y)]); } for (let x = -34; x <= 34; x += 3.4) bulb([x, 57.9, 35.5]); for (let x = -15; x <= 15; x += 2.5) bulb([x, 116.5, 20.4]); for (let x = -8; x <= 8; x += 2) bulb([x, 280.2, 8.7]); });
  for (const kind of [6, 7, 8]) k.point([0, 296, 0], '#e8efff', { power: 1.2, kind, size: 1.6 }); // two beams that turn, and the lamp
  k.point([0, 330.4, 0], '#ff2a12', { power: 1.6, kind: 1, size: 0.4 });
}
