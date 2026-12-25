/**
 * Over El Capitan, Yosemite. Level towards the railing of Glacier Point, over it and down to the Merced, low along the river towards the
 * evening, up past Bridalveil in one climbing turn and over the top of El Capitan. There the ground ends: a thousand
 * metres down the wall, back up the valley past Yosemite Falls, and then straight at the face of Half Dome, red in the
 * last sun, and up it. The last ring stands over the summit, with nothing behind it but the Sierra.
 *
 * knots: see manhattan.mjs. The trees on the valley floor (1,205 m) are up to 55 m tall.
 */
export default {
  id: 'yosemite',
  place: 'yosemite',
  survey: 'yosemite-net',
  name: 'Over El Capitan',
  origin: [37.738, -119.59],
  beat: 2.35,
  lay: { smooth: 620, smoothY: 420 },
  view: { lat: 37.7339, lon: -119.6377, y: 1900, tall: 1100 },
  clear: { ground: 62, roof: 62 },

  // Over the edge the bass steps down with the fall; up El Capitan every ring is higher than the last.
  tune: [
    [50, 62, 66, 69], [50, 62, 69, 74], [49, 61, 64, 76], [47, 62, 66, 74], [45, 61, 64, 73], [43, 59, 62, 71], // the lookout, off the edge
    [50, 62, 66, 69], [40, 59, 64, 67], [45, 61, 64, 69], [43, 62, 67, 71], // the river
    [47, 62, 66, 74], [40, 64, 67, 76], [42, 66, 69, 78], [43, 67, 71, 79], [45, 69, 73, 81], [47, 71, 74, 83], [45, 69, 76, 85], [50, 69, 74, 86], // up
    [47, 66, 74, 83], [43, 67, 71, 79], [40, 64, 67, 76], [45, 61, 64, 73], // and down the wall
    [43, 62, 67, 71], [50, 62, 66, 74], [45, 64, 69, 81], [47, 62, 66, 74], [43, 62, 67, 74], [45, 64, 69, 76], // the falls, the meadows
    [40, 64, 67, 76], [42, 66, 69, 78], [43, 67, 71, 79], [45, 69, 73, 81], [50, 69, 74, 86], // Half Dome
  ],

  knots: [
    // Level at the height of the lookout, Half Dome on the right hand, and then the railing.
    [37.7195, -119.5375, 2400, { name: 'run-up', straight: true }],
    [37.7247, -119.5525, 2350, { name: 'Illilouette', ring: 55, straight: true }],
    [37.7306, -119.5695, 2288, { name: 'Glacier Point', ring: 50, hold: 0.6 }],
    [37.7366, -119.5822, 2060, { name: 'off the edge', hold: 0.1, holdY: 0.02 }],
    [37.7396, -119.5945, 1640, { name: 'Sentinel Meadow', hold: 0.2, holdY: 0.02 }],
    [37.7366, -119.6050, 1380, { name: 'Merced', hold: 0.2, holdY: 0.02 }],
    [37.7300, -119.6145, 1285, { name: 'Three Brothers', hold: 0.1 }],
    [37.7240, -119.6270, 1282, { name: 'El Capitan Meadow', ring: 45 }],
    [37.7212, -119.6420, 1330, { name: 'Bridalveil', hold: 0.4 }],
    [37.7232, -119.6545, 1600, { name: 'pull', hold: 0.2 }],
    [37.7305, -119.6595, 2090, { name: 'the rim', hold: 0.2 }],
    [37.7378, -119.6525, 2395, { name: 'over the top', hold: 0.2 }],
    [37.7350, -119.6385, 2400, { name: 'El Capitan', ring: 45 }],
    [37.7300, -119.6250, 1960, { name: 'the wall', hold: 0.1 }],
    [37.7320, -119.6120, 1400, { name: 'down', hold: 0.1 }],
    [37.7400, -119.6020, 1285, { name: 'valley', hold: 0.2 }],
    [37.7460, -119.5930, 1290, { name: 'Yosemite Falls', ring: 45 }],
    [37.7446, -119.5800, 1288, { name: 'Royal Arches', hold: 0.3 }],
    [37.7430, -119.5680, 1300, { name: 'Ahwahnee', hold: 0.3 }],
    [37.7455, -119.5560, 1500, { name: 'Mirror Lake', ring: 45 }],
    [37.7475, -119.5440, 2080, { name: 'the face', hold: 0.3 }],
    [37.7462, -119.5335, 2768, { name: 'Half Dome', ring: 50 }],
    [37.7425, -119.5170, 3080, { name: 'outro' }],
  ],
};
