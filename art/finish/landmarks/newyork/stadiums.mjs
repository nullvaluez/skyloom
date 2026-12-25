import { bowl } from '../stadium.mjs';

/**
 * Two stadiums of New York; sites.js names them with make: 'stadiums'. Outlines and fields: the map (the northern half of MetLife's,
 * mirrored). Heights and the order of the decks: Wikipedia, the clubs' seating plans.
 */
/** Yankee Stadium, Populous 2009: three decks round home plate in the west, low bleachers behind the outfield, the white frieze on the roof's edge. */
const YANKEE = {
  outer: [[-72.5, -109.4], [-66.2, -116.7], [-57.2, -125.7], [-39.1, -136], [-24.6, -139.7], [83.4, -93.2], [74.3, -73.3], [99.6, -62], [95.1, -52], [108.7, -28.1], [38.2, 130.5], [21, 132.3], [-12, 132], [-23.7, 127.3], [-48.6, 118.8], [-101.4, 92.5], [-119.1, 82.6], [-130.4, 73.6], [-141.7, 59.1], [-150, 46.9], [-156, 23], [-152, 13.9], [-148.4, -2.3], [-144.4, -11.4], [-137.1, -23.1]],
  field: [[-17.4, -70.1], [-29.1, -49.8], [-49.9, -32.6], [-76.6, 4], [-78.8, 14.8], [-75.7, 23], [-70.7, 27.5], [-29.6, 46.9], [-12.4, 51], [16.5, 62.7], [21.5, 60.5], [26.9, 55.5], [51.7, 13], [54.9, 5.3], [57.2, -10.9], [55.4, -24], [46.8, -41.7], [37.7, -50.7], [5.2, -70.6], [-5.6, -71.9]],
  middle: [-10, -5], home: [-68, 11.5], out: [0.966, -0.259], reach: 112, seats: '#2c3f70', skin: '#d9d0bd',
  decks: [[0.01, 0.3, 1.2, 9, 1.2, 7], [0.27, 0.5, 13, 20.5, 8, 13], [0.48, 0.84, 24.5, 39.5, 9, 13]], wall: [31, 14], windows: { facade: 'deco', tint: '#d9d0bd', seed: 32, storey: 7.6, bay: 3 }, roof: { from: 0.66, to: 0.93, y: 43, face: '#f2f1ec', drop: 3.4 },
};
/** MetLife Stadium, 2010: four decks all round, 82,500 seats, its outside aluminium louvres over a base of stone. */
const half = [[-104.1, -5.5], [-106.8, -48], [-105.9, -81.4], [-92.8, -96.3], [-79.3, -109.4], [-63, -121.7], [-35.4, -136.1], [-3.3, -142.9], [14.3, -143.3], [36.4, -142], [50, -138.4], [68.5, -131.1], [85.3, -121.7], [96.6, -103.1], [111.5, -70.1], [121, -42.1], [128.6, -5.5]].map(([x, z]) => [x - 11, z + 5]);
const METLIFE = {
  outer: [...half, ...half.map(([x, z]) => [-x, -z])], field: [[-40, -56], [-33, -64], [33, -64], [40, -56], [40, 56], [33, 64], [-33, 64], [-40, 56]],
  middle: [0, 0], gridiron: true, seats: '#7e848a', skin: '#a9adab', louvres: 14,
  decks: [[0.02, 0.36, 1.5, 11, 1.5, 11], [0.35, 0.47, 14.5, 19.5, 14.5, 19.5], [0.46, 0.6, 22, 27.5, 22, 27.5], [0.58, 0.95, 30.5, 45.5, 30.5, 45.5]], wall: [43, 43],
};
export default function build(k, site) { bowl(k, { 'yankee-stadium': YANKEE, 'metlife-stadium': METLIFE }[site.id]); }
