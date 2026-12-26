import { lookNear } from '../city/blocks/looks.js';

/**
 * What differs from place to place on a street: the side people drive on, the
 * colour of the centre line, the stone underfoot, what drives there. Linear albedo.
 */
const BASE = {
  left: false, yellow: false, verge: false, // verge: a strip of grass between the kerb and the path of a street of houses
  walk: [0.302, 0.302, 0.295], plaza: [0.315, 0.306, 0.288], path: [0.215, 0.206, 0.187], kerb: [0.36, 0.36, 0.35], asphalt: [0.0865, 0.0885, 0.084],
  // Moving traffic: colour and share of the taxis, the buses' body and band, how many of each kind drive (KIND_OF in traffic-lanes.js, up to the tractor).
  taxi: [0.2, 0.2, 0.2], taxis: 0.03, bus: [0.55, 0.55, 0.54], band: [0.05, 0.12, 0.3], vehicles: [0.52, 0.24, 0.12, 0.06, 0.03, 0.02, 0.01],
  // What runs on its main lines (rails.js), body and stripe of the coaches, and whether there is a wire over the track.
  rail: 'commuter', train: [0.5, 0.5, 0.49], stripe: [0.3, 0.03, 0.025], wire: true,
};
const AMERICA = { yellow: true, verge: true, asphalt: [0.0945, 0.0965, 0.0895], vehicles: [0.4, 0.31, 0.07, 0.05, 0.015, 0.135, 0.02], train: [0.42, 0.43, 0.44], stripe: [0.03, 0.09, 0.3], wire: false };
// First match wins: [south, west, north, east, differences].
const BOXES = [
  [40.4, -74.3, 41, -73.6, { yellow: true, walk: [0.306, 0.302, 0.29], path: [0.135, 0.136, 0.136], taxi: [0.62, 0.36, 0.02], taxis: 0.2, bus: [0.03, 0.095, 0.31], band: [0.62, 0.45, 0.03], vehicles: [0.42, 0.33, 0.11, 0.07, 0.04, 0.02, 0.01], train: [0.42, 0.43, 0.44], stripe: [0.03, 0.09, 0.3] }], // New York: asphalt pavers in its parks
  [48.7, 2, 49.1, 2.7, { walk: [0.2, 0.2, 0.2], path: [0.31, 0.27, 0.2], plaza: [0.32, 0.3, 0.262], kerb: [0.38, 0.37, 0.35], stripe: [0.02, 0.09, 0.3] }], // Paris: asphalt pavements, sand paths
  [51.25, -0.55, 51.72, 0.35, { left: true, walk: [0.31, 0.298, 0.266], taxi: [0.025, 0.025, 0.027], taxis: 0.12, bus: [0.44, 0.022, 0.02], band: [0.44, 0.022, 0.02], vehicles: [0.5, 0.2, 0.15, 0.06, 0.07, 0.01, 0.01] }], // London: black cabs, red buses
  [49.8, -11, 61, 1.9, { left: true, walk: [0.31, 0.298, 0.266] }], // Britain and Ireland
  [24, 122.9, 46, 146, { left: true, walk: [0.302, 0.298, 0.292], taxi: [0.03, 0.045, 0.09], taxis: 0.1, vehicles: [0.55, 0.12, 0.17, 0.11, 0.03, 0.01, 0.01], rail: 'bullet', train: [0.60, 0.61, 0.62], stripe: [0.012, 0.045, 0.32] }], // Japan: white trains of sixteen cars, one of them every few minutes
  [22.1, 113.8, 22.6, 114.5, { left: true }], // Hong Kong
  [-11, 95, 21, 107, { left: true }], // Thailand, Malaysia, Singapore, western Indonesia
  [-48, 112, -9, 180, { left: true, verge: true, train: [0.45, 0.45, 0.44], stripe: [0.5, 0.26, 0.02] }], // Australia and New Zealand
  [5, 60, 37, 92, { left: true, walk: [0.31, 0.278, 0.228] }], // India and its neighbours
  [-35.5, 11, 5, 42, { left: true, walk: [0.31, 0.278, 0.234] }], // southern and eastern Africa
  [12, 34, 32, 60, { yellow: true, walk: [0.36, 0.32, 0.252], plaza: [0.33, 0.295, 0.235], asphalt: [0.125, 0.121, 0.113] }], // Arabia: bleached asphalt, sand stone
  [18, 73, 54, 135, { yellow: true, rail: 'bullet', train: [0.60, 0.61, 0.62], stripe: [0.02, 0.10, 0.36] }], // China and Korea
  [45.7, 5.9, 47.9, 10.6, { rail: 'alpine', train: [0.36, 0.028, 0.022], stripe: [0.5, 0.5, 0.49] }], [47.2, 5.8, 55.1, 17.2, { train: [0.33, 0.03, 0.025], stripe: [0.5, 0.5, 0.49] }], // Switzerland; Germany and Austria
  ...[[38.7, -77.4, 42.6, -70.8], [41.5, -88.5, 42.4, -87.3], [33.5, -118.8, 34.4, -117.4], [37.1, -122.7, 38.1, -121.7], [43.4, -80, 44.1, -78.9]].map((box) => [...box, { ...AMERICA, wire: box[0] < 40 && box[1] > -78 }]), // the few places in North America where people take the train
  [24, -170, 72, -52, { ...AMERICA, rail: 'freight' }], // the rest of it: big cars, pickups, long goods trains
  [-56, -170, 72, -34, { yellow: true }], // the rest of the Americas
];
export function regionAt(lat, lon) {
  const hit = BOXES.find(([s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e);
  return { ...BASE, ...hit?.[4], ...lookNear(lat, lon).streets }; // a great city has buses and taxis of its own (../atlas/city-look.js)
}

// How clear the water off a beach is, first match wins: murky where rivers and mud flats feed it.
const WATERS = [
  [24, -82, 27.2, -76, 0.95], [41.2, -93, 49, -79.2, 0.7], [37.4, -122.53, 38.2, -121.8, 0.3], [35, 139.55, 35.75, 140.2, 0.3], [34.3, 135, 34.8, 135.5, 0.3], [18.5, 72.5, 19.5, 73.2, 0.25], // Miami and the Bahamas, the Great Lakes; the bays of San Francisco, Tokyo, Osaka and Mumbai
  [24, -98, 46, -60, 0.3], [30, -6, 46, 36, 0.95], [48, -6, 66, 30, 0.2], [20, 105, 42, 127, 0.2], [-48, 110, -9, 180, 0.9], [-36, -60, -30, -48, 0.15],
];
export function clarityAt(lat, lon) {
  const hit = WATERS.find(([s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e), t = Math.min(1, Math.max(0, (50 - Math.abs(lat)) / 24));
  return hit ? hit[4] : 0.3 + 0.7 * t * t * (3 - 2 * t);
}
// Rivers that carry earth, first match wins: how much, and the colour it gives them (linear). Whether one of them is such a river the photograph says too (BODIES in sea-field-shaders.js); a black one is black whatever it shows.
const CLAY = [0.165, 0.118, 0.06], LOESS = [0.235, 0.17, 0.088], OLIVE = [0.108, 0.088, 0.047], TEA = [0.0085, 0.0058, 0.0034];
const SILT = [
  [-3.08, -68, 2.2, -59.94, 1, TEA], [-20, -80, 6, -47, 1, CLAY], [6, -76, 11, -58, 1, CLAY], [-39, -68, -20, -47, 0.9, [0.135, 0.098, 0.056]], // the Rio Negro; the Amazon and its other rivers; Orinoco and Magdalena; Parana and the Plata
  [-13, 13, 6, 32, 1, [0.06, 0.047, 0.026]], [-5, -18, 14, 15, 0.9, OLIVE], [-27, 28, 5, 44, 0.8, [0.135, 0.098, 0.055]], [-26, 43, -12, 51, 1, [0.21, 0.088, 0.042]], // the Congo; West Africa; East Africa; the red rivers of Madagascar
  [34, 100, 41.5, 119.5, 1, LOESS], [21.5, 105, 25, 115.5, 0.8, [0.085, 0.08, 0.05]], [25, 104, 34, 123, 0.9, [0.12, 0.1, 0.062]], // the Yellow River, the Pearl River, the lower Yangtze
  [23, 66, 34, 74, 0.9, [0.145, 0.118, 0.074]], [21, 74, 31, 96, 0.9, [0.12, 0.105, 0.066]], [8, 72, 21, 88, 0.6, [0.105, 0.092, 0.056]], [7, 92, 24, 110, 1, [0.15, 0.108, 0.058]], [-9, 95, 7, 120, 1, [0.135, 0.094, 0.048]], [-11, 130, 0, 155, 1, CLAY], // Indus, Ganges and Bengal, the south of India, Irrawaddy to Mekong, Sumatra to Borneo, New Guinea
  [28.5, -97, 43, -88.5, 0.8, [0.082, 0.068, 0.04]], [25, -115, 37, -96.5, 0.6, [0.11, 0.078, 0.045]], [-20, 122, -11, 146, 0.6, [0.13, 0.1, 0.06]], // Mississippi and Missouri, Rio Grande and Colorado, the north of Australia
];
/** What the rivers here carry: [r, g, b, how much]. */
export function siltAt(lat, lon) { const hit = SILT.find(([s, w, n, e]) => lat >= s && lat <= n && lon >= w && lon <= e); return hit ? [...hit[5], hit[4]] : [0, 0, 0, 0]; }

/** Whether a harbour here is steel and grey-green (1), or blue and turquoise as off Rio, Sydney or Dubai (0). */
export const murkAt = (lat, lon) => Math.min(1, Math.max(0, (0.6 - clarityAt(lat, lon)) / 0.25));
