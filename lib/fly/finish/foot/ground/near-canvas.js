import { CustomBlending, GLSL3, HalfFloatType, LinearFilter, MaxEquation, Mesh, NoBlending, NoColorSpace, OneFactor, RawShaderMaterial, RepeatWrapping, Scene, Vector4, WebGLArrayRenderTarget } from 'three';
import { PAGE, WINDOW } from '../../land/canvas.js';
import { CELLS } from '../../land/kit-format.js';
import { FIELD } from './field-shader.js';
import { FAR, NEAR, NEAR_UNIFORMS, NONE, SQUARES, ZOOMS } from './near-uniforms.js';

/**
 * The ground canvas goes on under one's feet: three finer windows of the same pages, painted by the same programs from the same lines,
 * 3, 6 and 11 cm a texel, and beside each page its fields (field-shader.js). They are there only while somebody is out of the aircraft.
 */
export const FIELD_PX = 128;
const NOWHERE = [FAR, FAR, FAR, FAR], PLAIN = [1, 9, 9, 0]; // no edge near; no joint, no crack, no slab
const WORLD = 2 * Math.PI * 6378137, SIZE = PAGE * WINDOW, LEAD = 0.14, OWED = 2.2; // LEAD: share of a window it lies ahead of the eye; OWED: so much sooner a coarser page comes

const mod = (v, n) => v - Math.floor(v / n) * n;
export class NearCanvas {
  /** land: the GroundCanvas of the game (runtime.land.canvas), whose painters these pages borrow. */
  constructor(land) {
    const own = this.own = Object.create(land), made = { depthBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: NoColorSpace };
    Object.assign(own, { deep: NEAR, filtered: null, stats: { pages: 0, ms: 0, msMax: 0 }, target: new WebGLArrayRenderTarget(SIZE, SIZE, NEAR * 2, made) });
    this.field = new WebGLArrayRenderTarget(FIELD_PX * WINDOW, FIELD_PX * WINDOW, NEAR * 2, { ...made, type: HalfFloatType });
    for (const [t, name] of [[own.target, 'foot-paint'], [this.field, 'foot-field']]) { t.texture.name = name; t.texture.wrapS = t.texture.wrapT = RepeatWrapping; }
    this.land = land; this.pages = ZOOMS.map((zoom, level) => Array.from({ length: SQUARES }, (_, slot) => ({ x: NaN, y: NaN, born: NONE, zoom, level, slot, stale: false, from: null })));
    this.lead = { x: 0, z: 0 }; this.wanted = []; this.turn = 0;
    const make = (shader, max) => { const m = new Mesh(undefined, new RawShaderMaterial({ glslVersion: GLSL3, ...shader, uniforms: { uPage: land.u.uPage, uUnit: land.u.uUnit }, depthTest: false, depthWrite: false, blending: NoBlending, ...(max && { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendEquation: MaxEquation }) })); m.frustumCulled = false; m.matrixAutoUpdate = false; return m; };
    const scene = (key) => { const s = new Scene(); s.matrixWorldAutoUpdate = false; s.add(make(FIELD.land[key], key === 'edges'), make(FIELD.homes[key], key === 'edges')); return s; }; // LAND's lines first, HOMES' over them, as they are painted
    this.edges = scene('edges'); this.places = scene('places');
  }
  /** Its two programs, linked without holding up a picture. geometry: any strips of a kit or of the homes. */
  async prepare(gl, geometry) { for (const s of [this.edges, this.places]) for (const m of s.children) m.geometry = geometry; await Promise.all([this.edges, this.places].map((s) => gl.compileAsync(s, this.land.camera))); this.ready = true; }

  /** The eye: x z on the map (Mercator metres), k of them a true metre, look { x, z }. Moves the windows, writes the uniforms, returns the pages still to paint, the one that is needed most first. */
  update({ x, z, k, look, anchor, now, dt }) {
    const U = NEAR_UNIFORMS, flat = Math.hypot(look.x, look.z) || 1, ease = 1 - Math.exp(-dt / 0.9), wanted = this.wanted, births = U.uFootPage.value; wanted.length = 0;
    this.lead.x += ((look.x / flat) * LEAD - this.lead.x) * ease; this.lead.z += ((look.z / flat) * LEAD - this.lead.z) * ease;
    U.uFootAt.value.set(x - anchor.x, z - anchor.z, k, now); U.uFootPaint.value = this.own.target.texture; U.uFootField.value = this.field.texture;
    ZOOMS.forEach((zoom, i) => {
      const n = 2 ** zoom, span = WORLD / n, wide = span * WINDOW, cx = x + this.lead.x * wide, cz = z + this.lead.z * wide, px = Math.round((cx + WORLD / 2) / span) - WINDOW / 2, py = Math.round((cz + WORLD / 2) / span) - WINDOW / 2;
      U.uFootWin.value[i].set(mod((x + WORLD / 2) / wide, 1), mod((z + WORLD / 2) / wide, 1), k / wide, span / PAGE / k);
      U.uFootRect.value[i].set((cx - x) / k, (cz - z) / k, (span * (WINDOW / 2 - 0.5)) / k, i);
      for (let j = 0; j < WINDOW; j++) for (let h = 0; h < WINDOW; h++) {
        const gx = px + h, gy = py + j, slot = (gy & 7) * WINDOW + (gx & 7), page = this.pages[i][slot];
        if (page.x !== gx || page.y !== gy) Object.assign(page, { x: gx, y: gy, born: NONE, stale: false, from: null, none: false });
        births[(i * SQUARES + slot) >> 2].setComponent(slot & 3, page.born);
        page.rank = Math.max(Math.abs(gx + 0.5 - (cx + WORLD / 2) / span), Math.abs(gy + 0.5 - (cz + WORLD / 2) / span)) + (NEAR - 1 - i) * OWED;
        if (!(page.born > NONE) || page.stale) wanted.push(page);
      }
    });
    // What HOMES knows of a tile comes later than its streets, and its car parks later still: a few pages a picture are asked whether they were painted from what is known now.
    for (let i = 0; i < 6; i++) { const p = this.pages[(this.turn = (this.turn + 1) % (NEAR * SQUARES)) % NEAR][Math.floor(this.turn / NEAR)]; if (p.born > NONE && p.from !== this._from(p)) p.stale = true; }
    return wanted.sort((a, b) => a.rank - b.rank);
  }
  /** What a page is painted from, as one name. */
  _from(page) { const g = this.land.guests?.(page); return g ? `${g.strips?.id ?? 0}/${g.lots?.id ?? 0}/${this.land.guest.yard.material.uniforms.uYardEdge.value?.id ?? 0}` : 'none'; }

  /** Paints a page and its fields. kit: of its z14 tile (StreetKits.need). */
  paint(gl, page, kit, now) {
    const { own, field, land } = this, up = page.zoom - 14, i = page.x - (kit.tx << up), j = page.y - (kit.ty << up), cell = (j >> (up - 2)) * CELLS + (i >> (up - 2));
    page.from = this._from(page); own.paint(gl, page, kit, now);
    const homes = land.guests?.(page)?.strips, ctx = gl.getContext(), target = gl.getRenderTarget(), auto = gl.autoClear, sort = gl.sortObjects;
    for (const s of [this.edges, this.places]) [kit.strips[cell], homes].forEach((g, n) => { const m = s.children[n]; m.visible = !!g; if (g) m.geometry = g; });
    field.viewport.set((page.x & 7) * FIELD_PX, (page.y & 7) * FIELD_PX, FIELD_PX, FIELD_PX); field.scissor.copy(field.viewport); field.scissorTest = true;
    try {
      gl.autoClear = false; gl.sortObjects = false;
      for (const [s, layer, empty] of [[this.edges, page.level, NOWHERE], [this.places, NEAR + page.level, PLAIN]]) { gl.setRenderTarget(field, layer); ctx.clearBufferfv(ctx.COLOR, 0, empty); gl.render(s, land.camera); }
    } finally { gl.setRenderTarget(target); gl.autoClear = auto; gl.sortObjects = sort; }
  }
  /** After a lost context, or in a new place. */
  reset() { for (const l of this.pages) for (const p of l) { p.x = NaN; p.born = NONE; } }
  /** Bytes on the card. */
  get bytes() { return SIZE * SIZE * 4 * NEAR * 2 + (FIELD_PX * WINDOW) ** 2 * 8 * NEAR * 2; }
  dispose() { this.own.target.dispose(); this.field.dispose(); for (const s of [this.edges, this.places]) for (const m of s.children) m.material.dispose(); for (const v of NEAR_UNIFORMS.uFootPage.value) v.set(NONE, NONE, NONE, NONE); NEAR_UNIFORMS.uFootPaint.value = NEAR_UNIFORMS.uFootField.value = null; }
}
