/**
 * Between the walls, Innsbruck's 08. West along the terraces south of the town, the runway on the right hand and the
 * mountain behind it; where the valley is widest the whole way back in one turn, two kilometres across, with the
 * Nordkette filling the windscreen halfway round.
 */
export default {
  id: 'innsbruck', place: 'swiss-alps', survey: 'innsbruck-net', name: 'Between the walls', runway: 'LOWI:08-26', end: 'a',
  final: 2700, clear: 75, lay: { smooth: 600, smoothY: 700 },
  view: { lat: 47.3060, lon: 11.3790, y: 1500, tall: 1700 },
  knots: [
    [-1500, 2080, 430, { name: 'the terraces', hold: 0.5 }],
    [700, 2030, 405, { name: 'Goetzens', ring: 45, hold: 0.4 }],
    [2700, 2000, 372, { name: 'Axams', hold: 0.5 }],
    [3407, 1707, 322, { name: 'turn', hold: 0.6 }],
    [3700, 1000, 268, { name: 'the wall', ring: 42, hold: 0.6 }],
    [3407, 293, 212, { name: 'round', hold: 0.6 }],
  ],
};
