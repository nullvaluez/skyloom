/**
 * Through the Heads, Sydney, for aircraft that need room: in from the ocean between the two headlands, down the middle of
 * the harbour, over the bridge with the sails under the left wing, once round the city over Glebe and Moore Park, and
 * back up the harbour from Bondi with the bridge ahead and the evening behind it.
 *
 * knots: see manhattan.mjs.
 */
export default {
  id: 'sydney-wide',
  place: 'sydney',
  survey: 'sydney-net',
  name: 'Through the Heads',
  origin: [-33.86, 151.24],
  beat: 4.1,
  radius: 75,
  pacer: 'flying-wing',
  lay: { smooth: 1500, smoothY: 700 },
  clear: { ground: 60, roof: 70 },
  view: { lat: -33.8545, lon: 151.2130, y: 80, tall: 300 },
  tune: [
    [50, 62, 69, 74], [49, 64, 69, 73], [47, 62, 66, 74], [45, 64, 69, 73], // the ocean, the Heads
    [43, 62, 67, 71], [42, 62, 69, 74], [40, 62, 67, 71], [45, 61, 64, 69], [50, 62, 66, 74], [47, 66, 69, 76], [43, 67, 71, 78], [45, 64, 69, 76], [50, 66, 69, 78], // the harbour, the bridge
    [42, 64, 69, 73], [43, 62, 67, 74], [40, 64, 67, 71], [45, 61, 67, 73], [47, 62, 66, 74], [42, 61, 66, 73], [43, 62, 67, 71], // round the city
    [40, 62, 67, 76], [45, 64, 69, 73], [50, 62, 66, 74], [47, 62, 66, 71], [43, 62, 67, 74], [42, 66, 69, 76], // Moore Park, Bondi
    [40, 67, 71, 79], [47, 66, 71, 78], [45, 69, 73, 78], [43, 67, 71, 79], [50, 69, 74, 86], // into the evening
  ],

  knots: [
    [-33.8190, 151.3460, 300, { name: 'run-up', straight: true }],
    [-33.8240, 151.3150, 200, { name: 'the ocean', ring: 90, straight: true }],
    [-33.8300, 151.2890, 130, { name: 'the Heads', ring: 75, hold: 0.4 }],
    [-33.8420, 151.2660, 120, { name: 'Middle Harbour', hold: 0.1 }],
    [-33.8545, 151.2440, 130, { name: 'Bradleys Head', hold: 0.1 }],
    [-33.8555, 151.2260, 175, { name: 'the sails', hold: 0.6 }],
    [-33.8522, 151.2100, 235, { name: 'over the bridge', ring: 75, hold: 0.8 }],
    [-33.8515, 151.1880, 320, { name: 'Balmain', hold: 0.05 }],
    [-33.8660, 151.1700, 390, { name: 'Leichhardt', hold: 0.05 }],
    [-33.8860, 151.1810, 430, { name: 'Camperdown', hold: 0.05 }],
    [-33.8935, 151.2110, 430, { name: 'Moore Park', hold: 0.05, ring: 85 }],
    [-33.8900, 151.2420, 390, { name: 'Bondi Junction', hold: 0.05 }],
    [-33.8740, 151.2620, 330, { name: 'Rose Bay', hold: 0.05 }],
    [-33.8570, 151.2560, 270, { name: 'Shark Island', hold: 0.05 }],
    [-33.8535, 151.2380, 235, { name: 'the evening', ring: 85, hold: 0.2 }],
    [-33.8528, 151.2190, 250, { name: 'outro' }],
  ],
};
