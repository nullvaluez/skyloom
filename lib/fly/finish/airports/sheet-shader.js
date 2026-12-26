import { CustomBlending, DoubleSide, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, SrcAlphaFactor, ZeroFactor } from 'three';
import { FINISH_AIRPORTS_CFG } from '../../finish-line.js';
import '../image/api.js';
import { WET_STREETS_ON } from '../light/gate.js';
import { wetFlag } from '../light/wet-flag.js';
import { applyBend } from '../../toy-world/world-bend.js';

/**
 * The ground inside the fence (field.js: sheet, edge, tone, runways): paving, shoulders, the mown strip and every
 * marking of the runways, worked out per pixel, so it is as sharp at 2 m as at 10 km. Blended onto the graded terrain,
 * whose depth stays; the scene's alpha (share of indirect light) stays the terrain's too.
 */
export const RUNWAYS = 10;
export const SHEET_GLSL = /* glsl */ `
#include <fly_image>
precision highp sampler2DArray;
uniform sampler2D uEdge, uTone, uGround, uGlyphs;
uniform sampler2DArray uKit;
uniform vec4 uBox;   // x0, z0, 1 / width, 1 / depth of the edge map
uniform vec4 uBox2;  // the same for the tone and ground pictures: 1 / width, 1 / depth, twice
uniform vec4 uRwA[${RUNWAYS}], uRwB[${RUNWAYS}], uRwC[${RUNWAYS}], uRwD[${RUNWAYS}];
uniform vec4 uField; // runways, shoulder m, faa, half a taxiway
uniform float uShow; uniform vec3 uFlood; // colour of the masts' light
uniform vec4 uWeather; // wet, snow, night light, grass is green
varying vec3 vAt;    // field metres, height over the eye's foot
vec2 gDx, gDy; // how far a pixel reaches over the ground, taken once: branches below may not differentiate
float gRough = .9, gWetPaint = 0., gPaved = 0.; vec2 gSlope = vec2(0.); vec3 gLit = vec3(0.);
float box1(float v, float half_, float w) { return clamp((clamp(v + half_, -w * .5, w * .5) - clamp(v - half_, -w * .5, w * .5)) / w, 0., 1.); } // share of a pixel w wide that lies within +-half
float over(float a, float b, float v, float w) { return box1(v - (a + b) * .5, (b - a) * .5, w); }
float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec4 kit(int layer, vec2 uv, vec2 gx, vec2 gy) { return textureGrad(uKit, vec3(uv, float(layer)), gx, gy); }
vec4 kit(int layer, vec2 p, float size) { return kit(layer, p / size, gDx / size, gDy / size); }
vec2 turned(vec2 v, vec2 along) { return vec2(dot(v, vec2(-along.y, along.x)), dot(v, along)); }
// A numeral or letter, 1 inside: cell g of the atlas, q in 0..1 over its box, up is +y.
float glyph(float g, vec2 q, float w) {
  if (g < 0. || q.x < -.1 || q.x > 1.1 || q.y < -.1 || q.y > 1.1) return 0.;
  vec2 at = (vec2(mod(g, 8.), floor(g / 8.)) + mix(vec2(.125, .0625), vec2(.875, .9375), clamp(q, -.1, 1.1))) / vec2(8., 2.);
  float d = (textureLod(uGlyphs, at, 0.).r - .5) * 8.; // tenths of a stroke, about metres here
  return clamp(d / max(w, .02) + .5, 0., 1.);
}
struct Ground { vec3 c; float a; };

void paving(vec2 p, float concrete, float wear, vec2 along, float seed, float vary, out vec3 c) {
  // along: the direction lanes and slabs follow.
  vec2 q = turned(p, along), gx = turned(gDx, along), gy = turned(gDy, along);
  vec4 big = kit(2, q / 64., gx / 64., gy / 64.), wide = kit(2, q.yx / 211. + .37, gx.yx / 211., gy.yx / 211.);
  vec4 fineA = kit(0, q / 4., gx / 4., gy / 4.), fineC = kit(1, q / 4., gx / 4., gy / 4.);
  vec4 fine = mix(fineA, fineC, concrete);
  float px = max(length(abs(gx) + abs(gy)), .004);
  float tar = (1. - smoothstep(0., px + .012, big.r - .022)) * .05 / (px + .05), patchy = (big.g - .5) * 2.;
  // Slabs, poured in long lanes: a lane differs a little from the next, a slab hardly, one in forty is new. Between them a sealed joint, dark, with years of dirt beside it.
  vec2 slab = q / 7.6, cell = floor(slab), f = (fract(slab) - .5) * 7.6, w = max(abs(gx) + abs(gy), vec2(.004)), wob = vec2(big.b - .5, wide.b - .5) * .10;
  vec2 to = 3.8 - abs(f + wob); float shade = (hash1(vec2(cell.x, floor(cell.y / 7.)) + seed) - .5) * .13 + (hash1(cell + seed) - .5) * .055 + .15 * step(.976, hash1(cell.yx + seed * 3.));
  float joint = max(box1(to.x, .017, w.x), box1(to.y, .017, w.y)), soot = (exp(-to.x / .20) + exp(-to.y / .20)) * .5 * smoothstep(.9, .1, px);
  float crack = step(.80, hash1(cell * 1.7 + seed)) * (1. - smoothstep(0., px + .010, abs(f.x * .8 + f.y * (hash1(cell) - .5) * 2.4 + (big.b - .5) * 3.2 + (fine.b - .5) * .5) - .012)) * .010 / (px * .4 + .010);
  vec3 asphalt = vec3(.128, .127, .125) * (1. + .34 * (big.b - .5) + .5 * (wide.b - .5)) * (1. + .30 * patchy);
  vec3 stone = vec3(.300, .290, .268) * (1. + shade + .24 * (big.b - .5) + .30 * (wide.b - .5)) * (1. - .20 * soot);
  c = mix(asphalt, stone, concrete) * (fine.b * 2.);
  c *= exp2(vary * mix(.7, 1., concrete));
  c = mix(c, vec3(.028, .028, .030), max(tar * (1. - concrete) * .85, max(joint * .82, crack * .7) * concrete));
  // What drips and what tyres carry: spots that run into one another where aircraft stand, a few everywhere.
  vec4 drop = kit(2, q.yx / 19. + .21, gx.yx / 19., gy.yx / 19.); float spill = smoothstep(.60, .92, wear * .62 + .62 * (big.b - .5) + .75 * (drop.b - .5) + .30 * big.a);
  c = mix(c, c * vec3(.42, .39, .35), spill * .8); c *= 1. - .30 * big.a * (.3 + .7 * wear); c *= mix(1., .86, wear);
  gSlope = (fine.rg * 2. - 1.) * mix(.55, .32, concrete) * exp(-px * 26.);
  gRough = mix(mix(.95, .90, concrete), .72, max(tar * (1. - concrete), big.a * .4));
}
// The runways' own ground and paint. s from this end's pavement edge, c across, to the right; L, H: length, half width.
void runway(int i, vec2 p, inout vec3 c, inout float a) {
  vec4 A = uRwA[i], B = uRwB[i], C = uRwC[i], D = uRwD[i];
  vec2 d = p - A.xy; float s = dot(d, A.zw), x = dot(d, vec2(-A.w, A.z)), L = B.x, H = B.y;
  if (s < -C.x - 2. || s > L + C.y + 2. || abs(x) > H + 2.) return;
  bool pad = s < 0. || s > L;
  vec2 ax = turned(gDx, A.zw), ay = turned(gDy, A.zw), w = max(vec2(length(vec2(ax.y, ay.y)), length(vec2(ax.x, ay.x))), vec2(.004));
  float on = box1(x, H, w.y) * over(-C.x, L + C.y, s, w.x);
  vec3 g; float concrete = pad ? 0. : C.z;
  if (C.w > .5) { // a grass strip
    c = mix(c, c * vec3(1.06, 1.08, .98) * (.92 + .16 * step(.5, fract(x / 9.))), on); return;
  }
  paving(p, concrete, 0., A.zw, float(i) * 7.1, 0., g);
  // Grooves across the runway: lines within a few metres, a darker sheen beyond.
  float groove = pad || H < 20. ? 0. : 1.; vec2 rq = vec2(x, s);
  g *= 1. - groove * (.05 + .30 * box1(fract(s / .038) - .5, .08, max(w.x / .038, .02)) * smoothstep(.03, .004, w.x));
  // Rubber: where tyres first turn, 250 to 550 m past each threshold, in two tracks, fading to 1,000 m.
  float rub = 0.;
  if (!pad && H > 12.) for (int e = 0; e < 2; e++) {
    float t = e == 0 ? s - B.z : L - s - B.w, busy = H > 20. ? 1. : .55;
    float fall = smoothstep(60., 330., t) * (1. - smoothstep(520., 1150., t)) * busy;
    rub = max(rub, fall);
  }
  vec2 k1 = 1. / vec2(16., 128.), k2 = 1. / vec2(11., 77.);
  vec4 r = kit(4, rq * k1, ax * k1, ay * k1), r2 = kit(4, rq * k2 + vec2(.41, .2), ax * k2, ay * k2);
  float track = exp(-pow((abs(x) - 4.6) / 3.1, 2.)) + .55 * exp(-pow(x / 9., 2.)) + .16 * exp(-pow(x / 17., 2.));
  float marks = clamp(rub * track * (.45 + 1.25 * r.r * .6 + .55 * r2.r), 0., 1.) + .22 * track * (.4 + r2.b) * (pad ? 0. : 1.);
  g = mix(g, vec3(.047, .046, .046), clamp(marks, 0., .93));
  gRough = mix(gRough, .86, clamp(marks, 0., 1.));
  // ---- paint ----
  float white = 0., yellow = 0.;
  float worn = .80 + .28 * (kit(2, rq / 23., ax / 23., ay / 23.).b - .2), chips = smoothstep(.16, .5, kit(0, rq / 4., ax / 4., ay / 4.).a + .25), wm = max(w.x, w.y);
  if (H > 7.) {
    bool wide = H > 21., mid = H > 12.;
    for (int e = 0; e < 2; e++) {
      float past = e == 0 ? s : L - s, u = e == 0 ? x : -x, t = past - (e == 0 ? B.z : B.w), disp = e == 0 ? B.z : B.w, au = abs(u);
      if (t > L * .5 + 200.) continue;
      // Threshold: bars 45 m long, a pair of groups either side of the middle.
      float bars = H > 28. ? 16. : H > 21. ? 12. : H > 14. ? 8. : 6., pitch = 3.5, first = .9;
      if (mid && t > 5. && t < 53.) { float k = (au - first) / pitch; if (k > 0. && k < bars * .5) white = max(white, over(6., 51.7, t, w.x) * box1((fract(k) - .25) * pitch, .875, w.y)); }
      // The number, 18 m high, its letter below it.
      float base = mid ? 63.7 : 8., tall = mid ? 18.3 : 9., one = tall / 3., gap = tall * .27;
      vec3 id = e == 0 ? floor(mod(D.x / vec3(1., 32., 1024.), 32.)) - 1. : floor(mod(D.y / vec3(1., 32., 1024.), 32.)) - 1.;
      if (id.z >= 0.) { white = max(white, glyph(id.z, vec2(u / one + .5, (t - base) / tall), wm)); base += tall * 1.5; }
      if (t > base - 2. && t < base + tall + 2.) {
        if (id.x >= 0.) { white = max(white, glyph(id.x, vec2((u + gap * .5) / one + 1., (t - base) / tall), wm)); white = max(white, glyph(id.y, vec2((u - gap * .5) / one, (t - base) / tall), wm)); }
        else white = max(white, glyph(id.y, vec2(u / one + .5, (t - base) / tall), wm));
      }
      // Touchdown zone and aiming point.
      if (wide && L > 1500.) {
        white = max(white, over(311., 357., t, w.x) * over(H > 28. ? 10.5 : 9., H > 28. ? 20.5 : 18., au, w.y));
        for (int k = 0; k < 6; k++) { float at = 152.4 * float(k + 1); if (k == 1) continue; float n = k == 0 ? 3. : k < 4 ? 2. : 1., q = (au - 10.) / 3.3; if (q > 0. && q < n && at < L * .5 - 270.) white = max(white, over(at, at + 22.9, t, w.x) * box1((fract(q) - .28) * 3.3, .9, w.y)); }
      } else if (mid && L > 1200.) white = max(white, over(300., 330., t, w.x) * over(H * .3, H * .3 + 5., au, w.y));
      if (disp > 30.) { // the paving before a displaced threshold: a bar, arrow heads at it, arrows up to it
        white = max(white, over(-3., 0., t, w.x) * box1(u, H, w.y));
        float m = mod(-t, 61.), shaft = box1(u, .45, w.y) * over(2., 26., m, w.x), head = -t > 20. ? box1(au - (m - 0.) * .30, .45, w.y) * over(0., 14., m, w.x) : 0.;
        if (t < -14. && past > 8.) white = max(white, max(shaft, head));
        if (t < -3. && t > -17.) { float k = abs(mod(u + 500., H * .5) - H * .25); white = max(white, box1(k - (-t - 3.) * .30, .45, w.y)); }
      }
      float past0 = -past; // blast pad: yellow chevrons that point at the runway
      if (past0 > 0. && (e == 0 ? C.x : C.y) > 20.) yellow = max(yellow, box1(mod(past0 - au + 300., 30.5) - 1., .46, max(w.x, w.y)));
    }
    if (!pad) {
      float lo = B.z + (mid ? 86. + 0. : 22.) + 27., hi = L - B.w - (mid ? 86. : 22.) - 27.;
      if (s > lo - 30. && s < hi + 30.) { float n = max(1., floor((hi - lo - 36.6) / 61.)), pitch = (hi - lo - 36.6) / n, m = mod(s - lo, pitch); white = max(white, over(0., 36.6, m, w.x) * box1(x, mid ? .46 : .23, w.y) * step(lo, s) * step(s, hi)); }
      if (wide) white = max(white, box1(abs(x) - H + 1.5, .46, w.y) * over(0., L, s, w.x));
    }
  }
  float under = clamp(marks, 0., 1.);
  g = mix(g, vec3(.60, .60, .57) * worn, white * chips * (1. - .80 * under));
  g = mix(g, vec3(.62, .36, .035) * worn, yellow * chips * .9);
  gWetPaint = max(white, yellow) * chips;
  gRough = mix(gRough, .78, gWetPaint);
  c = mix(c, g, on); a = max(a, on); gPaved = max(gPaved, on);
}

Ground ground(vec2 p) {
  Ground o; vec2 uv = (p - uBox.xy) * uBox.zw, uv2 = (p - uBox.xy) * uBox2.xy;
  float d = texture2D(uEdge, uv).r, wd = max(fwidth(d), .02), sh = uField.y;
  vec4 t = texture2D(uTone, uv2); vec4 soil = texture2D(uGround, (p - uBox.xy) * uBox2.zw); vec3 land = soil.rgb * soil.rgb;
  // The mown strip: the place's own colour, a little greener, in the mower's stripes; long grass and soil at the paving's rim.
  vec4 turf = kit(3, p, 4.), field = kit(2, p, 90.);
  float px = max(length(abs(gDx) + abs(gDy)), .004), stripe = (step(.5, fract(d / 11.)) - .5) * smoothstep(6., 1., px);
  vec3 grass = mix(vec3(dot(land, vec3(.3, .6, .1))), land, .78) * mix(vec3(.88), vec3(.70, .86, .62), uWeather.w) * (1. + .16 * stripe + .34 * (field.b - .5)) * mix(1., .35 + turf.b * 1.3, exp(-px * 9.));
  float rim = d - sh + (field.b - .5) * 1.4 + (turf.a - .4) * .5;
  o.c = mix(grass, grass * vec3(.86, .82, .74), smoothstep(2.4, .2, rim) * .6);
  o.a = .92 * (1. - smoothstep(24., 54., d + 16. * (field.b - .5)));
  gSlope = (turf.rg * 2. - 1.) * .5 * exp(-px * 20.); gRough = .97;
  // Paving, then its shoulder, darker and older.
  float edgeOf = 1. - smoothstep(-wd * .5, wd * .5, sh > 0. ? rim : d + (field.b - .5) * .5);
  if (edgeOf > .001) {
    vec2 slope = gSlope; float rough = gRough, turn = floor(texelFetch(uTone, ivec2(uv2 * vec2(textureSize(uTone, 0))), 0).a * 255. + .5); vec3 c;
    vec2 along = turn > 0. ? vec2(cos((turn - 1.) / 253. * 1.5707963), sin((turn - 1.) / 253. * 1.5707963)) : uRwA[0].zw;
    float inside_ = 1. - smoothstep(-wd * .5, wd * .5, d);
    float stone = clamp((t.g - .5) / max(fwidth(t.g), .02) + .5, 0., 1.); // concrete meets asphalt in a clean line, along the outline of the one or the other
    paving(p, stone * inside_, t.b * inside_, along, 3.7, (soil.a * 255. - 128.) / 128., c);
    c *= mix(.72, 1., inside_);
    c = mix(c, c * .55 + land * .12, smoothstep(sh - 2.2, sh, d) * step(.5, sh) * .7);
    if (sh > 0.) { float line = max(box1(d + .22, .075, wd), box1(d + .52, .075, wd)); c = mix(c, vec3(.62, .36, .035), line * .8); } // the double line along a taxiway's edge
    o.c = mix(o.c, c, edgeOf); o.a = mix(o.a, 1., edgeOf);
    gSlope = mix(slope, gSlope, edgeOf); gRough = mix(rough, gRough, edgeOf); gPaved = edgeOf;
  }
  gLit = uFlood * t.r * t.r * uWeather.z * 1.2;
  return o;
}
`;

/** What is left of the wet for a material of ours: LIGHT's mirror takes it over where it is on, from the ground up to two kilometres. */
export const OWN_WET = WET_STREETS_ON ? 'max(0., uWeather.x - flyF.wet.y)' : 'uWeather.x';

/**
 * Grass and old paving are no mirror, however flat one looks along them: with the standard's full glance a runway into a low sun lay in one
 * cream, seven times as bright as the grass itself (nature/ground-materials.js has the same line for the land). What is wet keeps its glance.
 */
const GLANCE = FINISH_AIRPORTS_CFG.glance;
export const dullGlance = (text, paved = '1.') => (GLANCE
  ? text.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nmaterial.specularF90 = mix(material.specularF90, mix(${GLANCE.turf.toFixed(3)}, ${GLANCE.paved.toFixed(3)}, ${paved}), smoothstep(.55, .85, material.roughness));`)
  : text);

/** In the wet the paving says so in the scene's alpha (light/wet-flag.js), which the blended sheet cannot write itself: its shape once more, and nothing but that. */
export const createPavedTag = (uniforms) => new ShaderMaterial({
  name: 'airport-paved', uniforms, side: DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: ZeroFactor,
  vertexShader: /* glsl */ `
uniform vec2 uPull, uBendCenter; uniform float uBendK; varying vec2 vAt;
void main() { vAt = position.xz; vec4 w = modelMatrix * vec4(position, 1.); float far = distance(w.xz, uBendCenter); w.y -= far * far * uBendK; gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z += uPull.x * gl_Position.z + uPull.y * gl_Position.w; }`,
  fragmentShader: /* glsl */ `
#include <fly_image>
uniform sampler2D uEdge; uniform vec4 uBox, uField; varying vec2 vAt;
void main() {
  if (texture2D(uEdge, (vAt - uBox.xy) * uBox.zw).r > uField.y) discard;
#ifdef FLY_IMAGE
  float sky = dot(flyF.amb[0].rgb, vec3(.2126, .7152, .0722)), sun = dot(flyF.sunE.rgb, vec3(.2126, .7152, .0722)) * max(flyF.sunDir.y, 0.);
  gl_FragColor = vec4(0., 0., 0., sky / max(sky + sun, 1e-5));
#endif
  ${wetFlag('true')}
}`,
});

export function createSheetMaterial(uniforms) {
  const m = new MeshStandardMaterial({ color: '#fff', roughness: 0.9, metalness: 0, side: DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
  applyBend(m);
  const bend = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    bend(s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uPull; varying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\ngl_Position.z += uPull.x * gl_Position.z + uPull.y * gl_Position.w;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SHEET_GLSL}`)
      .replace('#include <map_fragment>', /* glsl */ `
{ gDx = dFdx(vAt.xz); gDy = dFdy(vAt.xz);
  Ground g = ground(vAt.xz);
  for (int i = 0; i < int(uField.x + .5); i++) runway(i, vAt.xz, g.c, g.a);
  // Rain darkens the grass; what is paved shines, unless LIGHT's mirror (light/wet.js) sees to that.
  float wet = ${OWN_WET}, on = wet * gPaved, pool = smoothstep(.62, .80, kit(2, vAt.xz, 41.).b + .22 * wet) * on;
  g.c *= mix(1., mix(.56, .42, pool), on) * mix(1., .78, uWeather.x * (1. - gPaved)); gRough = mix(gRough, mix(.34, .06, pool), on); gSlope *= 1. - pool;
  if (g.a < .004) discard;
  diffuseColor = vec4(g.c, g.a * uShow); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, .05, 1.);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix) * vec3(-gSlope.x, 0., -gSlope.y));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * gLit;');
    s.fragmentShader = dullGlance(s.fragmentShader, 'gPaved');
  };
  m.customProgramCacheKey = () => `finish-airport-sheet-3|${key}`;
  return m;
}
