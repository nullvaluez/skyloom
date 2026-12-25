import { RELIEF_PX } from '../../r25-relief.js';

/**
 * Mountains: ground that is steep is lit by its own slope.
 *
 * The older look lit all land as if it were flat and let the slope in as a
 * ratio of .6 to 1.45 on its colour. That keeps farmland calm, and it made wax
 * of every wall: a face square to a low sun gets four times the light of a
 * meadow, its other side none. From some seven degrees on the true slope takes
 * over; flat land stays exactly as it was.
 *
 * What the height data knows of a wall (a texel of six metres near by) also
 * says where a gully is and where a rib: over 22 m and over 75 m. Snow lies in
 * the one and is blown off the other, and less of the sky shines into the one.
 */
const N = RELIEF_PX, f = (v) => { const s = String(v); return /[.e]/.test(s) ? s : `${s}.`; };

const SHAPE = /* glsl */ `
vec2 natRun = vec2(0.); vec3 natTrue = vec3(0., 1., 0.);
vec2 natLean(vec2 p, float lod) { return textureLod(uR25Relief, p * ${f(1 - 1 / N)} + ${f(0.5 / N)}, lod).rg * 2. - 1.; }
void natShape() {
  float k = max(1., uEarthPattern.z); natTrue = normalize(vec3(natFace.x * k, natFace.y, natFace.z * k)); natSteep = smoothstep(.988, .93, natTrue.y);
  vec2 ux = dFdx(vR25Uv), uy = dFdy(vR25Uv), px = dFdx(vEarthFlat), py = dFdy(vEarthFlat); float uv = dot(ux, ux) + dot(uy, uy), span = sqrt((dot(px, px) + dot(py, py)) / max(uv, 1e-14)) / k; // true metres across this tile
  if (natSteep < .01 || uR25HasRelief < .5 || uv < 1e-14) return;
  for (int i = 0; i < 2; i++) {
    float d = (i == 0 ? 22. : 75.) / span, lod = log2(max(1., d * ${f(N * 0.6)})); vec2 a = clamp(vR25Uv - d, 0., 1.), b = clamp(vR25Uv + d, 0., 1.);
    float run = (natLean(vec2(b.x, vR25Uv.y), lod).x - natLean(vec2(a.x, vR25Uv.y), lod).x) / max(b.x - a.x, 1e-5) - (natLean(vec2(vR25Uv.x, b.y), lod).y - natLean(vec2(vR25Uv.x, a.y), lod).y) / max(b.y - a.y, 1e-5);
    natRun[i] = clamp(-run * d * (i == 0 ? 1.5 : 1.2), -1., 1.); // 1 in a gully, -1 on a rib
  }
  natHold = natSteep * (.30 * max(natRun.x, 0.) + .16 * max(natRun.y, 0.) + .24 * min(natRun.x, 0.) + .10 * min(natRun.y, 0.));
  flySkyShare *= 1. - natSteep * clamp(.30 * natRun.x + .28 * natRun.y, 0., .5);
}
`;

const once = (text, from, to) => { if (text.split(from).length !== 2) throw new Error(`mountains: "${from.trim().slice(0, 50)}" has moved`); return text.replace(from, () => to); };

/** Into the finished text of the terrain program, before its main: natFace is there (earth-surface-material.js), and the relief map. */
export function natureMountains(text) {
  // The sea's program (land/sea-part.js) passes here too and knows no seasons: natSteep is not declared in it, and a program that does not compile is water that is not drawn.
  if (!text.includes('vec3 r25ReliefN(') || !text.includes('natFace = r25ReliefN(') || !text.includes('natSteep = 0.')) return text;
  let t = once(text, 'natFace = r25ReliefN(normalize(vHillNW));', 'natFace = r25ReliefN(normalize(vHillNW)); natShape();');
  t = once(t, 'vec3 natFace = vec3(0., 1., 0.);\n', `vec3 natFace = vec3(0., 1., 0.);\n${SHAPE}`);
  t = t.replaceAll('diffuseColor.rgb *= mix( 1.0, r25K,', 'diffuseColor.rgb *= mix( 1.0, mix( r25K, 1.0, natSteep ),'); // not in every program of the ground
  if (t.includes('  vec3 wtS = mat3(viewMatrix) * vec3(wtG.x, wtG.y / wtV, wtG.z);\n')) t = once(t, '  vec3 wtS = mat3(viewMatrix) * vec3(wtG.x, wtG.y / wtV, wtG.z);\n', '  normal = normalize(mix(normal, normalize(mat3(viewMatrix) * vec3(natTrue.x, natTrue.y / wtV, natTrue.z)), natSteep));\n  vec3 wtS = mat3(viewMatrix) * vec3(wtG.x, wtG.y / wtV, wtG.z);\n');
  return t.replace('  float wtRag = wt64.x * .07', '  float wtRag = natSteep * (.13 * natRun.x + .07 * natRun.y) + wt64.x * .07'); // a rib is bare stone on gentler ground than a gully
}
