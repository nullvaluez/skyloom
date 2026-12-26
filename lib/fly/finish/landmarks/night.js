import { hoursAhead } from '../newyear/when.js';

/** The lamps of landmarks by hour and date: three groups each (floodlight, crown, accent), linear rgb times radiance. */
const lin = (hex, power = 1) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * power; });
const WARM = lin('#ffd9a8'), WHITE = lin('#f4f6ff'), OFF = [0, 0, 0];

/** What the Empire State Building shows on a day, [upper tiers, mast]; plain white when there is nothing to mark. */
const DAYS = [
  [[1, 1], [1, 1], '#ffe7b0', '#ffe7b0'], [[2, 14], [2, 14], '#ff1f3d', '#ff5f9a'], [[3, 17], [3, 17], '#19c24a', '#19c24a'], [[4, 22], [4, 22], '#1fb457', '#2f7bff'],
  [[6, 14], [6, 14], '#ff2233', '#2a57ff'], [[7, 3], [7, 5], '#ff2233', '#2a57ff'], [[9, 11], [9, 11], '#2a57ff', '#ffffff'], [[10, 31], [10, 31], '#ff6a00', '#ff8c1a'],
  [[11, 11], [11, 11], '#ff2233', '#2a57ff'], [[11, 24], [11, 28], '#ff5a1f', '#ffc23d'], [[12, 23], [12, 26], '#ff0f1c', '#12b83f'], [[12, 31], [12, 31], '#ffd36b', '#ffffff'],
];
export function empireState(month, day) {
  const now = month * 100 + day, hit = DAYS.find(([a, b]) => now >= a[0] * 100 + a[1] && now <= b[0] * 100 + b[1]);
  return hit ? [lin(hit[2]), lin(hit[3])] : [WHITE, WHITE];
}

const scale = (c, s) => c.map((v) => v * s);
const programs = {
  lakeTower: (n, clock) => [lin('#f2e4d4', .42*n), lin(clock.month === 7 && clock.day === 1 ? '#ff423a' : '#80a6ef', .78*n), scale(WARM, n)],
  pearl: (n, clock) => [scale(WHITE, .46*n), lin(['#ef87b3', '#c498ff', '#8ec1ff'][Math.floor(clock.hour*4) % 3], .85*n), scale(WARM, n)],
  jade: (n) => [scale(WARM, .45*n), lin('#83dfcc', .68*n), scale(WHITE, n)],
  // The grove changes colour on the existing five-minute clock.
  gardens: (n, clock) => {
    const tones = ['#cd73ee', '#6494ff', '#52daba', '#ff8567'], i = Math.floor(clock.hour * 12) % tones.length;
    return [scale(WARM, .5 * n), lin(tones[i], 1.35 * n), lin(tones[(i + 1) % tones.length], n)];
  },
  /** A bridge whose towers are washed with light. */
  towers: (n) => [scale(WARM, 1.5 * n), scale(WHITE, n), scale(WARM, n)],
  /** Cool white on blue steel. */
  blueTowers: (n) => [scale(lin('#dfeaff'), 1.7 * n), scale(WHITE, n), scale(WARM, n)],
  paleTowers: (n) => [scale(lin('#fff1dc'), 1.7 * n), scale(WHITE, n), scale(WARM, n)],
  /** Its towers glow from inside until ten, but not while birds are on their way (Port Authority, June 2026). */
  georgeWashington: (n, clock) => { const day = clock.month * 100 + clock.day, birds = (day >= 315 && day <= 415) || (day >= 825 && day <= 1115), on = birds || (clock.hour >= 22 || clock.hour < 12) ? 0 : n; return [scale(lin('#fff3e0'), 1.05 * on), scale(WHITE, n), OFF]; },
  /** White on green copper, warm glass in the crown. */
  liberty: (n) => [scale(lin('#fff3e4'), 0.58 * n), scale(WARM, 1.3 * n), OFF],
  white: (n) => [scale(lin('#eef3ff'), 0.8 * n), scale(WHITE, n), scale(WARM, n)],
  arena: (n) => [scale(lin('#dfe9ff'), 0.7 * n), scale(lin('#f4f8ff'), 0.8 * n), OFF],
  operaHouse: (n) => [scale(lin('#f6f4ff'), 0.45 * n), scale(lin('#ffd7a6'), 0.8 * n), OFF],
  stoneTowers: (n) => [scale(WARM, 1.1 * n), scale(WHITE, n), OFF],
  /** White light on every terrace, the spire above it. */
  burjKhalifa: (n) => [scale(WARM, 0.4 * n), scale(lin('#eef2ff'), 0.55 * n), OFF],
  /** The cloth lit from inside, a new colour every five minutes, white in between. */
  burjAlArab: (n, clock) => [scale(WHITE, 0.7 * n), scale(lin(['#ffffff', '#8fb4ff', '#ffffff', '#c79bff', '#ffffff', '#7fe0d0', '#ffffff', '#ffc27a'][Math.floor(clock.hour * 12) % 8]), n), OFF],
  nationwide: (n) => [scale(lin('#2c5cff'), 0.62 * n), scale(WHITE, n), OFF],
  statehouse: (n) => [scale(WARM, 0.5 * n), scale(lin('#ffeccb'), 0.75 * n), OFF],
  /** Red and green for the holidays, red and blue round the Fourth of July, teal in September, white on other days (Wikipedia). */
  leveque: (n, clock) => { const now = clock.month * 100 + clock.day, [low, high] = now >= 1125 || now === 101 ? ['#ff1d26', '#17c245'] : now >= 703 && now <= 705 ? ['#ff2233', '#2f5cff'] : clock.month === 9 ? ['#1fc7bd', '#1fc7bd'] : ['#f2f5ff', '#f2f5ff']; return [scale(lin(low), 0.75 * n), scale(lin(high), 0.75 * n), scale(WARM, 0.8 * n)]; },
  /** Cool white on silver steel, enough to see the towers behind the Bay Lights. */
  bayBridge: (n) => [scale(lin('#f1efe6'), 0.75 * n), scale(WHITE, n), OFF],
  /** The heads of Chicago's towers: red and green in December, white on other nights. */
  december: (n, clock) => { const [a, b] = clock.month === 12 ? ['#ff1d26', '#17c245'] : ['#f4f6ff', '#f4f6ff']; return [scale(lin('#eef3ff'), 0.7 * n), scale(lin(a), n), scale(lin(b), n)]; },
  /** White terracotta under white floodlight, the brightest front on the river. */
  wrigley: (n) => [scale(lin('#fff9ee'), 1.45 * n), scale(lin('#fff6e2'), 1.1 * n), OFF],
  /** A colour an hour on the shaft, another round the pod; green and red in December. */
  strat: (n, clock) => { const [a, b] = clock.month === 12 ? ['#19c24a', '#ff2233'] : [['#8a5cff', '#ff4fa0'], ['#3f8cff', '#9ad0ff'], ['#ff3a5c', '#ffb347'], ['#2fd0c0', '#8a5cff']][Math.floor(clock.hour) % 4]; return [scale(lin(a), 0.9 * n), scale(lin('#ffe6bd'), 0.9 * n), scale(lin(b), n)]; },
  /** The rim runs through the colours, a new one every five minutes; red, green and white in December. */
  highRoller: (n, clock) => { const all = clock.month === 12 ? ['#ff2233', '#19c24a', '#ffffff'] : ['#8a5cff', '#3f8cff', '#2fd0c0', '#ffb347', '#ff4fa0', '#ff3a5c']; return [scale(lin('#e9efff'), 0.45 * n), scale(WHITE, 0.9 * n), scale(lin(all[Math.floor(clock.hour * 12) % all.length]), n)]; },
  /** Golden light out of the arches, a lower wash on the wall. */
  colosseum: (n) => [scale(lin('#ffe0ae'), 0.55 * n), scale(lin('#ffb760'), 1.5 * n), OFF],
  /** Pale light on white marble, as on the nights of the full moon. */
  taj: (n) => [scale(lin('#fff3df'), 0.55 * n), scale(lin('#f6f4ff'), 0.6 * n), OFF],
  /** Sodium light on orange steel. */
  goldenGate: (n) => [scale(lin('#ffbf7a'), 0.95 * n), scale(WHITE, n), OFF],
  /** The wheel wears its sponsor's pink. */
  eye: (n) => [scale(lin('#ff6fae'), 0.5 * n), scale(lin('#dfe9ff'), 0.7 * n), scale(lin('#ff3f8f'), n)],
  stPauls: (n) => [scale(lin('#fff0d2'), 0.85 * n), scale(lin('#f4f3ea'), 0.85 * n), OFF],
  /** The palace in the warm green-gold of its lamps, dials and belfry paler. */
  westminster: (n) => [scale(lin('#ffe4a6'), 0.6 * n), scale(lin('#fff3cc'), 0.9 * n), OFF],
  elizabeth: (n) => [scale(lin('#ffe4a6'), 0.68 * n), scale(lin('#f6f7d8'), 1.1 * n), OFF],
  towerBridge: (n) => [scale(lin('#fff0d8'), 0.95 * n), scale(lin('#ffe9c4'), 0.9 * n), OFF],
  seine: (n) => [scale(lin('#ffd9a0'), 0.95 * n), scale(WARM, n), OFF],
  notreDame: (n) => [scale(lin('#ffe2b6'), 0.85 * n), scale(lin('#ffcf9a'), 0.8 * n), OFF],
  dome: (n) => [scale(WARM, 0.7 * n), scale(lin('#ffe6b8'), 0.9 * n), OFF],
  sacreCoeur: (n) => [scale(lin('#fff3e4'), 1.05 * n), scale(lin('#fff5e8'), 0.95 * n), OFF],
  pyramid: (n) => [scale(WARM, 0.5 * n), scale(lin('#ffdca8'), 0.9 * n), OFF],
  /** Golden light from inside, all night; the sparkle is its lamps' own (lights.js). */
  eiffel: (n) => [scale(lin('#ffdc72'), 0.6 * n), scale(WARM, 1.2 * n), OFF],
  /** Landmark Light: sodium orange from the second of October to the sixth of July, white in summer. */
  tokyoTower: (n, clock) => { const day = clock.month * 100 + clock.day, summer = day >= 707 && day <= 1001; return [scale(lin(summer ? '#f3f6ff' : '#ff9d47'), 0.62 * n), scale(WARM, n), OFF]; },
  /** Iki, blue on the pillar, and Miyabi, purple on the frame, take turns; gold and white at Christmas. */
  skytree: (n, clock) => {
    if (clock.month === 12 && clock.day > 14 && clock.day < 26) return [scale(lin('#ffc766'), 0.55 * n), scale(lin('#fff4dc'), 0.7 * n), scale(WARM, n)];
    return clock.day % 2 ? [scale(lin('#8a5cff'), 0.75 * n), scale(lin('#ffd9a0'), 0.25 * n), scale(WARM, n)] : [scale(lin('#a9d4ff'), 0.16 * n), scale(lin('#3fb0ff'), 0.9 * n), scale(WARM, n)];
  },
  /** White towers, warmer at the foot; its cables wear coral in winter, white in summer and their own seven colours in December. */
  rainbowBridge: (n, clock) => [scale(lin('#eef6ff'), 0.4 * n), scale(lin('#ffd3a0'), 0.4 * n), clock.month === 12 ? OFF : lin(clock.month > 10 || clock.month < 4 ? '#ffab98' : '#f1f7ff')],
  /** Facade every night; the masts burn on Saturday evenings from September to November. */
  stadium: (n, clock) => { const game = clock.weekday === 6 && clock.month > 8 && clock.month < 12 && clock.hour > 16; return [scale(WARM, 0.5 * n), scale(WHITE, (game ? 1 : 0.45) * n), game ? scale(lin('#eef3ff'), n) : OFF]; },
  chrysler: (n) => [scale(WARM, 0.3 * n), scale(lin('#fff0cf'), 2.6 * n), OFF],
  /** A white spire seen from beside it: lit steel, no fluorescent tube. */
  spire: (n) => [scale(WARM, 0.62 * n), scale(lin('#e6ecff'), 0.13 * n), scale(WARM, 0.8 * n)],
  /** Warm floodlight, white crown. The rule for everything without its own. */
  default: (n) => [scale(WARM, 0.62 * n), scale(WHITE, 0.9 * n), scale(WARM, 0.8 * n)],
  empireState: (n, clock) => { const [upper, mast] = empireState(clock.month, clock.day), on = clock.hour >= 2 && clock.hour < 5 ? 0 : n; return [scale(upper, 1.25 * on), scale(mast, 1.25 * on), OFF]; },
};
/** What a landmark's lamps depend on: they are asked again when this changes. */
export const lampMoment = (night, clock) => `${night.toFixed(3)}|${clock.month}.${clock.day}|${Math.floor(clock.hour * 12)}`;
export const lampsOf = (site, night, clock) => (programs[site.lamps] ?? programs.default)(night, clock);
/** Lamps come on between 3 degrees above the horizon and 3.5 below, as the city's windows do. */
export function nightOf(sinElevation) { const t = Math.min(1, Math.max(0, (sinElevation + 0.06) / 0.11)); return 1 - t * t * (3 - 2 * t); }

/** Date and time the clocks show there: by the sun's own hour Paris sparkled nine minutes before twelve and stood still at twelve. `sparkle`: five minutes on each hour. */
export function landmarkClock(runtime) {
  const ms = globalThis.window?.__flySunOverride ?? Date.now(), { x: lon = 0, y: lat = 0 } = runtime.geo ?? {}, local = new Date(ms + hoursAhead(lat, lon, ms) * 36e5), minutes = local.getUTCMinutes();
  return { hour: local.getUTCHours() + minutes / 60, month: local.getUTCMonth() + 1, day: local.getUTCDate(), weekday: local.getUTCDay(), seconds: performance.now() / 1000, sparkle: minutes < 5 ? 1 : 0 };
}
