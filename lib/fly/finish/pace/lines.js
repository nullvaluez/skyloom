/**
 * Esri serves the same tile, byte for byte, under three names and speaks HTTP/1.1, so a browser opens six lines to each.
 * Photographs and heights all asked one name: some fifty tiles a second at best, for the ground, the homes, the roofs and
 * the curtain's Earth together. Now each tile takes the name that will answer first: the first one, whose store next door
 * knows most places, until its lines are taken. The game's own stores keep a tile under its first name. For workers too.
 *
 * A name that does not answer is left alone for a minute, and its tiles ask the first one as they always did. A tile that may wait stands
 * behind all others in the browser's queue: it is given three times as long, and when that is over it says nothing about the name (on a slow
 * line the second name was dropped for a minute after every jump, for tiles that had never been sent).
 *
 * There is one queue for these lines in the browser, and whoever asks stands in it with everybody else: after a jump six hundred
 * photographs of the finest ground stood before those the woods, the roofs and the far city need to exist at all, and their
 * patience (6 to 12 s) ran out in the queue, so they went to its end and asked again, up to a minute. A free line goes to the
 * highest priority first, so sharpness that can come later says so. Who needs a fine tile at once (the nearest homes) says that.
 */
const FIRST = 'https://server.arcgisonline.com/', LINES = 6, PATIENCE_MS = 6000, REST_MS = 60000;
const name = (base, heights) => ({ base, heights, busy: 0, ms: heights === 'only' ? 120 : 80, rests: 0 });
const FINE = /\/World_Imagery\/MapServer\/tile\/(?:1[7-9]|2\d)\//;
const NAMES = [name(FIRST), name('https://services.arcgisonline.com/'), name('https://elevation3d.arcgis.com/', 'only')];

const TILE = /\/tile\/(\d+)\/(\d+)\/(\d+)/, ROUND = 40075016; // metres round the equator
const eye = { x: NaN, y: 0, east: 0, south: 0, metres: 0, ahead: 0, side: 0 };
/** Where the player is and which way he flies; the page says it once a picture, workers do not know it. */
export function lookFrom(latDeg, lonDeg, heading, agl) {
  const lat = latDeg * Math.PI / 180, high = Math.max(0, agl || 0);
  eye.x = (lonDeg + 180) / 360; eye.y = 0.5 - Math.asinh(Math.tan(lat)) / (2 * Math.PI); eye.metres = ROUND * Math.cos(lat);
  eye.east = Math.sin(heading); eye.south = -Math.cos(heading); eye.ahead = 1000 + 0.8 * high; eye.side = 450 + 0.4 * high;
}
/** The ground under the nose and the next kilometre (more from higher up): there he looks for sharpness first. */
export function underTheNose(url) {
  const t = TILE.exec(url); if (!t || !(eye.x >= 0)) return false;
  const n = 2 ** t[1], dx = ((+t[3] + 0.5) / n - eye.x) * eye.metres, dy = ((+t[2] + 0.5) / n - eye.y) * eye.metres, ahead = dx * eye.east + dy * eye.south;
  return ahead > -300 && ahead < eye.ahead && Math.abs(dx * eye.south - dy * eye.east) < eye.side;
}
/** Sharpness on top of a picture that stands without it. */
export const canWait = (url) => FINE.test(url) && !underTheNose(url);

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
  if (!options.priority && canWait(url)) options = { ...options, priority: 'low' };
  const line = lineFor(url), { signal } = options, spare = line !== NAMES[0], ahead = Math.floor(line.busy / LINES) + 1, t0 = performance.now();
  const own = new AbortController(), last = options.priority === 'low', timer = spare && setTimeout(() => own.abort(), last ? 3 * PATIENCE_MS : PATIENCE_MS); // until it answers, not until it has told all
  line.busy++;
  try {
    const res = await fetch(line.base + url.slice(FIRST.length), !spare ? options : { ...options, signal: signal ? AbortSignal.any([signal, own.signal]) : own.signal });
    line.ms += (Math.min(2000, (performance.now() - t0) / ahead) - line.ms) * 0.15;
    if (!spare || res.ok || res.status === 404) return res; // both are answers
    void res.body?.cancel().catch(() => {});
  } catch (error) {
    if (!spare || signal?.aborted) throw error; // somebody has changed his mind
  } finally { clearTimeout(timer); line.busy--; }
  if (!(last && own.signal.aborted)) line.rests = performance.now() + REST_MS;
  return fetch(url, options);
}
