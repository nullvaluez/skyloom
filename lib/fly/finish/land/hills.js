import { BufferAttribute, BufferGeometry, FrontSide, Mesh, PerspectiveCamera, Scene, ShaderMaterial, Vector3 } from 'three';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { CINEMA_GLSL } from '../../cinema-sky.js';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { SEA_UNIFORMS } from './sea-field.js';

/**
 * Hills, cliffs and banks for the water's mirror (skyline.js): one fan of
 * ground a sector, raised by the height maps of the drawn terrain and coloured
 * by the z11 reference. Seen from under the water only slopes that face it
 * show, so flat land and the water itself fall away by themselves.
 */
const ACROSS = 48, OUT = 72, FIRST = 60, LAST = 15000;

export class Hills {
  constructor(renderer, half) {
    const p = new Float32Array((ACROSS + 1) * (OUT + 1) * 3), index = [];
    for (let r = 0, i = 0; r <= OUT; r++) for (let a = 0; a <= ACROSS; a++, i++) { p[i * 3] = ((a / ACROSS) * 2 - 1) * half; p[i * 3 + 2] = FIRST * (LAST / FIRST) ** (r / OUT); if (r && a) index.push(i - ACROSS - 2, i - ACROSS - 1, i - 1, i - ACROSS - 1, i, i - 1); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setIndex(index);
    this.uniforms = { ...CINEMA_UNIFORMS, ...shareBendUniforms({}), uSeaMap: SEA_UNIFORMS.uSeaMap, uRef: { value: null }, uEye: { value: new Vector3() }, uAhead: { value: new Vector3() }, uWfHeights: { value: null }, uWfNowAt: { value: [] }, uWfWasAt: { value: [] }, uWfGround: { value: null }, uWfReach: { value: null } };
    this.mesh = new Mesh(g, new ShaderMaterial({ name: 'land-hills', uniforms: this.uniforms, side: FrontSide,
      vertexShader: /* glsl */ `
precision highp sampler2DArray;
${GROUND_GLSL}
uniform vec2 uBendCenter; uniform float uBendK; uniform vec3 uEye, uAhead; varying vec3 vAt;
void main() {
  vec2 at = uEye.xz + (uAhead.xz + vec2(-uAhead.z, uAhead.x) * position.x) * position.z; float h = wfHeight(at, position.z); if (h < -9e3) h = uAhead.y - 2.;
  vAt = vec3(at.x, h, at.y); float d = distance(at, uBendCenter); gl_Position = projectionMatrix * viewMatrix * vec4(at.x, h - d * d * uBendK, at.y, 1.);
}`,
      fragmentShader: /* glsl */ `
uniform vec4 uSeaMap; uniform sampler2D uRef; uniform vec3 uEye, uAhead; varying vec3 vAt;
${CINEMA_GLSL}
void main() {
  if (vAt.y < uAhead.y + 1.) discard;
  float k = length(viewMatrix[1].xyz); vec3 n = normalize(cross(dFdx(vAt * vec3(1., k, 1.)), dFdy(vAt * vec3(1., k, 1.)))); n *= sign(n.y);
  vec4 c = textureLod(uRef, fract(uSeaMap.xy + vAt.xz * uSeaMap.z), 0.); vec3 ground = mix(vec3(.07, .075, .05), c.rgb, step(.5, c.a) * uSeaMap.w);
  vec3 light = uCinemaKeyColor * uCinemaAir.w * uCinemaOptics.x * max(0., dot(n, uCinemaKey)) + 1.5707963 * (cinemaSky(vec3(0., 1., 0.)) * (.5 + .5 * n.y) + .5 * cinemaSky(normalize(vec3(n.x, .08, n.z))));
  vec2 to = vAt.xz - uEye.xz; float far_ = length(to) / k;
  gl_FragColor = vec4(mix(cinemaSky(normalize(vec3(to.x, .02, to.y))), ground * light * .31830989, exp(-far_ / 26000.)), 1.);
}` }));
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.name = 'land-hills';
    const alone = new Scene(); alone.children = [this.mesh]; this.alone = alone; this.renderer = renderer;
  }

  /** The fan for the sector ahead of `bearing`, or null before the maps are there. */
  aim(maps, ref, eye, mirrored, water, bearing) {
    if (!maps?.uWfHeights?.value || !ref) return null;
    for (const name of ['uWfHeights', 'uWfNowAt', 'uWfWasAt', 'uWfGround', 'uWfReach']) this.uniforms[name].value = maps[name].value;
    this.uniforms.uRef.value = ref; this.uniforms.uEye.value.set(eye.x, mirrored, eye.z); this.uniforms.uAhead.value.set(Math.cos(bearing), water, Math.sin(bearing));
    if (!this.linked) { this.linked = 1; this.renderer.compileAsync(this.alone, new PerspectiveCamera()).then(() => { this.linked = 2; }); }
    return this.linked === 2 ? this.mesh : null;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
