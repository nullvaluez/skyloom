/**
 * Down from the Eiger, for everybody who does not climb like a jet. Along the north face at the height of its summit
 * ridge, past the Moench and the ice of the Jungfrau, one wide turn over Muerren on its terrace, and out through the
 * valley of the seventy-two falls between the edges of its walls, down to the lake.
 *
 * knots: see manhattan.mjs.
 */
export default {
  id: 'eiger',
  place: 'swiss-alps',
  survey: 'alps-net',
  name: 'Down from the Eiger',
  origin: [46.6, 7.95],
  beat: 3.9,
  radius: 75,
  pacer: 'flying-wing',
  lay: { smooth: 1500, smoothY: 900 },
  clear: { ground: 90, roof: 90 },
  tune: [
    [50, 66, 69, 74], [49, 64, 69, 76], [47, 66, 71, 78], [43, 67, 71, 79], [45, 64, 69, 76], [50, 66, 69, 78], // the north face
    [47, 62, 66, 74], [43, 62, 67, 74], [45, 64, 69, 73], [42, 61, 66, 73], [43, 62, 67, 71], [40, 64, 67, 71], // Moench, the Jungfrau
    [45, 64, 69, 76], [42, 66, 69, 78], [43, 67, 71, 79], [45, 69, 73, 81], [47, 69, 74, 83], [50, 69, 74, 86], // round, Muerren
    [49, 64, 69, 81], [47, 66, 71, 78], [43, 67, 71, 74], [45, 64, 69, 73], [42, 61, 66, 69], [47, 62, 66, 71], // over the wall, the valley
    [43, 62, 67, 71], [40, 62, 67, 71], [45, 61, 64, 73], [47, 62, 66, 74], [45, 64, 69, 76], [50, 66, 69, 74], // out to the lake
  ],
  view: { lat: 46.5776, lon: 8.0053, y: 2900, tall: 2200 },
  slow: { from: 'Muerren', to: 'Wilderswil' },

  knots: [
    [46.6170, 8.0640, 3080, { name: 'run-up' }],
    [46.6060, 8.0400, 3040, { name: 'Grindelwald', ring: 85, hold: 0.5 }],
    [46.5890, 8.0010, 2990, { name: 'the north face', ring: 75, hold: 0.5 }],
    [46.5760, 7.9790, 2960, { name: 'Moench', hold: 0.2 }],
    [46.5610, 7.9560, 2880, { name: 'the Jungfrau', ring: 75, hold: 0.3 }],
    // Round the head of the valley: a circle of 1,700 metres.
    [46.5508, 7.9285, 2640, { name: 'the ice', hold: 0.5 }],
    [46.5487, 7.9174, 2460, { name: 'the head of the valley', hold: 0.6 }],
    [46.5508, 7.9063, 2280, { name: 'Gimmelwald', hold: 0.6 }],
    [46.5564, 7.8982, 2090, { name: 'the terrace', hold: 0.6 }],
    [46.5640, 7.8952, 1920, { name: 'Muerren', ring: 75, hold: 0.6 }],
    [46.5780, 7.8995, 1640, { name: 'over the wall', hold: 0.3 }],
    [46.5936, 7.9060, 1420, { name: 'Lauterbrunnen', ring: 75, hold: 0.3 }],
    [46.6150, 7.9040, 1240, { name: 'the gate', hold: 0.2 }],
    [46.6320, 7.8970, 1120, { name: 'Zweiluetschinen', hold: 0.1 }],
    [46.6540, 7.8790, 980, { name: 'Wilderswil', ring: 85 }],
    [46.6740, 7.8600, 900, { name: 'outro' }],
  ],
};
