import { Box3, BufferGeometry, InterleavedBufferAttribute, Sphere, Vector3, Vector4 } from 'three';
import { getBend } from '../../../toy-world/world-bend.js';
import { CardBuffer, PieceMesh } from '../../landmarks/card.js';
import { Room } from '../hall-store.js';
import { createHomeMaterials } from '../house-material.js';
import { STRIDE } from './kinds.js';
import { NEAR_M, TOWER } from './tower-shader.js';

/**
 * The towers of all tiles round the player on the graphics card: one mesh, drawn in pieces, a tile's walls and roofs at any distance
 * and its small parts near by. Places are kept from a base that moves on when the player has gone far, and all are asked for again.
 */
const VERTS = 420000, INDEX = 720000, PIECES = 400, SLICE = 1 << 20, SPAN = (2 * Math.PI * 6378137) / 2 ** 14, N = 2 ** 14, HOME = 120000;
/** True metres: how far they are seen, and out to where they throw a shadow. */
export const TOWERS_M = 9000, SHADE_M = 2600;

export class TowerStore {
  constructor() {
    Object.assign(this, { tiles: new Map(), waiting: [], base: null, mesh: null, verts: new Room(VERTS), index: new Room(INDEX), ball: new Sphere(), stats: { tiles: 0, towers: 0, verts: 0, pieces: 0, full: 0 } });
    this.uniforms = { uTowers: { value: new Vector4() } };
  }
  /** Where places are counted from, or null until somebody flies. Moves only when nothing is built on it. */
  at(x, z) { if (!this.base || Math.hypot(x - this.base[0], z - this.base[1]) > HOME) { this.clear(); this.base = [Math.round(x), Math.round(z)]; } return this.base; }

  /** The buffers and the mesh, once there is a renderer. */
  open(renderer, uniforms) {
    const gl = renderer.getContext(); if (this.mesh) { for (const m of [this.mesh.material, this.mesh.customDepthMaterial]) m.dispose(); } else {
      const v = (this.v = new CardBuffer(gl, VERTS * STRIDE)), i = (this.i = new CardBuffer(gl, INDEX * 4, true)), g = new BufferGeometry(), put = (name, type, size, n, at, share = true) => g.setAttribute(name, new InterleavedBufferAttribute(v.as(type, size, STRIDE / size, VERTS), n, at / size, share));
      put('aPlace', gl.FLOAT, 4, 4, 0, false); put('position', gl.SHORT, 2, 3, 16); put('aFace', gl.BYTE, 1, 4, 24); put('aSpan', gl.SHORT, 2, 4, 28); put('aSkin', gl.UNSIGNED_BYTE, 1, 4, 36); put('aPaint', gl.UNSIGNED_BYTE, 1, 4, 40); put('aPaint2', gl.UNSIGNED_BYTE, 1, 4, 44);
      g.setIndex(Object.assign(i.as(gl.UNSIGNED_INT, 4, 1, INDEX), { array: new Uint32Array(0) })); g.boundingSphere = new Sphere(new Vector3(), Infinity); g.boundingBox = new Box3();
      this.mesh = Object.assign(new PieceMesh(g, null, PIECES), { name: 'homes-towers', frustumCulled: false, receiveShadow: true, castShadow: true, visible: false });
    }
    const { color, depth } = createHomeMaterials(Object.assign(uniforms, this.uniforms), { value: new Vector4(0, TOWERS_M, 0, 0) }, TOWER); this.mesh.material = color; this.mesh.customDepthMaterial = depth; this.mesh.userData.warmForLaunch = true;
    return this.mesh;
  }

  /** made: buildTowers() of a tile, on `base`; null: none stands there. part: 'ruins' for buildRuins(), which stand beside the towers of the tile; one does not fly into walls of a man's height, nor into the air of a court. */
  setTile(tx, ty, made, base, part = 'towers') { const id = `${tx}/${ty}/${part}`; this._drop(id); if (made && base === this.base?.join()) { this.tiles.set(id, { tx, ty, made, v: -1, list: part === 'ruins' ? made.list.filter((q) => q.h > 6 && !q.hollow) : made.list, n: made.n, mass: null, fine: null }); this.waiting.push(id); } }
  forget(tx, ty) { for (const part of ['towers', 'ruins']) this._drop(`${tx}/${ty}/${part}`); }
  _drop(id) { const t = this.tiles.get(id); if (!t) return; this._give(t); this.tiles.delete(id); if (this.sending?.t === t) this.sending = null; }
  _give(t) { if (t.v < 0) return; this.verts.give(t.v, t.n); this.index.give(t.from, t.count); t.v = -1; t.mass = t.fine = null; }
  clear() { for (const t of this.tiles.values()) this._give(t); this.tiles.clear(); this.waiting.length = 0; this.sending = null; }

  /** One tile onto the card, a mebibyte a frame while somebody looks; the farthest makes way where there is no room. */
  _raise(now, gone) {
    if (this.sending) { this._send(gone); return; } const id = this.waiting.shift(), t = this.tiles.get(id); if (!t?.made) return; const { made } = t, count = made.mass.length + made.fine.length;
    while (!this.verts.fits(made.n) || !this.index.fits(count)) { let far = null, most = t.d ?? 0; for (const q of this.tiles.values()) if (q.v >= 0 && (q.d ?? 0) > most) { most = q.d; far = q; } if (!far) { this.stats.full++; t.made = null; return; } if (this.sending?.t === far) this.sending = null; this._give(far); far.list = []; }
    t.v = this.verts.take(made.n); t.from = this.index.take((t.count = count)); const f = new Float32Array(made.bytes.buffer), idx = new Uint32Array(count), born = gone ? now - 10 : now; for (let i = 2; i < f.length; i += STRIDE / 4) f[i] = born; // behind the curtain they stand at once
    for (let i = 0; i < made.mass.length; i++) idx[i] = made.mass[i] + t.v; for (let i = 0; i < made.fine.length; i++) idx[made.mass.length + i] = made.fine[i] + t.v;
    this.i.write(t.from * 4, idx); this.sending = { t, bytes: made.bytes, at: 0, mass: [t.from, made.mass.length], fine: [t.from + made.mass.length, made.fine.length] }; t.made = null; this._send(gone);
  }
  /** Drawn once all of it is there. */
  _send(gone) { const s = this.sending, e = gone ? s.bytes.length : Math.min(s.bytes.length, s.at + SLICE); this.v.write(s.t.v * STRIDE + s.at, s.bytes.subarray(s.at, e)); s.at = e; if (e === s.bytes.length) { Object.assign(s.t, { mass: s.mass, fine: s.fine }); this.sending = null; } }

  /** Once a frame, after every camera rig. frustum: the camera's; clock: seconds; hour: 0 to 12 on the clocks. loose: metres the eye may have moved before the choice is used for the last time; keep: the last choice still holds (pace/turns.js). */
  update({ eye, anchor, frustum, k, clock, hour, curtain, ground, loose = 0, keep = false }) {
    if (!this.mesh || !this.base) return; for (let n = curtain ? 40 : 1; n > 0 && (this.sending || this.waiting.length); n--) this._raise(clock, curtain);
    const { mesh } = this, bend = getBend().k; this.uniforms.uTowers.value.set(this.base[0] - anchor.x, this.base[1] - anchor.z, clock, hour); if (keep) return; mesh.eye.clear(); mesh.sun.clear(); let towers = 0, verts = 0;
    for (const t of this.tiles.values()) {
      const x = (t.tx - N / 2 + 0.5) * SPAN - anchor.x, z = (t.ty - N / 2 + 0.5) * SPAN - anchor.z, d = (t.d = Math.hypot(Math.max(0, Math.abs(x - eye.x) - SPAN / 2), Math.max(0, Math.abs(z - eye.z) - SPAN / 2)) / k); if (!t.mass) continue; towers += t.list.length; verts += t.n; if (d - loose > TOWERS_M) continue;
      if (d - loose < SHADE_M) { mesh.sun.add(...t.mass); if (d - loose < 400) mesh.sun.add(...t.fine); }
      const far = Math.hypot(x - eye.x, z - eye.z); this.ball.center.set(x, ground - far * far * bend, z); this.ball.radius = SPAN * 0.71 + 120 + 0.05 * far + 0.06 * loose; if (!frustum.intersectsSphere(this.ball)) continue;
      mesh.eye.add(...t.mass); if (d - loose < NEAR_M && t.fine[1]) mesh.eye.add(...t.fine);
    }
    mesh.show(mesh.eye); mesh.visible = mesh.eye.n > 0 || mesh.sun.n > 0; Object.assign(this.stats, { tiles: this.tiles.size, towers, verts, pieces: mesh.eye.n });
  }

  /** What one can fly into: map metres, top above the sea. */
  collect(columns, x, z, radius, bottom, heightAt) {
    if (!this.base) return; const reach = radius + 60;
    for (const t of this.tiles.values()) if (Math.abs((t.tx - N / 2 + 0.5) * SPAN - x) < SPAN / 2 + reach && Math.abs((t.ty - N / 2 + 0.5) * SPAN - z) < SPAN / 2 + reach) for (const q of t.list) { const X = q.x + this.base[0], Z = q.z + this.base[1]; if (Math.hypot(X - x, Z - z) > radius + q.r) continue; q.land ??= heightAt(X, Z) ?? undefined; if (q.land === undefined) continue; if (q.land + q.h > bottom) columns.push({ x: X, z: Z, topY: q.land + q.h, r: Math.min(7, q.r * 0.55) }); if (q.land + q.h * 0.42 > bottom) columns.push({ x: X, z: Z, topY: q.land + q.h * 0.42, r: q.r * 0.8 }); }
  }
  /** The graphics card has lost everything: the tiles are asked for again (far-supply.js). */
  reset() { this.clear(); this.mesh?.geometry.dispose(); this.mesh?.material.dispose(); this.mesh = null; this.verts = new Room(VERTS); this.index = new Room(INDEX); }
  dispose() { this.clear(); this.v?.dispose(); this.i?.dispose(); this.mesh?.geometry.dispose(); this.mesh?.material?.dispose(); this.mesh?.customDepthMaterial?.dispose(); }
}

