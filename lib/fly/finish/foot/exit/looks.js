import { SEATS } from '../../cockpit/seats.js';
import { smooth } from '../calc.js';
import { PLACES, rowOf } from './table.js';

/**
 * Which set a type leaves through, where it stands in the aircraft, how it is cut to size, and its colours. A set was drawn once (art/finish/foot/exits/); width of the door, lean of
 * the hull, handle and dyes are the type's own. Body metres: x right, y up, z aft.
 */
const LINER = { wide: 0.86, high: 1.86, deep: 0.17 };
const rgb = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
/** Lining, seats, curtain, carpet: ours, as such cabins are. knob: whose handle the door has. */
const CABINS = {
  a220: ['#dcdad4', '#3e4c5c', '#46566a', '#2e3642'], a320: ['#d8d6d0', '#22314e', '#2f4269', '#28303f'], a330: ['#dad8d1', '#24463c', '#2f5a4c', '#31372f'], a350: ['#dfe0e2', '#4a4658', '#565070', '#2b2c36'], ejet: ['#dad8d2', '#5a4a3c', '#6b5a48', '#39322b'],
  b737: ['#d6d3ca', '#4c2328', '#64303a', '#322b2d'], b757: ['#d2d0c9', '#4a4236', '#5e5342', '#38322a'], b767: ['#d5d3cd', '#3c4a58', '#4a5b6e', '#2f3338'], airliner: ['#d8d6d0', '#1f4a55', '#2a5d6a', '#2b3437'], b777: ['#d9d7d0', '#51303c', '#663f4d', '#332c31'], b787: ['#e0e2e4', '#27405e', '#34557a', '#262d38'],
  cargo: ['#c4c4be', '#3a3d40', '#4a4e52', '#2c2e30'], concorde: ['#e2e0da', '#5b5d63', '#3c4866', '#2f3647'],
};
const AIRBUS = new Set(['a220', 'a320', 'a330', 'a350', 'ejet', 'concorde']); // up it goes; at the others it turns
const cache = new Map();

function liner(id) {
  const { door: [x, sill, z, w, h], hull: [R, c] } = PLACES[id], base = Math.sqrt(Math.max(0, R * R - c * c)), lean = base - Math.sqrt(Math.max(0, R * R - (h - c) ** 2)), l = Math.hypot(lean, h), [lining, seat, curtain, carpet] = CABINS[id].map(rgb);
  return {
    set: 'liner', at: [-x, sill, z], hull: [R, c], grow: [(w - LINER.wide) / 2, h - LINER.high], wide: w, high: h, lever: AIRBUS.has(id),
    hole: { at: [lean / 2 - 0.09, h / 2, 0], out: [-h / l, lean / l, 0], up: [lean / l, h / l, 0], half: [w / 2, h / 2], r: 0.1, deep: LINER.deep }, outer: ['leaf', 'lever', 'wheel', 'arm', 'papers'],
    dyes: { lining, seat, curtain, carpet, lining2: lining.map((v) => v * 0.6), cover: [0.6, 0.595, 0.57] },
  };
}
/** Veneer, leather or cloth, carpet, lining. */
const SMALL = { bizjet: ['#5a3524', '#d6d4cd', '#767470', '#e3e2dd'], business: ['#3b3330', '#bfbdb6', '#4c4d50', '#dcdbd6'], crj: ['#c6c8c8', '#98a0aa', '#2c3a56', '#d8d8d5'] };
const STAIR = { wide: 0.80, high: 1.62, deep: 0.124, falls: 128 * (Math.PI / 180) };
function stairs(id) {
  const { door: [x, sill, z, w, h], hull: [R, c] } = PLACES[id], base = Math.sqrt(Math.max(0, R * R - c * c)), lean = base - Math.sqrt(Math.max(0, R * R - (h - c) ** 2)), l = Math.hypot(lean, h), [veneer, hide, carpet, lining] = SMALL[id].map(rgb);
  return {
    set: 'stairs', at: [-x, sill, z], hull: [R, c], grow: [(w - STAIR.wide) / 2, h - STAIR.high], wide: w, high: h, falls: STAIR.falls, outer: ['leaf', 'cable0', 'cable1'], dyes: { veneer, hide, carpet, lining },
    hole: { at: [lean / 2 - 0.08, h / 2, 0], out: [-h / l, lean / l, 0], up: [lean / l, h / l, 0], half: [w / 2, h / 2], r: 0.06, deep: STAIR.deep },
  };
}
/** The tail of the C-17: its floor at the ramp's hinge (station 31.4 of the model); the hole is the slanting plane the shut ramp and door lie in. */
const SLANT = 21.65 * (Math.PI / 180);
const ramp = () => ({
  set: 'ramp', at: [0, -1.55, 4.9], hull: [0, 0], grow: [0, 0], wide: 5.4, high: 4.05, slant: SLANT, outer: ['ramp', 'door'], dyes: { hull: [0.27, 0.285, 0.29] }, dim: [0.80, 0.48],
  hole: { at: [0, 2.03, 5.1], out: [0, -Math.cos(SLANT), Math.sin(SLANT)], up: [0, Math.sin(SLANT), Math.cos(SLANT)], half: [2.45, 5.5], r: 0.2, deep: 0.05, lends: 1.05 }, // lends: m the plane is moved out for whoever stands on the ramp
});
/** Behind the seats of a flying wing: a square in the floor, clear of the nose wheel; a hand of floor and hull. */
const HATCH = { 'flying-wing': [-0.9, -0.16, -3.25], bane: [-0.9, -0.60, -6.31] };
const hatch = (id) => ({
  set: 'hatch', at: HATCH[id], hull: [0, 0], grow: [0, 0], wide: 0.78, high: 1.10, outer: ['drop', 'slide', 'rams'], dyes: {}, dim: [0.62, 0.30],
  hole: { at: [0, -0.34, 0], out: [0, -1, 0], up: [0, 0, -1], half: [0.39, 0.55], r: 0.09, deep: 0.34 },
});
/** One's own cockpit, as it is drawn for whoever sits in it (cockpit/interior.js): nothing of ours but the way out of it. gap: what of it is taken out once he gets up, cabin metres from the pilot's eye: here the wall before his feet and
 * the floor, which lie under the skin of the hull and yet are drawn before it: from outside a pale square lay on the sill. */
const cockpit = (id) => ({ set: null, cab: true, at: SEATS[id].eye, outer: [], dyes: {}, rail: RAILS[id], gap: HIDDEN[id] });
const LEFT = [[[-0.6, -0.95, -1.3], [-0.05, -0.30, -0.95]], [[-0.6, -0.95, -1.3], [0, -0.78, 0.1]]], HIDDEN = { fighter: LEFT, military: LEFT, f35: LEFT, 'warbird-jet': [[[-0.6, -0.95, -1.3], [0.45, -0.20, -0.90]], [[-0.6, -0.95, -1.3], [0.45, -0.78, 0.1]]] };
/** The left rail beside the pilot, m from his eyes, right and up: measured on the models. */
const RAILS = { fighter: [-0.54, -0.25], military: [-0.54, -0.18], 'warbird-jet': [-0.38, -0.28], f35: [-0.58, -0.26], shrike: [-0.98, -0.57], 'warbird-prop': [-0.37, -0.40] };
/** The Cessna: its own cockpit with the left door taken out (gap), and in its place one that flies up under the wing. */
const cessna = (id) => ({
  set: 'light', cab: true, seat: SEATS[id].eye, at: [-0.575, -0.50, -0.97], hull: [0, 0], grow: [0, 0], wide: 1.02, high: 1.47, outer: ['leaf', 'step', 'fixed'], dyes: {}, dim: [0.5, 0.2], gap: [[[-0.60, -1.27, -0.50], [-0.235, 0.215, 0.52]]],
  hole: { at: [0, 0.735, 0], out: [-1, 0, 0], up: [0, 1, 0], half: [0.51, 0.735], r: 0.09, deep: 0.06 },
});
/** The sailplane: a rim round one's hips under a clear canopy; the day is in there from the first. falls: what still stands before the hull (outer) once he has let go; from beside and below the cabin lay there in plates. */
const EYE = [0, 0.265, -1.1]; // of the model (aircraft/facts.js), not of the interior it had before the pass
const glider = () => ({
  set: 'rim', own: true, glass: true, seat: EYE, at: EYE, hull: [0, 0], grow: [0, 0], wide: 0.56, high: 1.8, outer: ['fixed', 'canopy', 'stick', 'knob0', 'knob1', 'hand0', 'hand1', 'hand2', 'hand3', 'hand4'], falls: ['canopy'], dyes: {}, dim: [0.2, 0.2],
  hole: { at: [0, -0.18, -0.2], out: [0, 1, 0], up: [0, 0, -1], half: [0.29, 1.0], r: 0.25, deep: 0.02 },
});
const LOOKS = { liner, stairs, ramp, hatch, cessna, glider, cockpit, mustang: cockpit };
/** The look of a type; set: null where it has none of its own yet. */
export function lookOf(id) {
  if (!cache.has(id)) cache.set(id, LOOKS[rowOf(id).way]?.(id) ?? { set: null });
  return cache.get(id);
}
/** How a set is drawn. out: m the eye stands outside the plane of its opening; left: he has gone for good. 'whole' for whoever stands in it, 'opening' where only that shows it, null where he has fallen under the plane of the door: from there he saw the rows of seats through the belly. */
export const shownFrom = (out, left) => (out > 0 ? 'opening' : left ? null : 'whole');
const UNDER = 0.15, ROOF = 0.04; // s after the shot his cockpit still lies in the picture under him; a flight deck has a roof, and he is through it at once
/** What the game itself draws of the aircraft round him. cab: the finer cockpit one sits in; crew: what its model leaves out (aircraft/hero-rig.js): 1 the pilot, 2 his tub too, 3 the canopy as well; blown: s since the canopy over a seat that flies went;
 * sunk: m the tub of the model lies lower at first: it fills what is open behind the panel of the finer cockpit, and its rim must not stand over the rail in one picture.
 * inside: at its door; outs: hanging on it from outside already; empty: he has got up; dives: still in his seat, on the way down; gone: s since the leap. */
export function shellOf(look, act, { inside, out, outs, empty, dives, at, gone }) {
  const seat = !!act.seat, cab = out ? seat && gone < (look.cab ? UNDER : ROOF) : !outs && (inside ? !!look.cab || seat : !!dives), blown = seat && at > act.door[0] ? (act.shatters ? 99 : at - act.door[0] + gone) : 0, crew = (look.own && inside) || (look.set === 'light' && inside && !out) ? 3 : !out && !outs && inside ? (look.cab || seat ? (look.rail && !act.roll && empty ? 1 : 2) : 3) /* whoever stands in a cabin of ours sees nothing of the model's, or a B-2 has a black board under its open hatch and Concorde pale planks */ : out || outs ? (cab && !look.cab ? 2 : 1) : dives ? 2 : 0;
  return { cab, crew, blown, sunk: crew !== 1 || !look.rail ? 0 : seat ? (out ? 0.3 * smooth(0.06, 0, gone) : 0.1 + 0.2 * smooth(0.75, 1.05, at)) : out ? 0 : 0.1 * smooth(0.8, 0.1, at - act.gets) };
}
/** x of the inner side of the wall at a height over the sill, in the set's own frame. */
export function wallAt([R, c], y) { return R > 0 ? Math.sqrt(Math.max(0, R * R - c * c)) - Math.sqrt(Math.max(0, R * R - (y - c) ** 2)) : 0; }
