import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3 } from 'three';
import { airportFrame, airportPoint } from '../../operations-airports.js';
import { approachPathPoint, operationsPathMode, roundedGroundRoute } from '../../operations-paths.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { picture, toNative } from '../image/api.js';

/**
 * What is left to help a beginner now that the field has its own lamps: on approach a thin stripe of amber paint a few
 * metres under the way down, and on the ground a line along the taxi route. Nothing on take-off. One draw, laid once;
 * its width is held at two pixels in the vertex shader. (GAME's stripe has the same paint: game/line-marks.js.)
 */
const LONG = 5200, JOINTS = 150, UNDER = 3.2; // m before the threshold where it begins; joints; m under the glide path
const vertexShader = /* glsl */ `
attribute vec3 aWay; attribute vec2 aAt; // the way on; side -1 or 1, metres along
uniform vec2 uBendCenter; uniform float uBendK, uPx, uWide; uniform vec3 uEye;
varying float vSide, vAlong, vFar, vHalf;
void main() {
  vec3 side = normalize(cross(aWay, position - uEye) + vec3(1e-6)); if (uWide < .5) side = normalize(vec3(-aWay.z, 0., aWay.x));
  vec4 w = modelMatrix * vec4(position, 1.); float d = distance(w.xz, uBendCenter); vFar = distance(position, uEye);
  vHalf = max(uWide, uPx * vFar); float out_ = vHalf + uPx * vFar;
  w = modelMatrix * vec4(position + side * aAt.x * out_, 1.); w.y -= d * d * uBendK;
  vSide = aAt.x * out_; vAlong = aAt.y; gl_Position = projectionMatrix * viewMatrix * w; if (uWide < .5) gl_Position.z += .002 * gl_Position.z;
}`;
const fragmentShader = /* glsl */ `
varying float vSide, vAlong, vFar, vHalf; uniform vec3 uPaint; uniform float uWide, uPx;
void main() {
  float fine = max(uPx * vFar, 1e-4), a = clamp((vHalf - abs(vSide)) / fine + .5, 0., 1.);
  if (uWide > .5) { float run = max(fwidth(vAlong), 1e-3), dash = clamp((21. - abs(fract(vAlong / 48.) - .5) * 48.) / run + .5, 0., 1.); a *= mix(dash, .875, smoothstep(10., 30., run)) * smoothstep(60., 260., vFar) * (1. - smoothstep(2600., 4200., vFar)) * .85; }
  else a *= .55 * smoothstep(4., 14., vFar) * (1. - smoothstep(500., 900., vFar));
  if (a < .004) discard;
  gl_FragColor = vec4(uPaint * a, a);
}`;

/** points: [{ x, y, z }] in scene coordinates; laid round origin with metres of the ground true (k). */
function stripe(points, origin, k) {
  const n = points.length, p = new Float32Array(n * 6), way = new Float32Array(n * 6), at = new Float32Array(n * 4), index = [], q = points.map((v) => [(v.x - origin.x) / k, v.y - origin.y, (v.z - origin.z) / k]);
  let along = 0;
  q.forEach((v, i) => {
    const a = q[Math.max(0, i - 1)], b = q[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    if (i) along += Math.hypot(v[0] - q[i - 1][0], v[1] - q[i - 1][1], v[2] - q[i - 1][2]);
    for (const e of [0, 1]) { p.set(v, i * 6 + e * 3); way.set([(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l], i * 6 + e * 3); at.set([e * 2 - 1, along], i * 4 + e * 2); }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('aWay', new BufferAttribute(way, 3)); g.setAttribute('aAt', new BufferAttribute(at, 2)); g.setIndex(index);
  return g;
}

export function createGuidance({ runtime, parent }) {
  const uniforms = shareBendUniforms({ uPx: { value: 0.001 }, uWide: { value: 1 }, uEye: { value: new Vector3() }, uPaint: { value: new Vector3() } });
  const mesh = new Mesh(new BufferGeometry(), new ShaderMaterial({ name: 'airport-guidance', uniforms, vertexShader, fragmentShader, side: DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }));
  mesh.name = 'airport-guidance'; mesh.frustumCulled = false; mesh.visible = false;
  parent.add(mesh);
  const release = toNative(mesh);
  let laid = '';
  return {
    update(camera, rows) {
      const o = runtime.operations, f = runtime.flight, mode = f && o ? operationsPathMode(o, f) : null;
      mesh.visible = (mode === 'approach' && !runtime.landing) || mode === 'ground'; // LANDING: the runway itself shows where one will touch
      if (!mesh.visible) return;
      const a = o.airport, k = airportFrame(a).k, origin = airportPoint(a, 0), key = `${a.id}/${o.reverse}/${mode}/${mode === 'ground' ? `${o.routeIndex}/${o.arrivalExit}/${o.phase}` : o.profile.id}`;
      if (key !== laid) {
        laid = key;
        const points = mode === 'approach' ? Array.from({ length: JOINTS }, (_, i) => { const p = approachPathPoint(a, o.profile, o.reverse, LONG - ((LONG + 40) * i) / (JOINTS - 1)); p.y -= UNDER; return p; })
          : roundedGroundRoute(o.groundRoute().slice(Math.max(0, o.routeIndex - 1)), 14).map(([s, c]) => { const p = airportPoint(a, s, c); p.y = (o.ground?.placementHeight?.(p.x, p.z) ?? p.y) + 0.05; return p; });
        mesh.geometry.dispose();
        mesh.geometry = stripe(points, origin, k);
        mesh.position.set(origin.x, origin.y, origin.z); mesh.scale.set(k, 1, k);
        uniforms.uWide.value = mode === 'approach' ? 0.8 : 0.16;
      }
      const e = camera.matrixWorld.elements, anchor = runtime.origin.anchor;
      uniforms.uEye.value.set((e[12] + anchor.x - origin.x) / k, e[13] - origin.y, (e[14] + anchor.z - origin.z) / k);
      uniforms.uPx.value = (1.1 * 2) / (camera.projectionMatrix.elements[5] * rows);
      uniforms.uPaint.value.set(1, 0.5, 0.02).multiplyScalar(1.5 / (picture.exposure || 1)); // the same paint at every hour
    },
    dispose() { release?.(); mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); },
  };
}
