/**
 * Under the Arch, Sydney. Down the ocean side of North Head, eighty metres of sandstone on the right hand, round its foot
 * and through the Heads; the harbour a wingspan under the wing; round Bradleys Head, and there it is all at once, the
 * sails on the left and the bridge ahead, and one goes under the deck. Round Goat Island and up Darling Harbour to the shoulder of the skyline,
 * past Sydney Tower at the height of its gold turret, down over the gardens, once round the harbour, and home over the
 * top of the arch into the evening.
 *
 * knots: see manhattan.mjs. The deck leaves 49 m over the water, the arch stands 134 m high.
 */
export default {
  id: 'sydney',
  place: 'sydney',
  survey: 'sydney-net',
  name: 'Under the Arch',
  origin: [-33.85, 151.24],
  beat: 2.35,
  lay: { smooth: 620, smoothY: 360 },
  clear: { ground: 30, roof: 40 },
  view: { lat: -33.8545, lon: 151.2130, y: 80, tall: 260 },
  slow: { from: 'Bradleys Head', to: 'the turret', glider: { from: 'the turret', to: 'Garden Island' } },
  // The swell rocks between home and its shadow; round the headland it lifts, note by note, until the deck goes over on the
  // highest A; the city answers lower, and the arch is the last word.
  tune: [
    [50, 62, 69, 74], [47, 62, 66, 74], [43, 62, 67, 71], [45, 61, 64, 73], [50, 62, 66, 74], // the wall, the Heads
    [43, 62, 66, 71], [42, 61, 64, 69], [40, 62, 67, 71], [45, 61, 64, 73], [47, 62, 66, 74], // down the harbour, Bradleys Head
    [40, 64, 67, 76], [42, 66, 69, 78], [43, 64, 71, 76], [47, 66, 71, 78], [43, 67, 71, 79], [50, 69, 74, 78], [45, 69, 73, 81], // the ruler, the bridge
    [50, 66, 69, 78], [43, 62, 67, 74], [42, 61, 66, 73], [47, 62, 66, 71], [43, 62, 67, 74], [45, 64, 69, 76], [50, 66, 69, 78], // Goat Island, Darling Harbour, the turret
    [40, 64, 67, 76], [43, 62, 67, 74], [47, 62, 66, 71], [42, 61, 66, 69], // the gardens
    [40, 62, 67, 71], [43, 62, 67, 74], [45, 69, 73, 81], [50, 69, 74, 86], // over the arch
  ],

  knots: [
    // South along the wall of North Head, the ocean on the left, and round its foot into the evening.
    [-33.7850, 151.3172, 170, { name: 'run-up', straight: true }],
    [-33.8000, 151.3121, 85, { name: 'off Manly', ring: 60, straight: true }],
    [-33.8090, 151.3088, 50, { name: 'Blue Fish Head', hold: 0.3 }],
    [-33.8175, 151.3052, 44, { name: 'the wall', hold: 0.4 }],
    [-33.8252, 151.3008, 44, { name: 'North Head', hold: 0.3 }],
    [-33.8305, 151.2895, 44, { name: 'the Heads', ring: 50, hold: 0.1 }],
    [-33.8380, 151.2715, 40, { name: 'Middle Head', hold: 0.1 }],
    [-33.8480, 151.2585, 40, { name: 'Chowder Head', hold: 0.1 }],
    [-33.8563, 151.2480, 40, { name: 'Bradleys Head', ring: 45, hold: 0.3 }],
    // There it is: three kilometres with a ruler, past the fort, the sails, under the deck.
    [-33.8562, 151.2405, 36, { name: 'the harbour', hold: 0.5, straight: true }],
    [-33.8543, 151.2262, 32, { name: 'Fort Denison', straight: true }],
    [-33.8530, 151.2160, 26, { name: 'the sails', straight: true }],
    [-33.85228, 151.21068, 22, { name: 'the bridge', ring: [70, 15], straight: true }],
    [-33.8508, 151.2062, 32, { name: 'out', hold: 0.6 }],
    [-33.8486, 151.1950, 120, { name: 'Goat Island', hold: 0.05 }],
    [-33.8590, 151.1905, 215, { name: 'White Bay', hold: 0.1 }],
    [-33.8690, 151.1975, 310, { name: 'Darling Harbour', hold: 0.1 }],
    [-33.8728, 151.2080, 330, { name: 'the turret', ring: 50, hold: 0.4 }],
    [-33.8690, 151.2180, 205, { name: 'the gardens', hold: 0.1 }],
    [-33.8615, 151.2270, 75, { name: 'Garden Island', hold: 0.05, ring: 45 }],
    [-33.8535, 151.2330, 60, { name: 'Clark Island', hold: 0.1 }],
    [-33.8465, 151.2300, 130, { name: 'Neutral Bay', hold: 0.1 }],
    [-33.8478, 151.2200, 190, { name: 'Kirribilli', hold: 0.1 }],
    [-33.8523, 151.2107, 205, { name: 'over the arch', ring: 55 }],
    [-33.8565, 151.2010, 230, { name: 'outro' }],
  ],
};
