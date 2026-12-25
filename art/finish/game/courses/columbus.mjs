/**
 * Homecoming, Columbus, Ohio. Down the Scioto from the quarry lakes with the skyline growing ahead and the LeVeque Tower
 * in the middle of it; hard round the bend of the river between the tower and the bridges; up the Olentangy, over the
 * hospital and down into the Horseshoe, between the stands. Then the valley: fifteen kilometres of river between dark
 * woods, faster and faster. Under the bluffs of Highbanks a pull to the left, over the edge, and there lies Powell with
 * all its lights. The last ring hangs over the Four Corners.
 *
 * knots: see manhattan.mjs. The rivers lie at 213 m downtown and 233 m below Highbanks, Powell at 280 m.
 */
export default {
  id: 'columbus',
  place: 'columbus-practice',
  name: 'Homecoming',
  origin: [40.06, -83.035],
  beat: 2.6,
  radius: 46,
  lay: { smooth: 700, smoothY: 420 },
  clear: { ground: 42, roof: 26 },
  view: { lat: 40.1578, lon: -83.0752, y: 300, tall: 420 },
  // D major, plainly: the river is home, the towers stand high, the crest climbs and the Horseshoe has the top of it. The
  // valley is four chords that drive, and the last six go up the scale to the front door.
  tune: [
    [50, 62, 66, 69], [49, 61, 64, 69], [47, 62, 66, 71], [43, 62, 67, 71], [42, 62, 66, 69], [40, 62, 67, 71], // the quarries, the Scioto
    [45, 61, 64, 73], [47, 62, 66, 74], [45, 64, 69, 76], [43, 67, 71, 79], [42, 66, 69, 78], [40, 64, 67, 76], // round the towers
    [45, 64, 69, 73], [50, 62, 66, 74], [47, 62, 69, 74], [43, 67, 71, 74], [45, 67, 69, 76], [50, 69, 74, 86], // north, the crest, the Horseshoe
    [49, 64, 69, 81], [47, 62, 66, 78], [43, 62, 67, 74], [50, 62, 66, 74], [45, 61, 64, 73], [47, 62, 66, 71], [43, 62, 67, 71], // the valley
    [50, 62, 66, 78], [45, 64, 69, 76], [47, 66, 71, 74], [43, 62, 67, 74], [42, 61, 66, 69], [40, 62, 67, 71], // the lake, Worthington
    [43, 62, 67, 74], [45, 64, 69, 76], [47, 66, 71, 78], [43, 67, 71, 79], [45, 69, 73, 81], [50, 69, 74, 86], // Highbanks, over the edge, home
  ],
  slow: { from: 'Antrim Lake', to: 'Powell', glider: { from: 'the Olentangy', to: 'the valley' } },

  knots: [
    // Five kilometres with a ruler, down to the river: level wings, and the skyline grows in the middle of the picture.
    [39.9862, -83.0850, 372, { name: 'run-up', straight: true }],
    [39.9824, -83.0732, 335, { name: 'the quarries', ring: 60, straight: true }],
    [39.9768, -83.0550, 288, { name: 'the lake', straight: true }],
    [39.9702, -83.0333, 260, { name: 'the viaducts', straight: true }],
    [39.9662, -83.0200, 256, { name: 'the confluence', ring: 45, hold: 0.8 }],
    // Round the bend of the river: a circle of 560 metres, the towers outside, the bridges below.
    [39.9648, -83.0098, 258, { name: 'the bend', hold: 0.8 }],
    [39.9637, -83.0065, 260, { name: 'the first tower', hold: 0.8 }],
    [39.9598, -83.0040, 266, { name: 'LeVeque', ring: 45, hold: 0.7 }],
    [39.9559, -83.0064, 276, { name: 'the bridges', hold: 0.8 }],
    [39.9547, -83.0101, 286, { name: 'Franklinton', hold: 0.5 }],
    [39.9560, -83.0168, 305, { name: 'round', hold: 0.1 }],
    [39.9620, -83.0217, 330, { name: 'north again', hold: 0.1 }],
    [39.9745, -83.0219, 382, { name: 'the Olentangy', ring: 50, hold: 0.1 }],
    // Two kilometres straight over the crest and down between the stands.
    [39.9880, -83.0205, 412, { name: 'the crest', hold: 0.5, straight: true }],
    [39.9955, -83.02007, 345, { name: 'the hospital', hold: 0.4, straight: true }],
    [40.0017, -83.0197, 274, { name: 'the Horseshoe', ring: 34, straight: true }],
    [40.0075, -83.0194, 283, { name: 'over the rim', hold: 0.3 }],
    // The river's own bends, cut like a racing line; then a breath.
    [40.0160, -83.0188, 268, { name: 'Clintonville', hold: 0.1 }],
    [40.0340, -83.0268, 266, { name: 'the valley', ring: 45, hold: 0.1 }],
    [40.0470, -83.0312, 266, { name: 'left', hold: 0.3 }],
    [40.0590, -83.0286, 266, { name: 'right', hold: 0.3 }],
    [40.0712, -83.0333, 266, { name: 'left again', hold: 0.3 }],
    [40.0822, -83.0308, 266, { name: 'Antrim Lake', ring: 45, hold: 0.3 }],
    [40.0945, -83.0345, 270, { name: 'Worthington', hold: 0.2 }],
    [40.1030, -83.0341, 272, { name: 'the breath', straight: true }],
    [40.1290, -83.0344, 274, { name: 'below the bluffs', ring: 45, hold: 0.8 }],
    [40.1405, -83.0378, 292, { name: 'Highbanks', hold: 0.1 }],
    [40.1482, -83.0452, 345, { name: 'the pull', hold: 0.1 }],
    // Over the edge of the valley, wings level, and there it lies.
    [40.1513, -83.0535, 398, { name: 'the edge', hold: 0.6, straight: true }],
    [40.1578, -83.0752, 372, { name: 'Powell', ring: 60, straight: true }],
    [40.1638, -83.0952, 410, { name: 'outro' }],
  ],
};
