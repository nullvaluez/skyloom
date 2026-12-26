/**
 * ATLAS, ruins (team PLACES): how what is left of the old builders looks in each part of the world
 * (homes/ruins/forms.js, a function each), and the great fields of ruins the map does not mark as such.
 *
 *   manner   talud (Mexico), maya, inca, adobe, pueblo, egypt, nubia, classical, khmer, siam, candi, cham, mandapa, lanka, castle, walls
 *   stone    its colour where the photograph is silent; both are mixed
 *   high     how much taller than usual its walls still stand
 *   lit      the evening's floodlight at its foot, 0 to 1
 *   gone     faiths whose houses among ruins are ruins themselves: nobody has prayed there since they were left
 *   homes    of one great field: where people live in it, a monastery: latitude, longitude, metres round it
 */
export const RUINS = {
  world: { manner: 'walls', stone: '#a08f76', high: 1, lit: 0 },
  northAmerica: { stone: '#97836d', high: 1.5 }, southwest: { manner: 'pueblo', stone: '#b08c66' },
  latam: { manner: 'walls', stone: '#a08a70' }, mexico: { manner: 'talud', stone: '#8c7a63' }, mexicoNorth: { manner: 'adobe', stone: '#a98a66' }, yucatan: { manner: 'maya', stone: '#b3aa98' }, centralAmerica: { manner: 'maya', stone: '#a7a08c' },
  andes: { manner: 'inca', stone: '#a29d92' }, peruCoast: { manner: 'adobe', stone: '#b59a73' }, atacama: { manner: 'adobe', stone: '#ad8a66' }, brazilSouth: { stone: '#8f5a45', high: 1.8 }, chaco: { stone: '#95604a', high: 1.8 },
  europe: { manner: 'castle', stone: '#918979' }, britain: { stone: '#857f73' }, scotland: { stone: '#7a7670' }, ireland: { stone: '#84827a' }, nordic: { stone: '#837f79' }, mediterranean: { manner: 'classical', stone: '#b7a486' }, aquitaine: { manner: 'castle' }, castile: { manner: 'castle', stone: '#a98f6c' }, greenSpain: { manner: 'castle' }, portugal: { manner: 'castle', stone: '#a2937c' }, dalmatia: { stone: '#b9b0a0' }, bulgaria: { manner: 'classical' },
  greece: { stone: '#c2b59b' }, italySouth: { stone: '#b39d7b' }, sicily: { stone: '#c2a271' }, rome: { stone: '#a77c60', lit: 0.3 },
  nearEast: { manner: 'classical', stone: '#c0a987' }, anatolia: { stone: '#a99b86' }, caucasus: { manner: 'castle', stone: '#93806c' }, mesopotamia: { manner: 'adobe', stone: '#b89a70' }, iran: { manner: 'adobe', stone: '#b79a73' }, arabia: { manner: 'adobe', stone: '#b08a5e' }, gulfStates: { manner: 'adobe' }, oman: { manner: 'adobe', stone: '#a98a68' }, yemen: { manner: 'adobe', stone: '#8f6f52' },
  northAfrica: { manner: 'classical', stone: '#c3aa80' }, sahara: { manner: 'adobe', stone: '#b28a5c' }, egypt: { manner: 'egypt', stone: '#bfa57c' }, SDN: { manner: 'nubia', stone: '#8f6448' },
  africa: { stone: '#9a7b5d' }, sahel: { manner: 'adobe', stone: '#ad8258' }, ethiopia: { stone: '#7d6a58' }, eastAfrica: { stone: '#a89c88', high: 1.6 }, southernAfrica: { stone: '#8c8478', high: 2.4 },
  centralAsia: { manner: 'adobe', stone: '#b59b74' }, southAsia: { manner: 'mandapa', stone: '#a08a72' }, pakistan: { manner: 'walls', stone: '#a4694a' }, bengal: { manner: 'walls', stone: '#99583f' }, northIndia: { stone: '#ab8661' }, sriLanka: { manner: 'lanka', stone: '#8c857b' }, himalaya: { manner: 'castle' },
  tropicalAsia: { manner: 'siam', stone: '#8d5b43' }, cambodia: { manner: 'khmer', stone: '#7d7a6c', gone: 'hindu' }, laos: { manner: 'khmer', stone: '#7f7768', gone: 'hindu' }, java: { manner: 'candi', stone: '#6e6c69', gone: 'hindu buddhist' }, sumatra: { manner: 'siam', gone: 'hindu buddhist' }, bali: { manner: 'candi', gone: '' }, vietnam: { manner: 'cham', stone: '#93523a', gone: 'hindu' },
  eastAsia: { manner: 'adobe', stone: '#a88f6d' }, oceania: { stone: '#8f7c69', high: 1.4 },
};

/** Fields the map draws as plain buildings, or whose stone is not that of the country: latitude, longitude, metres round it, facts. */
export const GREAT_RUINS = [
  [13.4125, 103.8668, 900, { homes: [[13.41421, 103.86394, 142], [13.41027, 103.86588, 108]] }], [-7.6079, 110.2038, 210, { stone: '#72706c' }], [41.7545, 12.291, 900, { stone: '#a3704f' }], [32.6385, 14.292, 900, { stone: '#cdb88f' }], [30.3289, 35.4444, 1000, { stone: '#b87a5e' }],
  [34.5508, 38.269, 900, { stone: '#d0b688' }], [34.0066, 36.204, 210, { stone: '#c9ad7e', lit: 0.3 }], [35.298, 25.1631, 140, { stone: '#c3a184' }], [24.0251, 32.8843, 210, { stone: '#bda27a', lit: 0.35 }], [35.588, 42.718, 900, { manner: 'classical' }],
  [32.5362, 44.421, 700, {}], [37.9715, 23.7262, 165, { stone: '#d2c4a7', lit: 0.5 }], [37.9703, 23.7278, 75, { stone: '#c9bda4', lit: 0.2 }], [37.9708, 23.7245, 70, { stone: '#bfa985', lit: 0.4 }], [20.6835, -88.569, 650, {}], [17.017, 99.7036, 650, {}],
  [25.7188, 32.6575, 420, { lit: 0.35 }], [25.6996, 32.6391, 170, { lit: 0.45 }], [29.9355, 52.891, 320, { manner: 'classical', stone: '#a99a84' }], [40.7503, 14.487, 700, { stone: '#a58d74' }], [7.948, 81.001, 700, {}], [-7.752, 110.4915, 260, { stone: '#6f6e6b', lit: 0.2 }], [27.3243, 68.1357, 500, {}],
];
