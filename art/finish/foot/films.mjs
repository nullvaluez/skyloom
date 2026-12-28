/** Flies the parachute (canopy.mjs), says how it flew, writes its films into work/ and packs them (pack.py) as public/finish/foot/canopy.bin.   node films.mjs [look DIR]
 * work/dyes.json: the cloth of the aircraft's house paint as the game wears it, for the path tracer (look/); alone: node films.mjs dyes */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NYLON, dyesOf, rampOf } from '../../../lib/fly/finish/foot/kit/dyes.js';
import { NODES } from '../../../lib/fly/finish/foot/kit/pattern.js';
import { films, flyAll } from './canopy.mjs';

const work = new URL('./work/', import.meta.url), HOUSE = [[0.86, 0.86, 0.83], [0.020, 0.085, 0.270], [0.86, 0.33, 0.03], [0.5, 0.5, 0.5]];
mkdirSync(work, { recursive: true });
writeFileSync(new URL('dyes.json', work), JSON.stringify({ nylon: [...NYLON.back, ...NYLON.through], ramp: rampOf(dyesOf(HOUSE)) }));
if (process.argv[2] === 'dyes') process.exit();
const { a, b, d, o } = flyAll(), names = Object.keys(films);
writeFileSync(new URL('films.json', work), JSON.stringify({ nodes: NODES, films: Object.fromEntries(names.map((n) => [n, { hz: films[n].hz, loop: films[n].loop, n: films[n].frames.length }])) }));
writeFileSync(new URL('films.f32', work), Buffer.concat(names.flatMap((n) => films[n].frames.map((f) => Buffer.from(f.buffer)))));
console.log(`${NODES} nodes, ${a.c.links.length} links, ${a.c.panels.length} panels; upper skin ${a.c.area.toFixed(1)} m^2`);
for (const [n, r] of [['fly', a], ['brake', b], ['dive', d]]) console.log(`${n}: the air pulls ${r.pull.map((x) => x.toFixed(0)).join(', ')} N (x, y, z)`);
const every = (list, tell) => list.filter((_, i) => i % 12 === 0).map(tell).join(' ');
console.log('open, every .2 s: share of the upper skin that stands', every(o.area, (x) => x.toFixed(2)));
console.log('open, every .2 s: height of the slider', every(o.slid, (x) => x.toFixed(2)));
console.log('open, every .2 s: m/s and g', every(o.fell, ([v, g]) => `${v.toFixed(0)}/${g.toFixed(1)}`));
const packed = spawnSync('python', [fileURLToPath(new URL('pack.py', import.meta.url))], { encoding: 'utf8' });
console.log(packed.stdout || packed.stderr);
if (process.argv[2] === 'look') (await import('./canopy-look.mjs')).look(films, process.argv[3] ?? './look');
process.exitCode = packed.status;
