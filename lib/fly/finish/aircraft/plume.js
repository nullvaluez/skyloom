import { CylinderGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';

/**
 * The burner's flame: one draw for all engines, a short march through the jet
 * in the nozzle's own metres (z runs aft from the exit). An under-expanded jet
 * stands in cells of length L = 1.306 D sqrt(Mj^2 - 1): a white-gold Mach disk
 * in each, oblique shocks between them, a blue-violet body and an orange edge
 * that breaks up on its way back.
 */
const vertexShader = /* glsl */ `
attribute vec4 engine; // exit centre, exit radius
uniform float uLength;
varying vec3 vFrom, vAt;
varying float vR;
void main(){
  vR = engine.w;
  vec3 p = vec3(position.xy * vR * 1.55, position.z * (uLength + 1.2) - 1.2) + engine.xyz;
  vAt = p - engine.xyz;
  vFrom = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - engine.xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
const fragmentShader = /* glsl */ `
uniform float uTime, uLevel, uPulse, uLength, uCell, uGain;
varying vec3 vFrom, vAt;
varying float vR;
float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){
  vec3 o = vFrom, d = normalize(vAt - vFrom);
  float B = vR * 1.5, a = max(dot(d.xy, d.xy), 1e-5), b = dot(o.xy, d.xy), h = b * b - a * (dot(o.xy, o.xy) - B * B);
  if (h <= 0.) discard;
  h = sqrt(h);
  float reach = uLength * (.18 + .82 * uLevel), dz = abs(d.z) < 1e-4 ? 1e-4 : d.z;
  float t0 = max((-b - h) / a, 0.), t1 = (-b + h) / a, exit = -o.z / dz, tail = (reach - o.z) / dz;
  if (dz > 0.) { t0 = max(t0, exit); t1 = min(t1, tail); }
  else {
    t0 = max(t0, tail);
    // through the open nozzle the ray sees the burning duct; past its rim it ends at the exit plane
    t1 = min(t1, length(o.xy + d.xy * exit) < vR * .97 ? (-1.15 - o.z) / dz : exit);
  }
  if (t1 <= t0) discard;
  const float N = 30.;
  float dt = (t1 - t0) / N, t = t0 + dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  vec3 sum = vec3(0.); float veil = 0.;
  for (float i = 0.; i < N; i++, t += dt) {
    vec3 p = o + d * t;
    float r = length(p.xy) / vR, z = p.z / uCell, far = p.z / vR;
    if (p.z < 0.) { sum += vec3(1., .48, .17) * (.35 + .9 * exp(-pow((r - .62) / .13, 2.))) * exp(p.z * .9); continue; }
    float k = floor(z - .42), f = z - .42 - k, core = (.93 + .10 * cos(6.2832 * z) * exp(-z * .2)) * (1. - .5 * smoothstep(0., reach, p.z)), q = r / core;
    float fade = 1. - smoothstep(reach * .3, reach, p.z), decay = pow(.78, max(k, 0.)) * step(-.5, k);
    float n = noise(vec3(p.xy * 2.6 / vR, p.z * 1.6 - uTime * 17.));
    // the gas lights up in the Mach disk and cools behind it; the shocks cross between two disks
    float disk = smoothstep(0., .035, f) * exp(-f * 5.2) * exp(-pow(q / (.46 - .25 * f), 2.)) * decay;
    float cross_ = exp(-pow((q - .80 * abs(1. - 2. * f)) / .22, 2.)) * decay * step(q, 1.05);
    float body = exp(-q * q * 2.) * exp(-far * .085);
    float rim = exp(-pow((r - core - .012 * far) / (.13 + .014 * far), 2.)) * exp(-far * .12) * smoothstep(.25, .9, n + .35 * exp(-far * .4));
    sum += (vec3(1., .76, .47) * 7.5 * disk + vec3(1., .42, .30) * .30 * cross_ + vec3(.50, .36, .95) * .42 * body + vec3(1., .33, .10) * .66 * rim) * fade;
    veil += (.55 * body + .5 * rim + disk) * fade;
  }
  sum *= dt * (.93 + .07 * sin(uTime * 71.) * sin(uTime * 47.)) * (1. + 1.6 * uPulse) * smoothstep(0., .12, uLevel) * uGain;
  // Burning gas also hides a little of a bright sky, or the flame would vanish against it.
  gl_FragColor = vec4(sum, (1. - exp(-veil * dt * .42)) * smoothstep(0., .12, uLevel));
}`;

export class Plume {
  /** engines: [{ pos: [x, y, z] of the exit, radius }] in metres of the body */
  constructor(engines) {
    const tube = new CylinderGeometry(1, 1, 1, 20, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    const geometry = new InstancedBufferGeometry();
    geometry.index = tube.index;
    geometry.setAttribute('position', tube.attributes.position);
    geometry.setAttribute('engine', new InstancedBufferAttribute(Float32Array.from(engines.flatMap((e) => [...e.pos, e.radius])), 4));
    geometry.instanceCount = engines.length;
    this.radius = engines[0].radius;
    this.uniforms = { uTime: { value: 0 }, uLevel: { value: 0 }, uPulse: { value: 0 }, uLength: { value: 19 * this.radius }, uCell: { value: 1.5 }, uGain: { value: 1 } };
    this.mesh = new Mesh(geometry, new ShaderMaterial({
      name: 'hero-plume', vertexShader, fragmentShader, uniforms: this.uniforms, transparent: true, depthWrite: false, premultipliedAlpha: true,
    }));
    this.mesh.name = 'hero-plume';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 6;
    this.level = 0;
  }

  /** reheat 0..1 asked, mach, height in metres; gain = exposure of the buffer it is drawn into */
  update(reheat, mach, height, dt, gain) {
    const u = this.uniforms;
    if (reheat > 0.5 && this.level < 0.02 && dt > 0) u.uPulse.value = 1;
    u.uPulse.value *= Math.exp(-dt * 7);
    this.level = reheat > this.level ? Math.min(reheat, this.level + dt / 0.35) : Math.max(reheat, this.level - dt / 0.22);
    u.uLevel.value = this.level;
    u.uTime.value = (u.uTime.value + dt) % 64;
    const ratio = Math.min(9, 3.4 * (1 + 0.2 * mach * mach) ** 1.4 * Math.exp(height / 24000));
    u.uCell.value = 1.306 * 2 * this.radius * Math.sqrt(6.667 * (ratio ** 0.2308 - 1) - 1);
    u.uGain.value = gain;
    this.mesh.visible = this.level > 0.01;
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
