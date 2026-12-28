import { KITCHEN } from '../../land/canvas-shaders.js';
import { FIRST_MARK, KIND, whole } from '../../land/kit-format.js';
import { PLOT } from '../../homes/plot-kinds.js';
import { CRACKS } from '../../homes/plot-shader.js';
import { FAR } from './near-uniforms.js';

/**
 * Beside every near page of the ground canvas lie two fields. The first says how far it is to an edge, metres, inside above 0: r the road,
 * g what else is paved, b a drive that crosses the kerb, a the strip under road and kerb. Drawn with the largest value winning, strips that
 * overlap are one shape, and an edge read from it is a sharp line however near one stands. The second says where on its own strip a place
 * lies: r a sine that is 0 at every joint across, g metres to the nearest crack, b metres to the joint lengthwise, a which slabs and which way they run.
 */
const { HEAD, NOISE } = KITCHEN;
/** Metres beyond a strip that still know of it; what is farther reads FAR. */
export const REACH = 2.4;
/** Slabs, metres along, as canvas-shaders.js and plot-shader.js draw them; the field's a: 1 + place in this list, and behind the point the way they run, 0 to .9 for half a turn. */
export const SLABS = [1.5, 1.2, 3.1, 4.6], TURN = 0.9;
const [WALK, PATH, DRIVE, STREET] = [1, 2, 3, 4];

const VERTEX = /* glsl */ `${HEAD}
in vec3 position; in vec4 aLine, aData; in vec2 aMore;${whole('aLine', 'aData', 'aMore')}out vec2 vP, vU; flat out vec4 vS; flat out vec3 vWho; flat out float vWay; // vS: length, half width, a round cap at either end; vWho: kind, metres along at the start, seed
void main() {
  vec2 d = aLine.zw - aLine.xy; float len = length(d) / uUnit; d = len > 0. ? d / (len * uUnit) : vec2(1., 0.);
  float half_ = aData.x * .005, r = ${REACH.toFixed(1)}; int caps = int(aMore.y); vS = vec4(len, half_, float(caps & 1), float(caps >> 1 & 1)); vWho = vec3(aData.z, aData.y * .1, aData.w); vWay = fract(atan(d.y, d.x) / 3.14159265 + 1.);
  vP = vec2(position.x < .5 ? -vS.z * half_ - r : len + vS.w * half_ + r, position.y * (half_ + r)); vU = aLine.xy + (d * vP.x + vec2(-d.y, d.x) * vP.y) * uUnit;
  gl_Position = vec4((vU - uPage.xy) / uPage.z * 2. - 1., 0., 1.);
}`;
const PLACE = /* glsl */ `${HEAD}
in vec2 vP, vU; flat in vec4 vS; flat in vec3 vWho; flat in float vWay; out vec4 o;
float inside() { // the shape of a strip: a round cap or a straight cut at either end
  bool first = vP.x < .5 * vS.x; float a = first ? -vP.x : vP.x - vS.x, y = abs(vP.y);
  if ((first ? vS.z : vS.w) > .5) return vS.y - length(vec2(max(a, 0.), y));
  vec2 e = vec2(a, y - vS.y); return -(length(max(e, 0.)) + min(max(e.x, e.y), 0.));
}`;
const kinds = (list) => list.map((k) => `kind == ${k}`).join(' || ') || 'false';
const edges = ({ road, paved, crosses, under, last }) => ({
  vertexShader: VERTEX,
  fragmentShader: `${PLACE}
void main() {
  int kind = int(vWho.x); if (kind > ${last}) discard; float d = inside(); if (d < -${REACH.toFixed(1)}) discard; const float N = ${FAR.toFixed(1)};
  o = vec4(${kinds(road)} ? d : N, ${kinds(paved)} ? d : N, ${kinds(crosses)} ? d : N, ${kinds(under)} ? d : N);
}`,
});
/** Rows: kind, its place in SLABS (from 1), metres of a slab across (0: as wide as the strip), where its first joint lies, how often it is cracked. */
const places = (rows, last) => ({
  vertexShader: VERTEX,
  fragmentShader: `${PLACE}${NOISE}${CRACKS}
void main() {
  int kind = int(vWho.x), slab = 0; if (kind > ${last} || inside() < 0.) discard; float size = 1., across = 0., shift = 0., often = 0.;
  ${rows.map(([k, slab, across, shift, often]) => `if (kind == ${k}) { slab = ${slab}; size = ${SLABS[slab - 1].toFixed(2)}; across = ${across}; shift = ${shift}; often = ${often}; }`).join('\n  ')}
  if (slab == 0) { o = vec4(1., 9., 9., 0.); return; }
  vec2 p = vec2(vP.x + vWho.y, vP.y); vec4 c = often > 0. ? crackAt(p, vU, int(vWho.z), often, vS.y) : vec4(9., 0., 9., 0.);
  float far_ = min(c.y > 0. ? c.x : 9., c.w > 0. ? c.z : 9.);
  o = vec4(sin(p.x / size * 3.14159265), min(far_, 9.), across > 0. ? (fract((p.y + shift) / across + .5) - .5) * across : 9., float(slab) + ${TURN} * fract((floor(vWay * 64. + .5)) / 64.));
}`,
});
export const FIELD = {
  land: { edges: edges({ road: [KIND.road], paved: [KIND.walk, KIND.service, KIND.path, KIND.kerb], crosses: [KIND.service], under: [KIND.kerb], last: FIRST_MARK - 1 }), places: places([[KIND.walk, WALK, '1.5', '0.', '0.'], [KIND.path, PATH, '0.', '0.', '0.']], FIRST_MARK - 1) },
  homes: { edges: edges({ road: [PLOT.street], paved: [PLOT.walk, PLOT.path, PLOT.drive, PLOT.lot, PLOT.kerb], crosses: [PLOT.drive], under: [PLOT.kerb], last: PLOT.street }), places: places([[PLOT.walk, WALK, '0.', '0.', '0.'], [PLOT.path, PATH, '0.', '0.', '0.'], [PLOT.drive, DRIVE, '2.8', '40.', '.4'], [PLOT.street, STREET, 'vS.y', '0.', '.55']], PLOT.street) },
};
