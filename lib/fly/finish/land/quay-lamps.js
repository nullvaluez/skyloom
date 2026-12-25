import { AdditiveBlending, BufferAttribute, BufferGeometry, PerspectiveCamera, Points, Scene, ShaderMaterial, Vector3 } from 'three';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { TILE_UNITS } from './kit-format.js';

/**
 * The street lamps along the water, for the water's mirror alone (skyline.js):
 * the ground carries their light, nothing in the scene is a lamp. Each is a dot
 * nine metres up, as bright as a real lantern is small.
 */
const EQUATOR = 2 * Math.PI * 6378137, SPAN = EQUATOR / 2 ** 14, HIGH = 9;

export class QuayLamps {
  constructor(renderer) {
    this.uniforms = { ...shareBendUniforms({}), uLight: { value: new Vector3() } };
    this.points = new Points(new BufferGeometry(), new ShaderMaterial({ name: 'land-quay-lamps', uniforms: this.uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: 'attribute float aPower; uniform vec2 uBendCenter; uniform float uBendK; varying float vPower; void main() { vec4 w = modelMatrix * vec4(position, 1.); float d = distance(w.xz, uBendCenter); w.y -= d * d * uBendK; vec4 v = viewMatrix * w; gl_Position = projectionMatrix * v; gl_PointSize = 4.; vPower = aPower * min(9., 1.2e6 / max(1., v.z * v.z)); }', // what falls on four pixels of the scratch from a lantern of about a square metre
      fragmentShader: 'uniform vec3 uLight; varying float vPower; void main() { gl_FragColor = vec4(uLight * vPower, 0.); }' }));
    this.points.name = 'land-quay-lamps'; this.points.frustumCulled = false; this.points.matrixAutoUpdate = false; this.sign = ''; this.at = -9; this.origin = { x: 0, z: 0 };
    this.points.geometry.setAttribute('position', new BufferAttribute(new Float32Array(3), 3)); this.points.geometry.setAttribute('aPower', new BufferAttribute(new Float32Array(1), 1));
    const alone = new Scene(); alone.children = [this.points]; renderer.compileAsync(alone, new PerspectiveCamera());
  }

  /** The dots for this frame, or null. kits: street kits, light: linear rgb of a lamp times the night. */
  update(kits, anchor, water, light, now) {
    if (light.x + light.y + light.z < 0.01) return null;
    if (now - this.at > 1) {
      this.at = now; const tiles = kits.quays(), sign = tiles.map((t) => t.key).join();
      if (sign !== this.sign) {
        this.sign = sign; const n = tiles.reduce((s, t) => s + t.quay.length / 3, 0), p = new Float32Array(n * 3), a = new Float32Array(n), first = tiles[0]; let i = 0;
        if (first) { this.origin.x = first.x * SPAN - EQUATOR / 2; this.origin.z = first.y * SPAN - EQUATOR / 2; }
        for (const t of tiles) for (let q = 0; q < t.quay.length; q += 3, i++) { p[i * 3] = (t.x - first.x + t.quay[q] / TILE_UNITS) * SPAN; p[i * 3 + 1] = HIGH; p[i * 3 + 2] = (t.y - first.y + t.quay[q + 1] / TILE_UNITS) * SPAN; a[i] = t.quay[q + 2] / 100; }
        const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('aPower', new BufferAttribute(a, 1)); this.points.geometry.dispose(); this.points.geometry = g; this.count = n;
      }
    }
    if (!this.count) return null;
    this.uniforms.uLight.value.copy(light);
    this.points.matrixWorld.makeTranslation(this.origin.x - anchor.x, water, this.origin.z - anchor.z);
    return this.points;
  }

  dispose() { this.points.geometry.dispose(); this.points.material.dispose(); }
}
