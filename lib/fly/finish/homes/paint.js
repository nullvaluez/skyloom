import { CELLS, LAMP, STRIP, UNIT, WALL, packCells } from '../land/kit-format.js';
import { hash, place } from '../land/streets.js';
import { LOT_M, bays, stretches } from './bays.js';
import { paintFields } from './fields.js';
import { LAMP_KIND } from './lamps.js';
import { kerbAhead } from './lots.js';
import { PLOT } from './plot-kinds.js';
import { NOBODY, TOLD, bodyOf, gateOf } from './row.js';

/**
 * What lies flat round homes, as items for LAND's canvas (../land/kit-format.js):
 * the streets as wide and pale as the photograph shows them, with verges and
 * pavements; the mown lot, the drive to the kerb, the walk to the door; the
 * shade at the foot of the walls; the light of street lamps, porches and
 * windows. Worker side; plot-shader.js paints it, paint-pages.js brings it there.
 */
/** Colour of the photograph in fifteen bits, for a strip's aux field. */
const five = ([r, g, b]) => { const q = (v) => Math.max(0, Math.min(31, Math.round((v / 255) * 31))); return (q(r) << 10) | (q(g) << 5) | q(b); };
/** Plan position of a point of a dressed home: u right of the body's middle, v in front of it. */
const at = (h, u, v) => [h.x + h.fy * u + h.fx * v, h.y - h.fx * u + h.fy * v];

export function paintHomes(homes, m, site, { lamps: posts = [], halls = null, fields = [], world = [0, 0], squares = [], bare = false, whose = false } = {}) {
  const u = UNIT / m, tileM = 4096 * m, e = (site.T - tileM) / 2, strips = [], walls = [], lamps = [], lots = []; let own = []; // whose: every row says at its end to which home it belongs (exchange.js)
  const put = (list, kind, a, b, wide, seed, aux, caps = 0, along = 0) => list.push([a[0] * u, a[1] * u, b[0] * u, b[1] * u, wide * 100, along * 10, kind, seed, aux, caps, ...own]);
  const strip = (...item) => put(strips, ...item), lamp = (p, reach, power) => lamps.push([p[0] * u, p[1] * u, reach * 10, power * 100, ...own]); if (whose) own = [NOBODY];

  // ---- the streets --------------------------------------------------------------
  const { chains, heads } = site, inTile = (x, y, r) => x > -r && y > -r && x < tileM + r && y < tileM + r, lawn = five(site.lawn ?? [88, 94, 72]);
  const run = (c, [s0, s1], off, kind, wide, aux) => {
    let a = place(c, s0, off), from = s0;
    for (let i = 1; i < c.s.length && from < s1; i++) {
      const s = Math.min(s1, c.s[i]); if (s <= from + 0.05) continue;
      const b = place(c, s, off), A = [a[0] - e, a[1] - e], B = [b[0] - e, b[1] - e];
      if (inTile((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, Math.hypot(B[0] - A[0], B[1] - A[1]) / 2 + 12)) strip(kind, A, B, wide, c.id & 32767, aux, (from > s0 ? 1 : 0) | (s < s1 ? 2 : 0), from);
      a = b; from = s;
    }
  };
  const lived = new Set(homes.map((h) => h.street)); // a road through a car park stays LAND's: its cars stand where a street would be painted
  for (const c of chains) if (c.street && (c.cls !== 'service' || lived.has(c))) {
    const { wide, off, rgb, walks } = c.street, tone = five(rgb), other = (own, small, big) => (o) => (o.street ? own(o) : o.cls === 'service' ? small(o) : big(o)), none = () => null;
    for (const s of stretches(chains, c, other(none, none, (o) => o.widthM / 2 - 0.2))) { run(c, s, off, PLOT.street, wide, tone); if (!bare) run(c, s, off, PLOT.kerb, wide + 0.44, 0); }
    walks.forEach((w) => {
      if (!w || bare) return;
      for (const s of stretches(chains, c, other(none, (o) => o.widthM / 2, (o) => o.widthM / 2 + 0.3))) run(c, s, (w + off + Math.sign(w - off) * wide / 2) / 2, PLOT.verge, Math.abs(w - off) - wide / 2 + 1.6, lawn);
      for (const s of stretches(chains, c, other((o) => o.street.wide / 2 + 0.3, none, (o) => o.widthM / 2 + 1.8))) run(c, s, w, PLOT.walk, 1.45, 0);
    });
  }
  for (const c of chains) if (c.lot) for (const s of bays(chains, c)) run(c, s, 0, PLOT.lot, LOT_M, five(c.lot));
  for (const h of heads) if (h.r && h.chain.street) { const p = [h.p[0] - e, h.p[1] - e], q = [p[0] + 0.01, p[1]], rgb = five(h.chain.street.rgb); if (inTile(p[0], p[1], 20)) { strip(PLOT.kerb, p, q, 2 * h.r + 0.44, 0, 0, 3); strip(PLOT.street, p, q, 2 * h.r, h.chain.id & 32767, rgb, 3); } }

  for (const s of squares) { const p = [s.x - e, s.y - e]; if (inTile(p[0], p[1], 20)) strip(PLOT.path, p, [p[0] + 0.01, p[1]], 2 * s.r - 3, s.seed & 32767, 0, 3); }

  paintFields(fields, (kind, a, b, ...more) => strip(kind, [a[0] - e, a[1] - e], [b[0] - e, b[1] - e], ...more), PLOT, five, world);

  // ---- each home ------------------------------------------------------------------
  for (const h of homes) {
    if (whose) own = [h.at]; const front = h.d / 2, A = h.wingA, seed = Math.floor(hash(h.seed, 71) * 32767), light = h.yard?.bright || (h.drive?.bright ?? 168), stuff = five([light, light * 0.985, light * 0.95]);
    // Metres from the body's front wall to the kerb: reach was measured from the front of the whole roof.
    const kerb = h.offZ * -1 + h.D / 2 + h.reach, box = (x, w, z0, z1) => { const c = [at(h, x - w / 2, z0), at(h, x + w / 2, z0), at(h, x + w / 2, z1), at(h, x - w / 2, z1)]; c.forEach((p, i) => { const q = c[(i + 1) % 4]; walls.push([p[0] * u, p[1] * u, q[0] * u, q[1] * u, 0, 0, ...own]); }); };
    box(0, h.w, -front, front); if (h.bodyA && !(h.style & 8)) box(h.bodyA.x, h.bodyA.w, front + h.bodyA.out - h.bodyA.d, front + h.bodyA.out); if (bare) continue; // earth round the house: what the photograph shows
    // The lawn, from the fence behind to the pavement: h.left .. are metres from the walls of the whole roof, whose middle is offX, offZ away.
    const l = -h.offX - h.W / 2 - Math.min(h.left, 14), r = -h.offX + h.W / 2 + Math.min(h.right, 14), back = -h.offZ - h.D / 2 - h.back, mid = (l + r) / 2;
    put(lots, 0, at(h, mid, back), at(h, mid, kerb - 0.4), r - l, seed, h.lawn ? five(h.lawn) : 0);
    const told = h.style === TOLD; for (const on of told ? [1, 2, 3] : []) if ([h.wingA, h.wingB, h.rear][on - 1]) { const q = bodyOf(h, on); box(q.x, q.w, front + q.out - q.d, front + q.out); } // measured bodies stand anywhere
    if (A && !told) box(A.x, A.w, front + A.out - A.d, front + A.out);
    if (h.wingB && !told) box(h.wingB.x, h.wingB.w, front, front + h.wingB.out);
    let edge = null; const { yard } = h, gate = gateOf(h), turned = !!gate?.nx, plain = gate && !turned && !h.garage.on; // plain: in the front of wing A, as homes by lot have it
    if (yard) { // where the photograph shows it (../numbers/laser/yard.js): the ground before the doors, and the way to the street
      const { x, z, nx, nz, way, across } = yard, g = at(h, gate.x, gate.z), wide = Math.min(yard.wide + 0.4, turned ? 9.4 : gate.w + 1), last = way.length - 1; strip(PLOT.drive, [(g[0] + x) / 2 - nx * 0.8, (g[1] + z) / 2 - nz * 0.8], [x + nx * yard.deep, z + nz * yard.deep], wide, seed, stuff);
      for (let i = 1; i <= last; i++) { const [p, q] = [way[i - 1], way[i]], more = i === last ? 1.1 / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1) : 0; strip(PLOT.drive, p, [q[0] + (q[0] - p[0]) * more, q[1] + (q[1] - p[1]) * more], across, seed, stuff, i < last ? 3 : 1); }
      const u = (p) => (p[0] - h.x) * h.fy - (p[1] - h.y) * h.fx, v = (p) => (p[0] - h.x) * h.fx + (p[1] - h.y) * h.fy, side = Math.sign(u(way[last])) || 1; edge = { u, v, way, across, x: u([x, z]) - side * wide * 0.5, z: turned ? front : v([x, z]) };
      if (h.lamp) lamp([x + nx * 2.2, z + nz * 2.2], 11, 1.05);
    } else if (plain && kerb < 60) {
      const z = front + A.out, wide = h.garage.doors === 3 ? 8.4 : Math.min(A.w - 0.5, 5.6), end = h.drive ? h.drive.u - h.offX : A.x, turn = Math.abs(end - A.x) < 4.5 ? end : A.x;
      strip(PLOT.drive, at(h, A.x, z - 0.2), at(h, (A.x + turn) / 2, (z + kerb) / 2), wide, seed, stuff);
      strip(PLOT.drive, at(h, (A.x + turn) / 2, (z + kerb) / 2), at(h, turn, kerb + 1.1), wide, seed, stuff, 1);
      edge = { x: A.x - Math.sign(A.x || 1) * wide * 0.5, z };
      if (h.lamp) lamp(at(h, A.x, z + 2.2), 11, 1.05); // the drive lies in the light of the garage
    } else if (gate && !turned && kerb < 60) { // in the front of another body
      const wide = h.garage.doors === 3 ? 8.4 : h.garage.narrow ? 3.2 : Math.min(gate.w - 0.5, 5.6); strip(PLOT.drive, at(h, gate.x, gate.z - 0.4), at(h, gate.x, kerb + 1.1), wide, seed, stuff, 1); edge = { x: gate.x - Math.sign(gate.x || 1) * wide * 0.5, z: gate.z }; if (h.lamp) lamp(at(h, gate.x, gate.z + 2.2), 11, 1.05);
    } else if (turned || h.sideDoors) { // its garage opens in the end wall, as somebody knows (../numbers/plan.js): the drive runs past the front and turns in
      const s = turned ? gate.nx : h.sideDoors.side, end = turned ? s * gate.x : [h.wingA, h.wingB].reduce((e, w) => (w ? Math.max(e, s * w.x + w.w / 2) : e), h.w / 2), lane = s * (end + 4.4), court = turned ? gate.z : front - Math.min(6.5, h.d * 0.45), wide = (turned ? h.garage : h.sideDoors).doors > 2 ? 8.6 : 6.4, ahead = kerbAhead(site, h, lane + h.offX, 45), to = ahead == null ? [lane * 0.55, kerb + 1.1] : [lane, h.D / 2 - h.offZ + ahead + 1.1];
      if (to[1] < 60) { strip(PLOT.drive, at(h, s * (end - 0.2), court), at(h, s * (end + 7), court), wide, seed, stuff); strip(PLOT.drive, at(h, lane, court), at(h, lane, front + 1), 5.2, seed, stuff); strip(PLOT.drive, at(h, lane, front + 1), at(h, ...to), 5.2, seed, stuff, 1); edge = { x: s * (end + 1.8), z: front }; if (h.lamp) lamp(at(h, s * (end + 2.4), court), 11, 1.05); }
    }
    if (h.porch) {
      const x = (h.porch.x0 + h.porch.x1) / 2, z = front + bodyOf(h, h.porch.on ?? 0).out + h.porch.deep, out = Math.min(kerb - 1, Math.max(edge ? edge.z + 1.2 : z + 1.5, z + 1.8));
      // The walk goes to the drive where that comes by, else to the street.
      if (edge?.way) { let to = null; for (let i = 1; i < edge.way.length; i++) { const [a, b] = [edge.way[i - 1], edge.way[i]], p = edge.v(a), q = edge.v(b); if ((p - out) * (q - out) > 0 || p === q) continue; const u = edge.u(a) + ((edge.u(b) - edge.u(a)) * (out - p)) / (q - p); if (to === null || Math.abs(u - x) < Math.abs(to - x)) to = u; } edge = to === null ? null : { x: to - Math.sign(to - x) * edge.across * 0.45, z: edge.z }; }
      strip(PLOT.path, at(h, x, z), at(h, x, out), 1.15, seed, 0, 2);
      if (edge) strip(PLOT.path, at(h, x, out), at(h, edge.x, out), 1.15, seed, 0, 1); else if (kerb < 26) strip(PLOT.path, at(h, x, out), at(h, x, kerb), 1.15, seed, 0, 1);
      if (h.lamp) lamp(at(h, x, z + 1), 8, 0.8);
    }
    // Light from windows on the grass: homes full of light throw a good deal, some none.
    const life = Math.max(0, (h.evening ?? 0) / 255 - 0.18);
    if (life > 0) { const p = 0.42 * life; for (const s of h.w > 11 ? [-0.27, 0.27] : [0]) { lamp(at(h, s * h.w, front + 2.1), 5.5, p); lamp(at(h, s * h.w, -front - 2.3), 6.5, p * 1.25); } if (hash(h.seed, 73) < 0.5) lamp(at(h, (hash(h.seed, 74) < 0.5 ? -1 : 1) * (h.w / 2 + 2), 0), 5, p * 0.8); }
  }
  if (whose) own = [NOBODY]; for (const [x, y, reach, power] of halls?.lamps ?? []) lamp([x, y], reach, power); // shop windows, canopies, doors
  // Street lamps: their pools lie a little towards the street.
  for (const q of posts) { const x = q.x - e, y = q.y - e; if (!inTile(x, y, 30)) continue; const [reach, power, out] = q.kind === LAMP_KIND.lantern ? [15, 1.7, 1.2] : q.kind === LAMP_KIND.arm ? [25, 2.1, 3] : q.kind === LAMP_KIND.lot ? [24, 2, 0] : [15, 3.6, 0]; lamp([x + q.dx * out, y + q.dy * out], reach, power * (0.85 + (0.3 * q.seed) / 255)); }
  const grown = (pad) => (r) => { const g = pad(r); return [Math.min(r[0], r[2]) - g, Math.min(r[1], r[3]) - g, Math.max(r[0], r[2]) + g, Math.max(r[1], r[3]) + g]; };
  const pack = (rows, size, boxOf, orderOf) => { if (!whose) return packCells(CELLS, rows, size, boxOf, orderOf); const { data, at } = packCells(CELLS, rows, size + 1, boxOf, orderOf), n = at.at(-1), out = new Int16Array(n * size), of = new Uint16Array(n); for (let i = 0, o = 0; i < n; i++, o += size + 1) { out.set(data.subarray(o, o + size), i * size); of[i] = data[o + size]; } return { data: out, at, of }; };
  return {
    lots: pack(lots, STRIP, grown((r) => (r[4] / 200 + 1) * u)),
    strips: pack(strips, STRIP, grown((r) => (r[4] / 200 + 1.5) * u), (r) => r[6]), walls: pack(walls, WALL, grown(() => 9 * u)),
    lamps: pack(lamps, LAMP, (r) => { const g = (r[2] / 10) * u; return [r[0] - g, r[1] - g, r[0] + g, r[1] + g]; }),
  };
}
