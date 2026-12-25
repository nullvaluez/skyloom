import { BufferAttribute, BufferGeometry } from 'three';

/** Up to four houses of a lot as a list of pieces without a shape, after ../house-model.js: `position` holds (piece, a, b), `aPart` the house and a number among its like. quarter-shader.js gives them their place. */
export const AT = { wall: 0, roof: 4, inner: 6, head: 10, tank: 15, dome: 22, cloth: 40, catcher: 46 };
/** level 0 near, 1 middle, 2 far and for the shadow. */
export function buildQuarter(level) {
  const pos = [], part = [], idx = [];
  const quad = (piece, house = 0, n = 0) => { const o = pos.length / 3; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(piece, a, b); part.push(house, n, 0, 0); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (let h = 0; h < 4; h++) {
    for (let e = 0; e < (level > 1 ? 6 : 15); e++) quad(e, h);
    if (level < 2) for (let i = 0; i < 16; i++) quad(AT.dome + i, h);
    if (level < 1) { for (let i = 0; i < 7; i++) quad(AT.tank + i, h); for (let i = 0; i < 6; i++) quad(AT.cloth + i, h); }
  }
  if (level < 2) for (let i = 0; i < 5; i++) quad(AT.catcher + i);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 4)); g.setIndex(new BufferAttribute(new Uint16Array(idx), 1));
  return g;
}
