import { squareOf } from './square.js';

/**
 * The house somebody has chosen, for as long as he plays, and his own, for good: on his computer only, never in an address, a log, the journal or a count.
 *
 *   { lat, lon: the middle of its roof, ground: m over the sea or null, ring: its outline (metres east and south of the middle) or null, on: how sure that is (look.js), number, street, town, region, country, name: what stands on its sign }
 */
export const HOME_KEY = 'fly-my-house';
const FIELDS = ['lat', 'lon', 'ground', 'ring', 'on', 'number', 'street', 'town', 'region', 'country', 'name'];
const plain = (h) => (h && Math.abs(h.lat) <= 85 && Math.abs(h.lon) <= 180 ? Object.fromEntries(FIELDS.filter((k) => h[k] !== undefined).map((k) => [k, h[k]])) : null);
export const sameHouse = (a, b) => !!a && !!b && Math.abs(a.lat - b.lat) < 2e-5 && Math.abs(a.lon - b.lon) < 3e-5;

/** store: a check brings its own. That of the browser is named only inside a guard: where it may keep nothing, the name itself throws. */
export function createPins(store = null) {
  let now = null, home = null; const hears = new Set(), tell = () => { for (const f of hears) f(); }, shelf = () => store ?? globalThis.localStorage;
  try { home = plain(JSON.parse(shelf().getItem(HOME_KEY) ?? 'null')); } catch { /* no store, or something else in it */ }
  return {
    get now() { return now; }, get home() { return home; },
    /** The one that counts at the moment: the chosen house, else his own. */
    get shown() { return now ?? home; },
    choose(h) { now = plain(h); tell(); return now; },
    /** His own house, or none. */
    keep(h) { home = plain(h); try { if (home) shelf().setItem(HOME_KEY, JSON.stringify(home)); else shelf().removeItem(HOME_KEY); } catch { /* for this time only */ } tell(); return home; },
    isHome: (h) => sameHouse(home, h),
    subscribe(f) { hears.add(f); return () => hears.delete(f); },
    /** What he says of houses in a z14 square or right beside it, as numbers/known.js has it: [[u, v (0..1 of its side), { number, street, town, country }], ...]. */
    saidIn(tx, ty) {
      const out = []; for (const h of [now, home]) { if (!h?.number || (h === home && now?.number && sameHouse(now, home))) continue; const [x, y] = squareOf(h.lat, h.lon), u = x - tx, v = y - ty; if (u > -0.03 && v > -0.03 && u < 1.03 && v < 1.03) out.push([u, v, { said: { number: h.number, street: h.street ?? '', town: h.town ?? '', country: h.country ?? 'US' } }]); }
      return out;
    },
  };
}
let one = null;
/** The page's own: made when somebody first asks. */
export const pins = () => (one ??= createPins());
