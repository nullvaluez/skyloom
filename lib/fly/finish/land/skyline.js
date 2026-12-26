import { Color, DepthTexture, FloatType, Matrix4, NearestFilter, PerspectiveCamera, Sphere } from 'three';
import { countAtLeast } from '../../toy-world/sat-stand-ins.js';
import { SKY_OVERLAY_LAYER } from '../../sky-overlay-pass.js';
import { getTrueScaleK } from '../../true-scale.js';
import { linked } from '../pace/when-linked.js';
import { Among, shown } from './by-name.js';
import { Hills } from './hills.js';
import { LAYER, SEA_UNIFORMS, SECTORS, SIZE, scratchTarget, VIEW_HIGH, VIEW_LOW, VIEW_WIDE } from './sea-field.js';

/**
 * What stands round the water, as the water sees it: the live buildings with
 * their lit windows, drawn from the eye mirrored in the surface, one sector of
 * 22.5 degrees a frame. A reflected ray keeps its compass bearing, so the water
 * in front of the eye only ever needs the sectors in front of the eye. The
 * shader (water-shader.js) moves each sector on by its distances, so one that is
 * a few frames old still lies right.
 */
const SCRATCH = 1024, STEP = (2 * Math.PI) / SECTORS, HALF = Math.tan(STEP / 2) * VIEW_WIDE, NEAR = 2, FAR = 24000, REACH = 14000, BOX_PX = 6;
const _was = new Color(), _black = new Color(0, 0, 0), _ball = new Sphere();

class SectorCamera extends PerspectiveCamera {
  updateProjectionMatrix() {
    this.projectionMatrix.makePerspective(-HALF * NEAR, HALF * NEAR, VIEW_HIGH * NEAR, VIEW_LOW * NEAR, NEAR, FAR, this.coordinateSystem, this.reversedDepth);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }
}

export class Skyline {
  constructor(field) {
    this.field = field; this.camera = new SectorCamera(); this.camera.matrixAutoUpdate = this.camera.matrixWorldAutoUpdate = false; this.camera.near = NEAR; this.camera.far = FAR; this.camera.updateProjectionMatrix();
    this.camera.layers.enable(SKY_OVERLAY_LAYER); // the lamps of bridges and towers, which the main picture draws after its sky
    this.at = Array.from({ length: SECTORS }, () => ({ when: -Infinity, x: 0, z: 0, y: 0, on: 0 }));
    this.list = []; this.lights = []; this.lamps = new Among((o) => o.isLight === true); this.basis = new Matrix4(); this.stats = { draws: 0, ms: 0, sectors: 0, meshes: 0 };
  }

  /** Whether any of a mesh's ground plan lies in a sector. Culling spheres are padded for the bent earth, up to 80 km, so the pad comes off first. */
  _inSector(o, eye, bearing) {
    const apart = (x, z) => { const a = Math.atan2(z - eye.z, x - eye.x) - bearing; return Math.atan2(Math.sin(a), Math.cos(a)); }, edge = STEP * 0.55;
    if (o.isInstancedMesh && o.count <= 64) { // landmarks: each on its own
      const m = o.instanceMatrix.array, w = o.matrixWorld.elements;
      for (let i = 0; i < o.count; i++) { if (!m[i * 16 + 5]) continue; const x = m[i * 16 + 12] + w[12], z = m[i * 16 + 14] + w[14], d = Math.hypot(x - eye.x, z - eye.z); if (d < REACH && Math.abs(apart(x, z)) < edge + 300 / (d + 1)) return true; }
      return false;
    }
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); if (!o.frustumCulled) return true;
    _ball.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
    const half = Math.min(_ball.radius - (o.userData.bendMarginM ?? 0), 7000) * 0.71, { x, z } = _ball.center, dx = Math.abs(x - eye.x), dz = Math.abs(z - eye.z);
    if (dx < half && dz < half) return true;
    if (Math.max(dx, dz) - half > REACH) return false;
    const middle = apart(x, z), round_ = half * Math.SQRT2, d = Math.hypot(dx, dz); if (Math.abs(middle) < edge) return true;
    if (d > round_ && Math.abs(middle) - Math.asin(round_ / d) > edge) return false; // most things are far outside
    const corners = [apart(x - half, z - half), apart(x + half, z - half), apart(x - half, z + half), apart(x + half, z + half)].map((a) => { const d = a - middle; return middle + Math.atan2(Math.sin(d), Math.cos(d)); });
    return Math.min(...corners) < edge && Math.max(...corners) > -edge;
  }

  /** The meshes worth a reflection in the sector round `bearing`, and every light of the scene: with fewer lights each material would link anew. */
  _gather(renderer, scene, roots, eye, bearing) {
    const { list, lights } = this; list.length = lights.length = 0; let waiting = false;
    for (const o of this.lamps.of(scene)) { if (o.castShadow && o.shadow && !o.shadow.map) waiting = true; if (shown(o)) lights.push(o); }
    if (waiting) return false;
    for (const root of roots) if (root && shown(root)) root.traverseVisible((o) => {
      if (!(o.isMesh || o.isPoints) || !o.material || (o.isInstancedMesh && !o.count) || o.name.startsWith('city-kit-')) return; // what stands on roofs is smaller than a wave
      if (!this._inSector(o, eye, bearing)) return;
      // Only what the world already draws: linking a program here would hold up the frame.
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) { const p = renderer.properties.get(m).currentProgram; if (!p || (p.isReady && !p.isReady())) return; }
      list.push(o);
    });
    return true;
  }

  /** The oldest sector in view, now and then one behind the back; null when all are fresh enough: half a second in flight, two seconds for an eye that rests. */
  _due(yaw, halfView, now, x, z) {
    let best = null, most = 0;
    for (let i = 0; i < SECTORS; i++) {
      const off = Math.abs(((((i + 0.5) * STEP - yaw) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI), s = this.at[i], old = Math.min(60, now - s.when), age = old * (off < halfView + STEP * 0.6 ? 1 : 0.06);
      if (age > most && old > (Math.hypot(x - s.x, z - s.z) > 15 ? 0.5 : 2)) { most = age; best = i; }
    }
    return best;
  }

  /**
   * ctx: { renderer, scene, eye (camera position in the scene), anchor, water (height of the surface, m), yaw, halfView, now, roots, extra, maps (runtime.groundMaps.uniforms), ref (the z11 colours) }.
   * Call inside field.frame(). Draws at most one sector.
   */
  update({ renderer, scene, eye, anchor, water, yaw, halfView, now, roots, extra, maps, ref }) {
    const t0 = performance.now(), i = this._due(yaw, halfView, now, eye.x + anchor.x, eye.z + anchor.z);
    if (i !== null && this._gather(renderer, scene, roots, eye, (i + 0.5) * STEP)) {
      const at = this.at[i], y = 2 * water - eye.y; this.hills ??= new Hills(HALF);
      // Two things the scene does not hold.
      for (const own of [this.hills.aim(maps, ref, eye, y, water, (i + 0.5) * STEP), extra]) if (own && linked(renderer, own, this.camera, this._target(), scene)) this.list.push(own);
      this._draw(renderer, scene, eye, y, (i + 0.5) * STEP, i);
      at.when = now; at.x = eye.x + anchor.x; at.z = eye.z + anchor.z; at.y = y; at.on = 1; this.stats.sectors++;
    }
    this.stats.ms += (performance.now() - t0 - this.stats.ms) * 0.05;
  }
  /** Where each sector was drawn from, on this frame's floating origin. */
  place(anchor) { const views = SEA_UNIFORMS.uSeaView.value; this.at.forEach((s, n) => views[n].set(s.x - anchor.x, s.z - anchor.z, s.y, s.on)); }
  reset() { for (const s of this.at) { s.on = 0; s.when = -Infinity; } for (const v of SEA_UNIFORMS.uSeaView.value) v.w = 0; }

  _target() {
    if (!this.scratch) { const depth = new DepthTexture(SCRATCH, SCRATCH, FloatType); depth.minFilter = depth.magFilter = NearestFilter; this.scratch = scratchTarget(SCRATCH, depth); this.scratch.texture.name = 'land-skyline'; }
    return this.scratch;
  }

  _draw(renderer, scene, eye, y, bearing, i) {
    const c = this.camera, k = getTrueScaleK(), fx = Math.cos(bearing), fz = Math.sin(bearing), field = this.field;
    // The rows of the view: right, up (stretched to the scene's Mercator scale), back.
    c.matrixWorldInverse.set(-fz, 0, fx, 0, 0, k, 0, 0, -fx, 0, -fz, 0, 0, 0, 0, 1).multiply(this.basis.makeTranslation(-eye.x, -y, -eye.z));
    c.matrixWorld.copy(c.matrixWorldInverse).invert(); c.position.set(eye.x, y, eye.z);
    const children = scene.children, background = scene.background, auto = scene.matrixWorldAutoUpdate, shadows = renderer.shadowMap.autoUpdate, needs = renderer.shadowMap.needsUpdate, xr = renderer.xr.enabled, clear = renderer.autoClear, alpha = renderer.getClearAlpha();
    renderer.getClearColor(_was); const calls = renderer.info.render.calls, ranges = [];
    // Buildings keep their finest trim at the end of the index: not needed here.
    for (const o of this.list) { const g = o.geometry, n = g.userData.auxiliaryIndexCount; if (Number.isInteger(n)) { ranges.push(g, g.drawRange.start, g.drawRange.count); g.setDrawRange(0, n); } }
    // Of the far city only boxes that are BOX_PX points of the view, largest first in their list.
    const counts = [];
    for (const o of this.list) { const size = o.geometry.attributes.aCityRank?.array; if (!size) continue; const g = o.geometry, b = _ball.copy(g.boundingSphere).applyMatrix4(o.matrixWorld), half = Math.min(b.radius - (o.userData.bendMarginM ?? 0), 7000) * 0.71, far = Math.hypot(Math.max(0, Math.abs(b.center.x - eye.x) - half), Math.max(0, Math.abs(b.center.z - eye.z) - half)) / k;
      counts.push(g, g.instanceCount); g.instanceCount = g.userData.mirrorMost = Math.min(g.instanceCount, countAtLeast(size, size.length, Math.max(8, far * BOX_PX * 2 * HALF / SCRATCH))); } // mirrorMost: the far ring sets its count again before each draw
    try {
      scene.children = [...this.lights, ...this.list]; scene.background = null; scene.matrixWorldAutoUpdate = false; renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false; renderer.xr.enabled = false; renderer.autoClear = true;
      renderer.setRenderTarget(this._target()); renderer.setClearColor(_black, 0);
      renderer.render(scene, c);
    } finally {
      for (let i = 0; i < ranges.length; i += 3) ranges[i].setDrawRange(ranges[i + 1], ranges[i + 2]);
      for (let i = 0; i < counts.length; i += 2) { counts[i].instanceCount = counts[i + 1]; delete counts[i].userData.mirrorMost; }
      scene.children = children; scene.background = background; scene.matrixWorldAutoUpdate = auto; renderer.shadowMap.autoUpdate = shadows; renderer.shadowMap.needsUpdate = needs; renderer.xr.enabled = xr; renderer.autoClear = clear; renderer.setClearColor(_was, alpha);
    }
    this.stats.draws = Math.max(0, renderer.info.render.calls - calls); this.stats.meshes = this.list.length;
    const u = field.sector.u, e = c.projectionMatrix.elements, reversed = c.reversedDepth === true;
    u.uColour.value = this.scratch.texture; u.uDepth.value = this.scratch.depthTexture; u.uSize.value.set(SCRATCH, SCRATCH); u.uLens.value.set(e[10], e[14], reversed ? 1 : 0, reversed ? 0 : 1);
    field.draw(renderer, field.sector, LAYER.view + i);
    const size = SIZE / 4; u.uAt.value.set((i & 3) * size, (i >> 2) * size);
    field.draw(renderer, field.nearness, LAYER.near, u.uAt.value.x, u.uAt.value.y, size);
  }

  dispose() { this.scratch?.depthTexture.dispose(); this.scratch?.dispose(); this.scratch = null; this.hills?.dispose(); this.reset(); }
}
