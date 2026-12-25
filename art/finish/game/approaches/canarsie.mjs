/**
 * Canarsie, Kennedy's 13 left: the approach every pilot who ever flew to New York remembers. North-east over the marshes
 * of Jamaica Bay, no straight line to the runway anywhere, only a row of lamps on the ground that bends to the right
 * along the shore, and out of the last of the turn onto the numbers.
 */
export default {
  id: 'canarsie', place: 'manhattan', survey: 'jfk-net', name: 'Canarsie', runway: 'KJFK:13L-31R', end: 'a',
  final: 1300, clear: 75, lay: { smooth: 900, smoothY: 700 },
  view: { lat: 40.6440, lon: -73.7820, y: 60, tall: 160 },
  knots: [
    [4016, 4460, 392, { name: 'Canarsie Pier', hold: 0.5 }],
    [3565, 1900, 252, { name: 'the first lamps', ring: 45, hold: 0.5 }],
    [3137, 916, 196, { name: 'the shore', hold: 0.5 }],
    [2344, 251, 141, { name: 'round', ring: 40, hold: 0.5 }],
  ],
};
