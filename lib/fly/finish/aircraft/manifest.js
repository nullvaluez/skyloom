import { resolveAircraft } from '../../player-aircraft.js';
import { operationsProfile } from '../../operations-profiles.js';
import { heroFacts, heroGear, heroSlug } from './models.js';

/** What everybody else may know about all thirteen aircraft: metres, origin = flight.pos, nose -z, y up. */
const SPAN = {
  fighter: 14, military: 13.6, 'warbird-jet': 11.3, 'warbird-prop': 11.28, prop: 11, glider: 18, bizjet: 19,
  airliner: 59, cargo: 64.4, 'flying-wing': 44, f35: 10.7, c17: 51.75, concorde: 25.56,
};
const known = new Map();
export function aircraftFacts(id) {
  let f = known.get(id);
  if (!f) {
    const own = heroFacts(id);
    if (own) f = { ...own, gearPoints: own.gear.points };
    else {
      const a = resolveAircraft(id);
      const p = operationsProfile(a.id);
      const lengthM = a.entry.targetLenM;
      f = { lengthM, spanM: SPAN[a.id] ?? lengthM, heightM: lengthM * 0.24, clearanceM: p?.clearance ?? 0.35, eye: null, engines: [], tips: null, gearPoints: p?.gearPoints ?? [] };
    }
    known.set(id, Object.freeze(f));
  }
  return f;
}

/** Start loading an aircraft before it is needed. */
export function preloadHero(id) {
  const slug = heroSlug(id);
  if (slug) import('./hero.js').then(({ fetchHero }) => fetchHero(slug)).catch(() => {});
}
export { heroGear, heroSlug };
