/** Build one 'wild-forest' tile in node from live data: node scripts/wild/forest-tile.mjs <lat> <lon> [near|far] */
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { PbfReader } from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';
register('../_node-resolve.mjs', import.meta.url);
const { buildWildForest } = await import('../../lib/fly/toy-world/worker/wild-forest.js');
const { createTileCtx } = await import('../../lib/fly/toy-world/worker/tile-ctx.js');
const { decodeWorldCover, worldCoverURL } = await import('../../lib/fly/world-cover.js');
const { FORMS } = await import('../../lib/fly/wild/forest-species.js');
const { FOREST } = await import('../../lib/fly/wild/forest-config.js');
export async function buildTile(lat, lon, ring, tier = 'ultra', elev = null) {
  const z = ring === 'far' ? 12 : 14, n = 2 ** z, W = 2 * Math.PI * 6378137;
  const x = Math.floor((lon + 180) / 360 * n), y = Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n);
  const tj = await (await fetch('https://tiles.openfreemap.org/planet')).json();
  const vt = new VectorTile(new PbfReader(new Uint8Array(await (await fetch(tj.tiles[0].replace('{z}', z).replace('{x}', x).replace('{y}', y))).arrayBuffer())));
  const png = await fetch(worldCoverURL(z, x, y)).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  const worldCover = png && decodeWorldCover(new Uint8Array(await sharp(Buffer.from(png)).ensureAlpha().raw().toBuffer()));
  const tileSpan = W / n, mercX0 = -W / 2 + x * tileSpan, mercYTop = W / 2 - y * tileSpan, cx = mercX0 + tileSpan / 2, cz = -(mercYTop - tileSpan / 2);
  const k = 1 / Math.cos(2 * Math.atan(Math.exp(-cz / 6378137)) - Math.PI / 2);
  const options = { wildForest: { ...FOREST.worker, ...FOREST.worker[ring], ring, elev } };
  const r = buildWildForest(createTileCtx(vt, { tileSpan, mercX0, mercYTop, cx, cz, k, z, x, y, t0: 0, worldCover }, { z, x, y, detail: 'wild-forest', options, v: 0 }));
  return { r, z, x, y, k, tileSpan };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , lat, lon, ring = 'near', alt] = process.argv, { r, z, x, y } = await buildTile(+lat, +lon, ring, 'ultra', alt ? new Array(25).fill(+alt) : null);
  if (r.empty) console.log(z, x, y, 'empty', r.reason);
  else { const s = r.wildForest.stats; console.log(z, x, y, { ...s, forms: Object.fromEntries(s.forms.map((c, i) => [FORMS[i].name, c]).filter(e => e[1])) }); }
}
