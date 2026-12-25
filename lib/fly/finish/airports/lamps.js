import { Matrix4, Vector3 } from 'three';
import { airframeLayout } from '../../fleet-layout.js';
import { FLEET_FAMILIES } from '../../fleet-types.js';
import { planeAt } from './grade.js';
import { hyp, inside, onRunway, runwayAt } from './layout.js';
import { ringArea } from './outline.js';
import { BUILT } from './solid.js';
import { beaconAt } from './towers.js';

/**
 * Every lamp of an airport, after FAA AC 150/5340-30 and ICAO Annex 14. One lamp is 12 floats, drawn by lamps-shader.js:
 *   x y z kind | direction it shines (x, z), sharpness, phase or angle | colour, colour behind, candela, candela behind
 * Candela are those of the fitting at full step; at night the whole field is run lower, as a tower does.
 */
export const LAMP = { all: 0, one: 1, two: 2, papi: 3, rabbit: 4, beacon: 5, wink: 6, strobe: 7, pulse: 8 };
export const HUE = { white: 0, amber: 1, green: 2, red: 3, blue: 4, taxi: 5, flood: 6, flash: 7 };
export const LAMP_FLOATS = 12;
export const GLIDE = 3, AIM = 300; // degrees, m past the threshold: PHYSICS aims there

export function lamps(f, height) {
  const { runways, taxi, holds, spec, edge, rank, stands = [] } = f, v = [], big = rank === 'major';
  const lamp = (x, y, z, kind, dx, dz, sharp, phase, a, b, cd, cdBack = 0) => v.push(x, y, z, kind, dx, dz, sharp, phase, a, b, cd, cdBack);
  const lit = runways.some((r) => r.lit), masts = [];

  for (const r of runways) {
    if (!r.lit) continue;
    const { ux, uz, len, half } = r, put = (s, c, h) => { const [x, z] = onRunway(r, s, c); return [x, planeAt(r, Math.min(len, Math.max(0, s))) + h, z]; };
    const good = len > 1500 && half > 14, caution = Math.min(610, len / 2);
    // Edge: white both ways, amber over the last 2,000 ft of the way one is going, red before a displaced threshold.
    const n = Math.max(2, Math.round(len / 60));
    for (let i = 1; i < n; i++) for (const side of [-1, 1]) {
      const s = (i / n) * len, [x, y, z] = put(s, side * (half + 2.4), 0.35);
      const on = s < r.displaced[0] - 5 ? HUE.red : good && s > len - caution ? HUE.amber : HUE.white, back = len - s < r.displaced[1] - 5 ? HUE.red : good && s < caution ? HUE.amber : HUE.white;
      lamp(x, y, z, LAMP.two, -ux, -uz, good ? 26 : 5, 0, on, back, good ? 9000 : 900, good ? 9000 : 900);
    }
    for (const end of [0, 1]) {
      const d = r.displaced[end], way = end ? -1 : 1, at = (s, c, h) => put(end ? len - s : s, c * way, h), dx = -ux * way, dz = -uz * way; // s: past the pavement's end; the lamp shines back at who comes in
      const instrument = big && len > 2400 && half > 20, some = !instrument && good && rank !== 'small';
      const step = instrument ? 1.5 : 3, wide = half + (instrument ? 12 : 0);
      for (let c = -wide; c <= wide + 0.1; c += step) { if (!instrument && Math.abs(c) < half * 0.45) continue; lamp(...at(d, c, 0.15), LAMP.one, dx, dz, 14, 0, HUE.green, 0, good ? 6500 : 700); }
      for (let c = 1.5; c <= half; c += 3) if (instrument || c > half * 0.45) for (const q of [-c, c]) lamp(...at(0, q, 0.15), LAMP.one, -dx, -dz, 14, 0, HUE.red, 0, good ? 2500 : 400); // the end, for who runs out on it
      const glow = (s, c, hue, cd, sharp = 12) => { const [x, y, z] = at(d - s, c, 0), g = height(x, z); lamp(x, Math.max(y + 0.4, Number.isFinite(g) ? g + 0.6 : y), z, LAMP.one, dx, dz, sharp, 0, hue, 0, cd); };
      const run = (s, c, k) => { const [x, y, z] = at(d - s, c, 0), g = height(x, z); lamp(x, Math.max(y + 0.5, Number.isFinite(g) ? g + 0.7 : y), z, LAMP.rabbit, dx, dz, 6, k, HUE.flash, 0, 26000); };
      if (instrument) { // ALSF-2
        for (let s = 30; s <= 720; s += 30) for (let c = -2.1; c <= 2.2; c += 1.05) glow(s, c, HUE.white, 15000);
        for (let s = 30; s <= 270; s += 30) for (const c of [9.2, 10.7, 12.2]) for (const q of [-c, c]) glow(s, q, HUE.red, 5000);
        for (const [s, from, to] of [[150, 4, 9], [300, 4.5, 15]]) for (let c = from; c <= to; c += 1.5) for (const q of [-c, c]) glow(s, q, HUE.white, 15000);
        for (let s = 300, k = 14; s <= 720; s += 30, k--) run(s, 0, (14 - k) / 15);
      } else if (some) { // MALSR
        for (let s = 60; s <= 420; s += 60) for (let c = -1.5; c <= 1.6; c += 0.75) glow(s, c, HUE.white, 10000);
        for (let c = 5; c <= 10; c += 1.25) for (const q of [-c, c]) glow(300, q, HUE.white, 10000);
        for (let s = 480, k = 0; s <= 720; s += 60, k++) run(s, 0, k / 5);
      } else for (const c of [-half - 12, half + 12]) { const [x, y, z] = at(d, c, 0.6); lamp(x, y, z, LAMP.strobe, dx, dz, 5, 0, HUE.flash, 0, good ? 15000 : 4000); }
      if (instrument) for (let s = 30; s <= 900; s += 30) for (const c of [9.6, 11.1, 12.6]) for (const q of [-c, c]) lamp(...at(d + s, q, 0.05), LAMP.one, dx, dz, 18, 0, HUE.white, 0, 5000);
      // PAPI: left of who comes in, where the glide path meets the ground. The outer box looks lowest.
      if (half > 9) for (let k = 0; k < 4; k++) { const [x, y, z] = at(d + AIM, -(half + 15 + 9 * k), 0.6); lamp(x, y, z, LAMP.papi, dx, dz, 6, GLIDE + [0.5, 1 / 6, -1 / 6, -0.5][k], HUE.white, HUE.red, 16000, 6000); }
    }
    if (big && len > 2400 && half > 20) for (let s = 7.5; s < len; s += 15) {
      const [x, y, z] = put(s, 0.6, 0.03), left = len - s, k = Math.round((s - 7.5) / 15), hue = (l) => (l < 300 || (l < 900 && k % 2) ? HUE.red : HUE.white);
      lamp(x, y, z, LAMP.two, -ux, -uz, 40, 0, hue(left), hue(s), 5000, 5000);
    }
  }

  if (lit) {
    // Taxiways: blue along the edges, green down the middle of a large airport's.
    const clear = (x, z, more) => runways.every((r) => { const [s, c] = runwayAt(r, x, z); return s < -more || s > r.len + more || Math.abs(c) > r.half + more; });
    const seen = new Set(), once = (x, z, cell) => { const k = `${Math.round(x / cell)},${Math.round(z / cell)}`; if (seen.has(k)) return false; seen.add(k); return true; };
    const walk = (p, step, visit) => { let left = step / 2; for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], l = hyp(dx, dz); if (l < 1e-6) continue; for (; left < l; left += step) visit(p[i - 1][0] + (dx * left) / l, p[i - 1][1] + (dz * left) / l, dx / l, dz / l); left -= l; } };
    const ways = [...taxi.ways.filter((w, i) => !stands.leads?.has(i)).map((w) => [w.pts, 30, 15]), ...taxi.turns.map((t) => [t.pts, 12, 7.5])];
    for (const [p, blue, green] of ways) {
      walk(p, blue, (x, z, ux, uz) => { for (const side of [-1, 1]) { const o = side * (spec.taxi / 2 + 1.6), bx = x - uz * o, bz = z + ux * o; if (edge.at(bx, bz) > 0.8 && clear(bx, bz, 3) && once(bx, bz, 9)) lamp(bx, height(bx, bz) + 0.35, bz, LAMP.all, 0, 0, 0, 0, HUE.blue, 0, 9); } });
      if (big) walk(p, green, (x, z, ux, uz) => { if (clear(x, z, -4)) lamp(x, height(x, z) + 0.02, z, LAMP.two, ux, uz, 10, 0, HUE.taxi, HUE.taxi, 14, 14); });
    }
    for (const h of holds) for (const side of [-1, 1]) for (const k of [0, 1]) { // guard lamps wink left and right
      const o = side * (spec.taxi / 2 + 3 + k * 0.5), x = h.x - h.uz * o, z = h.z + h.ux * o;
      lamp(x, height(x, z) + 0.9, z, LAMP.wink, -h.ux, -h.uz, 4, k / 2, HUE.amber, 0, 1200);
    }
    // Masts over the stands and along the other aprons; their pools are in the tone map.
    const tall = big ? 25 : 18, mast = (x, z, dx, dz) => { const y = height(x, z); if (!Number.isFinite(y)) return; masts.push([x, z, y, tall]); for (const k of [-1, 0, 1]) lamp(x + k * 1.1, y + tall, z, LAMP.one, dx, dz, 0.8, 0, HUE.flood, 0, 5200); };
    const indoors = (x, z) => f.buildings.some((b) => b.floor < 6 && b.pieces.some((p) => [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dz]) => inside(p, x + dx, z + dz))));
    const view = f.balcony, inView = (x, z) => { if (!view) return false; const ahead = (x - view.x) * view.nx + (z - view.z) * view.nz; return ahead > -4 && ahead < 80 && Math.abs((z - view.z) * view.nx - (x - view.x) * view.nz) < 16 + ahead * 1.2; }; // before the lounge's windows
    for (const s of stands) {
      if (s.kind === 'light') continue;
      // Beside the nose, on whichever side no hall stands; else beside the tail.
      for (const [fore, side] of [[6, 1], [6, -1], [-s.length - 5, 1], [-s.length - 5, -1]]) {
        const x = s.x + s.ux * fore - s.uz * side * (s.span / 2 + 3), z = s.z + s.uz * fore + s.ux * side * (s.span / 2 + 3);
        if (indoors(x, z) || inView(x, z)) continue;
        if (!masts.some((m) => hyp(m[0] - x, m[1] - z) < 62)) mast(x, z, -s.ux, -s.uz);
        break;
      }
    }
    for (const a of f.aprons) {
      const r = a.rings[0], way = ringArea(r) > 0 ? 1 : -1;
      if (Math.abs(ringArea(r)) < 7000) continue;
      r.forEach(([ax, az], i) => {
        const [qx, qz] = r[(i + 1) % r.length], l = hyp(qx - ax, qz - az), nx = ((qz - az) / l) * way, nz = (-(qx - ax) / l) * way;
        if (l < 70 || f.cut(ax, az, qx, qz)) return;
        for (let s = 40; s < l - 25; s += 96) { const x = ax + ((qx - ax) * s) / l + nx * 4, z = az + ((qz - az) * s) / l + nz * 4; if (edge.at(x, z) > 2.5 && edge.at(x + nx * 9, z + nz * 9) > 4 && clear(x, z, 110) && !masts.some((m) => hyp(m[0] - x, m[1] - z) < 80)) mast(x, z, -nx, -nz); }
      });
    }
    // Over the doors of hangars, sheds and halls.
    for (const { b, kind, tall: h } of f.sorted) if (kind === BUILT.hangar || kind === BUILT.cargo || kind === BUILT.rows) for (const p of b.pieces) {
      const r = p[0], way = ringArea(r) > 0 ? 1 : -1, step = kind === BUILT.rows ? 24 : 17;
      r.forEach(([ax, az], i) => {
        const [qx, qz] = r[(i + 1) % r.length], l = hyp(qx - ax, qz - az), nx = ((qz - az) / l) * way, nz = (-(qx - ax) / l) * way;
        if (l < 15 || f.cut(ax, az, qx, qz) || edge.at((ax + qx) / 2 + nx * 8, (az + qz) / 2 + nz * 8) > 3) return;
        for (let s = step / 2; s < l; s += step) { const x = ax + ((qx - ax) * s) / l + nx * 0.9, z = az + ((qz - az) * s) / l + nz * 0.9, y = height(x, z); if (Number.isFinite(y)) lamp(x, y + Math.min(h - 0.8, 7), z, LAMP.one, nx, nz, 0.7, 0, HUE.flood, 0, 420); }
      });
    }
    const beacon = beaconAt(f), g = height(beacon.x, beacon.z);
    lamp(beacon.x, g + beacon.h, beacon.z, LAMP.beacon, 0, 0, 0, f.military ? 1 : 0, HUE.white, HUE.green, big ? 180000 : 60000);
    for (const t of f.towers) { const y = height(t.x, t.z); for (let k = 0; k < 3; k++) lamp(t.x + Math.cos(k * 2.1) * 6, y + t.h * 0.965 + 0.5, t.z + Math.sin(k * 2.1) * 6, LAMP.all, 0, 0, 0, 0, HUE.red, 0, 45); lamp(t.x, y + t.h + 5.6, t.z, LAMP.all, 0, 0, 0, 0, HUE.red, 0, 70); }
  }
  // Parked aircraft: some have their position lights on, a few their red beacon, about to leave.
  const at = new Vector3(), M = new Matrix4();
  for (const p of f.fleet) {
    const u = Math.abs(p.x * 0.713 + p.z * 1.371) % 1, a = airframeLayout(FLEET_FAMILIES[p.family]).anchors, put = (q, kind, hue, cd) => { if (!q) return; at.set(q.x, q.y, q.z).applyMatrix4(M); lamp(at.x, at.y, at.z, kind, 0, 0, 0, u * 7, hue, 0, cd); };
    p.lit = [v.length / LAMP_FLOATS, 0]; // its lamps, [first, how many]
    if (u > 0.5) continue;
    M.fromArray(p.matrix);
    put(a.navL, LAMP.all, HUE.red, 34); put(a.navR, LAMP.all, HUE.green, 34); put(a.tail, LAMP.all, HUE.white, 18);
    if (u < 0.14) { put(a.beaconTop, LAMP.pulse, HUE.red, 420); put(a.beaconBottom, LAMP.pulse, HUE.red, 420); }
    p.lit[1] = v.length / LAMP_FLOATS - p.lit[0];
  }
  return { data: Float32Array.from(v), masts };
}

