import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { evenDrive } from './facts.js';
import { garageHome } from './garage.js';
import { topOf } from '../homes/row.js';
import { createCounties } from './counties.js';
import { ROOFS, kept, lookUp } from './laser/keep.js';
import { landOf } from './laser/yard.js';
import { ENGLISH, sameStreet, say, written } from './names.js';
import { countryOf, readAddresses, readOutlines } from './open.js';
import { roadSigns, signsOf } from './signs.js';
import { STORE, createSource } from './source.js';
import { trueHomes } from './truth.js';

/**
 * All of FINISH_NUMBERS in the worker of HOMES, which loads it when it is asked for the first time: what the open data know of a z14 tile. Three steps, as the
 * worker goes: openTile() beside the map, homes() inside buildHomes(), finish() before the rows are packed.
 */
const shelved = globalThis.caches?.open(STORE.name).catch(() => null), source = createSource({ store: shelved }), counties = createCounties({ store: shelved }), solved = globalThis.caches?.open(ROOFS.name).catch(() => null), read = (bytes) => bytes && new VectorTile(new PbfReader(new Uint8Array(bytes)));

/** x, y: the tile. hide: places in it, 0..1, nothing is said of (hidden.js); known: places and what somebody knows of the house there (known.js); signs: shall the numbers be written; roofs: shall the houses have the roofs a laser has told, as far as it was asked (laser/); priority: of the questions, as fetch() has it; anyway: also of a shelf that was silent a moment ago. Null where nobody has drawn an outline; throws when the shelf could not be asked. */
export async function openTile(x, y, { hide = [], known: tips = [], signs = true, roofs = false } = {}, { priority = 'low', anyway = false, from = source, store = solved, county = counties } = {}) {
  const laser = roofs ? kept(store, x, y).then(lookUp) : null, [buildings, addresses] = (await Promise.all(['buildings', 'addresses'].map((name) => from.tile(name, x, y, priority, anyway)))).map(({ bytes }) => read(bytes)); if (!buildings) return null;
  const asked = await county.add(x, y, buildings, addresses, priority), land = asked ? 'US' : countryOf(addresses); // with the county's numbers where the register has few (counties.js)
  const told = await laser; let truth = null, ground = null;
  return {
    /** For buildHomes(). what: { vt, m, known, halls, site, ground, edge } as trueHomes() wants them; hallsWith(large): the halls of the tile and these. */
    homes(what, hallsWith) {
      const T = 4096 * what.m; ({ ground } = what); truth = trueHomes({ ...what, outlines: readOutlines(buildings, what.m), addresses: asked?.map((p) => ({ ...p })) ?? readAddresses(addresses, what.m), country: land, hide: hide.map(([u, v]) => [u * T, v * T]), tips: tips.map(([u, v, fact]) => [u * T, v * T, fact]), roofs: told });
      return Object.assign(truth, { halls: hallsWith(truth.large) });
    },
    /** What else comes of it, once the homes are dressed: { garages: rows of their own, signs, plates: what is written (signs.js), told, streets }. solid: columns of the halls, x y (0..1) r top each. */
    finish(homes, site, edge, solid = []) {
      const of = new Map(homes.filter((h) => h.open).map((h) => [h.open, h])), T = site.T - 2 * edge, country = land, english = ENGLISH.has(country);
      for (const h of homes) { if (h.drive) h.drive.bright = evenDrive(h.open?.fact?.drive ?? h.drive.bright); if (h.yard) h.yard = { ...h.yard, bright: h.yard.bright && evenDrive(h.open?.fact?.drive ?? h.yard.bright) }; } // before anybody paints them
      return { garages: truth.garages.map((g) => garageHome(g, of.get(g.of), site, edge)), ...(signs && signsOf(homes, T, (h) => h.open?.nr?.number ?? null, roadSigns(site.chains, T, edge, english))), told: { ...tell(truth.told, homes, of, T, truth.streetOf, solid), country, ...(told && { land: landOf(site, ground, truth.stats.moved, edge) }) }, streets: streetsOf(site.chains, T, edge, english) };
    },
  };
}

/** The named streets as straight pieces: { list: names, at: four floats each, from and to (0..1 of the tile), of: which name }. A point is left out where the street runs on as it did. */
export function streetsOf(chains, T, edge, english = false) {
  const list = [], index = new Map(), at = [], of = [];
  for (const { name, pts } of chains) {
    if (!name) continue; if (!index.has(name)) index.set(name, list.push(written(name, english)) - 1);
    let a = pts[0]; for (let i = 1; i < pts.length; i++) { const b = pts[i], c = pts[i + 1]; if (c && Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1) < 2.5 && Math.hypot(b[0] - a[0], b[1] - a[1]) < 150) continue; at.push((a[0] - edge) / T, (a[1] - edge) / T, (b[0] - edge) / T, (b[1] - edge) / T); of.push(index.get(name)); a = b; }
  }
  return { list, at: Float32Array.from(at), of: Uint16Array.from(of) };
}

/**
 * Every number of the tile with its building, whoever draws that, for the questions the page may ask (runtime.numbers): columns, for a town has thousands.
 * at: seven floats each: middle (0..1 of the tile), where its front looks (x, z), half its width and depth, its height (m; 0: nobody draws it); sure 0..255.
 */
export function tell(told, homes, of, T, streetOf = () => null, solid = []) {
  const rows = told.map(({ nr, o, R, high }) => ({ nr, h: of.get(o.open), R, high })), seen = new Set(rows.map(({ h }) => h)); for (const h of homes) if (h.open?.nr && !seen.has(h)) rows.push({ nr: h.open.nr, h }); // those the photograph found
  const at = new Float32Array(rows.length * 7), sure = Uint8Array.from(rows, ({ nr }) => Math.round(nr.sure * 255));
  /** m to the top of the hall in a rectangle: the highest of its columns, each a metre over what is drawn. */
  const hallIn = ({ x, y, w, d, turn }) => { const c = Math.cos(turn), s = Math.sin(turn); let top = 1; for (let i = 0; i < solid.length; i += 4) { const a = solid[i] * T - x, b = solid[i + 1] * T - y; if (Math.abs(a * c + b * s) < w / 2 + 1 && Math.abs(b * c - a * s) < d / 2 + 1) top = Math.max(top, solid[i + 3]); } return top - 1; };
  rows.forEach(({ h, R, high }, i) => at.set(h ? [h.cx / T, h.cy / T, h.fx, h.fy, h.W / 2, h.D / 2, topOf(h)] : [R.x / T, R.y / T, -Math.sin(R.turn), Math.cos(R.turn), R.w / 2, R.d / 2, high || hallIn(R)], i * 7));
  /** Each name once, and which of them each number has. */
  const names = (say_) => { const list = [''], index = new Map([['', 0]]), said = new Map(); return { list, of: Uint16Array.from(rows, ({ nr }) => { const s = say_(nr, said); if (!index.has(s)) index.set(s, list.push(s) - 1); return index.get(s); }) }; };
  /** A street as the game's own map writes it, so that a house names what lies on the asphalt before it; one the map does not have as the register does, said and not shouted. */
  const street = ({ street: s, country }, said) => { if (!s) return ''; if (!said.has(s)) { const english = ENGLISH.has(country), map = [...(streetOf(s) ?? [])].find((c) => sameStreet(c.name) === sameStreet(s)); said.set(s, map ? written(map.name, english) : say(s, english)); } return said.get(s); };
  return { n: rows.length, at, sure, number: rows.map(({ nr }) => nr.number), street: names(street), town: names(({ town }) => (town ? say(town, false) : '')) };
}
