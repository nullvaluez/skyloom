/** Makes public/finish/numbers/surveys/: which of the open laser surveys of the United States touches which square of the map (read by lib/fly/finish/numbers/laser/surveys.js).
 *    node scripts/finish/roof-surveys.mjs [resources.geojson]
 *  Without a file it asks for the index of the shelf (2.5 MB). Run it again when USGS has flown more, and put the regions it names at the end into surveys.js. */
import fs from 'node:fs'; import zlib from 'node:zlib'; import { regionOf, surveysAt } from '../../lib/fly/finish/numbers/laser/surveys.js';
const FROM = 'https://usgs.entwine.io/boundaries/resources.geojson', OUT = new URL('../../public/finish/numbers/surveys/', import.meta.url), N = 2 ** 14, W = 2 * Math.PI * 6378137;
/** Heights in feet, whatever the index says. Found on 28 December 2026 by holding ground points of all surveys against the open terrain: not by how far they lie off it, for some were brought down by the geoid (25 m) on top and look
 *  right by the sea, but by how much they grow where the land grows by a metre: 3.28 instead of 1. */
const FEET = new Set(['USGS_LPC_CA_Sonoma_A2_2013_LAS_2017', 'USGS_LPC_CA_Sonoma_A3_2013_LAS_2017', 'USGS_LPC_CA_Sonoma_A4_2013_LAS_2017', 'IL_BooneCo_2007', 'FL_WaltonCo_2006', 'FL_WaltonAFB_2006-2008', 'FL_JeffersonCo-North_2007', 'FL_EscambiaCo_2006', 'FL_OkaloosaCo_2008', 'ARRA-FL_Charlotte-E_2010', 'ARRA-FL_Charlotte-W_2010', 'ARRA-FL_KissimmeeRiver_2011', 'MS_CampShelby_2006', 'USGS_LPC_ID_JackWaite_2007_LAS_2016', 'USGS_LPC_MT_BitterrootNF_2010_LAS_2016']);
/** Not where they say they are: one lies off Sri Lanka, one of the San Francisco Bay in the Rocky Mountains. */
const NOT = new Set(['UT_Ogden-FEMA_2011', 'CA_AlamedaCo_2006']);
/** When it was flown: the last year in the name, but for that of its delivery; _B22 and the like: the fiscal year of the order. 0: nobody says. */
const yearOf = (name) => { const flown = [...name.replace(/_LAS_20\d\d$/, '').matchAll(/(?<!\d)(?:19|20)\d\d(?!\d)/g)].map((m) => +m[0]), order = /_[A-Z](\d\d)$/.exec(name), made = /_LAS_(20\d\d)$/.exec(name); return flown.length ? Math.max(...flown) : order ? 2000 + +order[1] : made ? +made[1] : 0; };
const square = ([lon, lat]) => [((lon + 180) / 360) * N, (0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) * N];
/** Rows of squares: every one an edge runs through, and every one whose middle lies inside. */
function squares(rings) {
  const has = new Map(), put = (X, Y) => (has.get(Y) ?? has.set(Y, new Set()).get(Y)).add(X);
  for (const r of rings) for (let i = 1; i < r.length; i++) { const [ax, ay] = r[i - 1], [bx, by] = r[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) * 16) + 1; for (let k = 0; k <= n; k++) put(Math.floor(ax + ((bx - ax) * k) / n), Math.floor(ay + ((by - ay) * k) / n)); }
  const ys = [...has.keys()], y1 = Math.max(...ys);
  for (let Y = Math.min(...ys); Y <= y1; Y++) { const v = Y + 0.5, cuts = rings.flatMap((r) => r.slice(1).flatMap(([bx, by], i) => { const [ax, ay] = r[i]; return ay > v !== by > v ? [ax + ((bx - ax) * (v - ay)) / (by - ay)] : []; })).sort((a, b) => a - b); for (let k = 0; k + 1 < cuts.length; k += 2) for (let X = Math.ceil(cuts[k] - 0.5); X + 0.5 < cuts[k + 1]; X++) put(X, Y); }
  return has;
}
const [file] = process.argv.slice(2), all = JSON.parse(file ? fs.readFileSync(file, 'utf8') : await (await fetch(FROM)).text()).features, regions = new Map();
const list = all.filter((f) => !NOT.has(f.properties.name)).map((f) => ({ name: f.properties.name, year: yearOf(f.properties.name), rings: f.geometry.coordinates.flat().map((r) => r.map(square)) })).sort((a, b) => b.year - a.year || (a.name < b.name ? -1 : 1));
for (const { name, year, rings } of list) {
  const parts = new Map(); for (const [Y, row] of squares(rings)) for (const X of row) { const id = `${X >> 8}-${Y >> 8}`, part = parts.get(id) ?? parts.set(id, new Map()).get(id); (part.get(Y) ?? part.set(Y, []).get(Y)).push(X); }
  for (const [id, part] of parts) {
    const ys = [...part.keys()], y0 = Math.min(...ys), x0 = Math.min(...[...part.values()].flat()), rows = [];
    for (let Y = y0; Y <= Math.max(...ys); Y++) { const xs = (part.get(Y) ?? []).sort((a, b) => a - b), row = []; let at = x0; for (let k = 0; k < xs.length;) { let e = k; while (xs[e + 1] === xs[e] + 1) e++; row.push(xs[k] - at, xs[e] + 1 - xs[k]); at = xs[e] + 1; k = e + 1; } rows.push(row.join(' ')); }
    (regions.get(id) ?? regions.set(id, []).get(id)).push([name, year, x0, y0, rows.join(','), ...(FEET.has(name) ? [1] : [])]);
  }
}
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true }); const packed = [];
for (const [id, surveys] of regions) { const text = `{"from":"${FROM}","surveys":[\n${surveys.map((s) => JSON.stringify(s)).join(',\n')}\n]}\n`; fs.writeFileSync(new URL(`${id}.json`, OUT), text); packed.push(zlib.gzipSync(text, { level: 9 }).length / 1024); }
const ids = [...regions.keys()].sort((a, b) => { const [ax, ay] = a.split('-'), [bx, by] = b.split('-'); return ax - bx || ay - by; }).join(' '), told = packed.sort((a, b) => a - b);

// What it is worth: places inside the outlines must be found, and few may be asked in vain.
let seed = 5; const dice = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff, inside = (rings, x, y) => rings.reduce((c, r) => { for (let i = 1; i < r.length; i++) { const [ax, ay] = r[i - 1], [bx, by] = r[i]; if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) c = !c; } return c; }, false);
let tried = 0, missed = 0, vain = 0; for (const s of list) { const r = s.rings[0], i = Math.floor(dice() * (r.length - 1)), j = Math.floor(dice() * (r.length - 1)), x = (r[i][0] + r[j][0]) / 2, y = (r[i][1] + r[j][1]) / 2; if (!inside(s.rings, x, y)) continue; const names = surveysAt({ surveys: regions.get(`${x >> 8}-${y >> 8}`) }, (x / N - 0.5) * W, (y / N - 0.5) * W).map((q) => q.name), truly = list.filter((q) => inside(q.rings, x, y)); tried++; if (truly.some((q) => !names.includes(q.name))) missed++; vain += names.indexOf(truly[0].name); }
console.log(`${list.length} of ${all.length} surveys, ${list.filter((s) => !s.year).length} without a year; ${regions.size} regions, packed ${told[0].toFixed(1)} to ${told.at(-1).toFixed(1)} KB, middle ${told[told.length >> 1].toFixed(1)}, all ${told.reduce((a, b) => a + b, 0).toFixed(0)}; of ${tried} places inside an outline ${missed} missed, ${(vain / tried).toFixed(3)} surveys asked in vain before the right one`);
const known = ids.split(' ').every((id) => { const [x, y] = id.split('-'); return regionOf((x * 256 + 1 - N / 2) * (W / N), (y * 256 + 1 - N / 2) * (W / N)) === id; }); console.log(known ? 'surveys.js names all of them' : `into surveys.js: ${ids}`); if (missed) process.exit(1);
