/** LAND: where the ground canvas looks for a place, and which pages it asks for. No GPU. */
import assert from 'node:assert/strict';
import { GroundCanvas, LAND_UNIFORMS, LEVELS, PAGE, WINDOW } from '../../lib/fly/finish/land/canvas.js';

const WORLD = 2 * Math.PI * 6378137, canvas = new GroundCanvas(), U = LAND_UNIFORMS, SPAN = (z) => WORLD / 2 ** z;
const lon = (d) => (d / 360) * WORLD, lat = (d) => -Math.log(Math.tan(Math.PI / 4 + (d * Math.PI) / 360)) * 6378137;
const step = (x, z, look, agl, anchor, dt = 0.016) => canvas.update({ x, z, look, agl, anchor, now: 1, dt });
const inside = (i, sx, sz) => { const r = U.uLandRect.value[i]; return Math.max(Math.abs(sx - r.x), Math.abs(sz - r.y)) < r.z; };

for (const [name, la, lo] of [['Manhattan', 40.7, -74.02], ['Sydney', -33.86, 151.21], ['Fiji, at the date line', -17.8, 179.9]]) {
  const x = lon(lo), z = lat(la), anchor = { x: x - 1234.5, z: z + 987.6 }, look = { x: 0.6, y: -0.3, z: -0.74 };
  canvas.reset();
  for (let i = 0; i < 300; i++) step(x, z, look, 600, anchor);
  const wanted = step(x, z, look, 600, anchor);
  assert.equal(wanted.length, LEVELS * WINDOW * WINDOW, `${name}: a fresh canvas wants every page`);
  assert.deepEqual([...new Set(wanted.map((p) => p.zoom))].sort(), [14, 15, 16, 17, 18]);
  assert.ok(wanted.every((p, i) => !i || p.rank >= wanted[i - 1].rank), 'nearest first');
  // The shader's address of a point is the page that holds it, and the point keeps its place inside the page.
  for (let i = 0; i < LEVELS; i++) for (let t = 0; t < 40; t++) {
    const zoom = 18 - i, a = t * 2.4, r = ((t % 8) / 8) * WINDOW * 0.45 * SPAN(zoom), c = U.uLandRect.value[i], sx = c.x + Math.cos(a) * r, sz = c.y + Math.sin(a) * r;
    assert.ok(inside(i, sx, sz));
    const w = U.uLandWin.value[i], uv = [sx * w.z + w.x, sz * w.z + w.y].map((v) => v - Math.floor(v)), tile = [(sx + anchor.x + WORLD / 2) / SPAN(zoom), (sz + anchor.z + WORLD / 2) / SPAN(zoom)];
    const slot = Math.floor(uv[1] * WINDOW) * WINDOW + Math.floor(uv[0] * WINDOW), page = canvas.pages[zoom % LEVELS][slot];
    assert.deepEqual([page.x, page.y, page.zoom], [Math.floor(tile[0]), Math.floor(tile[1]), zoom], `${name} z${zoom}`);
    for (const k of [0, 1]) { const d = Math.abs(((uv[k] * WINDOW) % 1) - (tile[k] % 1)); assert.ok(Math.min(d, 1 - d) * PAGE < 0.05, 'texel for texel'); }
  }
}

// Flying on: a page is asked for again only when another place takes its square, and its birth is gone before that.
{
  const x = lon(-74.02), z = lat(40.7), anchor = { x, z }, look = { x: 0, y: -0.2, z: -1 };
  canvas.reset();
  for (let i = 0; i < 300; i++) step(x, z, look, 600, anchor);
  for (const p of canvas.pages.flat()) p.born = 1;
  let asked = 0;
  for (let m = 0; m < 1000; m += 5) for (const p of step(x, z - m, look, 600, anchor)) { asked++; assert.equal(canvas.pages[p.level][p.slot].born < 0, true); p.born = 1; }
  const per = 1000 / SPAN(18) + 1000 / SPAN(17) + 1000 / SPAN(16) + 1000 / SPAN(15) + 1000 / SPAN(14);
  assert.ok(asked > per * WINDOW * 0.7 && asked < (per + LEVELS) * WINDOW, `${asked} pages over a kilometre`);
  // Low down the finest level appears and only the coarsest gives way, after its edge has drawn in. The edge never jumps.
  let was = U.uLandRect.value[LEVELS - 1].z, seen = new Set(), biggest = 0;
  for (const agl of [200, 400]) for (let i = 0; i < 400; i++) {
    for (const p of step(x, z - 1000, look, agl, anchor)) { seen.add(p.zoom); p.born = 1; }
    const now = U.uLandRect.value[LEVELS - 1].z; biggest = Math.max(biggest, Math.abs(now - was)); was = now;
  }
  assert.deepEqual([...seen].sort(), [14, 19]);
  assert.ok(biggest < 0.02 * was, 'the outer edge moves smoothly');
}
console.log('PASS  land canvas: addresses, order, what a kilometre costs, the low level');
