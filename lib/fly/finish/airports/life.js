import { GSE_KIT } from '../../airport-set/gse.js';
import { GLOW, MeshWriter, SURF } from '../../airport-set/mesh-writer.js';
import { airframeLayout, boardingDoor } from '../../fleet-layout.js';
import { FLEET_FAMILIES } from '../../fleet-types.js';
import { hyp } from './layout.js';
import { HUE, LAMP } from './lamps.js';
import { Graph, rounded } from './taxi.js';

/**
 * Who works on the aprons: vehicles round the parked aircraft and people beside them, and those that drive the mapped
 * service roads. Made in the worker: one table of all models (bakeKit, the same for every airport), one row of eight
 * numbers for each vehicle, and the roads as points every four metres. life-shader.js draws them all at once.
 *   a: x y z heading (radians, 0 east, a quarter south), or for a mover: first point, points, phase, points a second
 *   b: first corner in the table, corners, 0 stands or 1 drives, seed
 */
export const LAP = 600; // s after which every mover is back where it began: the shader's clock may start again
export const TABLE = 512; // texels in a row of the table and of the roads
const STEP = 4, LANE = 1.9; // m
const LEFT = [[49.8, -11, 61, 2], [-47.5, 112, -10, 180], [30, 128.5, 46, 146], [21.8, 113.8, 22.6, 114.5], [0.5, 95, 21, 106], [5, 66, 30, 90], [-35, 11, -8, 41]]; // where one drives on the left: south, west, north, east
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

function person(w, pose, vest) {
  w.paint('#1c2430', SURF.PAINT, 0.9, 0);
  for (const s of [-1, 1]) w.cbox(s * 0.1, 0.42, s * 0.05, 0.15, 0.84, 0.17);
  w.paint(vest, SURF.PAINT, 0.85, 0); w.chamferBox(0, 1.14, 0, 0.46, 0.62, 0.27, 0.06);
  w.paint('#d9dcd8', SURF.PAINT, 0.5, 0); w.cbox(0, 1.04, 0, 0.47, 0.06, 0.28);
  w.paint('#7a5440', SURF.PAINT, 0.8, 0); w.sphere(0, 1.6, 0, 0.115, 8, 5);
  w.paint('#23262a', SURF.PAINT, 0.7, 0); w.cbox(0, 1.71, 0, 0.23, 0.07, 0.25); w.cbox(0, 1.6, 0, 0.29, 0.1, 0.07);
  w.paint(vest, SURF.PAINT, 0.85, 0);
  if (pose === 'wands') for (const s of [-1, 1]) { w.paint(vest, SURF.PAINT, 0.85, 0); w.rod([s * 0.27, 1.36, 0], [s * 0.42, 1.86, -0.12], 0.055, 6); w.paint('#ff7a1c', SURF.LAMP, 0.4, 0, GLOW.LAMP_AMBER); w.rod([s * 0.42, 1.86, -0.12], [s * 0.30, 2.34, -0.2], 0.03, 6); }
  else for (const s of [-1, 1]) w.rod([s * 0.27, 1.36, 0], [s * 0.31, 0.84, pose === 'push' ? -0.38 : -0.06], 0.055, 6);
}
/** Cones and chocks where an aircraft of this size wants them, one model laid from the nose stop back. */
function gear(w, span, len) {
  const cone = GSE_KIT.cone.build, chock = GSE_KIT.chock.build, put = (f, x, z) => { w.push().translate(x, 0, z); f(w); w.pop(); };
  for (const s of [-1, 1]) { put(cone, s * (span / 2 + 0.4), len * 0.58); put(cone, s * (span * 0.17 + 0.6), len * 0.27); put(chock, s * span * 0.106, len * 0.45); }
  put(cone, 0, len + 1.2); put(chock, 0, len * 0.145);
}
const OWN = {
  'gear-regional': (w) => gear(w, 28, 33), 'gear-narrow': (w) => gear(w, 36, 41), 'gear-wide': (w) => gear(w, 63, 66),
  crew: (w) => person(w, 'stand', '#e8611c'), loader: (w) => person(w, 'push', '#c9d422'), marshal: (w) => person(w, 'wands', '#e8611c'),
  pair: (w) => { person(w, 'stand', '#c9d422'); w.push().translate(0.9, 0, 0.35).rotateY(2.2); person(w, 'stand', '#e8611c'); w.pop(); },
};
const KINDS = ['tug', 'tug-white', 'cart', 'cart-red', 'dolly', 'belt-loader', 'pushback', 'pushback-heavy', 'hydrant', 'bowser', 'catering', 'catering-up', 'catering-up-wide', 'uld-loader', 'gpu', 'stairs', 'bus', 'van', ...Object.keys(OWN)];
const GLOWS = { [GLOW.INTERIOR_WARM]: 1, [GLOW.INTERIOR_COOL]: 1, [GLOW.HEADLIGHT]: 2, [GLOW.LAMP_WHITE]: 2, [GLOW.LAMP_AMBER]: 3, [GLOW.TAILLIGHT]: 4, [GLOW.LAMP_RED]: 4 };

let kit = null;
/** All models as one table, two texels a corner: x y z, normal and glow | colour, roughness, metal, unused. */
export function bakeKit() {
  if (kit) return kit;
  const parts = [], first = {};
  let n = 0, most = 0;
  for (const k of KINDS) { const w = new MeshWriter(); (OWN[k] ?? GSE_KIT[k].build)(w); first[k] = [n, w.idx.length]; n += w.idx.length; most = Math.max(most, w.idx.length); parts.push(w); }
  const rows = Math.ceil((n * 2) / TABLE), texels = new Float32Array(rows * TABLE * 4), pack = (a, b, c) => Math.round(a) * 65536 + Math.round(b) * 256 + Math.round(c);
  let o = 0;
  for (const w of parts) for (const i of w.idx) {
    const j = i * 3, c = (q) => 255 * Math.sqrt(Math.min(1, w.col[j + q])), m = (q) => 127.5 + 127.5 * w.nrm[j + q];
    texels.set([w.pos[j], w.pos[j + 1], w.pos[j + 2], pack(m(0), m(1), m(2)), pack(c(0), c(1), c(2)), w.surf[i * 4 + 1] / 255, w.surf[i * 4 + 2] / 255, GLOWS[w.surf[i * 4 + 3]] ?? 0], o);
    o += 8;
  }
  return (kit = { texels, rows, most, first, lights: Object.fromEntries(KINDS.map((k) => [k, GSE_KIT[k]?.lights ?? {}])) });
}

/** f: the layout with stands and fleet; height(x, z). -> { still, movers: Float32Array of a and b, roads, rows, lamps } */
export function life(f, height) {
  const { first, lights } = bakeKit(), still = [], movers = [], lamps = [], kinds = [], rise = [], of = [];
  const lampsOf = (kind, a, b) => { for (const [name, hue, cd, ph] of [['beacon', HUE.amber, 260, 1], ['head', HUE.white, b[2] ? 2600 : 0, 0], ['tail', HUE.red, b[2] ? 14 : 0, 0]]) if (cd) for (const [x, y, z] of lights[kind][name] ?? []) lamps.push(x, y, z, ph ? LAMP.pulse : LAMP.one, 0, name === 'tail' ? 1 : -1, 7, (b[3] * 7) % 1, hue, 0, cd, 0, ...a, ...b); };

  for (const p of f.fleet) {
    const s = f.stands[p.stand], big = s.span > 45, small = s.span < 30;
    if (s.kind === 'light') continue;
    const l = airframeLayout(FLEET_FAMILIES[p.family]), L = l.len * p.scale, W = l.hw * p.scale, hold = (l.groundOffset - 0.62 * l.hh) * p.scale, sill = l.groundOffset * p.scale + 0.1 * W, noseGear = ((l.legs.find((g) => g.kind === 'nose')?.z ?? -l.len * 0.37) + l.len / 2) * p.scale, u = hash(s.x + 3, s.z), v = hash(s.z, s.x + 7), y = s.y;
    /** back m behind the nose, side m to the aircraft's right; turn 0 looks where it looks, a quarter turn to its right */
    const put = (kind, back, side, turn, { seed = hash(back, side), up = 0 } = {}) => { const x = s.x - s.ux * back - s.uz * side, z = s.z - s.uz * back + s.ux * side, c = Math.cos(turn), q = Math.sin(turn), g = height(x, z), a = [x, Number.isFinite(g) ? g : y, z, Math.atan2(s.uz * c + s.ux * q, s.ux * c - s.uz * q)], b = [...first[kind], 0, seed]; still.push(...a, ...b); kinds.push(KINDS.indexOf(kind)); rise.push(up); of.push(p.stand); if (turnaround) lampsOf(kind, a, b); };
    const turnaround = u < 0.58, left = -Math.PI / 2, bridge = f.rank !== 'small' && s.kind === 'gate' && s.wall <= 60 && s.span >= 28;
    put(small ? 'gear-regional' : big ? 'gear-wide' : 'gear-narrow', 0, 0, 0);
    if (s.wall > 14 && v < 0.5) put(big ? 'pushback-heavy' : 'pushback', noseGear - (big ? 9.3 : 7.05), 0, Math.PI); else put('gpu', 1.2, W + 2.6, 0.4 + u);
    if (!turnaround) { if (u < 0.75) put('pair', L * 0.3, W + 4 + v * 4, u * 9); continue; }
    put('belt-loader', L * 0.235, W + 4, left + 0.36, { up: hold }); put('loader', L * 0.235 + 2, W + 5.8, 2.2);
    if (s.kind === 'cargo' || big) { put('uld-loader', L * 0.29, W + 6.2, left); for (let i = 0; i < 4; i++) put('dolly', L * 0.29 - 3 + i * 3.6, W + 13.5, 0); put('uld-loader', L * 0.70, W + 6.2, left); }
    put('belt-loader', L * 0.685, W + 4, left + 0.36, { up: hold });
    if (!small) { const tug = L * (0.235 + 0.10 * v), side = W + 11.5; put('tug', tug - 3.9, side, 0); for (let i = 0; i < 2 + Math.floor(v * 3); i++) put(i === 1 ? 'cart-red' : 'cart', tug + i * 3.75, side, 0.02); put('loader', tug + 3, side - 1.8, 1.5); }
    if (s.kind !== 'cargo' && s.kind !== 'mil') { if (v > 0.3) put(big ? 'catering-up-wide' : small ? 'catering' : 'catering-up', L * 0.82, W + 5.2, left, { up: sill }); if (big) put('catering-up-wide', L * 0.18, W + 5.2, left, { up: sill }); }
    if (hash(u, v) > 0.35) { put('hydrant', L * 0.46, s.span * 0.29, 0.05); put('crew', L * 0.46 - 3, s.span * 0.29 - 2, 4); }
    if (!bridge) { const d = boardingDoor(FLEET_FAMILIES[p.family]); put('stairs', (d?.station ?? 5) * p.scale, -(W + 2.4), Math.PI / 2); if (v > 0.6) put('bus', L * 0.2, -(W + 14), 0.1); }
    put('crew', -1.5, 2.6, 2.9); if (v < 0.4) put('pair', L * 0.6, W + 7.5, 1 + u); if (v > 0.8) put('van', L * 0.1, -(W + 9), 2.6);
    if (u < 0.05) put('marshal', -9, 0, Math.PI);
  }

  const roads = drives(f, height), texels = new Float32Array(Math.max(1, Math.ceil(roads.points.length / 4 / TABLE)) * TABLE * 4);
  texels.set(roads.points);
  for (const r of roads.routes) {
    const clusters = Math.max(1, Math.min(5, Math.round((r.n * STEP) / 420)));
    for (let c = 0; c < clusters; c++) {
      const u = hash(r.first + c * 5, r.n), kinds = [['tug', 'cart', 'cart', 'cart'], ['van'], ['tug-white', 'cart-red', 'cart', 'cart', 'cart'], ['bowser'], ['tug', 'dolly', 'dolly', 'dolly'], ['catering'], ['bus'], ['van'], ['tug', 'cart', 'cart'], ['belt-loader']][Math.floor(u * 10)];
      const want = (kinds.length > 1 ? 5.2 : 7.5) + u * 2, laps = Math.max(1, Math.round((want / STEP) * LAP / r.n)), pace = (laps * r.n) / LAP;
      let lag = 0;
      kinds.forEach((k, i) => { const len = GSE_KIT[k].length; lag += i ? len / 2 : 0; const a = [r.first, r.n, (((c / clusters + u * 0.1) * r.n - lag / STEP) % r.n + r.n) % r.n, pace], b = [...first[k], 1, u]; movers.push(...a, ...b); lampsOf(k, a, i ? [b[0], b[1], 0, b[3]] : b); lag += len / 2 + 0.25; });
    }
  }
  return { still: Float32Array.from(still), kinds: Uint8Array.from(kinds), rise: Float32Array.from(rise), of: Uint16Array.from(of), names: KINDS, movers: Float32Array.from(movers), roads: texels, lamps: Float32Array.from(lamps) };
}

/** Closed drives over the service roads of the aprons, there on one side and back on the other: points [x, y, z, heading] every STEP m. */
function drives({ roads, edge, fences, geo, runways, rank, x0, z0, k }, height) {
  const g = new Graph(), points = [], routes = [], lat = (2 * Math.atan(Math.exp(-z0 / 6378137)) - Math.PI / 2) * (180 / Math.PI), lon = (x0 / 6378137) * (180 / Math.PI), side = LEFT.some(([s, w, n, e]) => lat > s && lat < n && lon > w && lon < e) ? -LANE : LANE;
  const clear = (x, z) => edge.at(x, z) < 1.5 && runways.every((r) => { const dx = x - r.a[0], dz = z - r.a[1], s = dx * r.ux + dz * r.uz, c = Math.abs(-dx * r.uz + dz * r.ux); return s < -120 || s > r.len + 120 || c > r.half + 45; });
  if (rank === 'small') return { points, routes };
  for (const r of roads) {
    if (r.cls !== 'service' || r.brunnel === 'tunnel') continue;
    let last = null;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], n = Math.max(1, Math.ceil(hyp(bx - ax, bz - az) / 9));
      for (let q = i > 1 ? 1 : 0; q <= n; q++) { const x = ax + ((bx - ax) * q) / n, z = az + ((bz - az) * q) / n, here = clear(x, z) ? g.node(x, z) : null; if (last !== null && here !== null) g.edge(last, here, ''); last = here; }
    }
  }
  const used = new Set(), ends = g.nodes.map((n, i) => i).filter((i) => g.nodes[i].e.length && g.nodes[i].e.length !== 2).sort((a, b) => hash(a, 1) - hash(b, 1));
  for (const from of ends) {
    if (routes.length >= (rank === 'major' ? 16 : 5)) break;
    const path = [[g.nodes[from].x, g.nodes[from].z]];
    let at = from, by = -1, long = 0, fresh = 0;
    while (long < 900) {
      const n = g.nodes[at], back = path.length > 1 ? path.at(-2) : null, dir = back ? [n.x - back[0], n.z - back[1]] : [0, 0], next = n.e.filter((e) => e !== by && !g.edges[e].dead).map((e) => { const o = g.nodes[g.edges[e].a === at ? g.edges[e].b : g.edges[e].a], l = hyp(o.x - n.x, o.z - n.z) || 1; return [((o.x - n.x) * dir[0] + (o.z - n.z) * dir[1]) / l / (hyp(...dir) || 1) - (used.has(e) ? 1.4 : 0) + 0.5 * hash(e, from), e]; }).sort((a, b) => b[0] - a[0])[0];
      if (!next) break;
      const e = g.edges[next[1]], to = e.a === at ? e.b : e.a, l = hyp(g.nodes[to].x - n.x, g.nodes[to].z - n.z);
      if (!used.has(next[1])) fresh += l;
      used.add(next[1]); by = next[1]; at = to; long += l; path.push([g.nodes[to].x, g.nodes[to].z]);
    }
    if (long < 150 || fresh < long * 0.5) continue;
    const thin = rounded(path.filter((q, i) => !i || i === path.length - 1 || i % 2 === 0), 12), loop = [...beside(thin, side), ...beside([...thin].reverse(), side)], total = loop.reduce((s, q, i) => s + hyp(q[0] - loop[(i + 1) % loop.length][0], q[1] - loop[(i + 1) % loop.length][1]), 0), n = Math.round(total / STEP), first = points.length / 4, xz = [];
    for (let i = 0, k2 = 0, done = 0; i < n; i++) { const want = (i * total) / n; let a = loop[k2], b = loop[(k2 + 1) % loop.length], l = hyp(b[0] - a[0], b[1] - a[1]); while (done + l < want && k2 < loop.length - 1) { done += l; k2++; a = loop[k2]; b = loop[(k2 + 1) % loop.length]; l = hyp(b[0] - a[0], b[1] - a[1]); } const t = l ? (want - done) / l : 0; xz.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    xz.forEach(([x, z], i) => { const a = xz[(i + n - 1) % n], b = xz[(i + 1) % n], y = height(x, z); points.push(x, Number.isFinite(y) ? y : 0, z, Math.atan2(b[1] - a[1], b[0] - a[0])); });
    routes.push({ first, n });
  }
  return { points, routes };
}
/** A line moved to the right of the way it runs. */
const beside = (p, by) => p.map(([x, z], i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [x - ((b[1] - a[1]) / l) * by, z + ((b[0] - a[0]) / l) * by]; });
