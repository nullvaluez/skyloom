import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DataTexture, GLSL3, InstancedBufferGeometry, InstancedInterleavedBuffer,
  Color, HalfFloatType, InterleavedBuffer, InterleavedBufferAttribute, LinearFilter, MaxEquation, Mesh, MinEquation, NearestFilter, NoBlending, NoColorSpace, OneFactor, OrthographicCamera, OneMinusSrcAlphaFactor,
  RawShaderMaterial, RepeatWrapping, RGBAFormat, Scene, SrcAlphaFactor, UnsignedByteType, Vector2, Vector3, Vector4, WebGLArrayRenderTarget, WebGLRenderTarget, ZeroFactor,
} from 'three';
import { FINISH_NATURE_ON } from '../../finish-line.js';
import { CELLS, LAMP, POLY, SHARE, STRIP, TILE_UNITS, WALL } from './kit-format.js';
import { LAMP_WAVE } from './lamp-wave.js';
import { EDGE, FILL, GLOW, LAMP_POOL, MARKS, POLYGON, RESOLVE_COLOUR, RESOLVE_RESPONSE, STRIPS, WALL_LIGHT, WALL_SHADE, WATER } from './canvas-shaders.js';
import { FIELDS, LOTS, PLOTS, YARD, YARD_UNIFORMS } from '../homes/plot-shader.js';

/**
 * The ground canvas: five nested windows of 8 x 8 web map tiles round the
 * camera, 256 texels a tile, each tile painted once from its street kit.
 * The terrain shader reads it (ground-shader.js) for one texture unit.
 */
export const LEVELS = 5, PAGE = 256, WINDOW = 8;
const KINDS = FINISH_NATURE_ON ? 3 : 2; // colour, response, and NATURE's photo
const WORLD = 2 * Math.PI * 6378137, SIZE = PAGE * WINDOW, NONE = -1e6, BLUR = 0.0022; // the widest texel, a metre away, that will do until a finer one fades in
const _was = new Color(), _black = new Color(0, 0, 0), _open = new Color().setRGB(0, 1, 0), _far = new Float32Array(4).fill(1e4); // no lamp, no shade, no water; no shore

export const LAND_UNIFORMS = {
  uLandCanvas: { value: null },
  uLandWin: { value: Array.from({ length: LEVELS }, () => new Vector4()) }, // uv offset x z, uv a scene unit, texel in scene units
  uLandRect: { value: Array.from({ length: LEVELS }, () => new Vector4(0, 0, 1, 0)) }, // centre x z (scene), half width, layer
  uLandPage: { value: Array.from({ length: (LEVELS * WINDOW * WINDOW) / 4 }, () => new Vector4(NONE, NONE, NONE, NONE)) }, // when each page was painted, < 0 = not there
  uLandMix: { value: new Vector4(0, 0, 1, 0) }, // on, time, mip scale, how far the pools of distant lamps give way to the points (carpet.js)
  uLandLamp: { value: new Vector3() }, // light at the centre of a lamp's pool, times the night
  uLampWave: LAMP_WAVE, // which districts have their lamps on (lamp-wave.js)
};

const triangle = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const corners = new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3), quad = new BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);

/** A kit's arrays on the GPU. One geometry a cell shares each instance buffer at its own offset. */
export class KitGeometry {
  constructor(kit, tx, ty, mPerUnit) {
    this.tx = tx; this.ty = ty; this.unit = 7 / mPerUnit; this.full = kit.full; this.room = kit.room; this.quay = kit.quay; this.ferries = kit.ferries; this.berths = kit.berths; this.polys = kit.polys; this.port = kit.port; this.fresh = kit.fresh; this.owned = [];
    this.sea = kit.full && kit.quays?.length ? { rows: kit.quays, deck: kit.polys.data.subarray(kit.polys.ground * POLY, kit.polys.piers * POLY) } : null; // what stands at its water's edge (quays.js)
    this.share = new DataTexture(kit.share, SHARE, SHARE, RGBAFormat, UnsignedByteType);
    this.share.minFilter = this.share.magFilter = LinearFilter; this.share.unpackAlignment = 1; this.share.needsUpdate = true;
    const points = new InterleavedBuffer(kit.polys.data, POLY);
    this.land = this._points(points, 0, kit.polys.piers); this.dry = this._points(points, kit.polys.ground, kit.polys.dry); this.water = this._points(points, kit.polys.dry, kit.polys.end);
    this.strips = this._cells(kit.strips, STRIP, { aLine: [4, 0], aData: [4, 4], aMore: [2, 8] });
    this.glow = this._cells(kit.glow, STRIP, { aLine: [4, 0], aData: [4, 4], aMore: [2, 8] });
    this.walls = this._cells(kit.walls, WALL, { aLine: [4, 0], aMore: [2, 4] });
    this.shores = this._cells(kit.shores, WALL, { aLine: [4, 0], aMore: [2, 4] });
    this.lamps = this._cells(kit.lamps, LAMP, { aLamp: [4, 0] });
    this.unsent = [this.land ?? this.water ?? this.dry, ...[this.strips, this.glow, this.walls, this.shores, this.lamps].map((cells) => cells.find(Boolean))].filter(Boolean); // one geometry for each array (GroundCanvas.feed)
  }
  _points(buffer, from, to) {
    if (to <= from) return null;
    const at = new InterleavedBufferAttribute(buffer, POLY, 0, true), g = new BufferGeometry().setAttribute('aPoint', at).setAttribute('position', at); // the short draw path (finish/pace/submit.js) counts vertices by `position`
    g.setDrawRange(from, to - from); this.owned.push(g);
    return g;
  }
  _cells({ data, at }, size, fields) {
    if (!data.length) return [];
    const buffer = new InstancedInterleavedBuffer(data, size);
    return Array.from({ length: at.length - 1 }, (_, i) => {
      if (at[i + 1] === at[i]) return null;
      const g = new InstancedBufferGeometry(); g.setIndex(quad); g.setAttribute('position', corners); g.instanceCount = at[i + 1] - at[i];
      for (const [name, [n, offset]] of Object.entries(fields)) g.setAttribute(name, new InterleavedBufferAttribute(buffer, n, at[i] * size + offset, true));
      this.owned.push(g);
      return g;
    });
  }
  dispose() { for (const g of this.owned) g.dispose(); this.share.dispose(); }
}

export class GroundCanvas {
  constructor() {
    this.target = new WebGLArrayRenderTarget(SIZE, SIZE, LEVELS * KINDS, { depthBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: NoColorSpace });
    const t = this.target.texture; t.name = 'land-canvas'; t.wrapS = t.wrapT = RepeatWrapping;
    this.colour = new WebGLRenderTarget(PAGE * 4, PAGE * 4, { depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });
    this.response = new WebGLRenderTarget(PAGE * 2, PAGE * 2, { depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });
    this.edge = new WebGLRenderTarget(PAGE * 2, PAGE * 2, { type: HalfFloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1); this.u = {
      uPage: { value: new Vector4() }, uUnit: { value: 1 }, uTile: { value: new Vector2() }, uShare: { value: null }, uPaint: { value: this.colour.texture }, uWet: { value: this.response.texture }, uEdge: { value: this.edge.texture }, uAt: { value: new Vector2() },
      uWalk: { value: new Vector3() }, uPlaza: { value: new Vector3() }, uPath: { value: new Vector3() }, uKerb: { value: new Vector3() }, uAsphalt: { value: new Vector3() },
    };
    const make = (shader, blend = null, extra = null) => {
      const m = new Mesh(triangle, new RawShaderMaterial({ glslVersion: GLSL3, ...shader, uniforms: { ...this.u, ...extra }, depthTest: false, depthWrite: false, blending: NoBlending, ...(blend && { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, ...blend }) }));
      m.frustumCulled = false; m.matrixAutoUpdate = false;
      return m;
    };
    const scene = (...meshes) => { const s = new Scene(); s.matrixWorldAutoUpdate = false; s.add(...meshes); return s; };
    const max = { blendEquation: MaxEquation }, min = { blendEquation: MinEquation }, add = { blendEquation: AddEquation };
    this.fill = make(FILL); this.polys = make(POLYGON); this.strips = make(STRIPS);
    this.marks = make(MARKS, { blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
    this.shade = make(WALL_SHADE, min); this.shore = make(EDGE, min); this.shops = make(WALL_LIGHT, add); this.pools = make(LAMP_POOL, add); this.glow = make(GLOW, max);
    this.water = make(WATER, max, { uValue: { value: new Vector4(0, 0, 1, 0) } }); this.dry = make(WATER, min, { uValue: { value: new Vector4(1, 1, 0, 1) } });
    this.colourScene = scene(this.fill, this.polys, this.strips, this.marks);
    this.responseScene = scene(this.shade, this.shops, this.pools, this.glow, this.water, this.dry); this.edgeScene = scene(this.shore);
    // HOMES: what lies round its homes on the same page (finish/homes/paint-pages.js). guests(page) is its answer: lawns under LAND's streets, its own small streets over them; where most lamps are its own, LAND's stand back.
    this.guest = { yard: make(YARD, null, YARD_UNIFORMS), lots: make(LOTS, null, YARD_UNIFORMS), strips: make(PLOTS, null, YARD_UNIFORMS), fields: make(FIELDS, null, YARD_UNIFORMS), walls: make(WALL_SHADE, min), lamps: make(LAMP_POOL, add) }; this.guests = null;
    this.colourScene.add(this.guest.yard, this.guest.lots, this.guest.strips, this.guest.fields); this.colourScene.children.splice(2, 0, ...this.colourScene.children.splice(4, 2));
    this.responseScene.add(this.guest.walls, this.guest.lamps);
    this.feeder = scene(make({ vertexShader: 'in vec3 position; void main() { gl_Position = vec4(2., 2., 2., 1.); }', fragmentShader: 'precision lowp float; out vec4 o; void main() { o = vec4(0.); }' }));
    this.toColour = scene(make(RESOLVE_COLOUR)); this.toResponse = scene(make(RESOLVE_RESPONSE));
    // Which page of the map each square of each layer holds, and since when.
    this.pages = Array.from({ length: LEVELS }, () => Array.from({ length: WINDOW * WINDOW }, () => ({ x: NaN, y: NaN, born: NONE })));
    this.deep = LEVELS; // colours in so many layers, then what they are made of (finish/foot/ground/near-canvas.js has fewer)
    this.top = 0; this.lead = new Vector2(); this.wanted = []; this.stats = { pages: 0, ms: 0, msMax: 0, missing: 0, top: 0 };
  }

  place(region) {
    const u = this.u; u.uWalk.value.fromArray(region.walk); u.uPlaza.value.fromArray(region.plaza); u.uPath.value.fromArray(region.path); u.uKerb.value.fromArray(region.kerb); u.uAsphalt.value.fromArray(region.asphalt);
  }

  /** Links the painting programs without holding up a frame; nothing is painted before. */
  prepare(renderer) {
    LAND_UNIFORMS.uLandCanvas.value = this.target.texture;
    Promise.all([this.colourScene, this.responseScene, this.edgeScene, this.feeder, this.toColour, this.toResponse].map((s) => renderer.compileAsync(s, this.camera))).then(() => { this.ready = true; });
  }

  /** Everything painted is stale: a new place, or a lost context. */
  reset() { for (const level of this.pages) for (const p of level) { p.x = NaN; p.born = NONE; } }

  /**
   * ctx: { eye: absolute map x z of the camera, look: its direction, agl, anchor, now, dt }.
   * Moves the windows, writes the uniforms and returns the pages still to paint, nearest first.
   */
  update({ x, z, k = 1, look, agl, anchor, now, dt }) {
    this.eye = { x, z, k, look, agl };
    // Five levels, the finest only low down. The coarsest shares its layer, so it draws in before it gives way.
    const half = (zoom) => (WORLD / 2 ** zoom) * (WINDOW / 2 - 0.5), low = agl < 250 || (agl <= 300 && this.top === 19);
    if (!this.top) { this.top = low ? 19 : 18; this.far = half(this.top - 4); }
    if (!low) this.top = 18;
    this.far += Math.min(1, Math.max(-1, (half(low ? 15 : 14) - this.far) / half(15))) * half(15) * Math.min(1, dt / 1.2);
    if (low && this.far < half(15) * 1.01) this.top = 19;
    const top = this.top;
    // The windows lie ahead of the camera, less so the steeper it looks down.
    const flat = Math.hypot(look.x, look.z) || 1, ahead = 0.23 * (1 - Math.abs(look.y)), ease = 1 - Math.exp(-dt / 0.7);
    this.lead.x += ((look.x / flat) * ahead - this.lead.x) * ease; this.lead.y += ((look.z / flat) * ahead - this.lead.y) * ease;
    const U = LAND_UNIFORMS, births = U.uLandPage.value, wanted = this.wanted; wanted.length = 0;
    for (let i = 0; i < LEVELS; i++) {
      const zoom = top - i, n = 2 ** zoom, span = WORLD / n, wide = span * WINDOW, cx = x + this.lead.x * wide, cz = z + this.lead.y * wide;
      const px = Math.round((cx + WORLD / 2) / span) - WINDOW / 2, py = Math.round((cz + WORLD / 2) / span) - WINDOW / 2, level = this.pages[zoom % LEVELS], wrap = (v) => v - Math.floor(v);
      U.uLandWin.value[i].set(wrap((anchor.x + WORLD / 2) / wide), wrap((anchor.z + WORLD / 2) / wide), 1 / wide, span / PAGE);
      U.uLandRect.value[i].set(cx - anchor.x, cz - anchor.z, Math.min(half(zoom), this.far), zoom % LEVELS);
      for (let j = 0; j < WINDOW; j++) for (let k = 0; k < WINDOW; k++) {
        const gx = px + k, gy = py + j, slot = (gy & 7) * WINDOW + (gx & 7), page = level[slot];
        if (page.x !== gx || page.y !== gy || page.zoom !== zoom) { page.x = gx; page.y = gy; page.zoom = zoom; page.born = NONE; page.stale = false; }
        births[(i * 64 + slot) >> 2].setComponent(slot & 3, page.born);
        const d = Math.max(Math.abs(gx + 0.5 - (cx + WORLD / 2) / span), Math.abs(gy + 0.5 - (cz + WORLD / 2) / span));
        page.rank = d + (LEVELS - 1 - i) * 0.6; page.level = zoom % LEVELS; page.slot = slot;
        if ((page.born > NONE && !page.stale) || gy < 0 || gy >= n) continue;
        wanted.push(page);
      }
    }
    U.uLandMix.value.y = now; this.stats.missing = wanted.length; this.stats.top = top;
    return wanted.sort((a, b) => a.rank - b.rank);
  }

  /** Whether the first picture waits for this page: it lies in view, and seen from here a coarser one would be blurred. */
  needed(page) {
    const { x, z, k, look, agl } = this.eye, span = WORLD / 2 ** page.zoom, dx = (page.x + 0.5) * span - WORLD / 2 - x, dz = (page.y + 0.5) * span - WORLD / 2 - z, d = Math.hypot(dx, dz), high = Math.max(20, agl) * k;
    if (d > span && dx * look.x + dz * look.z < 0.3 * d * Math.hypot(look.x, look.z)) return false;
    const below = high / Math.tan(Math.min(1.5, 0.55 + Math.max(0, -Math.asin(look.y)))); // the ground nearer than this lies under the picture's lower edge
    return d + 0.7 * span > below && span / PAGE >= BLUR * Math.hypot(Math.max(below, d - 0.7 * span), high);
  }

  /** Sends a kit's arrays to the card, one a call or all: a dense quarter has over a megabyte of them. True when they are there. */
  feed(renderer, kit, all) {
    if (!kit.unsent.length) return true;
    const target = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false;
    try { renderer.setRenderTarget(this.edge); do { this.feeder.children[0].geometry = kit.unsent.pop(); renderer.render(this.feeder, this.camera); } while (all && kit.unsent.length); } finally { renderer.setRenderTarget(target); renderer.autoClear = auto; }
    return !kit.unsent.length;
  }

  /** Paints one page from the kit of its z14 tile. */
  paint(renderer, page, kit, now) {
    const t0 = performance.now(), u = this.u, up = page.zoom - 14, width = TILE_UNITS / 2 ** up, i = page.x - (kit.tx << up), j = page.y - (kit.ty << up);
    const cell = kit.full ? (j >> (up - 2)) * CELLS + (i >> (up - 2)) : 0, t = this.target, ox = (page.x & 7) * PAGE, oy = (page.y & 7) * PAGE;
    u.uUnit.value = kit.unit; u.uTile.value.set(kit.tx, kit.ty); u.uShare.value = kit.share; u.uAt.value.set(ox, oy);
    t.viewport.set(ox, oy, PAGE, PAGE); t.scissor.set(ox, oy, PAGE, PAGE); t.scissorTest = true;
    for (const [mesh, g] of [[this.polys, kit.land], [this.strips, kit.strips[cell]], [this.marks, kit.full && kit.strips[cell]], [this.shade, kit.walls[cell]], [this.shops, kit.walls[cell]], [this.shore, kit.shores[cell]], [this.pools, kit.lamps[cell]], [this.glow, kit.glow[cell]], [this.water, kit.water], [this.dry, kit.dry]]) { mesh.visible = !!g; if (g) mesh.geometry = g; }
    const extra = this.guests?.(page) ?? null, own = (kit.lamps[cell] ?? kit.glow[cell])?.instanceCount ?? 0; if (!kit.port && extra?.lamps && extra.lamps.instanceCount * 3 > own) this.pools.visible = this.glow.visible = false; // three porches do not put out an avenue, nor the lamps of a shed a port
    for (const n in this.guest) { const g = extra?.[n]; this.guest[n].visible = !!g; if (g) this.guest[n].geometry = g; }
    const target = renderer.getRenderTarget(), auto = renderer.autoClear, sort = renderer.sortObjects, alpha = renderer.getClearAlpha(); renderer.getClearColor(_was);
    const draw = (into, layer, scene) => { renderer.setRenderTarget(into, layer); renderer.render(scene, this.camera); };
    try {
      renderer.sortObjects = false; // the painter's order is the scene's own
      renderer.autoClear = true; renderer.setClearColor(_black, 0);
      u.uPage.value.set(i * width, j * width, width, width / kit.unit / (PAGE * 4)); draw(this.colour, 0, this.colourScene);
      renderer.setClearColor(_open, 1);
      u.uPage.value.w *= 2; draw(this.response, 0, this.responseScene);
      renderer.autoClear = false;
      renderer.setRenderTarget(this.edge); renderer.getContext().clearBufferfv(renderer.getContext().COLOR, 0, _far); if (this.shore.visible) renderer.render(this.edgeScene, this.camera);
      draw(t, page.level, this.toColour); draw(t, this.deep + page.level, this.toResponse);
    } finally {
      renderer.setRenderTarget(target); renderer.setClearColor(_was, alpha); renderer.autoClear = auto; renderer.sortObjects = sort;
    }
    if (!(page.born > NONE)) page.born = now; // painted again: it stays where it is
    page.stale = false;
    const s = this.stats, ms = performance.now() - t0; s.pages++; s.ms += (ms - s.ms) * 0.05; s.msMax = Math.max(s.msMax * 0.999, ms);
  }

  /** three sets anisotropy only on textures with mips. The canvas has none, and streets are seen at a low angle. */
  filter(renderer) {
    const gl = renderer.getContext(), texture = renderer.properties.get(this.target.texture).__webglTexture, ext = gl.getExtension('EXT_texture_filter_anisotropic');
    if (this.filtered === texture || !texture || !ext) return;
    this.filtered = texture;
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texParameterf(gl.TEXTURE_2D_ARRAY, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }

  dispose() {
    for (const t of [this.target, this.colour, this.response, this.edge]) t.dispose();
    for (const s of [this.colourScene, this.responseScene, this.edgeScene, this.feeder, this.toColour, this.toResponse]) for (const m of s.children) m.material.dispose();
    LAND_UNIFORMS.uLandCanvas.value = null; LAND_UNIFORMS.uLandMix.value.x = 0;
  }
}
