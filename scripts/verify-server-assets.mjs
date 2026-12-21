import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import paths from './beta-paths.cjs';

// The Netlify Next.js adapter copies standalone dependencies into the
// server function. A computed path under public/ can trace the whole game.
const build = process.argv[2] ?? paths.buildDir;
const trace = join(build, 'server/app/og/flight/[id]/route.js.nft.json');
const { files } = JSON.parse(readFileSync(trace, 'utf8'));
const assets = files.map(file => resolve(dirname(trace), file))
  .filter(file => !relative('public', file).startsWith('..'));
const bytes = assets.reduce((sum, file) => sum + statSync(file).size, 0);
const unrelated = assets.filter(file => !/^(stills|adventures)[/\\]/.test(relative('public', file)));
assert.equal(unrelated.length, 0,
  `Share cards traced ${unrelated.length} unrelated public assets (${bytes} total public bytes), including ${unrelated.slice(0,3).map(file=>relative('.',file)).join(', ')}`);
console.log(`PASS share card route traces ${assets.length} public files (${bytes} bytes), no game assets`);
