import { AdditiveBlending, BackSide, CylinderGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3 } from 'three';
import { frameData } from '../image/frame-block.js';
import { bindOverlayGate, OVERLAY_GATE_GLSL } from '../../overlay-gate.js';

/**
 * Landing lamps: the cone of light one sees in rain, mist and cloud, and the pool it lays on whatever it meets. One draw
 * for the nearest sixteen. The light along a ray through a lamp's cone has a closed form (a point source in even air),
 * so there are no steps. The ground answers with its own colour: the picture of the world before the clouds, divided by
 * the light it had, is as good as knowing what it is made of, so grain and markings show.
 *
 * A pool is an oval without an edge: brightest a wingspan or two ahead, drawn out and dying away along the runway. Two
 * lamps lay two of them, which run together farther out.
 */
const MOST = 16;
const REACH = 420; // m
const TAN = 0.24; // of half its opening; half as bright at half of that

const vertexShader = /* glsl */ `
attribute vec4 aLamp; // place, candela
attribute vec3 aWay;
varying vec3 vP;
flat varying vec3 vLamp, vWay, vRow, vAt;
flat varying vec2 vZ;
flat varying float vPower;
void main(){
  float k0 = length(viewMatrix[1].xyz); vec3 metre = vec3(k0, 1., k0);
  vAt = aLamp.xyz; vLamp = (aLamp.xyz - cameraPosition) / metre; vWay = normalize(aWay); vPower = aLamp.w;
  vec3 u = normalize(cross(vWay, vec3(.0, 1., .001))), v = cross(u, vWay);
  float far = position.y + .5; // the unit cone lies along y
  vP = vLamp + vWay * far * ${REACH}. + (u * position.x + v * position.z) * (.2 + far * ${(REACH * TAN * 1.03).toFixed(1)});
  vRow = vec3(viewMatrix[0].z * k0, viewMatrix[1].z, viewMatrix[2].z * k0);
  vZ = vec2(projectionMatrix[2].z, projectionMatrix[3].z);
  gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + vP * metre, 1.);
}`;

const fragmentShader = /* glsl */ `
uniform sampler2D uWorld, uWorldDepth;
uniform float uWorldOn, uDark, uMist, uShut;
uniform vec3 uLit, uOut;
varying vec3 vP;
flat varying vec3 vLamp, vWay, vRow, vAt;
flat varying vec2 vZ;
flat varying float vPower;
${OVERLAY_GATE_GLSL}
float across(float side){ side = min(side, 1.); side *= side; return exp(-2.8 * side) * (1. - side) * (1. - side); }
float solidOn(vec3 d, vec2 uv){ return vZ.y / ((textureLod(uWorldDepth, uv, 0.).r + vZ.x) * max(-dot(vRow, d), 1e-5)); }
// The point seen through the middle of the world's pixel at p; gx, gy: how the look d (at uv) turns a pixel to the side and up.
vec3 seenAt(vec2 p, vec2 uv, vec3 d, vec3 gx, vec3 gy){
  vec2 size = vec2(textureSize(uWorldDepth, 0)), c = (floor(p * size) + .5) / size, px = (c - uv) * uOut.xy; vec3 e = normalize(d + gx * px.x + gy * px.y); return e * solidOn(e, c);
}
void main(){
  vec3 d = normalize(vP); float last = length(vP), first = 0.;
  // Where the ray enters the cone; the eye may be inside it.
  vec3 o = -vLamp; float c2 = 1. / (1. + ${(TAN * TAN).toFixed(4)}), da = dot(d, vWay), oa = dot(o, vWay), A = da * da - c2, B = da * oa - dot(d, o) * c2, C = oa * oa - dot(o, o) * c2;
  if (!(C > 0. && oa > 0.)) {
    float h = B * B - A * C; if (h < 0.) discard; h = sqrt(h);
    float a = (-B - h) / A, b = (-B + h) / A; if (a > b) { float t = a; a = b; b = t; }
    first = a > 0. && oa + a * da > 0. ? a : b; if (first < 0. || oa + first * da < 0.) discard;
  }
  float solid = 1e9; vec2 uv = gl_FragCoord.xy / uOut.xy;
  if (uWorldOn > .5) solid = solidOn(d, uv);
  float end = min(last, solid); if (end <= first) discard;
  float near = dot(vLamp, d), wide = max(length(vLamp - d * near), .06);
  vec3 middle = d * clamp(near, first, end) + o; float off = length(cross(middle, vWay)) / max(dot(middle, vWay), .1) / ${TAN};
  float way = (atan((end - near) / wide) - atan((first - near) / wide)) / wide, mu = dot(d, -vWay), phase = .5 + .5 * .5775 / pow(1.4225 - 1.3 * mu, 1.5);
  // Candela to the units of the picture: at night one candela a square metre is an eighth of the way to white, by day a thousandth of that.
  float strong = vPower * mix(5e-6, 5e-3, uDark) * uShut;
  vec3 light = vec3(1., .90, .74) * strong * uMist * 6. * phase * way * exp(-uMist * length(middle)) * across(off);
  if (solid < last) {
    vec3 x = d * solid + o; float far2 = dot(x, x), along = dot(x, vWay), side = length(x - vWay * along) / max(along, .1) / ${TAN};
    // How the light strikes: the surface lies through three points of the world's depth, a few pixels apart.
    vec3 gx = dFdx(d), gy = dFdy(d), p = seenAt(uv, uv, d, gx, gy); vec2 far_ = 5. / vec2(textureSize(uWorldDepth, 0));
    vec3 n = normalize(cross(seenAt(uv + vec2(far_.x, 0.), uv, d, gx, gy) - p, seenAt(uv + vec2(0., far_.y), uv, d, gx, gy) - p) + 1e-9);
    // The eye takes the bright and the dim together: neither the grazing angle nor the distance counts in full.
    float strikes = sqrt(abs(dot(n, x)) / sqrt(far2) + .001) * pow(40. + far2, -.56);
    // The lamps in the wing roots shine past the hull: near by they light ground and what stands across their way, not a belly they graze.
    n *= dot(n, d) > 0. ? -1. : 1.; float past = max(smoothstep(45., 70., along), max(smoothstep(.3, .6, n.y), smoothstep(.3, .7, -dot(n, x) / sqrt(far2))));
    vec3 stuff = max(textureLod(uWorld, uv, 0.).rgb / uLit, .015); stuff /= 1. + stuff / .45;
    // Nor the leg it hangs on.
    light += vec3(1., .92, .78) * stuff * strong * .48 * strikes * across(side) * smoothstep(${REACH.toFixed(1)}, ${(REACH * 0.4).toFixed(1)}, along) * exp(-uMist * sqrt(far2)) * smoothstep(12., 80., far2) * past;
  }
  gl_FragColor = vec4(light * max(ovCloudGate(vAt), .1), 1.);
}`;

export class Beams {
  /** air: LAMP_AIR, shared with the lamps themselves */
  constructor(air) {
    const cone = new CylinderGeometry(1, 0, 1, 18, 1); // closed: every ray through it leaves by a back face
    const g = new InstancedBufferGeometry();
    g.setIndex(cone.index);
    g.setAttribute('position', cone.attributes.position);
    this.lamp = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
    this.way = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage);
    g.setAttribute('aLamp', this.lamp);
    g.setAttribute('aWay', this.way);
    g.instanceCount = 0;
    this.air = air;
    this.u = { ...air, uWorld: { value: null }, uWorldDepth: { value: null }, uWorldOn: { value: 0 }, uLit: { value: new Vector3(1, 1, 1) }, uOut: { value: new Vector3(1, 1, 0) } };
    bindOverlayGate(this.u);
    this.mesh = new Mesh(g, new ShaderMaterial({ name: 'effects-beams', uniforms: this.u, vertexShader, fragmentShader, side: BackSide, transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, toneMapped: false }));
    Object.assign(this.mesh, { name: 'effects-beams', frustumCulled: false, visible: false, renderOrder: 9 });
    this.drawn = false; // once, as nothing, behind the curtain (rehearsal.js)
    this.mesh.onBeforeRender = (renderer) => { this.drawn = true; const t = renderer.getRenderTarget(); if (t) this.u.uOut.value.set(t.width, t.height, 0); else renderer.getDrawingBufferSize(this.u.uOut.value); };
    this.n = 0;
  }

  /** A stage of IMAGE's frame (order 350): the world before the clouds, for nothing. */
  stage = { name: 'effects-world', order: 350, run: ({ target, depth }) => { this.world(target.texture, depth); } };
  world(texture, depth) { this.u.uWorld.value = texture; this.u.uWorldDepth.value = depth; this.u.uWorldOn.value = 1; }

  begin() { this.n = 0; }
  add(x, y, z, candela, way) {
    if (this.n === MOST) return;
    this.lamp.setXYZW(this.n, x, y, z, candela);
    this.way.setXYZ(this.n++, way[0], way[1], way[2]);
  }
  end() {
    const { uDark, uMist } = this.air;
    this.mesh.visible = !this.drawn || (this.n > 0 && (uDark.value > 0.15 || uMist.value > 2e-4));
    this.mesh.geometry.instanceCount = this.drawn ? this.n : Math.max(1, this.n);
    this.lamp.needsUpdate = this.way.needsUpdate = this.mesh.visible;
    // The light the ground has now, so that dividing by it leaves the ground.
    const { amb, sunDir, sunE } = frameData;
    this.u.uLit.value.set(0, 0, 0);
    for (let i = 0; i < 3; i++) this.u.uLit.value.setComponent(i, Math.max(0.004, (amb[i] + sunE[i] * Math.max(0, sunDir[1])) / Math.PI));
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
