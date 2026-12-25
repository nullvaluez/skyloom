/**
 * Esri serves the same tile, byte for byte, under three names and speaks HTTP/1.1, so a browser opens six lines to each.
 * Photographs and heights all asked one name: some fifty tiles a second at best, for the ground, the homes, the roofs and
 * the curtain's Earth together. Now each tile takes the name that will answer first: the first one, whose store next door
 * knows most places, until its lines are taken. The game's own stores keep a tile under its first name. For workers too.
 *
 * A name that does not answer is left alone for a minute, and its tiles ask the first one as they always did.
 */
const FIRST = 'https://server.arcgisonline.com/', LINES = 6, PATIENCE_MS = 6000, REST_MS = 60000;
const name = (base, heights) => ({ base, heights, busy: 0, ms: heights === 'only' ? 120 : 80, rests: 0 });
const NAMES = [name(FIRST), name('https://services.arcgisonline.com/'), name('https://elevation3d.arcgis.com/', 'only')];

/** The name this tile should ask now. */
export function lineFor(url) {
  const heights = url.includes('/WorldElevation3D/'), now = performance.now();
  let best = NAMES[0];
  const wait = (n) => (Math.floor(n.busy / LINES) + 1) * n.ms;
  for (const n of NAMES) if (n !== best && !(n.rests > now) && (heights || n.heights !== 'only') && wait(n) < wait(best)) best = n;
  return best;
}

/** fetch(), over the line that will answer first. */
export async function fetchTile(url, options = {}) {
  if (!url.startsWith(FIRST)) return fetch(url, options);
  const line = lineFor(url), { signal } = options, spare = line !== NAMES[0], ahead = Math.floor(line.busy / LINES) + 1, t0 = performance.now();
  const own = new AbortController(), timer = spare && setTimeout(() => own.abort(), PATIENCE_MS); // until it answers, not until it has told all
  line.busy++;
  try {
    const res = await fetch(line.base + url.slice(FIRST.length), !spare ? options : { ...options, signal: signal ? AbortSignal.any([signal, own.signal]) : own.signal });
    line.ms += (Math.min(2000, (performance.now() - t0) / ahead) - line.ms) * 0.15;
    if (!spare || res.ok || res.status === 404) return res; // both are answers
    void res.body?.cancel().catch(() => {});
  } catch (error) {
    if (!spare || signal?.aborted) throw error; // somebody has changed his mind
  } finally { clearTimeout(timer); line.busy--; }
  line.rests = performance.now() + REST_MS;
  return fetch(url, options);
}
