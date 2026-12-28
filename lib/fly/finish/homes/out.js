import { Vector4 } from 'three';

/** So many homes can stand whole at once. */
export const MOST = 48;
/**
 * Which homes of the rows step back because they stand whole (../doorstep/mount.js): middle x z (scene), how far round it (scene units), and how high the ground
 * lies that the whole one stands on (m, scene). OUT_ALL: a circle round all of them, x z and how wide, and how many there are: nobody beyond it looks through the list.
 */
export const OUT = { value: Array.from({ length: MOST }, () => new Vector4()) }, OUT_ALL = { value: new Vector4() };
/** What is written on the whole ones (../doorstep/number.js): rows of ../numbers/signs.js with MINE in their kind. Those of the simple home on its roof and at its door are silent meanwhile. */
export const WHOLE = { rows: new Uint32Array(0), version: 0 }, MINE = 8;
export const OUT_GLSL = `uniform vec4 uHomeOut[${MOST}], uHomeOutAll;
int hmOutAt(vec2 p) { if (distance(p, uHomeOutAll.xy) < uHomeOutAll.z) for (int i = 0; i < int(uHomeOutAll.w); i++) if (distance(p, uHomeOut[i].xy) < uHomeOut[i].z) return i; return -1; }
bool hmOut(vec2 p) { return hmOutAt(p) >= 0; }
#ifdef HM_HANGS
bool hmAway(vec2 p) { int i = hmOutAt(p); return i >= 0 && uHomeOut[i].z > 3. * uHomeK; }
#else
bool hmAway(vec2 p) { return hmOut(p); }
#endif
`; // HM_HANGS: for what hangs on a home or rises from it (lights.js, smoke.js). Where the whole one is built by the same row it stays; where a drawn house stands it goes
