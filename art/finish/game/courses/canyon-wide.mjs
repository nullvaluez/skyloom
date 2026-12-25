/**
 * Below the Rim, Grand Canyon, for aircraft that need room: over the edge of the South Rim and down into the great
 * canyon, three hundred metres over the Tonto shelf with the black gorge under the belly and the temples beside the
 * wings, west into the light.
 *
 * knots: see manhattan.mjs.
 */
export default {
  id: 'canyon-wide',
  place: 'grand-canyon',
  name: 'Below the Rim',
  origin: [36.08, -112.14],
  beat: 4.1,
  radius: 75,
  pacer: 'flying-wing',
  lay: { smooth: 1350, smoothY: 900 },
  clear: { ground: 90, roof: 90 },
  view: { lat: 36.1186, lon: -112.0606, y: 1800, tall: 1200 },

  knots: [
    [36.0170, -112.0740, 2460, { name: 'run-up' }],
    [36.0310, -112.0705, 2400, { name: 'the pines', ring: 85, hold: 0.5 }],
    [36.0495, -112.0670, 2330, { name: 'the edge', ring: 80 }],
    [36.0700, -112.0680, 1880, { name: 'the drop', hold: 0.1 }],
    [36.0885, -112.0790, 1480, { name: 'the gorge below', hold: 0.2 }],
    [36.1015, -112.0960, 1330, { name: 'Phantom Ranch', hold: 0.25, ring: 75 }],
    [36.0955, -112.1200, 1300, { name: 'Horn Creek', hold: 0.5 }],
    [36.1068, -112.1475, 1310, { name: 'the bend', hold: 0.5 }],
    [36.0975, -112.1740, 1320, { name: 'Granite Rapid', hold: 0.5, ring: 75 }],
    [36.0975, -112.1960, 1370, { name: 'Hermit Creek', hold: 0.3 }],
    [36.1045, -112.2145, 1470, { name: 'the light', ring: 90 }],
    [36.1170, -112.2430, 1640, { name: 'outro' }],
  ],
};
