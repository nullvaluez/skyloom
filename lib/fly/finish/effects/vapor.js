import { BackSide, BoxGeometry, CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { smooth } from '../flight/core.js';
import { bindOverlayGate, OVERLAY_GATE_GLSL } from '../../overlay-gate.js';
import { DEPTH, DEPTH_GLSL, drawSmall, HALF, HALF_GLSL, readySmall } from './grab.js';
import { AIR_LIGHT, AIR_LIGHT_GLSL } from './light.js';
import { makeNoise } from './noise.js';
import { sheetFragment } from './sheet.js';

/**
 * The cloud an aircraft makes of the air it bends: the sheet on its wings and the ropes off its strakes (sheet.js), and
 * here the belt at Mach 1. Boxes round the airframe, marched in body metres (x right, y up, z aft) and ended where the
 * scene's depth says there is something solid, so fins and canopy stand in them. levels.js says how much, airframe.js where.
 *
 * They are marched into a target of their own, pixel for pixel where the aircraft is small in the picture and at half
 * size where it fills it, and laid into the picture along the edges of what stands in them.
 */
const vertexShader = /* glsl */ `
uniform vec3 uLo, uHi;
varying vec3 vAt;
flat varying vec3 vEye, vRow;
flat varying vec2 vZ;
${HALF_GLSL}
void main(){
  vAt = mix(uLo, uHi, position + .5);
  vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
  mat4 m = viewMatrix * modelMatrix;
  vRow = vec3(m[0].z, m[1].z, m[2].z);
  vZ = vec2(projectionMatrix[2].z, projectionMatrix[3].z);
  gl_Position = halfPlace(projectionMatrix * m * vec4(vAt, 1.));
}`;

const layVertex = /* glsl */ `
uniform vec3 uLo, uHi;
flat varying vec3 vOrigin;
void main(){ vOrigin = modelMatrix[3].xyz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(mix(uLo, uHi, position + .5), 1.); }`;
const layFragment = /* glsl */ `
uniform sampler2D uHalf; uniform highp sampler2D uDepth; uniform vec4 uFrame; uniform vec2 uDepthAt; uniform int uStep;
flat varying vec3 vOrigin;
${OVERLAY_GATE_GLSL}
// Of the sixteen marched pixels round this one, those that ended on the same surface: together they hold every phase of the
// march's dither, so that none of its pattern is left.
void main(){
  ivec2 at = ivec2(gl_FragCoord.xy - uFrame.xy), last = ivec2(uFrame.zw) / 2 - 1;
  if (uStep == 1) { gl_FragColor = texelFetch(uHalf, at, 0) * ovCloudGate(vOrigin); return; }
  ivec2 off = ivec2(uFrame.xy - uDepthAt); vec2 h = (vec2(at) + .5) * .5 - .5, f = fract(h);
  float z = texelFetch(uDepth, at + off, 0).r, all = 0.; vec4 sum = vec4(0.);
  for (int k = 0; k < 16; k++) {
    ivec2 o = ivec2(k & 3, k >> 2) - 1, q = clamp(ivec2(floor(h)) + o, ivec2(0), last); float e = texelFetch(uDepth, q * 2 + off, 0).r; vec2 away = vec2(o) - f;
    float w = exp(-.45 * dot(away, away)) / (.004 + abs(e - z) / max(max(e, z), 1e-7)) + 1e-6;
    sum += w * texelFetch(uHalf, q, 0); all += w;
  }
  gl_FragColor = sum / all * ovCloudGate(vOrigin);
}`;

const fragmentShader = /* glsl */ `
#define HALF_SIZE
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec4 uBody;    // half width, height of the back, nose z, tail z
uniform vec3 uSheet;   // z: metres the air has run
uniform vec4 uBelt;    // the belt at Mach 1: sigma, shock z, radius, wear 0..1
uniform vec4 uTorn;    // the same when the aircraft has flown out of it
varying vec3 vAt;
flat varying vec3 vEye, vRow;
flat varying vec2 vZ;
${DEPTH_GLSL}
${AIR_LIGHT_GLSL}
#define sat(x) clamp(x, 0., 1.)

// Shocked air at Mach 1: a round cone of cloud, narrow and thin in front, densest in the last metre before the shock, which
// ends it along a clean line; behind it a few streaks of the hem live on for a moment, more of them on one side. It is
// thickest over the back, where the wing has thinned the air already. The patterns have a size in metres and not in
// degrees, so nothing converges on the axis. Worn (b.w), it goes to rags all round.
// b as uBelt; wall = metres to the wall, for the length of the next step.
float shock(vec3 p, vec4 b, out vec2 o, out float r, out vec4 w){ // metres behind it
  vec2 c = vec2(p.x, p.y - .15); r = length(c); o = c / max(r, .01); w = textureLod(uNoise, vec3(o * b.z * .040, uSheet.z * .006), 0.);
  return p.z - b.y + (w.a - .5) * .16 * b.z + .08 * r;
}
float bell(vec3 p, vec4 b, float reach, out float wall){
  vec2 o; float r; vec4 w; float q = shock(p, b, o, r, w), ragged = smoothstep(0., .3, b.w);
  float R = b.z * (1. + .12 * (2. * o.x * o.x - 1.)) * (.88 + .24 * w.b), t = 1. + min(q, 0.) / reach, Rt = R * pow(max(t, .001), .62), x = r / Rt;
  wall = q > 0. ? max(abs(r - .92 * R), .3 * q) : min(abs(r - .92 * Rt), .30 - q);
  if (t <= 0. || x > 1.12) return 0.;
  // Fibres drawn out along the radius: they colour the cloud, they do not cut it to pieces.
  vec4 g = textureLod(uNoise, vec3(p.xy * .13 + .4, p.z * .030 - uSheet.z * .020), 0.);
  vec3 u = vec3(o * mix(.92 * b.z, r, .30) + (g.ab - .5) * 1.5, p.z * .12 - uSheet.z * .10);
  vec4 f = textureLod(uNoise, u * vec3(.19, .19, .5), 0.);
  float s = f.r * .50 + max(0., 1. - 6. * abs(f.b - .5)) * .34 + textureLod(uNoise, u * vec3(.62, .62, .8), 0.).g * .40;
  // A round of cloud that thins toward the body, soft at its hem, thickest where the shock ends it: from behind a white disc one still sees the aircraft through.
  float hem = 1. - smoothstep(.66, 1.05, x + mix(.07, .55, ragged) * (.42 - s) + .22 * (g.b - .5)); hem *= hem;
  float d = 1.7 * hem * mix(.10, 1., smoothstep(.15, .85, x)) * (1. + .5 * smoothstep(.45, .80, x)) * (.62 + .85 * s) * (.45 + .85 * smoothstep(-.8, .8, o.y));
  d *= q < 0. ? .72 * exp(q / (.13 * reach)) + .28 * t * t : exp(-q / (.05 + 1.5 * smoothstep(.45, .80, s) * smoothstep(.55, .95, x) * mix(smoothstep(.45, .65, w.a), 1., ragged)));
  return max(0., d - b.w * (1.05 - s)) * (1. - b.w * b.w);
}

bool slab(vec3 o, vec3 i, vec3 lo, vec3 hi, out vec2 t){
  vec3 a = (lo - o) * i, b = (hi - o) * i, n = min(a, b), f = max(a, b);
  t = vec2(max(max(n.x, n.y), max(n.z, 0.)), min(f.x, min(f.y, f.z)));
  return t.y > t.x;
}
float jitter(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }

void main(){
  vec3 d = normalize(vAt - vEye), i = 1. / (d + vec3(equal(d, vec3(0.))) * 1e-5);
  float end = solidAt(d, vRow, vZ), dither = jitter();
  vec4 sum = vec4(0., 0., 0., 1.); // light, what is left of the view
  airRay(d);
  vec2 t;

  for (int k = 0; k < 2; k++) {
    vec4 q = k == 0 ? uBelt : uTorn; float wide = 1.32 * q.z, reach = .30 * (uBody.w - uBody.z);
    if (q.x < .001 || !slab(vEye, i, vec3(-wide, -wide, q.y - 1.25 * reach), vec3(wide, wide, q.y + 4.), t)) continue;
    t.y = min(t.y, end);
    float at = t.x, dt = .3, cut = (q.y - vEye.z) * i.z;
    // The shock cuts the cloud: a step ends on it, or the cloud would show the grain of the steps.
    for (int j = 0; j < 2; j++) { vec2 o; float r; vec4 w; cut -= shock(vEye + d * cut, q, o, r, w) * i.z; }
    for (int j = 0; j < 60 && at < t.y && sum.a > .02; j++) {
      if (at < cut && at + dt > cut) dt = max(cut - at, .002);
      vec3 p = vEye + d * min(at + dt * dither, t.y); float wall, small = 9.;
      float m = bell(p, q, reach, wall);
      // A little one of its own sits on the canopy.
      if (k == 0) m += .7 * bell(vec3(p.x, p.y - uBody.y * .5, p.z), vec4(1., uBody.z + .36 * (uBody.w - uBody.z), uBody.x * 1.2, 0.), 1.1 * uBody.x, small);
      if (m > .003) {
        vec2 o = normalize(p.xy + 1e-4); float a = 1. - exp(-m * q.x * dt);
        sum.rgb += sum.a * a * airLight(max(0., .8 - .7 * dot(o, uSunBody.xy) - .4 * min(m, 1.6)), .6 + .4 * o.y); sum.a *= 1. - a;
      }
      at += dt; dt = clamp(.45 * min(wall, small), .08, .8); // short steps in the wall, long ones across the hollow
    }
  }

  if (sum.a > .998) discard;
  gl_FragColor = vec4(sum.rgb, 1. - sum.a);
}`;

export const RUNS = 4000; // m of air until the count begins again: every pattern here has run a whole number of times by then
const CLOSE = 0.18; // s the hoop takes to close at Mach 1
const TORN = 0.5; // s the cloud left behind lives

export class Vapor {
  constructor(aero) {
    this.aero = aero;
    const { wing: [root, kink, tip], body, core } = aero;
    const spine = [0, root[1] + 0.05 * (root[2] - root[1]), root[2], body[1]];
    const strake = core ? [core[0], core[2], root[2], core[1]] : [0.8 * root[0], root[1], root[2], root[3]];
    this.u = {
      uNoise: { value: null }, ...DEPTH, ...HALF, ...AIR_LIGHT,
      uLo: { value: new Vector3() }, uHi: { value: new Vector3() },
      uWing: { value: [spine, strake, root, kink, tip].map((w) => new Vector4(...w)) }, uBody: { value: new Vector4(...body) },
      uSheet: { value: new Vector3() }, uNeed: { value: new Vector2(9, 9) }, uCoreFrom: { value: new Vector4(...(core ?? [0, 0, 0]).slice(0, 3), 0) }, uCoreTo: { value: new Vector4(core?.[3] ?? 0, core?.[4] ?? 0, 0, 0) },
      uBelt: { value: new Vector4() }, uTorn: { value: new Vector4() }, uFlow: { value: new Vector3(0, 0, 1) },
    };
    const box = new BoxGeometry(1, 1, 1);
    const over = { transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };
    const make = (name, vertex, fragment, uniforms) => Object.assign(new Mesh(box, new ShaderMaterial({ name, vertexShader: vertex, fragmentShader: fragment, uniforms, side: BackSide, depthTest: false, depthWrite: false, ...over })), { name, frustumCulled: false, matrixAutoUpdate: false, visible: false });
    this.belt = make('effects-vapor-belt', vertexShader, fragmentShader, this.u);
    this.sheet = make('effects-vapor-sheet', vertexShader, sheetFragment, this.u);
    this.volumes = [this.belt, this.sheet]; // the sheet lies nearer to who looks from behind
    this.on = [false, false];
    const lay = { ...HALF, ...DEPTH, uLo: this.u.uLo, uHi: this.u.uHi };
    bindOverlayGate(lay);
    this.mesh = make('effects-vapor', layVertex, layFragment, lay);
    this.mesh.renderOrder = 7;
    this.lo = [0, 0, 0];
    this.hi = [0, 0, 0];
  }

  /** True as soon as both programs are linked. */
  ready(renderer, camera) { return this.volumes.map((v) => readySmall(renderer, v, camera)).every(Boolean); }

  /** Before the picture is drawn on, after its depth has been copied: march it. rect: the pixels the copy covers; all: also what is not to be seen now. */
  march(renderer, camera, rect, all = false) {
    this.u.uNoise.value = makeNoise(renderer);
    for (const v of this.volumes) v.matrixWorld.copy(this.mesh.matrixWorld);
    drawSmall(renderer, this.volumes.filter((v, i) => all || this.on[i]), camera, rect, this.on[0]); // the belt's march is dithered, and laying the half size into the picture takes that out
  }

  /** L: levels.js, flow: unit vector of the air in the body frame, ran: metres the air has run past. */
  update(L, flow, ran, tas) {
    const { aero, u, lo, hi } = this;
    const { wing, body, core, length } = aero;
    const sheet = L.wing > 0.02 && L.need < 2.1;
    const cores = core && L.core > 0.02;
    const belt = L.belt > 0.01;
    const torn = L.torn < TORN;
    const closing = L.torn < CLOSE;
    this.on[0] = belt || torn;
    this.on[1] = sheet || !!cores;
    this.mesh.visible = this.on[0] || this.on[1];
    if (!this.mesh.visible) return;
    const chord = wing[0][2] - wing[0][1];
    const tail = 1.8 * (0.35 + 0.25 * chord); // as sheet.js has it
    u.uFlow.value.copy(flow);
    u.uSheet.value.set(sheet ? 6 * L.wing : 0, tail, ran); // thin and dense
    // Air at the edge of stalling is never quiet: the sheet flutters, each wing for itself.
    const turn = (2 * Math.PI * ran) / RUNS;
    const flutter = (a) => L.need * (1 + 0.07 * Math.sin(573 * turn + a) + 0.05 * Math.sin(1038 * turn + 2 * a));
    u.uNeed.value.set(flutter(0), flutter(2.1));
    const shock = (at) => body[2] + at * length;
    if (closing) {
      // At Mach 1 the shock runs to the tail and the hoop closes behind it like an iris, with all its water in ever less room.
      const c = smooth(0, 1, L.torn / CLOSE);
      u.uBelt.value.set(L.tornSigma * (2.4 + 2 * c) * (1 - smooth(0.45, 0.95, c)), shock(L.tornAt + (1.0 - L.tornAt) * c), Math.max(L.tornR * aero.span * (1 - 0.86 * c), body[0] * 0.8), 0);
    } else u.uBelt.value.set(belt ? L.belt : 0, shock(L.beltAt), Math.max(L.beltR * aero.span, body[0] * 2.4), 0);
    // The rest of it stays where it was: at first it still clings, then the aircraft is out of it.
    const age = L.torn / TORN;
    const slip = tas * (L.torn - 0.07 * (1 - Math.exp(-L.torn / 0.07)));
    u.uTorn.value.set(torn ? L.tornSigma * 2.2 * (1 - age) : 0, shock(L.tornAt) + slip, L.tornR * aero.span * (1 + 0.9 * smooth(0, 1, age)), 0.75 * age);
    // As tight as it goes: the pixels in it are what the march costs.
    lo[0] = -wing[2][0] - 0.2; hi[0] = wing[2][0] + 0.2;
    lo[1] = Math.min(wing[0][3], wing[2][3]) - 0.6; hi[1] = Math.max(body[1], wing[2][3]) + 0.4 + 0.08 * chord;
    lo[2] = core ? core[2] : wing[0][1]; hi[2] = Math.max(wing[0][2], wing[2][2]) + tail;
    if (cores) {
      const lift = 0.35 * flow.y;
      u.uCoreFrom.value.w = 0.4 * L.core;
      u.uCoreTo.value.z = core[4] + 5 - L.burst * (core[4] - core[2]) * 0.8;
      u.uCoreTo.value.w = lift;
      const end = u.uCoreTo.value.z + 3;
      lo[2] = Math.min(lo[2], core[2] - 0.4); hi[2] = Math.max(hi[2], end); hi[1] = Math.max(hi[1], core[1] + lift * (end - core[2]) + 0.8);
    } else u.uCoreFrom.value.w = 0;
    for (const b of [u.uBelt.value, u.uTorn.value]) {
      if (b.x <= 0) continue;
      const wide = 1.32 * b.z;
      lo[0] = Math.min(lo[0], -wide); hi[0] = Math.max(hi[0], wide); lo[1] = Math.min(lo[1], -wide); hi[1] = Math.max(hi[1], wide);
      lo[2] = Math.min(lo[2], b.y - 0.38 * length); hi[2] = Math.max(hi[2], b.y + 4);
    }
    u.uLo.value.fromArray(lo);
    u.uHi.value.fromArray(hi);
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); for (const v of this.volumes) v.material.dispose(); }
}
