/** A painted suburb over the streets of a real vector tile (Powell, z14 4411/6192), near and far, for verify-xmas.mjs. */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { SIDE, buildHomes, packHomes, readSite } from '../../lib/fly/finish/homes/build.js';
import { farTile } from '../../lib/fly/finish/homes/far-rows.js';
import { hash, place } from '../../lib/fly/finish/land/streets.js';

export const X = 4411, Y = 6192, SPOT = { lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * (Y + 0.5)) / 2 ** 14))) * 180) / Math.PI, lon: ((X + 0.5) / 2 ** 14) * 360 - 180, blocks: 8, x: X, y: Y };
export const m = ((2 * Math.PI * 6378137) / 2 ** 14 / 4096) * Math.cos((SPOT.lat * Math.PI) / 180), T = 4096 * m;
export const open = () => new VectorTile(new PbfReader(gunzipSync(fs.readFileSync(new URL('./fixtures/powell-14-4411-6192.pbf.gz', import.meta.url)))));

/** The photograph: a roof every 24 m on both sides of the streets people live in. */
function paint(site) {
  const { cell, chains } = site, rgba = new Uint8ClampedArray(SIDE * SIDE * 4), put = (i, r, g, b) => { const n = (hash(i, 1) - 0.5) * 14; rgba[i * 4] = r + n; rgba[i * 4 + 1] = g + n; rgba[i * 4 + 2] = b + n; rgba[i * 4 + 3] = 255; }, roofs = [];
  for (let i = 0; i < SIDE * SIDE; i++) if (site.solid[i] === 1) put(i, 150, 146, 140); else put(i, 88, 104, 62);
  for (const c of chains) if (c.cls === 'minor' && c.lenM > 60) for (const side of [-1, 1]) for (let s = 20; s < c.lenM - 20; s += 24) {
    const [x, y, dx, dy] = place(c, s, side * 19), at = Math.floor(y / cell) * SIDE + Math.floor(x / cell); if (site.solid[at] || !(site.reach[at] > 14) || roofs.some((q) => Math.hypot(q[0] - x, q[1] - y) < 21)) continue; roofs.push([x, y]);
    for (let v = -5.5; v < 5.5; v += cell / 2) for (let u = -7.5; u < 7.5; u += cell / 2) { const i = Math.floor((x + dx * u - dy * v) / cell), j = Math.floor((y + dy * u + dx * v) / cell); if (i >= 0 && j >= 0 && i < SIDE && j < SIDE) put(j * SIDE + i, ...(hash(s, c.id) < 0.5 ? [118, 108, 104] : [96, 98, 106])); }
  }
  return rgba;
}
/** more: what the worker adds to the place ({ xmas: true }), or another tile x, y with the same streets. { built, pack, far, site }. */
export function town(more = {}) { const site = readSite(open(), m), built = buildHomes(site, paint(site), { ...SPOT, ...more }); return { site, built, pack: packHomes(built.homes, T), far: farTile(open(), more.x ?? X, more.y ?? Y, more.xmas) }; }
export const digest = (a) => createHash('sha1').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex').slice(0, 16);
