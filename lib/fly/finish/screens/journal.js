import { BADGES } from '../../../badges.js';
import { getAircraftTypeName } from '../../../aircraft-type-names.js';
import { getRarityTier } from '../../../rarity.js';
import { sleighMarks } from '../aircraft/sleigh-log.js';
import { courses } from '../game/records.js';
import { groundPlace, mapPlaces } from './map-places.js';
import { placeAt } from './place.js';

/** What the journal shows, newest first, from the stores that keep it. Pure: the stores are read by Journal.jsx. */
export const dayOf = (at, now = Date.now()) => {
  const d = new Date(at), year = d.getFullYear() !== new Date(now).getFullYear();
  return d.toDateString() === new Date(now).toDateString() ? 'today' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) });
};

/** Every line and landing there is; `path` is asked for by the wall itself. */
export const wallOf = () => {
  const names = new Map(mapPlaces().filter((p) => p.dest).map((p) => [p.dest.id, p]));
  return courses().map((c) => ({ ...c, at: names.get(c.placeId) ?? (Number.isFinite(c.lat) ? groundPlace(c.lat, c.lon, placeAt(c.lat, c.lon).name, null) : null) }));
};

const near = (a, b) => Math.abs(a.lat - b.lat) < 0.35 && Math.abs(a.lon - b.lon) < 0.45;
/** Where one has been: a name once, with its first day. visits: the map's own count by key. */
export function placesOf({ places, landings }, visits) {
  const out = [];
  const add = (p, note) => {
    const old = out.find((o) => o.name === p.name || (!note && near(o, p)));
    if (!old) out.push({ name: p.name, lat: p.lat, lon: p.lon, at: p.at ?? null, note });
    else if (note) old.note ??= note;
  };
  for (const l of landings) add(l, 'landed');
  for (const p of mapPlaces()) if (visits[p.key] > 0) add(p);
  for (const p of places) add(/^[\d.°\s,NSEW-]+$/.test(p.name) ? { ...p, name: placeAt(p.lat, p.lon).name } : p);
  return out.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
}
/** What the map calls a place of the journal. */
export const onMap = (p) => mapPlaces().find((q) => q.name === p.name && near(q, p)) ?? groundPlace(p.lat, p.lon, p.name, null);

/** Aircraft by type, the rarest first. */
export function typesOf(spots) {
  const by = new Map();
  for (const s of spots) {
    const key = s.type ?? s.classification ?? 'unknown', t = by.get(key);
    if (t) { t.count++; t.rarity = Math.max(t.rarity, s.rarity ?? 0); } else by.set(key, { key, name: getAircraftTypeName(s.type, null) || s.type || 'Unknown type', count: 1, rarity: s.rarity ?? 0, at: s.timestamp, who: s.flight || s.registration || null });
  }
  return [...by.values()].map((t) => ({ ...t, tier: getRarityTier(t.rarity).name })).sort((a, b) => b.rarity - a.rarity || b.count - a.count);
}

/** Every mark one can earn: the earned ones first, by day. */
export function marksOf(earned) {
  const when = new Map(earned.map((b) => [b.id, b.earnedAt]));
  return [...sleighMarks(), ...Object.entries(BADGES).map(([id, b]) => ({ id, name: b.name, what: b.description, at: when.get(id) ?? null }))].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
}
