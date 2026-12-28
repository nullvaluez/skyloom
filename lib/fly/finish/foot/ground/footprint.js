import { FloatType, GLSL3, Mesh, NearestFilter, NoBlending, OrthographicCamera, RawShaderMaterial, Scene, Vector3, WebGLRenderTarget } from 'three';
import { linked } from '../../pace/when-linked.js';
import { triangleGeometry } from './triangle.js';
import { LIFT, TURF } from './lift.js';
import { NEAR_GLSL, NEAR_UNIFORMS } from './near-uniforms.js';
import { SHAPE_GLSL } from './grain.js';

/**
 * The ground round one's feet as numbers for the processor: how high each place lies over the terrain, from the same edges and the same shape
 * as the picture. So one steps up a kerb where a kerb is drawn, and down a drive as it is drawn. Read back without waiting, some times a second.
 */
const SIDE = 64, STEP = 0.1, FRESH = 0.9, STALE = 1.2; // places a side, metres between two; metres one may have gone, and seconds that may pass, before it is asked for again
const BOOT = 0.4 * TURF; // m over the soil that a boot stands on the grass it presses down

export class Footprint {
  constructor() {
    this.target = new WebGLRenderTarget(SIDE, SIDE, { type: FloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter }); this.target.texture.name = 'foot-print';
    this.spot = { value: new Vector3() }; this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new Scene(); this.scene.matrixWorldAutoUpdate = false;
    const mesh = new Mesh(triangleGeometry(), new RawShaderMaterial({
      glslVersion: GLSL3, uniforms: { ...NEAR_UNIFORMS, uFootSpot: this.spot }, depthTest: false, depthWrite: false, blending: NoBlending,
      vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `precision highp float; precision highp int; ${NEAR_GLSL}${SHAPE_GLSL}
uniform vec3 uFootSpot; out vec4 o; // metres from the eye to the middle, x z
void main() {
  vec2 q = uFootSpot.xy + (gl_FragCoord.xy - ${(SIDE / 2).toFixed(1)}) * ${STEP}; if (footLevel(q, .3) < 0) { o = vec4(0.); return; }
  vec4 e = footEdges(q); float low = footLow(e), green = footGreen(e); o = vec4(${LIFT.toFixed(4)} - low + (green > 0. ? ${BOOT.toFixed(4)} : 0.), e.r > 0. ? 2. : green > 0. ? 0. : 1., 1., 1.);
}`,
    })); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.scene.add(mesh);
    this.room = new Float32Array(SIDE * SIDE * 4); this.now = null; this.busy = false; this.at = -9; this.spare = new Float32Array(SIDE * SIDE * 4);
  }
  /** eye: x z of the camera, feet: x z of whoever walks, both on the map (Mercator metres); k of them a true metre. */
  update(gl, { eye, feet, k, now }) {
    if (this.busy || (this.now && Math.hypot(feet.x - this.now.x, feet.z - this.now.z) < FRESH * k && now - this.at < STALE) || !linked(gl, this.scene, this.camera, this.target)) return; // until then the lift of the land is the answer (ground.js over)
    this.busy = true; this.at = now; const x = feet.x, z = feet.z, was = gl.getRenderTarget(), auto = gl.autoClear; this.spot.value.set((x - eye.x) / k, (z - eye.z) / k, 0);
    try { gl.autoClear = false; gl.setRenderTarget(this.target); gl.render(this.scene, this.camera); } finally { gl.setRenderTarget(was); gl.autoClear = auto; }
    gl.readRenderTargetPixelsAsync(this.target, 0, 0, SIDE, SIDE, this.spare).then(() => { [this.room, this.spare] = [this.spare, this.room]; this.now = { x, z, k }; this.busy = false; }, () => { this.busy = false; });
  }
  /** m over the terrain at a place of the map, or null where nobody has looked. */
  over(x, z) {
    const n = this.now; if (!n) return null; const u = (x - n.x) / n.k / STEP + SIDE / 2 - 0.5, v = (z - n.z) / n.k / STEP + SIDE / 2 - 0.5, i = Math.floor(u), j = Math.floor(v); if (!(i >= 0 && j >= 0 && i < SIDE - 1 && j < SIDE - 1)) return null;
    const a = u - i, b = v - j, r = this.room, at = (p, q) => ((j + q) * SIDE + i + p) * 4; let sum = 0; for (const [p, q, w] of [[0, 0, (1 - a) * (1 - b)], [1, 0, a * (1 - b)], [0, 1, (1 - a) * b], [1, 1, a * b]]) { const o = at(p, q); if (!(r[o + 2] > 0.5)) return null; sum += w * r[o]; } return sum;
  }
  /** Is it a street there? */
  road(x, z) { const n = this.now; if (!n) return false; const i = Math.round((x - n.x) / n.k / STEP + SIDE / 2 - 0.5), j = Math.round((z - n.z) / n.k / STEP + SIDE / 2 - 0.5); return i >= 0 && j >= 0 && i < SIDE && j < SIDE && this.room[(j * SIDE + i) * 4 + 1] > 1.5; }
  dispose() { this.target.dispose(); const [m] = this.scene.children; m.geometry.dispose(); m.material.dispose(); this.now = null; }
}
