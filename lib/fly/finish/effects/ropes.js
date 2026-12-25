import { CustomBlending, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, Vector3 } from 'three';
import { bindOverlayGate, OVERLAY_GATE_GLSL } from '../../overlay-gate.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { makeNoise } from './noise.js';

/**
 * Everything an aircraft leaves behind in the air: vortex threads, ice trails, soot, the smoke of a show. Two draws of one program, and a
 * third one while there are threads.
 *
 * A trail is a ring of points. A point is written once, when the aircraft is there: place, moment, direction,
 * strength, wind. The vertex shader ages it. An instance is the piece between a point and the next one in the
 * buffer, so a new point costs 56 bytes and no index. The last piece of every trail, from its newest point to the
 * aircraft, changes with every frame and lies in a small buffer of its own, so that the large one stays on the card
 * untouched for most of the time. It knows how fast its end moves: a jet a long way off is looked after four times a
 * second, and its trail still grows with every frame.
 *
 * The clock is the flight's, or the traffic's. It stands in a pause and runs back in a rewind. A piece ends where the
 * aircraft was at the moment shown, and whatever came later is not there yet.
 */
const LANES = 14; // place, birth | direction, strength | metres along, kind + seed, life, span + engines | wind
const ENDS = 1e9; // in place of a birth: this is no point but the speed of the end of the trail
/** Ice keeps its first two minutes in one ring with close points, and what is older in one with far points. */
export const KIND = { thread: 0, ice: 1, old: 2, soot: 3, show: 4 };
export const TRAFFIC = 8; // added to a kind that goes by the clock of the traffic
export const FRESH = 120; // s

const vertexShader = /* glsl */ `
#include <common>
precision highp sampler3D;
uniform sampler3D uNoise;
attribute vec4 aP0, aT0, aI0, aP1, aT1, aI1;
attribute vec2 aW0;
uniform float uTime, uWall, uPx;
uniform ivec2 uHide; // points of the other set: the live threads while a film runs, the film's otherwise
uniform vec3 uHighDir, uHighLight, uHighMoon; // sun above the air, moon, for what flies high
uniform vec2 uBendCenter; uniform float uBendK, uEyeY, uRefGroundY;
uniform vec2 uAirAgl; uniform float uAirCapFrac; uniform vec2 uAirLiftRange; uniform float uAirCapFar;
varying vec4 vAt;   // across -1..1, metres along, radius m, seed
varying vec4 vForm; // optical depth in the middle, share of its life it has lived, share of the width that is real, puffs
varying vec3 vWorld;
flat varying int vKind;
flat varying vec3 vSide, vEyeward;
varying vec3 vSun, vAir; // the sun up there; what the air between lets through
varying float vFine; // log2 of the metres a pixel covers along the trail

// The sun as a trail at p sees it: it lies on the horizon of 11 km, not of the street, and its light has come through
// all the air on the way. White at noon, gold, then red when the street has long been in the shade.
vec3 sunUpThere(vec3 p, float k0){
  float s = dot(normalize(vec3((p.x - cameraPosition.x) / k0, 6371e3, (p.z - cameraPosition.z) / k0)), uHighDir), h = max(p.y, 0.), H = 8000.; s += .0105 * smoothstep(.12, -.02, s); // air bends the last rays
  float low = s < 0. ? (6371e3 + h) * sqrt(max(0., 1. - s * s)) - 6371e3 : h, here = exp(-h / H) / (abs(s) + .028);
  float air = s < 0. ? 71.4 * exp(-max(low, 0.) / H) - here : here;
  return uHighLight * exp(-vec3(.038, .088, .215) * air) * smoothstep(-900., 1800., low) + uHighMoon;
}

void main(){
  bool head = aP1.w >= ${ENDS.toExponential(1)};
  int kind = int(aI0.y) & 7; float tube = position.z;
  float side = position.y, life = aI0.z, now = aI0.y >= ${TRAFFIC}. ? uWall : uTime, since = now - aP0.w, span = head ? since : aP1.w - aP0.w;
  gl_Position = vec4(2., 2., 2., 1.); // a whole piece at a time: one lost corner would drag a sliver across the picture
  int at = gl_InstanceID;
  if (span < 0. || since < 0. || life <= 0. || since - span > life || aT1.w < 0. || abs(aT0.w) + aT1.w < 1e-3 || (kind == 0 && tube > 0.) || (at >= uHide.x && at < uHide.y)) return;
  float from = 0., to = min(1., since / max(span, 1e-5)), join = (since - ${FRESH}.) / max(span, 1e-5);
  if (kind == 1) from = max(0., join); else if (kind == 2) to = min(to, join);
  if (to <= from) return;
  float h = mix(from, to, position.x), age = max(0., since - h * span), seed = fract(aI0.y), k0 = length(viewMatrix[1].xyz), h2 = h * h, h3 = h2 * h;
  vec3 a = aP0.xyz, b = head ? a + aP1.xyz * since : aP1.xyz; float seg = distance(a, b);
  vec3 c = a * (2. * h3 - 3. * h2 + 1.) + aT0.xyz * seg * (h3 - 2. * h2 + h) + b * (3. * h2 - 2. * h3) + aT1.xyz * seg * (h3 - h2);
  vec3 t = normalize(mix(aT0.xyz, aT1.xyz, h));
  float along = mix(aI0.x, head ? aI0.x + aI1.x * since : aI1.x, h), strength = mix(abs(aT0.w), aT1.w, h);
  c.xz += aW0 * age;
  vec3 across = normalize(vec3(-t.z, 0., t.x) + 1e-5), up = cross(across, t), metre = vec3(k0, 1., k0);
  float r, depth, held = age / life, puffs = 0., wide = 1.; // wide: ribbon over radius
  if (kind == 0) {
    // A thread: two fingers thick at the wing. It spreads, and the air sways it more and more.
    float w = along * .40 + seed * 40., sway = .85 * age / (1. + .35 * age), knot = sin(along * 1.37 + seed * 50.) * sin(along * .61);
    r = 3. * (.018 + .085 * sqrt(age) + .13 * age * age) * (.55 + .45 * strength) * (1. + .55 * knot * smoothstep(0., .06, age)); // three times the core: it has a sheath
    c += (across * (sin(w) + .55 * sin(w * 2.63 + 1.7)) + up * (cos(w * 1.13) + .55 * cos(w * 2.31))) * sway * metre;
    depth = strength * 2.3 * smoothstep(0., .022, age) * pow(.15 / max(r, .15), .6);
  } else if (kind < 3) {
    // Ice. Each side's exhaust is wound into the vortex of its wing. The pair sinks together, begins to waver at eight and
    // a half times its own width, touches, and falls apart into puffs. Everything goes by the time the pair needs to
    // sink its own width: half a minute behind an airliner, a few seconds behind a fighter.
    float full = floor(aI0.w), pair = .785 * full, tau = age / (3. + .30 * full), phase = along * .7306 / pair + seed * 40.;
    // The air is never the same for long: the waves come in patches, each with its own strength and length.
    vec4 patch_ = textureLod(uNoise, vec3(along / (pair * 95.), seed, .5), 0.);
    // A wave no wider than a pixel or two, or with too few corners for its length, would be a saw: there the trail is a clean line.
    float wavy = smoothstep(3.5, 10., pair * k0 * uPx / distance(c + vec3(modelMatrix[3].x, 0., modelMatrix[3].z), cameraPosition)) * smoothstep(4., 8., 51.6 * pair * k0 / max(seg * (to - from), 1.));
    float swing = wavy * .5 * pair * min(.95, .05 * exp(min(.95 * tau, 9.))) * smoothstep(.30, .72, patch_.b) * (1. - smoothstep(3.6, 5.4, tau)); phase += 9. * patch_.a;
    float apart = mix(.5 * full * fract(aI0.w), .5 * pair, smoothstep(.02, .35, tau)) * mix(1., .45, smoothstep(3., 7., tau)) - swing * cos(phase);
    r = pair * (.022 + .20 * sqrt(tau)) * mix(.80, 1.25, patch_.b) + mix(.08, .95, smoothstep(120., 520., life)) * max(0., age - 2. * (3. + .30 * full));
    c += (across * tube * apart - vec3(0., 1., 0.) * (pair * 4. * (1. - exp(-.25 * tau)) + swing * cos(phase) * .8)) * metre;
    puffs = .7 * wavy * smoothstep(1.8, 4.2, tau) * (1. - .8 * smoothstep(5., 14., tau)) * smoothstep(.35, .8, patch_.b) * cos(phase + 3.14159 + 2.4 * sin(phase * .37 + seed * 20.));
    depth = strength * 2.3 * smoothstep(1.1, 3.4, age * 240. / full) * sqrt(.065 * pair / r);
    // An old one is no even band: over some kilometres it swells, thins out, and opens.
    float worn = smoothstep(50., 260., age); vec4 far_ = textureLod(uNoise, vec3(along * .00011, seed * 3.7, .2 + age * .0004), 0.), mid = textureLod(uNoise, vec3(along * .00031 + .4, seed * 1.9, .7), 0.);
    r *= mix(1., (.42 + 1.05 * far_.b) * (.72 + .56 * mid.a), worn); depth *= mix(1., smoothstep(.20, .60, far_.a * .6 + mid.b * .5) * 1.25, worn);
    wide = 1.6;
  } else if (kind == 4) {
    // Show smoke, oil on a hot exhaust: a hard white rope at the nozzle that swells and curls within two seconds, lies
    // where it was drawn for a minute, sways, and goes thin.
    r = .16 + 1.25 * (1. - exp(-1.2 * age)) + .36 * sqrt(age) + .045 * age;
    float turn = along * .16 + seed * 40.;
    c += (across * (.32 * cos(turn) + .5 * sin(along * .043) * smoothstep(3., 25., age)) + up * (.32 * sin(turn) + .4 * cos(along * .031) * smoothstep(3., 25., age))) * r * smoothstep(.3, 3., age) * metre;
    depth = strength * 5. * smoothstep(0., .02, age) * pow(.6 / max(r, .6), .30) * (1. - smoothstep(.55, 1., held));
    wide = 1.5;
  } else {
    // Smoke of an old engine: thin, brown, gone within seconds.
    r = .35 + 1.1 * sqrt(age) + .25 * age; c += across * tube * .5 * floor(aI0.w) * fract(aI0.w) * metre;
    c += (across * sin(along * .11 + seed * 40.) + up * cos(along * .13)) * .35 * age * metre;
    float rest = max(0., 1. - held); // behind an aircraft held in one place its last piece grows far older than it lives: squared below zero it came back as a dark sheet across the sky
    depth = strength * 2.6 * smoothstep(.01, .10, age) * pow(.5 / r, .8) * rest * rest;
  }
  vec4 w = modelMatrix * vec4(c, 1.);
  float height = w.y;
  // Far off the world falls away under the horizon, and trails sit with the aircraft that made them.
  float far = distance(w.xz, uBendCenter), drop = far * far * uBendK;
  float airborne = smoothstep(uAirAgl.x, uAirAgl.y, w.y - uRefGroundY), cap = mix(uAirCapFrac, uAirCapFar, smoothstep(uAirLiftRange.x, uAirLiftRange.y, far));
  w.y -= mix(drop, min(drop, max(0., w.y - uEyeY) * cap), airborne);
  // The ribbon faces the eye in true proportions; the camera stretches heights by k0.
  vec3 view = (w.xyz - cameraPosition) * vec3(1., k0, 1.), along3 = normalize(t * vec3(1., k0, 1.)), s = cross(view, along3);
  float dist = length(view), metres = dist / k0, steep = length(s) / max(dist, .01); s = length(s) > 1e-4 ? normalize(s) : vec3(1., 0., 0.);
  if (kind == 1 || kind == 2) depth /= mix(.24, 1., smoothstep(0., .9, steep)); // seen along its length more ice stands in the way
  // What drifts past the lens does not hide the way.
  depth *= kind == 0 || kind == 3 ? smoothstep(1.5, 15., metres) : kind == 4 ? smoothstep(r + 4., 3. * r + 22., metres) : smoothstep(.6 * r + 3., 5. * r + 25., metres);
  // In a quarter of an hour the wind draws it out sideways far more than up and down: a sheet, thin from the side.
  if (kind == 1 || kind == 2) { float flat_ = mix(1., .24, smoothstep(80., 420., age)), lean = length(vec2(length(s.xz), s.y * flat_)); r *= lean; depth *= min(1. / lean, 2.6); }
  vFine = log2(metres / (uPx * max(steep, .15)));
  float half_ = r * wide * k0, least = 1.7 * dist / uPx, shown = max(half_, least);
  w.xyz += s * vec3(1., 1. / k0, 1.) * side * shown;
  // Haze between here and there takes the blue first.
  float eye = max(cameraPosition.y, 0.), rise = height - eye, thick = abs(rise) > 50. ? 6000. * (exp(-eye / 6000.) - exp(-max(height, 0.) / 6000.)) / rise : exp(-eye / 6000.);
  vAir = exp(-metres * thick * vec3(.9, 1.3, 2.1) * 1.2e-5);
  vSun = kind == 0 ? vec3(0.) : sunUpThere(vec3(c.x + modelMatrix[3].x, height, c.z + modelMatrix[3].z), k0);
  vKind = kind;
  vAt = vec4(side, along, r * wide, seed + .37 * tube);
  vForm = vec4(depth, held, half_ / shown, puffs);
  vWorld = w.xyz; vSide = s; vEyeward = -view / max(dist, .01);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const fragmentShader = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec3 uSunDir, uSunLight, uSkyLight, uGroundLight, uHighDir;
varying vec4 vAt, vForm;
varying vec3 vWorld, vSun, vAir;
varying float vFine;
flat varying int vKind;
flat varying vec3 vSide, vEyeward;
${OVERLAY_GATE_GLSL}
float hg(float mu, float g){ return (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5); }
void main(){
  float u = vAt.x, z = vAt.y, seed = vAt.w, held = vForm.y, real = vForm.z, bulge = sqrt(max(0., 1. - u * u)), tau;
  vec3 light, n = normalize(vSide * u + vEyeward * bulge);
  if (vKind == 0) {
    // The air tears a thread where it was weakest: long gaps first, then the ends fray.
    float q = asin(clamp(u, -1., 1.)) * .1592, bead = texture(uNoise, vec3(z * .115, seed + .3, .11)).r, weak = texture(uNoise, vec3(z * .052, seed, .37)).b * .74 + bead * .38, cut = .86 * pow(held, .40);
    float left = smoothstep(cut - .19, cut + .10, weak - .14 * u * u) * mix(1., .25 + 1.9 * bead, smoothstep(0., .05, held));
    // Two strands wound round each other, front and back, and round them a thin sheath in streaks.
    float turn = z * 1.35 + weak * 5., wound = .5 + .5 * cos(12.5664 * q - turn), behind = .5 + .5 * cos(12.5664 * (.5 - q) - turn);
    float grain = texture(uNoise, vec3(q * 2. - z * .10, seed, z * .085)).r;
    float body = mix(1., (.30 + .95 * wound * wound + .35 * behind) * (.55 + .95 * grain), real);
    tau = vForm.x * left * (body * exp(-mix(4., 14., real) * u * u) + .34 * real * smoothstep(.22, .62, grain) * exp(-2.6 * u * u));
    float mu = dot(-vEyeward, uSunDir), lit = .5 + .5 * dot(n, uSunDir), phase = min(.45 * hg(mu, .75) + .55 * hg(mu, .1), 8.);
    light = uSunLight * (.040 * phase + .13 * mix(.45, 1., lit)) + mix(uGroundLight, uSkyLight, .5 + .5 * n.y) * .85;
  } else if (vKind == 4) {
    // Billows as large as the rope is thick, curled by a field of their own. They stand up within a second or two, and in the end only they are left.
    float R = vAt.z, young = .40 + .60 * smoothstep(0., .02, held), old = smoothstep(.2, 1., held), size = log2(R * 2.4), i = floor(size), lod = max(0., vFine + 6. - i);
    vec2 m = vec2(z, u * R) / exp2(i); m += (textureLod(uNoise, vec3(m * .45, seed), lod).ba - .5) * .8 * young;
    vec4 g = mix(textureLod(uNoise, vec3(m, seed + m.x * .083), lod), textureLod(uNoise, vec3(m * .5, seed + m.x * .0415), max(0., lod - 1.)), size - i);
    float grain = mix(.45, g.r * .75 + g.g * .36, min(1., real * 1.5)), fold = mix(1., smoothstep(.05, .55, grain), young * min(1., real * 1.5));
    float body = smoothstep(0., mix(.22, .60, old), (1. - u * u) * 1.05 - .10 - (.66 - grain) * mix(.05, 1., young) * (1. + 1.2 * old));
    tau = vForm.x * mix(exp(-3. * u * u), body, smoothstep(.5, 1., real));
    n = normalize(n + (vec3(g.ba, grain) - .45) * 1.6 * young);
    float mu = dot(-vEyeward, uSunDir), lit = clamp(.5 + .6 * dot(n, uSunDir), 0., 1.), phase = min(.42 * hg(mu, .76) + .58 * hg(mu, .12), 8.);
    light = uSunLight * (.060 * phase * mix(.5, 1., fold) + .23 * mix(.22, 1., lit * lit) * mix(.45, 1., fold)) + mix(uGroundLight, uSkyLight, .6 + .4 * n.y) * mix(.65, 1.20, fold);
  } else {
    // Billows as large as the trail is wide. The grain has a size in metres; as the trail grows, coarser grain takes over,
    // and what has lain for minutes is drawn out into the fibres of a cirrus.
    float veil = smoothstep(90., 320., vAt.z), size = log2(vAt.z * 2.6), i = floor(size), lod = max(0., vFine + 6. - i); vec2 m = vec2(z, u * vAt.z) / exp2(i), f = m * vec2(.25, 1.);
    // How fine to look comes from the distance: read off the picture it would jump where i does, and at every joint.
    vec4 g = mix(textureLod(uNoise, vec3(m, seed + m.x * .083), lod), textureLod(uNoise, vec3(m * .5, seed + m.x * .0415), max(0., lod - 1.)), size - i);
    if (veil > 0.) g = mix(g, mix(textureLod(uNoise, vec3(f, seed + f.x * .083), lod), textureLod(uNoise, vec3(f * .5, seed + f.x * .0415), max(0., lod - 1.)), size - i), veil);
    float grain = mix(.45, g.r * .80 + g.g * .26, min(1., real * 1.5));
    float old = smoothstep(.0, 1., held), edge = exp(-2.4 * u * u), wear = mix(.13, .60, old * old);
    float body = smoothstep(wear, wear + mix(.40, .80, veil), edge * mix(.66, .85, veil) + (grain - .31) * mix(.85, 1.25, old) * sqrt(edge));
    body = mix(exp(-3.2 * u * u), body, smoothstep(.5, 1., real)); // a line of a pixel or two needs a soft edge and no grain
    tau = vForm.x * body * max(.2, 1. + (.45 + .9 * grain) * vForm.w);
    // A tube of cloud: the side toward the sun shines, the other one takes the sky.
    n = normalize(n + (vec3(g.ba, grain) - .45) * mix(1.7, .8, veil));
    float mu = dot(-vEyeward, uHighDir), lit = .5 + .5 * dot(n, uHighDir), phase = min(.32 * hg(mu, .82) + .68 * hg(mu, .38), 9.); // ice throws most of it forward
    light = vSun * (.075 * phase + .105 * mix(.16, 1., lit * lit) * mix(.55, 1.2, smoothstep(.2, .62, grain)) + .018) + mix(uGroundLight, uSkyLight, .5 + .5 * n.y) * .80;
    if (vKind == 3) light = vec3(.026, .021, .018) * (uSunLight * .5 + uSkyLight * 2.);
  }
  float alpha = (1. - exp(-tau)) * real * (1. - smoothstep(.80, 1., abs(u)));
  if (alpha < .002) discard;
  alpha *= ovCloudGate(vWorld);
  gl_FragColor = vec4(light * vAir * alpha, alpha * (vKind == 0 ? 1. : vAir.g));
}`;

/**
 * The pair of tubes in one instance, each a strip of six steps, over the rows of a buffer from `first` on. The card pays
 * for an instance, not for its corners, and as much for a row nobody has filled as for a piece of trail: so few of them.
 */
function pieces(buffer, first) {
  const g = new InstancedBufferGeometry();
  const K = 6;
  const corners = [];
  const index = [];
  for (const tube of [-1, 1]) {
    const at = corners.length / 3;
    for (let i = 0; i <= K; i++) {
      corners.push(i / K, -1, tube, i / K, 1, tube);
      const a = at + 2 * i;
      if (i < K) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  g.setAttribute('position', new Float32BufferAttribute(corners, 3));
  g.setIndex(index);
  // The same buffer twice, the second time a point further on.
  for (const [name, size, offset] of [['aP', 4, 0], ['aT', 4, 4], ['aI', 4, 8]]) {
    g.setAttribute(`${name}0`, new InterleavedBufferAttribute(buffer, size, first * LANES + offset));
    g.setAttribute(`${name}1`, new InterleavedBufferAttribute(buffer, size, first * LANES + offset + LANES));
  }
  g.setAttribute('aW0', new InterleavedBufferAttribute(buffer, 2, first * LANES + 12));
  g.instanceCount = 0;
  return g;
}

export class Ropes {
  /** rings: how many points each trail can remember; threads: so many of the first are vortex threads. */
  constructor(rings, threads = 0) {
    this.slots = [];
    this.threads = threads;
    let at = 0;
    for (const size of rings) {
      this.slots.push({ at, size, head: 0, fed: false, gap: true, until: 0, along: 0, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: -1, strength: 0, birth: -1e6, wasX: 0, wasY: 0, wasZ: 0 });
      at += size + 1; // the first point again at the end, so that the last one has a next
    }
    this.data = new Float32Array(at * LANES);
    this.ends = new Float32Array(rings.length * 2 * LANES); // of each trail: its newest point, and the way its end goes
    this.blank(0, at);
    this.buffer = new InstancedInterleavedBuffer(this.data, LANES, 1).setUsage(DynamicDrawUsage);
    this.endBuffer = new InstancedInterleavedBuffer(this.ends, 2 * LANES, 1).setUsage(DynamicDrawUsage);
    this.sent = 0; // so many rows the card has as they are here; what lies behind them is sent when it is first needed
    const vec = () => ({ value: new Vector3() });
    this.u = shareBendUniforms({
      uTime: { value: 0 }, uWall: { value: 0 }, uPx: { value: 1000 }, uHide: { value: new Vector2() }, uNoise: { value: null },
      uSunDir: { value: new Vector3(0, 1, 0) }, uSunLight: vec(), uSkyLight: vec(), uGroundLight: vec(), uHighDir: { value: new Vector3(0, 1, 0) }, uHighLight: vec(), uHighMoon: vec(),
    });
    bindOverlayGate(this.u);
    const make = (name, buffer, uniforms, first = 0) => {
      const mesh = new Mesh(pieces(buffer, first), new ShaderMaterial({ name: 'effects-ropes', vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }));
      mesh.onBeforeRender = (renderer) => { this.u.uNoise.value = makeNoise(renderer); };
      return Object.assign(mesh, { name, frustumCulled: false, visible: false, renderOrder: 6 });
    };
    const all = { ...this.u, uHide: { value: new Vector2() } }; // only threads are ever hidden, and who is has let go of his ends
    this.first = this.slots[threads]?.at ?? 0; // row where the others begin
    this.threadMesh = make('effects-threads', this.buffer, this.u);
    this.mesh = make('effects-ropes', this.buffer, all, this.first);
    this.endMesh = make('effects-rope-ends', this.endBuffer, all);
    this.objects = [this.mesh, this.endMesh, this.threadMesh];
    this.origin = { x: 0, z: 0 };
    this.epoch = null; // the two clocks count from here, for the sake of small numbers
    this.wallEpoch = null;
    this.time = 0;
    this.wall = 0;
  }

  blank(from, to) {
    this.data.fill(0, from * LANES, to * LANES);
    for (let i = from; i < to; i++) this.data[i * LANES + 3] = -1e6;
  }

  write(d, at, x, y, z, birth, dx, dy, dz, strength, along, o, life) {
    const i = at * LANES;
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = birth;
    d[i + 4] = dx; d[i + 5] = dy; d[i + 6] = dz; d[i + 7] = strength;
    d[i + 8] = along; d[i + 9] = o.kind + Math.min(0.999, o.seed); d[i + 10] = life; d[i + 11] = o.span;
    d[i + 12] = o.wx; d[i + 13] = o.wz;
  }

  /** Before any feed. t: s on the clock of the flight, wall: on that of the traffic. Either may stand, jump or run back. */
  begin(t, wall = null) {
    this.epoch ??= t;
    this.time = t - this.epoch;
    if (wall === null) return;
    this.wallEpoch ??= wall;
    this.wall = wall - this.wallEpoch;
  }
  now(o) { return o.kind >= TRAFFIC ? this.wall : this.time; }

  /** The picture is near x, z (absolute scene). Far from the origin a float no longer holds a hand's width, so it follows. */
  near(x, z) {
    if (Math.abs(x - this.origin.x) + Math.abs(z - this.origin.z) < 80000) return;
    x = Math.round(x);
    z = Math.round(z);
    for (const [d, step] of [[this.data, LANES], [this.ends, 2 * LANES]]) for (let i = 0; i < d.length; i += step) { d[i] += this.origin.x - x; d[i + 2] += this.origin.z - z; }
    this.origin.x = x;
    this.origin.z = z;
    this.sent = 0;
  }

  /** Rows from..to - 1 are other ones now. */
  changed(from, to = from + 1) { if (from < this.sent) this.buffer.addUpdateRange(from * LANES, (Math.min(to, this.sent) - from) * LANES); }

  /** Trail s goes on from an earlier moment: forget its points after it. */
  cut(s, now) {
    const q = this.slots[s];
    let i = (q.head + q.size - 1) % q.size;
    while (this.data[(q.at + i) * LANES + 3] > now) {
      this.blank(q.at + i, q.at + i + 1);
      if (i === 0) this.blank(q.at + q.size, q.at + q.size + 1);
      q.head = i;
      i = (i + q.size - 1) % q.size;
    }
    const d = this.data;
    const o = (q.at + i) * LANES;
    q.gap = d[o + 3] < -1e5;
    q.x = d[o] + this.origin.x; q.y = d[o + 1]; q.z = d[o + 2] + this.origin.z; q.birth = d[o + 3];
    q.dx = d[o + 4]; q.dy = d[o + 5]; q.dz = d[o + 6]; q.strength = Math.abs(d[o + 7]); q.along = d[o + 8];
    q.wasX = q.x; q.wasY = q.y; q.wasZ = q.z;
    this.changed(q.at, q.at + q.size + 1);
  }

  /** A point of trail s at an earlier moment `now` than the present one, for what was laid before anybody looked. */
  lay(s, x, y, z, now, dx, dy, dz, strength, along, o) {
    const q = this.slots[s];
    const first = q.gap;
    const at = q.at + q.head;
    this.write(this.data, at, x - this.origin.x, y, z - this.origin.z, now, dx, dy, dz, first ? -Math.max(strength, 1e-4) : strength, along, o, o.life);
    if (q.head === 0) this.write(this.data, q.at + q.size, x - this.origin.x, y, z - this.origin.z, now, dx, dy, dz, first ? -Math.max(strength, 1e-4) : strength, along, o, -1);
    this.changed(at);
    if (q.head === 0) this.changed(q.at + q.size);
    q.head = (q.head + 1) % q.size;
    q.x = x; q.y = y; q.z = z; q.dx = dx; q.dy = dy; q.dz = dz; q.strength = strength; q.along = along; q.birth = now; q.gap = false;
  }

  /**
   * Where trail s starts this frame. x, y, z absolute scene, d the way the aircraft goes in the scene (unit), k scene
   * units a metre; o: { kind, seed 0..1, life s, span m + engines 0..1 of half of it, wx, wz scene units/s, spacing m }.
   * strength 0 leaves clear air behind.
   */
  feed(s, x, y, z, dx, dy, dz, strength, k, o) {
    const q = this.slots[s];
    const now = this.now(o);
    if (now < q.birth) this.cut(s, now);
    q.fed = true;
    const step = Math.hypot((x - q.x) / k, y - q.y, (z - q.z) / k);
    if (q.gap || step > 6 * o.spacing) { q.gap = true; q.along = 0; } else if (o.kind === KIND.thread) {
      // A wing tip goes round the axis in a roll: its own path is the tangent, not the aircraft's.
      const n = Math.hypot(x - q.wasX, y - q.wasY, z - q.wasZ);
      if (n > 0.3) { dx = (x - q.wasX) / n; dy = (y - q.wasY) / n; dz = (z - q.wasZ) / n; }
    }
    q.wasX = x; q.wasY = y; q.wasZ = z;
    if (strength <= 0 && q.strength <= 0) { q.gap = true; this.leave(s); return; }
    const turned = dx * q.dx + dy * q.dy + dz * q.dz < 0.9994; // 2 degrees
    if (q.gap || step >= o.spacing || (turned && step > 0.25 * o.spacing)) this.lay(s, x, y, z, now, dx, dy, dz, strength, q.along + (q.gap ? 0 : step), o);
    q.until = now + o.life;
    const since = Math.max(1e-3, now - q.birth);
    this.write(this.ends, 2 * s, q.x - this.origin.x, q.y, q.z - this.origin.z, q.birth, q.dx, q.dy, q.dz, Math.max(q.strength, 1e-4), q.along, o, o.life);
    this.write(this.ends, 2 * s + 1, (x - q.x) / since, (y - q.y) / since, (z - q.z) / since, ENDS, dx, dy, dz, strength, Math.hypot((x - q.x) / k, y - q.y, (z - q.z) / k) / since, o, -1);
  }

  /** Move what trail s left in the last `back` seconds, all of it at its end and nothing at the far one. */
  bend(s, dx, dy, dz, now, back) {
    const q = this.slots[s];
    if (q.gap) return;
    const shift = (at, f) => {
      const i = at * LANES;
      this.data[i] += dx * f; this.data[i + 1] += dy * f; this.data[i + 2] += dz * f;
      this.changed(at);
    };
    for (let n = 1; n <= q.size; n++) {
      const i = (q.head + q.size - n) % q.size;
      const f = 1 - (now - this.data[(q.at + i) * LANES + 3]) / back;
      if (f <= 0) break;
      shift(q.at + i, f);
      if (i === 0) shift(q.at + q.size, f);
      if (n === 1) { q.x += dx * f; q.y += dy * f; q.z += dz * f; }
    }
  }

  /** Somebody flies through trail s at x, y, z (absolute scene) with vx, vy, vz: within `reach` metres he tears it and takes a little of it along. What was laid since `after` is his own and stays whole. */
  tear(s, x, y, z, vx, vy, vz, k, reach, after) {
    const q = this.slots[s];
    if (q.until <= this.time) return;
    const d = this.data;
    const bx = x - this.origin.x;
    const bz = z - this.origin.z;
    for (let i = this.time * 60 % 3 | 0; i < q.size; i += 3) {
      const o = (q.at + i) * LANES;
      const age = this.time - d[o + 3];
      if (d[o + 3] > after || age > d[o + 10] || Math.abs(d[o + 7]) < 0.5) continue; // too new, gone, or torn already
      const far = Math.hypot((d[o] + d[o + 12] * age - bx) / k, d[o + 1] - y, (d[o + 2] + d[o + 13] * age - bz) / k);
      if (far > reach) continue;
      for (let n = -2; n <= 2; n++) {
        const j = (i + n + q.size) % q.size;
        const p = (q.at + j) * LANES;
        const f = 1 - Math.abs(n) / 3;
        d[p + 7] *= 1 - 0.9 * f;
        d[p] += vx * 0.05 * f; d[p + 1] += vy * 0.05 * f; d[p + 2] += vz * 0.05 * f;
        this.changed(q.at + j);
        if (j === 0) { d.copyWithin((q.at + q.size) * LANES, p, p + 10); this.changed(q.at + q.size); }
      }
    }
  }

  /** Trail s has nothing to show any more and is free for another aircraft. */
  wipe(s) {
    const q = this.slots[s];
    this.blank(q.at, q.at + q.size + 1);
    this.leave(s);
    q.head = 0; q.gap = true; q.until = 0; q.strength = 0; q.birth = -1e6;
    this.changed(q.at, q.at + q.size + 1);
  }

  /** The aircraft of trail s is gone from sight: the trail stays, its end does not follow anybody. */
  leave(s) { this.ends[2 * s * LANES + 10] = 0; }

  /** Trails from..to - 1 are not drawn, whatever they hold. */
  hide(from, to) { this.u.uHide.value.set(this.slots[from].at, this.slots[to]?.at ?? this.data.length / LANES); }

  /** After the feeds. px: pixels a scene unit at distance 1. The mesh stands in absolute scene coordinates. */
  end(px) {
    let points = 0;
    let trails = 0;
    let threads = 0; // rows of them in use
    this.slots.forEach((q, s) => {
      if (q.until <= (this.data[q.at * LANES + 9] >= TRAFFIC ? this.wall : this.time)) return;
      points = q.at + q.size + 1;
      trails = s + 1;
      if (s < this.threads) threads = points;
    });
    this.endMesh.visible = trails > 0;
    this.threadMesh.visible = threads > 0;
    this.mesh.visible = trails > this.threads;
    if (!trails) return;
    // Trails fill their rows from the front: what lies behind the last one is not looked at.
    this.mesh.geometry.instanceCount = Math.max(0, points - 1 - this.first);
    this.threadMesh.geometry.instanceCount = Math.max(0, threads - 1);
    this.endMesh.geometry.instanceCount = trails;
    if (this.sent === 0) this.buffer.clearUpdateRanges();
    if (points > this.sent) {
      this.buffer.addUpdateRange(this.sent * LANES, (points - this.sent) * LANES);
      this.sent = points;
    }
    if (this.buffer.updateRanges.length) this.buffer.needsUpdate = true;
    this.endBuffer.needsUpdate = true;
    for (const m of this.objects) m.position.set(this.origin.x, 0, this.origin.z);
    this.u.uTime.value = this.time;
    this.u.uWall.value = this.wall;
    this.u.uPx.value = px;
  }

  clear() {
    this.blank(0, this.data.length / LANES);
    this.ends.fill(0);
    for (const q of this.slots) { q.head = 0; q.gap = true; q.until = 0; q.strength = 0; q.birth = -1e6; }
    this.sent = 0;
    for (const m of this.objects) m.visible = false;
    this.epoch = this.wallEpoch = null;
  }

  dispose() { for (const m of this.objects) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }
}
