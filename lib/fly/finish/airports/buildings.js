import { hyp, inside } from './layout.js';
import { boxOf, grown, ringArea } from './outline.js';
import { BUILT, Solid } from './solid.js';
import { toSegment } from './taxi.js';
import { towers } from './towers.js';

/**
 * What an airport is built of, on its mapped outlines: halls and piers with a floor of glass over the vehicles, hangars
 * with their doors to the apron, rows of small ones, cargo sheds with docks, car decks, tanks, the tower (towers.js), a
 * bridge to every aircraft at a gate and the masts over them. One mesh (solid.js).
 */
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** What each building is: { b, kind, box, tall } for those an airport has and a town has not. */
export function sortOut(f) {
  const { stands, edge, rank, taxi } = f, gates = stands.filter((s) => s.kind === 'gate'), out = [];
  const near = (b, x, z) => Math.min(...b.pieces.map(([r]) => r.reduce((d, q, i) => Math.min(d, toSegment(x, z, ...q, ...r[(i + 1) % r.length])[0]), 1e9)));
  const touch = (a, b, far) => hyp(a.x - b.x, a.z - b.z) < a.reach + b.reach + far && b.pieces.some(([r]) => r.some(([x, z]) => near(a, x, z) < far)) || a.pieces.some(([r]) => r.some(([x, z]) => near(b, x, z) < far));
  const all = f.buildings.filter((b) => b.floor < 6 && b.area > 90).map((b) => ({ ...b, reach: Math.max(...b.pieces.flatMap(([r]) => r.map(([x, z]) => hyp(x - b.x, z - b.z)))) }));
  const halls = all.filter((b) => b.area > 700 && gates.some((s) => hyp(s.x - b.x, s.z - b.z) < b.reach + 40 && near(b, s.x, s.z) < 34));
  for (let i = 0; i < halls.length && i < 60; i++) for (const b of all) if (b.area > 500 && !halls.includes(b) && hyp(b.x - halls[i].x, b.z - halls[i].z) < b.reach + halls[i].reach + 8 && touch(halls[i], b, 5)) halls.push(b); // what is joined to a hall is the terminal
  for (const b of all) {
    const ring = b.pieces.reduce((m, p) => (p[0].length > m.length || Math.abs(ringArea(p[0])) > Math.abs(ringArea(m)) ? p[0] : m), b.pieces[0][0]), round = ring.reduce((s, q, i) => s + hyp(ring[(i + 1) % ring.length][0] - q[0], ring[(i + 1) % ring.length][1] - q[1]), 0);
    const box = boxOf(b.pieces.length > 1 ? b.pieces.flatMap((p) => p[0]) : ring), fill = box ? b.area / box.area : 0, wide = box ? box.wide * 2 : 0, long = box ? box.long * 2 : 0;
    if (!box) continue;
    const apron = ring.some(([x, z], i) => { const q = ring[(i + 1) % ring.length]; return edge.at(x, z) < 5 || edge.at((x + q[0]) / 2, (z + q[1]) / 2) < 5; });
    let kind = 0;
    if (b.pieces.length === 1 && ring.length > 9 && b.area < 3000 && (4 * Math.PI * Math.abs(ringArea(ring))) / (round * round) > 0.9) kind = BUILT.tank;
    else if (halls.includes(b)) kind = BUILT.hall;
    else if (b.area > 4500 && fill > 0.55 && wide > 40 && halls.some((h) => hyp(h.x - b.x, h.z - b.z) < h.reach + b.reach + 160) && !ring.some(([x, z]) => taxi.index.nearest(x, z, 40))) kind = BUILT.deck;
    else if (apron && fill > 0.7 && long > wide * 3.2 && wide > 7 && wide < 24 && long > 34 && b.height < 9) kind = BUILT.rows;
    else if (apron && b.area > (rank === 'small' ? 90 : 420)) kind = rank !== 'small' && wide > 24 && (long > wide * 2.4 || fill < 0.6) ? BUILT.cargo : BUILT.hangar;
    if (kind) out.push({ b, kind, box, fill, tall: heightOf(b, kind, box) });
  }
  return out;
}
function heightOf(b, kind, box) {
  const known = b.height > 7.5 ? b.height : 0;
  if (kind === BUILT.hall) return known ? clamp(known, 11, 23) : box.wide > 32 && b.area > 9000 ? 17 : 12;
  if (kind === BUILT.hangar) return known ? Math.min(known, 32) : clamp(4 + box.wide * 0.34, 6, 24);
  if (kind === BUILT.rows) return 4.4;
  if (kind === BUILT.deck) return known ? Math.min(known, 24) : 12.6;
  return known ? Math.min(known, 26) : 12;
}

/** Every building's lowest ground and the height of its roof's edge. */
export function measure(f, height) {
  for (const q of f.sorted) {
    q.foot = Infinity;
    for (const p of q.b.pieces) for (const [x, z] of p[0]) { const g = height(x, z); if (Number.isFinite(g)) q.foot = Math.min(q.foot, g); }
    q.top = q.foot + q.tall;
  }
  f.sorted = f.sorted.filter((q) => Number.isFinite(q.foot));
}

/** f: the layout with its stands and f.sorted, measured; height(x, z): the graded ground; masts: [[x, z, y, tall]] from lamps.js. */
export function buildings(f, height, masts) {
  const m = new Solid(), taken = [];
  for (const { b, kind, box, fill, tall: h, foot } of f.sorted) {
    const seed = hash(b.x, b.z) * 0.98;
    if (kind === BUILT.tank) { const r = Math.sqrt(b.area / Math.PI); m.loft(b.x, b.z, [[foot - 1, r, kind], [foot + h, r, kind], [foot + h + r * 0.16, 0.4]], 28, seed); }
    else if ((kind === BUILT.hangar || kind === BUILT.rows) && fill > 0.84 && b.pieces.length === 1) {
      const big = { ...box, long: box.long + 0.45, wide: box.wide + 0.45 }, open = [[0, -1, 1], [0, 1, 2], [-1, 0, 4], [1, 0, 8]].map(([s, t, bit]) => { const out = [0.35, 0, -0.35].map((o) => f.edge.at(b.x + box.ux * (s * (box.long + 14) + (s ? 0 : o * box.long)) - box.uz * (t * (box.wide + 14) + (s ? o * box.wide : 0)), b.z + box.uz * (s * (box.long + 14) + (s ? 0 : o * box.long)) + box.ux * (t * (box.wide + 14) + (s ? o * box.wide : 0)))); return [Math.max(...out), bit]; }).sort((p, q) => p[0] - q[0]);
      m.shed(big, foot - 1, foot + h, kind === BUILT.rows ? 0.9 : box.wide * (seed > 0.45 ? 0.24 : 0.16), kind === BUILT.hangar && seed > 0.45, kind, seed, kind === BUILT.rows ? 3 : open[0][1]);
    } else for (const rings of b.pieces) {
      const drawn = rings.map((r, k) => grown(r, k ? -0.45 : 0.45));
      drawn.forEach((r, k) => {
        const out = (ringArea(r) > 0 ? -1 : 1) * (k ? -1 : 1);
        let along = 0;
        r.forEach((q, i) => { const o = r[(i + 1) % r.length], side = kind === BUILT.hangar && f.edge.at((q[0] + o[0]) / 2, (q[1] + o[1]) / 2) < 3 && hyp(o[0] - q[0], o[1] - q[1]) > 18; if (!f.cut(...rings[k][i], ...rings[k][(i + 1) % r.length])) m.wall(q, o, foot - 1, foot + h, out, along, kind, seed + (side ? 1 : 0)); along += hyp(o[0] - q[0], o[1] - q[1]); });
      });
      m.roof(drawn, foot + h - (kind === BUILT.hall || kind === BUILT.deck ? 0.9 : 0.3), kind, seed, h);
      if (kind === BUILT.hall || kind === BUILT.cargo) plant(m, rings, foot + h, box, f.balcony);
    }
    m.solid();
    taken.push([b.x, b.z, Math.sqrt(b.area)]);
  }

  for (const [x, z, y, tall] of masts) { // a tapered pole on its foot, the ring with the lamps at its head
    m.loft(x, z, [[y - 0.5, 0.75, BUILT.tower], [y + 0.25, 0.75, BUILT.tower], [y + 0.26, 0.30, BUILT.steel], [y + tall, 0.13, BUILT.steel], [y + tall + 0.7, 0.10]], 14, 0.3); m.loft(x, z, [[y + tall - 0.25, 0.2, BUILT.steel], [y + tall - 0.15, 1.15, BUILT.steel], [y + tall + 0.02, 1.25, BUILT.steel], [y + tall + 0.1, 0.2]], 14, 0.3);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); m.box(x + c * 1.45, z + s * 1.45, c, s, 0.30, 0.26, y + tall - 0.42, y + tall - 0.12, BUILT.steel, 0.1); }
    m.solid();
  }
  towers(m, f, height);
  const drawn = m.i.length; // the bridges are drawn by near.js; here they are only something one can hit
  for (const b of f.bridges) {
    const ux = Math.cos(b.heading), uz = Math.sin(b.heading), wx = Math.cos(b.wall), wz = Math.sin(b.wall);
    m.tube([b.x, b.floor + 1.2, b.z], [b.x + wx * b.link, b.floor + 1.2, b.z + wz * b.link], 1.5, BUILT.bridge, 0); m.solid();
    m.tube([b.x, b.floor + 1.2, b.z], [b.x + ux * b.len, b.sill + 1.2, b.z + uz * b.len], 1.6, BUILT.bridge, 0); m.solid();
  }
  return { ...m.arrays(), drawn, taken };
}

/** Machines on a flat roof, square to the house. */
function plant(m, rings, top, box, spot) {
  const xs = rings[0].map((q) => q[0]), zs = rings[0].map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  for (let x = x0; x < x1; x += 15) for (let z = z0; z < z1; z += 15) {
    const u = hash(x, z), px = x + u * 11, pz = z + hash(z, x) * 11;
    if (spot) { const dx = px - spot.x, dz = pz - spot.z, back = -dx * spot.nx - dz * spot.nz; if (back > -12 && back < 30 && Math.abs(-dx * spot.nz + dz * spot.nx) < 24) continue; } // the lounge stands there
    if (u > 0.42 || ![[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].every(([a, c]) => inside(rings, px + a, pz + c))) continue;
    m.box(px, pz, box.ux, box.uz, 1.6 + u * 6, 1.3 + hash(u, z) * 1.6, top - 1, top + 1 + hash(z, u) * 2, BUILT.plant, u);
  }
}
