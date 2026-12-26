import { CircleGeometry, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three';

/**
 * A turning propeller as the eye and a shutter see it: the share of the disc
 * the blades cover at each radius, a slow beat of the blade count, the painted
 * tips as a ring, and the sun caught where the blades stand across the light.
 */
const vertexShader = /* glsl */ `
varying vec2 vP;
varying vec3 vN, vV;
void main(){
  vP = position.xy;
  vec4 p = modelViewMatrix * vec4(position, 1.);
  vN = normalMatrix * vec3(0., 0., 1.);
  vV = -p.xyz;
  gl_Position = projectionMatrix * p;
}`;
const fragmentShader = /* glsl */ `
uniform float uBlades, uTurn, uGain, uBlur;
uniform vec3 uSunBody, uSun, uSky;
varying vec2 vP;
varying vec3 vN, vV;
void main(){
  float r = length(vP);
  if (r > 1.) discard;
  float edge = 1. - smoothstep(.985, 1., r), a = atan(vP.y, vP.x) + uTurn;
  float cover = mix(.42, .13, smoothstep(.12, .75, r)) * edge * (.78 + .22 * cos(a * uBlades)) * smoothstep(.10, .20, r);
  float tip = smoothstep(.925, .94, r);
  vec3 paint = mix(vec3(.022), vec3(.50, .33, .02), tip);
  // blades lie along the radius: they flash where the light comes from square to it
  float flash = pow(max(0., 1. - abs(dot(normalize(uSunBody.xy + 1e-4), vP / max(r, .05)))), 14.) * length(uSunBody.xy);
  vec3 light = paint * (uSun * (.22 + .3 * abs(uSunBody.z)) + uSky * .5) * .318 + uSun * flash * .035;
  float slant = 1. / max(.35, abs(dot(normalize(vN), normalize(vV))));
  float alpha = clamp(1. - pow(1. - cover, slant), 0., .8) * uBlur;
  gl_FragColor = vec4(light * alpha * uGain, alpha);
}`;

export class PropDisc {
  constructor({ pos, radius, blades }) {
    this.uniforms = { uBlades: { value: blades }, uTurn: { value: 0 }, uGain: { value: 1 }, uBlur: { value: 0 }, uSunBody: { value: new Vector3() }, uSun: { value: new Vector3() }, uSky: { value: new Vector3() } };
    this.mesh = new Mesh(new CircleGeometry(1, 72), new ShaderMaterial({ name: 'hero-prop', vertexShader, fragmentShader, uniforms: this.uniforms, transparent: true, depthWrite: false, premultipliedAlpha: true, side: DoubleSide, forceSinglePass: true }));
    this.mesh.name = 'hero-prop';
    this.mesh.position.fromArray(pos);
    this.mesh.scale.setScalar(radius);
    this.mesh.renderOrder = 4;
    this.mesh.frustumCulled = false;
  }

  /** blur 0..1, sun direction in the body's axes, light from runtime.sky */
  update(blur, dt, sunBody, light, gain) {
    const u = this.uniforms;
    u.uBlur.value += (blur - u.uBlur.value) * (1 - Math.exp(-dt * 5));
    u.uTurn.value = (u.uTurn.value - dt * 1.7) % (2 * Math.PI);
    u.uSunBody.value.copy(sunBody);
    u.uSun.value.fromArray(light.sun);
    u.uSky.value.fromArray(light.sky);
    u.uGain.value = gain;
    this.mesh.visible = u.uBlur.value > 0.01;
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
