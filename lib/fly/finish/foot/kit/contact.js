import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, GLSL3, Matrix4, Mesh, Quaternion, RawShaderMaterial, SrcColorFactor, Vector3, Vector4, ZeroFactor } from 'three';
import { frameData } from '../../image/frame-block.js';
import { linked, asPicture } from '../../pace/when-linked.js';
import { camera0, draw, sceneOf } from './cloth.js';
import { createLens } from './lens.js';

/**
 * Where a boot stands it hides the sky from the ground beside it: a dark line at the sole that is gone a hand farther on, and a breath of shade round his legs. The sun's part of his shadow is in the sun's own
 * maps (caster.js); this one only multiplies what is there, on foot, in one draw.
 */
const WIDE = 1.5; // m: half of the piece of ground that is looked at
const VERTEX = /* glsl */ `precision highp float; uniform mat4 uViewProj; uniform vec3 uEye; uniform vec4 uTilt; in vec3 position; out vec2 vAt;
void main() { vAt = position.xz * ${WIDE.toFixed(2)}; vec3 p = vec3(vAt.x, uTilt.w + dot(uTilt.xy, vAt), vAt.y); p = uEye + (p - uEye) * .94; gl_Position = uViewProj * vec4(p, 1.); }`; // a little toward the eye: over the blades, still behind what stands before them
const FRAGMENT = /* glsl */ `precision highp float; uniform vec4 uBoots[2], uUnder; in vec2 vAt; out vec4 oColor; // uBoots: where, way of the toes (rad), m off the ground; uUnder: share of the light that is the sky's, how much there is of him, and the middle of him
float beside(vec4 b) { // what a boot, eleven centimetres high, leaves of the sky at a place beside it
  float s = sin(b.z), c = cos(b.z); vec2 d = vAt - b.xy, q = vec2(d.x * c + d.y * s, d.x * s - d.y * c); q.y -= clamp(q.y, -.030, .180); float far = max(length(q) - .048, 0.);
  return .62 * (1. - far / sqrt(far * far + .0121)) * exp(-max(b.w, 0.) / .07);
}
void main() {
  float far = length(vAt - uUnder.zw), legs = .20 * exp(-far * far / .18), hides = max(beside(uBoots[0]), beside(uBoots[1])); hides = 1. - (1. - hides) * (1. - legs);
  oColor = vec4(vec3(1. - hides * uUnder.x * uUnder.y * (1. - smoothstep(1., ${WIDE.toFixed(2)}, length(vAt)))), 1.);
}`;

export function createContact({ gl, runtime }) {
  const lens = createLens(gl.capabilities.reversedDepthBuffer), u = { uViewProj: { value: new Matrix4() }, uEye: { value: new Vector3() }, uTilt: { value: new Vector4() }, uBoots: { value: [new Vector4(), new Vector4()] }, uUnder: { value: new Vector4() } }, still = new Quaternion(), at = new Vector3();
  const geometry = new BufferGeometry(); geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3)); geometry.setIndex([0, 2, 1, 0, 3, 2]);
  const scene = sceneOf(new Mesh(geometry, new RawShaderMaterial({ name: 'foot-contact', glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: u, side: DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor })));
  return {
    u, scene,
    /** camera: the eyes; soles: feet.js, in true metres; k: scene units a metre; shown: 0..1 of him. Into target, which holds the world and its depth. */
    run(target, camera, { soles }, k, shown) {
      if (!linked(gl, scene, camera0, asPicture())) return; const [a, b] = soles, { anchor } = runtime.origin, { sunE, sunDir, amb } = frameData, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, dx = b.x - a.x, dz = b.z - a.z, wide = Math.max(dx * dx + dz * dz, 0.02), rise = (b.floor - a.floor) / wide;
      at.set(mx * k, (a.floor + b.floor) / 2, mz * k); lens.see(camera, anchor, k, at, still, null, true); u.uViewProj.value.copy(lens.viewProj); u.uEye.value.copy(lens.eye);
      u.uTilt.value.set(dx * rise, dz * rise, 0, 0.012); // through both soles
      for (const [i, s] of soles.entries()) u.uBoots.value[i].set(s.x - mx, s.z - mz, s.yaw + (i ? 0.16 : -0.16), s.y - s.floor);
      const sky = amb[1], sun = sunE[1] * Math.max(0, sunDir[1]); u.uUnder.value.set(0.4 + 0.6 * (sky / Math.max(sky + sun, 1e-6)), shown, 0, 0); // half of the ground beside a boot lies in its shadow: more than the sky's share of open ground
      draw(gl, scene, target);
    },
    dispose() { geometry.dispose(); scene.children[0].material.dispose(); },
  };
}
