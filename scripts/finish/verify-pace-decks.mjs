/** PACE: the decks of ordinary bridges, road tile by road tile (lib/fly/finish/pace/decks.js). The same decks as in one piece, but a road tile that comes costs its own decks and no others. */
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const { BufferGeometry, Mesh, MeshBasicMaterial } = await import('three'), { DeckTiles } = await import('../../lib/fly/finish/pace/decks.js'), { BRIDGE_DRAW, HALF_TILE, buildDecks } = await import('../../lib/fly/bridge-decks.js'), { groundChanges } = await import('../../lib/fly/terrain-ground-query.js');
let n = 0; const ok = (name) => { n++; console.log(`PASS  ${name}`); };
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const SPAN = HALF_TILE * 2, I0 = -1682, J0 = -1017, at = (i, j) => [(I0 + i + 0.5) * SPAN, (J0 + j + 0.5) * SPAN], kOf = (z) => Math.cosh(z / 6378137), K = kOf(at(0, 0)[1]);
/** A road tile with some bridges: every third a high one, the rest low; every fourth lies across the edge to the east. */
function road(i, j, decks = 12) {
  const [cx, cz] = at(i, j), pts = [], chains = [], clr = [], ribbon = [];
  for (let c = 0; c < decks; c++) {
    const m = 4 + Math.floor(rnd() * 9), high = c % 3 === 0, tall = high ? 20 : 5.5, x = Math.round(c % 4 === 3 ? HALF_TILE - 60 : (rnd() - 0.5) * SPAN * 0.8), z = Math.round((rnd() - 0.5) * SPAN * 0.8), d = c % 4 === 3 ? 0 : rnd() * 6, first = pts.length / 2, on = (f) => [x + Math.cos(d) * 25 * (m - 1) * f, z + Math.sin(d) * 25 * (m - 1) * f];
    for (let q = 0; q < m; q++) { pts.push(...on(q / (m - 1))); clr.push(tall); }
    chains.push(first, m, 12, tall, 2, 1, 1, 0, m * 25, 2); ribbon.push(c * 30, 30, ...on(0.25), ...on(0.5), ...on(0.75));
  }
  const array = Uint32Array.from({ length: decks * 30 }, (_, q) => q + 1), index = { array, addUpdateRange() {}, set needsUpdate(_) { index.sent = (index.sent ?? 0) + 1; } };
  return { cx, cz, state: 'ready', decks, stations: pts.length / 2, bridges: { pts: Float32Array.from(pts), chains: Float32Array.from(chains), clr: Float32Array.from(clr), ribbon: Float32Array.from(ribbon) }, mesh: { geometry: { index }, userData: { bendMarginM: 40 } } };
}
const hiddenOf = (ch) => { let k = 0; for (let c = 0; c < ch.decks; c++) if (ch.mesh.geometry.index.array[c * 30] === 0) k++; return k; };
function bench(size = 2) {
  const engine = { chunks: new Map() }, asked = { n: 0 }, material = new MeshBasicMaterial(), scene = [], sample = (x, z) => { asked.n++; return { elev: Math.round(10 + 5 * Math.sin(x / 300) + 3 * Math.cos(z / 500)), tileZ: 15 }; };
  for (let i = -size; i <= size; i++) for (let j = -size; j <= size; j++) engine.chunks.set(`${i}/${j}`, road(i, j));
  const tiles = new DeckTiles(engine, () => ({ mesh: new Mesh(new BufferGeometry(), material), glow: new Mesh(new BufferGeometry(), material) }), ({ mesh, glow }) => { scene.push(mesh, glow); return [mesh, glow]; });
  const w = { px: at(0, 0)[0], pz: at(0, 0)[1], maxVerts: 2e5, side: true, sample, kOf, held: () => w.hold === true }; let t = 100;
  const fly = (secs) => { for (let q = 0; q < secs * 60; q++) tiles.turn((t += 1 / 60), w); };
  return { engine, asked, tiles, w, fly, scene, sample };
}
const whole = (b, x = 0, z = 0) => { const it = buildDecks([...b.engine.chunks.values()], b.sample, x, z, kOf, b.w.px, b.w.pz, b.w.maxVerts, true); let r; do r = it.next(); while (!r.done); return r.value; };
/** All triangles drawn, each by its corners on the map. */
const drawn = (meshes) => { const out = []; for (const m of meshes) { if (!m.visible) continue; const g = m.geometry, p = g.attributes.position.array, ix = g.index.array, most = Math.min(ix.length, g.drawRange.count); for (let q = 0; q < most; q += 3) out.push([0, 1, 2].map((e) => { const v = ix[q + e] * 3; return `${Math.round(p[v] + m.position.x)},${Math.round(p[v + 1])},${Math.round(p[v + 2] + m.position.z)}`; }).join(' ')); } return out; };
const live = groundChanges.live, since = groundChanges.changedSince; let finer = false; groundChanges.live = () => true; groundChanges.changedSince = () => finer;

{ const b = bench(), o = at(0, 0); b.fly(3); const m = new Mesh(whole(b, ...o).geometry, new MeshBasicMaterial()); m.position.set(o[0], 0, o[1]);
  const mine = drawn(b.scene.filter((_, q) => q % 2 === 0)), all = drawn([m]), have = new Set(mine), lost = all.filter((x) => !have.has(x)).length;
  assert.ok(all.length > 3000, `${all.length} triangles in one piece`); assert.ok(lost < all.length * 0.03, `${lost} of ${all.length} triangles of the old way are not drawn`); assert.ok(mine.length < all.length * 2.2, 'and not many more');
  ok(`what one piece draws is drawn tile by tile: ${all.length} triangles (${lost} rounded to the next metre), ${mine.length} with the rest of their tiles`); }

{ const b = bench(), { engine, asked } = b, comes = engine.chunks.get('2/0'), own = comes.stations; engine.chunks.delete('2/0'); b.fly(3); engine.chunks.set('2/0', comes); asked.n = 0; b.fly(3); const mine = asked.n; asked.n = 0; whole(b); const old = asked.n;
  assert.ok(old > own * 6, `the old way asks the ground ${old} times`); assert.equal(mine, own); ok(`a road tile that comes: the ground is asked ${mine} times, for its own decks only (in one piece ${old})`);
  asked.n = 0; b.fly(20); assert.equal(asked.n, 0); ok('nothing is built again while the ground stays as it is'); }

{ const b = bench(1); b.engine.chunks.clear(); b.engine.chunks.set('0/0', road(0, 0)); const ch = b.engine.chunks.get('0/0'), high = Math.ceil(ch.decks / 3), z0 = at(0, 0)[1];
  b.w.pz = z0 - HALF_TILE - 8200 * K; b.fly(2); assert.equal(b.tiles.tiles.size, 0); b.w.pz = z0 - HALF_TILE - 7400 * K; b.fly(2); const tile = b.tiles.tiles.get('0/0'); assert.ok(tile?.v, 'it is ready before it is near enough'); assert.equal(tile.deck.visible, false); assert.equal(hiddenOf(ch), 0);
  const [low, tall] = tile.v.boxes; b.w.px = (tall[0] + tall[2]) / 2; b.w.pz = tall[1] - 6000 * K; b.fly(2); assert.equal(tile.state, 1); assert.equal(tile.deck.geometry.drawRange.count, tile.v.tall.index); assert.equal(hiddenOf(ch), high); ok('the high decks from seven kilometres on, and only their lights leave the ground');
  b.w.px = (low[0] + low[2]) / 2; b.w.pz = low[1] - 3900 * K; b.fly(2); assert.equal(tile.state, 2); assert.equal(hiddenOf(ch), ch.decks); assert.equal(tile.deck.geometry.drawRange.count, tile.v.geometry.index.count); ok('the low ones from four on');
  b.w.pz = low[1] - 4200 * K; b.fly(2); assert.equal(tile.state, 2, 'a little further off nothing changes'); b.w.pz = low[1] - 4400 * K; b.fly(2); assert.equal(tile.state, 1); assert.equal(hiddenOf(ch), high); ok('whoever circles at the edge sees nothing come and go'); }

{ const b = bench(); b.fly(3); const east = b.engine.chunks.get('1/0'), mid = b.engine.chunks.get('0/0'); assert.equal(hiddenOf(east), east.decks);
  const row = east.bridges.ribbon, p0 = mid.bridges.pts, [q, m] = mid.bridges.chains.slice(30); for (let p = 0; p < 3; p++) { const s = q + Math.min(m - 1, 1 + p); row[2 + p * 2] = p0[s * 2] + mid.cx - east.cx; row[3 + p * 2] = p0[s * 2 + 1]; } // a light of this tile that only a deck of the tile west of it carries
  b.tiles.dirty.add(east); b.fly(1); assert.equal(hiddenOf(east), east.decks); b.engine.chunks.delete('0/0'); b.fly(2); assert.equal(hiddenOf(east), east.decks - 1, 'its light is back'); assert.equal(b.tiles.tiles.has('0/0'), false);
  const seen = b.scene.filter((o) => o.visible).length, meshes = b.scene.length; b.engine.chunks.set('0/0', road(0, 0)); b.fly(3); assert.equal(b.scene.length, meshes, 'the meshes are used again'); assert.ok(b.scene.filter((o) => o.visible).length > seen); ok('a tile that goes gives the lights beside it back, and its meshes to the next'); }

{ const b = bench(1); b.fly(3); b.asked.n = 0; const near = [...b.tiles.tiles.values()].filter((x) => x.dist < BRIDGE_DRAW.nearM), was = near.map((x) => x.state), old = near.map((x) => x.v), gone = [];
  finer = true; b.fly(0.5); assert.equal(b.asked.n, 0, 'not at once'); for (let q = 0; q < 300; q++) { b.fly(1 / 60); if (near.some((x, k) => x.state !== was[k] || !x.deck.visible)) gone.push(q); } assert.ok(b.asked.n >= near.reduce((s, x) => s + x.ch.stations, 0)); finer = false; assert.ok(near.every((x, k) => x.v !== old[k])); assert.deepEqual(gone, [], 'a deck was missing'); ok('finer ground under a tile: its decks are laid on it a few seconds later, and never missing meanwhile'); }

{ const b = bench(); b.w.hold = true; b.fly(2); assert.equal(b.tiles.tiles.size, 0); b.w.hold = false; b.w.maxVerts = 6000; b.fly(4); const list = [...b.tiles.tiles.values()].sort((p, q) => p.dist - q.dist), sum = list.reduce((s, x) => s + (x.state === 2 ? x.v.verts : x.state === 1 ? x.v.tall.verts : 0), 0); assert.ok(sum <= 6000 && sum > 3000, `${sum}`); assert.equal(list[0].state, 2); assert.equal(list[list.length - 1].state, 0); ok('never more than may be drawn, the nearest first; none before the houses stand'); }

{ const b = bench(1); b.fly(3); for (const x of b.tiles.tiles.values()) for (const g of [x.deck.geometry, x.glow.geometry]) { const { center: c, radius } = g.boundingSphere, p = g.attributes.position.array; for (let q = 0; q < p.length; q += 3) assert.ok(Math.hypot(p[q] - c.x, p[q + 1] - c.y, p[q + 2] - c.z) <= radius - 39, 'a corner outside its ball'); } ok('every corner stands in the ball of its tile, with room for the bend of the earth'); }
Object.assign(groundChanges, { live, changedSince: since });
console.log(`${n} passed`);
