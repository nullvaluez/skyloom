import { PIECE } from '../kit.js';

/**
 * What stands on a folded roof (folded.js): dormers in its steep part, chimney
 * walls on the party walls and between the houses of a long front.
 *
 * put(kind, x, y, h, yaw, scale, rgb) in metres from the plan's first corner;
 * r(k): a stable draw 0..1; look: atlas/city-look.js `roof`; lots(edge): distances
 * along a long front at which one house ends and the next begins.
 */
export function dressFolded(roof, look, { put, r, lots, tint }) {
  const { eave, rise, plan, party, faces } = roof, stack = PIECE[look.stack ?? 'chimney'], area2 = (q) => { let a = 0; for (let i = 0, j = q.length - 1; i < q.length; j = i++) a += q[j][0] * q[i][1] - q[i][0] * q[j][1]; return a; };
  /** Distance from the eaves of a point of the plan, by the slope that covers it. */
  const depth = (x, y) => {
    for (const f of faces) { let hit = false; const p = f.pts; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[j][1] > y !== p[i][1] > y && x < ((p[i][0] - p[j][0]) * (y - p[j][1])) / (p[i][1] - p[j][1]) + p[j][0]) hit = !hit; if (hit) { const a = p[0], b = p.at(-1), c = p.find((q) => q[2] > a[2] + 0.01); if (!c) return null; const n = (q) => -f.dy * q[0] + f.dx * q[1]; return a[2] + ((n([x, y]) - n(a)) / Math.max(1e-6, n(c) - n(a))) * (c[2] - a[2]); } }
    return null;
  };
  /** A chimney wall where the slope is so high that it stands clear of the street; long ones on the ridge, short ones beside it. */
  const wallOn = (x, y, yaw, k, sink = 0.45) => { const t = depth(x, y); if (t === null || t < 0.8) return false; const long = r(k) < (look.long ?? 1); put(long ? stack : PIECE.chimney, x, y, eave + rise(t) - (long ? sink : sink + 0.25), yaw, 0.84 + 0.26 * r(k + 0.5), tint); return true; };
  let made = 0;
  plan.forEach((ring, q) => { const out = area2(ring) > 0 === (q === 0) ? 1 : -1; ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, nx = -out * uy, ny = out * ux, k = 40 * q + i; // nx, ny: inward
    if (party[q][i]) { // along a party wall, one chimney wall to some six metres
      if (l < 4 || made > 16) return;
      const n = Math.max(1, Math.round(l / (look.every ?? 6.2)));
      for (let j = 0; j < n; j++) { if (r(300 + k * 9 + j) > (look.stacks ?? 0.9)) continue; const s = ((j + 0.5 + 0.24 * (r(340 + k * 7 + j) - 0.5)) / n) * l; if (wallOn(a[0] + ux * s + nx * 0.32, a[1] + uy * s + ny * 0.32, Math.atan2(uy, ux), 380 + k * 5 + j)) made++; }
      return;
    }
    if (look.dormers && roof.run && l > 4.6) { // over the windows of streets and courts
      const step = look.dormers, n = Math.min(16, Math.floor((l - 1.8) / step));
      for (let j = 0; j < n; j++) { const s = 0.9 + ((l - 1.8) * (j + 0.5)) / n; put(PIECE.dormer, a[0] + ux * s + nx * 0.12, a[1] + uy * s + ny * 0.12, eave + 0.2, Math.atan2(-nx, ny), 0.92, [0.6, 0.6, 0.6]); }
    }
    if (l > 17) for (const s of lots(a, ux, uy, l)) for (const deep of [3.1, 6.6]) { if (r(500 + k * 11 + Math.round(s) * 3 + deep) < 0.9) wallOn(a[0] + ux * s + nx * deep, a[1] + uy * s + ny * deep, Math.atan2(ny, nx), 700 + k * 7 + Math.round(s) + deep); }
  }); });
}
