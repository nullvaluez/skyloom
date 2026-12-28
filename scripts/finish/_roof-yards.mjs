/** Yards nobody has, for the checks of lib/fly/finish/numbers/laser/yard.js: a house, its street, a drive that leads to a wall of it or past it, and what a photograph makes of that: grain, the shade of the house and of
 *  bare trees, cars, a neighbour's drive, a terrace, a wood without leaves. Metres, x east, z south. */
import { dice } from './_roof-houses.mjs';
const LAWN = [90, 101, 76], TAR = [124, 124, 126], CONCRETE = [212, 207, 196], ASPHALT = [112, 111, 115], ROOFS = [[112, 104, 100], [92, 94, 102], [128, 112, 98]], WOOD = [128, 118, 106], CARS = [[28, 30, 34], [150, 40, 36], [236, 236, 238], [96, 110, 140]];
export const TONE = { grey: -0.006, lawn: 0.09 }, between = (a, b) => a + (b - a) * dice(), any = (...l) => l[Math.floor(dice() * l.length)];
const within = (ring, x, z) => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) odd = !odd; } return odd; };
export const beside = ([a, b], [c, d], x, z) => { const ex = c - a, ez = d - b, t = Math.max(0, Math.min(1, ((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - a - t * ex, z - b - t * ez); };
const PLANS = { plain: [[-8, -5], [8, -5], [8, 5], [-8, 5]], ell: [[-9, -5], [9, -5], [9, 5], [2.4, 5], [2.4, 1.2], [-9, 1.2]], tee: [[-9, -5], [9, -5], [9, 1], [3, 1], [3, 5], [-3, 5], [-3, 1], [-9, 1]] };

/**
 * One yard. what: 'front' 'side' (a drive to the front, to an end wall), 'past' (its lane passes by, to a garage in the yard, often over a court behind the house), 'none', 'neighbour' (its own drive in front, another's right beside its wall), 'court' (a lawn, and the court of a neighbour ends two metres before its end wall).
 * shape: its outline in its own frame, u along the street, v towards it, or one of PLANS; kerb: m from its middle to the street, half: half as wide as that is.
 * -> { ring, others, streets, look, want: { side, x, z } or null, lane: the middle line of the drive, across, tar, ...what paint() needs }
 */
export function yardOf(what, { plan = any('plain', 'ell', 'tee'), turn = between(0, 6.28), at = [40, 40], cars = dice() < 0.5, stripes = dice() < 0.4, wood = dice() < 0.4, terrace = dice() < 0.5, tar = dice() < 0.35, shape = PLANS[plan], kerb = Math.max(...shape.map((p) => p[1])) + between(11, 17), half = between(3.6, 4.6), hand = any(1, -1), deep = between(6.8, 9) } = {}) { // hand: 1 the right end
  const c = Math.cos(turn), s = Math.sin(turn), spot = ([u, v]) => [at[0] + u * c - v * s, at[1] + u * s + v * c], P = shape, back = Math.min(...P.map((p) => p[1])), front = Math.max(...P.map((p) => p[1])), W = Math.max(...P.map((p) => p[0]));
  const lane = what === 'front' || what === 'neighbour' ? between(3.6, 5.6) : between(3, 4), paved = [], courts = [], own = P.map(spot), others = []; let line = null, want = null;
  const end = P.filter((p) => Math.abs(p[0] - hand * W) < 0.1).map((p) => p[1]), z0 = Math.min(...end), z1 = Math.max(...end); // that wall
  if (what === 'front' || what === 'neighbour') { const ahead = P.filter((p) => p[1] === front).map((p) => p[0]), u = Math.max(...ahead) - Math.min(...ahead) > 8 ? hand * (W - 3.4) : (Math.max(...ahead) + Math.min(...ahead)) / 2; line = [[u, front - 0.3], [u + between(-1, 1), kerb + 0.5]]; paved.push([line, lane + 0.6]); want = { side: 'front', at: [u, front], out: [0, 1] }; }
  if (what === 'side') { const v = Math.max(z0 + 2.8, Math.min(z1 - 2.8, (z0 + z1) / 2)), wide = Math.min(8.4, z1 - z0 - 0.4), U = hand * (W + deep - lane / 2 - 0.2); courts.push([[hand * (W - 0.3), v - wide / 2], [hand * (W + deep), v - wide / 2], [hand * (W + deep), v + wide / 2], [hand * (W - 0.3), v + wide / 2]].map(spot)); line = [[hand * W, v], [U - hand * 1.4, v], [U, front + 3], [hand * (W - between(-3, 4)), kerb + 0.5]]; paved.push([line.slice(1), lane]); want = { side: 'side', at: [hand * W, v], out: [hand, 0] }; }
  if (what === 'past') { const U = hand * (W + 1 + lane / 2); line = [[U, back - 8], [U, kerb + 0.5]]; paved.push([line, lane]); others.push([[U - 3.2, back - 14], [U + 3.2, back - 14], [U + 3.2, back - 8], [U - 3.2, back - 8]].map(spot)); if (terrace) courts.push([[-hand * 2, back - 8], [U, back - 8], [U, back + 0.1], [-hand * 2, back + 0.1]].map(spot)); }
  if (what === 'court') { const a = hand * (W + between(1.9, 2.5)), U = hand * (W + 8); courts.push([[a, z0 - 1], [hand * (W + 11), z0 - 1], [hand * (W + 11), z1 + 1], [a, z1 + 1]].map(spot)); paved.push([[[U, z1], [U, kerb + 0.5]], 4]); others.push([[hand * (W + 11), back - 2], [hand * (W + 23), back - 2], [hand * (W + 23), front], [hand * (W + 11), front]].map(spot)); }
  if (what === 'neighbour') { const U = -hand * (W + 5.4); paved.push([[[U, front - 4], [U, kerb + 0.5]], 5.2]); others.push([[U - 9, back], [U + 0.6 - 3.4, back], [U + 0.6 - 3.4, front - 1], [U - 9, front - 1]].map(([a, b]) => [hand > 0 ? a : 2 * U - a, b]).map(spot)); }
  const walk = [[[-60, kerb - 2.4], [60, kerb - 2.4]], 1.4], cars_ = []; if (cars && line && what !== 'past') { const [a, b] = want.out, m = 3.2 + dice(), t = any(-1.6, 1.6); cars_.push({ at: spot([want.at[0] + a * m + b * t, want.at[1] + b * m + a * t]), way: [a * c - b * s, a * s + b * c], tint: any(...CARS) }); }
  const sun = between(0, 6.28), fall = between(3, 7); return {
    what, plan, hand, ring: own, others, look: [-s, c], tone: TONE, streets: [[spot([-70, kerb + half]), spot([70, kerb + half])].flat().concat(half + 1.2)], street: { line: [spot([-70, kerb + half]), spot([70, kerb + half])], half },
    want: want && { side: want.side, x: spot(want.at)[0], z: spot(want.at)[1], nx: want.out[0] * c - want.out[1] * s, nz: want.out[0] * s + want.out[1] * c }, line: line?.map(spot), across: lane, tar,
    paved: paved.map(([l, w]) => [l.map(spot), w]), courts, walk: [walk[0].map(spot), walk[1]], cars: cars_, terrace: terrace && what !== 'past' ? [[-3, back - 5], [4, back - 5], [4, back + 0.3], [-3, back + 0.3]].map(spot) : null, wood: wood ? (x, z) => (x - at[0]) * -s + (z - at[1]) * c < back - 7 : null,
    shade: [Math.cos(sun) * fall, Math.sin(sun) * fall], stripes: stripes && line ? [0, 1].map((k) => { const p = line.at(-1), q = line.at(-2), t = 0.35 + 0.3 * k, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, n = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; return [[x - n[0] * 5 + n[1] * 1.5, z - n[1] * 5 - n[0] * 1.5], [x + n[0] * 5, z + n[1] * 5]]; }) : [], roof: any(...ROOFS),
  };
}
/** RGBA of the square whose corner lies at x0, z0, n x n cells. yards: one or more of them, the first to say something of a place is heard. */
export function paint({ n, cell, x0, z0 }, yards) {
  const px = new Uint8ClampedArray(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell; let c = LAWN, grain = 7, dark = false; for (const y of yards) {
      if (Math.abs(x - y.ring[0][0]) > 60 || Math.abs(z - y.ring[0][1]) > 60) continue; const houses = [y.ring, ...y.others]; if (houses.some((r) => within(r, x, z))) { c = y.roof; break; } const car = y.cars.find(({ at, way }) => Math.abs((x - at[0]) * way[0] + (z - at[1]) * way[1]) < 2.3 && Math.abs((x - at[0]) * way[1] - (z - at[1]) * way[0]) < 0.95); if (car) { c = car.tint; grain = 12; break; }
      dark ||= houses.some((r) => [0.2, 0.4, 0.6, 0.8, 1].some((t) => within(r, x - y.shade[0] * t, z - y.shade[1] * t))) || y.stripes.some(([a, b]) => beside(a, b, x, z) < 0.45);
      if (y.paved.some(([l, w]) => l.some((p, k) => k && beside(l[k - 1], p, x, z) < w / 2)) || y.courts.some((r) => within(r, x, z))) { c = y.tar ? ASPHALT : CONCRETE; grain = 4; break; } if (beside(...y.street.line, x, z) < y.street.half) { c = TAR; grain = 4; break; } if (beside(...y.walk[0], x, z) < y.walk[1] / 2) { c = CONCRETE; grain = 4; break; }
      if (y.terrace && within(y.terrace, x, z)) { c = CONCRETE; grain = 6; break; } if (y.wood?.(x, z)) { c = WOOD; grain = 46; break; }
    }
    const e = (dice() - 0.5) * 2 * grain, o = (j * n + i) * 4; for (let k = 0; k < 3; k++) px[o + k] = dark ? (c[k] + e) * [0.23, 0.25, 0.3][k] : c[k] + e; px[o + 3] = 255;
  } return px;
}
