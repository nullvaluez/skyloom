import { along, ball, carve, ease, fbm, limb, melt, place, pleat, shape } from '../figure.mjs';
import { circle, rect } from '../kit.mjs';

/**
 * Christ the Redeemer, Heitor da Silva Costa, Paul Landowski and Gheorghe Leonida, 1931, on Corcovado.
 * Sources: Wikipedia "Christ the Redeemer (statue)" and Santuario Cristo Redentor: 30 m on a pedestal of 8 m, arms 28 m
 * from tip to tip, head 3.75 m, hands 3.2 m, reinforced concrete under a skin of soapstone triangles, looks east over
 * the mouth of the bay. The summit is 710 m high; the drawn ground there ends 14 m lower, so the terrace brings the top
 * of the rock with it.
 * Frame: x to the right of who looks at him, y up from the terrace, z the way he looks.
 */
const FEET = 8, STONE = { sheet: 'soapstone', tint: '#c9c9bb' }, GRANITE = { sheet: 'ashlar', tint: '#6f6a63' }, WALL = { sheet: 'ashlar', tint: '#8f887c' };
const robe = along([[0, 0, 0.05, 3.1, 2.4], [2, 0, 0, 2.95, 2.2], [8, 0, 0, 2.7, 1.95], [14, 0, 0, 2.6, 1.85], [19, 0, 0, 2.8, 1.9], [22.6, 0, -0.05, 3.05, 1.85], [24.7, 0, -0.1, 2.7, 1.55], [25.9, 0, -0.1, 1.3, 1.05], [27, 0, 0, 0.95, 0.95]]);
const HEAD = [0.05, 28.0, 0.35];

function figure(x, y, z) {
  const [cx, cz, rx, rz] = robe(y), px = x - cx, pz = z - cz, around = Math.atan2(px / rx, pz / rz), front = Math.cos(around), side = Math.sin(around), arc = around * 2.7;
  // The tunic falls in straight, sharp pleats; the mantle crosses it from his left shoulder and hangs to his left knee.
  const v = arc / 1.12 + 0.1 * Math.sin(arc * 2.1 + 0.6) + 0.05 * Math.sin(y * 0.4 + arc), pleats = (pleat(v) * 0.44 + pleat(v * 2.02 + 0.3) * 0.10) * (1 - 0.75 * ease(15.5, 22, y));
  const low = 9.6 - 5.0 * side - 0.8 * front, high = 17.8 + 6.2 * side, over = ease(-0.25, 0.25, y - low) * (1 - ease(-0.3, 0.3, y - high) * ease(-0.2, 0.3, front));
  const u = arc + 3.6, w = y - 13.4, far = Math.hypot(u, w), fan = Math.atan2(w, u) + 0.05 * Math.sin(far * 0.9), across = (pleat(fan * 3.6 + 0.35) * 0.34 + pleat(fan * 8.3) * 0.10) * Math.min(1, far / 2.6), back = pleat(arc / 1.5) * 0.36; // the mantle's folds gather at his right hip
  const turned = ease(-0.4, 0.25, front), grow = over * (0.34 + across * turned + back * (1 - turned)) + (1 - over) * pleats - 0.22;
  let d = (Math.hypot(px / rx, pz / rz) - 1) * Math.min(rx, rz) * (0.86 + 0.14 * Math.abs(front)) - grow;
  d = Math.max(d * 0.8, -y, y - 27.2);
  // Arms stretched out level, wide sleeves hanging from them.
  const ax = Math.abs(x), t = Math.min(1, Math.max(0, (ax - 1.5) / 9.8)), top = 25.05 - 0.75 * t, foot = 17.9 + 4.2 * t ** 0.85, yc = (top + foot) / 2, ry = (top - foot) / 2, rzs = 1.62 - 0.72 * t, fall = (top - y) / (top - foot);
  const sleeve = (Math.hypot((y - yc) / ry, (z + 0.1) / rzs) - 1) * Math.min(ry, rzs) * 0.85 - (pleat(fall * 2.7 + 0.12 * Math.sin(ax * 0.55)) * 0.42 + pleat(fall * 6.1 + 0.2) * 0.08) * ease(0.05, 0.3, fall) * (1 - 0.72 * t) + 0.1; // folds run along the arm and meet at the wrist
  d = melt(d, Math.max(sleeve, ax - 11.4, 0.8 - ax), 0.8);
  // Hands, palms to the front: a flat palm, four fingers, a thumb.
  d = melt(d, limb(ax, y, z, [10.6, 23.45, 0], [12.3, 23.45, 0.05], 0.62, 0.62, 0.62), 0.2);
  for (let f = 0; f < 4; f++) d = melt(d, limb(ax, y, z, [12.3, 23.86 - f * 0.29, 0.05], [14.0 - Math.abs(f - 1.2) * 0.16, 23.8 - f * 0.29, 0.1], 0.165, 0.13), 0.05);
  d = melt(d, limb(ax, y, z, [11.6, 23.9, 0.15], [12.6, 24.42, 0.25], 0.2, 0.14), 0.12);
  for (const s of [-1, 1]) d = melt(d, ball(x - s * 0.75, y - 0.32, z - 2.65, 0.52, 0.42, 1.05), 0.15); // feet
  // Head bent forward and a little to his left; long hair, a short beard.
  const c = Math.cos(0.3), q = Math.sin(0.3), hx = x - HEAD[0], y1 = y - HEAD[1], z1 = z - HEAD[2], hy = y1 * c + z1 * q, hz = z1 * c - y1 * q, bx = Math.abs(hx);
  let h = melt(ball(hx, hy - 0.35, hz, 1.02, 1.32, 1.22), ball(hx, hy + 0.55, hz - 0.38, 0.80, 1.0, 0.88), 0.5);
  h = melt(h, ball(hx, hy + 1.22, hz - 0.84, 0.60, 0.60, 0.50) - 0.05 * pleat(hx / 0.2), 0.28); // beard
  h = carve(h, ball(bx - 0.41, hy - 0.10, hz - 1.38, 0.27, 0.15, 0.24), 0.16);
  h = melt(h, ball(bx - 0.40, hy - 0.10, hz - 1.02, 0.19, 0.11, 0.13), 0.04);
  h = melt(h, limb(bx, hy, hz, [0.1, 0.36, 1.12], [0.66, 0.30, 0.92], 0.1, 0.07), 0.08);
  h = melt(h, limb(hx, hy, hz, [0, 0.38, 1.1], [0, -0.26, 1.36], 0.085, 0.125), 0.12);
  h = melt(h, limb(bx, hy, hz, [0, -0.62, 1.2], [0.3, -0.72, 1.06], 0.09, 0.06), 0.08);
  const lock = 0.09 * pleat((bx * 0.8 + hz * 0.9) / 0.36 + 0.15 * Math.sin(hy * 3));
  h = melt(h, Math.max(ball(hx, hy - 0.40, hz + 0.16, 1.20, 1.40, 1.38) - lock * (0.4 + bx), hz - 0.98 + 0.95 * Math.max(0, 0.9 - hy) * 0.8 + 0.25 * bx), 0.08);
  h = melt(h, Math.max(limb(bx, hy, hz, [0.92, 0.3, -0.25], [1.12, -1.95, -0.35], 0.36, 0.5, 1.35) - lock, -2.25 - hy), 0.18);
  h = melt(h, limb(x, y, z, [0, 25.2, -0.1], [0.03, 27, 0.1], 0.98, 0.85), 0.4);
  return melt(d, h, 0.3);
}
/** The top of Corcovado: a horn of gneiss, sheer to the south-east, where the ground falls 200 m: there it goes straight down behind the drawn slope. */
function horn(x, y, z) {
  const deep = Math.max(0, -y), a = Math.atan2(x, z), wide = (d) => 0.42 * d + 0.0035 * d * d, held = wide(Math.min(deep, 22)), sheer = Math.max(Math.exp(-(((a + 1.3) / 0.82) ** 4)), 0.4 * Math.exp(-(((a - 0.9) / 0.5) ** 2))); // he looks east: south-south-east is on his right, a lesser drop in the north-east
  const r = 17.5 + held + (wide(deep) - held) * (1 - 0.95 * sheer) + 3.2 * Math.sin(a * 2 + 0.8) * Math.min(1, deep / 12);
  return Math.max((Math.hypot(x * 0.92, z * 1.05 + 1.5) - r) * 0.8 + 6.5 * fbm(x / 21, y / 30, z / 21) * Math.min(1, 0.25 + deep / 10), y + 0.35);
}

export default function build(k) {
  const near = k.lod === 0;
  k.solid('rock', () => { k.use({ sheet: 'rock', tint: '#808080' }); place(k, shape('horn', horn, [-62, -84, -62], [62, 1, 62], 2.4, [7000, 2200, 500][k.lod])); });
  k.solid('terrace', () => {
    // three terraces with their parapets: round the pedestal, before it over the drop, and behind it where the stairs arrive
    const deckOf = (ring, y, down) => { k.use(WALL).walls(ring, y - down, y + 1.05); k.use({ sheet: 'concrete', tint: '#a39c8e' }).cap(ring, y); if (near) { const inner = ring.map(([x, z]) => { const l = Math.hypot(x, z) || 1; return [x - (x / l) * 0.45, z - (z / l) * 0.45]; }); k.use(WALL).walls(inner.slice().reverse(), y, y + 1.05); k.cap(ring, y + 1.05, { holes: [inner] }); } };
    deckOf(circle(13.2, k.lod ? 12 : 28).map(([x, z]) => [x, z * 0.92]), 0, 12);
    deckOf(rect(19, 13, 0, 0, 16.5), -3.4, 20); deckOf(rect(15, 14, 0, 0, -17), -6.5, 14);
    if (near) for (let i = 0; i < 14; i++) k.use({ sheet: 'concrete', tint: '#9a9385' }).box(5, 0.24 + i * 0.25, 0.42, [0, -3.4, 12.6 + (13 - i) * 0.4]).box(5.5, 0.44 + i * 0.46, 0.5, [0, -6.5, -12.4 - (13 - i) * 0.5]);
  });
  k.solid('pedestal', () => {
    k.use(GRANITE); for (const [w, d, a, b] of [[11.4, 9.6, 0, 1.0], [10.2, 8.4, 1.0, 1.5]]) k.prism(rect(w, d), a, b);
    k.taper(rect(9.6, 7.8), 1.5, rect(8.4, 6.6), 6.6); k.walls(rect(8.9, 7.1), 6.6, 7.4); k.cap(rect(8.9, 7.1), 6.6, { down: true }); k.cap(rect(8.9, 7.1), 7.4); k.prism(rect(7.6, 5.9), 7.4, FEET);
    if (near) k.use({ sheet: 'lampglass', tint: '#2b2a28' }).face([[-1.1, 1.5, 3.93], [1.1, 1.5, 3.93], [1.05, 4.6, 3.55], [-1.05, 4.6, 3.55]]); // the chapel's door
  });
  k.solid('statue', () => k.at([0, FEET, 0], 0, () => { k.use(STONE); place(k, shape('christ', figure, [-14.4, -0.2, -3.6], [14.4, 30.3, 4.3], 0.125, [34000, 4600, 800][k.lod])); }));
  if (k.lod) return;
  // Floodlight from masts beyond the terrace and from the pedestal's foot: white, seen from the whole city, strong from
  // his right and a third of it from the left, so that face and folds stand in light and shade.
  for (const [x, z, h, power] of [[-19, 20, 1, 9], [19, 20, 1, 2.6], [-24, 4, -4, 4], [24, 4, -4, 1.4], [-15, -22, -3, 2], [15, -22, -3, 5]]) k.lamp([x, h, z], [x * 0.12, 25, 0], { angle: 26, power, size: 1.5 }), k.point([x, h + 0.4, z], '#f2f6ff', { power: 0.8, size: 0.4 });
  for (const [s, front, back] of [[-1, 3.6, 1.2], [1, 1.5, 2.6]]) k.lamp([s * 16, 0.5, 14], [s * 9, 30, 0], { angle: 24, power: front, size: 1.5 }), k.lamp([s * 15, -1, -14], [s * 9, 30, 0], { angle: 24, power: back, size: 1.5 });
  for (const [x, z] of rect(10.6, 8.8)) k.lamp([x, 1.4, z], [x * 0.5, 30, z * 0.4], { angle: 24, power: 0.5 });
  for (const [x, z] of circle(12.2, 10)) k.point([x, 3.2, z * 0.92], '#ffd9ae', { power: 0.7 }), k.lamp([x, 3.1, z * 0.92], [x * 0.9, 0, z * 0.8], { angle: 68, power: 0.25 });
  k.point([HEAD[0], FEET + 30.4, HEAD[2]], '#ff2a12', { power: 1.2, kind: 1 });
}
