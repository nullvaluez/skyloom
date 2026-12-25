/** node art/finish/screens/trace-silhouettes.mjs : public/finish/screens/silhouettes.json from the models the hangar shows today. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '../../..');
register(pathToFileURL(path.join(ROOT, 'scripts/_node-resolve.mjs')).href);
const lib = (f) => import(pathToFileURL(path.join(ROOT, 'lib/fly', f)).href);
const { PLAYER_AIRCRAFT, resolveAircraft } = await lib('player-aircraft.js');
const { aircraftPresentation } = await lib('cinematic-earth.js');
const list = PLAYER_AIRCRAFT.map(({ id }) => {
  const e = aircraftPresentation(resolveAircraft(id), false, { visuals: 'enhanced', mapStyle: 'satellite' });
  return { id, file: path.join(ROOT, 'public', e.url), length: e.targetLenM, yaw: e.yawFixRad ?? 0 };
});
const src = path.join(mkdtempSync(path.join(os.tmpdir(), 'silhouettes-')), 'list.json');
writeFileSync(src, JSON.stringify(list));
const r = spawnSync('python', [path.join(import.meta.dirname, 'trace-silhouettes.py'), src, path.join(ROOT, 'public/finish/screens/silhouettes.json')], { encoding: 'utf8', cwd: ROOT });
console.log(r.stdout + r.stderr);
process.exitCode = r.status;
