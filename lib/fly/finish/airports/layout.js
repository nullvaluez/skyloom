import { projectAirportPoint } from '../../operations-airports.js';
import { EdgeField } from './edge.js';
import { singles } from './outline.js';
import { LineIndex, taxiways } from './taxi.js';

/**
 * One airport from its catalogue rows (both ends of every runway) and its map features, in metres: x east, z south,
 * origin in the middle of the runways. Pure; the worker and Node run the same code. ground.js, marks.js, lamps.js and
 * the engines that place things read what this returns and never the map itself.
 */
const R = 6378137;
const hyp = Math.hypot;

/** What is built at an airport of each rank. taxi, shoulder: m; hold: from the runway's centre line; radius: of a turn. */
const RANK = {
  major: { taxi: 23, shoulder: 10.5, hold: 86, radius: 45, runwayShoulder: 10.5, pad: 120 },
  regional: { taxi: 18, shoulder: 4, hold: 76, radius: 34, runwayShoulder: 5, pad: 60 },
  small: { taxi: 11, shoulder: 0, hold: 40, radius: 18, runwayShoulder: 0, pad: 0 },
};
const MILITARY = /\b(air (force )?base|AFB|naval air|air station|army air|RAF|marine corps|joint base|air national guard|fliegerhorst|base a[ée]rea|base a[ée]rienne)\b/i;

export const inside = (rings, x, z) => {
  let hit = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) hit = !hit;
  return hit;
};

function runwayOf(row, local, rank) {
  const p = projectAirportPoint(row.a.lon, row.a.lat), q = projectAirportPoint(row.b.lon, row.b.lat), a = local(p.x, p.z), b = local(q.x, q.z), len = hyp(b[0] - a[0], b[1] - a[1]);
  const spec = RANK[rank];
  return {
    id: row.id, names: [row.runway, row.reciprocal], a, b, len, ux: (b[0] - a[0]) / len, uz: (b[1] - a[1]) / len, half: row.width / 2,
    ya: row.a.elevation, yb: row.b.elevation, displaced: [row.thresholdA || 0, row.thresholdB || 0], lit: row.lighted ?? row.authored !== false,
    shoulder: row.width >= 28 ? spec.runwayShoulder : 0, pads: [0, 0], grass: false,
  };
}

/** Along and across a runway, from its first end; across is positive to the right. */
export const runwayAt = (r, x, z) => { const dx = x - r.a[0], dz = z - r.a[1]; return [dx * r.ux + dz * r.uz, -dx * r.uz + dz * r.ux]; };
export const onRunway = (r, s, c) => [r.a[0] + r.ux * s - r.uz * c, r.a[1] + r.uz * s + r.ux * c];

export function buildLayout(rows, data) {
  let x0 = 0, z0 = 0;
  for (const r of rows) for (const e of [r.a, r.b]) { const p = projectAirportPoint(e.lon, e.lat); x0 += p.x / rows.length / 2; z0 += p.z / rows.length / 2; }
  const k = Math.cosh(z0 / R), local = (x, z) => [(x - x0) / k, (z - z0) / k];
  const flat = (p) => { const out = []; for (let i = 0; i < p.length; i += 2) out.push(local(p[i], p[i + 1])); return out; };
  const longest = rows.reduce((m, r) => { const p = projectAirportPoint(r.a.lon, r.a.lat), q = projectAirportPoint(r.b.lon, r.b.lat); return Math.max(m, hyp(q.x - p.x, q.z - p.z) / k); }, 0), widest = Math.max(...rows.map((r) => r.width));
  const rank = longest >= 2300 && widest >= 42 ? 'major' : widest >= 28 && (longest >= 1500 || data.gates.length > 3) ? 'regional' : 'small', spec = RANK[rank];
  const runways = rows.map((r) => runwayOf(r, local, rank)), name = rows[0].name;

  // ---- what the map has ---------------------------------------------------------
  const span = (2 * Math.PI * R) / 2 ** data.z, onBorder = (v) => { const s = v / span; return Math.abs(s - Math.round(s)) * span < 0.4; };
  const cut = (ax, az, bx, bz) => (Math.abs(ax - bx) < 0.05 && onBorder(ax * k + x0)) || (Math.abs(az - bz) < 0.05 && onBorder(az * k + z0));
  const reach = longest / 2 + 4500, near = (r) => r.some(([x, z]) => Math.abs(x) < reach && Math.abs(z) < reach);
  const fences = data.aerodromes.map((a) => a.rings.map(flat)), fenced = (x, z) => fences.some((f) => inside(f, x, z));
  const mine = (pts) => near(pts) && (!fences.length || pts.some(([x, z]) => fenced(x, z)) || runways.some((r) => { const [s, c] = runwayAt(r, ...pts[0]); return s > -300 && s < r.len + 300 && Math.abs(c) < 500; }));
  const paved = data.pavements.filter((p) => p.cls !== 'heliport' && p.cls !== 'helipad').map((p) => ({ cls: p.cls, ref: p.ref, rings: p.rings.map(flat) })).filter((p) => mine(p.rings[0]));
  const lines = data.taxiwayLines.map((l) => ({ ref: l.ref, pts: flat(l.pts) })).filter((l) => mine(l.pts));
  const buildings = data.buildings.flatMap((b) => singles(b.pieces.map((p) => p.map(flat)), cut).map((s) => ({ height: b.height, floor: b.minHeight || 0, colour: b.colour, ...s }))).filter((b) => mine([[b.x, b.z]]));
  const roads = data.roads.map((r) => ({ cls: r.cls, service: r.service, brunnel: r.brunnel, pts: flat(r.pts) })).filter((r) => mine(r.pts));
  const gates = data.gates.map((g) => ({ ref: g.ref, x: (g.x - x0) / k, z: (g.z - z0) / k })).filter((g) => mine([[g.x, g.z]]));

  // Blast pads: as long as the map's runway runs on past the end, or the usual length where there is room for it.
  const strips = paved.filter((p) => p.cls === 'runway');
  for (const r of runways) for (const end of [0, 1]) {
    let out = 0;
    for (const p of strips) for (const [x, z] of p.rings[0]) { const [s, c] = runwayAt(r, x, z), past = end ? s - r.len : -s; if (Math.abs(c) < r.half + 14 && past < 330) out = Math.max(out, past); }
    if (out < 25 && spec.pad) { const tip = end ? r.len + spec.pad + 40 : -spec.pad - 40; if (fenced(...onRunway(r, tip, 0)) && fenced(...onRunway(r, tip, 40)) && fenced(...onRunway(r, tip, -40))) out = spec.pad; }
    r.pads[end] = out < 25 ? 0 : Math.min(300, out);
  }

  // ---- paving -------------------------------------------------------------------
  const taxi = taxiways(lines, runways, spec.radius);
  let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
  const grow = ([x, z]) => { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); };
  for (const r of runways) for (const s of [-r.pads[0], r.len + r.pads[1]]) for (const c of [-r.half, r.half]) grow(onRunway(r, s, c));
  for (const w of taxi.ways) w.pts.forEach(grow);
  for (const p of paved) p.rings[0].forEach(grow);
  const edge = new EdgeField({ x0: bx0 - 64, z0: bz0 - 64, x1: bx1 + 64, z1: bz1 + 64 });
  for (const p of paved) if (p.cls !== 'runway') edge.area(p.rings, cut);
  for (const w of taxi.ways) edge.strip(w.pts, spec.taxi / 2);
  for (const t of taxi.turns) edge.strip(t.pts, spec.taxi / 2);
  edge.close(spec.radius * 0.22);
  for (const r of runways) edge.box(onRunway(r, -r.pads[0], 0), onRunway(r, r.len + r.pads[1], 0), r.half);
  edge.spread();

  const out = { ident: rows[0].ident ?? rows[0].id, name, rank, spec, military: MILITARY.test(name), x0, z0, k, geo: (lat, lon) => { const p = projectAirportPoint(lon, lat); return local(p.x, p.z); }, runways, taxi, aprons: paved.filter((p) => p.cls === 'apron'), buildings, roads, gates, fences, edge, cut };
  out.holds = holdingPositions(out);
  return out;
}

/** Where taxiways stop before a runway: { x, z, ux, uz (toward it), runway, ref }. */
function holdingPositions({ taxi, runways, spec }) {
  const out = [];
  for (const w of taxi.ways) for (const r of runways) {
    const at = w.pts.map(([x, z]) => runwayAt(r, x, z)), keep = Math.max(spec.hold, r.half + 22);
    for (let i = 1; i < at.length; i++) for (const way of [1, -1]) {
      const [s0, c0] = at[way > 0 ? i - 1 : i], [s1, c1] = at[way > 0 ? i : i - 1], d0 = Math.abs(c0), d1 = Math.abs(c1);
      if (!(d0 >= keep && d1 < keep) || c0 * c1 < 0 || s1 < -keep || s1 > r.len + keep) continue;
      // Only ways that go on to the runway: a taxiway beside it may pass within the distance.
      let goes = false;
      for (let j = way > 0 ? i : i - 1, run = 0; j >= 0 && j < at.length && run < 400; j += way) {
        if (Math.abs(at[j][1]) < r.half + 12 && at[j][0] > -20 && at[j][0] < r.len + 20) { goes = true; break; }
        if (j + way >= 0 && j + way < at.length) run += hyp(at[j + way][0] - at[j][0], at[j + way][1] - at[j][1]);
      }
      if (!goes) continue;
      const t = (d0 - keep) / (d0 - d1), p = w.pts[way > 0 ? i - 1 : i], q = w.pts[way > 0 ? i : i - 1], len = hyp(q[0] - p[0], q[1] - p[1]) || 1;
      const x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t;
      if (out.some((h) => hyp(h.x - x, h.z - z) < 20)) continue;
      if (runways.some((o) => { const [s, c] = runwayAt(o, x, z); return s > -10 && s < o.len + 10 && Math.abs(c) < o.half + 6; })) continue; // on another runway
      out.push({ x, z, ux: (q[0] - p[0]) / len, uz: (q[1] - p[1]) / len, runway: r, ref: w.ref, s: s0 + (s1 - s0) * t });
    }
  }
  return out;
}

export { hyp };
