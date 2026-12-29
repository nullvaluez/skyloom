/**
 * The jet made of lights, second by second: 999 drones lie in rows on the dark water, rise as a carpet, stand as the fan of an engine that
 * runs up, and are an airliner that banks; then they are the aircraft the player sits in, which takes off from a runway of light; they burst,
 * and go home in their rows. Pure: lights.js lets the card reckon the same, and scripts/finish/verify-encounters-lights.mjs proves that no two of
 * them ever come near one another and that none flies faster than one can.
 *
 * Between two figures all go at once, each on a straight line, and who goes where is chosen so that no two ways cross (art/finish/encounters/lights.mjs).
 * Metres from the middle of the show at the level of the water: x to the right as the player sees it, y up, z towards him.
 */
export const COUNT = 999;
/** Rows of the table: public/finish/encounters/lights.bin holds the carpet, the fan, the airliner, and the carpet once more in the order in which they come home from it; lights/<aircraft>.bin the player's own aircraft and the way home from that. */
export const ROW = { carpet: 0, fan: 1, jet: 2, home: 3, own: 4, homeOwn: 5 }, ROWS = 6, ALWAYS = 4;
/** What a light is a part of, in the table beside its place. */
export const PART = { hull: 0, window: 1, wing: 2, edge: 3, port: 4, starboard: 5, strobe: 6, beacon: 7, engine: 8, tail: 9, trail: 10, lip: 11, blade: 12, spinner: 13, nose: 14, side: 15, middle: 16, ends: 17 };
/** From here on a part does not lean with the aircraft: the runway below it. It falls away by so many metres as the aircraft climbs. */
export const LEVEL = PART.side, FALLS = 34;
/** The carpet lies so many times narrower on the water, so high over it once it hangs. */
export const LAID = 2.4, HANGS = 62, AFLOAT = 0.7;
/** Metres by which it waves like cloth while it hangs. */
export const SWELL = 4.6;
/** Middle of an aircraft over the water, about which it turns and bursts. */
export const MID = 160;
/** All of the figures above are so many times larger in the sky: an aircraft of 265 m, the lights five metres apart, for an eye a kilometre off. placeOf() says true metres. */
export const SIZE = 1.4;

/** The show, in seconds: at: when a leg begins, for: how long they are on their way; between the legs a figure stands. The second one is for a player whose own aircraft is not known. */
const FIRST = { rise: { at: 4, for: 17, rows: 5 }, fan: { at: 30, for: 23 }, jet: { at: 67, for: 21 } }, after = (at) => ({ burst: { at, for: 9, wide: 1.35 }, back: { at: at + 10, for: 22 }, sink: { at: at + 33, for: 17, rows: 5 }, lasts: at + 58 });
export const LEGS = { ...FIRST, own: { at: 122, for: 22 }, ...after(173) }, SHORT = { ...FIRST, own: null, ...after(122) }, LASTS = LEGS.lasts, WIDE = LEGS.burst.wide;

const sat = (x) => Math.min(1, Math.max(0, x)), ease = (x) => x * x * (3 - 2 * x), leg = (t, l) => ease(sat((t - l.at) / l.for));
export const between = (a, b, x) => ease(sat((x - a) / (b - a)));

/** Seconds since the player's own aircraft stands, whether it does or not. */
const stood = (t, legs) => t - legs.own.at - legs.own.for;
/**
 * Whoever flies through it: the lights make way as a school of fish does. A tunnel opens before him, aside from his way and never along it, swirls and closes behind him. p: a light, metres of the table; guest: { at, way: he flies, much: 0..1 }.
 * Nothing is kept: where he is says where they are. WAY_GLSL: the same for the card.
 */
export const ROOM = 34, AHEAD = 48, AFTER = 105;
export function madeWay(p, { at, way, much }) {
  const off = p.map((v, i) => v - at[i]), s = off[0] * way[0] + off[1] * way[1] + off[2] * way[2], side = off.map((v, i) => v - way[i] * s), r = Math.max(0.05, Math.hypot(...side)), u = side.map((v) => v / r), open = much * Math.exp(-((s / (s > 0 ? AHEAD : AFTER)) ** 2)), out = Math.sqrt(r * r + ROOM * ROOM * open);
  const round = 15 * open * Math.exp(-out / 60) * Math.min(1, Math.max(0, -s) / 40), turn = [way[1] * u[2] - way[2] * u[1], way[2] * u[0] - way[0] * u[2], way[0] * u[1] - way[1] * u[0]]; return p.map((v, i) => v + u[i] * (out - r) + turn[i] * round);
}
export const WAY_GLSL = /* glsl */ `
uniform vec4 uGuest; // whoever flies near, metres of the table; how much they make way
uniform vec3 uFlies; // the way he flies
/** close: how near he is to this one. */
vec3 madeWay(vec3 p, out float close) {
  close = 0.; if (uGuest.w < .001) return p; vec3 off = p - uGuest.xyz; float s = dot(off, uFlies); vec3 side = off - uFlies * s; float r = max(length(side), .05), q = s / (s > 0. ? ${AHEAD}. : ${AFTER}.), open = uGuest.w * exp(-q * q), out_ = sqrt(r * r + ${ROOM * ROOM}. * open); vec3 u = side / r;
  close = uGuest.w * exp(-dot(off, off) / 3600.); return p + u * (out_ - r) + cross(uFlies, u) * 15. * open * exp(-out_ / 60.) * min(1., max(0., -s) / 40.);
}
`;

/** How the aircraft lies in the air, radians: the airliner banks towards the player and shows its wings from above, levels out, leans the other way; his own lifts its nose, climbs, and banks once the runway is far below. */
export function bank(t, legs = LEGS) {
  if (legs.own && t >= legs.own.at) { const s = stood(t, legs); return { roll: 0.5 * between(8, 16.5, s) * (1 - between(20, 28.5, s)), pitch: 0.15 * between(3, 9, s) * (1 - 0.6 * between(10, 16, s)) * (1 - between(20, 27, s)) }; }
  const s = t - legs.jet.at - legs.jet.for; return { roll: 0.46 * between(4, 11, s) * (1 - between(17, 24, s)) - 0.2 * between(23.5, 28.5, s) * (1 - between(28.5, 33.6, s)), pitch: 0.07 * between(2, 8, s) * (1 - between(26, 33, s)) };
}
/** Where all of them are between two figures: rows of the table, how far (0..1), what turns and widens an aircraft; turn: of the whole show about its middle, radians, so that the player's own aircraft comes towards him; fall: of the runway; rise: the leg that goes up from the water or down onto it. */
export function stateAt(t, legs = LEGS, out = {}) {
  const { roll, pitch } = bank(t, legs), last = legs.own ? ROW.own : ROW.jet, home = legs.own ? ROW.homeOwn : ROW.home;
  Object.assign(out, { t, legs, from: ROW.carpet, to: ROW.carpet, go: 0, roll, pitch, wide: 1, swell: 0, rise: null, turn: legs.own ? -0.56 * between(-8, 12, stood(t, legs)) : 0, fall: legs.own ? FALLS * between(4.6, 11.5, stood(t, legs)) : 0 });
  if (t < legs.fan.at) return Object.assign(out, { rise: legs.rise, swell: between(20, 23, t) * (1 - between(27, 30, t)) });
  if (t < legs.jet.at) return Object.assign(out, { to: ROW.fan, go: leg(t, legs.fan) });
  if (t < (legs.own ?? legs.back).at) return Object.assign(out, { from: ROW.fan, to: ROW.jet, go: leg(t, legs.jet), wide: 1 + (WIDE - 1) * (legs.own ? 0 : leg(t, legs.burst)) });
  if (t < legs.back.at) return Object.assign(out, { from: ROW.jet, to: ROW.own, go: leg(t, legs.own), wide: 1 + (WIDE - 1) * leg(t, legs.burst) });
  if (t < legs.sink.at) return Object.assign(out, { from: last, to: home, go: leg(t, legs.back), wide: WIDE });
  return Object.assign(out, { from: home, to: home, rise: legs.sink });
}

/** Metres of one drone at a moment, as they are in the sky (SIZE): rows: the table as numbers, 4 a light. s: stateAt(). The same as lights.js has the card do. */
export function placeOf(rows, i, s, out = [0, 0, 0]) {
  const at = (row, k) => rows[(row * COUNT + i) * 4 + k], { t } = s;
  const whole = ([x, y, z]) => { const c = SIZE * Math.cos(s.turn), n = SIZE * Math.sin(s.turn); out[0] = x * c + z * n; out[1] = y * SIZE; out[2] = z * c - x * n; return out; };
  if (s.rise) { // up from the water row by row, the outer ones first, for they spread; down onto it the inner ones
    const x = at(s.from, 0), z = at(s.from, 2), down = s.rise === s.legs.sink, turn_ = Math.abs(z) / 78, own = sat((t - s.rise.at - s.rise.rows * (down ? turn_ : 1 - turn_)) / (s.rise.for - s.rise.rows)), up = down ? 1 - ease(own) : ease(own), wide = 1 / LAID + (1 - 1 / LAID) * up;
    return whole([x * wide, AFLOAT + (HANGS - AFLOAT) * up + s.swell * SWELL * Math.sin(x / 21 + z / 38 - t * 0.8), z * wide]);
  }
  const flies = (row) => { const x = at(row, 0), z = at(row, 2), lean = at(row, 3) < LEVEL * 256, dy = at(row, 1) - MID - (lean ? 0 : s.fall); if (row !== ROW.jet && row !== ROW.own) return [x, dy + MID, z]; const cr = lean ? Math.cos(s.roll) : 1, sr = lean ? Math.sin(s.roll) : 0, cp = lean ? Math.cos(s.pitch) : 1, sp = lean ? Math.sin(s.pitch) : 0, y1 = dy * cr - z * sr; return [(x * cp - y1 * sp) * s.wide, MID + (x * sp + y1 * cp) * s.wide, (z * cr + dy * sr) * s.wide]; };
  const a = flies(s.from), b = flies(s.to); return whole(a.map((v, k) => v + (b[k] - v) * s.go));
}
/** A table out of its file or files, whole centimetres and part * 256 + a number of its own, as numbers for ROWS figures; what is not there lies at nought. */
export function readTable(...buffers) { const rows = new Float32Array(ROWS * COUNT * 4); let o = 0; for (const b of buffers) for (const [i, v] of new Int16Array(b).entries()) rows[o++] = (i & 3) === 3 ? v : v / 100; return rows; }
