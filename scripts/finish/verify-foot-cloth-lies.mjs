/** The parachute he has left lies on the ground, also when the land under it becomes finer while he stands there (lib/fly/finish/foot/kit/lies.js). BLIND=1: as it was, it stays where it fell. */
import fs from 'node:fs';
import { check, imp } from './_physics-world.mjs';

const { onTheLand } = await imp('finish/foot/kit/lies.js'), { LETS_GO, STANDS } = await imp('finish/foot/kit/pattern.js'), lies = process.env.BLIND ? (y) => y : onTheLand(), kit = fs.readFileSync(new URL('../../lib/fly/finish/foot/kit/kit.js', import.meta.url), 'utf8');
// Third Avenue, 28 December 2026: 16.56 m as his feet touched it, 15.25 m ten seconds later; then a tile that raises it again by 0.2 m.
let y = 16.56 + STANDS, most = 0, down = 0; const land = (t) => (t < 4 ? 16.56 : t < 9 ? 15.25 : 15.45); for (let t = 0; t < 14; t += 1 / 60) { down += 1 / 60; if (down < LETS_GO) y -= 0.001; const was = y - land(t - 1 / 60); y = lies(y, down > LETS_GO ? land(t) : null); if (down > LETS_GO + 0.1) most = Math.max(most, Math.abs(y - land(t) - STANDS + 0.053)); }
check('the cloth goes up and down with the land it lies on', most < 0.01, `${most.toFixed(2)} m over it at most`);
check('as long as it moves by itself nobody moves it', (() => { const f = onTheLand(); f(5, null); return f(7, 3) === 7 && f(7, 2) === 6 && f(9, null) === 9 && f(9, 1) === 9; })());
check('the kit asks for the land at the place of the cloth, but not on a roof', /hangs\.y = lies\(hangs\.y, state\.down > LETS_GO && !foot\.touchdown\?\.roof \? foot\.land/.test(kit));
