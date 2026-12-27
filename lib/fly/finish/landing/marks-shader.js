import { AddEquation, CustomBlending, DstColorFactor, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, ZeroFactor } from 'three';
import { cloudVeil } from '../image/api.js';

/** Stations of the strip's middle line (marks.js samples them), m between two rows of lamps, m between two lamps of a row. */
export const STATIONS = 48;
export const ROW = 4;
export const GAP = 1.5;
/** What an instance is: a lamp beside the runway, one of the box's sides, of its two ends, of the bar, of the box's wings beside the runway; light on the ground round the box, and round the bar. */
export const PART = { edge: 0, side: 1, end: 2, bar: 3, wing: 4, boxLight: 10, barLight: 11 };

const vertexShader = /* glsl */ `
#include <common>
#include <fly_image>
${cloudVeil.glsl}
attribute vec4 aPart; // what, row, lamp in the row, which end
uniform vec4 uStation[${STATIONS}]; uniform vec2 uFrom; // x y z and the slope across; m along of the first, m between two
uniform vec2 uBendCenter, uSize; uniform float uBendK, uMist, uRain, uWet, uDark, uPull, uPower, uGlass;
uniform vec4 uEdge, uBox, uBar, uWave; // marks.js
uniform vec3 uWhite, uBoxHue, uBarHue;
varying vec2 vAt; flat varying vec4 vLamp, vGlow; flat varying vec3 vBase;

/** A point of the strip's surface: m along, m to the right. */
vec3 spot(float along, float right) {
  float u = clamp((along - uFrom.x) / uFrom.y, 0., ${STATIONS}. - 1.001); int i = int(u); vec4 a = uStation[i], b = uStation[i + 1], p = mix(a, b, u - float(i)); vec2 way = normalize(b.xz - a.xz);
  return p.xyz + vec3(-way.y * right, p.w * right, way.x * right);
}
vec4 seen(vec3 p) { vec4 w = modelMatrix * vec4(p, 1.); float far = distance(w.xz, uBendCenter); w.y -= far * far * uBendK; return w; }
// A wave of light at 'front' that has come from beyond it (way 1) or from this side (way -1).
float wave(float along, float front, float way) { float past = (along - front) * way; return past > 0. ? exp(-past / 190.) : exp(-past * past / 1200.); }

// Of a row 'off' metres from where the light belongs: one row burns, two only while it goes over from one to the next, and together always as much.
// The light rests in a row and is quick between two.
float rest(float along) { return along - sin(along * 6.2831853 / ${ROW}.) * .55; }
float row(float off) { float r = off - ${ROW}. * floor(off / ${ROW}. + .5); return exp(-off * off / 1.8) / (exp(-r * r / 1.8) + exp(-(r - ${ROW}.) * (r - ${ROW}.) / 1.8) + exp(-(r + ${ROW}.) * (r + ${ROW}.) / 1.8)); }

void main() {
  gl_Position = vec4(2., 2., 2., 1.); vAt = position.xy; vLamp = vGlow = vec4(0.); vBase = vec3(0.);
  int part = int(aPart.x + .5);
  if (part >= ${PART.boxLight}) {
    bool box = part == ${PART.boxLight}; vec4 what = box ? uBox : uBar; if (what.w < .004) return;
    float half_ = box ? what.z : what.z, long_ = box ? what.y : 0., reach = box ? 16. : 14.;
    float tail = box ? 0. : clamp(what.y - what.x, -90., 90.), along = what.x + position.y * (long_ + reach) + (tail * position.y > 0. ? tail : 0.), right = position.x * (half_ + 14.);
    vAt = vec2(right, along - what.x); vBase.x = what.x; vLamp = vec4(box ? uBoxHue : uBarHue, what.w); vGlow = vec4(float(part), half_, long_, tail);
    vec4 p = projectionMatrix * viewMatrix * seen(spot(along, right)); p.z += uPull * p.z; gl_Position = p; return;
  }
  // Which lamp this is, and how much of its light it gives. The lamps lie still in the ground; only the light goes from one to the next.
  float along, right, high = .06, show; vec3 hue;
  if (part == ${PART.edge}) {
    along = uEdge.x + uEdge.y * aPart.y; right = uEdge.z * aPart.z; high = .35; hue = uWhite;
    show = uEdge.w * .5 * smoothstep(-20., 20., along - uWave.x) + 3. * (uWave.y * wave(along, uWave.x, 1.) + uWave.w * wave(along, uWave.z, -1.));
  } else {
    bool bar = part == ${PART.bar}; float centre = bar ? uBar.x : part != ${PART.end} ? uBox.x : uBox.x + uBox.y * aPart.w; if (part != ${PART.side}) centre = rest(centre); along = (floor(centre / ${ROW}. + .5) + aPart.y) * ${ROW}.;
    float off = along - centre; right = part == ${PART.side} ? uBox.z * aPart.z : part == ${PART.wing} ? aPart.z * (uBar.z + 5.) + sign(aPart.z) * aPart.w * 3. : aPart.z * ${GAP};
    hue = bar ? uBarHue : uBoxHue;
    if (part == ${PART.side}) show = uBox.w * smoothstep(uBox.y + 1.5, uBox.y - 2.5, abs(off));
    else show = (bar ? uBar.w * 1.25 : uBox.w) * row(off) * (part == ${PART.wing} ? 1. : step(abs(right), (bar ? uBar.z : uBox.z - .8) + .01));
  }
  if (show < .004) return;
  vec4 w = seen(spot(along, right) + vec3(0., high, 0.)), mv = viewMatrix * w; if (mv.z > -.5) return;
  float true_ = length(viewMatrix[1].xyz), dist = length(mv.xyz), metres = dist / true_, down = clamp((cameraPosition.y - w.y) * true_ / dist, .004, 1.);
  float px = 2. / (projectionMatrix[1][1] * uSize.y) * -mv.z / true_; // metres under a pixel
  // The same law as the field's own lamps (airports/lamps-shader.js): the eye's root of what reaches it; never thinner than a pixel and a half, only fainter.
  float bright = mix(.018, .40, uDark) * sqrt(uPower * 1e6) / metres * exp(-metres * uMist) * flyVeil(projectionMatrix * mv, metres); if (bright < .012) return;
  // Close by a lamp is as large as it is. From afar its glare is, up to the next one's: a chain one can count, then a line, never a hair.
  float lens = clamp(max(.07 / px, part == ${PART.edge} ? 0. : clamp(${(0.27 * GAP).toFixed(3)} / px, 1.3, 3.2)), .85, 24.);
  bright = min(bright, mix(3.6, 60., uDark)) * show * pow(.85 / lens, mix(.35, .8, uDark));
  float air = min(1., uRain * 1.4) * smoothstep(1.5, 14., bright) * smoothstep(900., 200., metres), R = clamp(2.4 + lens * 1.7 * pow(bright, .36), 2.6, 46.) + 26. * air;
  // Its fitting: a ring of dark glass in the ground, by day the shade its light needs on pale concrete. Where they run into each other each keeps its share of the dark.
  float wide = mix(.5, .36, uDark); vec2 ring = vec2(max(wide / px, lens * 1.5), max(wide * down / px, lens * 1.3)); float share = min(1., (part == ${PART.edge} ? 99. : part == ${PART.side} ? ${ROW}. * down : ${GAP}) / (2. * ring.x * px));
  vBase = vec3(ring, (1. - pow(1. - uGlass, share)) * min(1., show * 1.3));
  R = max(R, ring.x * 1.25); float streak = uWet * 60. * smoothstep(.4, 3., bright), low = max(R, streak * 3.);
  vGlow = vec4(lens, R, air, streak); vLamp = vec4(hue, bright);
  vAt = vec2(position.x * R, position.y > 0. ? R : -low);
  // The ground before a lamp is nearer than the lamp: its glare must not end there.
  float reach = R * px * true_ / dist; mv.xyz *= max(.45, min(1. - .5 * true_ / dist, down / (down + reach) * .98));
  gl_Position = projectionMatrix * mv; gl_Position.xy += vAt * 2. / uSize * gl_Position.w;
}`;
const fragmentShader = /* glsl */ `
varying vec2 vAt; flat varying vec4 vLamp, vGlow; flat varying vec3 vBase; uniform float uShut, uShine;
void main() {
  if (vGlow.x >= ${PART.boxLight}.) { // light on the ground: what lies there gets so many times brighter
    bool box = vGlow.x < ${PART.barLight}.; vec2 out_ = abs(vAt) - vGlow.yz; float d;
    if (box) d = length(max(out_, 0.)) + min(max(out_.x, out_.y), 0.);
    else d = max(vAt.y * sign(vGlow.w + 1e-4) > 0. ? max(0., abs(vAt.y) - abs(vGlow.w)) : abs(vAt.y), out_.x);
    float w = max(2.2, .8 * fwidth(d)), line = exp(-d * d / (w * w)) * 2.2 / w;
    if (!box) line = exp(-pow(max(abs(vAt.y), out_.x) / w, 2.)) * 2.2 / w + .25 * exp(-max(d, 0.) / 2.5) * step(1., abs(vGlow.w)) * (1. - abs(vAt.y) / max(1., abs(vGlow.w)) * step(0., vAt.y * vGlow.w));
    // Each lamp has a pool of its own, seen as long as one can tell the lamps apart.
    float pools = box && out_.x > out_.y ? mix(1., .55 + .9 * pow(.5 + .5 * cos(6.2831853 * (vAt.y + vBase.x) / ${ROW}.), 3.), smoothstep(1.2, .3, fwidth(vAt.y))) : 1.;
    float light = line * .42 * pools + (box ? .05 * smoothstep(2., -4., d) : 0.) + .26 * exp(-abs(d) / 4.5);
    gl_FragColor = vec4(vLamp.rgb * light * vLamp.a * uShine * smoothstep(13., 6., max(out_.x, 0.)), 1.); return;
  }
  float r = length(vAt), edge = max(0., 1. - r * r / (vGlow.y * vGlow.y)), q = r / vGlow.x;
  float glass = smoothstep(1.4, 6., vGlow.x); // close by a small burning core whose glow runs out without an edge
  float light = vLamp.a * (mix(exp(-q * q * .9), .55 * exp(-q * 1.9) + 2.6 * exp(-q * q * 6.), glass) + .030 * pow(1. + .35 * q * q, -1.15) * edge + .0022 * vGlow.z / (1. + .02 * r * r)) * edge;
  if (vGlow.w > .5 && vAt.y < 0.) light += .035 * vLamp.a * exp(vAt.y / vGlow.w - vAt.x * vAt.x / (3. + vGlow.x * vGlow.x)) * smoothstep(0., -3., vAt.y);
  float base = vBase.z * smoothstep(1.5, .5, length(vAt / vBase.xy)); if (light < .002 && base < .002) discard;
  gl_FragColor = vec4(mix(vLamp.rgb, vec3(1., .97, .93), smoothstep(2.5, 22., light) * .6) * min(light, 40.) * uShut, base);
}`;

/** One program, two ways to lay it on the picture: light on the ground makes brighter what is there, lamps stand over it. */
export function createMarksMaterials(uniforms) {
  const make = (name, blendSrc, blendDst) => new ShaderMaterial({
    name, uniforms: { ...uniforms, ...cloudVeil.uniforms }, vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc, blendDst, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
  });
  return { ground: make('landing-light', DstColorFactor, OneFactor), lamps: make('landing-lamps', OneFactor, OneMinusSrcAlphaFactor) };
}
