// The land round a spotters' hill, from the same open elevation tiles the game draws (AWS Terrarium): metres by latitude
// and longitude, bilinear, finest level first. Tiles are kept in the folder given, so that a second run asks nobody.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const RAD = Math.PI / 180;
export function createRelief(dir, z = 14) {
  const size = 2 ** z, tiles = new Map();
  const xy = (lat, lon) => [((lon + 180) / 360) * size, ((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2) * size];
  async function tile(x, y) {
    const key = `${z}-${x}-${y}`;
    if (!tiles.has(key)) {
      const file = path.join(dir, `${key}.png`);
      if (!fs.existsSync(file)) {
        const answer = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`);
        if (!answer.ok) throw new Error(`${key}: ${answer.status}`);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
      }
      const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      tiles.set(key, Float32Array.from({ length: info.width * info.height }, (_, i) => data[i * 3] * 256 + data[i * 3 + 1] + data[i * 3 + 2] / 256 - 32768));
    }
    return tiles.get(key);
  }
  /** Fetch what lies in the box, [south, west, north, east]. */
  async function load([s, w, n, e]) {
    const [x0, y0] = xy(n, w).map(Math.floor), [x1, y1] = xy(s, e).map(Math.floor);
    for (let y = y0 - 1; y <= y1 + 1; y++) await Promise.all(Array.from({ length: x1 - x0 + 3 }, (_, i) => tile(x0 - 1 + i, y)));
  }
  const px = (X, Y) => tiles.get(`${z}-${X >> 8}-${Y >> 8}`)?.[(Y & 255) * 256 + (X & 255)] ?? NaN;
  function height(lat, lon) {
    const [x, y] = xy(lat, lon).map((v) => v * 256 - 0.5), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
    return (px(i, j) * (1 - a) + px(i + 1, j) * a) * (1 - b) + (px(i, j + 1) * (1 - a) + px(i + 1, j + 1) * a) * b;
  }
  return { load, height };
}
export const metres = (lat) => [111132.95 - 559.85 * Math.cos(2 * lat * RAD), 111412.88 * Math.cos(lat * RAD) - 93.5 * Math.cos(3 * lat * RAD)];
