import { Box2, DataTexture, DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, NearestFilter, Points, RGBAIntegerFormat, Sphere, UnsignedIntType, Vector2, Vector3, Vector4 } from 'three';
import { FAR_WORDS, PAGE } from './far-rows.js';
import { FAR_CROWN, FAR_HOUSE, buildFarCrowns, buildFarHouse } from './far-shader.js';
import { createHomeMaterials } from './house-material.js';
import { getBend } from '../../toy-world/world-bend.js';
import { toNative } from '../image/api.js';
import { GLINT_HOMES_M, HOME_MIRRORS, createHomeGlints } from '../light/glints.js';

/**
 * The suburbs from two kilometres to eight, every house of them, and at any distance as long as the near ones are on their way.
 * far-supply.js brings what the map alone knows of a z14 tile (far-rows.js), HOMES' own worker puts the true houses in its place
 * when it has read the photograph; they lie in one texture, 64 neighbours to a page, and one draw takes the pages the camera sees.
 * Where NATURE's trees have not come yet a second draw gives each home one or two simple ones. All of them throw their shadow into the
 * sun's coarser maps, for the near homes as well, which do that by themselves for 700 metres only.
 */
const WORLD = 2 * Math.PI * 6378137, N = 2 ** 14, SPAN = WORLD / N, WIDE = 1024, LINES = 384, MOST = 2600, MOST_GLINTS = 900, MOST_SUN = 6000, MOST_CROWNS = 1400;
/** True metres: from where they thin out, where the last is gone; the horizon's fill takes over there (homesM in horizon-fill.js). */
export const FAR = { thin: 6900, gone: 8300 };
/** Seconds in which the homes of a tile come, and give way to the true ones. */
const COME_S = 1.6;

export class FarHomes {
  /** swap: where the first and the last home change places with the near one (REACH.rise in homes-engine.js). */
  constructor(swap) {
    this.swap = swap[0];
    this.tiles = new Map(); this.free = [[0, LINES]]; this.stats = { tiles: 0, homes: 0, pages: 0 };
    this.rows = new DataTexture(new Uint32Array(WIDE * LINES * FAR_WORDS), WIDE, LINES, RGBAIntegerFormat, UnsignedIntType);
    this.rows.internalFormat = 'RGBA32UI'; this.rows.minFilter = this.rows.magFilter = NearestFilter; this.rows.name = 'homes-far'; this.rows.needsUpdate = true;
    const src = buildFarHouse(), pages = (most, src) => { const g = new InstancedBufferGeometry(); g.setAttribute('position', src.attributes.position); g.setIndex(src.index); g.instanceCount = 0; g.setAttribute('aPage', new InstancedBufferAttribute(new Float32Array(most * 4), 4, false, PAGE).setUsage(DynamicDrawUsage)); return g; };
    this.uniforms = { uFarRows: { value: this.rows }, uFarSpan: { value: SPAN }, uFarBand: { value: new Vector4(...swap, FAR.thin, FAR.gone) }, uFarCrown: { value: new Vector4(0.7, 0.4, 3.4, 9.5) }, uFarFir: { value: new Vector2() }, uFarLeaf: { value: new Vector3(0.05, 0.075, 0.028) } };
    this.mesh = Object.assign(new Mesh(pages(MOST, src)), { name: 'homes-far', frustumCulled: false, receiveShadow: true, visible: false, raycast() {} });
    this.crowns = Object.assign(new Mesh(pages(MOST_CROWNS, buildFarCrowns())), { name: 'homes-far-crowns', frustumCulled: false, receiveShadow: true, visible: false, raycast() {} });
    const panes = pages(MOST_GLINTS, src); panes.setIndex(null); panes.setDrawRange(0, HOME_MIRRORS); this.flashes = Object.assign(new Points(panes), { name: 'homes-glints', frustumCulled: false, visible: false, raycast() {} }); this.flashes.userData.paceRange = true; this.release = toNative(this.flashes);
    const cast = pages(MOST_SUN, src), sun = (this.sun = Object.assign(new Mesh(cast), { name: 'homes-far-sun', frustumCulled: false, castShadow: true, visible: false, raycast() {} })); this.cast = 0;
    sun.onBeforeShadow = () => { cast.instanceCount = this.cast * PAGE; }; sun.onAfterShadow = () => { cast.instanceCount = 0; }; Object.assign(sun.userData, { paceRange: true, flySunFrom: 0.5, flySunLimit: 5.5 });
    this.region = new Box2(); this.to = new Vector2(); this.frustum = new Frustum(); this.m = new Matrix4(); this.ball = new Sphere();
  }

  /** uniforms: those all homes share; the ground's height maps come and go with NATURE's forest. */
  dress(uniforms) {
    for (const m of [this.mesh.material, this.sun.customDepthMaterial, this.crowns.material]) m?.dispose(); const { color, depth } = createHomeMaterials(Object.assign(uniforms, this.uniforms), { value: new Vector4(0, FAR.gone, 0, 0) }, FAR_HOUSE);
    this.mesh.material = this.sun.material = color; this.sun.customDepthMaterial = depth; this.mesh.userData.warmForLaunch = this.crowns.userData.warmForLaunch = true;
    const crown = createHomeMaterials(uniforms, { value: new Vector4(0, FAR.gone, 0, 0) }, FAR_CROWN); crown.depth.dispose(); this.crowns.material = crown.color;
    this.flashes.material?.dispose(); this.glints = createHomeGlints(uniforms, PAGE); this.flashes.material = this.glints.material;
  }

  /** What stands in a tile. real: found on the photograph, and stays; in a dense quarter HOMES has none of its own, and the map's houses stay. */
  setTile(tx, ty, made, real = false) {
    const key = `${tx}/${ty}`, t = this.tiles.get(key);
    if (!made?.n && !real) return;
    if (real ? t?.dense : t?.real && !made.dense) return;
    const next = { rows: made.rows, n: made.n, line: -1, lines: Math.ceil(made.rows.length / FAR_WORDS / WIDE), come: 0, pages: pagesOf(made.rows) };
    if (!t) this.tiles.set(key, { tx, ty, real, dense: !!made.dense, set: next, was: null }); else { this._past(t); Object.assign(t, { was: t.set, set: next, real, dense: !!made.dense }); }
  }
  /** The player has left it far behind. */
  forget(tx, ty) { const key = `${tx}/${ty}`, t = this.tiles.get(key); if (t) { this._give(t.set); this._past(t); this.tiles.delete(key); } }
  /** What stood in a tile before is gone. */
  _past(t) { if (t.was) { this._give(t.was); t.was = null; } }
  _take(n) { for (const f of this.free) if (f[1] >= n) { const at = f[0]; f[0] += n; f[1] -= n; return at; } return -1; }
  _give(set) {
    if (set.line < 0) return; this.free.push([set.line, set.lines]); set.line = -1; this.free = this.free.filter((f) => f[1] > 0).sort((a, b) => a[0] - b[0]);
    for (let i = this.free.length - 1; i > 0; i--) if (this.free[i - 1][0] + this.free[i - 1][1] === this.free[i][0]) { this.free[i - 1][1] += this.free[i][1]; this.free.splice(i, 1); }
  }
  /** Its rows on the graphics card; false: no room, or it had its turn this frame. */
  _raise(renderer, set) {
    if (set.line >= 0 || !set.n) return true;
    if (this.turns < 1 || (set.line = this._take(set.lines)) < 0) return false;
    this.turns--; if (!renderer.properties.get(this.rows).__webglTexture) renderer.initTexture(this.rows);
    const full = new Uint32Array(WIDE * set.lines * FAR_WORDS); full.set(set.rows);
    const src = new DataTexture(full, WIDE, set.lines, RGBAIntegerFormat, UnsignedIntType); src.internalFormat = 'RGBA32UI';
    this.region.min.set(0, 0); this.region.max.set(WIDE, set.lines); renderer.copyTextureToTexture(src, this.rows, this.region, this.to.set(0, set.line)); src.dispose();
    return true;
  }

  /** Once a frame, after every camera rig. anchor: of the floating origin; near(tile): how much of it stands near by, HOMES' own or in a dense quarter CITY's, 0..1; wood(tile, from, to): how much of NATURE's trees, between these true metres; ground: under the player, metres; loose: scene units the eye may have moved before this choice is used for the last time (pace/turns.js). */
  update(renderer, camera, anchor, k, { dt, curtain, near, wood = () => 1, ground, sky, sunUp = 0, night = 0, loose: loosen = 0 }) {
    const g = this.mesh.geometry, a = g.attributes.aPage.array, c = this.crowns.geometry.attributes.aPage.array, eye = camera.position, gone = FAR.gone * k, bend = getBend().k, cell = 400 * k, { center } = this.ball;
    const f = this.flashes.geometry.attributes.aPage.array, shines = !!this.glints?.update(sky, sunUp, night, Math.max(20, eye.y - ground)); let q = 0;
    let n = 0, m = 0, homes = 0, sig = Math.round((eye.x + anchor.x) / cell) * 4096 + Math.round((eye.z + anchor.z) / cell) + anchor.x * 7 + anchor.z * 13;
    this.turns = curtain ? 99 : 1; this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    /** The pages in sight of a tile at x, z. come: how much of the set stands; from: how near its first home may be; how: come and what stands there near by, as the shader reads them. */
    const see = (set, x, z, come, from, how, there) => {
      if (set.line < 0 || come <= 0) return;
      for (let i = 0; i < set.pages.length; i += 3) {
        center.set(x + set.pages[i] * SPAN, 0, z + set.pages[i + 1] * SPAN); const r = set.pages[i + 2] * SPAN, far = Math.hypot(center.x - eye.x, center.z - eye.z); if (far - r - loosen > gone || (far + r + loosen < from && there >= 1)) continue;
        center.y = ground - far * far * bend; this.ball.radius = r + 60 + 0.05 * far + 0.06 * loosen; if (!this.frustum.intersectsSphere(this.ball)) continue;
        const row = set.line * WIDE + (i / 3) * PAGE, up = Math.floor(come * 255);
        if (shines && come >= 1 && far - r - loosen < GLINT_HOMES_M * k && q < MOST_GLINTS) { f[q * 4] = x; f[q * 4 + 1] = z; f[q * 4 + 2] = row; q++; }
        if (far + r + loosen >= from && n < MOST) { a[n * 4] = x; a[n * 4 + 1] = z; a[n * 4 + 2] = row; a[n * 4 + 3] = up + how; n++; }
        if (there < 1 && m < MOST_CROWNS) { c[m * 4] = x; c[m * 4 + 1] = z; c[m * 4 + 2] = row; c[m * 4 + 3] = up + Math.floor(there * 255) * 256; m++; }
      }
    };
    for (const t of this.tiles.values()) {
      const { set } = t, x = (t.tx - N / 2) * SPAN - anchor.x, z = (t.ty - N / 2) * SPAN - anchor.z, gap = Math.hypot(Math.max(0, x - eye.x, eye.x - x - SPAN), Math.max(0, z - eye.z, eye.z - z - SPAN));
      if (gap - loosen > gone) { if (gap > 1.25 * gone) { this._give(set); set.come = 0; this._past(t); } continue; }
      if (this._raise(renderer, set)) set.come = curtain ? 1 : Math.min(1, set.come + dt / COME_S);
      if (set.come >= 1) { this._past(t); sig += (set.line + 1) * 997 + set.lines; }
      const own = near(t), how = Math.floor(own * 255) * 256 + (t.dense ? 65536 : 0), from = own < 1 ? 0 : t.dense ? Infinity : this.swap * k, there = (t.wood = wood(t, gap / k, (gap + 1.42 * SPAN) / k)); homes += set.n;
      see(set, x, z, set.come, from, how, there); if (t.was) see(t.was, x, z, 1 - set.come, from, how, there);
    }
    this.flashes.visible = q > 0; write(this.flashes.geometry, q); this.flashes.geometry.instanceCount = q * PAGE;
    this.mesh.visible = n > 0; write(g, n); g.instanceCount = n * PAGE; this.crowns.visible = m > 0; write(this.crowns.geometry, m); this.crowns.geometry.instanceCount = m * PAGE;
    if (sig !== this.sig) { this.sig = sig; this._shade(anchor, eye, gone); }
    Object.assign(this.stats, { tiles: this.tiles.size, homes, pages: n, crowns: m, cast: this.cast });
  }
  /** The pages that throw a shadow: all that are here, whichever way one looks. */
  _shade(anchor, eye, gone) {
    const g = this.sun.geometry, a = g.attributes.aPage.array; let n = 0;
    for (const { tx, ty, set } of this.tiles.values()) if (set.line >= 0 && set.come >= 1) {
      const x = (tx - N / 2) * SPAN - anchor.x, z = (ty - N / 2) * SPAN - anchor.z;
      for (let i = 0; i < set.pages.length && n < MOST_SUN; i += 3) { if (Math.hypot(x + set.pages[i] * SPAN - eye.x, z + set.pages[i + 1] * SPAN - eye.z) > gone + 400) continue; a.set([x, z, set.line * WIDE + (i / 3) * PAGE, 255], n++ * 4); }
    }
    this.cast = n; this.sun.visible = n > 0; write(g, n);
  }
  /** The graphics card has lost everything. */
  reset() { this.sig = null; this.free = [[0, LINES]]; for (const t of this.tiles.values()) { t.set.line = -1; t.was = null; } this.rows.needsUpdate = true; }
  dispose() { this.release(); for (const m of [this.mesh, this.sun, this.crowns, this.flashes]) m.geometry.dispose(); for (const m of [this.flashes.material, this.mesh.material, this.crowns.material, this.sun.customDepthMaterial]) m?.dispose(); this.rows.dispose(); this.tiles.clear(); }
}

const write = (g, n) => { const p = g.attributes.aPage; if (n) { p.clearUpdateRanges(); p.addUpdateRange(0, n * 4); p.needsUpdate = true; } };
/** Middle and radius of every page, in tile sides. */
function pagesOf(rows) {
  const n = rows.length / FAR_WORDS / PAGE, out = new Float32Array(n * 3);
  for (let p = 0; p < n; p++) {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (let i = p * PAGE; i < (p + 1) * PAGE; i++) { const o = i * FAR_WORDS; if (!(rows[o + 1] >>> 30 & 1)) continue; const x = (rows[o] & 65535) / 65536, y = (rows[o] >>> 16) / 65536; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    out.set([(x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0) / 2], p * 3);
  }
  return out;
}
