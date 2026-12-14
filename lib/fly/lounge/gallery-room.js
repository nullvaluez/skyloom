// The two installations hang above the circulation paths. They share the
// existing room buckets, so they're in the AO bake, probe and optical fade.
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { block, cylinder, frame, framePoint, lathe, softBox } from './geometry-kit.js';
import { HERO_TABLE } from './room-plan.js';

// A single folded sheet. Explicit face normals give the wings and keel
// different colours under the same light, even at very shallow bank angles.
function glider() {
  const tip = [0, 0, -.64], tail = [0, -.21, .56];
  const p = [];
  for (const s of [-1, 1]) {
    const fold = [s * .075, 0, .48], wing = [s * .62, .13, .34];
    p.push(...tip, ...tail, ...fold, ...tip, ...fold, ...wing);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  // Each fold is lit separately. The small-parts material is double sided.
  g.setIndex(Array.from({ length: p.length / 3 }, (_, i) => i));
  g.computeVertexNormals();
  return g;
}

const brass = { color: '#daaa64', rough: .31, metal: .76 };
const cord = { color: '#8d7356', rough: .54, metal: .46 };
const opal = '#ffd699';

function suspension(b, x, z, bottom, top) {
  b.add('metal', cylinder(.005, .005, top - bottom, 5, true), { ...cord, at: [x, (bottom + top) / 2, z] });
}

export function dressGallery(b, plan, glow, surf) {
  // A flight of hand-folded lamps leads the eye from the lower windows
  // towards the stair. Keep the lowest keel well above standing head height.
  for (let i = 0; i < 17; i++) {
    const t = i / 16, x = -6.3 + 7.4 * t;
    const z = 7.95 - Math.sin(t * 5.1) * 1.85 + Math.cos(i * 2.4) * .79;
    const y = 3.37 + .32 * Math.cos(7 * t) + .3 * Math.sin(i * 2.7);
    const size = .55 + .24 * Math.cos(i * 1.68);
    const m = frame([x, y, z], 1.52 - .68 * Math.cos(t * 5.1), -.08, .44 * Math.sin(i * 2.36));
    const [ax, ay, az] = framePoint(m, .03 * size, 0, -.192 * size);
    suspension(b, ax, az, ay - .008, 4.6);
    b.add('small', glider(), { color: ['#ffe2af', '#e69e54', '#f5ecd7'][i % 3], rough: .55, flag: surf.OPAL, scale: size, matrix: m });
    b.add('emissive', block(.013, .016, .65), { color: opal, tint: 2.6, rough: glow.PENDANT, at: [0, -.007, -.09], scale: size, matrix: m });
  }

  // Satin brass drums with a recessed opal liner along the upper gallery.
  for (const [i, x] of [-6.9, -3.45, 0, 3.45, 6.9].entries()) {
    const y = plan.upper.roofY - .64 - (i % 2) * .17;
    for (const dx of [-.37, .37]) suspension(b, x + dx, 11, y + .08, plan.upper.roofY - .048);
    b.add('metal', lathe([[.55, -.057], [.55, .073], [.53, .085], [.5, .085], [.5, -.057], [.55, -.057]], 32),
      { ...brass, at: [x, y, 11] });
    b.add('emissive', lathe([[.47, .025], [.47, -.091], [.48, -.105], [.521, -.103], [.529, -.067], [.49, .025]], 32),
      { color: opal, tint: 2.2, rough: glow.SLOT, at: [x, y, 11] });
  }

  // Window table. Brass foot, stem, folded linen shade and opal diffuser.
  // Clear of the notebook, coffee saucer and the binocular strap.
  const lamp = frame([HERO_TABLE.x - .19, HERO_TABLE.top, HERO_TABLE.z - .021]);
  b.add('metal', lathe([[0, 0], [.049, 0], [.05, .005], [.046, .01], [.015, .014], [.007, .024], [.007, .176], [0, .176]], 22),
    { ...brass, matrix: lamp });
  b.add('small', lathe([[.073, .155], [.069, .17], [.049, .225], [.046, .231], [.008, .232]], 32),
    { color: '#ffe5b4', rough: .64, flag: surf.OPAL, matrix: lamp });
  b.add('emissive', lathe([[0, .158], [.071, .153], [.073, .155]], 28), { color: opal, tint: 3.4, rough: glow.TABLE, matrix: lamp });
  for (const [r, h] of [[.073, .155], [.047, .231]]) {
    b.add('metal', cylinder(r, r, .004, 28, true), { ...brass, at: [0, h, 0], matrix: lamp });
  }
  b.add('metal', cylinder(.009, .009, .009, 16), { ...brass, at: [0, .235, 0], matrix: lamp });

  // Linen accent cushions on the runway-facing sofa.
  for (const side of [-1, 1]) {
    b.add('fabric', softBox({ w: .41, h: .38, d: .16, r: .075, seg: 2, div: 2, crownSide: .04 }),
      { color: side < 0 ? '#d97c47' : '#e5bc7a', rough: .92, at: [-5.4 + side * .75, .646, 7.68], rot: [.28, -side * .32, side * .15] });
  }
}
