import { KIND as K, Score, around } from './score.js';
import { SALT as C } from './shells.js';

/**
 * The other cities whose own show the world looks at on this night: from Auckland to Honolulu there is one almost every hour,
 * so that whoever flies ahead of the clock meets midnight again and again. One way of writing them down, in the city's own
 * places and colours; Sydney and New York have theirs (sydney.js, newyork.js). Pure.
 *
 * rows: barges, roofs or a shore, [[lat, lon], [lat, lon], how many, metres above the ground]; tower: [lat, lon], the heights
 * from which it fires, how far its sides stand from its middle; ground: metres above the sea; sea: height of the water that
 * mirrors it, or null; colours: pairs that lead; big: how large its shells are; sec: how long it lasts.
 */
const { red, white, silver, brocade, gold, blue, green, violet, pink, aqua, lemon, amber } = C;
export const GREAT_CITIES = [
  { id: 'auckland', at: [-36.84846, 174.76219], tower: [[-36.84846, 174.76219], [186, 194, 220, 238], 11], rows: [[[-36.8385, 174.7560], [-36.8372, 174.7760], 5, 2]], ground: 25, sea: 0, colours: [[aqua, white], [green, silver], [violet, white]], big: 1.2, sec: 180 },
  { id: 'melbourne', at: [-37.8183, 144.9620], rows: [[[-37.8260, 144.9500], [-37.8105, 144.9700], 7, 90], [[-37.8212, 144.9580], [-37.8190, 144.9720], 4, 3]], ground: 10, sea: 0, colours: [[red, white], [violet, lemon], [aqua, pink]], big: 1.4, sec: 180 },
  { id: 'brisbane', at: [-27.4745, 153.0225], rows: [[[-27.4705, 153.0205], [-27.4790, 153.0245], 5, 3]], ground: 5, sea: 0, colours: [[amber, violet], [red, white]], big: 1.3, sec: 150 },
  { id: 'singapore', at: [1.2856, 103.8575], rows: [[[1.2872, 103.8560], [1.2835, 103.8592], 5, 2], [[1.2880, 103.8640], [1.2960, 103.8700], 4, 2]], ground: 2, sea: 0, colours: [[red, white], [violet, amber], [green, lemon]], big: 1.3, sec: 200 },
  { id: 'hongkong', at: [22.2885, 114.1700], rows: [[[22.2905, 114.1560], [22.2905, 114.1860], 8, 2]], ground: 2, sea: 0, colours: [[red, amber], [violet, white], [blue, pink]], big: 1.45, sec: 240 },
  { id: 'taipei', at: [25.03396, 121.56447], tower: [[25.03396, 121.56447], [90, 130, 165, 200, 235, 270, 300, 335, 370, 400, 440], 26], rows: [], ground: 12, sea: null, colours: [[white, amber], [red, silver], [blue, white], [violet, pink]], big: 1.1, sec: 200 },
  { id: 'kualalumpur', at: [3.1555, 101.7150], rows: [[[3.1560, 101.7120], [3.1545, 101.7170], 4, 5]], ground: 40, sea: null, colours: [[blue, lemon], [red, white]], big: 1.4, sec: 160 },
  { id: 'bangkok', at: [13.7250, 100.5095], rows: [[[13.7325, 100.5125], [13.7175, 100.5105], 8, 2]], ground: 2, sea: 0, colours: [[red, white], [amber, violet], [green, pink]], big: 1.25, sec: 220 },
  { id: 'manila', at: [14.5360, 120.9760], rows: [[[14.5440, 120.9755], [14.5270, 120.9745], 6, 2]], ground: 2, sea: 0, colours: [[red, lemon], [blue, white], [green, pink]], big: 1.35, sec: 200 },
  { id: 'dubai', at: [25.19720, 55.27438], tower: [[25.19720, 55.27438], [60, 130, 200, 270, 340, 410, 480, 540, 590, 640, 690, 740], 24], rows: [[[25.1957, 55.2722], [25.1945, 55.2765], 4, 2]], ground: 5, sea: null, colours: [[white, amber], [red, green], [violet, silver], [blue, white]], big: 1.3, sec: 220 },
  { id: 'capetown', at: [-33.9000, 18.4190], rows: [[[-33.8985, 18.4125], [-33.8995, 18.4270], 5, 2]], ground: 0, sea: 0, colours: [[blue, white], [amber, red]], big: 1.2, sec: 150 },
  { id: 'paris', at: [48.87379, 2.29504], rows: [[[48.87379, 2.29504], [48.87379, 2.29504], 1, 52], [[48.87290, 2.29640], [48.87470, 2.29370], 4, 3]], ground: 58, sea: null, colours: [[blue, white], [red, white], [violet, amber]], big: 1, sec: 200 },
  { id: 'berlin', at: [52.5160, 13.3730], rows: [[[52.5150, 13.3640], [52.5158, 13.3755], 5, 3]], ground: 35, sea: null, colours: [[red, gold], [green, white], [violet, lemon]], big: 1.1, sec: 180 },
  { id: 'edinburgh', at: [55.9486, -3.1999], rows: [[[55.9489, -3.2020], [55.9484, -3.1975], 5, 8]], ground: 125, sea: null, colours: [[blue, white], [violet, green]], big: 1.1, sec: 180 },
  { id: 'london', at: [51.50330, -0.11970], rows: [[[51.5062, -0.1208], [51.5012, -0.1218], 6, 3], [[51.5046, -0.1197], [51.5021, -0.1197], 5, 70]], ground: 3, sea: 2, colours: [[red, white], [blue, white], [violet, amber], [green, pink]], big: 1.25, sec: 270 },
  { id: 'funchal', at: [32.6440, -16.9080], rows: [[[32.6400, -16.9300], [32.6400, -16.8850], 7, 2], [[32.6560, -16.9280], [32.6590, -16.8900], 8, 180], [[32.6660, -16.9200], [32.6690, -16.9000], 5, 420]], ground: 0, sea: 0, colours: [[red, white], [green, lemon], [violet, silver], [blue, amber]], big: 1.35, sec: 240 },
  { id: 'rio', at: [-22.9740, -43.1780], rows: [[[-22.9655, -43.1680], [-22.9880, -43.1850], 10, 2]], ground: 0, sea: 0, colours: [[white, silver], [green, lemon], [blue, white], [violet, pink]], big: 1.5, sec: 270 },
  { id: 'valparaiso', at: [-33.0250, -71.6000], rows: [[[-33.0270, -71.6350], [-33.0080, -71.5650], 10, 2]], ground: 0, sea: 0, colours: [[red, white], [blue, silver], [green, violet]], big: 1.5, sec: 260 },
  { id: 'miami', at: [25.7750, -80.1830], rows: [[[25.7800, -80.1830], [25.7690, -80.1840], 5, 2]], ground: 0, sea: 0, colours: [[pink, aqua], [amber, violet]], big: 1.45, sec: 170 },
  { id: 'niagara', at: [43.0815, -79.0760], rows: [[[43.0855, -79.0745], [43.0790, -79.0780], 5, 5]], ground: 110, sea: null, colours: [[red, white], [blue, white], [aqua, violet]], big: 1.1, sec: 160 },
  { id: 'neworleans', at: [29.9540, -90.0600], rows: [[[29.9500, -90.0610], [29.9570, -90.0565], 5, 2]], ground: 1, sea: 1, colours: [[violet, green], [gold, violet], [green, lemon]], big: 1.25, sec: 180 },
  { id: 'chicago', at: [41.8880, -87.6180], rows: [[[41.8887, -87.6360], [41.8888, -87.6140], 8, 3], [[41.8915, -87.6010], [41.8790, -87.6090], 6, 2]], ground: 177, sea: 176, colours: [[blue, white], [red, white], [amber, violet]], big: 1.35, sec: 210 },
  { id: 'lasvegas', at: [36.1185, -115.1720], rows: [[[36.1024, -115.1712], [36.1212, -115.1712], 5, 110], [[36.1263, -115.1675], [36.1474, -115.1556], 4, 110]], ground: 625, sea: null, colours: [[red, gold], [violet, aqua], [green, pink], [white, blue]], big: 1.3, sec: 240 },
  { id: 'seattle', at: [47.62051, -122.34930], tower: [[47.62051, -122.34930], [100, 152, 160, 184], 18], rows: [], ground: 38, sea: null, colours: [[blue, green], [violet, white], [aqua, lemon]], big: 1, sec: 170 },
  { id: 'sanfrancisco', at: [37.7950, -122.3870], rows: [[[37.7975, -122.3900], [37.7915, -122.3845], 5, 2]], ground: 0, sea: 0, colours: [[amber, violet], [red, white], [aqua, pink]], big: 1.3, sec: 170 },
  { id: 'honolulu', at: [21.2735, -157.8300], rows: [[[21.2790, -157.8400], [21.2685, -157.8240], 6, 2]], ground: 0, sea: 0, colours: [[pink, lemon], [green, white], [violet, aqua]], big: 1.35, sec: 180 },
];

const crest = (n, i) => Math.sin(n * 0.9 + i * 1.7);

export function cityShow({ id, at: middle, rows, tower = null, ground, colours, big, sec }) {
  const seed = [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 99991, 7), s = new Score(seed, big, 2), at = around(middle), { r } = s;
  const choirs = rows.map(([[la, lo], [lb, mo], n, up]) => Array.from({ length: n }, (_, i) => { const t = n > 1 ? i / (n - 1) : 0; return at(la + (lb - la) * t, lo + (mo - lo) * t, ground + up); }));
  const [x, , z] = tower ? at(...tower[0]) : [0, 0, 0], sides = tower ? tower[1].map((h) => [0, 72, 144, 216, 288].map((a) => [a, [x + tower[2] * Math.sin((a * Math.PI) / 180), ground + h, z + tower[2] * Math.cos((a * Math.PI) / 180)]])) : [], top = tower && [x, ground + tower[1].at(-1), z];
  const all = choirs.flat(), low = all.length ? all : [[x + 60, ground, z], [x - 60, ground, z], [x, ground, z + 60]], halves = choirs.length > 1 ? choirs : [low.filter((_, i) => i < low.length / 2), low.filter((_, i) => i >= low.length / 2)];
  // The great ones stand over the middle and over the ends, never twice running in the same place.
  const heads = [low[low.length >> 1], low[0], low.at(-1), low[low.length >> 2]], under = tower ? tower[1].at(-1) / big : 0; let nth = 0;
  const great = (t, [a, b], more = 0) => { const n = nth++; s.shoot(t, heads[n % 4], [K.giant(a, null, 140 + more), K.crown(118 + more, a), K.ghost(a, b, 122 + more), K.giant(b, null, 150 + more)][n % 4], Math.max(330, under + 90) + 30 * (n % 3)); };
  /** Fire that runs round a tower, storey by storey, out of its sides. */
  const climb = (t, colour, step, tall = 60) => sides.forEach((ring, i) => ring.forEach(([a, p], k) => { if ((i + k) % 2 === 0) s.shoot(t + step * i + 0.02 * k, p, K.comet(colour), tall, 1.5, a); }));
  const pair = (i) => colours[i % colours.length], metal = (i) => (i % 2 ? brocade : silver);

  // Twelve.
  s.salvo(0.05, low, K.mine(white, 48)); climb(0.05, white, 0.09); great(1.9, pair(0), 25); s.run(2.4, low, 0.08, (n) => (n % 2 ? K.heart(white, pair(0)[0], 50) : K.peony(...pair(0), 46)), (n) => 170 + 50 * crest(n, 0));
  // Call and answer: a floor, a middle and a roof, a new pair of colours every five bars.
  const bar = 2.3, calm = sec * 0.56, last = sec - 34;
  const dance = (from, to, fast) => { for (let i = 0, t = from; t < to; i++, t += bar * fast) {
    const act = Math.floor(i / 5) + (from > calm ? 2 : 0), [a, b] = pair(act), m = metal(act), call = halves[i % halves.length], answer = halves[(i + 1) % halves.length], grow = from > calm ? 8 : 0;
    if (i % 2) s.salvo(t, call.filter((_, n) => (n + i) % 3 === 0), K.mine(b, 44)); else s.fan(t, call[Math.floor(r() * call.length)], 7, 48, 360 * r(), K.comet(a, b), 110, 0.05);
    s.run(t + 0.35, call, 0.11, (n) => [K.peony(b, null, 38 + grow), K.dahlia(a, 42 + grow), K.palm(m, 50 + grow)][(n + act) % 3], (n) => 135 + 40 * crest(n, i));
    s.run(t + 1.1, answer.filter((_, n) => (n + i) % 2 === 0), 0.15, (n) => [K.peony(a, b, 50 + grow), K.ring(m, 44), K.heart(b, a, 54 + grow), K.crackle(a, 50)][(n + i) % 4], (n) => 200 + 60 * crest(n, i));
    if (sides.length) climb(t + 0.2, i % 2 ? a : b, i % 4 < 2 ? 0.07 : 0, 46);
    if (i % 2 === 0) great(t + 1.5, [a, b], grow);
  } };
  dance(5.5, calm, 1);
  // The quiet: gold trees, one after the other.
  for (let i = 0; i < 5; i++) s.shoot(calm + 2 + i * 3.4, heads[(i * 2 + 1) % 4], K.tree(i === 4 ? pair(0)[0] : null, i % 2 ? 105 : 140), Math.max(340, under + 100)); s.keep(calm + 3, calm + 17, 1.1, low, K.snow(46), 150);
  dance(calm + 19, last, 0.82);
  // Everything, for thirty seconds, and the metals at the end.
  for (let i = 0; i < 20; i++) { const t = last + i * 1.4, [a, b] = pair(i); s.run(t, low, 0.04, (n) => (n % 2 ? K.heart(a, metal(i), 54) : K.peony(b, null, 46)), (n) => 170 + 70 * crest(n, i)); s.salvo(t + 0.6, low.filter((_, n) => n % 2 === i % 2), K.mine(white, 50)); if (i % 2 === 0) climb(t + 0.3, white, 0.03, 55); great(t + 0.9, [a, b], 15); }
  s.salvo(sec - 4.5, low, K.mine(white, 54)); s.run(sec - 4, low, 0.03, (n) => K.crown(80, n % 2 ? red : null), 210); if (top) s.shoot(sec - 3.6, top, K.crown(120), 120); s.salvo(sec - 3, heads, K.tree(white, 150), Math.max(360, under + 110));
  return s.done();
}
