import { CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Vector4, ZeroFactor } from 'three';
import { frameData } from '../../image/frame-block.js';
import { clamp, mix, smooth } from '../calc.js';

/**
 * The air right before one's face: one's breath in the cold, and what floats in a low sun, a few specks that show only against it. Rain and snow are
 * the sky's own (sky/precip.js) and fall round the eye there as here. Drawn on the finished picture (image/api.js toNative), one draw each.
 */
const PUFFS = 7, SPECKS = 170, BOX = 5; // discs of a breath; specks in a cube of so many metres round the eye
export const BREATH = { every: [4.2, 2.1], out: [1.3, 0.8], stays: 1.15, cold: [8, -2], wide: [0.016, 0.075, 0.03], thick: 0.05 }; // s from one to the next, standing and running; s one breathes out; s it is seen; C: where it begins to show, where it is thickest; m wide a puff is, at the mouth and as it goes; how much of the view one hides at most: a wisp under one's nose, no mist before one's eyes
const blend = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }; // alpha is IMAGE's
const quad = (n, size) => { const g = new InstancedBufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); let s = 11; const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; g.setAttribute('aOne', new InstancedBufferAttribute(Float32Array.from({ length: n * size }, r), size)); g.instanceCount = n; return g; };

const PUFF_VERTEX = /* glsl */ `
attribute vec4 aOne;uniform vec4 uMouth,uAir;uniform vec3 uAhead; // the mouth from the eye (m), s since it opened; the air that goes by (m/s), units a metre; where the face looks
varying vec2 vAt;varying float vA;
void main(){
  float born=aOne.w*OUT,age=uMouth.w-born,k=clamp(age/STAYS,0.,1.);vAt=position.xy;vA=0.;gl_Position=vec4(2.,2.,2.,1.);
  if(age<=0.||k>=1.)return;
  float gone=.30*(1.-exp(-2.6*age)),wide=${BREATH.wide[0].toFixed(3)}+${BREATH.wide[1].toFixed(3)}*sqrt(k)+${BREATH.wide[2].toFixed(3)}*k;
  vec3 p=uMouth.xyz+uAhead*(.05+gone)+vec3(0.,.03*k*k-.04*k+.02*(aOne.y-.5),0.)+uAir.xyz*age*smoothstep(0.,.6,k)+(aOne.xyz-.5)*vec3(.09,.05,.09)*k;
  vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);r=normalize(r);u=normalize(u);
  p+=(r*position.x+u*position.y)*wide;vA=(1.-k)*(1.-k)*smoothstep(0.,.08,age);
  gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p*vec3(uAir.w,1.,uAir.w),1.);
}`;
const PUFF_FRAGMENT = /* glsl */ `
uniform vec4 uLight;varying vec2 vAt;varying float vA; // the light in it, how thick it is
void main(){float r=dot(vAt,vAt),a=uLight.a*vA*exp(-3.2*r)*(1.-smoothstep(.55,1.,r));if(a<.001)discard;gl_FragColor=vec4(uLight.rgb*a,a);}`;
const SPECK_VERTEX = /* glsl */ `
attribute vec4 aOne;uniform vec4 uFrom,uSun;uniform vec2 uPx; // where the air stands against the cube (m), s; toward the sun, units a metre; radians of a pixel, how much of it
varying vec2 vAt;varying float vA;
void main(){
  vec3 p=mod(aOne.xyz*${BOX.toFixed(1)}+uFrom.xyz+.13*sin(uFrom.w*(.3+aOne.yzx)+6.28*aOne.zxy),${BOX.toFixed(1)})-${(BOX / 2).toFixed(1)};float far=length(p),wide=max(.0011*(.6+aOne.w),.9*far*uPx.x);
  float toward=max(dot(p/max(far,1e-3),uSun.xyz),0.);vA=uPx.y*pow(toward,14.)*smoothstep(.35,.9,far)*(1.-smoothstep(1.6,2.45,far))*(.4+.6*sin(uFrom.w*(1.1+2.*aOne.w)+20.*aOne.x))*pow(.0011/wide,1.2);
  vAt=position.xy;gl_Position=vec4(2.,2.,2.,1.);if(vA<=0.002)return;
  vec4 at=projectionMatrix*viewMatrix*vec4(cameraPosition+p*vec3(uSun.w,1.,uSun.w),1.);at.xy+=position.xy*wide/far*vec2(projectionMatrix[0][0],projectionMatrix[1][1])*at.w;gl_Position=at;
}`;
const SPECK_FRAGMENT = /* glsl */ `
uniform vec3 uGlow;varying vec2 vAt;varying float vA;
void main(){float a=vA*(1.-smoothstep(.2,1.,dot(vAt,vAt)));if(a<.002)discard;gl_FragColor=vec4(uGlow*a,0.);}`;

/** Of a breath: { age: s since the mouth opened, or past its end, next: s to the next one }. Pure. */
export function breathe(b, dt, runs) { b.age += dt; b.next -= dt * mix(1, BREATH.every[0] / BREATH.every[1], runs); if (b.next <= 0) { b.next += BREATH.every[0]; b.age = 0; } return b; }
/** How thick it is at that cold, 0..1; wind tears it apart. */
export const mist = (airC, wind) => smooth(BREATH.cold[0], BREATH.cold[1], airC) * (1 - 0.65 * smooth(2, 9, wind));

export function createAir() {
  const f = (v) => Number(v).toFixed(3), puff = new Mesh(quad(PUFFS, 4), new ShaderMaterial({ name: 'foot-breath', vertexShader: PUFF_VERTEX, fragmentShader: PUFF_FRAGMENT, defines: { OUT: f(BREATH.out[0]), STAYS: f(BREATH.stays) }, uniforms: { uMouth: { value: new Vector4(0, 0, 0, 99) }, uAir: { value: new Vector4(0, 0, 0, 1) }, uAhead: { value: new Vector3(0, 0, -1) }, uLight: { value: new Vector4() } }, depthTest: false, ...blend }));
  const speck = new Mesh(quad(SPECKS, 4), new ShaderMaterial({ name: 'foot-specks', vertexShader: SPECK_VERTEX, fragmentShader: SPECK_FRAGMENT, uniforms: { uFrom: { value: new Vector4() }, uSun: { value: new Vector4(0, 1, 0, 1) }, uPx: { value: { x: 0.001, y: 0 } }, uGlow: { value: new Vector3() } }, ...blend }));
  for (const m of [puff, speck]) { m.frustumCulled = false; m.visible = false; } puff.name = 'foot-breath'; speck.name = 'foot-specks';
  const breath = { age: 99, next: 1.5 }, way = [0, 0, 0], was = { x: 0, y: 0, z: 0, on: false }, mouth = new Vector3();
  const rest = () => { puff.visible = speck.visible = false; was.on = false; };
  return {
    meshes: [puff, speck], breath,
    /** eye: { x, y, z } absolute, look: { yaw, pitch }, vel: the walker's m/s, runs 0..1 */
    update({ eye, yaw, pitch, vel, runs, down, place, wind, k, dt, linePx, fov }) {
      if (!(down > 0.02)) { rest(); return; }
      const { sunE, amb, sunDir } = frameData, on = was.on, dx = on ? (eye.x - was.x) / k : 0, dy = on ? eye.y - was.y : 0, dz = on ? (eye.z - was.z) / k : 0, jump = Math.hypot(dx, dy, dz) > 4; Object.assign(was, { x: eye.x, y: eye.y, z: eye.z, on: true });
      // ---- his breath
      const thick = down * mist(place.airC, wind.speed) * (1 - 0.7 * place.rain); if (thick > 0.02) breathe(breath, dt, runs); else breath.age = 99;
      puff.visible = breath.age < BREATH.stays + BREATH.out[0] && thick > 0.02;
      if (puff.visible) {
        const u = puff.material.uniforms, s = Math.sin(yaw), c = Math.cos(yaw), p = Math.min(0.35, pitch) * 0.7 - 0.12, ahead = u.uAhead.value.set(s * Math.cos(p), Math.sin(p), -c * Math.cos(p)); mouth.copy(ahead).multiplyScalar(0.16); mouth.y -= 0.085;
        u.uMouth.value.set(mouth.x, mouth.y, mouth.z, breath.age); u.uAir.value.set(wind.x * 0.35 - (vel?.x ?? 0), 0, wind.z * 0.35 - (vel?.z ?? 0), k);
        // Lit from all round, and through it when the sun stands before one.
        const toward = Math.max(0, s * sunDir[0] - c * sunDir[2]) ** 3; u.uLight.value.set(...[0, 1, 2].map((i) => (0.75 * (amb[i] + amb[4 + i]) * 0.5 + (0.16 + 0.5 * toward) * sunE[i] * (1 - 0.6 * place.walls)) / Math.PI), BREATH.thick * thick);
      }
      // ---- what floats in the sun
      if (jump) way.fill(0); else { way[0] += wind.x * 0.25 * dt - dx; way[1] += -0.015 * dt - dy; way[2] += wind.z * 0.25 * dt - dz; } for (let i = 0; i < 3; i++) way[i] %= BOX;
      const lit = 0.2126 * sunE[0] + 0.7152 * sunE[1] + 0.0722 * sunE[2], much = down * smooth(0.5, 0.18, sunDir[1]) * smooth(0.02, 0.08, sunDir[1]) * smooth(0.4, 1.5, lit) * (1 - Math.min(1, place.rain + place.snows)) * smooth(-10, 6, place.airC) * smooth(9, 3, wind.speed) * (1 - 0.7 * place.roof);
      speck.visible = much > 0.02; if (speck.visible) { const u = speck.material.uniforms; u.uFrom.value.set(way[0], way[1], way[2], (u.uFrom.value.w + dt) % 628); u.uSun.value.set(sunDir[0], sunDir[1], sunDir[2], k); u.uPx.value.x = (clamp(fov, 20, 90) * Math.PI) / 180 / Math.max(1, linePx); u.uPx.value.y = 0.55 * much; u.uGlow.value.set(sunE[0], sunE[1], sunE[2]).multiplyScalar(0.5); }
    },
    rest,
    dispose() { for (const m of [puff, speck]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
