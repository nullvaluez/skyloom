/**
 * The water of the salute as it flies. A drop knows only when it left which nozzle: from then on it falls, the air holds it back and the wind takes it
 * along, the fine ones more than the heavy ones. So an arc is no curve that somebody drew: it sways as the monitors sway, stays where it is
 * when the boat sails on under it, grows with the pumps and falls down when they stop, and any second of it is the same however one came there.
 * Pure: scripts/finish/verify-encounters-boat.mjs asks this side, spray.js lets the card reckon the same (FLIGHT_GLSL).
 * Metres round the middle of the track at the level of the water: x east, y up, z south.
 */
export const G = 9.81, RAD = Math.PI / 180;
/** The monitors. at: the nozzle in the boat, x to the bow, z to starboard (the anchors of station09.glb); out: m/s; to: degrees from the bow to starboard, over the horizon; opens, shuts: seconds of the show. */
export const JETS = [
  { at: [5.14, 10.12, 0], out: 38, to: [0, 63], opens: 25, shuts: 172 },
  { at: [10.55, 5.06, 0.45], out: 33, to: [52, 52], opens: 21.5, shuts: 168.5 }, { at: [10.55, 5.06, -0.45], out: 33, to: [-52, 52], opens: 21.5, shuts: 168.5 },
  { at: [-13.68, 4.6, 0.45], out: 32, to: [126, 53], opens: 18, shuts: 165 }, { at: [-13.68, 4.6, -0.45], out: 32, to: [-126, 53], opens: 18, shuts: 165 },
];
/** Seconds after which no drop of a jet is in the air any more; how much the air holds back a heavy drop and a fine one, 1/s. */
export const ALOFT = 7.6, HEAVY = 0.2, FINE = 1.5;
/** Knots of the boat are metres a second here. */
export const SPEED = { salute: 3.7, parade: 3.25 };

const sat = (x) => Math.min(1, Math.max(0, x)), ease = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** 0..1: how hard the pumps press at a second. */
export const pressure = (jet, t) => ease(jet.opens, jet.opens + 2.6, t) * (1 - ease(jet.shuts, jet.shuts + 3, t));
/** Seconds in which the boat gathers way and loses it again; seconds after a turn in which it goes about on the spot. */
export const GATHERS = 14, ABOUT = [18, 105];
/**
 * Where the boat is and how it lies, t seconds after its last turn began: it steams from one end of its track to the other and goes about there, so the next turn brings it back.
 * along: metres from the middle, the way of that turn; v: m/s; round: 0..1, how far it has gone about. At any second the same, however one came there.
 */
export function sails(t, lasts, speed) {
  const s = Math.min(lasts, Math.max(0, t)), R = GATHERS, run = s < R ? (s * s) / (2 * R) : s > lasts - R ? lasts - R - (lasts - s) ** 2 / (2 * R) : s - R / 2;
  return { along: speed * (run - (lasts - R) / 2), v: speed * Math.min(1, s / R, (lasts - s) / R), round: ease(lasts + ABOUT[0], lasts + ABOUT[1], t) };
}

/** What the boat does: course: [x, z] of the way it steams, speed m/s, half: seconds of the middle of its track; wind: [x, z] m/s towards. */
export function launch(j, tau, { course: [cx, cz], speed, half }) {
  const { at, out, to } = JETS[j], ahead = at[0] + (tau - half) * speed, p = pressure(JETS[j], tau), v = out * Math.sqrt(p), az = to[0] * RAD + 0.1 * Math.sin(tau * 0.42 + j * 1.9), el = to[1] * RAD + 0.045 * Math.sin(tau * 0.31 + j * 2.7), l = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
  return { p, from: [ahead * cx - at[2] * cz, at[1], ahead * cz + at[2] * cx], v: [(l[0] * cx - l[2] * cz) * v + cx * speed, l[1] * v, (l[0] * cz + l[2] * cx) * v + cz * speed] };
}
/** Where a drop is `age` seconds after it left; held: how much the air holds it back, 1/s. */
export function flown({ from, v }, [wx, wz], held, age) {
  const goes = (1 - Math.exp(-held * age)) / held, end = [wx, -G / held, wz]; return from.map((f, i) => f + end[i] * age + (v[i] - end[i]) * goes);
}

const f = (v) => { const s = String(+v.toFixed(5)); return /[.e]/.test(s) ? s : `${s}.`; }, N = JETS.length;
export const FLIGHT_GLSL = /* glsl */ `
uniform vec4 uBoat; // the way it steams x z, m/s, seconds of the middle of its track
uniform vec4 uBlow; // wind x z, seconds of the show, how much of it all is seen
const vec4 JET[${N}] = vec4[${N}](${JETS.map((j) => `vec4(${[...j.at, j.out].map(f)})`).join(', ')});
const vec4 AIM[${N}] = vec4[${N}](${JETS.map((j) => `vec4(${[j.to[0] * RAD, j.to[1] * RAD, j.opens, j.shuts].map(f)})`).join(', ')});
float pressed(int j, float tau) { vec4 a = AIM[j]; return smoothstep(a.z, a.z + 2.6, tau) * (1. - smoothstep(a.w, a.w + 3., tau)); }
/** Leaves nozzle j at second tau, off: a little beside the middle of the jet, radians. */
void launch(int j, float tau, vec2 off, out vec3 from, out vec3 v) {
  vec4 n = JET[j]; vec2 c = uBoat.xy; float ahead = n.x + (tau - uBoat.w) * uBoat.z, fj = float(j), az = AIM[j].x + .1 * sin(tau * .42 + fj * 1.9) + off.x, el = AIM[j].y + .045 * sin(tau * .31 + fj * 2.7) + off.y;
  vec3 l = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az)) * n.w * sqrt(max(pressed(j, tau), 0.)); from = vec3(ahead * c.x - n.z * c.y, n.y, ahead * c.y + n.z * c.x); v = vec3(l.x * c.x - l.z * c.y + c.x * uBoat.z, l.y, l.x * c.y + l.z * c.x + c.y * uBoat.z);
}
vec3 flown(vec3 from, vec3 v, vec3 end, float held, float age) { return from + end * age + (v - end) * ((1. - exp(-held * age)) / held); }
vec3 flies(vec3 v, vec3 end, float held, float age) { return end + (v - end) * exp(-held * age); }
`;
