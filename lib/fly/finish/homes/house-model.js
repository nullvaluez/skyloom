import { BufferAttribute, BufferGeometry } from 'three';

/**
 * The one house every home is made of, as a list of pieces without a shape:
 * `position` holds (piece, a, b), a corner of that piece, and `aPart` the body
 * it belongs to and a number within it. house-shader.js gives them their place
 * from the home's own row, or folds away what this home does not have.
 */
export const PIECE = {
  eaveWall: 0, gableWall: 2, gable: 4, slope: 6, hip: 8, fascia: 10, hipFascia: 12, rake: 14,
  porchRoof: 20, porchEdge: 21, porchSide: 22, floorTop: 24, floorFront: 25, floorSide: 26, post: 28, step: 32, stepFront: 33,
  chimney: 40, chimneyTop: 44, cap: 45, capTop: 49, bay: 50, bayRoof: 53, deckTop: 60, deckSide: 61, solar: 64,
};
export const PART = { body: 0, wingA: 1, wingB: 2, dormer: 3, portico: 6, rear: 7 };
const P = PIECE;

/** level 0 near, 1 middle, 2 far. parts: the porch, the chimney and the deck, near by only, in a program of its own. told: a laser may have told its roofs (TOLD in row.js), so any wing may stand anywhere, hipped, and as large as the house. */
export function buildHouse(level, parts = false, told = false) {
  const pos = [], part = [], idx = [];
  const quad = (piece, body = 0, n = 0) => {
    const o = pos.length / 3;
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(piece, a, b); part.push(body, n); }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const two = (piece, body, n) => { quad(piece, body, n); quad(piece + 1, body, n); };
  const prism = (body, { edges = true, hips = true, rear = true } = {}) => {
    two(P.eaveWall, body); if (rear) two(P.gableWall, body); else quad(P.gableWall + 1, body);
    if (rear) two(P.gable, body); else quad(P.gable + 1, body);
    two(P.slope, body); if (hips) two(P.hip, body);
    if (edges) { two(P.fascia, body); if (hips) two(P.hipFascia, body); for (let i = 0; i < 4; i++) quad(P.rake + i, body); }
  };
  const near = level < 2;
  if (parts) {
    quad(P.porchRoof); quad(P.porchEdge); two(P.porchSide);
    quad(P.floorTop); quad(P.floorFront); two(P.floorSide);
    for (let i = 0; i < 4; i++) quad(P.chimney + i); quad(P.chimneyTop);
    quad(P.deckTop); for (let i = 0; i < 3; i++) quad(P.deckSide + i);
    quad(P.solar);
    if (level < 1) {
      for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) quad(P.post + k, 0, i);
      quad(P.step); quad(P.stepFront);
      for (let i = 0; i < 4; i++) quad(P.cap + i); quad(P.capTop);
    }
  } else {
    prism(PART.body, { edges: near }); prism(PART.wingA, { edges: near, hips: near || told }); prism(PART.rear, { edges: near, hips: near || told }); if (told) prism(PART.wingB, { edges: near });
    if (near) {
      if (!told) prism(PART.wingB, { hips: false, rear: false });
      for (let i = 0; i < 3; i++) prism(PART.dormer + i, { hips: false, rear: false, edges: level < 1 });
      prism(PART.portico, { hips: false, rear: false });
      quad(P.bay); quad(P.bay + 1); quad(P.bay + 2); quad(P.bayRoof);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aPart', new BufferAttribute(new Float32Array(part.flatMap((v, i) => (i & 1 ? [v, 0, 0] : [v]))), 4));
  g.setIndex(new BufferAttribute(new Uint16Array(idx), 1));
  return g;
}
