import { buildAtlasList } from './poi/index.js';
import { FEATURED_DESTINATIONS, destinationFromEntry } from './flight-plan.js';

// Featured starts can sit several kilometres from their Atlas marker. Keep
// the authored heading and clearance when returning to one in the hangar.
let catalog;
export function departureCatalog() {
  if (catalog) return catalog;
  const entries = [...buildAtlasList()];
  const byKey = new Map(entries.map(e => [e.key, e]));
  const starts = new Map(), keys = new Map();
  for (const d of FEATURED_DESTINATIONS) {
    const kind = d.glyph === 'city' || d.id === 'columbus-practice' ? 'city' : 'landmark';
    let entry = byKey.get('city:' + d.name) ?? byKey.get('landmark:' + d.name);
    if (!entry) {
      const key = kind + ':' + d.name;
      entry = { ...d, key, kind, sub: d.region, search: (d.name + ' ' + d.region).toLowerCase() };
      byKey.set(key, entry);
      entries.push(entry);
    }
    keys.set(d.id, entry.key);
    starts.set(entry.key, d);
  }
  catalog = {
    entries,
    entry: d => d && byKey.get(d.poiKey ?? keys.get(d.id)),
    destination: key => starts.get(key) ?? destinationFromEntry(byKey.get(key)),
  };
  return catalog;
}
