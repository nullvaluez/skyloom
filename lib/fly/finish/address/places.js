/**
 * Where a ZIP code or a town of the United States lies: 33,791 areas and some 52,000 towns out of the gazetteer of the US Census (public domain), packed by
 * art/finish/address/build.mjs. Asked for when the first address is typed. So nothing somebody types has to leave the computer. Pure but for readPlaces' bytes.
 */
/** Codes and names of the states; the last ones are territories. */
export const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', PR: 'Puerto Rico' };
/** Degrees a step: places are kept to some 150 m, which is where a search begins, no more. */
export const GRID = { lat: 0.001, lat0: 17, lon: 0.002, lon0: -180 };
/** m round the middle, in one byte: 0.2 to 250 km. */
export const packReach = (m) => Math.min(255, Math.max(0, Math.round((Math.log(Math.max(m, 200) / 200) / Math.log(1250)) * 255))), reachOf = (b) => 200 * 1250 ** (b / 255);

const SAME = { ST: 'SAINT', STE: 'SAINTE', MT: 'MOUNT', FT: 'FORT', PT: 'POINT', N: 'NORTH', S: 'SOUTH', E: 'EAST', W: 'WEST', HTS: 'HEIGHTS', SPGS: 'SPRINGS', TWP: 'TOWNSHIP', JCT: 'JUNCTION', CTR: 'CENTER', BCH: 'BEACH' };
/** One key for all spellings of a town: "St. Paul", "Saint Paul"; "Liberty Twp", "Liberty". */
export const townKey = (name) => String(name).normalize('NFD').replace(/[\u0300-\u036f.'\u2019]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean).map((w) => SAME[w] ?? w).filter((w, i, all) => i === 0 || i < all.length - 1 || w !== 'TOWNSHIP').join('');

/** The bytes of us.bin, unpacked: { zip(code), towns(name, state) }. An area is { lat, lon, reach (m), name, state }. */
export function readPlaces(bytes) {
  const [zips, towns, text] = new Uint32Array(bytes, 0, 3); let at = 12;
  const take = (Kind, n) => { const a = new Kind(bytes, at, n); at += a.byteLength; return a; };
  const step = take(Uint16Array, zips), zLat = take(Uint16Array, zips), zLon = take(Uint16Array, zips), tLat = take(Uint16Array, towns), tLon = take(Uint16Array, towns), zReach = take(Uint8Array, zips), tReach = take(Uint8Array, towns), words = new TextDecoder().decode(new Uint8Array(bytes, at, text));
  const area = (lat, lon, reach, more) => ({ lat: GRID.lat0 + lat * GRID.lat, lon: GRID.lon0 + lon * GRID.lon, reach: reachOf(reach), ...more }), codes = new Map(), named = new Map();
  let code = 0; for (let i = 0; i < zips; i++) codes.set((code += step[i]), i);
  let i = 0; for (const line of words.split('\n')) { const [state, ...names] = line.split('\t'); for (const name of names) { const k = townKey(name), list = named.get(k); if (list) list.push([i, name, state]); else named.set(k, [[i, name, state]]); i++; } }
  return {
    zip: (z) => { const n = codes.get(Number(z)); return n === undefined ? null : area(zLat[n], zLon[n], zReach[n], { zip: String(z) }); },
    /** All towns of that name, in one state or in all of them, the largest first. */
    towns: (name, state = null) => (named.get(townKey(name)) ?? []).filter(([, , s]) => !state || s === state).map(([n, own, s]) => area(tLat[n], tLon[n], tReach[n], { name: own, state: s })).sort((a, b) => b.reach - a.reach),
    size: { zips, towns },
  };
}
