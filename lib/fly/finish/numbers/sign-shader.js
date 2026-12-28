import '../image/chunk.js';
import { BufferAttribute, DataTexture, FloatType, InstancedBufferGeometry, NearestFilter, RedFormat, Vector3, Vector4 } from 'three';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { FINISH_DOORSTEP_ON, FOOT_GROUND_ON } from '../../finish-line.js';
import { ROAD } from '../foot/ground/lift.js';
import { ADVANCE, CELL } from '../homes/glyphs.js';
import { TILES, TOOLS } from '../homes/house-shader.js';
import { MINE, OUT_GLSL } from '../homes/out.js';
import { KIND, LETTERS, WAYS } from './signs.js';

/** Numbers and names for createHomeMaterials() of homes/house-material.js: every letter a small face on the plane of what carries it (a row: signs.js). */
const NAMES = Object.entries(KIND).map(([k, v]) => `#define SN_${k.toUpperCase()} ${v}`).join('\n');
const VERTEX = /* glsl */ `
${NAMES}
uniform vec4 uHomeTile[${TILES}]; uniform vec3 uHomeEye; uniform vec4 uHomeBand; uniform float uHomeK;
uniform sampler2D uSignWide;  // how wide each letter is
uniform vec4 uSignAsk;        // how far the numbers have run out (true metres), from where (scene x z); pixels a metre one metre off
uniform vec4 uSignShow;       // how strong roofs, streets, doors
uniform vec4 uSignMark;       // the house one has chosen: where (scene x z), how far round it (scene), how strong
uniform vec4 uSignLamp;       // the lamp on the helmet: where it points (scene x y z), how strong
uniform vec3 uSignSide;       // from which side they are read: which way is up in the picture (a turn, on the ground, from z to x), before and now, and how far it has changed from the one to the other
attribute uvec4 aSign0, aSign1;
${GROUND_GLSL}${FINISH_DOORSTEP_ON ? OUT_GLSL : ''}
varying vec4 vSnAt;   // place in the sheet of letters; how far beside the middle of the letter (1: half way to the next one); kind, + 8: the line runs across the rows of shingles
varying vec4 vSnMore; // how much of it is there, size (m), how light what it lies on is (roofs, streets: a paint) or which metal (doors), dice
varying vec2 vSnTo;   // how much of the lamp's beam falls on it and comes back
vec3 hmRoot, hP, hN; float hmH, hmDist; vec4 snAt, snMore; vec2 snTo;
int snCode(int i) { uint w = i < 4 ? aSign1.z : i < 8 ? aSign1.w : aSign1.y >> 12; return int(w >> uint(8 * (i & 3)) & 255u); }
bool snVertex(vec3 q) { // q: which letter, corner right, corner up
  hP = vec3(0.); hN = vec3(0., 1., 0.); hmRoot = vec3(0.); hmH = 4.; hmDist = 1e9; snAt = vec4(0.); snMore = vec4(0.); snTo = vec2(0.);
  int n = int(q.x + .5), code = snCode(n); if (code == 0) return false; // a space, or the end of the line
  vec4 T = uHomeTile[min(${TILES - 1}, int(aSign0.y >> 16 & 255u))]; if (T.w <= 0.) return false;
  int kind = int(aSign0.y >> 24 & 15u), turn_ = int(aSign1.y >> 20 & 3u); bool above_ = (kind & 7) == SN_ROOF || (kind & 7) == SN_ROAD; float ink = above_ ? pow(float(aSign1.y >> 22 & 255u) / 255., 2.2) : float(aSign0.y >> 28), S = float(aSign0.w >> 14 & 1023u) * .005, front = float(aSign0.y & 65535u) * ${((2 * Math.PI) / 65536).toExponential(8)};
  vec2 p = T.xy + vec2(float(aSign0.x & 65535u), float(aSign0.x >> 16)) / 65536. * T.z, f = vec2(sin(front), cos(front)); float flat_ = distance(p, uHomeEye.xz); if (flat_ > uHomeBand.y * uHomeK) return false;
${FINISH_DOORSTEP_ON ? `  int whole = hmOutAt(p); if (kind >= ${MINE}) { kind -= ${MINE}; if (whole < 0) return false; } else if (whole >= 0) { if (kind == SN_ROOF || kind == SN_DOOR) return false; whole = -1; } /* a home that stands whole wears its own */\n` : ''}  float strong = kind == SN_ROOF ? max(uSignShow.x * smoothstep(0., 45., uSignAsk.x - distance(p, uSignAsk.yz) / uHomeK), uSignMark.w * step(distance(p, uSignMark.xy), uSignMark.z)) : kind == SN_ROAD ? uSignShow.y : uSignShow.z; if (strong < .004) return false;
  // Whom it serves: the way that is up in his picture, seen from the front of the house, lies in its arc. When he turns, one goes while the next one comes, and then it stands.
  float from = float(aSign1.y & 63u), wide = mod(float(aSign1.y >> 6 & 63u) - from, ${WAYS}.);
  if (wide > 0.) { vec2 in_ = 1. - step(wide, mod((uSignSide.xy - float(aSign0.y & 65535u) / 65536.) * ${WAYS}. - from, ${WAYS}.)); strong *= mix(in_.x, in_.y, uSignSide.z); if (strong < .004) return false; }
  float y = wfHeight(p, flat_); if (y < -9e3) return false;${FINISH_DOORSTEP_ON ? ' if (whole >= 0) y = uHomeOut[whole].w;' : ''}
  float e = float(aSign1.x >> 21 & 63u) * uHomeK, climb = float(aSign1.x >> 27) * .1;
  if (climb > 0.) { float up = max(max(wfHeight(p + f * e, flat_), wfHeight(p - f * e, flat_)), max(wfHeight(p + f.yx * vec2(e, -e), flat_), wfHeight(p - f.yx * vec2(e, -e), flat_))); y = mix(y, max(y, min(up, y + climb)), .8); }
  float x = (float(aSign1.x >> 10 & 2047u) - 1024.) * .02, a = 0.; for (int i = 0; i <= n; i++) { a = texelFetch(uSignWide, ivec2(snCode(i), 0), 0).r; if (i < n) x += (a + .035) * S; }
  vec2 c = q.yz; float w = ${CELL.w} * S, h = ${CELL.h} * S; x += a * S * .5 + (c.x - .5) * w; float v = (c.y - .5) * h + (.5 * ${CELL.h} - ${CELL.foot} - .5) * S; // the middle of a capital is the middle of the line
  float yaw = float(aSign1.x & 1023u) * ${((2 * Math.PI) / 1024).toExponential(8)}, tilt = float(aSign0.w >> 24) * ${(Math.PI / 2 / 255).toExponential(8)}, si = sin(yaw), co = cos(yaw), ct = cos(tilt), st = sin(tilt); vec3 right = vec3(co, 0., -si), up_ = vec3(-si * ct, st, -co * ct), out_ = vec3(si * st, ct, co * st);
  if (turn_ > 0) { vec3 was = right; right = turn_ == 1 ? up_ : turn_ == 2 ? -right : -up_; up_ = turn_ == 1 ? -was : turn_ == 2 ? -up_ : was; }
  float lift = kind == SN_ROOF ? .035 : kind == SN_ROAD ? .05 : kind == SN_DOOR ? .012 : .004;
  vec3 at = vec3((float(aSign0.z & 65535u) - 32768.) * .005, float(aSign0.w & 16383u) * .01, (float(aSign0.z >> 16) - 32768.) * .005) + right * x + up_ * v + out_ * lift;
  hP = vec3((at.x * f.y + at.z * f.x) * uHomeK, at.y, (-at.x * f.x + at.z * f.y) * uHomeK); hN = normalize(vec3((out_.x * f.y + out_.z * f.x) / uHomeK, out_.y, (-out_.x * f.x + out_.z * f.y) / uHomeK));
  if (kind == SN_ROAD) y = wfHeight(p + hP.xz, flat_)${FOOT_GROUND_ON ? ` - wfRaise(flat_) * ${ROAD.toFixed(4)}` : ''};
  float bend = distance(p, uBendCenter); hmRoot = vec3(p.x, y, p.y);
  vec3 eye = vec3((uHomeEye.x - p.x) / uHomeK, uHomeEye.y - y + bend * bend * uBendK, (uHomeEye.z - p.y) / uHomeK); hmDist = length(eye);
  // A line that would be smaller than one can read is not there: by the pixels a capital is high, and by those it is wide where one looks along the line.
  if (above_) { vec3 e_ = eye / hmDist, to_ = vec3(e_.x * f.y - e_.z * f.x, e_.y, e_.x * f.x + e_.z * f.y); float high = dot(up_, to_), long_ = dot(right, to_); strong *= smoothstep(6., 8.5, uSignAsk.w * S / hmDist * sqrt(max(0., min(1. - high * high, 1.6 * (1. - long_ * long_))))); } else strong *= 1. - smoothstep(70., 95., hmDist);
  if (strong < .004) return false;
  vec2 cell_ = vec2(float(code % ${CELL.cols}), float(code / ${CELL.cols})); snAt = vec4((cell_ + vec2(c.x, 1. - c.y)) / vec2(${CELL.cols}., ${CELL.rows}.), (c.x - .5) * ${(2 * CELL.w).toFixed(4)} / (a + .035), float(kind + (turn_ & 1) * 8)); snMore = vec4(strong, S, ink, fract(sin(dot(vec2(float(aSign0.x & 65535u), float(aSign0.x >> 16)), vec2(12.9898, 78.233) / 6e4)) * 43758.5453));
  snTo = vec2(smoothstep(.93, .99, dot(normalize(-eye), uSignLamp.xyz)), smoothstep(620., 380., hmDist)); return true; // in the beam of the lamp, and within its reach
}
void hmPass() { vSnAt = snAt; vSnMore = snMore; vSnTo = snTo; }`;

const FRAGMENT = /* glsl */ `
${NAMES}
#include <fly_image>
varying vec4 vSnAt, vSnMore; varying vec2 vSnTo;
uniform sampler2D uLetters; uniform vec4 uHomeNight, uSignLamp; uniform float uSignSnow;
float hSeed = 0., hRough = .85, hGlass = 0.; vec3 hLamp = vec3(0.); vec2 hN;
${TOOLS}
/** How much ink lies at a place of the sheet, over a sample not quite as wide as the pixel and out of a finer sheet than it asks for: softer, and the mouth of a small 6 closes and an 8 is read. bold: how much broader than on the sheet a stroke is. */
float snInk(vec2 at, float soft, float bold) { return smoothstep(.5 - soft, .5 + soft, textureGrad(uLetters, at, .5 * dFdx(vSnAt.xy), .5 * dFdy(vSnAt.xy)).r + bold); }
/** What a line is laid in: so much paler than what it lies on as it takes to be read, dark on what is pale itself. */
float snTone(float under) { return under < .30 ? min(.60, .14 + 1.8 * under) : under * .2; }
/** On a street: white road paint, dark on concrete. */
float snPaint(float under) { return under < .21 ? .44 : under * .20; }
vec3 hSurface() {
  int kind = int(vSnAt.w + .5); bool across = kind > 7; if (across) kind -= 8; float here = vSnMore.x, S = vSnMore.y, under = vSnMore.z, ink = floor(under + .5), cover; vec2 at = vSnAt.xy, w = max(vec2(length(dFdx(at)), length(dFdy(at))) * vec2(${CELL.cols}. * ${CELL.w}, ${CELL.rows}. * ${CELL.h}), 1e-5); float px = max(w.x, w.y), soft = clamp(px * 1.6, .02, .30); vec3 col;
  if (kind == SN_ROOF || kind == SN_ROAD) {
    // Laid tab by tab, as one lays a year into a roof of slate: near by one sees the pieces, and they turn pale one after another.
    bool roof = kind == SN_ROOF; vec2 grid = vec2(${CELL.cols}. * ${CELL.w}, ${CELL.rows}. * ${CELL.h}) * S / (!roof ? vec2(.05) : across ? vec2(.145, .165) : vec2(.165, .145)), q = at * grid; if (across) q = q.yx; // rows of shingles run along the gutter
    vec2 id = floor(q); float row = id.y; q.x += .5 * mod(row, 2.); id = floor(q); vec2 mid = vec2(id.x + .5 - .5 * mod(row, 2.), id.y + .5); if (across) mid = mid.yx; mid /= grid;
    float fine = roof ? 1. - smoothstep(.030, .075, px * S) : 0., die = hh(id + vSnMore.w * 91.), come = smoothstep(die * .55, die * .55 + .45, here), edge = mix(textureGrad(uLetters, at, dFdx(at), dFdy(at)).r, texture2D(uLetters, mid).r, fine) + .02;
    float face = mix(snInk(at, soft, roof ? -.06 : .02), step(.5, edge), fine), bed = roof && abs(vSnAt.z) < 1. ? smoothstep(.16, .16 + max(soft, .06), edge) * mix(.28, .62, smoothstep(.06, .18, under)) : 0.; // the shingles round a figure are a shade darker, as one frames a year laid in slate, most on a pale roof: none swallows it
    float close_ = 1. - smoothstep(.04, .14, px * S), worn = roof ? mix(1., .84 + .30 * hh(id + 7.), close_) : 1., tone = mix(roof ? snTone(under) : snPaint(under), .046, uSignSnow); bool pale = tone > under;
    if (!roof) { // paint on a street: grain by grain the stone looks through, most where the wheels run, along the street and so along the line
      float beside = abs(((.5 - fract(at.y * ${CELL.rows}.)) * ${CELL.h} + ${(0.5 * CELL.h - CELL.foot - 0.5).toFixed(4)}) * S), track = exp(-pow((beside - .8) / .32, 2.)) * (.25 + .5 * hn(at * grid * .016 + vSnMore.w * 60.));
      tone = mix(tone, under, min(.85, track + mix(.08, .7 * smoothstep(.40, .86, hn(at * grid * .05 + vSnMore.w * 60.) * .55 + hh(floor(at * grid * .8)) * .45), close_)));
    }
    bed *= (1. - uSignSnow) * (1. - face); cover = max(face + bed, 1e-3); // the figure lies on its frame and both on the roof: small ones stay as pale as large ones
    col = ((pale ? under * .5 : under * 1.25) * vec3(1.02, 1., .97) * bed + tone * vec3(1.02, .99, .92) * face) / cover * worn; hRough = .8;
    // By night they are what the moon makes of them, and where the lamp points they send a part of it back: never as bright as a window.
    hLamp += tone * vec3(1.02, .99, .92) * uSignLamp.w * uHomeNight.x * vSnTo.x * vSnTo.y * .10 * face / cover * step(under, tone); cover *= come;
  } else if (kind == SN_DOOR) { // figures of metal a hand's breadth high, a finger before the wall: a bright edge, a soft shade beside them
    float d = textureGrad(uLetters, at, dFdx(at), dFdy(at)).r; vec2 e = vec2(1. / ${CELL.cols * 48}., 1. / ${CELL.rows * 64}.), g = vec2(texture2D(uLetters, at + vec2(e.x, 0.)).r - texture2D(uLetters, at - vec2(e.x, 0.)).r, texture2D(uLetters, at - vec2(0., e.y)).r - texture2D(uLetters, at + vec2(0., e.y)).r);
    float face = snInk(at, soft, .02), edge = face * (1. - smoothstep(.56, .74, d)) * (1. - smoothstep(.02, .06, px)); vec2 shade = vec2(.9, -1.3) * e * 2.2; float fall = snInk(at - vec2(shade.x, -shade.y), .22, .02) * .55;
    col = ink < .5 ? vec3(.030, .030, .032) : ink < 1.5 ? vec3(.46, .45, .43) : vec3(.30, .20, .085); col *= 1. + 1.9 * edge * clamp(dot(normalize(g + 1e-5), vec2(-.5, .86)), -.6, 1.);
    hRough = ink < .5 ? .5 : .32; cover = max(face, fall); if (face < .5) { col = vec3(.02); hRough = 1.; cover = fall; } cover *= here; hLamp += col * uHomeNight.x * .8;
  } else { cover = snInk(at, soft, .02) * here; col = vec3(.62, .61, .58); hRough = .5; hLamp += col * uSignLamp.w * uHomeNight.x * vSnTo.x * .9; }
  if (cover < flyDither()) { discard; } if (cover < .98) flyHashed();
  return col;
}`;
export const SIGNS = { key: 'numbers-3', vertex: VERTEX, call: 'snVertex(position)', fragment: FRAGMENT, noise: '99.', own: '0.' }; // 99: no snow lies on a letter

/** What the drawing needs besides the uniforms of the homes (homes/house-material.js). */
export const signUniforms = () => ({ uSignWide: { value: wideTexture() }, uSignAsk: { value: new Vector4(0, 0, 0, 1000) }, uSignShow: { value: new Vector4() }, uSignMark: { value: new Vector4() }, uSignLamp: { value: new Vector4() }, uSignSide: { value: new Vector3(0.5, 0.5, 1) }, uSignSnow: { value: 0 } });

/** Nine letters, four corners each. */
export function buildSign() {
  const pos = [], idx = []; for (let n = 0; n < LETTERS; n++) { const o = pos.length / 3; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) pos.push(n, a, b); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(new BufferAttribute(new Uint16Array(idx), 1)); return g;
}
/** The widths of the letters, for the vertex shader. */
function wideTexture() { const t = new DataTexture(Float32Array.from({ length: 256 }, (_, i) => ADVANCE[i] ?? 0), 256, 1, RedFormat, FloatType); t.minFilter = t.magFilter = NearestFilter; t.needsUpdate = true; return t; }
