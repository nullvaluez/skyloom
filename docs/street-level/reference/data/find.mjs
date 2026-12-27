/**
 * Step 0 of a street pack: from what somebody types to the door. Nothing typed leaves the computer in the United States: the post code says
 * where to look, and the open address tiles round there are searched here. France and the Netherlands have an exact, keyless service of the state.
 *   node find.mjs "<number street, town, ST 12345>" [zip table]        node find.mjs --fr "<adresse>"      node find.mjs --nl "<adres>"      node find.mjs "40.14745, -83.0772"
 * zip table: 2025_Gaz_zcta_national.txt of the US Census Bureau (public domain, 0.95 MB zipped), gazetteer files.
 */
import { readFileSync } from 'node:fs';
import { FetchSource, PMTiles } from 'pmtiles';
import { PbfReader } from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';

const RELEASE = '2026-12-16.0', Z = 14, N = 2 ** Z, AT_ONCE = 8, MOST = 160;
const SHORT = Object.entries({ STREET: 'ST', AVENUE: 'AVE AV', ROAD: 'RD', DRIVE: 'DR', LANE: 'LN', COURT: 'CT', PLACE: 'PL', BOULEVARD: 'BLVD BL', CIRCLE: 'CIR', SQUARE: 'SQ', PARKWAY: 'PKWY PKY', HIGHWAY: 'HWY', TERRACE: 'TER TERR', TRAIL: 'TRL TR', PLAZA: 'PLZ', NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W', NORTHEAST: 'NE', NORTHWEST: 'NW', SOUTHEAST: 'SE', SOUTHWEST: 'SW', SAINT: 'ST.' });
const ORDER = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH', 'TENTH']; // New York writes 5 AVENUE, Seattle 5TH Avenue, people Fifth
const long = new Map(SHORT.flatMap(([l, s]) => s.split(' ').map((q) => [q, l]))), KIND = new Set(SHORT.slice(0, 15).map(([l]) => l).concat('WAY')), POINT = new Set(SHORT.slice(15, 23).map(([l]) => l));
const words = (s) => s.toUpperCase().replace(/[.,#']/g, ' ').split(/\s+/).filter(Boolean).map((w) => (ORDER.includes(w) ? String(ORDER.indexOf(w) + 1) : /^\d+(ST|ND|RD|TH)$/.test(w) ? w.slice(0, -2) : long.get(w) ?? w));
const tileOf = (lat, lon) => [((lon + 180) / 360) * N, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * N];

async function american(text, table) {
  const [, number, rest, zip] = text.match(/^\s*(\d+[A-Z]?(?:-\d+)?)\s+(.*?)\s*,?\s*(\d{5})(?:-\d{4})?\s*$/i) ?? []; if (!zip) return { missing: 'a house number and a post code of five digits' };
  const row = readFileSync(table, 'utf8').split('\n').find((l) => l.startsWith(`${zip}|`))?.split('|'); if (!row) return { missing: `post code ${zip} in the table` };
  const want = words(rest.split(',')[0]), bare = (l) => l.filter((w) => !POINT.has(w)).join(''), core = want.filter((w) => !KIND.has(w) && !POINT.has(w)), lat = +row[6], lon = +row[7], [cx, cy] = tileOf(lat, lon), side = (40075017 / N) * Math.cos((lat * Math.PI) / 180), reach = Math.ceil((Math.sqrt((+row[2] + +row[3]) / Math.PI) * 2.2) / side);
  const ring = []; for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) ring.push([Math.floor(cx) + x, Math.floor(cy) + y, Math.hypot(Math.floor(cx) + x + 0.5 - cx, Math.floor(cy) + y + 0.5 - cy)]);
  ring.sort((a, b) => a[2] - b[2]);
  const archive = new PMTiles(new FetchSource(`https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/${RELEASE}/addresses.pmtiles`)); let best = null, bytes = 0, tiles = 0, points = 0;
  for (let i = 0; i < Math.min(ring.length, MOST) && !(best?.score >= 3); i += AT_ONCE) {
    const got = await Promise.all(ring.slice(i, i + AT_ONCE).map(async ([x, y]) => [x, y, await archive.getZxy(Z, x, y)]));
    for (const [x, y, t] of got) {
      if (!t) continue; tiles++; bytes += t.data.byteLength; const l = new VectorTile(new PbfReader(new Uint8Array(t.data))).layers.address;
      for (let j = 0; j < (l?.length ?? 0); j++) {
        const f = l.feature(j), p = f.properties; points++; if (String(p.number).toUpperCase() !== number.toUpperCase()) continue;
        const have = words(p.street ?? ''), same = have.join('') === want.join(''), near = bare(have) === bare(want) && !(have.some((w) => POINT.has(w)) && want.some((w) => POINT.has(w))), close = core.length > 0 && core.every((w) => have.includes(w)), score = (same ? 3 : near ? 2 : close ? 1 : 0) + (p.postcode === zip ? 1 : 0); if (!same && !near && !close) continue;
        if (!best || score > best.score) { const [[q]] = f.loadGeometry(), wy = (y + q.y / l.extent) / N; best = { score, lat: +((Math.atan(Math.sinh(Math.PI * (1 - 2 * wy))) * 180) / Math.PI).toFixed(6), lon: +(((x + q.x / l.extent) / N) * 360 - 180).toFixed(6), label: `${p.number} ${p.street}, ${p.postal_city ?? ''} ${p.postcode ?? ''}`, sure: score === 4 ? 'number, street and post code' : same || near ? 'number and street' : 'number, street name alike' }; }
      }
    }
  }
  return { ...(best ?? { missing: 'this number on this street' }), tiles, megabytes: +(bytes / 1e6).toFixed(2), points };
}
const french = async (q) => { const f = (await (await fetch(`https://data.geopf.fr/geocodage/search?limit=1&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(20000) })).json()).features?.[0]; return f ? { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], label: f.properties.label, sure: f.properties.type, score: +f.properties.score.toFixed(2) } : { missing: 'an address' }; };
const dutch = async (q) => { const d = (await (await fetch(`https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?rows=1&fq=type:adres&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(20000) })).json()).response?.docs?.[0], m = d?.centroide_ll?.match(/POINT\((\S+) (\S+)\)/); return m ? { lat: +m[2], lon: +m[1], label: d.weergavenaam, sure: d.type } : { missing: 'an address' }; };

const [a, b] = process.argv.slice(2), t0 = performance.now(), place = /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(a);
const found = a === '--fr' ? await french(b) : a === '--nl' ? await dutch(b) : place ? { lat: +place[1], lon: +place[2], label: a, sure: 'coordinates' } : await american(a, b ?? '2025_Gaz_zcta_national.txt');
console.log(JSON.stringify({ ...found, seconds: +((performance.now() - t0) / 1000).toFixed(1) }));
