/**
 * Granite Gorge, Grand Canyon. Over the pines of the South Rim, sixty metres up, and there the ground ends: fourteen
 * hundred metres down to the Colorado. Then the river itself, twelve kilometres between black walls that stand two
 * hundred metres apart, past Phantom Ranch, Horn Creek and Granite Rapid; and out of the shadow, up the wall below
 * Hermits Rest and over its edge into the evening sun.
 *
 * knots: see manhattan.mjs. The river falls from 744 m to 715 m on the way.
 */
export default {
  id: 'canyon',
  place: 'grand-canyon',
  survey: 'canyon-net',
  name: 'Granite Gorge',
  origin: [36.08, -112.13],
  beat: 2.35,
  radius: 42,
  lay: { smooth: 800, smoothY: 500 },
  clear: { ground: 34, roof: 34 },
  view: { lat: 36.1330, lon: -112.1400, y: 1650, tall: 1300 },
  slow: { from: 'the edge', to: 'Horn Creek' },
  // B minor, the dark side of the same key. The bass goes down with the wall, turns on four chords in the gorge, and climbs out.
  tune: [
    [47, 62, 66, 73], [47, 62, 66, 71], [43, 62, 67, 74], // the pines, the edge
    [42, 61, 66, 73], [40, 59, 64, 71], [38, 57, 62, 69], [45, 57, 61, 64], [43, 55, 59, 62], [42, 54, 61, 66], [47, 59, 62, 66], // down to the river
    [47, 59, 62, 69], [43, 59, 62, 67], [40, 59, 64, 67], [42, 61, 64, 69], [47, 62, 66, 69], [43, 62, 66, 71], [45, 61, 64, 71], [42, 61, 66, 69], // Phantom Ranch, Horn Creek
    [47, 62, 66, 71], [43, 62, 67, 71], [40, 62, 67, 71], [45, 64, 69, 73], [42, 61, 66, 73], [43, 62, 67, 74], [45, 64, 69, 76], // Granite Rapid
    [47, 62, 66, 74], [43, 62, 67, 74], [45, 64, 69, 76], // the last reach
    [47, 66, 71, 78], [49, 64, 69, 76], [50, 66, 69, 78], [52, 67, 71, 79], [45, 69, 73, 81], [50, 69, 74, 86], // the wall, the sun
  ],

  knots: [
    // With a ruler over the pines, so that the wings are level when the ground ends.
    [36.0250, -112.0705, 2310, { name: 'run-up', straight: true }],
    [36.0355, -112.06885, 2283, { name: 'the pines', ring: 60, straight: true }],
    [36.0485, -112.0668, 2268, { name: 'the edge', ring: 55, straight: true }],
    [36.0625, -112.0646, 1780, { name: 'the drop', hold: 0.3 }],
    [36.0770, -112.0640, 1300, { name: 'Cremation Creek', hold: 0.2 }],
    [36.0868, -112.0632, 1130, { name: 'the brink', hold: 0.2, valley: true }],
    [36.0955, -112.0708, 868, { name: 'the river', ring: 45, hold: 0.02, holdY: 0.5, valley: true }],
    [36.1000, -112.0880, 832, { name: 'the bridge', hold: 0.01, holdY: 0.3, valley: true }],
    [36.1000, -112.1060, 826, { name: 'Pipe Creek', hold: 0.01, holdY: 0.3, valley: true }],
    [36.0968, -112.1240, 824, { name: 'Horn Creek', ring: 42, hold: 0.01, holdY: 0.3, valley: true }],
    [36.1030, -112.1398, 820, { name: 'Salt Creek', hold: 0.01, holdY: 0.3, valley: true }],
    [36.1062, -112.1490, 818, { name: 'the bend', hold: 0.01, holdY: 0.3, valley: true }],
    [36.1022, -112.1629, 815, { name: 'Monument Creek', hold: 0.01, holdY: 0.3, valley: true }],
    [36.0980, -112.1740, 814, { name: 'Granite Rapid', ring: 45, hold: 0.01, holdY: 0.3, valley: true }],
    [36.0974, -112.1915, 826, { name: 'the last reach', hold: 0.1, holdY: 0.3 }],
    [36.0950, -112.2045, 965, { name: 'left', hold: 0.1, holdY: 0.1 }],
    // And straight up out of the shadow, four kilometres, into the sun on the rim.
    [36.0890, -112.2128, 1130, { name: 'Hermit Creek', hold: 0.6, straight: true }],
    [36.0553, -112.2355, 2140, { name: 'the rim', ring: 60, straight: true }],
    [36.0440, -112.2448, 2330, { name: 'outro' }],
  ],
};
