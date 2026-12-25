/**
 * Through the Frame, Dubai. In over Deira with the Creek under the wing, and ahead stands a golden picture frame a hundred
 * and fifty metres high: one flies through it. On the other side the towers of Sheikh Zayed Road stand in two rows; down
 * the street between them, and where they end the Burj Khalifa goes up, eight hundred metres, and so does the line. Over
 * the top, down to the surf, along the beach, and between the sail of the Burj Al Arab and the shore into the evening.
 *
 * knots: see manhattan.mjs. The Frame leaves 57 m between its legs and 140 m under its bridge; it looks 21 degrees east of north.
 */
export default {
  id: 'dubai',
  place: 'dubai',
  survey: 'dubai-net',
  name: 'Through the Frame',
  origin: [25.2, 55.25],
  beat: 2.35,
  lay: { smooth: 600, smoothY: 380 },
  clear: { ground: 34, roof: 34 },
  view: { lat: 25.1417, lon: 55.1848, y: 170, tall: 420 },
  through: [25.2348, 55.2992, 25.2363, 55.3015], // the Frame
  slow: { from: 'Business Bay', to: 'the sail', glider: { from: 'Business Bay', to: 'the beach' } },
  // The old town and the street are B minor with the raised seventh of the desert (A sharp); the Frame, the tower and the sea
  // open into G and D.
  tune: [
    [47, 59, 66, 71], [43, 59, 66, 71], [42, 61, 66, 70], [47, 62, 66, 71], [40, 64, 67, 71], [42, 61, 66, 70], // Deira, the Creek
    [43, 62, 67, 74], [45, 64, 69, 73], [50, 66, 69, 78], // the Frame, up
    [47, 66, 71, 78], [43, 67, 71, 76], [42, 66, 70, 73], [47, 62, 66, 71], [43, 62, 67, 74], [45, 64, 69, 76], // the street
    [47, 66, 71, 78], [43, 67, 71, 79], [45, 69, 73, 81], [50, 69, 74, 86], // the Burj
    [47, 66, 74, 83], [43, 67, 71, 79], [40, 64, 67, 76], [42, 61, 66, 70], [47, 62, 66, 71], // down to the beach
    [43, 62, 66, 71], [50, 62, 69, 74], [40, 62, 67, 71], [42, 61, 66, 70], [47, 62, 66, 74], [43, 67, 71, 79], // the surf, the sail
    [45, 64, 69, 76], [45, 69, 73, 81], [50, 69, 74, 86],
  ],

  knots: [
    [25.2850, 55.3215, 240, { name: 'run-up', straight: true }],
    [25.2690, 55.3146, 170, { name: 'Deira', ring: 60, straight: true }],
    [25.2520, 55.3074, 100, { name: 'the Creek', straight: true }],
    [25.2400, 55.30228, 74, { name: 'to the Frame', straight: true, hold: 900, holdY: 3 }],
    [25.23546, 55.30035, 68, { name: 'the Frame', ring: [25, 46], straight: true, hold: 900, holdY: 3 }],
    [25.2327, 55.29918, 80, { name: 'out', hold: 900, holdY: 1 }],
    // Up over One Za'abeel, and from the top the whole street lies open, a hundred and sixty metres wide, the Burj at its end.
    [25.2282, 55.2915, 345, { name: 'the top', hold: 0.1, ring: 55 }],
    [25.2222, 55.2829, 300, { name: 'Sheikh Zayed Road', hold: 0.5 }],
    [25.2170, 55.2791, 170, { name: 'the street', straight: true, hold: 300, holdY: 0.5 }],
    [25.2120, 55.27573, 95, { name: 'the bottom', straight: true, hold: 300, holdY: 0.8 }],
    [25.2068, 55.27218, 100, { name: 'the end of the street', hold: 10, holdY: 0.3 }],
    [25.2020, 55.2712, 290, { name: 'the foot', hold: 0.05 }],
    [25.1972, 55.2728, 640, { name: 'the Burj', ring: 45, hold: 2 }],
    [25.1922, 55.2722, 890, { name: 'the spire', ring: 55, hold: 0.1 }],
    [25.1850, 55.2600, 760, { name: 'Business Bay', hold: 0.05, ring: 55 }],
    [25.1830, 55.2400, 360, { name: 'Al Wasl', hold: 0.05 }],
    [25.1810, 55.2190, 70, { name: 'the beach', hold: 0.1, ring: 50 }],
    [25.1660, 55.2045, 38, { name: 'the surf', hold: 0.2 }],
    [25.1520, 55.1945, 42, { name: 'Umm Suqeim', hold: 0.2 }],
    [25.1410, 55.1872, 60, { name: 'the sail', ring: 45, hold: 0.5 }],
    [25.1320, 55.1780, 140, { name: 'round it', hold: 0.05 }],
    [25.1335, 55.1660, 260, { name: 'the evening', ring: 55 }],
    [25.1420, 55.1560, 340, { name: 'outro' }],
  ],
};
