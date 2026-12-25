import { BufferAttribute, BufferGeometry } from 'three';

/**
 * The one house all houses of the world are made of, as a list of pieces without a shape, after ../house-model.js: `position`
 * holds (piece, a, b), a corner of that piece, `aPart` the body it belongs to and its number among its like. world-shader.js
 * gives them their place, or folds away what this house does not have. A body has sixteen pieces, 0 to 15.
 */
export const AT = { chimney: 20, tank: 30, solar: 38, panels: 44, dormer: 50, balcony: 60, porch: 70, post: 80, steps: 90 };

/** level 0 near, 1 middle, 2 far. parts: what stands on the bodies and before them, near by only, in a program of its own. */
export function buildWorldHouse(level, parts = false) {
  const pos = [], part = [], idx = [];
  const quad = (piece, body = 0, n = 0) => { const o = pos.length / 3; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(piece, a, b); part.push(body, n, 0, 0); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const run = (from, count, n = 0) => { for (let k = 0; k < count; k++) quad(from + k, 0, n); };
  if (!parts) for (let body = 0; body < (level > 1 ? 3 : 4); body++) for (let e = 0; e < 16; e++) if (level < 2 || e < 10 || e === 12 || e === 13) quad(e, body); // from a kilometre on nobody sees the edge of a roof
  if (parts) {
    run(AT.chimney, 5); run(AT.chimney, 5, 1); run(AT.tank, 8); run(AT.solar, 6); quad(AT.panels);
    for (let i = 0; i < 4; i++) run(AT.dormer, 6, i);
    for (let i = 0; i < 2; i++) run(AT.balcony, 7, i);
    run(AT.porch, 4);
  }
  if (parts && level < 1) { for (let i = 0; i < 8; i++) run(AT.post, 4, i); run(AT.steps, 3); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 4)); g.setIndex(new BufferAttribute(new Uint16Array(idx), 1));
  return g;
}
