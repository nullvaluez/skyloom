import { add, cross, mix, sub, unit } from './kit.mjs';

/**
 * A tower of steel lattice on four legs, from its numbers. s: { levels: heights of the struts, half(y): half the side
 * of the square, leg(y): width of a corner column, bar(y): thickness of its angles, paint(y): surface (sheet left out),
 * brace(y): how the open part of a side is filled there: 'x', 'k' or null, tie(y): thickness of those bars }.
 * Near every bar is there; in the middle a panel with holes; far away whole sides are one panel.
 */
export function latticeTower(k, s) {
  const { levels, half, leg, bar, paint } = s, corner = [[1, 1], [1, -1], [-1, -1], [-1, 1]], N = levels.length - 1;
  const steel = (y) => k.use({ sheet: 'steel', ...paint(y) }), panel = (q, sheet, nu, nv, y) => { k.use({ sheet, ...paint(y) }); const uv = [[0, 0], [nu, 0], [nu, nv], [0, nv]]; k.face(q, uv); k.face([q[1], q[0], q[3], q[2]], [uv[1], uv[0], uv[3], uv[2]]); };
  if (k.lod > 1) { // four sides, a few panels high
    for (let i = 0; i < N; i += 3) { const y0 = levels[i], y1 = levels[Math.min(N, i + 3)]; for (let c = 0; c < 4; c++) { const [a, b] = [corner[c], corner[(c + 1) % 4]], at = (q, y) => [q[0] * half(y), y, q[1] * half(y)]; if (s.brace((y0 + y1) / 2)) panel([at(b, y0), at(a, y0), at(a, y1), at(b, y1)], 'lattice', 3, 3, (y0 + y1) / 2); else for (const [p, r] of [[a, b], [b, a]]) { const w = (y) => leg(y) / (2 * half(y)), m = (y) => mix(at(p, y), at(r, y), w(y)), q = [at(p, y0), m(y0), m(y1), at(p, y1)]; panel(p === b ? q : [q[1], q[0], q[3], q[2]], 'lattice', 1, 3, (y0 + y1) / 2); } } }
    return;
  }
  for (let i = 0; i < N; i++) {
    const [y0, y1] = [levels[i], levels[i + 1]], ym = (y0 + y1) / 2, t = bar(ym);
    corner.forEach(([sx, sz], c) => {
      // a corner column: four angles, crossed bars on its four sides
      const at = (u, v, y) => [sx * (half(y) - u * leg(y)), y, sz * (half(y) - v * leg(y))], ring = [[0, 0], [1, 0], [1, 1], [0, 1]];
      if (k.lod) { for (let j = 0; j < 4; j++) { const p = ring[j], q = ring[(j + 1) % 4]; panel([at(...p, y0), at(...q, y0), at(...q, y1), at(...p, y1)], 'xbrace', 1, Math.max(1, Math.round((y1 - y0) / leg(ym))), ym); } } else {
        const rows = Math.max(1, Math.round((y1 - y0) / (leg(ym) * 1.15)));
        for (const p of ring) steel(ym).beam(at(...p, y0), at(...p, y1), t, t, { up: [sx, 0, sz] });
        for (let j = 0; j < 4; j++) { const p = ring[j], q = ring[(j + 1) % 4]; for (let r = 0; r < rows; r++) { const a = y0 + ((y1 - y0) * r) / rows, b = y0 + ((y1 - y0) * (r + 1)) / rows; steel(ym).beam(at(...p, a), at(...q, b), t * 0.45); k.beam(at(...q, a), at(...p, b), t * 0.45); k.beam(at(...p, b), at(...q, b), t * 0.5); } }
      }
      // the side between this column and the next
      const [ex, ez] = corner[(c + 1) % 4], inner = (q, o, y) => [q[0] * half(y) - (q[0] - o[0]) / 2 * leg(y), y, q[1] * half(y) - (q[1] - o[1]) / 2 * leg(y)], A = [sx, sz], B = [ex, ez], a0 = inner(A, B, y0), b0 = inner(B, A, y0), a1 = inner(A, B, y1), b1 = inner(B, A, y1), form = s.brace(ym), w = s.tie(ym);
      if (!form) return;
      if (k.lod) return panel([b0, a0, a1, b1], 'xbrace', 1, 1, ym);
      const n = unit(cross(sub(a0, b0), sub(a1, a0))), rod = (p, q, d) => steel(ym).beam(p, q, d, d, { up: n });
      if (form === 'x') { rod(a0, b1, w); rod(b0, a1, w); } else { const m = mix(a1, b1, 0.5); rod(a0, m, w); rod(b0, m, w); }
      rod(a1, b1, w * 1.2); if (s.girder?.(y1)) { const d = s.girder(y1), p = add(a1, [0, -d, 0]), q = add(b1, [0, -d, 0]); rod(p, q, w); const m = Math.max(2, Math.round(Math.hypot(...sub(b1, a1)) / d)); for (let j = 0; j < m; j++) rod(mix(j % 2 ? a1 : p, j % 2 ? b1 : q, j / m), mix(j % 2 ? p : a1, j % 2 ? q : b1, (j + 1) / m), w * 0.6); }
    });
  }
}
/** A value along rows of [y, value], straight between them. */
export const along = (rows) => (y) => { let i = 0; while (i < rows.length - 2 && y > rows[i + 1][0]) i++; const [a, b] = [rows[i], rows[i + 1]], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * t; };
/** The same without corners: a spline through the rows. */
export const smoothly = (rows) => { const f = along(rows); return (y) => [-1, -0.5, 0, 0.5, 1].reduce((s, t, i) => { const e = Math.min(rows[rows.length - 1][0] - y, y - rows[0][0], 9); return s + f(y + t * Math.max(0, e)) * [1, 2, 3, 2, 1][i]; }, 0) / 9; };
