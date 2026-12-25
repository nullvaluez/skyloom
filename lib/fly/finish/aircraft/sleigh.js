import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DataTexture, FloatType, Group, HalfFloatType, InstancedBufferAttribute, InstancedMesh, LinearFilter, Matrix3, Matrix4, MeshDepthMaterial,
  MeshPhysicalMaterial, OneFactor, OneMinusSrcAlphaFactor, Points, Quaternion, RepeatWrapping, RGBAFormat, ShaderMaterial, Vector2, Vector3, Vector4, DataUtils,
} from 'three';
import { BOUNCE, BOUNCE_HEAD, bounce, occlude, patch } from './hero-material.js';

/**
 * The sleigh and its nine reindeer, from art/finish/aircraft/sleigh/. Two meshes with one program: the team is instanced and
 * gallops in the vertex shader from a clip of bone poses, the ride bends by a few joints. Everything that glows or drifts in
 * the air (lamps, the red nose, breath, golden snow, the star it goes home to) is one draw of points.
 * Metres; the ride looks along -z, runners on y = 0. SCALE: a team of real size would be too small to see from an aircraft.
 */
export const SCALE = 1.75;
const PAST = 40, STEP_S = 0.13; // where it was: so many places, so far apart in time
const DUST = 9000, PUFF = 340, BREATH = 9 * 9, GLOW = 6;

export function readSleigh(bytes) {
  const n = new DataView(bytes).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, n)));
  const KIND = { float32: Float32Array, int8: Int8Array, uint8: Uint8Array, uint16: Uint16Array };
  const part = (name) => { const [at, count, type] = head.parts[name]; return new KIND[type](bytes.slice(4 + n + at, 4 + n + at + count * KIND[type].BYTES_PER_ELEMENT)); };
  return { head, part };
}

const HEAD = /* glsl */ `
attribute vec4 aPaint, aKind, aBones, aShare, aLine, aSeat; // colour (root) and openness; roughness, metal, kind; bones; their shares; lines: deer behind, deer before, where between; seat: x, z, beat, 1 = the one in front
uniform sampler2D uClip;
uniform float uTeam, uBeat, uTime, uThick; // the last: what is thinner than this is drawn that thick, m
uniform vec4 uBend; // turn and climb of the way, a metre; how far the team sways; the wind on the scarf
uniform mat4 uJoint[9];
uniform vec2 uTeamAt[9], uClipSize; // where they run; bones, chest
varying vec4 vPaint, vKind;
varying vec3 vRest, vTeam, vTeamN;
varying float vLead;
vec4 poseOf(float beat, float bone) { return texture2D(uClip, vec2(beat, (bone + .5) / uClipSize.x)); }
vec2 chestMove(float deer) { // how a line is carried along by the one it hangs on: up, back
  if (deer > 8.5) return vec2(0.);
  vec4 m = poseOf(uBeat + fract(deer * .381 + .13), uClipSize.y);
  return vec2((m.x - 1.) * .95 + m.y * .2 + m.z, -((m.x - 1.) * .2 - m.y * .95 + m.w));
}
vec3 way(vec3 p) { // the team follows the curve of its flight, each pair a little behind the one before it
  float s = -p.z, live = uBend.z * smoothstep(1.5, 4., s);
  p.x += .5 * uBend.x * s * s + live * .16 * sin(uTime * .83 + s * .31);
  p.y += .5 * uBend.y * s * s + live * .13 * sin(uTime * 1.27 + s * .47);
  return p;
}
`;
const MOVE = /* glsl */ `
vec3 at = position, nn = normal;
vPaint = vec4(aPaint.rgb * aPaint.rgb, aPaint.a); vKind = aKind; vKind.z = floor(aKind.z * 8. + .5); vRest = position; vLead = aSeat.w;
vec3 bone = floor(aBones.xyz * 255. + .5);
if (uTeam > .5) {
  vec4 m = vec4(0.);
  for (int i = 0; i < 3; i++) m += aShare[i] * poseOf(uBeat + aSeat.z, bone[i]);
  at.yz = vec2(m.x * at.y - m.y * at.z + m.z, m.y * at.y + m.x * at.z - m.w);
  nn.yz = vec2(m.x * nn.y - m.y * nn.z, m.y * nn.y + m.x * nn.z);
  at += vec3(aSeat.x, 0., aSeat.y);
} else {
  vec3 l = floor(aLine.xyz * 255. + .5);
  if (bone.x > 8.5) at.yz += mix(chestMove(l.x), chestMove(l.y), aLine.z);
  else if (bone.x > 7.5) { float hook = at.z < 0. ? 1.575 : 1.775; at.xz += (hook - at.y) * vec2(.10 * sin(uTime * 3.1 + at.z), .16 + .07 * sin(uTime * 2.3 + at.x)) * uBend.z; }
  else if (bone.x > 2.5 && bone.x < 3.5) { // the scarf: waves run down it and grow
    float t = max(0., at.z - .075) / 1.55, w = uBend.w * t;
    at.y += w * (.20 * sin(t * 7.5 - uTime * 9.) + .07 * sin(t * 17. - uTime * 16.)); at.x += w * (.16 * sin(t * 5.5 - uTime * 7.3 + 1.) - .10);
    nn = normalize(nn + vec3(0., 0., -(.20 * 7.5 * cos(t * 7.5 - uTime * 9.)) * .5 * w) * sign(nn.x));
  } else { mat4 j = uJoint[int(bone.x)] * aShare.x + uJoint[int(bone.y)] * aShare.y; at = (j * vec4(at, 1.)).xyz; nn = mat3(j) * nn; }
}
if (vKind.z > 4.5) at += nn * max(0., uThick - .013); // antlers and reins never fall between two pixels
vTeam = at; vTeamN = nn; at = way(at);
`;
const FRAG = /* glsl */ `
varying vec4 vPaint, vKind;
varying vec3 vRest, vTeam, vTeamN;
varying float vLead;
uniform vec4 uLamps[5]; // where the four lanterns and the nose are, and how bright
uniform float uTeam, uNose, uGold, uGlass;
float furHash(vec3 p) { p = fract(p * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float furNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(furHash(i), furHash(i + vec3(1, 0, 0)), f.x), mix(furHash(i + vec3(0, 1, 0)), furHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(furHash(i + vec3(0, 0, 1)), furHash(i + vec3(1, 0, 1)), f.x), mix(furHash(i + vec3(0, 1, 1)), furHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
const PAINTED = /* glsl */ `
diffuseColor.rgb = vPaint.rgb;
bool soft = vKind.z > .5 && vKind.z < 1.5, nose = vLead > .5 && vKind.z > 1.5 && vKind.z < 2.5;
if (soft) { // hair lies along the body: streaks that end before they are finer than a pixel
  float w = length(fwidth(vRest)); vec3 q = vRest * (uTeam > .5 ? vec3(95., 70., 24.) : vec3(70.));
  float hair = (furNoise(q) - .5) * saturate(1.6 - w * 80.) + .7 * (furNoise(q * .37 + 5.) - .5) * saturate(1.6 - w * 28.);
  diffuseColor.rgb *= 1. + .55 * hair;
}
if (nose) diffuseColor.rgb = vec3(.50, .012, .010);
`;
const LIGHTS = /* glsl */ `
{
  vec3 n = normalize(vTeamN);
  if (soft) { float rim = 1. - saturate(dot(normal, normalize(vViewPosition))); reflectedLight.indirectDiffuse *= 1. + .9 * rim * rim; } // light that goes through the tips of the hair
  vec3 warm = vec3(0.);
  for (int i = 0; i < 5; i++) {
    vec3 l = uLamps[i].xyz - vTeam; float q = dot(l, l);
    warm += (i < 4 ? vec3(1., .56, .22) : vec3(1., .06, .035)) * (uLamps[i].w * saturate(dot(n, l) / sqrt(q) * .7 + .3) * (1. / (q + .06) + .5 / (q * .1 + 2.)));
  }
  // and the golden snow lights the runners and the back of the sleigh from behind and below
  warm += vec3(1., .60, .20) * uGold * saturate(.45 - .35 * n.y + .55 * n.z) * exp(-max(0., 1.3 - vTeam.z) * .55);
  reflectedLight.directDiffuse += warm * RECIPROCAL_PI * material.diffuseColor;
  reflectedLight.directSpecular += warm * .10 * material.specularColor;
}
`;

function bodyMaterial(u, team) {
  const m = new MeshPhysicalMaterial({ roughness: 0.6, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12 });
  m.name = 'sleigh';
  return patch(m, 'sleigh', { ...u, ...BOUNCE, uTeam: { value: team } }, [
    ['#include <common>', `#include <common>\n${HEAD}`],
    ['#include <beginnormal_vertex>', `${MOVE}\nvec3 objectNormal = nn;`],
    ['#include <begin_vertex>', 'vec3 transformed = at;'],
  ], [
    ['#include <common>', `#include <common>\n${FRAG}${BOUNCE_HEAD}`],
    ['#include <map_fragment>', PAINTED],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = nose ? .25 : vKind.x;'],
    ['#include <metalnessmap_fragment>', 'float metalnessFactor = vKind.y;'],
    // the lacquer is on what is smooth and not metal
    ['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= (1. - vKind.y) * smoothstep(.45, .30, vKind.x);'],
    ['#include <emissivemap_fragment>', 'if (vKind.z > 3.5 && vKind.z < 4.5) totalEmissiveRadiance = vec3(1., .50, .16) * uGlass; if (nose) totalEmissiveRadiance = vec3(1., .035, .02) * uNose;'],
    ['#include <aomap_fragment>', bounce('vPaint.a') + LIGHTS + occlude('vPaint.a')],
  ]);
}

const AIR_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSeed; // three random numbers and the kind: 0 golden snow, 1 its haze, 2 breath, 3 lamp, 4 star
uniform vec4 uPast[${PAST}]; // where it was, metres from here, true frame; w: how much it shed there
uniform vec4 uNow; // time, seconds since the last of them, pixels a metre at a metre, one over the exposure of the picture
uniform vec4 uGive; // golden snow, breath, lamps, star
uniform vec3 uK; // scene units a metre
uniform float uFall; // 1 = he falls out of the sky, a kilometre in a quarter of a second
uniform mat3 uTurn; // how it lies
uniform vec4 uSpot[${GLOW - 1}]; // lamps and nose, turned already; w: how bright
uniform vec2 uPuff[9]; // the team, metres
uniform vec3 uSun, uSky; // light on what does not glow by itself
varying vec4 vTint;
varying float vForm;
void main() {
  float kind = aSeed.w, t = uNow.x, size, a, shut = uNow.w, wide = 1.;
  vec3 p, c;
  vForm = kind;
  if (kind < 2.5) { // born where it was then, and left behind
    float life = kind < .5 ? .28 + 3.6 * aSeed.y * aSeed.y * aSeed.y * aSeed.y : kind < 1.5 ? .5 + 1. * aSeed.y : .6; // most of it goes out within half a second: a tail that begins thick
    float turns = t / life + aSeed.x + aSeed.z * 7., k = fract(turns), age = k * life, now = floor(turns);
    vec3 r = fract(sin(vec3(aSeed.x * 91.7 + now * 1.37, aSeed.y * 47.3 + now * 2.11, aSeed.z * 73.1 + now * .73)) * 43758.5453) * 2. - 1.;
    float slot = min((age + uNow.y) / ${STEP_S.toFixed(2)}, ${(PAST - 1.01).toFixed(2)});
    int i = int(slot);
    vec4 w = mix(uPast[i], uPast[i + 1], slot - float(i));
    if (kind < 1.5) {
      vec3 start = uTurn * vec3(sign(r.x) * (.93 - .25 * r.x * r.x * step(.5, aSeed.z)), .05 + 1.1 * r.y * r.y * step(.5, aSeed.z), 1.2 + 1.5 * r.z), drift = vec3(.4 * age * sin(t * 1.3 + r.x * 9.), -1.6 * age - .5 * age * age, .4 * age * cos(t * 1.1 + r.y * 9.)); // from the runners, and out of the sack
      p = w.xyz + start + r * (.06 + 1.7 * age / (1. + .3 * age)) + drift;
      float tail = exp(-3.4 * uFall * age); // so fast its snow is a line across the sky: it goes out behind him as a falling star's does
      a = w.w * uGive.x * smoothstep(0., .02, age) * (1. - k) * (1. - .5 * k) * tail * tail;
      if (kind < .5) {
        float twinkle = pow(.5 + .5 * sin(t * (9. + 14. * aSeed.y) + aSeed.z * 40.), 10.);
        size = .022 + .045 * aSeed.x * aSeed.x * aSeed.x; wide = 1. + 2.4 * uFall * tail * tail;
        c = mix(vec3(1., .5, .12), vec3(1., .8, .42), aSeed.z) * (.45 * uSky + .26 * uSun + (.30 + 2.6 * twinkle) * shut);
      } else {
        size = .8 + 2.2 * k; a *= .045;
        c = vec3(1., .66, .28) * (.45 * uSky + .2 * uSun) + vec3(1., .5, .14) * .16 * shut;
      }
    } else {
      vec2 who = uPuff[int(aSeed.z * 8.99)];
      p = w.xyz + uTurn * (vec3(who.x, 0., who.y) + vec3(0., 1.1, -1.36) * ${SCALE.toFixed(2)}) + r * .1 + vec3(0., .25 * age, 0.);
      size = .16 + 1.1 * k; a = uGive.y * .055 * smoothstep(0., .15, k) * (1. - k) * (1. - k);
      c = vec3(.92, .95, 1.) * (uSky + .45 * uSun);
    }
  } else if (kind < 3.5) {
    vec4 s = uSpot[int(aSeed.x)];
    p = s.xyz; size = aSeed.x > 3.5 ? 1.05 : .85; a = s.w * uGive.z;
    c = (aSeed.x > 3.5 ? vec3(1., .05, .03) : vec3(1., .52, .18)) * shut;
  } else { p = vec3(0., 1.6, 0.); size = 0.; a = uGive.w; c = vec3(1., .74, .36) * shut; }
  vec4 mvPosition = modelViewMatrix * vec4(p * uK, 1.);
  gl_Position = projectionMatrix * mvPosition;
  float away = max(.1, -mvPosition.z / uK.x), px = size * uNow.z / max(1., away), least = kind < .5 ? 1.3 : 1.5;
  if (kind < 2.5) a *= smoothstep(1.5, kind < .5 ? 6. : 16., away); // none before one's eyes
  if (kind < .5) a *= max(.14, min(1., 4. * px * px / (least * least))); // finer than a pixel: dimmer, but from miles away still a golden line in the sky
  else if (kind < 1.5) a *= smoothstep(60., 14., px); // a haze for the distance: near by there is none of it
  gl_PointSize = kind > 3.5 ? (24. + 92. * uGive.w) * clamp(uNow.z / 1250., .6, 1.8) : kind < .5 ? clamp(2. * px, least, 5.) * wide : max(2. * px, least);
  vTint = vec4(c, a);
  if (a < .002) gl_Position = vec4(2., 2., 2., 1.);
  #include <logdepthbuf_vertex>
}
`;
const AIR_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vTint;
varying float vForm;
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = gl_PointCoord * 2. - 1.; float d = dot(q, q), a;
  if (vForm > 3.5) { float core = exp(-d * 95.) * 16. + exp(-d * 12.) * .7, rays = exp(-abs(q.x) * 70.) * exp(-abs(q.y) * 4.5) + exp(-abs(q.y) * 70.) * exp(-abs(q.x) * 4.5); a = (core + rays * 3.) * vTint.a * smoothstep(1., .5, d); gl_FragColor = vec4(vTint.rgb * a, 0.); return; }
  if (vForm > 2.5) { a = (exp(-d * 26.) * 1.2 + exp(-d * 4.) * .22) * smoothstep(1., .4, d) * vTint.a; gl_FragColor = vec4(vTint.rgb * a, 0.); return; }
  a = vForm < .5 ? smoothstep(1., .25, d) : exp(-d * 3.2) * smoothstep(1., .55, d);
  a *= vTint.a; if (a < .003) discard;
  gl_FragColor = vec4(vTint.rgb * a, vForm < .5 ? a * .9 : vForm < 1.5 ? a * .55 : a); // golden snow hides a little of what is behind it: against a bright sky light alone would not be seen
}
`;

const beatOf = (i) => (i * 0.381 + 0.13) % 1;
const v = new Vector3(), q = new Quaternion(), q0 = new Quaternion(), m4 = new Matrix4(), I = new Matrix4();
const [a1, a2, a3, b1, b2] = Array.from({ length: 5 }, () => new Vector3());

export class Sleigh {
  constructor(bytes) {
    const { head, part } = readSleigh(bytes);
    this.head = head;
    const attr = (g, name, data, size, norm) => g.setAttribute(name, new BufferAttribute(data, size, norm));
    const shape = (name) => {
      const g = new BufferGeometry();
      attr(g, 'position', part(`${name}.position`), 3); attr(g, 'normal', part(`${name}.normal`), 4, true);
      attr(g, 'aPaint', part(`${name}.paint`), 4, true); attr(g, 'aKind', part(`${name}.kind`), 4, true); attr(g, 'aBones', part(`${name}.bones`), 4, true); attr(g, 'aShare', part(`${name}.share`), 4, true);
      g.setIndex(new BufferAttribute(part(`${name}.index`), 1));
      return g;
    };
    const raw = part('clip'), half = new Uint16Array(raw.length);
    for (let i = 0; i < raw.length; i++) half[i] = DataUtils.toHalfFloat(raw[i]);
    this.clip = new DataTexture(half, head.frames, head.bones, RGBAFormat, HalfFloatType);
    Object.assign(this.clip, { wrapS: RepeatWrapping, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false, needsUpdate: true });
    this.u = {
      uClip: { value: this.clip }, uBeat: { value: 0 }, uTime: { value: 0 }, uBend: { value: new Vector4(0, 0, 1, 1) }, uJoint: { value: Array.from({ length: 9 }, () => new Matrix4()) },
      uTeamAt: { value: head.team.map(([x, z]) => new Vector2(x, z)) }, uClipSize: { value: new Vector2(head.bones, head.chest) }, uNose: { value: 1 }, uGold: { value: 0 }, uGlass: { value: 0 }, uThick: { value: 0 },
      uLamps: { value: [...head.lamps.map(([x, y, z]) => new Vector4(x, y, z, 0)), new Vector4(head.nose[0], head.nose[1], head.team[8][1] + head.nose[2], 0)] },
    };
    const deer = shape('deer'), ride = shape('ride');
    attr(ride, 'aLine', part('ride.line'), 4, true);
    ride.setAttribute('aSeat', new InstancedBufferAttribute(new Float32Array(4), 4));
    deer.setAttribute('aSeat', new InstancedBufferAttribute(Float32Array.from(head.team.flatMap(([x, z], i) => [x, z, beatOf(i), i === 8 ? 1 : 0])), 4));
    this.group = new Group();
    this.group.matrixAutoUpdate = false;
    const body = (name, g, n, team) => {
      const mesh = new InstancedMesh(g, bodyMaterial(this.u, team), n);
      for (let i = 0; i < n; i++) mesh.setMatrixAt(i, I);
      const depth = patch(new MeshDepthMaterial(), 'sleigh-shadow', { ...this.u, uTeam: { value: team } }, [['#include <common>', `#include <common>\n${HEAD}`], ['#include <begin_vertex>', `${MOVE}\nvec3 transformed = at;`]], []);
      Object.assign(mesh, { name, frustumCulled: false, castShadow: true, receiveShadow: true, customDepthMaterial: depth });
      this.group.add(mesh);
      return mesh;
    };
    this.team = body('live-sleigh-team', deer, 9, 1);
    this.ride = body('live-sleigh', ride, 1, 0);
    this.air = this.#air(head);
    this.triangles = (deer.index.count / 3) * 9 + ride.index.count / 3;
    this.since = 0; // seconds since the last place was noted
    this.past = Array.from({ length: PAST }, () => new Vector4(0, 0, 0, 0)); // true metres from the anchor of the first
    this.wave = 0; this.look = 0; this.nod = 0; this.side = 1;
  }

  #air(head) {
    const n = DUST + PUFF + BREATH + GLOW, seed = new Float32Array(n * 4);
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < n; i++) {
      const kind = i < DUST ? 0 : i < DUST + PUFF ? 1 : i < DUST + PUFF + BREATH ? 2 : i < n - 1 ? 3 : 4;
      seed.set([kind === 3 ? i - DUST - PUFF - BREATH : rnd(), rnd(), kind === 2 ? ((i - DUST - PUFF) % 9) / 8.99 + 0.001 : rnd(), kind], i * 4);
    }
    const g = new BufferGeometry();
    g.setAttribute('aSeed', new BufferAttribute(seed, 4));
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3)); // three counts points by it
    this.a = {
      uPast: { value: Array.from({ length: PAST }, () => new Vector4()) }, uNow: { value: new Vector4(0, 0, 800, 1) }, uGive: { value: new Vector4(1, 1, 1, 0) }, uK: { value: new Vector3(1, 1, 1) }, uFall: { value: 0 }, uTurn: { value: new Matrix3() },
      uSpot: { value: Array.from({ length: GLOW - 1 }, () => new Vector4()) }, uSun: { value: new Vector3() }, uSky: { value: new Vector3() }, uPuff: { value: head.team.map(([x, z]) => new Vector2(x * SCALE, z * SCALE)) },
    };
    const material = new ShaderMaterial({
      name: 'sleigh-air', uniforms: this.a, vertexShader: AIR_VERT, fragmentShader: AIR_FRAG, transparent: true, depthWrite: false, premultipliedAlpha: true,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    });
    return Object.assign(new Points(g, material), { name: 'sleigh-air', frustumCulled: false, matrixAutoUpdate: false });
  }

  /** The arms, the head and the tip of the hat. wave 0..1: how far an arm is up; look: where he looks, radians to the right; side: the arm on that side. */
  #joints(t) {
    const J = this.u.uJoint.value, { neck, hat, shoulder, elbow, hand } = this.head.joints;
    const about = (out, p, before) => { m4.makeTranslation(-p[0], -p[1], -p[2]); out.makeRotationFromQuaternion(q).multiply(m4); m4.makeTranslation(p[0], p[1], p[2]); out.premultiply(m4); if (before) out.premultiply(before); };
    q.setFromAxisAngle(v.set(0, 1, 0), -this.look); const nod = new Quaternion().setFromAxisAngle(v.set(1, 0, 0), this.nod + 0.03 * Math.sin(t * 2.1)); q.multiply(nod);
    about(J[1], neck, null);
    q.setFromAxisAngle(v.set(1, 0.35, 0).normalize(), 0.10 * Math.sin(t * 5.3) + 0.05 * Math.sin(t * 9.1)); about(J[2], hat, J[1]);
    for (const s of [1, -1]) {
      const up = this.side === s ? this.wave : 0, e = up * up * (3 - 2 * up), a = s > 0 ? 4 : 6;
      const S = a1.set(shoulder[0] * s, shoulder[1], shoulder[2]), E = a2.set(elbow[0] * s, elbow[1], elbow[2]), H = a3.set(hand[0] * s, hand[1], hand[2]);
      q.setFromUnitVectors(v.copy(E).sub(S).normalize(), b1.set(0.72 * s, 0.62, -0.32).normalize()); q0.identity().slerp(q, e);
      J[a].makeRotationFromQuaternion(q0).premultiply(m4.makeTranslation(S.x, S.y, S.z)).multiply(m4.makeTranslation(-S.x, -S.y, -S.z));
      const at = b2.copy(E).applyMatrix4(J[a]);
      q.setFromUnitVectors(v.copy(H).sub(E).normalize(), b1.set((0.10 + 0.42 * Math.sin(t * 7.4)) * s, 1, -0.12).normalize()); q0.identity().slerp(q, e);
      J[a + 1].makeRotationFromQuaternion(q0).premultiply(m4.makeTranslation(at.x, at.y, at.z)).multiply(m4.makeTranslation(-E.x, -E.y, -E.z));
    }
  }

  /**
   * One frame. place: { x, y, z } of the runners in scene units, k scene units a metre, anchor the floating origin; q: how it lies;
   * o: { t, dt, beat (strides a second), bend [turn, climb] a metre, night 0..1, shut (one over the exposure of the picture), px (pixels a metre at a metre), fine (metres of the model a pixel is there), shed, falls, star, breath, sun, sky, size }
   */
  update(place, turn, o) {
    const { u, a } = this, k = place.k, size = SCALE * (o.size ?? 1);
    u.uTime.value = o.t % 1000; u.uBeat.value = (u.uBeat.value + o.dt * o.beat) % 1;
    u.uBend.value.set(o.bend[0], o.bend[1], 1, 1);
    this.#joints(o.t);
    const glow = (0.25 + 0.75 * o.night) * o.shut; // a lamp is as bright in the picture as one wants it, however far the eye has opened
    for (let i = 0; i < 5; i++) u.uLamps.value[i].w = (i < 4 ? 0.85 : 1.6) * glow * (i < 4 ? 0.92 + 0.08 * Math.sin(o.t * (11 + i * 3) + i) : 0.9 + 0.1 * Math.sin(o.t * 4));
    u.uNose.value = (2.2 + 5 * o.night) * o.shut;
    u.uGlass.value = (2.4 + 5 * o.night) * o.shut;
    u.uThick.value = 0.8 * o.fine;
    u.uGold.value = 0.22 * o.night * o.shut * o.gold * o.shed;
    this.group.matrix.compose(v.set(place.x - (o.anchorX ?? 0), place.y, place.z - (o.anchorZ ?? 0)), turn, { x: size, y: size, z: size });
    const e = this.group.matrix.elements; for (const i of [0, 4, 8, 2, 6, 10]) e[i] *= k;
    this.group.matrixWorldNeedsUpdate = true;
    // the way it came
    if (!this.known) { this.known = { x: place.x, z: place.z, k }; for (const p of this.past) p.set(0, place.y, 0, 0); }
    const X = (place.x - this.known.x) / k, Z = (place.z - this.known.z) / k;
    this.since += o.dt;
    while (this.since > STEP_S) { this.since -= STEP_S; this.past.pop(); this.past.unshift(new Vector4(X, place.y, Z, o.shed)); }
    a.uPast.value[0].set(0, 0, 0, o.shed);
    for (let i = 1; i < PAST; i++) { const p = this.past[i - 1]; a.uPast.value[i].set(p.x - X, p.y - place.y, p.z - Z, p.w); }
    a.uNow.value.set(o.t % 1000, STEP_S - this.since, o.px, o.shut);
    a.uGive.value.set(o.gold, o.breath, 1, o.star);
    a.uK.value.set(k, 1, k);
    a.uFall.value += ((o.falls ? 1 : 0) - a.uFall.value) * (o.falls ? 1 : 1 - Math.exp(-1.6 * o.dt));
    a.uTurn.value.setFromMatrix4(m4.makeRotationFromQuaternion(turn));
    for (let i = 0; i < 5; i++) { const s = u.uLamps.value[i], z = -s.z; v.set(s.x + 0.5 * o.bend[0] * z * z, s.y + 0.5 * o.bend[1] * z * z, s.z).multiplyScalar(size).applyQuaternion(turn); a.uSpot.value[i].set(v.x, v.y, v.z, (i < 4 ? 0.8 : 1.2) * (0.25 + 0.75 * o.night)); }
    a.uSun.value.fromArray(o.sun); a.uSky.value.fromArray(o.sky);
    this.air.matrix.makeTranslation(place.x - (o.anchorX ?? 0), place.y, place.z - (o.anchorZ ?? 0)); this.air.matrixWorldNeedsUpdate = true;
  }

  forget() { this.known = null; this.since = 0; }

  dispose() {
    this.clip.dispose();
    for (const o of [this.team, this.ride]) { o.geometry.dispose(); o.material.dispose(); o.customDepthMaterial.dispose(); o.dispose(); }
    this.air.geometry.dispose(); this.air.material.dispose();
  }
}
