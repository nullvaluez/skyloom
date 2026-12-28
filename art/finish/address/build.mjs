/**
 * public/finish/address/us.bin out of the gazetteer files of the US Census Bureau (public domain; https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html):
 *   node art/finish/address/build.mjs FOLDER      with 2025_Gaz_zcta_national.txt, 2025_Gaz_place_national.txt, 2025_Gaz_cousubs_national.txt in it
 * What is in it: places.js readPlaces(). The names lose what only a statistician needs ("Powell city", "Lewis Center CDP"), and what is no town at all is left out.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { GRID, STATES, packReach, townKey } from '../../../lib/fly/finish/address/places.js';

const from = process.argv[2], rows = (kind) => { const [head, ...lines] = readFileSync(`${from}/2025_Gaz_${kind}_national.txt`, 'utf8').trim().split(/\r?\n/), names = head.trim().split('|').map((n) => n.trim()); return lines.map((l) => { const v = l.split('|'); return Object.fromEntries(names.map((n, i) => [n, v[i]?.trim()])); }); };
const reach = (r) => Math.sqrt((Number(r.ALAND) + Number(r.AWATER)) / Math.PI), spot = (r) => ({ lat: Number(r.INTPTLAT), lon: Number(r.INTPTLONG), reach: reach(r) });
const fits = ({ lat, lon }) => lat > GRID.lat0 && lat < GRID.lat0 + 65 && lon > GRID.lon0 && lon < GRID.lon0 + 131; // the Pacific islands beyond the date line are left out
const ENDS = / (city and borough|metropolitan government|metro government|consolidated government|unified government|urban county|metro township|charter township|municipality|corporation|city|town|village|borough|township|plantation|CDP|comunidad|zona urbana)$/;
/** The names people use for one of the Census: "Louisville/Jefferson County metro government (balance)" is Louisville, "San Buenaventura (Ventura) city" is Ventura, too. */
function called(name) {
  const plain = name.replace(/ \(balance\)$/, '').replace(ENDS, ''), other = /^(.+) \((.+)\)$/.exec(plain), out = other ? [other[1], other[2]] : [plain];
  const double = /^([^/-]+)[/-].*(County|Davidson|Fayette|Silver Bow)$/.exec(plain); if (double) out.unshift(double[1].trim());
  if (/^Urban Honolulu$/.test(plain)) out.unshift('Honolulu'); if (/^Boise City$/.test(plain)) out.unshift('Boise');
  return [...new Set(out)];
}
const near = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)) * 111320;

const zips = rows('zcta').map((r) => ({ code: Number(r.GEOID), ...spot(r) })).filter(fits).sort((a, b) => a.code - b.code);
const by = new Map(Object.keys(STATES).map((s) => [s, []])), seen = new Map(); let left = 0;
const add = (state, name, at) => { const k = `${state} ${townKey(name)}`, had = seen.get(k) ?? []; if (had.some((q) => near(q, at) < Math.max(4000, q.reach))) { left++; return; } had.push(at); seen.set(k, had); by.get(state).push({ name, ...at }); };
for (const r of rows('place')) if (by.has(r.USPS) && fits(spot(r))) for (const n of called(r.NAME)) add(r.USPS, n, spot(r));
const places = [...by.values()].reduce((s, l) => s + l.length, 0);
for (const r of rows('cousubs')) if (by.has(r.USPS) && / (town|township|charter township|borough|plantation|city|village)$/.test(r.NAME) && fits(spot(r))) for (const n of called(r.NAME)) add(r.USPS, n, spot(r));

const towns = [...by].flatMap(([, list]) => list), text = new TextEncoder().encode([...by].map(([state, list]) => [state, ...list.map((t) => t.name)].join('\t')).join('\n')), u16 = (list, f) => Uint16Array.from(list, f), u8 = (list, f) => Uint8Array.from(list, f);
const lat = (p) => Math.round((p.lat - GRID.lat0) / GRID.lat), lon = (p) => Math.round((p.lon - GRID.lon0) / GRID.lon), parts = [new Uint32Array([zips.length, towns.length, text.length]), u16(zips, (z, i) => z.code - (zips[i - 1]?.code ?? 0)), u16(zips, lat), u16(zips, lon), u16(towns, lat), u16(towns, lon), u8(zips, (z) => packReach(z.reach)), u8(towns, (t) => packReach(t.reach)), text];
const whole = Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength))), packed = gzipSync(whole, { level: 9 });
writeFileSync(new URL('../../../public/finish/address/us.bin', import.meta.url), packed);
console.log(`${zips.length} ZIP codes, ${places} places and ${towns.length - places} towns beside them (${left} twice), ${(whole.length / 1e6).toFixed(2)} MB, packed ${(packed.length / 1e6).toFixed(2)} MB`);
