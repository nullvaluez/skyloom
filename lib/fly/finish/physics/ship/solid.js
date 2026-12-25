import { BoxGeometry, BufferAttribute, BufferGeometry, Matrix4 } from 'three';
import { collectPlaced, placedBuilding } from '../../../building-contact.js';
import { CARRIER } from '../deck.js';
import { SHIP_JETS } from './name.js';

const SEA = -CARRIER.height;
/** What one can fly into: name, two corners in the axes of the deck, turned by degrees about the vertical. The hull ends a hand below the deck: that belongs to the wheels. */
const BOXES = [
  ['island', [25, 0, 15.5], [35.4, 17.4, 47]], ['tower', [27, 17.4, 22], [33.4, 27.6, 30]], ['mast', [29.6, 27.6, 25.4], [30.8, 47.5, 26.6]], ['radar', [25, 0, 47], [35.4, 22.2, 52.6]],
  ['lens', [-34.6, -0.7, 43.5], [-28.2, 2.2, 44.6]], ['crane', [27, 0, 53], [30.4, 3.6, 62]],
];
const HULL = [[SEA - 1, 0.86], [-10.6, 0.9], [-4.2, 1], [-0.35, 1]]; // height and share of the outline's width there

function hull() {
  const ring = CARRIER.outline, n = ring.length, p = [], index = [];
  for (const [y, w] of HULL) for (const [x, z] of ring) { const side = Math.min(Math.abs(x), y < -5 ? 21 : 99); p.push(Math.sign(x) * side * w, y, y < -5 ? Math.max(z, -160 - 0.4 * y) : z); }
  for (let r = 0; r + 1 < HULL.length; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n); index.push(a, a + n, b + n, a, b + n, b); }
  const top = (HULL.length - 1) * n;
  for (let i = 1; i + 1 < n; i++) index.push(top, top + i, top + i + 1);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(index);
  return g;
}

/** The ship as something to hit, for the crash check, the camera and whoever looks ahead: collect() of registerBuildingLayer. */
export function shipSolid(runtime) {
  const parts = [{ part: 'hull', geometry: hull() }];
  for (const [part, a, b] of BOXES) { const g = new BoxGeometry(...a.map((v, i) => b[i] - v)); g.translate(...a.map((v, i) => (v + b[i]) / 2)); parts.push({ part, geometry: g }); }
  for (const [long, wide, x, y, z, yaw] of SHIP_JETS) for (const [w, h, l, up, aft] of [[2.4, 2.6, long, 2, 0], [wide, 1.6, 0.42 * long, 2.2, 0.17 * long]]) { // body, wings and tail
    const g = new BoxGeometry(w, h, l); g.translate(0, 0, aft); g.rotateY((-yaw * Math.PI) / 180); g.translate(x, y + up, z); parts.push({ part: 'jet', geometry: g });
  }
  const world = new Matrix4(), turn = new Matrix4(), stretch = new Matrix4();
  let placed = [], at = -1, of = null;
  return (columns, x, z, radius, bottom) => {
    const { deck } = runtime;
    if (!deck || Math.hypot(deck.pos.x - x, deck.pos.z - z) > radius + 260 * deck.k) return;
    if (at !== deck.t || of !== deck) { // it sails: where it is now
      at = deck.t; of = deck;
      world.makeTranslation(deck.pos).multiply(stretch.makeScale(deck.k, 1, deck.k)).multiply(turn.makeRotationFromQuaternion(deck.q));
      placed = parts.map((p) => Object.assign(placedBuilding(p.geometry, world, 0, 0), { ship: deck, part: p.part }));
    }
    collectPlaced(columns, placed, x, z, radius, bottom);
  };
}
