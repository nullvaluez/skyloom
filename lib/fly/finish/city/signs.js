/**
 * Signs and screens: where they stand thick, and how their sheets are cut. Pure data for the
 * worker that hangs them (worker/signs.js), the material that lights them and library.js,
 * which fetches the sheets near such a place. Artwork: art/finish/city/signs.mjs.
 */

/** What a sign shows, byte 0 of aBuildingStyle: its first layer in the pack, cells across and up, how many pictures. */
export const SHEETS = [
  [0, 2, 4, 16], // WIDE    twice as wide as high
  [2, 4, 2, 16], // TALL    twice as high as wide
  [4, 8, 4, 32], // BLADE   one panel a tenant
  [5, 2, 8, 16], // BOARD   four times as wide as high
  [6, 8, 4, 32], // NEON
  [7, 4, 4, 16], // MURAL   painted on the wall, square, clear where the wall shows
];
export const [WIDE, TALL, BLADE, BOARD, NEON, MURAL, STEEL] = [0, 1, 2, 3, 4, 5, 6]; // STEEL: frames, legs, backs
/** Walls of light, from 7 on: they show a channel of the texture that show.js draws. That texture's size; its rows: channels across, width and height of one, where the first stands (shares), how many. */
export const SHOW = [4096, 2048];
export const SHOW_ROWS = [[8, 0.125, 0.125, 0, 24], [16, 0.0625, 0.25, 0.375, 16], [1, 1, 0.125, 0.625, 2], [1, 1, 0.03125, 0.875, 4]];
export const [LED_WIDE, LED_TALL, LED_LONG, LED_LETTERS] = [7, 8, 9, 10]; // twice as wide as high, twice as high as wide, a band 16 times as long, running letters 64 times as long; the last two go round without a seam

/**
 * The streets known for their signs: middle, metres, and the habit of the place.
 *   screens  whole fronts of moving pictures, one over the other
 *   blades   an upright sign on every house, a board a floor, a picture here and there
 *   neon     tubes far out over the street
 *   mixed    some of each
 */
export const PLACES = [
  [40.7580, -73.9855, 330, 'screens'], [40.7615, -73.9832, 150, 'screens'], // Times Square and up Broadway
  [35.6595, 139.7006, 320, 'mixed'], [35.6948, 139.7025, 380, 'blades'], [35.6918, 139.7012, 260, 'mixed'], [35.6990, 139.7712, 400, 'mixed'], [35.6716, 139.7650, 480, 'mixed'], [35.7300, 139.7130, 360, 'blades'], [35.6665, 139.7575, 260, 'blades'], [35.7085, 139.7745, 320, 'blades'], // Shibuya, Kabukicho, Shinjuku, Akihabara, Ginza, Ikebukuro, Shimbashi, Ueno
  [34.6687, 135.5013, 420, 'blades'], [34.7030, 135.5005, 360, 'blades'], [35.1700, 136.9040, 340, 'blades'], [43.0555, 141.3535, 380, 'blades'], [33.5895, 130.4030, 360, 'blades'], // Dotonbori, Umeda, Nagoya, Susukino, Nakasu
  [22.3190, 114.1698, 780, 'neon'], [22.3000, 114.1720, 620, 'neon'], [22.2800, 114.1840, 420, 'mixed'], [22.2775, 114.1745, 480, 'neon'], // Mong Kok, Tsim Sha Tsui, Causeway Bay, Wan Chai
  [37.5636, 126.9850, 380, 'blades'], [37.4985, 127.0277, 460, 'mixed'], [37.5560, 126.9236, 420, 'blades'], [25.0424, 121.5078, 380, 'blades'], [31.2350, 121.4750, 620, 'mixed'], [30.6570, 104.0800, 420, 'mixed'], [29.5570, 106.5770, 420, 'mixed'], [13.7460, 100.5345, 420, 'mixed'], // Myeongdong, Gangnam, Hongdae, Ximending, Nanjing Road, Chengdu, Chongqing, Bangkok
  [51.5101, -0.1342, 95, 'screens'], [36.1147, -115.1728, 1500, 'mixed'], [36.1705, -115.1435, 330, 'screens'], [43.6561, -79.3802, 170, 'screens'], // Piccadilly, the Strip, Fremont Street, Dundas Square
];
/**
 * Squares made of light (worker/light-walls.js): the lines on which people walk there. Every front that looks
 * onto one within `wide` metres is a wall of screens. tower: [lat, lon, metres], the house with the running letters.
 */
export const SQUARES = [
  { wide: 34, lines: [[[40.75600, -73.98652], [40.75675, -73.98631], [40.75717, -73.98610], [40.75765, -73.98582], [40.75846, -73.98546], [40.75948, -73.98506], [40.75993, -73.98487]], [[40.75600, -73.98706], [40.75678, -73.98649], [40.75728, -73.98610], [40.75780, -73.98570], [40.75852, -73.98515], [40.75950, -73.98440], [40.75985, -73.98412]]], tower: [40.75618, -73.98658, 34] }, // Broadway and Seventh Avenue, 42nd to 48th Street
  { wide: 30, letters: 3, lines: [[[35.65970, 139.70035], [35.65925, 139.70115]], [[35.65950, 139.70058], [35.65957, 139.69978], [35.65950, 139.69936], [35.65935, 139.69890], [35.65900, 139.69775]], [[35.65950, 139.69936], [35.65966, 139.69909], [35.66023, 139.69775]], [[35.65966, 139.70035], [35.65977, 139.70010], [35.66008, 139.69975]], [[35.65950, 139.70058], [35.65990, 139.70069], [35.66037, 139.70083], [35.66112, 139.70083]]] }, // Shibuya: the crossing, Dogenzaka, Bunkamura-dori, Center-gai, Jingu-dori
  { wide: 22, lines: [[[51.51000, -0.13480], [51.51015, -0.13400]]] }, // Piccadilly Circus
  { wide: 26, lines: [[[43.65600, -79.38080], [43.65640, -79.38020]]] }, // Dundas Square
];
/** Upright signs on shopping streets outside those places: share of the fronts. */
export const STREETS = { japan: 0.20, hongkong: 0.24, 'east-asia': 0.20 };
/** Painted advertisements on tall bare walls: share of them. */
export const PAINTS = { manhattan: 0.34, brooklyn: 0.40, temperate: 0.22, southwest: 0.2, pacific: 0.26, sanfrancisco: 0.26, oceania: 0.2, london: 0.12, europe: 0.2, parisSuburb: 0.14, paris: 0.05, latam: 0.26 };

const metres = (lat, lon, a, b) => Math.hypot((a - lat) * 111320, (b - lon) * 111320 * Math.cos((lat * Math.PI) / 180));
/** Are the sheets worth fetching here? */
export const signsNear = (lat, lon, region) => region in STREETS || PLACES.some(([a, b]) => metres(lat, lon, a, b) < 30000);
/** The places that reach into a circle round (lat, lon): [{ lat, lon, r, habit }]. */
export const placesAt = (lat, lon, radius) => PLACES.filter(([a, b, r]) => metres(lat, lon, a, b) < radius + r).map(([a, b, r, habit]) => ({ lat: a, lon: b, r, habit }));

// Mean colour of every picture, linear, eight bits a channel: the light it throws on the street.
const TONES = [
  '9e4e4d df4023 272013 3e4366 79203a 5f7b70 5e3754 884e3c dda77d 938f97 101841 b85d02 232e20 201d21 aa707d acc3dc',
  'ab3c5d f25221 2c1106 62565b 412f34 572916 e88da0 52164c 2d5b4e 1e1810 75a3e4 d14044 ba5308 2e1858 102113 564938',
  'f9eaea dddff2 c2c2c3 2e3db1 e95e85 59180e dd8f03 ce2802 265d7b b81e1e 271a03 d3c5aa 081826 527e5e 695aa1 739f0e eecaca cfd3ee c1c1c1 303eb2 e43e6d 78331a c98203 e72d02 144f70 ba2323 362403 c3b59c 13445b 225830 372681 78a60f',
  'c84e4e 414339 db6c03 4e371b a7a2b6 396a46 b07203 4f4091 d24e69 ad8250 a5bdac 754748 efbfc9 a72002 0d2a3c 02200a',
  '542618 2c4148 2f193d 1c682a 371a3f 253940 422112 4e2315 4a2215 2e454c 2a142f 164b20 241531 253941 5f361a 421e12',
].map((row) => row.split(' ').map((hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)));
export const toneOf = (sheet, pick) => TONES[sheet][pick % TONES[sheet].length];
/** What a channel of the show gives on average over its scenes: near white, a little its own. */
const SHOW_TONES = { [LED_WIDE]: [0.42, 0.34, 0.46], [LED_TALL]: [0.46, 0.32, 0.42], [LED_LONG]: [0.36, 0.30, 0.50], [LED_LETTERS]: [0.40, 0.16, 0.05] };
export const toneOfShow = (sheet, pick) => { const c = SHOW_TONES[sheet], t = pick * 2.4; return [c[0] * (1 + 0.5 * Math.cos(t)), c[1] * (1 + 0.4 * Math.cos(t + 2.1)), c[2] * (1 + 0.5 * Math.cos(t + 4.2))]; };
