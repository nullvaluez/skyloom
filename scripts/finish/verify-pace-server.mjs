/** PACE: what the build packs into the server. A route that reads the disk by a path made while it runs took the whole project along, 1.3 GB, and the host refused it. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const disk = readFileSync('lib/fly/server-disk.mjs', 'utf8'), calls = [...disk.matchAll(/\b(?:path\.join|readFile|writeFile|rename|mkdir)\((.{0,28})/g)];
assert.ok(calls.length >= 6 && calls.every(([, after]) => after.startsWith('/* turbopackIgnore: true */')), 'every path of server-disk.mjs is hidden from the build');

// With a build at hand: no route brings what only we need, and none is large (the pictures for shared links bring 11 MB).
const LIMIT = 30e6, NOT_THERE = /^(?:docs|art|scripts|videos)\//, dir = process.env.FLY_BUILD_DIR || '.next', list = path.join(dir, 'server/app');
const lists = existsSync(list) ? readdirSync(list, { recursive: true }).filter((f) => f.endsWith('.nft.json')).map((f) => path.join(list, f)) : [];
let largest = 0;
for (const f of lists) {
  const files = JSON.parse(readFileSync(f, 'utf8')).files.map((q) => path.resolve(path.dirname(f), q)).filter((q) => existsSync(q) && statSync(q).isFile());
  const size = files.reduce((n, q) => n + statSync(q).size, 0), odd = files.map((q) => path.relative('.', q).replaceAll('\\', '/')).filter((q) => NOT_THERE.test(q)); largest = Math.max(largest, size);
  assert.ok(size < LIMIT && odd.length === 0, `${f}: ${(size / 1e6).toFixed(1)} MB, ${odd.length} files that do not belong into a server, such as ${odd[0]}`);
}
console.log(`PASS  server: ${lists.length ? `${lists.length} routes, the largest brings ${(largest / 1e6).toFixed(1)} MB` : 'its paths are hidden from the build (no build here to look at)'}`);
