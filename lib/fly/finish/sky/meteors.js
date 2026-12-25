import { BufferGeometry, CustomBlending, DoubleSide, Float32BufferAttribute, Mesh, OneFactor, ShaderMaterial, Vector3, Vector4, ZeroFactor } from 'three';
import { citySky } from '../../city-night.js';
import { equatorialToScene, localSiderealRad } from '../../night-sky.js';
import { random } from './cloud-map.js';

const DEG = Math.PI / 180;
// Day of the year at its height, how many days it lasts, meteors an hour under a perfect sky, where they come from (hours, degrees).
const SHOWERS = [[3.6, 0.6, 110, 15.3, 49.5], [112.5, 1.4, 18, 18.1, 33], [126, 6, 50, 22.5, -1], [224.8, 1.8, 100, 3.2, 58], [294.5, 4, 20, 6.35, 15.6], [321.5, 1.2, 15, 10.2, 21.6], [348.1, 1.1, 140, 7.5, 32.3], [356.6, 1, 10, 14.5, 75.3]];
const STRAYS = 14, KIND = 3; // an hour; and one sees a little more often what is worth seeing

const VERTEX = /* glsl */ `
uniform vec3 uHead,uTail; // directions, true frame
uniform vec4 uLook;       // width (radian), scene units a metre, light, -
uniform sampler2D uCloudLight;
varying vec2 vAt;varying float vLight;
void main(){
  vec3 d=mix(uTail,uHead,position.x),side=normalize(cross(uHead-uTail,d));
  d=normalize(d+side*position.y*uLook.x*6.);
  vec4 at=projectionMatrix*viewMatrix*vec4(cameraPosition+d*vec3(uLook.y,1.,uLook.y)*1000.,1.);
  float T=textureLod(uCloudLight,clamp(at.xy/max(at.w,1e-6)*.5+.5,0.,1.),0.).a;
  vAt=vec2(position.x,position.y*6.);vLight=uLook.z*T*T;
  #ifdef USE_REVERSED_DEPTH_BUFFER
  gl_Position=vec4(at.xy,0.,at.w);
  #else
  gl_Position=vec4(at.xy,at.w,at.w);
  #endif
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vAt;varying float vLight;
void main(){
  // A head of white fire, green behind it, and a tail that is gone at once.
  float thin=mix(.35,1.,vAt.x),a=exp(-vAt.y*vAt.y/(thin*thin)*1.4)*pow(vAt.x,2.2);
  gl_FragColor=vec4(mix(vec3(.45,.95,.62),vec3(1.,.97,.90),smoothstep(.72,.98,vAt.x))*a*vLight,1.);
}`;

/** Shooting stars: a few strays an hour, and the great showers in their nights, out of the place in the sky they are named after. */
export class Meteors {
  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.uniforms = { uHead: { value: new Vector3() }, uTail: { value: new Vector3() }, uLook: { value: new Vector4() }, uCloudLight: { value: null } };
    this.mesh = new Mesh(g, new ShaderMaterial({
      name: 'sky-meteor', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, // alpha is IMAGE's
    }));
    this.mesh.name = 'sky-meteor';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.random = random(Date.now() & 0xffff);
    this.age = this.lasts = 0;
    this.from = new Vector3();
    this.way = new Vector3();
  }

  /** How many an hour cross the whole sky now, and the shower they belong to (null: strays only). */
  rate(timeMs, latDeg, lonDeg) {
    const date = new Date(timeMs), day = (timeMs - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400000 + 1;
    let most = 0, shower = null;
    for (const s of SHOWERS) {
      const off = Math.min(Math.abs(day - s[0]), 365.25 - Math.abs(day - s[0])), n = s[2] * Math.exp(-((off / s[1]) ** 2));
      if (n <= most) continue;
      const up = equatorialToScene(s[3] * 15 * DEG, s[4] * DEG, localSiderealRad(timeMs, lonDeg), latDeg * DEG, this.from).y;
      if (up > 0.05 && n * up > most) [most, shower] = [n * up, this.from.toArray()];
    }
    return { an_hour: STRAYS + most, shower: most > STRAYS ? shower : null };
  }

  /** el: the sun in degrees; camera: they fall where one looks. */
  update({ el, timeMs, latDeg, lonDeg, k, lines, still, dt }, camera, pass) {
    const u = this.uniforms, r = this.random;
    if (this.age < this.lasts) {
      this.age += dt;
      const t = this.age / this.lasts, go = this.length * t, glow = Math.sin(Math.min(1, t * 1.25) * Math.PI) ** 0.8;
      const at = (out, a) => out.copy(this.from).multiplyScalar(Math.cos(a)).addScaledVector(this.way, Math.sin(a));
      at(u.uHead.value, go);
      at(u.uTail.value, Math.max(0, go - 0.09 - 0.5 * this.length));
      u.uLook.value.set(((2 * Math.tan((camera.fov * Math.PI) / 360)) / lines) * 1.1, k, this.power * glow, 0);
      this.mesh.visible = t < 1;
      return;
    }
    this.mesh.visible = false;
    if (el > -10 || still || dt <= 0 || !pass?.uniforms.uCloudLight.value) return;
    // A quarter of the sky is in view; the lights of a city drown the faint ones.
    const { an_hour, shower } = this.rate(timeMs, latDeg, lonDeg);
    if (r() > ((an_hour * KIND * 0.25) / 3600) * dt * (1 - 0.7 * citySky.strength)) return;
    const m = camera.matrixWorld.elements, ahead = new Vector3(-m[8] / k, 0, -m[10] / k).normalize(), turn = (r() - 0.5) * 1.5, up = 0.18 + 0.5 * r();
    this.from.set(ahead.x * Math.cos(turn) - ahead.z * Math.sin(turn), up, ahead.z * Math.cos(turn) + ahead.x * Math.sin(turn)).normalize();
    // Out of the radiant, or any way that leads down.
    if (shower) this.way.fromArray(shower).multiplyScalar(-1);
    else this.way.set(r() - 0.5, -0.25 - 0.5 * r(), r() - 0.5);
    this.way.addScaledVector(this.from, -this.way.dot(this.from)).normalize();
    this.length = 0.1 + 0.28 * r() ** 1.5;
    this.lasts = 0.28 + this.length * (0.9 + r());
    this.power = 0.35 + 3.2 * r() ** 3; // most are faint
    this.age = 0;
    u.uCloudLight.value = pass.uniforms.uCloudLight.value;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
