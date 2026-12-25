import { balcony, clubhouse } from './balcony.js';
import { planBridges } from './bridge.js';
import { buildings, measure, sortOut } from './buildings.js';
import { planFleet } from './fleet-bake.js';
import { gradeAt, gradeField } from './grade.js';
import { halves } from './half.js';
import { LAMP_FLOATS, lamps } from './lamps.js';
import { buildLayout } from './layout.js';
import { life } from './life.js';
import { MARK_FLOATS, paint } from './marks.js';
import { mastGrid } from './mast-light.js';
import { placeStands } from './stands.js';
import { toneMaps } from './tone.js';
import { towerSites } from './towers.js';

/**
 * One airport, ready to draw: typed arrays and plain numbers, made in the worker (or in Node) from the catalogue's rows,
 * the merged map features, the elevation and the satellite photo. relief and photo take scene coordinates.
 */
const CELL = { major: 32, regional: 24, small: 16 }, REACH = 56; // m: the sheet ends this far from the paving
const US = [[24, -125, 50, -66], [51, -180, 72, -129], [18, -161, 23, -154]];

/** The last layouts, for whoever asks for a way over their taxiways (trips.js). */
export const kept = new Map();

export function buildField(rows, data, { relief, photo, wet }) {
  const all = [...rows, ...unlisted(rows, data, relief)], f = buildLayout(all, data), scene = (g) => (x, z) => g(x * f.k + f.x0, z * f.k + f.z0);
  f.stands = placeStands(f);
  f.sorted = sortOut(f);
  const house = clubhouse(f);
  if (house) f.sorted.push(house);
  f.towers = towerSites(f);
  const grade = gradeField(f, scene(relief), scene(wet)), at = {}, height = (x, z) => (gradeAt(grade, x, z, at) ? at.h : NaN);
  for (const s of f.stands) s.y = height(s.x - s.ux * s.length * 0.4, s.z - s.uz * s.length * 0.4);
  f.fleet = planFleet(f);
  measure(f, height);
  f.balcony = balcony(f, height); // before the masts: none may stand in its view
  const light = lamps(f, height), tone = toneMaps(f, scene(photo), light.masts), marks = paint(f, light.masts), n = marks.length / MARK_FLOATS, rise = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { rise[i * 2] = height(marks[i * 12], marks[i * 12 + 1]); rise[i * 2 + 1] = height(marks[i * 12 + 2], marks[i * 12 + 3]); }
  const feet = new Float32Array(light.data.length / LAMP_FLOATS); // the ground under every lamp
  for (let i = 0; i < feet.length; i++) { const [x, y, z] = light.data.subarray(i * LAMP_FLOATS, i * LAMP_FLOATS + 3), g = height(x, z); feet[i] = Number.isFinite(g) ? Math.min(g, y - 0.02) : y - 0.4; }
  f.bridges = planBridges(f, height);
  kept.delete(f.ident); kept.set(f.ident, { f, height }); if (kept.size > 6) kept.delete(kept.keys().next().value);
  const lat = rows[0].a.lat, lon = rows[0].a.lon, faa = US.some(([s, w, a, e]) => lat > s && lat < a && lon > w && lon < e);
  return {
    ident: f.ident, name: f.name, rank: f.rank, military: f.military, faa, x0: f.x0, z0: f.z0, k: f.k, taxi: f.spec.taxi, shoulder: f.spec.shoulder,
    rows: all.slice(rows.length),
    runways: f.runways.map((r) => ({ id: r.id, names: r.names, a: r.a, b: r.b, ux: r.ux, uz: r.uz, len: r.len, half: r.half, displaced: r.displaced, pads: r.pads, shoulder: r.shoulder, lit: r.lit, concrete: r.concrete, grass: r.grass, ya: r.ya, yb: r.yb })),
    edge: { x0: f.edge.x0, z0: f.edge.z0, step: f.edge.step, nx: f.edge.nx, nz: f.edge.nz, data: halves(f.edge.d) },
    grade, tone, sheet: sheet(f, height), marks, rise, lamps: light.data, feet, masts: light.masts, mastGrid: mastGrid(light.masts, { x0: f.edge.x0, z0: f.edge.z0, w: f.edge.nx * f.edge.step, h: f.edge.nz * f.edge.step }), bridges: f.bridges, built: buildings(f, height, light.masts), balcony: f.balcony, stands: f.stands, fleet: f.fleet, towers: f.towers, life: life(f, height),
  };
}
/** The buffers of a field, to hand over instead of copying. */
export const buffers = (f) => [f.edge.data, f.grade.height, f.grade.share, f.tone.tone, f.tone.ground, f.sheet.position, f.sheet.index, f.marks, f.rise, f.lamps, f.feet, f.built.position, f.built.normal, f.built.wall, f.built.top, f.built.index, f.mastGrid.data, f.mastGrid.at, f.life.still, f.life.kinds, f.life.rise, f.life.of, f.life.movers, f.life.roads, f.life.lamps].map((a) => a.buffer);

/** Runways the map has and the catalogue row list has not (the authored airports of Ohio list one each). */
function unlisted(rows, data, relief) {
  const R = 6378137, lonOf = (x) => (x / R) * (180 / Math.PI), latOf = (z) => (2 * Math.atan(Math.exp(-z / R)) - Math.PI / 2) * (180 / Math.PI), out = [];
  if (!rows.every((r) => r.authored !== false)) return out;
  const known = rows.map((r) => ({ x: (R * r.a.lon * Math.PI) / 180, z: -R * Math.log(Math.tan(Math.PI / 4 + (r.a.lat * Math.PI) / 360)), qx: (R * r.b.lon * Math.PI) / 180, qz: -R * Math.log(Math.tan(Math.PI / 4 + (r.b.lat * Math.PI) / 360)) }));
  const pieces = new Map(); // one runway is often mapped in several lines
  for (const l of data.runwayLines) if (/^\d{1,2}[LRC]?\/\d{1,2}[LRC]?$/.test(l.ref ?? '')) pieces.set(l.ref, [...(pieces.get(l.ref) ?? []), ...l.pts]);
  for (const [ref, p] of pieces) {
    const m = ref.split('/');
    let ax = p[0], az = p[1], bx = ax, bz = az;
    for (let turn = 0; turn < 2; turn++) { [ax, az, bx, bz] = [bx, bz, ax, az]; for (let i = 0; i < p.length; i += 2) if (Math.hypot(p[i] - ax, p[i + 1] - az) > Math.hypot(bx - ax, bz - az)) { bx = p[i]; bz = p[i + 1]; } }
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (Math.hypot(bx - ax, bz - az) < 500 || known.some((k) => { const d = Math.hypot(k.qx - k.x, k.qz - k.z); return Math.abs((mx - k.x) * (k.qz - k.z) - (mz - k.z) * (k.qx - k.x)) / d < 60 && Math.hypot(mx - (k.x + k.qx) / 2, mz - (k.z + k.qz) / 2) < d; })) continue;
    const bearing = (Math.atan2(bx - ax, -(bz - az)) * 180) / Math.PI, turn = Math.abs(((bearing - Number.parseInt(m[0], 10) * 10 + 540) % 360) - 180);
    if (turn > 90) [ax, az, bx, bz] = [bx, bz, ax, az];
    const ya = relief(ax, az), yb = relief(bx, bz);
    if (!Number.isFinite(ya) || !Number.isFinite(yb)) continue;
    out.push({ id: `${rows[0].ident ?? rows[0].id}:${m[0]}-${m[1]}`, ident: rows[0].ident ?? rows[0].id, name: rows[0].name, runway: m[0], reciprocal: m[1], width: rows[0].width, a: { lat: latOf(az), lon: lonOf(ax), elevation: ya }, b: { lat: latOf(bz), lon: lonOf(bx), elevation: yb }, lighted: true, authored: false });
  }
  return out;
}

/** A grid over the paving and the strip beside it, its corners on the graded ground. */
function sheet({ edge, rank, runways }, height) {
  const c = CELL[rank], nx = Math.ceil((edge.nx * edge.step) / c), nz = Math.ceil((edge.nz * edge.step) / c), id = new Int32Array((nx + 1) * (nz + 1)).fill(-1), position = [], index = [];
  const near = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) near[j * (nx + 1) + i] = edge.at(edge.x0 + i * c, edge.z0 + j * c);
  const vertex = (i, j) => { const k = j * (nx + 1) + i; if (id[k] < 0) { const x = edge.x0 + i * c, z = edge.z0 + j * c; id[k] = position.length / 3; position.push(x, height(x, z), z); } return id[k]; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * (nx + 1) + i;
    if (Math.min(near[k], near[k + 1], near[k + nx + 1], near[k + nx + 2]) > REACH) continue;
    const a = vertex(i, j), b = vertex(i + 1, j), d = vertex(i, j + 1), e = vertex(i + 1, j + 1);
    index.push(a, d, b, b, d, e);
  }
  return { position: Float32Array.from(position), index: Uint32Array.from(index), cell: c };
}

