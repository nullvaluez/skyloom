/**
 * The Remarkables, Queenstown's 05. Low over Lake Wakatipu, across the end of the peninsula and up the narrow arm of
 * the lake, the town on the left; and behind the runway stand the Remarkables, two thousand metres straight up.
 */
export default {
  id: 'queenstown', place: 'queenstown', survey: 'queenstown-net', name: 'The Remarkables', runway: 'NZQN:05-23', end: 'a',
  final: 1400, clear: 75, lay: { smooth: 800, smoothY: 650 },
  view: { lat: -45.0560, lon: 168.8080, y: 1300, tall: 1700 },
  knots: [
    [6800, 2900, 420, { name: 'the lake', hold: 0.5 }],
    [4700, 1600, 272, { name: 'the point', ring: 45, hold: 0.4 }],
    [2460, 304, 148, { name: 'Frankton Arm', ring: 40, hold: 0.5 }],
  ],
};
