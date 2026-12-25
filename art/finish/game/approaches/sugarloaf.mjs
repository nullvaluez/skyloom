/**
 * Past the Sugarloaf, Santos Dumont's 02 right. In over the surf of Copacabana, the rock standing twice as high as the
 * wing beside it, then left into the bay and right again onto 1,300 metres of runway with water at both ends.
 */
export default {
  id: 'sugarloaf', place: 'rio', survey: 'rio-net', name: 'Past the Sugarloaf', runway: 'SBRJ:02R-20L', end: 'a',
  final: 1250, clear: 70, lay: { smooth: 700, smoothY: 600 },
  view: { lat: -22.94885, lon: -43.15665, y: 200, tall: 420 },
  knots: [
    [6900, 1450, 400, { name: 'off Copacabana', hold: 0.5 }],
    [5200, 1220, 312, { name: 'the mouth of the bay', ring: 45, hold: 0.4 }],
    [3646, 900, 224, { name: 'the rock', ring: 42, hold: 0.7 }],
    [2022, 214, 134, { name: 'Botafogo', hold: 0.4 }],
  ],
};
