import { Box2, BufferAttribute, BufferGeometry, DataTexture, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, LinearFilter, RedFormat, RGBAFormat, RGFormat, UnsignedByteType, Vector2 } from 'three';
import { CELLS, LAMP, STRIP, WALL } from '../land/kit-format.js';
import { blend } from './exchange.js';
import { PAVE, TAR } from './paving-kinds.js';
import { NOTHING, YARD_UNIFORMS } from './plot-shader.js';
import { OPEN, TONE } from './yard.js';

/** What the worker painted round a tile's homes (paint.js, yard.js) as geometry and textures for LAND's canvas: a cell of a z16 tile each, and one of all. */
const corners = new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3), quad = new BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
const whole = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), ALL = CELLS * CELLS;
const FIELDS = { lots: [STRIP, { aLine: [4, 0], aData: [4, 4], aMore: [2, 8] }], strips: [STRIP, { aLine: [4, 0], aData: [4, 4], aMore: [2, 8] }], walls: [WALL, { aLine: [4, 0], aMore: [2, 4] }], lamps: [LAMP, { aLamp: [4, 0] }] };

const REGION = new Box2(), TO = new Vector2();

export class HomePaint {
  constructor(kit) {
    this.owned = []; this.waiting = [];
    const image = (this.image = (data, size, format) => { const t = new DataTexture(data, size, size, format, UnsignedByteType); t.minFilter = t.magFilter = LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; t.source.dataReady = false; this.owned.push(t); this.waiting.push(t); return t; }); // load() fills them
    this.open = image(kit.open, OPEN, RedFormat); this.tone = image(kit.tone, TONE, RGBAFormat); this.golf = kit.golf ? image(kit.golf, OPEN, RGFormat) : null; this.pave(kit.pave);
    this.lists = {}; for (const name in FIELDS) { const { data, at, of } = kit[name]; if (of) this.lists[name] = { rows: data, from: at, of, words: FIELDS[name][0] }; this._draw(name, data, at); }
  }
  /** One kind of lines as geometry: for each cell, and for all of them. */
  _draw(name, data, at) {
    const [size, fields] = FIELDS[name], buffer = data.length ? new InstancedInterleavedBuffer(data, size) : null;
    this[name] = Array.from({ length: ALL + 1 }, (_, i) => {
      const from = i === ALL ? 0 : at[i], to = i === ALL ? at[ALL] : at[i + 1];
      if (!buffer || to === from) return null;
      const g = new InstancedBufferGeometry(); g.setIndex(quad); g.setAttribute('position', corners); g.instanceCount = to - from;
      for (const [field, [n, offset]] of Object.entries(fields)) g.setAttribute(field, new InterleavedBufferAttribute(buffer, n, from * size + offset, true)); // shares of 32,767: `whole` in ../land/kit-format.js
      this.owned.push(g);
      return g;
    });
  }
  /** What lies round the homes `ids` (a Set) from another build of the tile (exchange.js); whoever shows it paints those pages again. */
  exchange(kit, ids) {
    for (const [name, old] of Object.entries(this.lists)) {
      if (!kit?.[name]?.of) continue; const { data, at, of } = kit[name], next = (this.lists[name] = blend(old, { rows: data, from: at, of }, ids, name === 'strips' ? (rows, o) => rows[o + 6] : null)), was = new Set(this[name].filter(Boolean)); // the painter goes by their kind
      this.owned = this.owned.filter((g) => !was.has(g)); for (const g of was) free(g); this._draw(name, next.rows, next.from);
    }
  }
  /** The tile's car parks and yards (paving.js); those of the first picture come after the rest, and wait for a load() of their own. */
  pave(kit) { if (kit) { this.edge = this.image(kit.edge, PAVE, RedFormat); this.tar = this.image(kit.tar, TAR, RedFormat); } }
  /** Takes the textures to the graphics card, a quarter of a megabyte a step. */
  *load(renderer) {
    for (const t of this.waiting) {
      const { data, width } = t.image, bytes = data.length / width, rows = Math.max(1, Math.floor(262144 / bytes)); renderer.initTexture(t);
      for (let y = 0; y < width; y += rows) { const n = Math.min(rows, width - y), src = new DataTexture(data.subarray(y * bytes, (y + n) * bytes), width, n, t.format, UnsignedByteType); src.unpackAlignment = 1; renderer.copyTextureToTexture(src, t, REGION.set(REGION.min.set(0, 0), REGION.max.set(width, n)), TO.set(0, y)); src.dispose(); yield; }
    }
    this.waiting = [];
  }
  /** The geometry of one page of the canvas; the yard's textures are set for the drawing that follows. */
  page(page) {
    const up = page.zoom - 14, i = (page.x >> (up - 2)) & (CELLS - 1), j = (page.y >> (up - 2)) & (CELLS - 1), c = up < 2 ? ALL : j * CELLS + i;
    YARD_UNIFORMS.uYardOpen.value = this.open; YARD_UNIFORMS.uYardTone.value = this.tone; YARD_UNIFORMS.uYardGolf.value = this.golf ?? NOTHING; const paved = this.edge && !this.waiting.length; YARD_UNIFORMS.uYardEdge.value = paved ? this.edge : NOTHING; YARD_UNIFORMS.uYardTar.value = paved ? this.tar : NOTHING;
    return { yard: whole, lots: this.lots[c], strips: this.strips[c], fields: this.strips[c], walls: this.walls[c], lamps: this.lamps[c] };
  }
  /** The square's own buffers serve every tile: whoever goes with them on takes them from the others. */
  dispose() { for (const g of this.owned) free(g); }
}
const free = (g) => { if (g.isBufferGeometry) { g.setIndex(null); g.deleteAttribute('position'); } g.dispose(); };

/** Pages painted before the homes of their tile were known are painted once more where they are. */
export function repaint(canvas, tx, ty) {
  for (const level of canvas.pages) for (const p of level) if (p.x >> (p.zoom - 14) === tx && p.y >> (p.zoom - 14) === ty) p.stale = true;
}
/** Only those pages that show a piece of ground round one of the places [x, z], r to every side (map metres). */
export function repaintRound(canvas, places, r) {
  const WORLD = 2 * Math.PI * 6378137; for (const level of canvas.pages) for (const p of level) { const span = WORLD / 2 ** p.zoom, x = p.x * span - WORLD / 2, z = p.y * span - WORLD / 2; if (places.some(([a, b]) => a > x - r && a < x + span + r && b > z - r && b < z + span + r)) p.stale = true; }
}
