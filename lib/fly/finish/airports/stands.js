import { EdgeField } from './edge.js';
import { hyp, inside, runwayAt } from './layout.js';

/**
 * Where aircraft park. A mapped lead-in line that ends at a building is a stand as it is. A mapped gate gets one
 * square to its wall, as large as its neighbours and the taxiway behind it allow. Cargo aprons and light aircraft
 * parks, which the map draws only as an area, are filled in rows. Nothing overlaps, nothing reaches into a taxiway.
 *
 * A stand: { x, z the nose, ux, uz where it points, span, length, cls, ref, kind: gate | cargo | light | mil, wall: m to the wall ahead }.
 */
export const CLASSES = [ // span, length; from the largest
  ['jumbo', 72, 76], ['wide', 61, 66], ['mid', 48, 56], ['narrow', 36, 42], ['regional', 28.5, 33],
];
const LIGHT = [11.4, 9];
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

export function placeStands(f) {
  const { edge, taxi, runways, buildings, gates, aprons, rank, spec } = f, out = [];
  const box = { x0: edge.x0, z0: edge.z0, x1: edge.x0 + edge.nx * edge.step, z1: edge.z0 + edge.nz * edge.step };
  const [walls, big, slim, lanes] = [0, 0, 0, 0].map(() => new EdgeField(box, 1500, 1.5));
  for (const b of buildings) if (b.floor < 6) for (const p of b.pieces) { walls.area(p, f.cut); if (b.area > 600) { big.area(p, f.cut, Math.max(big.exact, 11)); slim.area(p, f.cut); } }
  walls.spread();
  big.open(9); slim.open(6); // the mapped jet bridges, up to 16 m wide, are part of the pier's outline; some piers are no wider
  const lead = new Set(); // ways that are lead-in lines, not taxiways to keep clear
  const rects = [], cells = new Map(), near = (x, z) => cells.get(`${Math.floor(x / 90)},${Math.floor(z / 90)}`) ?? [];
  const keep = (s) => {
    const i = out.push(s) - 1, x = s.x - s.ux * s.length / 2, z = s.z - s.uz * s.length / 2;
    rects.push([x, z]);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = `${Math.floor(x / 90) + a},${Math.floor(z / 90) + b}`; if (cells.has(k)) cells.get(k).push(i); else cells.set(k, [i]); }
  };
  /** Room for an aircraft with its nose at (x, z): body, wings, tail; clear of walls, taxiways, runways and others. */
  const fits = (x, z, ux, uz, span, length, gap = 3.5) => {
    const at = (back, side) => [x - ux * back - uz * side, z - uz * back + ux * side];
    for (const [back, side] of [[1, 0], [length * 0.3, 0.08], [length * 0.3, -0.08], [length * 0.55, 0.5], [length * 0.55, -0.5], [length * 0.62, 0.25], [length * 0.62, -0.25], [length * 0.7, 0.5], [length * 0.7, -0.5], [length, 0.18], [length, -0.18], [length + 2, 0]]) {
      const [px, pz] = at(back, side * span), tip = Math.abs(side) > 0.4;
      if (edge.at(px, pz) > (tip ? 6 : 0.5) || walls.at(px, pz) < (back < 2 ? 1.5 : gap)) return false;
      if (lanes.at(px, pz) < spec.taxi / 2 + 7) return false;
    }
    for (const r of runways) { const [s, c] = runwayAt(r, ...at(length * 0.6, 0)); if (s > -80 && s < r.len + 80 && Math.abs(c) < r.half + (rank === 'small' ? 26 : 75)) return false; }
    const mx = x - ux * length / 2, mz = z - uz * length / 2;
    for (const i of near(mx, mz)) { // two rectangles, apart along one of their axes
      const o = out[i], ox = o.x - o.ux * o.length / 2, oz = o.z - o.uz * o.length / 2, dx = ox - mx, dz = oz - mz;
      const cos = Math.abs(ux * o.ux + uz * o.uz), sin = Math.abs(ux * o.uz - uz * o.ux), need = (a, b, c, d) => a / 2 + (cos * b) / 2 + (sin * c) / 2 + d;
      if (Math.abs(dx * ux + dz * uz) < need(length, o.length, o.span, gap) && Math.abs(-dx * uz + dz * ux) < need(span, o.span, o.length, gap)
        && Math.abs(dx * o.ux + dz * o.uz) < need(o.length, length, span, gap) && Math.abs(-dx * o.uz + dz * o.ux) < need(o.span, span, length, gap)) return false;
    }
    return true;
  };
  const largest = (x, z, ux, uz, max, wall, extra, least = 0) => {
    for (const [cls, span, length] of CLASSES) if (span <= max && span >= least && fits(x, z, ux, uz, span, length)) { keep({ x, z, ux, uz, span, length, cls, wall, ...extra }); return true; }
    return false;
  };

  // 1. Lead-in lines.
  const top = rank === 'major' ? 80 : rank === 'regional' ? 50 : 30, ends = [], met = new Set(taxi.junctions.map((j) => `${j.x.toFixed(1)},${j.z.toFixed(1)}`));
  taxi.ways.forEach((w, i) => {
    for (const end of [0, 1]) {
      const p = end ? w.pts : [...w.pts].reverse(), [x, z] = p.at(-1);
      if (met.has(`${x.toFixed(1)},${z.toFixed(1)}`) || edge.at(x, z) > -2) continue;
      let k = p.length - 2;
      while (k > 0 && hyp(p[k][0] - x, p[k][1] - z) < 12) k--;
      const l = hyp(x - p[k][0], z - p[k][1]);
      if (l < 6) continue;
      const ux = (x - p[k][0]) / l, uz = (z - p[k][1]) / l, d = walls.at(x, z), ahead = walls.at(x + ux * 14, z + uz * 14), gate = gates.find((g) => !g.used && hyp(g.x - x, g.z - z) < 45);
      if (!(gate || (d < 40 && ahead < d - 4))) continue;
      lead.add(i);
      ends.push({ x, z, ux, uz, d, gate, line: i });
    }
  });
  taxi.ways.forEach((w, i) => { if (!lead.has(i)) lanes.strip(w.pts, 0, spec.taxi); });
  for (const { x, z, ux, uz, d, gate, line } of ends) {
    const nose = Math.max(2, Math.min(6, d - 6));
    if (largest(x + ux * nose, z + uz * nose, ux, uz, top, d, { ref: gate?.ref ?? '', kind: 'gate', line }) && gate) gate.used = true;
  }

  // 2. Gates.
  const free = [];
  for (const g of gates) {
    if (g.used || free.some((o) => hyp(o.x - g.x, o.z - g.z) < 21)) continue;
    const { x, z } = g, hall = big.at(x, z) < 26 ? big : slim, d = hall.at(x, z), e = hall === big ? 15 : 9, gx = hall.at(x + e, z) - hall.at(x - e, z), gz = hall.at(x, z + e) - hall.at(x, z - e), l = hyp(gx, gz);
    if (l < 3 || Math.abs(d) > 58) continue;
    free.push({ x: x - (gx / l) * d, z: z - (gz / l) * d, ux: -gx / l, uz: -gz / l, ref: g.ref }); // on the wall, looking at it
  }
  for (const g of free) { // half of the way to the next gate along the same wall is room for one wing
    let gap = 90;
    for (const o of free) if (o !== g && g.ux * o.ux + g.uz * o.uz > 0.7) { const side = Math.abs(-(o.x - g.x) * g.uz + (o.z - g.z) * g.ux), fore = Math.abs((o.x - g.x) * g.ux + (o.z - g.z) * g.uz); if (fore < 45) gap = Math.min(gap, side); }
    g.max = gap - 3;
  }
  free.sort((a, b) => b.max - a.max);
  // Where the gate lies at the end of a mapped bridge, the aircraft stands to the right of it: the door is on its left.
  for (const g of free) for (const right of [0, 13, 18, 9, -13]) if ([16, 22, 30, 10].some((off) => largest(g.x - g.ux * off - g.uz * right, g.z - g.uz * off + g.ux * right, g.ux, g.uz, Math.min(top, Math.max(29, g.max)), off, { ref: g.ref, kind: 'gate' }))) break;

  // Terminals whose gates the map leaves out: the walls that look on an apron and have nobody in front of them.
  if (rank !== 'small') for (const a of aprons) if (gates.some((g) => inside(a.rings, g.x, g.z))) along(a, 24, 9, 18, Math.min(top, 62), 36, 'gate');

  // 3. Aprons without gates: rows along the walls of hangars and sheds, light aircraft in the open.
  for (const a of aprons) {
    if (gates.some((g) => inside(a.rings, g.x, g.z))) continue;
    const size = a.rings[0].reduce((s, p, i, r) => { const q = r[(i + 1) % r.length]; return s + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0), heavy = rank !== 'small' && Math.abs(size) > 14000;
    if (!heavy) { if (!gates.some((g) => a.rings[0].some(([x, z]) => hyp(g.x - x, g.z - z) < 250))) park(a, size); continue; } // light aircraft, but not between the airliners
    along(a, 45, 33, 27, rank === 'major' ? 74 : 40, 0, f.military ? 'mil' : 'cargo');
  }

  /** A row along every wall of a large building that looks on the apron, noses `off` m from the wall. */
  function along(a, wall, from, off, max, least, kind) {
    for (const b of buildings) {
      if (b.area < 1500 || b.floor >= 6) continue;
      for (const p of b.pieces) for (let i = 0; i < p[0].length; i++) {
        const [ax, az] = p[0][i], [bx, bz] = p[0][(i + 1) % p[0].length], l = hyp(bx - ax, bz - az);
        if (l < wall || f.cut(ax, az, bx, bz)) continue;
        const ux = (bx - ax) / l, uz = (bz - az) / l;
        for (const side of [1, -1]) {
          const nx = -uz * side, nz = ux * side; // out of the wall
          if (!inside(a.rings, (ax + bx) / 2 + nx * 30, (az + bz) / 2 + nz * 30)) continue;
          for (let s = from; s < l - Math.min(from, 20); s += 6) largest(ax + ux * s + nx * off, az + uz * s + nz * off, -nx, -nz, max, off, { ref: '', kind }, least);
        }
      }
    }
  }

  function park(a, size) {
    // Rows square to the apron's longest side.
    let best = 0, ux = 1, uz = 0;
    for (const [i, p] of a.rings[0].entries()) { const q = a.rings[0][(i + 1) % a.rings[0].length], l = hyp(q[0] - p[0], q[1] - p[1]); if (l > best && !f.cut(...p, ...q)) { best = l; ux = (q[0] - p[0]) / l; uz = (q[1] - p[1]) / l; } }
    const xs = a.rings[0].map((p) => p[0] * ux + p[1] * uz), zs = a.rings[0].map((p) => -p[0] * uz + p[1] * ux), [s0, s1, t0, t1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    if (Math.abs(size) < 500 || s1 - s0 > 900) return;
    let row = 0;
    for (let t = t0 + 14; t < t1 - 5; t += row % 2 ? 24 : 12, row++) for (let s = s0 + 9; s < s1 - 6; s += 13) {
      const x = s * ux - t * uz, z = s * uz + t * ux, flip = row % 2 ? 1 : -1, r = hash(x, z);
      if (!inside(a.rings, x, z) || r > 0.86) continue;
      if (fits(x, z, uz * flip, -ux * flip, ...LIGHT, 1.2)) keep({ x, z, ux: uz * flip, uz: -ux * flip, span: LIGHT[0], length: LIGHT[1], cls: 'light', wall: 99, ref: '', kind: 'light' });
    }
  }
  // Every gate has its name on the bridge: where the map gives none, a letter nobody uses and a number along the wall.
  const letter = [...'ABCDEFGHJKLMNPRSTUVWXYZ'].find((c) => !gates.some((g) => String(g.ref ?? '').startsWith(c))) ?? 'X';
  let no = 0;
  for (const s of out) if (s.kind === 'gate' && !s.ref) s.ref = `${letter}${++no}`;
  out.leads = lead;
  return out;
}
