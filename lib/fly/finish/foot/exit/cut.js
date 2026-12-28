import { Vector3, Vector4 } from 'three';

/**
 * The opening of a door in the skin of the aircraft itself. Its model is whole: over every opening the painted hull runs on, and it is drawn from outside only. Whoever stands at the edge has his eyes
 * within a hand's breadth of that skin, so each tremble of the wind put them on its other side, and a pale plank lay under his boots in one picture and was gone in the next. So while he is at the door
 * the skin is left out where the opening is; from farther away the cabin that stage.js draws in it covers that place, as before. The same sum here and in the shader (aircraft/hero-material.js).
 */
const DEEP = { liner: [0.45, 1], stairs: [0.45, 1], hatch: [0.6, 1.2], ramp: [1.4, 1.6], light: [0.35, 0.16] }; // m of its skin that go: inward of the plane of the opening, and outward, where the skin is round; the strut of the Cessna begins right beside its door
const RIM = 0.015; // m the hole is wider than the opening: its edge lies behind the frame

const cache = new Map(), at = new Vector3(), out = new Vector3(), up = new Vector3(), wide = new Vector3();
/** The hole of a look (looks.js) in body metres, or null: { at, out, up, half, r, inner, outer }. */
export function cutOf(look) {
  if (!look?.hole || !DEEP[look.set]) return null; if (cache.has(look)) return cache.get(look);
  const { hole: h } = look, [inner, outer] = DEEP[look.set], cut = { at: look.at.map((v, i) => v + h.at[i]), out: h.out, up: h.up, half: [h.half[0] + RIM, h.half[1] + RIM], r: h.r + RIM, inner, outer };
  cache.set(look, cut); return cut;
}
/** Is a place of the skin, body metres, left out? */
export function isCut(look, p) {
  const c = cutOf(look); if (!c) return false; at.copy(p).sub(out.fromArray(c.at)); const far = at.dot(out.fromArray(c.out)); if (far > c.outer || far < -c.inner) return false;
  const x = Math.abs(at.dot(wide.crossVectors(up.fromArray(c.up), out))) - c.half[0] + c.r, y = Math.abs(at.dot(up)) - c.half[1] + c.r; return Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(Math.max(x, y), 0) < c.r;
}

const SILL = 0.34, SIDE = 0.03; // m over the sill, where his boots stand, and beside the frame, in which nothing is drawn on the land
/** Does a line of sight go out through the opening, clear of its frame and of his boots? eye and to in the set's own frame (looks.js), hole: of the look. */
export function goesOut({ hole: h }, eye, to) {
  const n = out.fromArray(h.out), d = at.copy(to).sub(eye), way = d.dot(n); if (way <= 0) return false; const t = wide.fromArray(h.at).sub(eye).dot(n) / way; if (t < 0) return true; // his head is out already
  d.multiplyScalar(t).add(eye).sub(wide.fromArray(h.at)); const y = d.dot(up.fromArray(h.up)); return Math.abs(d.dot(wide.crossVectors(up, n))) < h.half[0] - SIDE && y < h.half[1] - SIDE && y > -h.half[1] + (Math.abs(h.out[1]) < 0.5 ? SILL : SIDE);
}

/** What each hull has of it: xyz and 1 while it is open; xyz and m outward; xyz and the radius of its corners; half its size, m inward. */
export const holeUniforms = () => ({ uHoleAt: { value: new Vector4() }, uHoleOut: { value: new Vector4() }, uHoleUp: { value: new Vector4() }, uHoleHalf: { value: new Vector3() } });
/** look: whose door stands open, or null. */
export function setHole(u, look) {
  const c = cutOf(look); if (!c) { u.uHoleAt.value.w = 0; return; }
  u.uHoleAt.value.set(...c.at, 1); u.uHoleOut.value.set(...c.out, c.outer); u.uHoleUp.value.set(...c.up, c.r); u.uHoleHalf.value.set(...c.half, c.inner);
}
export const HOLE_HEAD = 'uniform vec4 uHoleAt, uHoleOut, uHoleUp; uniform vec3 uHoleHalf;\n';
/** vHull: the place in body metres. */
export const HOLE = /* glsl */ `
if (uHoleAt.w > .5) {
  vec3 holeTo = vHull - uHoleAt.xyz; float holeFar = dot(holeTo, uHoleOut.xyz);
  if (holeFar < uHoleOut.w && holeFar > -uHoleHalf.z) { vec2 h = abs(vec2(dot(holeTo, cross(uHoleUp.xyz, uHoleOut.xyz)), dot(holeTo, uHoleUp.xyz))) - uHoleHalf.xy + uHoleUp.w; if (length(max(h, 0.)) + min(max(h.x, h.y), 0.) < uHoleUp.w) discard; }
}
`;
