/**
 * Rainbow to Skytree, Tokyo. Up the harbour channel and under the Rainbow Bridge, a hard left over the piers and between
 * the red tower and the glass one next to it; down over the ministries to the moat, along the glass wall of Marunouchi
 * with the palace woods on the left hand, and from Kanda on the Skytree stands straight ahead: low over the roofs to the
 * Sumida, and up along it, six hundred metres, over the top and round into the evening.
 *
 * knots: see manhattan.mjs. The deck of the bridge leaves 52 m over the water.
 */
export default {
  id: 'tokyo',
  place: 'tokyo',
  survey: 'tokyo-net',
  name: 'Rainbow to Skytree',
  origin: [35.67, 139.77],
  beat: 2.35,
  lay: { smooth: 620, smoothY: 400 },
  clear: { ground: 36, roof: 32 },
  view: { lat: 35.710046, lon: 139.810713, y: 330, tall: 620 },
  slow: { from: 'the red tower', to: 'the river', glider: { from: 'the red tower', to: 'the moat' } },
  // Four, five, three, six: the progression half of Japan sings along to, a step higher each time it comes round.
  tune: [
    [43, 62, 66, 71], [45, 64, 69, 73], [42, 61, 66, 69], [47, 62, 66, 74], [43, 62, 67, 74], [45, 64, 69, 76], // the channel, the bridge
    [42, 66, 69, 73], [47, 66, 69, 74], [40, 64, 67, 76], [45, 64, 69, 76], [50, 66, 69, 78], // up to the red tower
    [43, 62, 67, 74], [45, 64, 69, 73], [42, 61, 66, 69], [47, 62, 66, 71], // the moat
    [43, 62, 67, 74], [45, 64, 69, 76], [42, 66, 69, 78], [47, 66, 71, 78], [40, 64, 67, 76], [43, 67, 71, 79], // the ruler, the river
    [45, 69, 73, 81], [42, 69, 73, 78], [47, 71, 74, 83], // the Skytree
    [43, 67, 71, 79], [45, 69, 73, 81], [47, 69, 74, 81], [50, 69, 74, 86],
  ],

  knots: [
    [35.5900, 139.7813, 170, { name: 'run-up', straight: true }],
    [35.6060, 139.7748, 85, { name: 'the channel', ring: 60, straight: true }],
    [35.6230, 139.7680, 44, { name: 'Shinagawa', hold: 0.5, straight: true }],
    [35.6340, 139.7637, 24, { name: 'to the bridge', hold: 0.8, straight: true }],
    [35.63632, 139.76275, 22, { name: 'Rainbow Bridge', ring: [70, 15], straight: true, hold: 1 }],
    [35.6400, 139.7613, 28, { name: 'out', hold: 0.6 }],
    [35.6480, 139.7525, 210, { name: 'Shibaura', hold: 0.05 }],
    [35.6540, 139.7450, 262, { name: 'Mita', hold: 0.1 }],
    [35.6597, 139.7433, 268, { name: 'the red tower', ring: 45, hold: 3 }],
    [35.6690, 139.7430, 265, { name: 'Tameike', hold: 0.1 }],
    [35.6765, 139.7490, 130, { name: 'Sakurada', hold: 0.1 }],
    [35.6800, 139.7560, 75, { name: 'the plaza', hold: 0.3 }],
    [35.6865, 139.7596, 64, { name: 'the moat', ring: 45, hold: 0.8 }],
    [35.6907, 139.7611, 90, { name: 'Hitotsubashi', hold: 0.5 }],
    // From Kanda it stands straight ahead: four kilometres with a ruler, down to the river, and up along it.
    [35.6962, 139.7700, 120, { name: 'Kanda', hold: 0.3, straight: true }],
    [35.7000, 139.7802, 85, { name: 'Akihabara', hold: 0.3, straight: true }],
    [35.7056, 139.7952, 62, { name: 'the river', ring: 45, hold: 0.6, straight: true }],
    [35.7086, 139.8032, 170, { name: 'Narihira', hold: 0.2, holdY: 0.1 }],
    [35.7114, 139.8106, 440, { name: 'the Skytree', ring: 45, hold: 2, holdY: 1 }],
    [35.7156, 139.8185, 670, { name: 'the top', hold: 0.1 }],
    [35.7235, 139.8190, 730, { name: 'Tachibana', hold: 0.05 }],
    [35.7270, 139.8095, 700, { name: 'Hikifune', hold: 0.05 }],
    [35.7235, 139.7980, 660, { name: 'the evening', ring: 60, hold: 0.3 }],
    [35.7170, 139.7850, 660, { name: 'outro' }],
  ],
};
