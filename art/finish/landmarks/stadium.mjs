import { circle } from './kit.mjs';

/** Rings of a stadium: an oval with half axes a (along x) and b, n corners. */
export const oval = (a, b, n) => circle(1, n).map(([x, z]) => [x * a, z * b]);
/** A band between two ovals at two heights each corner of its own: the way bowls, roofs and facades are built. */
export function band(k, ring0, y0, ring1, y1, { flip = false, uv } = {}) {
  const n = ring0.length, h = (y, i) => (typeof y === 'function' ? y(i) : y);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, q = [[ring0[i][0], h(y0, i), ring0[i][1]], [ring0[j][0], h(y0, j), ring0[j][1]], [ring1[j][0], h(y1, j), ring1[j][1]], [ring1[i][0], h(y1, i), ring1[i][1]]]; k.face(flip ? q.reverse() : q, uv?.(i)); }
}
/**
 * A bowl with a tensioned roof. s: { outer: [a, b], inner: [a, b] of the roof's hole, tiers: [[share from, share to, y0, y1, tint]],
 *   rim: height of the facade, roof: { edge, inner, ridge }, bays, ribs(k, ring), pitch: [length, width], skin }
 */
export function stadium(k, s) {
  const n = k.lod > 1 ? s.bays / 2 : s.bays, at = (t, g = 0) => oval(s.inner[0] + (s.outer[0] - s.inner[0]) * t + g, s.inner[1] + (s.outer[1] - s.inner[1]) * t + g, n);
  k.solid('bowl', () => {
    k.use({ sheet: 'concrete', tint: s.skin }); band(k, at(1, -7), -2, at(1, 0), s.rim); band(k, at(1, -0.9), s.rim, at(1, 0), s.rim, { flip: true });
    for (const [t0, t1, y0, y1, tint] of s.tiers) { k.use({ sheet: 'seats', tint }); band(k, at(t0), y0, at(t1), y1, { flip: true, uv: () => [[0, 0], [1, 0], [1, (y1 - y0) / 6], [0, (y1 - y0) / 6]].reverse() }); k.use({ sheet: 'concrete', tint: '#a8a49b' }); band(k, at(t0), y0 - 3, at(t0), y0, { flip: true }); }
    k.use({ sheet: 'pitch', tint: '#808080' }); const [L, W] = s.pitch; k.cap(oval(s.inner[0] + (s.outer[0] - s.inner[0]) * s.tiers[0][0], s.inner[1] + (s.outer[1] - s.inner[1]) * s.tiers[0][0], n), 0.1);
    if (k.lod < 2) { k.use({ sheet: 'plain', tint: '#e8ece6' }); const line = (x0, z0, x1, z1) => k.cap([[x0, z1], [x1, z1], [x1, z0], [x0, z0]], 0.16), w = 0.35, box = (x, z, dx, dz) => { line(x - dx, z - dz, x + dx, z - dz + w); line(x - dx, z + dz - w, x + dx, z + dz); line(x - dx, z - dz, x - dx + w, z + dz); line(x + dx - w, z - dz, x + dx, z + dz); }; box(0, 0, L / 2, W / 2); line(-w / 2, -W / 2, w / 2, W / 2); for (const e of [-1, 1]) box(e * (L / 2 - 8.25), 0, 8.25, 20.15), box(e * (L / 2 - 2.75), 0, 2.75, 9.15); const c = circle(9.15, 24), d = circle(9.15 - w, 24); k.cap(c, 0.16, { holes: [d] }); }
  });
  // the roof: cloth over radial cables, folded into ridges and valleys, between a ring of steel and a hole
  k.solid('roof', () => {
    const m = n * (k.lod ? 1 : 2), r = s.roof, ring = (t, g = 0) => oval(s.inner[0] + (s.outer[0] - s.inner[0]) * t + g, s.inner[1] + (s.outer[1] - s.inner[1]) * t + g, m), fold = (h) => (i) => h + (i % 2 ? 0 : r.ridge), cuts = k.lod ? [0, 1] : [0, 0.33, 0.66, 1];
    const y = (t) => r.inner + (r.edge - r.inner) * t - 2.2 * Math.sin(Math.PI * t);
    for (const flip of [true, false]) { k.use({ sheet: 'cloth', tint: s.cloth ?? '#d9d8d2', lit: 0.06 }); for (let i = 0; i + 1 < cuts.length; i++) band(k, ring(cuts[i] * 0.985), fold(y(cuts[i])), ring(cuts[i + 1] * 0.985), fold(y(cuts[i + 1])), { flip }); }
    k.use({ sheet: 'steelwork', tint: '#c9ccca' }); band(k, ring(1, -1.5), r.edge - 1.6, ring(1, -1.5), r.edge + 1.6); band(k, ring(1, -4), r.edge + 1.6, ring(1, -1.5), r.edge + 1.6, { flip: true }); band(k, ring(1, -4), r.edge - 1.6, ring(1, -1.5), r.edge - 1.6);
    if (k.lod) return;
    const hole = ring(0); k.use({ sheet: 'steel', tint: '#d6d8d6' });
    hole.forEach(([x, z], i) => { const [u, w] = hole[(i + 1) % m]; k.beam([x, y(0) - 4.5, z], [x, y(0) + 6, z], 0.35); for (const h of [-4.5, 6]) k.beam([x, y(0) + h, z], [u, y(0) + h, w], 0.3); });
    ring(0.985).forEach(([x, z], i) => { if (i % 2 === 0) k.wire([hole[i][0], y(0) + 6, hole[i][1]], [x, r.edge + 1.4, z], 0.06, '#e2e4e2'); });
  });
}
/**
 * An open stadium between two rings of the map: the field inside, the wall outside, decks of seats that step up between them.
 * s: { outer, field: rings [x, z]; middle: a point of the field; decks: [[share from, share to, y0, y1, y0 and y1 beyond the outfield]],
 *   wall: height [high side, low side], windows: its facade, louvres: height from which the wall is metal, seats, skin, roof: { from, to, y, face, drop },
 *   baseball: home: its plate, out: direction of centre field, reach: degrees each way from home that the high side covers; or gridiron: true }
 */
export function bowl(k, s) {
  const n = [96, 48, 24][k.lod], [mx, mz] = s.middle, rays = Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [Math.cos(a), -Math.sin(a)]; });
  const meets = (ring, [dx, dz]) => ring.reduce((far, p, i) => { const q = ring[(i + 1) % ring.length], ex = q[0] - p[0], ez = q[1] - p[1], det = dx * ez - dz * ex; if (Math.abs(det) < 1e-9) return far; const t = ((p[0] - mx) * ez - (p[1] - mz) * ex) / det, u = ((p[0] - mx) * dz - (p[1] - mz) * dx) / det; return u >= 0 && u <= 1 && t > far ? t : far; }, 0);
  const near = rays.map((r) => meets(s.field, r)), far = rays.map((r) => meets(s.outer, r)), at = (t, g = 0) => rays.map(([dx, dz], i) => { const d = near[i] + (far[i] - near[i]) * t + g; return [mx + dx * d, mz + dz * d]; });
  // 1 on the side of home plate, 0 beyond the outfield
  const high = rays.map(([dx, dz]) => { if (!s.home) return 1; const off = (Math.acos(Math.max(-1, Math.min(1, -(dx * s.out[0] + dz * s.out[1])))) * 180) / Math.PI, u = Math.min(1, Math.max(0, (s.reach + 7 - off) / 14)); return u * u * (3 - 2 * u); }), y = (low, up) => (i) => low + (up - low) * high[i % n];
  const SKIN = { sheet: 'limestone', tint: s.skin, lit: [0.12, 0, 14] }, CONCRETE = { sheet: 'concrete', tint: '#a9a59c' };
  k.solid('decks', () => {
    for (const [t0, t1, a, b, c, d] of s.decks) {
      const y0 = y(c, a), y1 = y(d, b); k.use({ sheet: 'seats', tint: s.seats }); band(k, at(t0), y0, at(t1), y1, { flip: true, uv: () => [[0, 0], [1, 0], [1, (b - a) / 6], [0, (b - a) / 6]].reverse() });
      k.use(CONCRETE); band(k, at(t0), (i) => y0(i) - 1.8, at(t0), y0, { flip: true }); if (a > 5 && k.lod < 2) band(k, at(t0), (i) => y0(i) - 1.8, at(t1), (i) => y1(i) - 2.4);
    }
    const last = s.decks[s.decks.length - 1], top = y(last[5], last[3]), rim = y(s.wall[1], s.wall[0]); k.use(CONCRETE); band(k, at(last[1]), rim, at(last[1]), top); band(k, at(last[1]), rim, at(1), rim, { flip: true });
  });
  k.solid('wall', () => { const rim = y(s.wall[1], s.wall[0]), foot = s.louvres ?? 1e3, ring = at(1); ring.forEach((p, i) => { const j = (i + 1) % n, h = Math.min(foot, rim(i)), g = Math.min(foot, rim(j)); if (s.windows && Math.abs(h - g) < 0.1) k.use(s.windows).wall(p, ring[j], -3, h); else k.use(SKIN).face([[p[0], -3, p[1]], [ring[j][0], -3, ring[j][1]], [ring[j][0], g, ring[j][1]], [p[0], h, p[1]]]); }); if (s.louvres) { k.use({ sheet: 'louvres', tint: '#b9bfc2', lit: [0.3, s.louvres, 30] }); band(k, at(1), foot, at(1, -1.5), rim); } });
  if (s.roof) k.solid('roof', () => { // a canopy over the last rows, its white face to the field
    const r = s.roof, up = high.map((h) => h > 0.97), a = at(r.from), b = at(r.to); for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (!up[i] || !up[j]) continue; const [p, q, u, v] = [a[i], a[j], b[j], b[i]].map(([x, z]) => [x, z]), P = (c, h) => [c[0], h, c[1]]; k.use({ sheet: 'metal', tint: '#dfe0dc' }).face([P(v, r.y), P(u, r.y), P(q, r.y + 0.6), P(p, r.y + 0.6)]); k.face([P(p, r.y), P(q, r.y), P(u, r.y - 0.5), P(v, r.y - 0.5)]); k.use({ sheet: 'steel', tint: r.face, lit: 0.3 }).face([P(q, r.y - r.drop), P(p, r.y - r.drop), P(p, r.y + 0.6), P(q, r.y + 0.6)]); }
  });
  k.solid('field', () => {
    const flat = (ring, h) => k.cap(ring, h); k.use({ sheet: 'plain', tint: s.home ? '#8a5d3d' : '#5d6266' }); flat(at(0), 0.1); k.use({ sheet: 'pitch', tint: '#808080' }); flat(at(0, s.home ? -4.5 : -3), 0.16); if (k.lod > 1) return;
    if (s.home) {
      const [hx, hz] = s.home, [ox, oz] = s.out, along = (f, c) => [hx + ox * f - oz * c, hz + oz * f + ox * c], D = Math.SQRT1_2, DIRT = { sheet: 'plain', tint: '#94633f' }, disc = (f, r) => circle(r, 20, ...along(f, 0));
      const arc = Array.from({ length: 17 }, (_, i) => { const a = (-73 + (i * 146) / 16) * (Math.PI / 180); return along(18.4 + 29 * Math.cos(a), 29 * Math.sin(a)); }); k.use(DIRT); flat([along(-1.5, 0), ...arc].reverse(), 0.2);
      k.use({ sheet: 'pitch', tint: '#808080' }); const e = 24.6 * D; flat([along(3.2, 0), along(3.2 + e, e), along(3.2 + 2 * e, 0), along(3.2 + e, -e)].reverse(), 0.24); k.use(DIRT); flat(disc(0, 4), 0.28); flat(disc(18.4, 2.7), 0.28);
    } else if (s.gridiron) {
      k.use({ sheet: 'plain', tint: '#e8ebe6' }); const line = (x0, z0, x1, z1) => flat([[x0, z1], [x1, z1], [x1, z0], [x0, z0]], 0.2); for (let i = 0; i <= 20; i++) line(-24.4, -45.72 + i * 4.572 - 0.12, 24.4, -45.72 + i * 4.572 + 0.12); for (const t of [-1, 1]) line(24.4 * t - 0.6, -54.9, 24.4 * t + 0.6, 54.9), line(-24.4, 54.9 * t - 0.6, 24.4, 54.9 * t + 0.6); k.use({ sheet: 'plain', tint: '#2f4f86' }); line(-23.8, 46, 23.8, 54.3); line(-23.8, -54.3, 23.8, -46);
    }
  });
}
