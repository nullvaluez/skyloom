/** npm run desktop: starts the program, or says in one line what is missing. It installs nothing. */
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import { createRequire } from 'node:module'; import path from 'node:path';
const here = import.meta.dirname, game = process.env.GAME_DIR || path.join(here, '..'), need = createRequire(path.join(game, 'package.json')); let electron = process.env.ELECTRON || null;
if (!electron) try { electron = need('electron'); } catch { /* not there */ }
const missing = [!electron && 'Electron (npm install --save-dev electron, about 280 MB; ask first)', !fs.existsSync(path.join(game, '.next', 'BUILD_ID')) && 'a production build (npm run build)'].filter(Boolean);
if (missing.length) { console.error(`npm run desktop needs ${missing.join(' and ')}.`); process.exit(1); }
spawn(electron, [path.join(here, 'main.mjs')], { stdio: 'inherit', env: { ...process.env, GAME_DIR: game } }).on('exit', (code) => process.exit(code ?? 0));
