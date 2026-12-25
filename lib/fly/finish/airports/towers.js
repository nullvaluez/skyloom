import { hyp, inside, onRunway, runwayAt } from './layout.js';
import { PLACES } from './places.js';
import { BUILT, ROOF } from './solid.js';

/**
 * The control tower: where the map has one, where places.js knows one, or on a good spot at a field large enough to have
 * one; the beacon's pole and the windsocks. Everything stands clear of paving, roads and other buildings.
 */
const { tower: SHAFT, cab: CAB, steel: STEEL } = BUILT;
/** Outlines of h = 1 with r in metres: [share of the height, radius, kind above]. */
const SHAPES = {
  drum: { sides: 36, r: [[0, 5.3, SHAFT], [0.70, 5.3, SHAFT], [0.735, 8.2, SHAFT], [0.855, 8.2, SHAFT], [0.856, 6.3, CAB], [0.94, 7.4, SHAFT], [0.941, 8.1, SHAFT], [0.965, 8.1, SHAFT], [0.966, 5.2, SHAFT], [1, 4.6, SHAFT], [1.001, 0]] },
  sail: { sides: 40, egg: 0.42, r: [[0, 7.4, SHAFT], [0.09, 6.0, SHAFT], [0.42, 4.7, SHAFT], [0.62, 4.9, SHAFT], [0.74, 6.3, SHAFT], [0.83, 9.0, SHAFT], [0.875, 10.2, SHAFT], [0.876, 7.6, CAB], [0.94, 8.9, SHAFT], [0.941, 9.6, SHAFT], [0.958, 9.2, SHAFT], [0.985, 4.4, SHAFT], [1, 0]] },
  square: { sides: 4, turn: Math.PI / 4, r: [[0, 4.9, SHAFT], [0.70, 4.9, SHAFT]], top: { sides: 8, r: [[0.70, 5.6, SHAFT], [0.745, 5.6, SHAFT], [0.746, 4.2, CAB], [0.90, 5.0, SHAFT], [0.901, 5.5, SHAFT], [0.93, 5.5, SHAFT], [0.931, 2.6, SHAFT], [1, 2.4, SHAFT], [1.001, 0]] } },
  mast: { sides: 14, r: [[0, 2.5, SHAFT], [0.80, 2.5, SHAFT], [0.835, 7.2, SHAFT], [0.87, 7.9, SHAFT], [0.871, 6.6, CAB], [0.95, 7.7, SHAFT], [0.951, 8.3, SHAFT], [0.968, 8.2, SHAFT], [1, 0]] },
  torch: { sides: 36, r: [[0, 7.6, SHAFT], [0.16, 5.4, SHAFT], [0.50, 4.6, SHAFT], [0.72, 6.2, SHAFT], [0.84, 8.9, SHAFT], [0.875, 9.3, SHAFT], [0.876, 7.0, CAB], [0.95, 8.0, SHAFT], [0.951, 8.6, SHAFT], [0.97, 8.4, SHAFT], [1, 0]] },
  hex: { sides: 6, r: [[0, 6.0, SHAFT], [0.72, 5.4, SHAFT], [0.77, 8.6, SHAFT], [0.86, 8.6, SHAFT], [0.861, 6.4, CAB], [0.945, 7.4, SHAFT], [0.946, 8.0, SHAFT], [0.968, 8.0, SHAFT], [0.969, 4.0, SHAFT], [1, 3.6, SHAFT], [1.001, 0]] },
};
const FREE = ['drum', 'hex', 'torch', 'hex', 'drum'];
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

/** [{ x, z, h, shape, base }] of an airport, the first one with the beacon. */
export function towerSites(f) {
  const known = PLACES[f.ident]?.towers;
  if (known) return known.map(([lat, lon, h, shape]) => { const [x, z] = f.geo(lat, lon); return { x, z, h, shape, base: true }; });
  // The map's: far taller than wide. Its parts (cab, ring, mast) lie on one another.
  const slim = f.buildings.filter((b) => b.height > 26 && b.area < 1300 && b.height / Math.sqrt(b.area) > 2.3 && runwayFree(f, b.x, b.z, 90)).sort((a, b) => b.area - a.area), out = [];
  for (const b of slim) { const same = out.find((o) => hyp(o.x - b.x, o.z - b.z) < 40); if (same) same.h = Math.max(same.h, Math.min(140, b.height)); else out.push({ x: b.x, z: b.z, h: Math.min(140, b.height), base: false }); }
  for (const o of out) o.shape = FREE[Math.floor(hash(o.x, o.z) * FREE.length)];
  if (out.length) return out.sort((a, b) => b.h - a.h).slice(0, 3);
  const longest = Math.max(...f.runways.map((r) => r.len));
  if (f.rank === 'small' || !f.runways.some((r) => r.lit) || (f.rank === 'regional' && longest < 1700 && f.runways.length < 2 && f.gates.length < 3)) return [];
  const spot = freeSpot(f);
  return spot ? [{ x: spot[0], z: spot[1], h: f.rank === 'major' ? 46 + hash(...spot) * 22 : 24 + hash(...spot) * 9, shape: f.rank === 'major' ? FREE[Math.floor(hash(spot[1], spot[0]) * FREE.length)] : 'square', base: true }] : [];
}
const runwayFree = (f, x, z, wide) => f.runways.every((r) => { const [s, c] = runwayAt(r, x, z); return s < -400 || s > r.len + 400 || Math.abs(c) > r.half + wide; });
const buildingNear = (f, x, z, d) => f.buildings.some((b) => hyp(b.x - x, b.z - z) < 400 && b.pieces.some((p) => inside(p, x, z) || p[0].some(([a, c]) => hyp(a - x, c - z) < d)));
/** Open ground near the largest hall or apron, off the roads, in sight of the runways. */
function freeSpot(f) {
  const hall = f.sorted.filter((q) => q.kind === BUILT.hall).sort((a, b) => b.b.area - a.b.area)[0]?.b, ring = f.aprons.map((a) => a.rings[0]).sort((a, b) => b.length - a.length)[0], c = hall ? [hall.x, hall.z] : ring ? ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]) : null;
  if (!c) return null;
  const e = f.edge, near = (x, z) => x > e.x0 - 150 && z > e.z0 - 150 && x < e.x0 + e.nx * e.step + 150 && z < e.z0 + e.nz * e.step + 150; // where the ground is known
  let best = null;
  for (let z = -640; z <= 640; z += 32) for (let x = -640; x <= 640; x += 32) {
    const px = c[0] + x, pz = c[1] + z, d = hyp(x, z), open = f.edge.at(px, pz), score = Math.abs(d - 260) + Math.max(0, 40 - open) * 3;
    if (open < 22 || !near(px, pz) || (best && score >= best[2]) || !runwayFree(f, px, pz, 170) || (f.fences.length && !f.fences.some((r) => inside(r, px, pz))) || buildingNear(f, px, pz, 26) || f.roads.some((r) => r.pts.some((q, i) => i && segment(px, pz, r.pts[i - 1], q) < 20))) continue;
    best = [px, pz, score];
  }
  return best;
}
const segment = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return hyp(x - ax - dx * t, z - az - dz * t); };

/** Where the beacon turns: { x, z, h }: on the tower, else on a pole of its own beside the first apron or runway. */
export function beaconAt(f) {
  const t = f.towers[0];
  if (t) return { x: t.x, z: t.z, h: t.h + 3.4 };
  const r = f.runways[0], a = f.aprons[0]?.rings[0];
  if (a) for (const [x, z] of a) for (const [dx, dz] of [[22, 0], [-22, 0], [0, 22], [0, -22]]) if (f.edge.at(x + dx, z + dz) > 9 && runwayFree(f, x + dx, z + dz, 60) && !buildingNear(f, x + dx, z + dz, 6)) return { x: x + dx, z: z + dz, h: 16, pole: true };
  const [x, z] = onRunway(r, r.len / 2, r.half + 110);
  return { x, z, h: 16, pole: true };
}

/** Beside the touchdown zone of each longer runway, and one at the middle of a small field: [x, z, metres long]. */
export function windsocks(f) {
  const out = [], free = (r, s, c) => { for (const side of [-1, 1]) { const [x, z] = onRunway(r, s, side * c); if (f.edge.at(x, z) > 12 && !out.some((o) => hyp(o[0] - x, o[1] - z) < 260)) { out.push([x, z, 3.7]); return; } } };
  if (PLACES[f.ident]?.circle) out.push([...f.geo(...PLACES[f.ident].circle), 3.7]);
  for (const r of f.runways) for (const s of r.len > 1500 ? [330, r.len - 330] : [r.len / 2]) free(r, s, r.half + (r.len > 1500 ? 68 : 40));
  return out.slice(0, 12);
}

export function towers(m, f, height) {
  for (const t of f.towers) {
    const y = height(t.x, t.z), q = SHAPES[t.shape], seed = hash(t.x, t.z) * 0.98, all = [q, ...(q.top ? [q.top] : [])], turn = t.shape === 'sail' ? 2.6 : (q.turn ?? 0) + (q.sides < 9 ? f.runways[0] && Math.atan2(f.runways[0].uz, f.runways[0].ux) : 0);
    if (!Number.isFinite(y)) continue;
    for (const p of all) m.loft(t.x, t.z, p.r.map(([a, r, kind]) => [y + a * t.h, r, kind]), p.sides, seed, { turn, egg: p.egg });
    m.loft(t.x, t.z, [[y + t.h, 0.12, STEEL], [y + t.h + 5.5, 0.07]], 4, 0.3); m.loft(t.x + 1.4, t.z + 0.9, [[y + t.h * 0.97, 0.09, STEEL], [y + t.h + 3, 0.05]], 4, 0.3);
    if (t.base) for (let k = 0, best = null; k < 9; k++) { // a low house at its foot, on the side with the most room
      const a = (k * Math.PI) / 4, d = q.r[0][1] + 8, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
      if (k < 8) { const open = f.edge.at(x + Math.cos(a) * 9, z + Math.sin(a) * 9) - (buildingNear(f, x, z, 14) ? 1e3 : 0); if (!best || open > best[0]) best = [open, x, z, a]; } else if (best[0] > 4) m.box(best[1], best[2], Math.cos(best[3]), Math.sin(best[3]), 9, 7, y - 1, y + 6.5, SHAFT, seed);
    }
    m.solid();
  }
  const { x, z, h, pole } = beaconAt(f), y = height(x, z);
  if (pole && Number.isFinite(y)) { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.tube([x + a * 1.1, y, z + b * 1.1], [x + a * 0.35, y + h - 0.6, z + b * 0.35], 0.05, STEEL, 0.3); m.box(x, z, 1, 0, 0.7, 0.7, y + h - 0.7, y + h - 0.5, STEEL, 0.3); m.solid(); }
  // A windsock hangs on its mast and the vertex shader lays it into PHYSICS' wind: position is the mast's top, wall: x along it, y round it.
  for (const [sx, sz, long] of windsocks(f)) {
    const g = height(sx, sz);
    if (!Number.isFinite(g)) continue;
    m.loft(sx, sz, [[g, 0.07, STEEL], [g + 5.4, 0.05]], 5, 0.3); m.solid();
    for (let i = 0; i < 6; i++) for (let k = 0; k < 8; k++) { const p = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]].map(([a, b]) => m.vertex(sx, g + 5.4, sz, 0, 1, 0, a / 6, b / 8, BUILT.sock, 0, long)); m.i.push(p[0], p[1], p[2], p[0], p[2], p[3]); }
    m.solid(true);
  }
}
export { ROOF };
