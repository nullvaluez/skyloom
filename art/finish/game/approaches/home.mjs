/**
 * Home field, Ohio State University Airport. Off Powell to the south with the lamps of the valley on the left, and round
 * onto 27 left, into the evening. The runway is 1,520 metres: enough, if one does not float.
 */
export default {
  id: 'home', place: 'columbus-practice', survey: 'columbus-practice', name: 'Home field', runway: 'KOSU', end: 'b',
  final: 1500, clear: 85, lay: { smooth: 700, smoothY: 600 },
  view: { lat: 40.0721, lon: -83.0692, y: 284, tall: 70 }, // the hangars on the south side
  knots: [
    [1500, 6300, 420, { name: 'Powell', hold: 0.5 }],
    [2450, 4300, 330, { name: 'the Outerbelt', ring: 42, hold: 0.4 }],
    [2700, 2900, 262, { name: 'Linworth', hold: 0.3 }],
    [2700, 1200, 192, { name: 'base', ring: 38, hold: 0.5 }],
    [2349, 351, 143, { name: 'round', hold: 0.5 }],
  ],
};
