/**
 * Regenerate CREDITS.md from lib/fly/assets.js (the single manifest).
 * Run after any asset change: node scripts/gen-credits.mjs
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { FLY_ASSETS } = await import(new URL('../lib/fly/assets.js', import.meta.url));
const { LICENCES, OUTLINES, REGISTERS } = await import(new URL('../lib/fly/finish/numbers/registers.js', import.meta.url));
const licence = (id) => `[${LICENCES[id][0]}](${LICENCES[id][1]})`;

// Mirrors CREDITS_ATTRIBUTIONS in lib/fly/tile-sources.js (not importable
// here without dragging three-tile into node) — update both on change;
// scripts/verify-attribution.mjs fails while they differ.
const TERRAIN_ATTRIBUTIONS = [
  { label: '© Esri, Maxar, Earthstar Geographics', href: 'https://www.esri.com/en-us/legal/terms/data-attributions' },
  { label: '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium', href: 'https://esa-worldcover.org/en/data-access' },
  { label: '© OpenStreetMap contributors', href: 'https://www.openstreetmap.org/copyright' },
  { label: '© OpenMapTiles', href: 'https://www.openmaptiles.org/' },
  { label: 'Tiles © OpenFreeMap', href: 'https://openfreemap.org' },
  { label: 'Night lights: NASA Black Marble (VIIRS) via GIBS', href: 'https://earthdata.nasa.gov/gibs' },
  { label: 'Earth from space: NASA Blue Marble, and VIIRS (NOAA-20, NOAA-21) of the day before, from the Global Imagery Browse Services (GIBS), part of ESDIS', href: 'https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api' },
  { label: 'Terrain © Esri', href: 'https://www.esri.com/en-us/legal/terms/data-attributions' },
  { label: 'Flight data © adsb.lol', href: 'https://adsb.lol' },
  { label: 'Flight data © adsb.fi', href: 'https://adsb.fi' },
  { label: 'Flight data © airplanes.live', href: 'https://airplanes.live' },
  { label: 'ESA WorldCover 10 m 2021 v200 (CC BY 4.0), resampled from the copy on the Registry of Open Data on AWS', href: 'https://registry.opendata.aws/esa-worldcover-vito/' },
];

const lines = [
  '# Credits',
  '',
  '<!-- GENERATED from lib/fly/assets.js — edit that manifest, then run: node scripts/gen-credits.mjs -->',
  '',
  '## Fly Mode assets',
  '',
];

for (const a of FLY_ASSETS) {
  lines.push(
    `- **${a.name}** (${a.kind}) — ${a.author}, ${a.source} · [${a.license}](${a.url})` +
      (a.modifications && a.modifications !== 'none' ? ` · modifications: ${a.modifications}` : '')
  );
}

lines.push(
  '',
  '## Map data & imagery',
  '',
  ...TERRAIN_ATTRIBUTIONS.map((t) => `- ${t.label} — ${t.href}`),
  '',
  '## Houses and their numbers',
  '',
  'Read from the open tiles of the [Overture Maps Foundation](https://docs.overturemaps.org/attribution/) (themes buildings and addresses) while one flies, with FINISH_NUMBERS on. The outlines of the houses:',
  '',
  ...OUTLINES.map(([who, id]) => `- ${who} — ${licence(id)}`),
  '',
  'The numbers, by the name each register has there. Of an address only number, street and town are read. No other register is shown:',
  '',
  ...REGISTERS.map(([where, name, id, own = id]) => `- ${where}: ${name.replace('*', '...')} — ${licence(own)}${LICENCES[own][2] ? `. ${LICENCES[own][2]}` : ''}`),
  '',
  '## Live flight data',
  '',
  '- ADS-B data by [adsb.lol](https://adsb.lol) — community-run, ODbL.',
  '',
  '## Airport discovery',
  '',
  '- Runway catalog: [OurAirports](https://ourairports.com/data/), public domain. The checked-in snapshot\'s source hashes and retrieval date are recorded in `public/data/runways/v1/manifest.json`.',
  '- Featured airport terminal/tower silhouettes: first-party Skyloom geometry, simplified and approximately placed for scenery.',
  '',
  '## Techniques from other projects',
  '',
  '- **FableFlight** — Copyright (c) 2026 Rolandjg · [MIT](https://github.com/Rolandjg/fableflight) · techniques from its Rust source re-implemented here for the World Pass, all behind flags that ship off: roof colour as a trimmed mean of the photo under the footprint with canopy and shadow rejected (`src/buildings.rs` `roof_colour()`; WORLD_LOOK); a per-frame upload byte budget (`src/world.rs`; WORLD_ARRIVAL); seating a building on the lowest ground under its outline (`src/buildings.rs` `site` and `base = gmin - 2`; WORLD_ARRIVAL footings); far buildings drawn tallest first with a distance-scaled draw prefix (`src/buildings.rs` HCLASS distance scale; WORLD_REACH); far buildings as fitted rectangles (`src/buildings.rs` `far_version`; WORLD_REACH stand-ins).',
  ''
);

writeFileSync(path.join(root, 'CREDITS.md'), lines.join('\n'));
console.log('CREDITS.md written:', FLY_ASSETS.length, 'assets,', TERRAIN_ATTRIBUTIONS.length, 'attributions');
