/**
 * What somebody has planted before a house (green.js draws it): a bed with mulch along the front where no door, step or drive is, in it a row that stays under the
 * windows, something taller at the corners and between them, something low before it, and a small tree off to the side of the front where the cars do not stand. No two
 * plants are of one size, and those of one sort stand together, as they are bought. Pure.
 *
 *   H: the house as facts.js has it, season: { leaf, autumn } 0..1 (nature/season.js); none: winter
 */
const r2 = (v) => Math.round(v * 100) / 100;
/** How somebody plants: under the windows, at the corners, before the row, and how often a corner stands empty. */
const WAYS = [
  { row: ['box'], tall: ['spire'], low: [null, 'tuft', null], bare: 0.25 }, // clipped balls, a cone at each side
  { row: ['holly', 'laurel', 'yew'], tall: ['leafy', 'holly'], low: ['grass', 'heads', 'juniper', null], bare: 0.15 },
  { row: ['hedge'], tall: ['yew', 'spire'], low: [null, 'tuft'], bare: 0.3 }, // a hedge under the windows
  { row: ['heads', 'box', 'grass', 'leafy'], tall: ['leafy', 'cedar'], low: ['tuft', 'juniper', 'grass'], bare: 0.1 }, // a little of everything
  { row: ['juniper', 'cedar', 'box'], tall: ['cedar', 'spire'], low: [null, 'grass'], bare: 0.3 },
];
/** Half the width and the height of a plant of each sort, metres, from the least to the most. */
const SIZES = { box: [0.3, 0.42, 0.52, 0.72], yew: [0.42, 0.6, 0.75, 1.05], holly: [0.42, 0.6, 0.75, 1.1], laurel: [0.42, 0.58, 0.7, 0.95], juniper: [0.5, 0.75, 0.38, 0.55], cedar: [0.42, 0.55, 0.8, 1.15], spire: [0.36, 0.5, 1.4, 2.2], leafy: [0.5, 0.75, 0.9, 1.5], heads: [0.42, 0.6, 0.8, 1.05], grass: [0.4, 0.58, 0.8, 1.15], tuft: [0.2, 0.3, 0.26, 0.36] };
const FALL = ['wine', 'rust', 'gold', 'rust', 'summer'];

export function gardenOf(H, season = null) {
  const { R, F, walls: W } = H, out = [], own = (n) => R.own(200 + n), leaf = season?.leaf ?? 0, autumn = season?.autumn ?? 0, way = WAYS[Math.floor(own(0) * WAYS.length)], P = H.porch, door = H.door, steps = H.steps ?? 0, plain = own(1) < 0.14; let k = 10;
  const dice = () => own(k++), between = (a, b) => a + (b - a) * dice();
  /** A plant as it stands in this season. most: how high it may be. */
  const plant = (sort, x, z, { most = 9, by = 1, foot = 0.05 } = {}) => {
    const [r0, r1, h0, h1] = SIZES[sort]; let r = between(r0, r1) * by, h = between(h0, h1) * by; if (h > most) { r *= Math.max(0.75, most / h); h = most; } const t = { green: sort, at: [r2(x), r2(z)], r: r2(r), h: r2(h), foot, seed: r2(dice() * 100) };
    if (sort === 'leafy') { if (leaf < 0.45) Object.assign(t, { green: 'bare', tone: dice() < 0.2 ? 'dogwood' : 'twig' }); else if (autumn > 0.3 + 0.5 * dice()) t.tone = FALL[Math.floor(dice() * FALL.length)]; }
    if (sort === 'heads' && leaf > 0.6) t.green = 'leafy'; if (sort === 'grass') t.tone = leaf > 0.6 && autumn < 0.4 ? 'grass' : 'straw'; if (sort === 'tuft' && leaf < 0.3 && dice() < 0.4) t.tone = 'straw'; if ((sort === 'juniper' || sort === 'cedar') && dice() < 0.3) t.tone = sort === 'cedar' ? 'gold' : 'cedar';
    out.push(t); return t;
  };
  const beds = [], bed = (a, b, z, deep, wall) => { if (b - a > 0.7 && deep > 0.55) beds.push({ a, b, z, deep, wall }); };
  // Where the front is free at the foot: no door, no gate, no porch, no chimney, no other body, and nobody's walk.
  for (const w of W.list) {
    if (w.s !== 'f') continue; const gates = w.put.filter((q) => q[2] < 0.3 && q[1] - q[0] > 0.5).map(([a, b]) => [a - 0.35, b + 0.35]); if (P && w.at < P.z - 0.3) gates.push([P.x0 - 0.12, P.x1 + 0.12]); if (door?.w === w) gates.push([door.x - 1.15, door.x + 1.15]);
    for (const [a, b] of W.fields(w, 0.25, 0.8)) { let list = [[a + 0.12, b - 0.12]]; for (const [c, d] of gates) list = list.flatMap(([p, q]) => [[p, Math.min(q, c)], [Math.max(p, d), q]].filter(([u, v]) => v - u > 0.7));
      for (const [p, q] of list) { let deep = 1.55; for (let u = p; u <= q; u += 0.3) for (const d of [0.9, 1.2, 1.5]) { const [x, z] = W.spot(w, u, d); if (H.masses.some((m) => m !== w.m && !m.small && x > m.x0 - 0.1 && x < m.x1 + 0.1 && z > m.z0 && z < m.z1 + 0.1)) deep = Math.min(deep, d - 0.3); } const cars = H.cars && w.m === H.cars.m; bed(p, q, w.at, cars ? Math.min(deep, 0.95) : deep, w); } }
  }
  // Along the foot of the porch, on both sides of the steps.
  if (P && H.roof && !H.roof.small) for (const [a, b] of [[P.x0 + 0.05, (door?.x ?? 0) - 1.15], [(door?.x ?? 0) + 1.15, P.x1 - 0.05]]) if (b - a > 1 && !H.masses.some((m) => !m.open && b > m.x0 && a < m.x1 && m.z1 > P.z + 0.2)) bed(a, b, P.z, 1.05, null);

  for (const b of beds.slice(0, 6)) {
    const c = Math.min(0.4, b.deep * 0.35, (b.b - b.a) * 0.25), swell = 0.12 * dice(), L = b.b - b.a; if (!plain) out.push({ pad: [[b.a, b.z - 0.02], [b.a, b.z + b.deep - c], [b.a + c * 0.35, b.z + b.deep - c * 0.3], [b.a + c, b.z + b.deep], [(b.a + b.b) / 2, b.z + b.deep + swell], [b.b - c, b.z + b.deep], [b.b - c * 0.35, b.z + b.deep - c * 0.3], [b.b, b.z + b.deep - c], [b.b, b.z - 0.02]].map(([x, z]) => [r2(x), r2(z)]), y: 0.05, top: 'mulch', side: 'mulch' });
    /** How high a plant may grow at u: under a window it ends at its sill. */
    const room = (u, r) => { let y = b.wall ? 9 : F + 0.34; if (b.wall) for (const q of b.wall.put) if (u + r * 0.7 > q[0] && u - r * 0.7 < q[1] && q[2] > 0.3) y = Math.min(y, q[2] + 0.12); return y; };
    const sort = way.row[Math.floor(dice() * way.row.length)], last = b.wall && !plain; let u0 = b.a, u1 = b.b;
    for (const s of [-1, 1]) { // something taller at a corner of the house, or beside the steps
      const corner = b.wall && Math.abs((s < 0 ? b.a : b.b) - (s < 0 ? b.wall.a : b.wall.b)) < 0.4; if (!corner || !last || L < 2.2 || dice() < way.bare) continue; const kind = way.tall[Math.floor(dice() * way.tall.length)], [r0, r1] = SIZES[kind], r = (r0 + r1) / 2, x = s < 0 ? b.a + r * 0.85 : b.b - r * 0.85, high = room(x, r); if (high < 0.9) continue;
      const t = plant(kind, x, b.z + Math.min(b.deep - 0.2, Math.max(r * 0.95, 0.5)), { most: Math.min(high, F + 2.5), by: 1.08 }); if (s < 0) u0 = x + t.r * 0.8; else u1 = x - t.r * 0.8;
    }
    if (sort === 'hedge' && u1 - u0 > 1.4) { const h = Math.min(b.wall ? 0.85 : F + 0.3, Math.min(...[0.2, 0.5, 0.8].map((f) => room(u0 + (u1 - u0) * f, 0.4)))), l = Math.min(u1 - u0, 5.5) / 2 - 0.05; out.push({ green: 'yew', at: [r2((u0 + u1) / 2), r2(b.z + Math.min(0.55, b.deep * 0.5))], r: 0.33, h: r2(h), foot: 0.05, seed: r2(dice() * 100), clipped: [r2(l), 0], ...(own(2) < 0.5 && { tone: 'box' }) }); } else {
      const of = sort === 'hedge' ? 'yew' : b.wall || sort !== 'leafy' ? sort : 'box', [r0, r1] = SIZES[of], step = (r0 + r1) * (plain ? 1.9 : 0.93), n = Math.min(plain ? 2 : 7, Math.floor((u1 - u0) / step));
      for (let i = 0; i < n; i++) { const u = u0 + ((i + 0.5) * (u1 - u0)) / n + (dice() - 0.5) * step * 0.16, m = room(u, r0); if (m < 0.42) continue; const other = way.row.length > 2 && i > n * 0.55 && L > 4.5 ? way.row[(way.row.indexOf(sort) + 1) % way.row.length] : of; plant(other === 'hedge' ? 'yew' : other, u, b.z + Math.min(b.deep * 0.6, (r0 + r1) / 2 + 0.12) + (dice() - 0.5) * 0.12, { most: m, by: (u1 - u0) / n > step * 1.35 ? 1.15 : 1 }); }
    }
    const low = way.low[Math.floor(dice() * way.low.length)]; if (low && !plain && b.deep > 1.2 && L > 1.8) { const [r0, r1] = SIZES[low], by = low === 'tuft' ? 1 : 0.6, step = (r0 + r1) * by * 1.5, n = Math.min(6, Math.floor((L - 0.4) / step)); for (let i = 0; i < n; i++) if (dice() < 0.85) plant(low, b.a + 0.2 + ((i + 0.5) * (L - 0.4)) / n + (dice() - 0.5) * 0.2, b.z + b.deep - 0.28 - 0.1 * dice(), { by, most: 0.55 }); }
  }
  // A small tree beside the front, where no cars and no walk are.
  if (!plain && own(3) < 0.6) {
    const side = -(H.cars?.side ?? R.garage.side), m = H.masses.filter((q) => !q.open && !q.small && heightOver(q) > 2).sort((p, q) => side * (side > 0 ? q.x1 - p.x1 : q.x0 - p.x0))[0], x = (side > 0 ? m.x1 : m.x0) - side * between(-0.4, 1.4), z = Math.max(m.z1, steps ? Math.min(steps, m.z1 + 2) : m.z1) + between(2.1, 3.0);
    if ((!door || Math.abs(x - door.x) > 2.4) && !H.masses.some((q) => x > q.x0 - 1.2 && x < q.x1 + 1.2 && z < q.z1 + 1.3 && z > q.z0)) {
      const kind = own(4) < 0.12 ? 'spire' : leaf > 0.45 ? 'crown' : 'tree', r = kind === 'spire' ? 0.75 : between(1.1, 1.6), h = kind === 'spire' ? between(2.6, 3.4) : between(3.0, 4.4); out.push({ green: kind, at: [r2(x), r2(z)], r: r2(r), h: r2(h), foot: 0.03, seed: r2(dice() * 100), ...(kind !== 'spire' && { stems: own(5) < 0.4 ? 3 : 1 }), ...(kind === 'crown' && autumn > 0.35 && { tone: FALL[Math.floor(dice() * 4)] }) });
      out.push({ pad: Array.from({ length: 10 }, (_, i) => { const a = -(i / 10) * 2 * Math.PI, q = 0.62 + 0.07 * Math.sin(i * 2.3); return [r2(x + q * Math.cos(a)), r2(z + q * Math.sin(a))]; }), y: 0.04, top: 'mulch', side: 'mulch' });
    }
  }
  return out;
}
const heightOver = (m) => Math.max(m.f.y, m.r.y, m.b.y, m.l.y);
