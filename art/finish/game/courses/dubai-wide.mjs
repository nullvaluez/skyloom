/**
 * Round the Burj, Dubai, for aircraft that need room: in from the Gulf over the Palm, past the sail of the Burj Al Arab,
 * along the shore with the city growing on the right, and then once round the highest tower there is, at half its height,
 * and out to the sea again with the sun on the nose.
 *
 * knots: see manhattan.mjs.
 */
export default {
  id: 'dubai-wide',
  place: 'dubai',
  survey: 'dubai-net',
  name: 'Round the Burj',
  origin: [25.18, 55.21],
  beat: 4.1,
  radius: 75,
  pacer: 'flying-wing',
  lay: { smooth: 1500, smoothY: 700 },
  clear: { ground: 90, roof: 80 },
  view: { lat: 25.1972, lon: 55.2742, y: 420, tall: 900 },
  tune: [
    [50, 62, 69, 74], [47, 62, 66, 74], [43, 62, 67, 71], [45, 61, 64, 73], [50, 62, 66, 74], [47, 62, 66, 71], [43, 62, 66, 71], [42, 61, 66, 70], // the Palm, the sail, the shore
    [47, 62, 66, 74], [40, 64, 67, 71], [45, 64, 69, 73], [50, 66, 69, 74], [43, 62, 67, 74], [45, 64, 69, 76], [47, 66, 71, 78], [42, 66, 70, 73],
    [43, 67, 71, 76], [45, 64, 69, 76], [50, 66, 69, 78], [47, 66, 71, 78], [43, 67, 71, 79], [40, 64, 67, 76], [45, 69, 73, 78], [42, 66, 70, 73], // round the Burj
    [47, 62, 66, 74], [43, 62, 67, 74], [40, 62, 67, 71], [45, 64, 69, 73], [50, 62, 66, 74], [43, 62, 67, 71], [42, 66, 69, 76], [45, 69, 73, 78], [43, 67, 71, 79], [50, 69, 74, 86],
  ],

  knots: [
    [25.1120, 55.1250, 360, { name: 'run-up', straight: true }],
    [25.1262, 55.1540, 230, { name: 'the Palm', ring: 90, straight: true }],
    [25.1455, 55.1800, 160, { name: 'the sail', ring: 75, hold: 0.8 }],
    [25.1750, 55.2060, 150, { name: 'the shore', hold: 0.2 }],
    [25.2060, 55.2320, 200, { name: 'Jumeirah Bay', hold: 0.2 }],
    [25.2230, 55.2540, 330, { name: 'Satwa', hold: 0.05 }],
    [25.2170, 55.2860, 430, { name: 'Za\'abeel', hold: 0.05 }],
    [25.1960, 55.2960, 470, { name: 'the Creek park', ring: 85, hold: 0.05 }],
    [25.1790, 55.2830, 480, { name: 'Business Bay', hold: 0.05 }],
    [25.1790, 55.2580, 440, { name: 'the Canal', hold: 0.05 }],
    [25.1890, 55.2360, 340, { name: 'Al Wasl', hold: 0.1 }],
    [25.2020, 55.2120, 250, { name: 'the evening', ring: 85, hold: 0.2 }],
    [25.2130, 55.1930, 240, { name: 'outro' }],
  ],
};
