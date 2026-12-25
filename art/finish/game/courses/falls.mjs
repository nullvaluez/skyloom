/**
 * Seventy-two Falls, Lauterbrunnen. In between the walls at Zweilütschinen, low over the meadows and the church, the
 * Staubbach falling three hundred metres beside the right wing. At Stechelberg the valley ends in rock: straight up out of
 * it, two and a half thousand metres, into the sun on the Jungfrau, along her ice at the height of the Joch, and out past
 * the north face of the Eiger over Grindelwald.
 *
 * knots: see manhattan.mjs.
 */
export default {
  id: 'falls',
  place: 'swiss-alps',
  survey: 'alps-net',
  name: 'Seventy-two Falls',
  origin: [46.59, 7.95],
  beat: 2.35,
  radius: 48,
  lay: { smooth: 760, smoothY: 520 },
  clear: { ground: 45, roof: 40 },
  // The gorge is dark and stays low, the valley opens it. Up the wall every ring stands higher, the ice is the top of it.
  tune: [
    [47, 62, 66, 71], [43, 62, 67, 71], [40, 59, 64, 71], [42, 61, 66, 69], [47, 62, 66, 74], // Wilderswil, the gorge
    [43, 62, 67, 74], [45, 61, 64, 73], [42, 61, 66, 73], [47, 62, 66, 74], [50, 66, 69, 78], // the gate, the Staubbach
    [49, 64, 69, 76], [47, 62, 66, 74], [43, 62, 67, 74], [45, 64, 69, 73], [42, 61, 66, 69], // the valley, Stechelberg
    [43, 62, 67, 71], [45, 64, 69, 73], [47, 66, 71, 74], [49, 64, 69, 76], [50, 69, 74, 78], // the wall
    [43, 71, 74, 83], [45, 69, 76, 85], [50, 69, 74, 86], [47, 66, 74, 83], // the Jungfrau, the Joch
    [43, 67, 71, 79], [45, 64, 69, 76], [47, 66, 71, 78], [45, 69, 73, 81], [50, 69, 74, 86], // the north face, Grindelwald
  ],
  view: { lat: 46.5805, lon: 8.0050, y: 3150, tall: 1700 },

  knots: [
    [46.6530, 7.8790, 1060, { name: 'run-up' }],
    [46.6430, 7.8870, 960, { name: 'Wilderswil', ring: 60, hold: 0.3 }],
    [46.6300, 7.9000, 860, { name: 'Zweiluetschinen', hold: 0.1, holdY: 0.3, valley: true }],
    [46.6120, 7.9035, 850, { name: 'the gate', hold: 0.02, holdY: 0.3, valley: true }],
    [46.5945, 7.9075, 880, { name: 'the Staubbach', ring: 45, hold: 0.05, holdY: 0.5, valley: true }],
    [46.5750, 7.9080, 910, { name: 'Truemmelbach', hold: 0.02, holdY: 0.3, valley: true }],
    [46.5580, 7.9030, 975, { name: 'Stechelberg', ring: 45, hold: 0.1, holdY: 0.5 }],
    [46.5480, 7.9060, 1300, { name: 'pull', hold: 0.1 }],
    [46.5470, 7.9250, 2500, { name: 'the wall', hold: 0.1 }],
    [46.5540, 7.9480, 3330, { name: 'the Jungfrau', ring: 50, hold: 0.4 }],
    [46.5610, 7.9700, 3420, { name: 'the Joch', hold: 0.2 }],
    [46.5740, 7.9850, 3260, { name: 'Moench', hold: 0.2 }],
    [46.5885, 8.0010, 2950, { name: 'the north face', ring: 50, hold: 0.5 }],
    [46.6000, 8.0260, 2600, { name: 'Grindelwald', ring: 60 }],
    [46.6110, 8.0560, 2450, { name: 'outro' }],
  ],
};
