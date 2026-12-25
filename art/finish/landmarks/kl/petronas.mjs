import { circle, turn } from '../kit.mjs';

// Pelli's two interlocking squares, an arc between every pair of points. The
// map supplies the successive widths and the two round annexes on the NW face.
// https://www.petronastwintowers.com.my/the-towers/design-structure/
const GLASS = { facade: 'burj', tint: '#89a4ad', raised: true };
const SILVER = { sheet: 'stainless', tint: '#d3d8d9', metal: 0.64 };
const ROOF = { sheet: 'metal', tint: '#787f82' };
const TIERS = [[0, 239, 29.1, 58], [239, 294, 26.3, 13], [294, 324, 23, 7], [324, 354, 18.4, 7], [354, 369, 12.4, 3]];

function plan(r, lod) {
  const bay = lod === 0 ? [[1, 0], [.835, -.181], [.921, -.286], [.937, -.389], [.858, -.465], [.72, -.462]]
    : lod === 1 ? [[1, 0], [.835, -.181], [.937, -.389], [.72, -.462]] : [[1, 0], [.846, -.35]];
  return Array.from({ length: 8 }, (_, i) => turn(bay.map(([x, z]) => [r * x, r * z]), 6.3 - 45 * i)).flat();
}

// Folded sun hoods. Only the projecting lip and its return face the sky.
function floors(k, ring, low, top, n, tint, wash) {
  const step = (top - low) / n, edge = ring.map(([x, z]) => [x * 1.017, z * 1.017]);
  k.use({ ...SILVER, tint, lit: wash });
  for (let i = 1; i <= n; i++) {
    const y = low + i * step;
    k.walls(edge, y - 0.61, y - 0.12).taper(edge, y - 0.12, ring, y);
  }
}

function tower(k, sign) {
  const near = k.lod === 0, far = k.lod === 2, seed = sign > 0 ? 51 : 116;
  for (const [lo, hi, r, n] of TIERS) {
    const ring = plan(r, k.lod), wash = lo < 200 ? .075 : (lo - 175) * .003;
    k.use({ ...GLASS, seed, lit: wash }).prism(ring, lo, hi, { storeys: n, roof: ROOF, rows: far ? 1 : Math.ceil(n / 8) });
    if (far) continue;
    if (near) floors(k, ring, lo, hi, n, '#d8dbd8', .17 + wash);
    k.use({ ...SILVER, lit: .44 + wash }).walls(ring.map(([x, z]) => [x * 1.021, z * 1.021]), hi - 1.8, hi);
    for (let i = 0; i < ring.length; i += near ? 6 : 4) {
      const [x, z] = ring[i];
      k.beam([x, lo, z], [x, hi, z], .52, .52);
    }
  }
  if (near) for (const y of [81, 164, 230, 287, 318, 348]) {
    const r = TIERS.find(([, top]) => y < top)[2];
    k.use({ sheet: 'louvres', tint: '#66777f', lit: .16 }).walls(plan(r * 1.009, 0), y, y + 4.1);
  }
  const side = circle(11.1, [32, 14, 8][k.lod]);
  k.at([sign * -4.1, 0, -42.1], 0, () => {
    k.use({ ...GLASS, seed, lit: .09 }).prism(side, 0, 184, { storeys: 45, roof: ROOF });
    if (near) floors(k, side, 0, 184, 45, '#c7d0d1', .16);
    k.use(SILVER).lathe([[11.2, 182], [11.2, 185], [8, 185], [6, 188], [0, 188]], { sides: [32, 14, 8][k.lod] });
    k.use({ ...GLASS, seed }).box(12, 175, 17, [0, 0, 13]);
  });
  k.use({ ...SILVER, crown: 1.15 }).lathe([[12, 369], [10, 372], [8, 380], [5.6, 390], [3, 400], [1.9, 405], [1.5, 418], [1.1, 430], [.38, 451.9]], { sides: [32, 16, 6][k.lod] });
  if (!far) {
    for (let i = 0; i < 14; i++) {
      const h = 371 + i * 2.5, r = 11.4 - i * .65;
      k.use({ ...SILVER, crown: 1.6 }).lathe([[r, h], [r, h + 1], [r - 1.2, h + 1.3]], { sides: near ? 24 : 10 });
    }
    k.lathe([[1.4, 416], [2.7, 418], [2.9, 420], [2, 422], [1.2, 423]], { sides: near ? 24 : 10 });
    for (const y of [239, 294, 324, 354, 369]) {
      const r = TIERS.find(([, top]) => y === top)[2];
      for (const [x, z] of circle(r * .97, 8)) k.point([x, y + .6, z], '#effaff', { size: .31, power: 1.2 });
    }
  }
  k.point([0, 451.9, 0], '#ff3214', { kind: 1, size: .57, power: 2.3 });
}

export default function petronas(k) {
  for (const sign of [-1, 1]) k.solid('tower ' + sign, () => k.at([sign * 53.6, 0, 0], 0, () => tower(k, sign)));
  k.solid('double-deck skybridge', () => {
    k.use({ ...GLASS, seed: 33, lit: .49 }).box(58.4, 8.2, 9.3, [0, 170, 0], { bottom: true });
    k.use({ ...SILVER, crown: .84 });
    for (const y of [168, 173.7, 178.2]) k.box(59, y === 168 ? 2 : .72, 9.8, [0, y, 0], { bottom: true });
    for (const side of [-1, 1]) {
      for (const sign of [-1, 1]) k.tube([[sign * 32, 119, side * 8], [sign * 3.2, 167.9, side * 3.3]], 1.09, { sides: [12, 6, 4][k.lod] });
      if (!k.lod) for (let i = -8; i <= 8; i++) {
        k.box(.22, 8.4, .24, [i * 3.1, 170, side * 4.7]);
        k.point([i * 3.1, 169, side * 5], '#fff1cb', { size: .28, power: .95 });
      }
    }
  });
}
