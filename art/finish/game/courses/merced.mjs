/**
 * Down the Merced, Yosemite: the river itself, for everything that does not climb walls. From the high valley behind
 * Half Dome over the lips of Nevada and Vernal Fall, round the foot of Glacier Point, through the meadows between
 * Sentinel and El Capitan, and out past Bridalveil at Tunnel View, with the evening ahead. It only ever goes down: a
 * glider flies it too.
 */
export default {
  id: 'merced',
  place: 'yosemite',
  name: 'Down the Merced',
  origin: [37.73, -119.6],
  beat: 3.2,
  radius: 62,
  pacer: 'airliner', // whose pace the rings are set to
  lay: { smooth: 1000, smoothY: 900 },
  view: { lat: 37.7440, lon: -119.5600, y: 1900, tall: 1300 },
  clear: { ground: 66, roof: 66 },
  pack: 'yosemite-v1',
  slow: { from: 'Nevada Fall', to: 'El Capitan' }, // the glider and the light aircraft

  // Water: it only wants to go down, and takes its time.
  tune: [
    [50, 62, 66, 69], [43, 62, 67, 71], [42, 61, 66, 69], [40, 59, 64, 67], [45, 61, 64, 69], [47, 62, 66, 71], [43, 62, 67, 74], [45, 64, 69, 73], [50, 62, 69, 74],
    [43, 62, 67, 71], [42, 62, 66, 69], [40, 59, 64, 71], [45, 61, 64, 69], [43, 59, 62, 67], [50, 62, 66, 69], [47, 62, 66, 74], [43, 62, 67, 74], [45, 64, 69, 76],
    [42, 66, 69, 73], [47, 66, 71, 74], [40, 64, 67, 71], [45, 61, 64, 73], [43, 62, 67, 71], [42, 61, 66, 69], [40, 59, 64, 67], [45, 61, 64, 73], [50, 62, 69, 74],
  ],

  knots: [
    [37.7345, -119.4900, 2140, { name: 'run-up' }],
    [37.7305, -119.5120, 2060, { name: 'Little Yosemite', ring: 70, hold: 0.4 }],
    [37.7250, -119.5330, 1945, { name: 'Nevada Fall', ring: 62 }],
    [37.7270, -119.5440, 1830, { name: 'Vernal Fall', hold: 0.4 }],
    [37.7284, -119.5540, 1720, { name: 'the gorge', hold: 0.3 }],
    [37.7345, -119.5635, 1600, { name: 'Happy Isles', hold: 0.2 }],
    [37.7415, -119.5755, 1455, { name: 'Glacier Point', hold: 0.2 }],
    [37.7432, -119.5900, 1345, { name: 'Yosemite Village', ring: 60, hold: 0.4 }],
    [37.7385, -119.6035, 1302, { name: 'Sentinel', hold: 0.2 }],
    [37.7300, -119.6150, 1300, { name: 'Three Brothers', hold: 0.2 }],
    [37.7240, -119.6290, 1300, { name: 'El Capitan', ring: 60, hold: 0.4 }],
    [37.7215, -119.6450, 1310, { name: 'Bridalveil', hold: 0.4 }],
    [37.7190, -119.6620, 1320, { name: 'the gate', hold: 0.2 }],
    [37.7178, -119.6790, 1345, { name: 'Tunnel View', ring: 65 }],
    [37.7175, -119.6980, 1380, { name: 'outro' }],
  ],
};
