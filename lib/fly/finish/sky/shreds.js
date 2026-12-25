import { CustomBlending, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Vector4, ZeroFactor } from 'three';
import { CLOUD_FIELD_GLSL, CLOUD_LIGHT_GLSL, CLOUD_SHADE_GLSL } from './cloud-glsl.js';
import { random } from './cloud-map.js';

const COUNT = 380, BOX = [170, 100, 170], AHEAD = 66; // metres round the eye, its middle ahead of it
const box = `vec3(${BOX.map((v) => v.toFixed(1)).join()})`;
const mod = (v, n) => ((v % n) + n) % n;

const VERTEX = /* glsl */ `
precision highp sampler3D;
${CLOUD_FIELD_GLSL}
${CLOUD_SHADE_GLSL}
${CLOUD_LIGHT_GLSL}
attribute vec4 aShred;                // place in the box 0..1, size
uniform vec4 uSkyCurve;               // the eye's height over the bases in w
uniform vec3 uFrom,uMiddle;           // where the air stands against the box; the box's middle from the eye (true metres)
uniform vec4 uGo;                     // the way through the air, its speed (m/s)
uniform float uScale,uFlash;          // scene units a metre; the aircraft's strobes
varying vec2 vAt;varying vec4 vShred;varying vec2 vPart;
void main(){
  vec3 p=mod(aShred.xyz*${box}+uFrom,${box})-.5*${box}+uMiddle;
  float far=length(p);
  vShred=vec4(0.);vAt=position.xy*2.;gl_Position=vec4(2.,2.,2.,1.);
  vec3 q=vec3(uSkyAir.x+p.x,uSkyCurve.w+p.y,uSkyAir.y+p.z);
  // Only where the cloud itself has cloth: thick in its torn rim, thinner deep inside where all is grey.
  skyDensity(q,8.,2);
  float cloth=smoothstep(-34.,14.,cInside)*mix(1.,.6,smoothstep(50.,170.,cInside))*smoothstep(.34,.69,cFine);
  float shown=cloth*(1.-smoothstep(80.,130.,far))*smoothstep(8.,30.,far)*(.45+.55*aShred.w);
  if(shown<.01)return;
  vec2 shade=skyShade(vec3(p.x,q.y,p.z)+uSkyKey*30.);
  skyLook(dot(p/far,uSkyKey));
  vec3 light=skyLight(shade.x+.55*smoothstep(0.,60.,cInside),shade.y,q.y)*1.9+skyCityLight(p.xz,q.y);
  float wide=3.4+7.5*aShred.w*aShred.w,reach=wide*(3.4+3.*fract(aShred.w*17.))+uGo.w*.05;
  vec3 side=normalize(cross(uGo.xyz,p)+1e-5);
  vPart=vec2(fract(aShred.w*31.7),fract(aShred.x*13.3))*7.;
  // Inside, the eye is used to the grey; toward the sun it is still warm there (MARCH_FRAGMENT, grey).
  const vec3 LUM=vec3(.2126,.7152,.0722);float sunward=.5+.5*dot(p/far,uSkyKey);sunward*=sunward*sunward;
  vec3 hue=mix(vec3(1.),uSkySunBase/max(dot(uSkySunBase,LUM),1e-4),.45*sunward);
  vShred=vec4(mix(light,dot(light,LUM)*hue,.85*uSkyMurk.x)*mix(.62,1.25,fract(aShred.w*9.7))*(1.+uFlash),.42*shown);
  p+=uGo.xyz*position.y*reach+side*position.x*wide*2.;
  gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p*vec3(uScale,1.,uScale),1.);
}`;
const FRAGMENT = /* glsl */ `
precision highp sampler3D;
uniform highp sampler3D uSkyNoise;
varying vec2 vAt;varying vec4 vShred;varying vec2 vPart;
void main(){
  float body=(1.-vAt.x*vAt.x)*(1.-vAt.y*vAt.y);
  float torn=texture(uSkyNoise,vec3(vAt.x*.07,vAt.y*.10,0.)+vec3(vPart,.3)).b*.6+texture(uSkyNoise,vec3(vAt.x*.21,vAt.y*.26,.5)+vec3(vPart.yx,.7)).b*.4;
  float a=vShred.a*smoothstep(.22,.80,torn)*body*body;
  if(a<.004)discard;
  gl_FragColor=vec4(vShred.rgb*a,a);
}`;

/**
 * Shreds of mist that stream past the eye in and round a cloud. Inside, all is one grey: speed is only seen in what
 * passes close by, and that is finer and faster than the march can draw. They ask the same field and the same light
 * as the cloud, so none hangs in clear air. One draw on the finished picture (toNative).
 */
export class Shreds {
  /** pass: SkyPass, for its uniforms. */
  constructor(pass) {
    this.pass = pass;
    const g = new InstancedBufferGeometry(), r = random(31), u = pass.uniforms;
    g.setAttribute('position', new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aShred', new InstancedBufferAttribute(Float32Array.from({ length: COUNT * 4 }, r), 4));
    const shared = Object.fromEntries(['uSkyMap', 'uSkyTops', 'uSkyLand', 'uSkyLandAt', 'uSkyAlps', 'uSkyScrap', 'uSkyNoise', 'uSkyShade', 'uSkyCity', 'uSkyCityAt', 'uSkyLayer', 'uSkyLean', 'uSkyCell', 'uSkyAnvil', 'uSkyShadeAt', 'uSkyAir', 'uSkyMood', 'uSkyGloom', 'uSkyMurk', 'uSkyKey', 'uSkySunBase', 'uSkySunTop', 'uSkyDome', 'uSkyGround', 'uSkyGlow', 'uSkyCurve'].map((n) => [n, u[n]]));
    this.uniforms = { ...shared, uFrom: { value: new Vector3() }, uMiddle: { value: new Vector3() }, uGo: { value: new Vector4(0, 0, -1, 0) }, uScale: { value: 1 }, uFlash: { value: 0 } };
    this.mesh = new Mesh(g, new ShaderMaterial({
      name: 'sky-shreds', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, // alpha is IMAGE's
    }));
    this.mesh.name = 'sky-shreds';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    g.instanceCount = COUNT;
    this.eye = null;
    this.go = [0, 0, 0];
  }

  /** near: how close the eye is to cloud, 0..1. */
  update(field, camera, anchor, near, dt) {
    const k = field.k, air = field.airOf(camera.position.x + anchor.x, camera.position.z + anchor.z), eye = [air[0], camera.position.y, air[1]], u = this.uniforms;
    const step = this.eye ? eye.map((v, i) => v - this.eye[i]) : [0, 0, 0], cut = Math.hypot(...step) > 60;
    this.eye = eye;
    if (dt > 0 && !cut) this.go = this.go.map((v, i) => v + (step[i] / dt - v) * Math.min(1, dt * 10));
    const speed = Math.hypot(...this.go);
    this.mesh.visible = near > 0.01 && speed > 5;
    if (!this.mesh.visible) return;
    const m = camera.matrixWorld.elements, n = Math.hypot(m[8] / k, m[9], m[10] / k), middle = [(-m[8] / k / n) * AHEAD, (-m[9] / n) * AHEAD, (-m[10] / k / n) * AHEAD];
    u.uMiddle.value.fromArray(middle);
    u.uFrom.value.fromArray(eye.map((v, i) => mod(-v - middle[i] + BOX[i] / 2, BOX[i])));
    u.uGo.value.set(...this.go.map((v) => v / speed), speed);
    u.uScale.value = k;
    u.uFlash.value = 0.9 * field.flash;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
