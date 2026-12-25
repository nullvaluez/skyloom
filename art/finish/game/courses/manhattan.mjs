/**
 * Three Bridges, Manhattan. Past Liberty at the height of her torch, low up the Hudson, over 48th Street between
 * One Vanderbilt and 270 Park, down onto the East River, under the three bridges, up over the harbour towards the
 * evening sun. All three decks leave 41 m free over the water.
 *
 * knots: [lat, lon, height above the sea m, { name, hold, straight, ring }], see lay.js. ring: a ring stands exactly
 * here, with this radius (or [half width, half height]); the builder fills in the others.
 */
export default {
  id: 'manhattan',
  place: 'manhattan',
  name: 'Three Bridges',
  origin: [40.725, -73.995],
  beat: 2.35, // seconds between rings at the best pace
  lay: { smooth: 640, smoothY: 330 },
  clear: { ground: 14, roof: 38 },
  view: { lat: 40.7095, lon: -74.0105, y: 240, tall: 480 }, // what stands behind the aircraft after the last ring: a place, the height of its middle, how much of it
  low: { box: [40.7035, -74.0020, 40.7125, -73.9700], roof: 7 }, // the East River between its piers
  // A chord a ring (cues.js). The harbour and the river are home, the city climbs to the needle, the drop falls down the
  // scale, the bridges are question and answer, the last four rings close.
  tune: [
    [50, 62, 69, 74], [47, 62, 66, 74], [43, 62, 67, 71], [40, 59, 64, 71], [45, 61, 64, 73], // harbour, Liberty
    [43, 62, 67, 74], [50, 62, 66, 74], [40, 64, 67, 74], [47, 62, 66, 73], [43, 62, 67, 76], [45, 64, 69, 76], // the Hudson
    [42, 61, 66, 78], [47, 62, 66, 78], [43, 62, 67, 79], [40, 64, 67, 79], [45, 64, 69, 81], [50, 66, 69, 86], // Midtown, the needle
    [47, 66, 71, 83], [43, 67, 71, 79], [40, 64, 67, 76], [45, 64, 69, 73], [42, 61, 66, 69], [38, 57, 62, 66], // the drop, the river
    [43, 62, 67, 71], [45, 64, 69, 73], [47, 62, 66, 74], [45, 64, 69, 76], [42, 66, 69, 78], // three bridges
    [40, 67, 71, 79], [43, 67, 71, 83], [45, 69, 73, 81], [50, 69, 74, 86], // up, over the harbour
  ],
  slow: { from: 'the needle', to: 'Brooklyn Bridge' }, // the part for aircraft that would need minutes for the whole

  knots: [
    [40.6660, -74.0604, 265, { name: 'run-up', straight: true }],
    [40.6755, -74.0532, 185, { name: 'harbour', hold: 0.3, ring: 60 }],
    [40.6893, -74.0426, 98, { name: 'Liberty', ring: 50 }],
    [40.6985, -74.0338, 64, { name: 'Ellis Island', hold: 0.05 }],
    // The breath: five kilometres of river, dead straight, the piers and the towers going by on the right.
    [40.7105, -74.0239, 46, { name: 'the Hudson', straight: true }],
    [40.7210, -74.02096, 44, { name: 'World Trade Center', straight: true }],
    [40.7345, -74.01733, 44, { name: 'the piers', straight: true }],
    [40.7480, -74.0137, 46, { name: 'Chelsea' }],
    [40.7600, -74.0068, 150, { name: 'turn', hold: 0.02 }],
    [40.7638, -73.9900, 385, { name: 'Ninth Avenue', hold: 0.3 }],
    [40.7547, -73.9771, 352, { name: 'the needle', ring: 50 }],
    [40.7440, -73.9682, 185, { name: 'the drop', hold: 0.1 }],
    [40.7280, -73.9668, 62, { name: 'East River', hold: 0.1 }],
    // Under the decks the wings are level: a ruler through every arch, and the hard bend between them.
    [40.7161, -73.97055, 32, { name: 'Williamsburg run', straight: true }],
    [40.71425, -73.97188, 24, { name: 'level', hold: 0.6 }],
    [40.7135, -73.9725, 24, { name: 'Williamsburg Bridge', ring: [70, 14] }],
    [40.7097, -73.9785, 44, { name: 'Corlears Hook', hold: 0.03, holdY: 0.3 }],
    [40.70793, -73.98650, 32, { name: 'Manhattan run', hold: 0.6, holdY: 0.1, straight: true }],
    [40.70718, -73.99050, 19, { name: 'Manhattan Bridge', ring: [70, 15], straight: true }],
    [40.70602, -73.99655, 19, { name: 'Brooklyn Bridge', ring: [70, 15], straight: true }],
    [40.70577, -73.99785, 20, { name: 'out', hold: 0.6 }],
    [40.7012, -74.0056, 85, { name: 'pull up', hold: 0.1 }],
    [40.6975, -74.0125, 190, { name: 'the Battery', hold: 0.1 }],
    [40.6958, -74.0235, 380, { name: 'finish', ring: 60 }],
    [40.6935, -74.0420, 560, { name: 'outro' }],
  ],
};
