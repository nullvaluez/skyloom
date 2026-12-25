/**
 * Up to Corcovado, Rio de Janeiro. Down the runway of Santos Dumont and along Flamengo, the Sugarloaf growing ahead; then
 * not round it but between it and Urca hill, fifty metres over the trees and as much under the cable car. Four
 * kilometres of Copacabana with the wingtip in the surf, round Arpoador, Ipanema, the lagoon. There the wall of Corcovado
 * stands in the way: seven hundred metres up it, and at the top one looks the Christ in the face. The last ring hangs over
 * Botafogo with the Sugarloaf in it.
 *
 * knots: see manhattan.mjs.
 */
export default {
  id: 'rio',
  place: 'rio',
  name: 'Up to Corcovado',
  origin: [-22.95, -43.19],
  beat: 2.35,
  lay: { smooth: 620, smoothY: 330 },
  clear: { ground: 28, roof: 28 },
  view: { lat: -22.95192, lon: -43.21049, y: 640, tall: 420 },
  slow: { from: 'the gap', to: 'Arpoador' },
  // Copacabana is a bossa nova: four, three, two, five, home. Up the wall every ring stands higher, and the top is the highest D.
  tune: [
    [50, 62, 66, 69], [47, 62, 66, 69], [43, 62, 67, 71], [45, 62, 64, 69], [50, 62, 66, 74], // Santos Dumont, Flamengo
    [40, 62, 67, 71], [42, 61, 66, 73], [43, 66, 71, 78], [45, 64, 69, 76], [47, 62, 66, 74], [42, 61, 64, 69], // the gap, Leme
    [43, 62, 66, 71], [42, 61, 64, 69], [40, 62, 66, 71], [45, 61, 67, 71], [50, 61, 66, 76], // Copacabana
    [47, 62, 69, 74], [40, 64, 67, 74], [43, 62, 67, 74], [45, 64, 69, 76], [42, 66, 69, 73], // Arpoador, Ipanema, Leblon
    [47, 62, 66, 74], [43, 62, 67, 71], [40, 67, 71, 76], [45, 69, 73, 81], [50, 69, 74, 86], // the lagoon, the wall, Christ
    [47, 71, 74, 83], [43, 67, 71, 79], [45, 69, 73, 81], [50, 69, 74, 86], // and down to the Sugarloaf
  ],

  knots: [
    // Level down the runway, the Sugarloaf ahead on the left.
    [-22.8920, -43.1648, 200, { name: 'run-up', straight: true }],
    [-22.9020, -43.1654, 125, { name: 'Santos Dumont', ring: 60, straight: true }],
    [-22.9165, -43.1662, 62, { name: 'the runway', straight: true }],
    [-22.9250, -43.1667, 55, { name: 'Flamengo', hold: 0.6, ring: 45 }],
    [-22.9370, -43.1669, 100, { name: 'Morro da Viuva', hold: 0.05 }],
    // Through between the rocks with a ruler, under the cable.
    [-22.9440, -43.1636, 158, { name: 'Urca', hold: 0.6, straight: true }],
    [-22.9503, -43.1606, 182, { name: 'the gap', ring: 45, straight: true }],
    [-22.9565, -43.1576, 135, { name: 'Praia Vermelha', hold: 0.4 }],
    [-22.9680, -43.1585, 48, { name: 'Leme', hold: 0.1 }],
    [-22.9702, -43.1735, 38, { name: 'Copacabana', hold: 0.3 }],
    [-22.9742, -43.1822, 38, { name: 'the surf', hold: 0.3 }],
    [-22.9800, -43.1855, 40, { name: 'Posto 6', hold: 0.2 }],
    [-22.9880, -43.1866, 50, { name: 'the fort', hold: 0.1 }],
    [-22.9928, -43.1950, 44, { name: 'Arpoador', hold: 0.2, ring: 40 }],
    [-22.9903, -43.2065, 46, { name: 'Ipanema', hold: 0.2 }],
    [-22.9848, -43.2155, 92, { name: 'Leblon', hold: 0.1 }],
    [-22.9735, -43.2150, 48, { name: 'the lagoon', hold: 0.2 }],
    [-22.9630, -43.2115, 170, { name: 'the wall', hold: 0.1 }],
    [-22.95185, -43.2091, 742, { name: 'Christ', ring: 45 }],
    [-22.9440, -43.2030, 700, { name: 'over the top', hold: 0.1 }],
    [-22.9395, -43.1920, 560, { name: 'Laranjeiras', hold: 0.1 }],
    [-22.9415, -43.1780, 420, { name: 'Botafogo', ring: 60 }],
    [-22.9450, -43.1620, 360, { name: 'outro' }],
  ],
};
