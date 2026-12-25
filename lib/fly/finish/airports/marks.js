import { Matrix4, Vector3 } from 'three';
import { airframeLayout } from '../../fleet-layout.js';
import { FLEET_FAMILIES } from '../../fleet-types.js';
import { hyp, runwayAt } from './layout.js';
import { PLACES } from './places.js';
import { poolOf } from './tone.js';

/**
 * Everything painted or worn into the ground except the runways' own markings (sheet-shader.js draws those).
 * One mark is a strip from a to b: 12 floats, drawn by marks-shader.js in this order, later over earlier.
 *   x0 z0 x1 z1 | half width, kind, colour, along at the start (m) | dash (m), gap (m), strength, extra
 */
export const MARK = { line: 0, dash: 1, hold: 2, tyres: 3, glyph: 4, zipper: 5, stain: 6, shadow: 7 };
export const PAINT = { white: 0, yellow: 1, red: 2, black: 3 };
export const MARK_FLOATS = 12;

class Marks {
  constructor() { this.v = []; }
  one(a, b, half, kind, colour, along = 0, dash = 0, gap = 0, strength = 1, extra = 0) { this.v.push(a[0], a[1], b[0], b[1], half, kind, colour, along, dash, gap, strength, extra); }
  /** A strip a segment of a line; the short pieces of a curve are joined into steps of two metres. */
  path(p, half, kind, colour, { from = 0, to = Infinity, off = 0, dash = 0, gap = 0, strength = 1, extra = 0 } = {}) {
    let s = 0, a = null, at = 0;
    for (let i = 1; i < p.length; i++) {
      const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], l = hyp(dx, dz);
      if (l < 1e-6) continue;
      const lo = Math.max(from, s), hi = Math.min(to, s + l);
      if (hi > lo) {
        const nx = (-dz / l) * off, nz = (dx / l) * off, on = (t) => [p[i - 1][0] + (dx * (t - s)) / l + nx, p[i - 1][1] + (dz * (t - s)) / l + nz];
        a ??= on(lo);
        const b = on(hi);
        if (hyp(b[0] - a[0], b[1] - a[1]) > 2.2 || i === p.length - 1 || hi === to) { this.one(a, b, half, kind, colour, at, dash, gap, strength, extra); a = b; at = hi; }
      }
      s += l;
    }
  }
}

/** The parts of a line where keep(x, z) holds, as [from, to] along it. */
function runs(p, keep) {
  const out = [];
  let s = 0, from = null;
  for (let i = 1; i < p.length; i++) {
    const l = hyp(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), n = Math.max(1, Math.ceil(l / 2));
    for (let k = 0; k <= n; k++) {
      const t = k / n, at = s + l * t;
      if (keep(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t)) from ??= at;
      else if (from !== null) { out.push([from, at]); from = null; }
    }
    s += l;
  }
  if (from !== null) out.push([from, s]);
  return out;
}

export function paint(f, masts = []) {
  const { taxi, runways, holds, spec, stands = [], aprons, roads, edge, rank } = f, tyres = new Marks(), m = new Marks(), big = rank !== 'small';
  const onRunway = (x, z, more = 0) => runways.some((r) => { const [s, c] = runwayAt(r, x, z); return s > -more && s < r.len + more && Math.abs(c) < r.half + more; });
  const line = rank === 'major' ? 0.15 : big ? 0.11 : 0.08, lead = stands.leads ?? new Set();

  taxi.ways.forEach((w, i) => {
    if (lead.has(i)) { m.path(w.pts, 0.25, MARK.line, PAINT.black, { strength: 0.8 }); m.path(w.pts, 0.1, MARK.line, PAINT.yellow); return; }
    tyres.path(w.pts, big ? 6 : 3, MARK.tyres, PAINT.black, { strength: 0.8 });
    for (const [from, to] of runs(w.pts, (x, z) => !onRunway(x, z, 0.5))) m.path(w.pts, line, MARK.line, PAINT.yellow, { from, to });
  });
  for (const t of taxi.turns) {
    tyres.path(t.pts, big ? 5 : 3, MARK.tyres, PAINT.black, { strength: 0.45 });
    m.path(t.pts, line, MARK.line, PAINT.yellow);
  }
  // Before a runway: the four lines one must not cross, and dashes beside the centre line that announce them.
  for (const h of holds) {
    const half = spec.taxi / 2 - 0.4, a = [h.x - h.uz * half, h.z + h.ux * half], b = [h.x + h.uz * half, h.z - h.ux * half];
    m.one(a, b, 1.05, MARK.hold, PAINT.yellow);
    if (big) for (const side of [-1, 1]) for (let s = 3; s < 45; s += 5.5) {
      const x = h.x - h.ux * s - h.uz * side * 0.45, z = h.z - h.uz * s + h.ux * side * 0.45;
      if (taxi.index.nearest(x, z, 0.7)) m.one([x, z], [x - h.ux * 2.7, z - h.uz * 2.7], 0.075, MARK.line, PAINT.yellow);
    }
  }
  // Stands: the line to the stop, the stop bar, the red box round the aircraft, what drips from it.
  for (const s of stands) {
    const at = (back, side) => [s.x - s.ux * back - s.uz * side, s.z - s.uz * back + s.ux * side];
    if (s.kind === 'light') { m.one(at(s.length + 2, -s.span / 2 + 1.5), at(s.length + 2, s.span / 2 - 1.5), 0.06, MARK.line, PAINT.white); continue; }
    if (s.line === undefined) { m.one(at(s.length + 12, 0), at(4, 0), 0.25, MARK.line, PAINT.black, 0, 0, 0, 0.8); m.one(at(s.length + 12, 0), at(4, 0), 0.1, MARK.line, PAINT.yellow); } // black beside the yellow, or it is lost on concrete
    m.one(at(5.2, -1.5), at(5.2, 1.5), 0.26, MARK.line, PAINT.black, 0, 0, 0, 0.8); m.one(at(5.2, -1.4), at(5.2, 1.4), 0.15, MARK.line, PAINT.yellow);
    const w = s.span / 2 + 1.6;
    for (const side of [-1, 1]) { m.one(at(-4, side * w), at(s.length * 0.8, side * w), 0.1, MARK.line, PAINT.red); m.one(at(s.length * 0.8, side * w), at(s.length + 1.5, side * s.span * 0.2), 0.1, MARK.line, PAINT.red); }
    m.one(at(-4, -w), at(-4, w), 0.1, MARK.line, PAINT.red);
    const L = s.length, drip = (back, side, long, half, k) => tyres.one(at(back + long / 2, side), at(back - long / 2, side), half, MARK.stain, PAINT.black, 0, 0, 0, k);
    for (const side of [-1, 1]) drip(L * 0.47, side * s.span * 0.165, L * 0.36, s.span * 0.11, 0.85); // engines, wheels, the nose, the tail's little turbine
    drip(L * 0.53, 0, L * 0.26, s.span * 0.13, 0.75); drip(L * 0.14, 0, 8, 2.4, 0.6); drip(L * 0.92, 0, 6, 2, 0.45);
  }
  // Vehicle roads across the apron: white edges, a dashed middle.
  if (big && aprons.length) for (const r of roads) {
    if (r.brunnel === 'tunnel' || r.cls !== 'service') continue;
    for (const [from, to] of runs(r.pts, (x, z) => edge.at(x, z) < -3 && !onRunway(x, z, 8))) {
      if (to - from < 14) continue;
      for (const side of [-1, 1]) m.path(r.pts, 0.15, MARK.zipper, PAINT.white, { from, to, off: side * 3.6, dash: 0.6, gap: 0.6 });
      m.path(r.pts, 0.07, MARK.dash, PAINT.white, { from, to, dash: 3, gap: 3 });
    }
  }
  const circle = PLACES[f.ident]?.circle;
  if (circle) { // round the windsock of a small American field: twenty dashes, and beside them which way one turns to land
    const [x, z] = f.geo(...circle), at = (a, r) => [x + Math.cos(a) * r, z + Math.sin(a) * r];
    for (let k = 0; k < 20; k++) m.one(at((k / 20) * 2 * Math.PI - 0.09, 15.2), at((k / 20) * 2 * Math.PI + 0.09, 15.2), 0.45, MARK.line, PAINT.white);
    for (const r of runways) for (const way of [-1, 1]) { const a = Math.atan2(r.uz * way, r.ux * way), p = at(a, 18), q = at(a, 24), n = [-r.uz * way * 5.5, r.ux * way * 5.5]; m.one(p, q, 0.45, MARK.line, PAINT.white); m.one(q, [q[0] + n[0], q[1] + n[1]], 0.45, MARK.line, PAINT.white); }
  }
  return Float32Array.from([...tyres.v, ...m.v, ...shadows(f, masts, (tyres.v.length + m.v.length) / MARK_FLOATS)]);
}

/** At night: what an aircraft keeps from its two nearest masts, thrown over the concrete behind it. A strip narrows to `extra` of its width. p.dark: its marks, [first, how many]. */
function shadows({ fleet = [] }, masts, before) {
  const m = new Marks(), M = new Matrix4(), v = new Vector3();
  for (const p of fleet) {
    const near = masts.map((q) => [hyp(q[0] - p.x, q[1] - p.z), q]).filter(([d]) => d < 105).sort((a, b) => a[0] - b[0]);
    p.dark = [before + m.v.length / MARK_FLOATS, 0]; if (!near.length || p.r < 9) continue;
    const l = airframeLayout(FLEET_FAMILIES[p.family]), w = (t) => l.wingAt(l.semi * t), all = near.reduce((s, [d]) => s + poolOf(d), 0.05), foot = p.matrix[13] - l.groundOffset * p.scale;
    M.fromArray(p.matrix);
    for (const [d, [x, z, y, tall]] of near.slice(0, 2)) {
      const to = (a, b, c) => { v.set(a, b, c).applyMatrix4(M); const q = (y + tall - foot) / Math.max(4, y + tall - v.y); return [x + (v.x - x) * q, z + (v.z - z) * q]; }, dark = Math.min(0.92, (1.05 * poolOf(d)) / all);
      const strip = (a, b, half, end) => m.one(to(...a), to(...b), half * 1.12, MARK.shadow, PAINT.black, 0, 0, end, dark);
      strip([0, 0, -l.len * 0.47], [0, 0, l.len * 0.18], l.hw, 1); strip([0, 0, l.len * 0.18], [0, l.hh * 0.4, l.len * 0.47], l.hw, 0.4);
      if (!l.style || l.semi < 4) continue;
      const r = w(0.08), k = w(0.4), t = w(0.98), mid = (q) => q.le + q.chord / 2;
      for (const s of [-1, 1]) { strip([s * l.semi * 0.06, r.y, mid(r)], [s * l.semi * 0.4, k.y, mid(k)], r.chord / 2, k.chord / r.chord); strip([s * l.semi * 0.4, k.y, mid(k)], [s * l.semi * 0.98, t.y, mid(t)], k.chord / 2, t.chord / k.chord); strip([0, l.hh * 0.6, l.len * 0.42], [s * l.semi * 0.34, l.hh * 0.7, l.len * 0.46], l.len * 0.035, 0.5); }
    }
    p.dark[1] = before + m.v.length / MARK_FLOATS - p.dark[0];
  }
  return m.v;
}
