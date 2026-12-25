import { hashU } from '../../toy-world/worker/ground-canopy.js';
import { KINDS } from './kinds.js';

/**
 * Rocks that stand where a list says: found once from the relief by
 * art/finish/life/stands.mjs, fetched when one comes near. Each takes two texels of
 * the table's list of ways: where it stands (m from its group's place), the way it looks, its size; and one
 * more: the colour of the ground there, which it has too.
 */
const SITES = { goreme: [38.645, 34.840, 8], bryce: [37.617, -112.160, 3] }; // lat, lon, how far round it they reach (km)
export const FIRST = 7168, ROOM = 1024; // of the 8192 texels the lifts have those before
const R = 6378137, BLOCK = 1300;

export class Stands {
  constructor(director, table) { this.director = director; this.table = table; this.up = new Map(); this.asked = -9; }
  reset() { this.up.clear(); this.asked = -9; }
  update(c) {
    if (c.t - this.asked < 1) return; this.asked = c.t;
    for (const [name, [lat, lon, round]] of Object.entries(SITES)) {
      const away = Math.hypot((lat - c.lat) * 111.2, (lon - c.lon) * 111.2 * Math.cos((lat * Math.PI) / 180)) - round, up = this.up.get(name);
      if (up && away > 20) { for (const g of up.groups) this.director.end(g, c.t); this.up.delete(name); }
      else if (!up && away < 15) {
        const mine = { groups: [] }; this.up.set(name, mine);
        fetch(`/finish/life/stands-${name}.json`).then((r) => { if (!r.ok) throw new Error(`http-${r.status}`); return r.json(); }).then((list) => { if (this.up.get(name) === mine) this._stand(mine, list, c); }).catch(() => setTimeout(() => this.up.get(name) === mine && this.up.delete(name), 6000));
      }
    }
  }
  _stand(mine, { at: [lat, lon], models, items }, c) {
    const k = 1 / Math.cos((lat * Math.PI) / 180), x0 = (lon * Math.PI * R) / 180, z0 = -Math.asinh(Math.tan((lat * Math.PI) / 180)) * R, sets = new Map(), ways = this.table.ways.image.data; let next = FIRST;
    for (let i = 0; i + 7 < items.length; i += 8) { const key = `${items[i]},${Math.floor(items[i + 1] / BLOCK)},${Math.floor(items[i + 2] / BLOCK)}`; if (!sets.has(key)) sets.set(key, []); sets.get(key).push(items.slice(i, i + 8)); }
    for (const [key, set] of sets) {
      if (next + set.length * 2 > FIRST + ROOM) break; const n = set.length, mean = (j) => set.reduce((s, q) => s + q[j], 0) / n, x = mean(1), z = mean(2), row = KINDS[models[set[0][0]]];
      set.forEach((q, i) => ways.set([q[1] - x, q[2] - z, q[3], q[4], q[5], q[6], q[7], 0], (next + i * 2) * 4));
      const g = this.director.fix(row, hashU(Math.round(x), Math.round(z)), x0 + x * k, z0 + z * k, n, { k, yaw: 0, wide: Math.max(...set.map((q) => Math.hypot(q[1] - x, q[2] - z))) / 1.7, p: [next, 0, row.p[2], 0] }, c); if (g) mine.groups.push(g); next += n * 2;
    }
    this.table.ways.needsUpdate = true;
  }
}
