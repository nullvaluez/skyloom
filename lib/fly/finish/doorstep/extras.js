import { CHIMNEY, FORM, MARK } from '../homes/row.js';
import { heightAt } from './masses.js';
import { foremost, lowest, mid, r2, slotAt } from './walls.js';

/** What stands on a house and hangs from it (facts.js says what H is): chimney, dormers, a bay window, downpipes, what comes out of the roof, the deck behind it. Pure. */
const half = (a) => a.map(r2);

/** The chimney of the rows. */
export function chimney(H) {
  const { R, F, main } = H, at = R.chimney, back = !!(R.form & FORM.back), { dice } = R; if (!at) return; const ridge = F + R.H + 0.13 + ((R.form & FORM.hip ? Math.min(R.W, R.D) : back ? R.W : R.D) / 2) * R.pitch, slot = R.dice(3.7) < 0.35 && at < 3 && H.wood ? 'wall' : 'stack';
  if (at === CHIMNEY.left || at === CHIMNEY.right) { // before the end wall, from the ground up
    const s = at === CHIMNEY.left ? -1 : 1, x = s < 0 ? main.x0 - 0.26 : main.x1 + 0.26, z = -R.D * (0.08 + 0.1 * dice(13)); if (H.masses.some((m) => m !== main && x > m.x0 - 0.7 && x < m.x1 + 0.7 && z > m.z0 - 0.9 && z < m.z1 + 0.9)) return;
    H.things.push({ stack: [r2(x - 0.3), r2(z - 0.62), r2(x + 0.3), r2(z + 0.62)], y: r2(ridge + (back ? 0.4 : 0.8)), slot }); return;
  }
  const u = dice(5) - 0.5, [x, z] = back ? [-0.25, R.D * u * 0.5] : [R.W * u * 0.5, at === CHIMNEY.rear ? -R.D * 0.28 : -0.25]; if (heightAt(main, x, z) < 0) return;
  H.things.push({ stack: [r2(x - 0.45), r2(z - 0.33), r2(x + 0.45), r2(z + 0.33)], y: r2(Math.max(ridge, ...H.masses.map((m) => heightAt(m, x, z))) + 0.8), slot, inside: true });
}

/** Dormers of the rows: small gables in the slope to the street. */
export function dormers(H) {
  const { R, F } = H, { W, D, H: high, pitch } = R, n = R.dormers, w = R.dormerW; if (!n || w < 0.9 || R.form & (FORM.back | FORM.hip)) return;
  for (let i = 0; i < n; i++) {
    const zf = D / 2 - 0.5, foot = high + 0.5 * pitch, top = foot + 1.42, back = D / 2 - (top + (w / 2) * 0.85 - high) / Math.max(0.2, pitch) - 0.2, x = ((i - (n - 1) / 2) * W) / (n + 0.5); if (H.masses.some((m) => m !== H.main && x + w / 2 > m.x0 - 0.6 && x - w / 2 < m.x1 + 0.6 && heightAt(m, Math.min(m.x1, Math.max(m.x0, x)), zf) > F + foot)) continue;
    H.extra.push({ id: `dormer${i}`, at: half([x - w / 2 - 0.16, back, x + w / 2 + 0.16, zf + 0.16]), eave: r2(F + top + 0.13 - 0.16 * 0.85), slope: { l: 0.85, r: 0.85 }, over: { l: 0.16, r: 0.16, f: 0.16, b: 0 }, foot: r2(F + foot - 0.4), gutter: false, walls: { zones: [[99, 'gable']], boards: H.wood ? 0.08 : 0, frieze: 0.09 }, holes: { f: [{ x: r2(x), y: r2(F + foot + 0.2), w: r2(Math.min(0.86, w - 0.62)), h: 0.98, bars: [2, 1], trim: 'none' }] } });
  }
}

/** A bay window with a small roof of its own. */
export function bay(H) {
  const { R, F, main } = H, { x, w } = R.bay, a = r2(w * 0.31), b = r2(w / 2), z = main.z1, at = foremost(H.masses, x, F + 1); if (!at || at[1] !== main || x - b < main.x0 + 0.4 || x + b > main.x1 - 0.4 || (H.at && Math.abs(H.at.x - x) < b + 1) || (H.porch && x + b > H.porch.x0 - 0.4 && x - b < H.porch.x1 + 0.4) || H.masses.some((m) => m !== main && x + b > m.x0 - 0.5 && x - b < m.x1 + 0.5 && m.z1 > z - 0.1)) return;
  const slot = slotAt(H, main, 'f'), side = { bars: [2, 1], trim: 'none', deep: 0.03 }, foot = r2(F + 0.35), high = 1.5, y = r2(F + 0.62), l = Math.hypot(b - a, 0.62), ring = [[x - a, z + 0.62], [x + a, z + 0.62], [x + b, z], [x + b, z - 0.4], [x - b, z - 0.4], [x - b, z]].map(half);
  H.extra.push({ id: 'bay', ring, eave: r2(F + 2.45), slope: [0.7, 0.7, undefined, undefined, undefined, 0.7], over: [0.1, 0.1, 0, 0, 0, 0.1], foot, gutter: false, walls: { zones: [[99, slot]], boards: 0, frieze: 0.06 }, holes: { 0: [{ x: r2(x), y, w: r2(2 * a - 0.36), h: high, ...side, bars: [3, 1] }], 1: [{ x: r2(l / 2 - 0.05), y, w: r2(Math.min(0.5, l - 0.3)), h: high, ...side }], 5: [{ x: r2(l / 2 + 0.05), y, w: r2(Math.min(0.5, l - 0.3)), h: high, ...side }] } }); H.bay = [x - b - 0.1, z - 0.3, x + b + 0.1, z + 0.72, F + 3];
}

/** A downpipe at the outer end of every gutter, on the wall it hangs before; where a lower roof lies under it, it ends there. */
export function gutters(H) {
  const { walls: W, things } = H, pipe = (w, u, y) => { for (let h = Math.max(0.4, (w.m.foot ?? 0) + 0.1); h < y - 0.3; h += 0.45) for (const v of [u - 0.07, u + 0.07]) if (!W.free(w, v, h, h + 0.4, [0.02, 0.09])) return false; return true; };
  for (const w of W.list) {
    const e = w.m[w.s]; if (!e.t || e.over < 0.2 || w.b - w.a < 2.4) continue;
    for (const [u, s] of [[w.a, 1], [w.b, -1]]) {
      const v = u + s * 0.17, y = e.y - 0.11, [x, z] = W.spot(w, v, e.over + 0.05), n = { f: [0, 1], b: [0, -1], r: [1, 0], l: [-1, 0] }[w.s]; if (Math.abs(heightAt(w.m, ...W.spot(w, v, e.over - 0.01)) - e.y) > 0.05 || (w.m.foot ?? 0) > 1 || !pipe(w, v, y) || w.put.some((q) => v > q[0] - 0.08 && v < q[1] + 0.08)) continue;
      if (things.some((t) => t.spout && Math.hypot(t.spout[0] - x, t.spout[2] - z) < 1.2)) continue; if (H.porch && w.s === 'f' && v > H.porch.x0 - 0.1 && v < H.porch.x1 + 0.1 && w.at < H.porch.z) continue; things.push({ spout: [r2(x), r2(y), r2(z)], n, wall: r2(e.over + 0.05) }); W.lay(w, v, 0.07, 0, y); if (w.b - w.a < 7) break;
    }
  }
}

/** What stands out of the roof, and the deck behind the house. */
export function roofThings(H) {
  const { R, F, main, things } = H, { own, dice, W, D } = R, clear = (x, z) => { const y = heightAt(main, x, z); return y > 0 && !H.masses.some((m) => m !== main && heightAt(m, x, z) > y - 0.6) && !things.some((t) => t.stack && x > t.stack[0] - 0.6 && x < t.stack[2] + 0.6 && z > t.stack[1] - 0.6 && z < t.stack[3] + 0.6); };
  const back = main.b.t > 0; for (const [i, u] of [-0.24, 0.1, 0.3].entries()) { const x = r2(W * (u + 0.08 * own(20 + i))), z = r2(back ? -D * (0.16 + 0.07 * i) : -D * 0.1 * i); if (clear(x, z)) things.push({ part: i === 1 ? 'boxvent' : 'vent', roof: [x, z] }); }
  if (R.marks & MARK.deck) { const wide = Math.min(W * 0.45, 5.2), deep = 3.2 + 1.2 * dice(11), x = (dice(17) - 0.5) * (W - wide) * 0.8, z = main.z0; if (!H.masses.some((m) => m !== main && x + wide / 2 > m.x0 - 0.2 && x - wide / 2 < m.x1 + 0.2 && m.z0 < z - 0.2)) things.push({ pad: [[r2(x - wide / 2), r2(z - deep)], [r2(x - wide / 2), r2(z + 0.1)], [r2(x + wide / 2), r2(z + 0.1)], [r2(x + wide / 2), r2(z - deep)]], y: r2(F - 0.06), top: 'wood', side: 'wood' }); }
}

/**
 * Dormers somebody knows of, on roofs that were measured: side by side in the slope to the street, over the porch where the roof reaches out over one, else on the widest part.
 */
export function knownDormers(H) {
  const { known, masses, F } = H, n = known?.dormers ?? 0; if (!n) return; const [m] = masses.filter((q) => q.f.t > 0.35 && q.x1 - q.x0 > n * 2.2 && q.z1 - q.z0 > 6).sort((p, q) => (q === H.at?.m) - (p === H.at?.m) || q.x1 - q.x0 - p.x1 + p.x0); if (!m) return;
  const edge = m.z1 + m.f.over, at = (z) => m.f.y + (edge - z) * m.f.t, zf = edge - 0.92, foot = at(zf), wide = 1.2, t = 0.66, top = foot + 1.3, back = edge - (top + (wide / 2 + 0.16) * t - m.f.y) / m.f.t - 0.25; if (lowest(m) > F + 7) return;
  for (let i = 0; i < n; i++) {
    const x = mid(m) + ((i - (n - 1) / 2) * (m.x1 - m.x0)) / (n + 0.4); if ([...masses, ...(H.roof ? [H.roof] : [])].some((q) => q !== m && [-0.9, 0, 0.9].some((u) => [-0.4, 0.1, 0.6].some((v) => heightAt(q, x + u, zf + v) > foot - 0.1)))) continue;
    H.extra.push({ id: `dormer${i}`, at: half([x - wide / 2 - 0.16, back, x + wide / 2 + 0.16, zf + 0.2]), eave: r2(top), slope: { l: t, r: t }, over: { l: 0.16, r: 0.16, f: 0.2, b: 0 }, foot: r2(foot - 0.35), gutter: false, walls: { zones: [[99, 'gable']], boards: 0.09, frieze: 0.11 }, holes: { f: [{ x: r2(x), y: r2(foot + 0.24), w: 0.6, h: 0.76, kind: 'fixed', bars: [2, 3], trim: 'none' }] } });
  }
}
