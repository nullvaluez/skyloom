import { FINISH_ARRIVAL_CFG, FINISH_ARRIVAL_ON } from '../../finish-line.js';

/**
 * A worker starts in one step. The bundler gives each of them a list of up to fifteen files, which it loads one after the other and stands
 * still for each. While the world loads, three dozen begin at once: 470 such requests, beside the pictures of the map, and every worker
 * needed three to four and a half seconds before its first line ran, of which 0.17 were work. Here the page fetches every file once, with
 * its first own script, and a worker finds its whole list in one piece. What has not come yet is loaded as before.
 */
const BOOT = /^(.*\/turbopack-worker-[^/#?]+\.js#params=)(.*)$/;
const texts = new Map(), pieces = new Map();

/** The files a worker is told to load, and what else it is told; null: not one of the bundler's. */
export function told(url) {
  const m = BOOT.exec(String(url)); if (!m) return null;
  try { const params = JSON.parse(decodeURIComponent(m[2])); return Array.isArray(params[0]) && params[0].length > 1 ? { head: m[1], params, list: params[0] } : null; } catch { return null; }
}
/** The list in one text, as the bundler's own start would have run it: the first of the list last. Every file asks for its name in turn. */
export const inOne = (list, text) => [`self.TURBOPACK_NEXT_CHUNK_URLS=${JSON.stringify(list.slice(1).reverse())};`, ...[...list.slice(1), list[0]].map(text)].join('\n;\n');

const want = (list) => { for (const u of list) if (!texts.has(u)) { texts.set(u, null); fetch(u, { priority: 'low' }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))).then((t) => texts.set(u, t), () => texts.delete(u)); } };
/** Where a worker is to begin: with one piece, if all of it is here. */
export function begins(url) {
  const it = told(url); if (!it) return url; const { head, params, list } = it, key = list.join(); let piece = pieces.get(key);
  if (!piece) { if (!list.every((u) => texts.get(u))) { want(list); return url; } pieces.set(key, piece = URL.createObjectURL(new Blob([inOne(list, (u) => texts.get(u))], { type: 'text/javascript' }))); }
  return head + encodeURIComponent(JSON.stringify([[piece], ...params.slice(1)]));
}

let learning = false;
/** Whoever is going to be needed, named the way the bundler reads it: none of them starts here, only their files are fetched. */
const KINDS = [
  () => new Worker(new URL('../../toy-world/vector-tile.worker.js', import.meta.url), { type: 'module' }),
  () => new Worker(new URL('../homes/homes.worker.js', import.meta.url), { type: 'module' }),
  () => new Worker(new URL('../homes/far.worker.js', import.meta.url), { type: 'module' }),
  () => new Worker(new URL('../land/land.worker.js', import.meta.url), { type: 'module' }),
  () => new Worker(new URL('../land/carpet.worker.js', import.meta.url), { type: 'module' }),
  () => new Worker(new URL('../nature/photo.worker.js', import.meta.url), { type: 'module' }),
  () => new Worker(new URL('../life/life.worker.js', import.meta.url), { type: 'module' }),
  () => new Worker(new URL('../sea/bed.worker.js', import.meta.url), { type: 'module' }),
  () => new Worker(new URL('../airports/field.worker.js', import.meta.url), { type: 'module' }),
  () => new Worker(new URL('../texture-pack.worker.js', import.meta.url), { type: 'module' }),
  () => new Worker(new URL('../../horizon-fill/fill.worker.js', import.meta.url), { type: 'module' }),
  () => new Worker(new URL('../../showcase-elevation.worker.js', import.meta.url), { type: 'module' }),
];

if (FINISH_ARRIVAL_ON && FINISH_ARRIVAL_CFG.workers && globalThis.window?.Worker && !window.Worker.inOnePiece) {
  const Plain = window.Worker;
  const Quick = function Worker(url, options) { if (learning) { const it = told(url); if (it) want(it.list); return {}; } return new Plain(begins(url), options); };
  Quick.prototype = Plain.prototype; Quick.inOnePiece = true; window.Worker = Quick;
  learning = true; try { for (const kind of KINDS) kind(); } finally { learning = false; }
}
