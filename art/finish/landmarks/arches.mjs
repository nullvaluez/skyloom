import { open, level, profile, streetLamps } from './span.mjs';
import { ccw, circle, rect } from './kit.mjs';

/**
 * A bridge on arches from its numbers. Frame: x along it, y above the water, z to the right.
 * s: { spans: widths of the openings, pier: width of a pier, wide, deck: [[x, y]...] road above the water, spring: where the arches
 *      start, thick: road over the crown, kind: 'stone' | 'iron' | 'girder', stone: { sheet, tint }, paint: colour of iron, lanes,
 *      walk: width of a footway, nose: 'point' | 'round' | 'tower' (a bay over every pier) | null, parapet: 'wall' | 'rail',
 *      lamps: metres between street lamps, extra(k, { bays, deck, half, L }) }
 */
export function arched(k, s) {
  const near = k.lod === 0, n = s.spans.length, pier = s.pier ?? 3, half = s.wide / 2, L = s.spans.reduce((a, b) => a + b, 0) + pier * (n - 1), deck = profile(s.deck, 12), step = [6, 16, 60][k.lod], stone = { sheet: 'ashlar', tint: '#c3b79f', ...s.stone }, lit = { ...stone, lit: 0.03 }, top = s.parapet === 'rail' ? 0.25 : 1.05, spring = s.spring ?? 2.2, thick = s.thick ?? 1.3, walk = s.walk ?? 3;
  let x = -L / 2; const bays = s.spans.map((w) => { const b = [x, x + w]; x += w + pier; return b; }), END = 9;
  k.solid('deck', () => { level(k, deck, -L / 2 - END, L / 2 + END, half - 0.3, step, { roads: [[-half + walk, half - walk, s.lanes ?? 3]], walks: [[-half + 0.35, -half + walk], [half - walk, half - 0.35]], deep: 0.7, paint: s.paint ?? stone.tint, rail: s.parapet === 'rail' ? 1.05 : 0 }); });
  bays.forEach(([a, b], i) => k.solid(`bay${i}`, () => {
    const c = (a + b) / 2, crown = deck(c) - thick, m = [near && b - a > 40 ? 24 : 16, 8, 4][k.lod], x0 = i ? a - pier / 2 : a - END, x1 = i < n - 1 ? b + pier / 2 : b + END;
    const arc = Array.from({ length: m + 1 }, (_, j) => { const t = Math.PI * (1 - j / m); return [c + ((b - a) / 2) * Math.cos(t), spring + (crown - spring) * Math.sin(t)]; });
    if (s.kind === 'girder' || s.kind === 'iron') {
      // iron springs from stone at both ends
      for (const [p, q] of [[x0, a], [b, x1]]) k.use(lit).prism([[p, half], [q, half], [q, -half], [p, -half]], -4, Math.min(deck(p), deck(q)) - 0.1);
      const paint = { sheet: 'steelwork', tint: s.paint, lit: 0.05 }, ribs = near ? Math.max(3, Math.round(s.wide / 4.5)) : 3, at = (j, z) => [arc[j][0], arc[j][1], z];
      if (s.kind === 'girder') { const soffit = (u) => deck(u) - 1.0 - 2.4 * (Math.abs(u - c) / ((b - a) / 2)) ** 2, pts = Array.from({ length: m + 1 }, (_, j) => a + ((b - a) * j) / m); for (let r = 0; r < 3; r++) { const z = -half + 1.4 + (r * (s.wide - 2.8)) / 2; for (let j = 0; j < m; j++) k.use(paint).beam([pts[j], (soffit(pts[j]) + deck(pts[j]) - 0.7) / 2, z], [pts[j + 1], (soffit(pts[j + 1]) + deck(pts[j + 1]) - 0.7) / 2, z], 1.6, deck(pts[j]) - 0.7 - soffit(pts[j]), { sides: 'blr' }); } return; }
      for (let r = 0; r < ribs; r++) {
        const z = -half + 0.7 + (r * (s.wide - 1.4)) / (ribs - 1), side = r === 0 || r === ribs - 1; k.use(paint); for (let j = 0; j < m; j++) k.beam(at(j, z), at(j + 1, z), near ? 0.4 : 0.6, side ? 1.1 : 0.9);
        for (let j = 1; j < m; j += near ? 1 : 2) if (deck(arc[j][0]) - arc[j][1] > 1.7) k.beam([arc[j][0], arc[j][1], z], [arc[j][0], deck(arc[j][0]) - 0.7, z], 0.22);
        if (side && near) for (let j = 0; j < m; j++) { const [p, q] = [arc[j], arc[j + 1]], h = deck(c) - 0.75; if (h - Math.min(p[1], q[1]) > 1) open(k, z < 0 ? [[q[0], q[1], z], [p[0], p[1], z], [p[0], h, z], [q[0], h, z]] : [[p[0], p[1], z], [q[0], q[1], z], [q[0], h, z], [p[0], h, z]], { sheet: 'lattice', paint: s.paint, nu: 1, nv: 1, lit: 0.05 }); }
      }
      return;
    }
    const foot = -4, outline = [[x0, foot], [a, foot], ...arc, [b, foot], [x1, foot], [x1, deck(x1) + top], [x0, deck(x0) + top]];
    for (const t of [1, -1]) { const o = outline.map(([u, y]) => [t * u, y]); k.use(lit).plate(t > 0 ? o : o.reverse(), [], 0.45, { origin: [0, 0, t * (half - 0.22)], right: [t, 0, 0], back: k.lod < 2, rim: near }); }
    k.use({ ...stone, tint: s.vault ?? stone.tint, lit: 0.03 }); for (let j = 0; j < m; j++) k.face([[arc[j][0], arc[j][1], -half], [arc[j + 1][0], arc[j + 1][1], -half], [arc[j + 1][0], arc[j + 1][1], half], [arc[j][0], arc[j][1], half]]);
    for (const [u, t] of [[a, 1], [b, -1]]) k.face(t > 0 ? [[u, foot, half], [u, foot, -half], [u, spring, -half], [u, spring, half]] : [[u, foot, -half], [u, foot, half], [u, spring, half], [u, spring, -half]]);
    // the ring of cut stones round the opening
    if (near) for (const t of [1, -1]) for (let j = 0; j < m; j++) k.use(lit).beam([arc[j][0], arc[j][1] + 0.35, t * (half + 0.06)], [arc[j + 1][0], arc[j + 1][1] + 0.35, t * (half + 0.06)], 0.24, 0.75, { sides: t > 0 ? 'tbr' : 'tbl' });
  }));
  k.solid('piers', () => {
    for (let i = 0; i + 1 < n; i++) {
      const u = (bays[i][1] + bays[i + 1][0]) / 2, p = pier / 2; if (s.kind === 'iron' || s.kind === 'girder') k.use(lit).prism(rect(pier, s.wide - 0.4, 0, u, 0), -5, spring + 0.6);
      if (!s.nose || k.lod > 1) continue;
      for (const t of [1, -1]) {
        const z = t * (half - 0.1), up = spring + (deck(u) - spring) * 0.42;
        if (s.nose === 'round' || s.nose === 'tower') { const r = p * (s.nose === 'tower' ? 1.25 : 1), high = s.nose === 'tower' ? deck(u) + 1.05 : up, ring = Array.from({ length: near ? 9 : 5 }, (_, j) => { const a = (Math.PI * j) / (near ? 8 : 4); return [u + r * Math.cos(a), z + t * r * 0.9 * Math.sin(a)]; }); for (let j = 0; j + 1 < ring.length; j++) { const [q, w] = t > 0 ? [ring[j + 1], ring[j]] : [ring[j], ring[j + 1]]; k.use(lit).wall(q, w, -5, high); if (s.nose === 'round') k.face([[q[0], high, q[1]], [w[0], high, w[1]], [u, high + p * 1.2, z]]); } if (s.nose === 'tower') { k.use({ sheet: 'concrete', tint: '#a39c8d' }).cap(ccw(ring), deck(u) + 0.15); } } else { const tip = [u, z + t * pier * 0.75], q = [[u - p, z], [u + p, z]]; for (const [g, h] of t > 0 ? [[q[0], tip], [tip, q[1]]] : [[q[1], tip], [tip, q[0]]]) { k.use(lit).wall(g, h, -5, up); k.face([[g[0], up, g[1]], [h[0], up, h[1]], [u, up + pier * 0.7, z]]); } }
      }
    }
  });
  s.extra?.(k, { bays, deck, half, L });
  if (!near) return;
  streetLamps(k, deck, -L / 2 + 4, L / 2 - 4, s.lamps ?? 24, [-half + 0.9, half - 0.9], { up: 5.2, color: '#ffd59a', power: 1.0, pool: 0.5 });
  k.use({ sheet: 'steel', tint: '#3c4540' }); for (let u = -L / 2 + 4, m = Math.max(1, Math.round((L - 8) / (s.lamps ?? 24))), i = 0; i <= m; i++) for (const t of [-1, 1]) k.lathe([[0.16, deck(u + ((L - 8) * i) / m)], [0.09, deck(u + ((L - 8) * i) / m) + 1], [0.06, deck(u + ((L - 8) * i) / m) + 4.9]], { sides: 5, cx: u + ((L - 8) * i) / m, cz: t * (half - 0.9) });
  // lamps at the water that light the vaults and the fronts
  for (const [a, b] of bays) { const c = (a + b) / 2, y = deck(c) - thick; for (const t of [-1, 1]) { for (const [u, g] of [[a + 0.8, 1], [b - 0.8, -1]]) k.lamp([u, spring + 0.2, t * half * 0.5], [u + g * (b - a) * 0.3, y, t * half * 0.4], { angle: 58, power: 0.35 }); k.lamp([a - 1, 1, t * (half + 7)], [a - 1, deck(a), t * half], { angle: 60, power: 0.9 }); } }
}
/** A disc on the front of every pier: the monogram of an emperor, a mask, a shield. */
export const medals = (r, surface) => (k, { bays, deck, half }) => { if (k.lod) return; for (let i = 0; i + 1 < bays.length; i++) for (const t of [1, -1]) k.at([(bays[i][1] + bays[i + 1][0]) / 2, deck(bays[i][1]) - 1.2 - r, t * (half + 0.12)], t > 0 ? 0 : 180, () => k.use(surface).plate(circle(r, 16).map(([x, z]) => [x, -z]), [], 0.35, { back: false })); };
