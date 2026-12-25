/**
 * Down the Scioto, Columbus, for wide wings. Along the river past Dublin and Griggs with the woods below the wings, and
 * round the last bend stands the city. Past the crown of the LeVeque Tower at eye level, once round all of downtown, and
 * out over the Horseshoe with the skyline behind.
 *
 * knots: see manhattan.mjs.
 */
export default {
  id: 'columbus-wide',
  place: 'columbus-practice',
  name: 'Down the Scioto',
  origin: [40.06, -83.06],
  beat: 4.3,
  radius: 78,
  pacer: 'airliner',
  lay: { smooth: 1500, smoothY: 900 },
  clear: { ground: 70, roof: 45 },
  tune: [
    [50, 62, 66, 69], [47, 62, 66, 69], [43, 62, 67, 71], [45, 61, 64, 69], [50, 62, 66, 74], [49, 61, 64, 69], [47, 62, 66, 71], // the river
    [42, 61, 66, 69], [43, 62, 67, 71], [50, 62, 66, 69], [40, 62, 67, 71], [45, 61, 64, 73], [50, 62, 66, 74], [45, 64, 69, 73], // Hayden, Griggs
    [47, 62, 66, 74], [42, 61, 66, 73], [43, 62, 67, 74], [50, 66, 69, 74], [40, 64, 67, 71], [45, 64, 69, 73], [47, 62, 66, 74], // Marble Cliff
    [43, 62, 67, 74], [45, 61, 64, 73], [42, 61, 66, 73], [47, 62, 66, 74], [40, 64, 67, 76], [42, 66, 69, 78], [43, 67, 71, 79], [45, 69, 73, 81], // the city grows
    [50, 69, 74, 86], [49, 69, 73, 81], [47, 66, 71, 83], [43, 67, 71, 79], [42, 66, 69, 78], // LeVeque, round the towers
    [40, 64, 67, 76], [42, 66, 69, 78], [43, 67, 71, 79], [45, 69, 73, 81], [50, 69, 74, 86], // out over the Horseshoe
  ],
  view: { lat: 39.9625, lon: -83.0005, y: 300, tall: 330 },

  knots: [
    [40.1450, -83.1215, 370, { name: 'run-up' }],
    [40.1300, -83.1155, 330, { name: 'the river', ring: 85, hold: 0.5 }],
    [40.1080, -83.1125, 312, { name: 'Dublin', ring: 75, hold: 0.2 }],
    [40.0850, -83.1120, 306, { name: 'the bridges', hold: 0.1 }],
    [40.0600, -83.1010, 302, { name: 'Hayden', hold: 0.1 }],
    [40.0350, -83.0960, 300, { name: 'Griggs', ring: 75, hold: 0.2 }],
    [40.0120, -83.0885, 300, { name: 'Marble Cliff', hold: 0.1 }],
    [39.9880, -83.0665, 320, { name: 'the quarries', hold: 0.1 }],
    [39.9720, -83.0400, 380, { name: 'Grandview', hold: 0.1 }],
    // Round the towers: a circle of 1,700 metres.
    [39.9601, -83.0114, 425, { name: 'the city', hold: 0.6 }],
    [39.9587, -83.0030, 430, { name: 'LeVeque', ring: 80 }],
    [39.9632, -82.9889, 438, { name: 'the east side', hold: 0.6 }],
    [39.9740, -82.9830, 440, { name: 'round', hold: 0.6 }],
    [39.9880, -82.9925, 425, { name: 'the Short North', hold: 0.4 }],
    [40.0017, -83.0197, 385, { name: 'the Horseshoe', ring: 85 }],
    [40.0130, -83.0430, 420, { name: 'outro' }],
  ],
};
