import { rect } from '../kit.mjs';

// Current profiles, including the flat top of Khufu and Khafre's surviving pale casing.
// Keep the surveyed stone under the edges. The plateau rises on the west of Khafre.
const PLANS = { khufu: [115.2, 5.2, 203], khafre: [107.5, 1.1, 194], menkaure: [51.6, 2.6, 92] };
const ROCKS = ['#b89c73', '#b39b77', '#c1a67f', '#c8ad89', '#ae926c', '#c5ab84'];
const face = (tint) => ({ sheet: 'ashlar', tint, size: 5.2, lit: .055 });
const casing = { sheet: 'limestone', size: 6, tint: '#dfd1ad', lit: .12 };
const noise = (n) => { const t = Math.sin(n * 17.82) * 3741.2; return t - Math.floor(t); };

export default function pyramid(k, { id, height }) {
  const [base, peak, courses] = PLANS[id], cap = id === 'khafre', near = !k.lod;
  const radius = (t) => base + t * (peak - base), end = cap ? .8 : 1;
  // The survey drops under the east edge. Continue the slope into the
  // terrain so the part above the drawn ground never becomes a vertical plinth.
  const toe = base + 18 * (base - peak) / height;
  k.use(face('#a68c68')).taper(rect(toe * 2, toe * 2), -18, rect(base * 2, base * 2), 0);
  if (near) {
    // One strip of limestone blocks per course. The north face of Menkaure
    // has a deep vertical wound. A slight hollow runs up each face of Khufu.
    const count = Math.round(courses * end);
    for (let side = 0; side < 4; side++) k.at([0, 0, 0], side * 90, () => {
      const along = id === 'menkaure' && side === 2 ? [-1, -.22, -.11, -.064, .066, .134, .25, 1] : [-1, -.58, -.13, .14, .57, 1];
      const point = (r, f, y, i) => {
        const joint = noise(11*i + f*193 + 319*side);
        let depth = .25 * joint;
        if (id === 'khufu') depth -= (1 - Math.abs(f)) * .82 * r / base;
        if (id === 'menkaure' && side === 2 && Math.abs(f) < .1 && y > 17 && y < 54) depth -= 3.3 + joint * 1.5;
        return [r * f, y, r + (Math.abs(f) === 1 ? 0 : depth)];
      };
      const rise = (i) => (i === 0 || i === count ? i : i + .27 * noise(i)) * end / count;
      for (let i = 0; i < count; i++) {
        const t = rise(i), u = rise(i + 1), y = t * height, top = u * height;
        const row = (rr, h, j) => along.map((f) => point(rr, f, h, j));
        const a = row(radius(t), y, i), b = row(radius(t) - .085, top, i), c = row(radius(u), top, i + 1);
        for (let j = 1; j < a.length; j++) {
          const r = noise(43*i+11*j+side), tint = id === 'menkaure' && i < 16 ? '#99705e' : ROCKS[Math.floor(r * ROCKS.length)];
          k.use(face(tint)).face([a[j-1], a[j], b[j], b[j-1]]).face([b[j-1], b[j], c[j], c[j-1]]);
        }
      }
    });
    if (id === 'khufu') {
      // Chevron over the original north entrance.
      k.use(face('#574638')).box(4.7, 3.7, 3.3, [7.4, 16, -101]);
      for (const side of [-1, 1]) k.use(casing).beam([7.4, 22, -98.6], [7.4+side*5.8, 17.2, -102.4], 1.65, 1.48, { ends: true });
    }
  } else {
    const low = rect(2*base, 2*base), high = rect(2*radius(end), 2*radius(end));
    k.use(face('#bda27d')).taper(low, 0, high, end*height, { rows: k.lod === 1 ? 16 : 1 });
  }
  if (cap) {
    const width = 2*radius(end);
    k.use(casing).taper(rect(width, width), end*height, rect(2*peak, 2*peak), height);
    if (near) for (let side = 0; side < 4; side++) k.at([0, 0, 0], side*90, () => {
      for (let i = 0; i < 26; i++) {
        const x = width*((i+.5)/26-.5), h = 3.4 * noise(51*side+i);
        k.use(face('#cdb68d')).box(width/26, h+.16, 1, [x, end*height-h, width/2+.28]);
      }
    });
  }
  k.use(casing).cap(rect(2*peak, 2*peak), height);
  for (const side of [-1, 1]) for (const z of [-1, 1]) k.lamp([side * base * .62, 2, z * (base + 14)], [0, height * .45, 0], { angle: 36, power: 24 });
}
