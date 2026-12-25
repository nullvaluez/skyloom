/**
 * Over the Bay, Tokyo, for aircraft that need room: in from the bay over the Rainbow Bridge, past the red tower, a long
 * bend round the palace over Shinjuku Gyoen and Ueno, past the Skytree at the height of its upper deck, and out over the
 * bay again into the evening.
 *
 * knots: see manhattan.mjs.
 */
export default {
  id: 'tokyo-wide',
  place: 'tokyo',
  survey: 'tokyo-net',
  name: 'Over the Bay',
  origin: [35.67, 139.77],
  beat: 4.1,
  radius: 75,
  pacer: 'flying-wing',
  lay: { smooth: 1500, smoothY: 700 },
  clear: { ground: 90, roof: 70 },
  view: { lat: 35.710046, lon: 139.810713, y: 330, tall: 700 },
  tune: [
    [43, 62, 66, 74], [45, 64, 69, 73], [42, 61, 66, 69], [47, 62, 66, 74], [43, 62, 67, 71], [45, 64, 69, 76], [42, 66, 69, 73], [47, 66, 71, 74], // the bay, the bridge
    [40, 64, 67, 71], [45, 64, 69, 73], [50, 66, 69, 74], [47, 62, 66, 74], [43, 62, 67, 74], [45, 64, 69, 73], [42, 61, 66, 73], [47, 62, 66, 71], // the red tower, Aoyama
    [40, 64, 67, 76], [45, 64, 69, 76], [42, 66, 69, 78], [47, 66, 71, 78], [43, 67, 71, 79], [45, 69, 73, 81], [50, 69, 74, 78], [47, 66, 71, 78], // Ueno, the Skytree
    [43, 62, 67, 74], [45, 64, 69, 73], [42, 61, 66, 69], [47, 62, 66, 71], [40, 64, 67, 76], [43, 67, 71, 79], [45, 69, 73, 78], [50, 69, 74, 86],
  ],

  knots: [
    [35.5840, 139.8080, 330, { name: 'run-up', straight: true }],
    [35.6060, 139.7900, 240, { name: 'the bay', ring: 90, straight: true }],
    [35.6365, 139.7630, 235, { name: 'over the bridge', ring: 75, hold: 0.6 }],
    [35.6540, 139.7380, 430, { name: 'Azabu', hold: 0.05 }],
    [35.6750, 139.7220, 440, { name: 'Aoyama', hold: 0.05 }],
    [35.6980, 139.7280, 440, { name: 'Ichigaya', hold: 0.05 }],
    [35.7110, 139.7530, 440, { name: 'Korakuen', hold: 0.05, ring: 85 }],
    [35.7120, 139.7830, 460, { name: 'Ueno', hold: 0.1 }],
    [35.7030, 139.8080, 470, { name: 'the Skytree', ring: 85, hold: 0.5 }],
    [35.6850, 139.8230, 440, { name: 'Kinshicho', hold: 0.05 }],
    [35.6620, 139.8180, 380, { name: 'Shin-Kiba', hold: 0.05 }],
    [35.6470, 139.8000, 330, { name: 'the evening', ring: 85, hold: 0.2 }],
    [35.6380, 139.7800, 330, { name: 'outro' }],
  ],
};
