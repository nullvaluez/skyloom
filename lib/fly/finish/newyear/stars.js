import { AddEquation, BufferAttribute, CustomBlending, DataTexture, FloatType, GLSL3, InstancedBufferGeometry, Mesh, NearestFilter, OneFactor, RawShaderMaterial, RGBAFormat, Vector2, Vector3 } from 'three';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { cloudVeil } from '../image/veil.js';
import { LANES } from './shells.js';
import { MIRROR_FRAGMENT, STARS_FRAGMENT, STARS_VERTEX } from './stars-glsl.js';

const LINE = 64; // shells a line of the texture

/** The shells of one size, in the order they were fired: a ring in a texture, of which the card draws the part that still lives. */
export class Ring {
  /** most: a power of two. */
  constructor(most) {
    this.most = most; this.data = new Float32Array(most * LANES); this.until = new Float64Array(most);
    this.texture = Object.assign(new DataTexture(this.data, (LINE * LANES) / 4, most / LINE, RGBAFormat, FloatType), { minFilter: NearestFilter, magFilter: NearestFilter, name: 'newyear-shells' });
    this.texture.onUpdate = () => { this.whole = false; };
    this.texture.needsUpdate = true; this.clear();
  }
  clear() { this.first = this.head = 0; }
  /** numbers: shells.js. The place and the moment it breaks, on the clock of the night (s from midnight). */
  add(numbers, x, y, z, at, until) {
    const i = this.head++ & (this.most - 1), o = i * LANES;
    if (this.head - this.first > this.most) this.first = this.head - this.most;
    this.data.set(numbers, o); this.data[o] = x; this.data[o + 1] = y; this.data[o + 2] = z; this.data[o + 3] = at;
    this.until[i] = until; this.fresh = true;
    // While the map lies over the picture nothing is drawn and nothing sent: rather all of it once than ten thousand pieces.
    if (this.texture.updateRanges.length > this.most / 4) { this.texture.clearUpdateRanges(); this.whole = true; }
    if (!this.whole) this.texture.addUpdateRange(o, LANES);
  }
  get length() { return this.head - this.first; }
  /** Lets go of what is over; how many live. */
  live(now) {
    while (this.first < this.head && this.until[this.first & (this.most - 1)] < now) this.first++;
    if (this.fresh) { this.texture.needsUpdate = true; this.fresh = false; }
    return this.length;
  }
  /** Into uRange: which rows those are. */
  range(out) { out.x = this.first & (this.most - 1); out.y = this.most - 1; out.z = LINE; }
}

/** stars at most a shell; parts of a tail, 0: every star one dot, drawn out along its way. */
function starGeometry(stars, parts) {
  const across = parts ? [[0, 1], [0, 0], ...Array.from({ length: parts }, (_, i) => [0.03 + 0.97 * ((i + 0.0) / (parts - 1)) ** 1.5, 0]), [1, -1]] : [[0, 1], [1, -1]], at = [], index = [];
  for (let s = 0; s < stars; s++) across.forEach(([back, past], i) => {
    const n = at.length / 4; at.push(s, back, past, -1, s, back, past, 1);
    if (i) index.push(n - 2, n - 1, n, n - 1, n + 1, n);
  });
  const g = new InstancedBufferGeometry(); g.setAttribute('aStar', new BufferAttribute(new Float32Array(at), 4)); g.setIndex(index); g.instanceCount = 0;
  return g;
}

export const NIGHT = { ...cloudVeil.uniforms, uTime: { value: 0 }, uK: { value: 1 }, uWind: { value: new Vector3() }, uLook: { value: new Vector3(1500, 1.6, 0.85) }, uGain: { value: 1 }, uHaze: { value: 1 / 45000 }, uHalf: { value: new Vector2(1280, 360) } };
shareBendUniforms(NIGHT);

/** One draw: the stars of the shells of one ring. mirror: uniforms of the water they are seen in, instead of the stars themselves. */
export function starMesh(ring, stars, parts, name, mirror = null) {
  const uniforms = { ...NIGHT, uRows: { value: ring.texture }, uRange: { value: { x: 0, y: 0, z: 0 } }, ...mirror };
  const material = new RawShaderMaterial({ name: 'newyear-stars', glslVersion: GLSL3, uniforms, vertexShader: STARS_VERTEX, fragmentShader: mirror ? MIRROR_FRAGMENT : STARS_FRAGMENT, defines: mirror ? { MIRROR: 1 } : {}, depthTest: !mirror, transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor });
  const mesh = Object.assign(new Mesh(starGeometry(stars, parts), material), { name, frustumCulled: false, renderOrder: 40 });
  mesh.update = (now) => { mesh.geometry.instanceCount = ring.live(now); mesh.visible = mesh.geometry.instanceCount > 0; ring.range(uniforms.uRange.value); };
  return mesh;
}
