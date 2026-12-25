import { BufferAttribute, BufferGeometry, DynamicDrawUsage } from 'three';
import { FIELDS } from './hall-kit.js';

/**
 * The halls of all tiles in one geometry and one draw: each tile holds a stretch
 * of the vertices and of the index, and an empty stretch is triangles without area.
 * It keeps one size: growing sent thirty megabytes at once, a jerk of a fifth of
 * a second. Dublin's shops need 690,000 within reach; whoever finds no room lets
 * go of the farthest first (homes-engine.js).
 */
const SIZE = [760000, 1200000], PIECE = 9000;

/** Stretches of a buffer that are free: take(n) -> its start or -1, give(at, n). */
export class Room {
  constructor(size) { this.size = size; this.free = [[0, size]]; }
  take(n) { const f = this.free.find((q) => q[1] >= n); if (!f) return -1; const at = f[0]; f[0] += n; f[1] -= n; return at; }
  give(at, n) { this.free = [...this.free, [at, n]].filter((q) => q[1] > 0).sort((a, b) => a[0] - b[0]); for (let i = this.free.length - 1; i > 0; i--) { const a = this.free[i - 1], b = this.free[i]; if (a[0] + a[1] === b[0]) { a[1] += b[1]; this.free.splice(i, 1); } } }
  fits(n) { return this.free.some((q) => q[1] >= n); }
  get end() { const f = this.free.at(-1); return f && f[0] + f[1] === this.size ? f[0] : this.size; }
}

export class HallStore {
  constructor() {
    const g = (this.geometry = new BufferGeometry()), put = (Type, size, count, share) => new BufferAttribute(new Type(count * size), size, share).setUsage(DynamicDrawUsage);
    for (const [name, [Type, size]] of Object.entries({ ...FIELDS, aSlot: [Uint8Array, 1] })) g.setAttribute(name, put(Type, size, SIZE[0], true)); g.setIndex(put(Uint32Array, 1, SIZE[1], false)); this.clear();
  }
  clear() { const g = this.geometry; this.verts = new Room(SIZE[0]); this.index = new Room(SIZE[1]); this.n = 0; g.index.array.fill(0); g.index.needsUpdate = true; g.setDrawRange(0, 0); }
  fits(kit) { return this.verts.fits(kit.n) && this.index.fits(kit.idx.length); }
  /** kit: arrays of hall-kit.js, which must fit. Yields between pieces of about a third of a megabyte; returns what drop() needs. The index comes last: until then nothing of it is drawn. */
  *add(kit, slot) {
    const at = this.verts.take(kit.n), from = this.index.take(kit.idx.length), g = this.geometry;
    for (let v = 0; v < kit.n; v += PIECE) {
      const n = Math.min(PIECE, kit.n - v); for (const [name, [, size]] of Object.entries(FIELDS)) { const a = g.attributes[name]; a.array.set(kit[name].subarray(v * size, (v + n) * size), (at + v) * size); a.addUpdateRange((at + v) * size, n * size); a.needsUpdate = true; }
      const s = g.attributes.aSlot; s.array.fill(slot, at + v, at + v + n); s.addUpdateRange(at + v, n); s.needsUpdate = true; yield;
    }
    const i = g.index; for (let k = 0; k < kit.idx.length; k++) i.array[from + k] = kit.idx[k] + at; i.addUpdateRange(from, kit.idx.length); i.needsUpdate = true;
    this.n += kit.n; g.setDrawRange(0, this.index.end);
    return { at, n: kit.n, from, count: kit.idx.length };
  }
  drop({ at, n, from, count }) { const i = this.geometry.index; i.array.fill(0, from, from + count); i.addUpdateRange(from, count); i.needsUpdate = true; this.verts.give(at, n); this.index.give(from, count); this.n -= n; this.geometry.setDrawRange(0, this.index.end); }
  dispose() { this.geometry.dispose(); }
}
