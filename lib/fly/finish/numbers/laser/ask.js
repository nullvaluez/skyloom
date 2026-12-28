import { workshop } from '../../pace/workshop.js';
import { regionOf } from './surveys.js';

/**
 * The page's way to the laser: one worker, which lives as long as it reads and is asked for one neighbourhood after the other (roofs.jobs.js).
 *
 *   const got = await askRoofs({ x, y, at, reach, budget, land }, { said });   null where nobody has flown, or while the line rests: a minute after it failed
 */
const REST = 60e3, SPAN = (2 * Math.PI * 6378137) / 2 ** 14, middle = (n) => (n + 0.5 - 2 ** 13) * SPAN; let rests = 0;
workshop.kind('laser', { once: true, patienceMs: 120e3, open: () => new Worker(new URL('./scan.worker.js', import.meta.url), { type: 'module' }) });

export async function askRoofs(input, { said = null, now = Date.now, shop = workshop } = {}) {
  const region = regionOf(middle(input.x), middle(input.y)); if (!region || now() < rests) return null;
  try { const got = await shop.ask('laser', 'roofs', { ...input, surveys: new URL(`/finish/numbers/surveys/${region}.json`, globalThis.location.href).href }, { said }); if (got.cut) rests = now() + REST; return got; } catch (error) { rests = now() + REST; throw error; }
}
