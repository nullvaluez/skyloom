import { BufferAttribute, BufferGeometry, DataTexture, Mesh, InterleavedBuffer, InterleavedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, Matrix4, NoColorSpace, RGBAFormat, Sphere, SRGBColorSpace, UnsignedByteType, Vector3 } from 'three';
import { FLEET_VERTEX, familyUniforms } from '../../../fleet-material.js';
import { registerSkyOverlay } from '../../../sky-overlay-pass.js';
import { airDrop } from '../../../toy-world/world-bend.js';
import { textureStep } from '../../airports/slices.js';
import { glassMaterial, heroUniforms } from '../hero-material.js';
import { unpacked } from '../unpacked.js';
import { nearMaterial } from './material.js';
import SHEET from './sheet.json' with { type: 'json' };

/**
 * The one aircraft beside us, drawn for the camera sixty metres away: a finer net (art/finish/aircraft/near.py) and a coat
 * painted for it alone. All of it comes while the two draw nearer, off the main thread and a megabyte a frame, and is
 * shown when it is whole: for half a second both stand in each other, then the fleet's copy is left out.
 */
export const NEAR_FAMILIES = new Set(['a320', 'b737', 'a220', 'ejet', 'crj', 'business', 'b757', 'b767', 'a330', 'a350', 'b777', 'b787']);
const ASK_M = 5000, PAINT = 0.1, SHOW = 0.15, STAYS = 0.11, IN_S = 0.6; // metres; shares of the picture's height; seconds
const m4 = new Matrix4(), NOTHING = new Uint8Array(0);

function net(h) {
  const n = new InterleavedBuffer(h.normal, 4), g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(h.position, 3)); g.setAttribute('normal', new InterleavedBufferAttribute(n, 3, 0, true));
  g.setAttribute('aFleetShade', new InterleavedBufferAttribute(n, 1, 3, true)); g.setAttribute('aFleetPart', new BufferAttribute(h.part, 4)); g.setAttribute('aFleetUv', new BufferAttribute(h.uv, 2, true)); g.setAttribute('aFleetFlex', new BufferAttribute(h.flex, 1));
  g.setIndex(new BufferAttribute(h.index, 1));
  return g;
}

/** The panes of its flight deck, in the glass of the player's own aircraft (hero-material.js): the same program, one part that never moves. */
function windscreen(h) {
  const n = new InterleavedBuffer(h.normal, 4), g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(h.position, 3)); g.setAttribute('normal', new InterleavedBufferAttribute(n, 3, 0, true));
  g.setAttribute('_rig', new BufferAttribute(new Uint8Array((h.position.length / 3) * 4), 4, true)); g.setIndex(new BufferAttribute(h.index, 1));
  const u = heroUniforms({ unit: 1, metal: [0, 0, 0], palette: [], lengthM: 20 }, new Matrix4().toArray(new Float32Array(16))), mesh = new Mesh(g, glassMaterial(u));
  Object.assign(mesh, { name: 'near-aircraft-glass', visible: false, matrixAutoUpdate: false, frustumCulled: false, renderOrder: 2 }); mesh.userData.u = u;
  return mesh;
}

/** Paints in a worker that goes when it has rested; one job at a time, a newer one takes the place of the last. */
function painter() {
  let worker = null, rest = 0, last = 0, done = null;
  return (job) => new Promise((resolve, reject) => {
    clearTimeout(rest); const id = ++last; done = { resolve, reject };
    if (!worker) {
      worker = new Worker(new URL('./coat.worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => { if (data.id !== last) return; if (data.error) done.reject(new Error(data.error)); else done.resolve(data); rest = setTimeout(() => { worker?.terminate(); worker = null; }, 8000); };
      worker.onerror = (event) => { event.preventDefault?.(); worker?.terminate(); worker = null; done?.reject(new Error('the painter did not start')); };
    }
    worker.postMessage({ id, job });
  });
}

export class NearAircraft {
  /**
   * instanced: how detailed-traffic.js makes a mesh. family(track): its row in the fleet's table. job(track, family, shape):
   * what the painter is told (job.js). paint(job) -> { coat, skin }: another painter, for tools without workers.
   */
  constructor(group, shared, { instanced, family, job, paint = painter() }) {
    Object.assign(this, { group, shared, instanced, family, job, paint, models: new Map(), material: null, sheets: null, steps: [], linked: false });
    Object.assign(this, { hex: null, dressed: false, show: 0 }); // whose coat lies on the sheet, or is being painted; it is whole; how far it has come in
  }

  _model(f) {
    const known = this.models.get(f.id);
    if (known) return known.mesh ? known : null;
    this.models.set(f.id, 'waiting');
    unpacked('near', `/finish/aircraft/traffic/near/${f.id}.bin`).then((m) => {
      const { body } = familyUniforms(f), geometry = net(m.hull); geometry.boundingSphere = new Sphere(new Vector3(), m.reach * 1.2);
      this.material ??= nearMaterial(m.parts, body, this.shared, FLEET_VERTEX);
      const mesh = this.instanced(geometry, this.material, 1, `near:${f.id}`);
      const panes = windscreen(m.panes); panes.userData.off = registerSkyOverlay(panes); // drawn after the clouds
      this.group.add(mesh, panes); this.models.set(f.id, { ...m, mesh, panes, body });
    }, () => this.models.set(f.id, 'missing'));
    return null;
  }

  /** cands: who is drawn. Says who is near, brings what he needs, and moves the one into the other. */
  frame(cands, { renderer, camera, scene, heightPx: high = 1080, dt = 1 / 60 }) {
    let want = null;
    for (const c of cands) {
      const f = this.family(c); if (!NEAR_FAMILIES.has(f.id) || c.flags & 1 || c.moved) continue;
      if (c.distM < ASK_M || c.fleetPx > PAINT * high) this._model(f);
      const size = c.fleetPx * (c.hex === this.hex ? 1.3 : 1); // the one we have stays, unless another is clearly larger
      if (c.fleetPx > PAINT * high && !(size <= want?.size)) want = { track: c, f, size };
    }
    for (const { mesh, panes } of this.models.values()) if (mesh) { mesh.userData.used = 0; panes.visible = false; }
    const mine = !!want && want.track.hex === this.hex, in_ = mine && this.dressed && this.linked && want.track.fleetPx > (this.show > 0 ? STAYS : SHOW) * high;
    this.show = Math.min(1, Math.max(0, this.show + (in_ ? dt : -dt) / IN_S));
    if (want && !mine && this.show === 0) { const model = this._model(want.f); if (model) this._dress(want, model); }
    if (!renderer) return;
    if (this.steps.length && !this.steps[0](renderer)) this.steps.shift();
    if (this.mesh && this.sheets && !this.linked && !this.linking) { this.linking = true; const done = () => { this.linked = true; }; renderer.compileAsync(this.mesh, camera, scene).then(done, done); }
  }

  _dress({ track, f }, { mesh, panes, body, parts, coat: shape }) {
    const { hex } = track, u = this.material.userData.fleet;
    Object.assign(this, { hex, mesh, panes, dressed: false, steps: [] });
    u.uFleetPartA.value = parts.A; u.uFleetPartB.value = parts.B; u.uFleetPartC.value = parts.C; u.uFleetBody.value.set(...body);
    u.uNearIn.value.y = 1 / (Math.PI * (f.fus.w + f.fus.h) / 2);
    this.paint(this.job(track, f, shape)).then((done) => { if (this.hex === hex) this._send([done.coat, done.skin]); }, (error) => console.warn('[near aircraft]', error));
  }

  /** The sheets go to the card in pieces; their smaller levels are made there. */
  _send(data) {
    this.sheets ??= ['uCoat', 'uSkin'].map((name) => {
      const t = new DataTexture(data[0], SHEET.wide, SHEET.high, RGBAFormat, UnsignedByteType);
      Object.assign(t, { name: `near-aircraft:${name}`, colorSpace: name === 'uCoat' ? SRGBColorSpace : NoColorSpace, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 12, needsUpdate: true });
      this.material.userData.fleet[name].value = t; return t;
    });
    for (const [i, t] of this.sheets.entries()) {
      let rows = null;
      this.steps.push((renderer) => { t.image.data = data[i]; rows ??= textureStep(renderer, t); return rows(); }, (renderer) => {
        const gl = renderer.getContext(); renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(t).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); renderer.state.unbindTexture();
        t.image.data = NOTHING; if (i) this.dressed = true;
      });
    }
  }

  /** What the two in its cockpit do: { left, right, wave } (company.js). */
  crew(c) { const u = this.material?.userData.fleet; if (u && c) u.uNearCrew.value.set(c.left, c.right, c.wave, c.light); }

  /** 0: the fleet draws it; 1: we do; in between both, one into the other. */
  share(track) { return track.hex === this.hex && this.dressed ? this.show : 0; }

  /** matrix: where it stands in this picture; flight, origin: our own aircraft, from which the Earth's bend is counted. */
  place(matrix, spec, flight, { anchor }, { camera, scene, runtime }) {
    const { uNearEye, uNearIn } = this.material.userData.fleet, k = this.show;
    uNearEye.value.copy(camera.position).applyMatrix4(m4.copy(matrix).invert());
    uNearIn.value.x = k * k * (3 - 2 * k); uNearIn.value.z = spec.plugF; uNearIn.value.w = spec.plugA;
    const { panes } = this, light = runtime?.sky?.light;
    panes.visible = k > 0.5 && !!light;
    if (!panes.visible) return;
    // Glass is a thing of its own: it stands where the vertices of the hull are bent to, and goes forward with the nose of a longer sister.
    const e = panes.matrix.multiplyMatrices(matrix, m4.makeTranslation(0, 0, -spec.plugF)).elements, y = matrix.elements[13];
    e[13] -= airDrop(Math.hypot(matrix.elements[12] + anchor.x - flight.pos.x, matrix.elements[14] + anchor.z - flight.pos.z), y);
    panes.matrixWorldNeedsUpdate = true;
    const { u } = panes.userData, day = light.sunDir[1] > -0.02, { night = 0, exposure = 1 } = runtime.cinemaEnvironment ?? {};
    panes.material.envMap = scene.environment; panes.material.envMapIntensity = scene.environmentIntensity; u.uExposure.value = exposure;
    u.uGlintDir.value.fromArray(day ? light.sunDir : light.moonDir); u.uGlint.value.fromArray(day ? light.sun : light.moon).multiplyScalar(runtime.sky.air.sunEye * (1 - 0.8 * night));
  }

  dispose() {
    for (const { mesh, panes } of this.models.values()) if (mesh) { panes.userData.off(); for (const m of [mesh, panes]) { m.removeFromParent(); m.geometry.dispose(); } mesh.dispose(); panes.material.dispose(); }
    this.material?.dispose(); for (const t of this.sheets ?? []) t.dispose();
  }
}
