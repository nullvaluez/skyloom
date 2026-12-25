import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3, Vector4 } from 'three';
import { picture } from '../image/skylight.js';
import { LAMP_AIR } from './lamps.js';

/**
 * Light in the murk: in cloud, rain and mist the burner, the strobes and the beacons light the air they stand in. For a
 * lamp in an even haze the light that reaches the eye along a ray has a closed form (strength over the ray's distance
 * from the lamp, times the angle it is seen under), so one quad does for all of them.
 */
const MOST = 6;
const REACH = 32; // m from the aircraft it is drawn to at most
const FAINT = 0.015; // what the eye no longer sees of it

const vertexShader = /* glsl */ `
uniform vec3 uAt; uniform float uReach; varying vec3 vRay;
void main(){ vec4 mv = viewMatrix * modelMatrix * vec4(uAt, 1.); mv.z = min(mv.z, -2.); mv.xy += position.xy * 1.5 * uReach * length(viewMatrix[1].xyz); gl_Position = projectionMatrix * mv; vRay = mv.xyz; }`;
const fragmentShader = /* glsl */ `
uniform vec4 uLamp[${MOST}]; uniform vec3 uColour[${MOST}]; uniform float uThick, uReach; // view space metres and strength; extinction a metre; m from the lamp it goes to
varying vec3 vRay;
void main(){
  vec3 d = normalize(vRay), sum = vec3(0.);
  for (int i = 0; i < ${MOST}; i++) {
    float w = uLamp[i].w; if (w <= 0.) continue;
    float along = dot(uLamp[i].xyz, d), h = max(length(uLamp[i].xyz - d * along), .35), a = 1.5708 + atan(along, h); // from the eye to behind the lamp
    sum += uColour[i] * w * a * max(1. / h - 1. / uReach, 0.) * exp(-uThick * (length(uLamp[i].xyz) + 1.6 * h));
  }
  gl_FragColor = vec4(sum * uThick, 1.);
}`;

export class Murk {
  constructor() {
    this.u = { uAt: { value: new Vector3() }, uThick: { value: 0 }, uReach: { value: 0 }, uLamp: { value: Array.from({ length: MOST }, () => new Vector4()) }, uColour: { value: Array.from({ length: MOST }, () => new Vector3()) } };
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.mesh = Object.assign(new Mesh(g, new ShaderMaterial({ name: 'effects-murk', uniforms: this.u, vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending })), { name: 'effects-murk', frustumCulled: false, visible: false, renderOrder: 8 });
    this.lamps = Array.from({ length: MOST }, () => ({ at: new Vector3(), on: 0 }));
    this.mesh.onBeforeRender = (renderer, scene, camera) => this.before(camera);
  }

  /**
   * matrix: the drawn aircraft; nozzles: their middle in body metres; fire 0..1: the burner; flashes: lamps.js, strobes and
   * beacons with their power this moment; night 0..1; gain: exposure of the buffer drawn into.
   */
  update(matrix, nozzles, fire, flashes, night, gain) {
    const thick = LAMP_AIR.uMist.value;
    const { lamps, u } = this;
    lamps.forEach((l) => { l.on = 0; });
    if (thick > 6e-4) {
      let i = 0;
      const put = (x, y, z, r, g, b, w) => { const l = lamps[i]; l.at.set(x, y, z).applyMatrix4(matrix); u.uColour.value[i].set(r, g, b); l.on = w * gain; i++; };
      // By day the daylight in the cloud drowns it.
      const burn = fire * night * picture.exposure ** -0.65;
      if (nozzles && burn > 0.02) { put(0, nozzles[0], nozzles[1] + 1.5, 1, 0.42, 0.09, 22 * burn); put(0, nozzles[0], nozzles[1] + 6, 1, 0.5, 0.2, 8 * burn); }
      for (const [x, y, z, r, g, b, w] of flashes ?? []) if (i < MOST && w > 0) put(x, y, z, r, g, b, (g > 0.5 ? 2 : 0.9) * w);
    }
    const strongest = Math.max(...lamps.map((l) => l.on)) * thick * Math.PI;
    const reach = Math.min(REACH, strongest / FAINT);
    this.mesh.visible = reach > 1.5;
    if (!this.mesh.visible) return;
    u.uAt.value.setFromMatrixPosition(matrix);
    u.uThick.value = thick;
    u.uReach.value = reach;
  }

  before(camera) {
    const { u, lamps, mesh } = this;
    const v = camera.matrixWorldInverse.elements;
    const k0 = Math.hypot(v[1], v[5], v[9]);
    lamps.forEach((l, i) => { const q = u.uLamp.value[i]; q.set(l.at.x, l.at.y, l.at.z, 1).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse).divideScalar(k0); q.w = l.on; });
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
