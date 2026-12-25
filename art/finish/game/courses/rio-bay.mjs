/**
 * Round the Sugarloaf, Rio de Janeiro, for aircraft that need room: out of the bay past the rock, one long bend round
 * Copacabana and Ipanema, then inland and up over the lagoon until the Christ stands beside the wing, and back over the
 * city towards the bay.
 *
 * knots: see manhattan.mjs.
 */
export default {
  id: 'rio-bay',
  place: 'rio',
  name: 'Round the Sugarloaf',
  origin: [-22.96, -43.19],
  beat: 4.1,
  radius: 75,
  pacer: 'flying-wing',
  lay: { smooth: 1500, smoothY: 700 },
  clear: { ground: 60, roof: 60 },
  tune: [
    [50, 62, 66, 74], [49, 64, 69, 73], [47, 62, 66, 74], [42, 61, 66, 69], [43, 62, 67, 71], [50, 66, 69, 78], // the bay, the Sugarloaf
    [40, 64, 67, 71], [45, 64, 69, 73], [42, 61, 66, 73], [47, 62, 66, 71], [43, 62, 67, 74], [50, 62, 69, 74], // Leme, Copacabana
    [40, 62, 67, 71], [45, 61, 64, 69], [50, 62, 66, 69], [47, 62, 66, 74], [43, 67, 71, 74], [45, 64, 69, 76], // Arpoador, Ipanema, up
    [47, 66, 71, 78], [42, 69, 73, 78], [43, 67, 71, 79], [45, 69, 73, 81], [47, 69, 74, 83], [50, 69, 74, 86], // the lagoon, Christ
    [45, 69, 73, 81], [43, 67, 71, 79], [40, 67, 71, 76], [45, 64, 69, 73], [50, 66, 69, 74],
  ],
  view: { lat: -22.95192, lon: -43.21049, y: 640, tall: 420 },

  knots: [
    [-22.8960, -43.1405, 260, { name: 'run-up' }],
    [-22.9110, -43.1420, 200, { name: 'the bay', hold: 0.4, ring: 90 }],
    [-22.9300, -43.1445, 150, { name: 'Santa Cruz', hold: 0.2 }],
    [-22.9490, -43.1478, 135, { name: 'the Sugarloaf', hold: 0.5, ring: 75 }],
    [-22.9680, -43.1560, 115, { name: 'Leme', hold: 0.1 }],
    [-22.9815, -43.1755, 105, { name: 'Copacabana', hold: 0.2 }],
    [-22.9945, -43.1945, 110, { name: 'Arpoador', hold: 0.2, ring: 75 }],
    [-22.9985, -43.2130, 190, { name: 'Ipanema', hold: 0.1 }],
    [-22.9880, -43.2275, 360, { name: 'Leblon', hold: 0.1 }],
    [-22.9730, -43.2255, 540, { name: 'the lagoon', hold: 0.1 }],
    [-22.9528, -43.2080, 770, { name: 'Christ', ring: 70 }],
    [-22.9395, -43.1920, 720, { name: 'Laranjeiras', hold: 0.05 }],
    [-22.9370, -43.1690, 580, { name: 'Flamengo', ring: 90 }],
    [-22.9390, -43.1430, 500, { name: 'outro' }],
  ],
};
