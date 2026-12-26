import { CircleGeometry, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { registerSkyOverlay } from '../../sky-overlay-pass.js';

/**
 * Propellers and rotors of live traffic: what the eye sees of blades that turn too fast to follow, all of them in one draw.
 * detailed-traffic.js hands every aircraft near enough to `add`; its shader takes the blades away while it flies.
 */
const CAP = 64;
const vertexShader = /* glsl */ `
attribute vec3 aDisc; // blades, how much of the light they take, opacity
uniform vec3 uSunDir;
varying vec2 vP;
varying vec3 vN, vV, vSunBody, vDisc;
void main(){
  mat3 b = mat3(normalize(instanceMatrix[0].xyz), normalize(instanceMatrix[1].xyz), normalize(instanceMatrix[2].xyz));
  vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.);
  vP = position.xy; vN = normalMatrix * b[2]; vV = -p.xyz; vSunBody = uSunDir * b; vDisc = aDisc;
  gl_Position = projectionMatrix * p;
}`;
const fragmentShader = /* glsl */ `
uniform float uTurn, uGain;
uniform vec3 uSun, uSky;
varying vec2 vP;
varying vec3 vN, vV, vSunBody, vDisc;
void main(){
  float r = length(vP);
  if (r > 1.) discard;
  float edge = 1. - smoothstep(.98, 1., r), a = atan(vP.y, vP.x) + uTurn;
  // A rotor is slim and slow: its blades still show as faint streaks. A propeller is an even grey.
  float beat = .5 + .5 * cos(a * vDisc.x), streak = mix(pow(beat, 9.) * 2.4 + .55, .78 + .44 * beat, smoothstep(.5, .9, vDisc.y));
  float cover = mix(.42, .14, smoothstep(.12, .75, r)) * vDisc.y * edge * streak * smoothstep(.04, .12, r);
  vec3 paint = mix(vec3(.022), vec3(.50, .40, .10), smoothstep(.93, .945, r));
  float flash = pow(max(0., 1. - abs(dot(normalize(vSunBody.xy + 1e-4), vP / max(r, .05)))), 14.) * length(vSunBody.xy);
  vec3 light = paint * (uSun * (.22 + .3 * abs(vSunBody.z)) + uSky * .5) * .318 + uSun * flash * .035 * vDisc.y;
  float slant = 1. / max(.35, abs(dot(normalize(vN), normalize(vV))));
  float alpha = clamp(1. - pow(1. - min(cover, .9), slant), 0., .8) * vDisc.z;
  gl_FragColor = vec4(light * alpha * uGain, alpha);
}`;

const local = new Matrix4();
const at = new Vector3();
const size = new Vector3();
const AXIS = { z: new Quaternion(), y: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2), x: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2) };

const uniforms = { uTurn: { value: 0 }, uGain: { value: 1 }, uSunDir: { value: new Vector3(0, 1, 0) }, uSun: { value: new Vector3() }, uSky: { value: new Vector3() } };
/** Once a frame. light: runtime.sky.light; gain: exposure of whoever draws the discs. */
export function lightDiscs(light, gain, dt) {
  const day = light.sunDir[1] > -0.02;
  uniforms.uTurn.value = (uniforms.uTurn.value - dt * 1.7) % (2 * Math.PI);
  uniforms.uSunDir.value.fromArray(day ? light.sunDir : light.moonDir);
  uniforms.uSun.value.fromArray(day ? light.sun : light.moon);
  uniforms.uSky.value.fromArray(light.sky);
  uniforms.uGain.value = gain;
}

export class TrafficDiscs {
  constructor(parent) {
    const geometry = new CircleGeometry(1, 48);
    this.disc = new InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
    geometry.setAttribute('aDisc', this.disc);
    this.mesh = new InstancedMesh(geometry, new ShaderMaterial({ name: 'traffic-discs', vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, premultipliedAlpha: true, side: DoubleSide, forceSinglePass: true }), CAP);
    this.mesh.name = 'traffic-discs';
    this.mesh.renderOrder = 4;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    parent.add(this.mesh);
    this.off = registerSkyOverlay(this.mesh); // drawn after the clouds
  }

  begin() { this.n = 0; }

  put(body, x, y, z, axis, radius, blades, weight, opacity) {
    if (this.n >= CAP || opacity < 0.02) return;
    this.mesh.setMatrixAt(this.n, local.compose(at.set(x, y, z), AXIS[axis], size.set(radius, radius, radius)).premultiply(body));
    this.disc.setXYZ(this.n++, blades, weight, opacity);
  }

  /** One aircraft in its pose: layout from fleet-layout.js, state.load 1 in the air and .12 on its wheels. */
  add(layout, body, variant, state, opacity) {
    const share = opacity * Math.min(1, Math.max(0, (state.load - 0.5) * 4));
    if (share <= 0) return;
    const { rotor, tailRotor, engines } = layout;
    if (rotor) {
      this.put(body, 0, rotor.y, rotor.z, 'y', rotor.r, 3, 0.34, share);
      this.put(body, tailRotor.x, tailRotor.y, tailRotor.z, 'x', tailRotor.r, 2, 0.7, share);
    } else for (const e of engines) if (e.propD && (e.variant == null || e.variant === variant)) this.put(body, e.x, e.y, e.z - e.len / 2 - 0.15, 'z', e.propD / 2, e.blades || 3, 1, share);
  }

  /** Uploads what was put; true if there is anything to draw. */
  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) for (const a of [this.mesh.instanceMatrix, this.disc]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
    return this.n > 0;
  }

  dispose() { this.off(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
