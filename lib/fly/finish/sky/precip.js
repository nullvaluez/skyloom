import { CustomBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, Vector3, Vector4, ZeroFactor } from 'three';
import { glare } from '../image/api.js';
import { random } from './cloud-map.js';

const COUNT = 20000, SIDE = 18, AHEAD = 7; // drops in a cube of SIDE metres that goes with the eye, its middle AHEAD of it
const WIDER = 6; // four in ten are strings of drops in a cube so many times as large: rain is seen before a lamp a hundred metres off
const mod = (v, n) => ((v % n) + n) % n;

const VERTEX = /* glsl */ `
attribute vec4 aDrop; // place in the cube 0..1, size
uniform vec3 uFrom;   // where the air stands against the cubes (m)
uniform vec3 uMiddle; // the near cube's middle from the eye, true metres
uniform vec3 uStreak; // how far a drop moves past the eye while the shutter is open (m)
uniform float uShort; // snow is seen near the glass only: farther out it is white air (pass-glsl.js)
uniform vec4 uLook;   // width (m), radian of a pixel, metres nearer than which nothing is drawn, scene units a metre
uniform sampler2D uGlare;uniform vec2 uShow; // the last picture, its light spread wide; how much of it a drop shows, how much further cube there is
varying vec2 vAt;varying float vA;varying vec3 vBehind;
void main(){
  float string=step(.6,fract(aDrop.w*37.)),side=${SIDE.toFixed(1)}*mix(1.,${WIDER.toFixed(1)},string);
  vec3 middle=uMiddle*mix(1.,${(WIDER * 0.85).toFixed(2)},string),p=mod(aDrop.xyz*side+uFrom-middle+.5*side,side)-.5*side+middle;
  float far=length(p),reach=length(uStreak)*mix(1.,2.2,string),wide=uLook.x*(.6+.8*aDrop.w)*mix(1.,7.,string),drawn=max(wide,far*uLook.y*1.25);
  vec4 at=projectionMatrix*viewMatrix*vec4(cameraPosition+p*vec3(uLook.w,1.,uLook.w),1.);
  // A drop is a lens: it gathers what shines behind it from all round. So rain is seen before lamps and lit windows, and nowhere else at night.
  vBehind=at.w>0.?textureLod(uGlare,clamp(at.xy/at.w*.5+.5,0.,1.),0.).rgb*uShow.x:vec3(0.);
  vec3 axis=reach>1e-4?normalize(uStreak):vec3(0.,1.,0.),over=normalize(cross(axis,p)+1e-5);
  p+=axis*position.y*max(reach*(.55+.6*aDrop.w),drawn)+over*position.x*drawn;
  vAt=position.xy*2.;
  vA=wide/drawn*smoothstep(uLook.z,uLook.z*2.6,far)*(1.-smoothstep(.42*side*uShort,.72*side*uShort,far))*mix(1.,uShow.y,string);
  gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p*vec3(uLook.w,1.,uLook.w),1.);
}`;
const FRAGMENT = /* glsl */ `
uniform vec4 uLight; // the light in a drop, how solid it is
varying vec2 vAt;varying float vA;varying vec3 vBehind;
void main(){
  float a=vA*uLight.a*(1.-vAt.x*vAt.x)*(1.-vAt.y*vAt.y);
  if(a<.002)discard;
  gl_FragColor=vec4((uLight.rgb+vBehind)*a,a);
}`;

/**
 * Rain and snow round the eye. A drop is as long as it moves past the eye in a
 * hundredth of a second: threads that fall when one stands, darts out of the point
 * one flies to at speed. One draw, on the finished picture (toNative), and only
 * where it falls: under a dark base (state.js air.rain, air.snow).
 */
export class Precip {
  constructor() {
    const g = new InstancedBufferGeometry(), r = random(7);
    g.setAttribute('position', new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aDrop', new InstancedBufferAttribute(Float32Array.from({ length: COUNT * 4 }, r), 4));
    this.uniforms = { uFrom: { value: new Vector3() }, uMiddle: { value: new Vector3() }, uStreak: { value: new Vector3() }, uLook: { value: new Vector4(0.004, 0.0006, 0.8, 1) }, uLight: { value: new Vector4() }, uGlare: glare, uShow: { value: new Vector2() }, uShort: { value: 1 } };
    this.mesh = new Mesh(g, new ShaderMaterial({
      name: 'sky-precip', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, // alpha is IMAGE's
    }));
    this.mesh.name = 'sky-precip';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.eye = null; // absolute, scene units
    this.at = [0, 0, 0]; // the eye's way through the air, true metres
    this.speed = [0, 0, 0];
    this.fallen = [0, 0, 0];
    this.clock = 0;
  }

  /** air, light: runtime.sky. inside: the eye sits in a cabin. */
  update({ air, light, windX, windZ, field }, camera, anchor, k, heightPx, inside, dt) {
    const snow = air.snow > air.rain, amount = snow ? air.snow : air.rain, u = this.uniforms, eye = [camera.position.x + anchor.x, camera.position.y, camera.position.z + anchor.z];
    this.mesh.visible = amount > 0.01;
    const step = this.eye ? [(eye[0] - this.eye[0]) / k, eye[1] - this.eye[1], (eye[2] - this.eye[2]) / k] : [0, 0, 0], cut = !this.eye || Math.hypot(...step) > 60;
    this.eye = eye;
    if (!this.mesh.visible || dt <= 0) return;
    const drop = [windX, snow ? -1.4 : -8.5, windZ], sway = snow ? 0.35 : 0, whole = SIDE * WIDER;
    this.clock = (this.clock + dt) % 628;
    for (let i = 0; i < 3; i++) {
      if (!cut) { this.at[i] = mod(this.at[i] + step[i], whole); this.speed[i] += (step[i] / dt - this.speed[i]) * Math.min(1, dt * 12); }
      this.fallen[i] = mod(this.fallen[i] + drop[i] * dt, whole);
    }
    const m = camera.matrixWorld.elements, n = Math.hypot(m[8] / k, m[9], m[10] / k), mid = [(-m[8] / k / n) * AHEAD, (-m[9] / n) * AHEAD, (-m[10] / k / n) * AHEAD];
    u.uMiddle.value.fromArray(mid);
    u.uFrom.value.set(...[0, 1, 2].map((i) => mod(this.fallen[i] - this.at[i] + (i === 1 ? 0 : sway * Math.sin(this.clock * (1.1 + 0.3 * i))), whole)));
    // Short and soft: a long thread reads as a scratch on the glass, and a thousand white ones as a flight through the stars.
    const v = drop.map((d, i) => d - this.speed[i]), shutter = Math.min(snow ? 0.009 : 0.014, (snow ? 0.15 : 0.5) / Math.max(1, Math.hypot(...v)));
    u.uStreak.value.fromArray(v).multiplyScalar(shutter);
    u.uShort.value = snow ? 0.6 : 1;
    u.uLook.value.set(snow ? 0.0075 : 0.0045, (2 * Math.tan((camera.fov * Math.PI) / 360)) / heightPx, inside ? 2.2 : 1.6, k);
    // By day a drop shows the sky behind it upside down: a little of everything that is bright. By night the lamps, and for a blink the strobes.
    const share = snow ? 0.3 : 0.2, dark = field.dark, gust = 0.8 + 0.25 * Math.sin(this.clock * 0.41) * Math.sin(this.clock * 0.173 + 1);
    u.uLight.value.set(...light.horizon.map((h, i) => h * (snow ? 0.75 : 0.55) + light.sky[i] * share + light.sun[i] * air.sunEye * 0.03 + 0.1 * field.flash), snow ? 0.5 : 0.42 + 0.33 * dark);
    u.uShow.value.set((snow ? 0.6 : 3.5) * dark, inside || snow ? 0 : 0.35 + 0.65 * dark);
    this.mesh.geometry.instanceCount = Math.round(COUNT * (snow ? 0.55 : 1) * Math.min(1, (0.2 + 0.8 * amount ** 0.7) * gust));
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
