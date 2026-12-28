/** Real towns for whoever walks and falls in node: the building layer of the map the game itself uses (fixtures/*.pbf.gz) as solid blocks, on land of our own making. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { PbfReader } from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';

const EARTH = 2 * Math.PI * 6378137;
export const TOWNS = { battery: [14, 4823, 6160], sydney: [14, 15073, 9830], powell: [14, 4411, 6192] };
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };

/** land(x, z): m over the sea at an absolute scene point; water(x, z). Answers { k, x, z: its middle, blocks, world: the senses of surface.js, columns: for runtime.satBuildings }. */
export function town(name, { land = () => 12, water = () => false, kind = () => 'grass' } = {}) {
  const [zoom, tx, ty] = TOWNS[name], span = EARTH / 2 ** zoom, x0 = tx * span - EARTH / 2, z0 = ty * span - EARTH / 2, lat = Math.atan(Math.sinh(-(z0 + span / 2) / 6378137)), k = 1 / Math.cos(lat);
  const layer = new VectorTile(new PbfReader(gunzipSync(readFileSync(new URL(`fixtures/${name}-${zoom}-${tx}-${ty}.pbf.gz`, import.meta.url))))).layers.building, blocks = [];
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i);
    for (const ring of f.type === 3 ? f.loadGeometry() : []) {
      const p = ring.flatMap((q) => [x0 + (q.x / layer.extent) * span, z0 + (q.y / layer.extent) * span]), xs = p.filter((_, j) => j % 2 === 0), zs = p.filter((_, j) => j % 2);
      if (p.length < 8 || Math.min(...xs) < x0 || Math.max(...xs) > x0 + span || Math.min(...zs) < z0 || Math.max(...zs) > z0 + span) continue;
      let area = 0; for (let j = 0, q = p.length - 2; j < p.length; q = j, j += 2) area += p[q] * p[j + 1] - p[j] * p[q + 1];
      const x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2, high = f.properties.render_height ?? 5, foot = land(x, z);
      blocks.push({ x, z, r: Math.max(...xs.map((v, j) => Math.hypot(v - x, zs[j] - z))), topY: foot + high, bottomY: foot + (f.properties.render_min_height ?? 0) - 3, high, p, out: Math.sign(area), solid: true });
    }
  }
  return { k, lat: (lat * 180) / Math.PI, x: x0 + span / 2, z: z0 + span / 2, span, blocks, inside, ...senses(blocks, { land, water, kind }) };
}
/** A place of our own making. list: [{ x, z: m from the middle, wide, deep, high m, front: the heading its door looks at }] round (x0, z0), absolute; each gets `ring`: metres from its middle, as a chosen house has it (address/pin.js). */
export function estate(x0, z0, list, { land = () => 12, water = () => false, kind = () => 'grass' } = {}) {
  const lat = Math.atan(Math.sinh(-z0 / 6378137)), k = 1 / Math.cos(lat), blocks = list.map((h) => {
    const s = Math.sin(h.front ?? 0), c = Math.cos(h.front ?? 0), ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const u = (a * h.wide) / 2, v = (b * h.deep) / 2; return [c * u - s * v, s * u + c * v]; }), x = x0 + h.x * k, z = z0 + h.z * k, foot = land(x, z);
    // A box, as the homes of the game have one: the service asks building-contact.js, and that takes a block without triangles for the round tower about it.
    return { ...h, ring, x, z, r: (k * Math.hypot(h.wide, h.deep)) / 2, topY: foot + h.high, bottomY: foot - 3, box: { ux: c, uz: s, hw: (k * h.wide) / 2, hd: (k * h.deep) / 2, eave: foot + h.high, along: 1 } };
  });
  return { k, lat: (lat * 180) / Math.PI, x: x0, z: z0, blocks, inside, ...senses(blocks, { land, water, kind }) };
}
function senses(blocks, { land, water, kind }) {
  const CELL = 90, grid = new Map(), key = (i, j) => `${i},${j}`;
  for (const b of blocks) for (let i = Math.floor((b.x - b.r) / CELL); i <= Math.floor((b.x + b.r) / CELL); i++) for (let j = Math.floor((b.z - b.r) / CELL); j <= Math.floor((b.z + b.r) / CELL); j++) { const c = key(i, j); if (!grid.has(c)) grid.set(c, []); grid.get(c).push(b); }
  const columns = (x, z, r, bottom = -Infinity) => { const out = new Set(); for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const b of grid.get(key(i, j)) ?? []) if (b.topY >= bottom && Math.hypot(b.x - x, b.z - z) <= b.r + r) out.add(b); return [...out]; };
  /** Straight down or level, the two ways surface.js asks. */
  const hit = (from, to, b, normal) => {
    if (from.x === to.x && from.z === to.z) return inside(b.p, from.x, from.z) && (from.y - b.topY) * (to.y - b.topY) <= 0 ? (from.y - b.topY) / (from.y - to.y) : Infinity;
    if (from.y > b.topY || from.y < b.bottomY) return Infinity;
    let best = Infinity;
    const { p } = b, dx = to.x - from.x, dz = to.z - from.z;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const ex = p[i] - p[j], ez = p[i + 1] - p[j + 1], den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((p[j] - from.x) * ez - (p[j + 1] - from.z) * ex) / den, u = ((p[j] - from.x) * dz - (p[j + 1] - from.z) * dx) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && t < best) { best = t; if (normal) { normal.x = ez * b.out; normal.y = 0; normal.z = -ex * b.out; } }
    }
    return best;
  };
  return { columns, world: { heightAt: land, columns, hit, water, kind } };
}
