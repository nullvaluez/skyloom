// A terrain swap can complete between two multi-frame LOD plans. Keep a
// geographic index of the drawn stems so their feet can follow that change
// without moving their XZ, waiting for a replan, or clearing a whole tile.
const WORLD = 2 * Math.PI * 6378137;
const CELLS = 65536, SPAN = WORLD / CELLS;

export class ForestContacts {
  constructor() {
    this.drawn = new Map();
    this.building = null;
    this.pending = new Set();
    this.cells = [];
    this.nextCheck = 0;
    this.lastX = Infinity;
    this.lastZ = Infinity;
  }
  begin() { this.building = new Map(); }
  add(ch, id, row, x, z) {
    const tx = Math.floor((x + WORLD / 2) / SPAN), tz = Math.floor((z + WORLD / 2) / SPAN);
    const key = tz * CELLS + tx;
    let cell = this.building.get(key);
    if (!cell) {
      cell = { tx, tz, ch, rows: [], ids: [], dirty: false, cursor: 0 };
      this.building.set(key, cell);
    }
    cell.rows.push(row); cell.ids.push(id);
  }
  terrainChanged(tile) {
    if (!(tile.z >= 12)) return;
    const width = CELLS / 2 ** tile.z, x = tile.x * width, z = tile.y * width;
    for (const map of [this.drawn, this.building]) {
      if (!map) continue;
      for (const cell of map.values()) {
        if (cell.tx >= x+width || cell.tx+1 <= x || cell.tz >= z+width || cell.tz+1 <= z) continue;
        if (cell.dirty && cell.cursor) cell.again = true;
        cell.dirty = true;
        if (map === this.drawn) this.pending.add(cell);
      }
    }
  }
  publish() {
    this.drawn = this.building;
    this.building = null;
    this.pending.clear();
    this.cells = Array.from(this.drawn.values());
    for (const cell of this.cells) if (cell.dirty) this.pending.add(cell);
  }
  // A terrain merge can change which of two already resident surfaces is
  // drawn. Check a few cells as the aircraft moves, including such quiet swaps.
  checkMoving(engine, meshes, x, z) {
    if (!this.cells.length || (x-this.lastX)**2 + (z-this.lastZ)**2 < 16) return;
    this.lastX = x; this.lastZ = z;
    for (let n = 0; n < Math.min(8,this.cells.length); n++) {
      const cell = this.cells[this.nextCheck++ % this.cells.length];
      if (cell.dirty) continue;
      const at = (cell.check ?? 0) % cell.rows.length;
      cell.check = at+1;
      const row = cell.rows[at], mesh = row < 0 ? meshes.far : meshes.near, i = row < 0 ? ~row : row;
      const y = mesh.instanceMatrix.array[i*16+13] + .38;
      if (Math.abs(engine.forestContactHeight(cell.ch,cell.ids[at])-y) <= .6) continue;
      cell.dirty = true; this.pending.add(cell);
      const staged = this.building?.get(cell.tz*CELLS+cell.tx);
      if (staged) staged.dirty = true;
    }
  }
  repair(engine, meshes, k, deadline) {
    let work = 0;
    for (const cell of this.pending) {
      while (cell.cursor < cell.rows.length) {
        const at = cell.cursor++, encoded = cell.rows[at], id = cell.ids[at];
        const mesh = encoded < 0 ? meshes.far : meshes.near, i = encoded < 0 ? ~encoded : encoded;
        const matrices = mesh.instanceMatrix, info = mesh.geometry.attributes.aWpDens;
        const y = i*16+13, visible = i*3+2;
        const previous = info.array[visible] > 0 ? matrices.array[y]+.38 : NaN;
        const h = engine.remeasureForestRoot(cell.ch,id,k,previous);
        const show = Number.isFinite(h) ? 1 : 0;
        if (show && Math.abs(h-.38-matrices.array[y]) > .08) {
          matrices.array[y] = h-.38;
          matrices.addUpdateRange(y,1); matrices.needsUpdate = true;
        }
        if (info.array[visible] !== show) {
          info.array[visible] = show;
          info.addUpdateRange(visible,1); info.needsUpdate = true;
        }
        if ((++work & 7) === 0 && performance.now() >= deadline) return;
      }
      this.pending.delete(cell);
      cell.cursor = 0;
      cell.dirty = !!cell.again;
      cell.again = false;
      if (cell.dirty) this.pending.add(cell);
    }
  }
}
