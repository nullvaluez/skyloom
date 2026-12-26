import {
  BufferAttribute, BufferGeometry, Color, ConstantAlphaFactor, CustomBlending, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, NoColorSpace,
  OneMinusConstantAlphaFactor, OrthographicCamera, RawShaderMaterial, RepeatWrapping, RGBAFormat, Scene, Vector2, Vector3, Vector4, WebGLArrayRenderTarget, WebGLRenderTarget,
} from 'three';
import { BODIES, NOISE, NEARNESS, SECTOR, WAVE } from './sea-field-shaders.js';
import { amplitudes, breaking, CASCADES, LATTICE, phases, slopeVariance, whitecaps, WAVES } from './waves.js';
import { BED_UNIFORMS } from '../sea/bed-map.js';
import { FOAM_UNIFORMS, FoamHistory } from '../sea/foam.js';

/**
 * Everything the water reads, in one array texture (one texture unit):
 * layers 0 to 2 the waves (slope x z, its square, foam), 3 still noise,
 * 4 what each body of water is (colour, how grown its sea is), 5 how near the
 * things on the shore are, 6 to 21 the lit surroundings as the water sees them
 * (skyline.js), one layer for each 22.5 degrees.
 */
export const LAYER = { waves: 0, noise: 3, bodies: 4, near: 5, view: 6 };
export const SECTORS = 16, SIZE = 256, LAYERS = LAYER.view + SECTORS;
/** Height range of a sector as the tangent of its elevation, and how much wider than its share it is drawn. */
export const VIEW_LOW = -0.06, VIEW_HIGH = 1.04, VIEW_WIDE = 1.1;

export const SEA_UNIFORMS = {
  uSeaField: { value: null },
  uSeaVar: { value: new Vector3(0.004, 0.006, 0.007) }, // slope variance of the three wave tiles
  uSeaWind: { value: new Vector4(1, 0, 5, 0) }, // where it blows to x z, m/s, slope variance finer than the tiles
  uSeaLane: { value: new Vector4(1, 0, 0, 0) }, // whole-number turn of the wind lanes, how strong, time
  uSeaMap: { value: new Vector4(0, 0, 0, 0) }, // floating origin in z11 tiles / 8, a scene unit in the same, readiness
  uSeaEye: { value: new Vector4(0, 0, 0, 0) }, // seconds, how clear the water off a beach is, unused, how bright the shore is mirrored (0: not at all)
  uSeaView: { value: Array.from({ length: SECTORS }, () => new Vector4()) }, // each sector's own eye x z (scene), mirrored height, there or not
  ...BED_UNIFORMS, // what lies under it, and the swell (../sea/bed-map.js)
  ...FOAM_UNIFORMS, // the foam that lasts (../sea/foam.js)
};

const triangle = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1), _was = new Color();

export class SeaField {
  constructor() {
    this.target = new WebGLArrayRenderTarget(SIZE, SIZE, LAYERS, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, colorSpace: NoColorSpace, anisotropy: 16 });
    const t = this.target.texture; t.name = 'land-sea'; t.wrapS = t.wrapT = RepeatWrapping;
    const pass = (shader, uniforms, blend) => {
      const m = new Mesh(triangle, new RawShaderMaterial({ glslVersion: GLSL3, ...shader, uniforms, depthTest: false, depthWrite: false, blending: blend ? CustomBlending : NoBlending, blendSrc: ConstantAlphaFactor, blendDst: OneMinusConstantAlphaFactor }));
      m.frustumCulled = false; m.matrixAutoUpdate = false;
      const s = new Scene(); s.matrixWorldAutoUpdate = false; s.add(m); s.u = uniforms;
      return s;
    };
    this.wave = pass(WAVE, { uWave: { value: new Float32Array(WAVES * 4) }, uRate: { value: new Float32Array(WAVES) }, uTile: { value: new Vector4() }, uFoam: { value: new Vector4() } });
    this.noise = pass(NOISE, {});
    this.bodies = pass(BODIES, { uRef: { value: null }, uWind: { value: new Vector4() }, uSilt: { value: new Vector4() }, uMetre: { value: 0 } }, true);
    const scratch = { uColour: { value: null }, uDepth: { value: null }, uLens: { value: new Vector4() }, uSize: { value: new Vector2() }, uAt: { value: new Vector2() } };
    this.sector = pass(SECTOR, scratch); this.nearness = pass(NEARNESS, scratch); this.scratch = scratch; this.white = new FoamHistory(triangle, camera);
    this.amp = null; this.phase = null; this.wind = new Vector2(NaN, NaN); this.time = 0; this.drawn = false; this.stats = { ms: 0, foam: 0 };
  }

  /** Draws the field's own programs in the background; nothing is drawn before. */
  prepare(renderer) {
    Promise.all([...[this.wave, this.noise, this.bodies, this.sector, this.nearness].map((s) => renderer.compileAsync(s, camera)), this.white.prepare(renderer)]).then(() => { this.ready = true; });
  }
  reset() { this.drawn = false; this.white.reset(); this.bodiesAt = undefined; for (const v of SEA_UNIFORMS.uSeaView.value) v.w = 0; }

  /** Renders `scene` over one layer, or over a square of it. */
  draw(renderer, scene, layer, x = 0, y = 0, size = SIZE) {
    const t = this.target; t.viewport.set(x, y, size, size); t.scissor.set(x, y, size, size); t.scissorTest = size !== SIZE;
    renderer.setRenderTarget(t, layer); renderer.render(scene, camera);
  }

  /** Runs `work` with the renderer's state put back afterwards, then rebuilds the mips. small: this frame moves the smallest waves, else the two larger tiles; none moves a hand's breadth in a frame. */
  frame(renderer, work, small) {
    const t0 = performance.now(), target = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha(); renderer.getClearColor(_was);
    try {
      renderer.autoClear = false;
      const all = !this.drawn; if (all) { this.draw(renderer, this.noise, LAYER.noise); this.drawn = true; }
      this._waves(renderer, all ? null : small);
      work?.();
      const gl = renderer.getContext();
      renderer.setRenderTarget(null);
      renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(this.target.texture).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      SEA_UNIFORMS.uSeaField.value = this.target.texture;
      this.white.step(renderer, this.target.texture, Math.min(0.5, this.time - (this.whiteAt ?? this.time)), SEA_UNIFORMS.uSeaWind.value.x, SEA_UNIFORMS.uSeaWind.value.y); this.whiteAt = this.time;
    } finally { renderer.setRenderTarget(target); renderer.setClearColor(_was, alpha); renderer.autoClear = auto; }
    this.stats.ms += (performance.now() - t0 - this.stats.ms) * 0.05;
  }

  /** Time and wind (m/s, toward east and south). A changing wind moves the wave heights at the pace the caller's wind changes. */
  advance(dt, windX, windZ) {
    this.time += dt;
    if (!(Math.hypot(windX - this.wind.x, windZ - this.wind.y) < 0.02)) {
      this.wind.set(windX, windZ); this.amp = amplitudes(windX, windZ, this.amp ?? undefined);
      const u = Math.hypot(windX, windZ), w = SEA_UNIFORMS.uSeaWind.value, white = whitecaps(u) / 1.9, big = 0.6 * Math.min(1, Math.max(0, (u - 8) / 8)); // 1.9: a cap and the foam it leaves behind
      if (u > 0.05) { w.x = windX / u; w.y = windZ / u; }
      w.z = u; let kept = 0;
      this.foam = this.amp.map((a, c) => {
        let curl = 0; a.forEach((h, i) => { const s = h * LATTICE[c][i].k; curl += (s * s) / 2; }); kept += curl; SEA_UNIFORMS.uSeaVar.value.setComponent(c, curl);
        const share = [white * big, white * (1 - big), 0][c];
        return [1 / Math.sqrt(curl + 1e-9), share > 1e-6 ? breaking(share) - 0.25 : 99];
      });
      w.w = Math.max(0.0015, slopeVariance(u) - kept); this.stats.foam = whitecaps(u);
      // The usual change of slope across the two and a half texels the foam pass compares, and the share of the crests that break: a patch is seen some four times as long as it takes to make.
      const cover = whitecaps(u), sharp = [0, 1].map((c) => { let s = 0; const step = (2.5 * CASCADES[c].periodM) / 256; this.amp[c].forEach((h, i) => { const k = LATTICE[c][i].k, a = h * k * 2 * Math.sin(Math.min(1.5, (k * step) / 2)); s += (a * a) / 2; }); return 1 / Math.sqrt(s + 1e-12); });
      this.white.weather(sharp, [cover * big, cover * (1 - 0.8 * big)].map((s, c) => (s > 1e-6 ? breaking(s * [0.30, 0.34][c]) : 99)), [2.4 + 0.12 * Math.min(25, u), 1.3 + 0.05 * Math.min(25, u)], [8.4 / CASCADES[0].periodM, 2.9 / CASCADES[1].periodM]);
    }
    this.phase = phases(this.time, this.phase ?? undefined);
  }

  _waves(renderer, small) {
    const { u } = this.wave;
    CASCADES.forEach((tile, c) => {
      if (small !== null && (c === 2) !== small) return;
      const waves = LATTICE[c], a = this.amp[c], p = this.phase[c], out = u.uWave.value, rate = u.uRate.value;
      for (let i = 0; i < WAVES; i++) { const w = waves[i]; out[i * 4] = w.kx; out[i * 4 + 1] = w.kz; out[i * 4 + 2] = p[i]; out[i * 4 + 3] = a[i]; rate[i] = w.w; }
      u.uTile.value.set(tile.periodM, 1.15, 0, 0); u.uFoam.value.set(this.foam[c][0], this.foam[c][1], 0, 0);
      this.draw(renderer, this.wave, LAYER.waves + c);
    });
  }

  dispose() { this.white.dispose(); this.target.dispose(); for (const s of [this.wave, this.noise, this.bodies, this.sector, this.nearness]) s.children[0].material.dispose(); SEA_UNIFORMS.uSeaField.value = null; SEA_UNIFORMS.uSeaEye.value.w = 0; }
}

/** A scratch picture the sectors are drawn into before they shrink into their layer. */
export const scratchTarget = (size, depthTexture) => new WebGLRenderTarget(size, size, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthTexture, stencilBuffer: false, generateMipmaps: false });
