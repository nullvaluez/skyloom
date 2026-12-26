import { Vector4 } from 'three';
import { HALL_BIT } from './hall-kinds.js';

/**
 * Where HOMES' halls stand, tile by tile round the player. Its shops, schools and sheds are missing from CITY's detailed ring
 * for good, and CITY's far boxes used to give way to that ring: from three to four kilometres off a whole quarter of
 * warehouses was bare ground. The box of a hall gives way to the hall itself now, when it is there.
 */
const SIDE = 8;
export const HALL_COVER = { uHallAt: { value: new Vector4() }, uHallK: { value: Array.from({ length: (SIDE * SIDE) / 4 }, () => new Vector4()) } };
export const HALL_COVER_GLSL = /* glsl */ `
uniform vec4 uHallAt, uHallK[${(SIDE * SIDE) / 4}]; // north-west corner and side of a tile, scene units
/** Is a far box one of HOMES' halls? ground: its first ground byte. */
bool isHall(float ground) { return mod(floor((ground * 255. + .5) / ${HALL_BIT}.), 2.) > .5; }
float hallCover(vec2 p) { vec2 c = floor((p - uHallAt.xy) / max(uHallAt.z, 1.)); if (uHallAt.z <= 0. || min(c.x, c.y) < 0. || max(c.x, c.y) >= ${SIDE}.) return 0.; int i = int(c.y) * ${SIDE} + int(c.x); return uHallK[i >> 2][i & 3]; }
`;

/** How much of HOMES' halls stands at a place, 0..1: hallCover() on the processor. x, z: scene units. */
export function hallShare(x, z) {
  const { x: x0, y: z0, z: side } = HALL_COVER.uHallAt.value, i = Math.floor((x - x0) / side), j = Math.floor((z - z0) / side);
  return side > 0 && i >= 0 && j >= 0 && i < SIDE && j < SIDE ? HALL_COVER.uHallK.value[(j * SIDE + i) >> 2].getComponent((j * SIDE + i) & 3) : 0;
}
/** engine: HomesEngine; x, z: the player on the map; span: a tile's side, n: tiles round the world. */
export function coverHalls(engine, x, z, anchor, span, n) {
  const tx = Math.floor(x / span + n / 2) - SIDE / 2, ty = Math.floor(z / span + n / 2) - SIDE / 2, K = HALL_COVER.uHallK.value;
  HALL_COVER.uHallAt.value.set((tx - n / 2) * span - anchor.x, (ty - n / 2) * span - anchor.z, span, 0);
  for (const v of K) v.set(0, 0, 0, 0);
  for (const t of engine.slots) if (t?.stand) { const i = t.tx - tx, j = t.ty - ty; if (i >= 0 && j >= 0 && i < SIDE && j < SIDE) K[(j * SIDE + i) >> 2].setComponent((j * SIDE + i) & 3, t.birth); }
}
