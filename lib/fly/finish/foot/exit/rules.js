import { clamp } from '../calc.js';
import { rowOf } from './table.js';

/**
 * When may one get out? What the air in the cabin holds shut, what the wind would tear off, where nobody can breathe. Pure: a type and how it flies in, an answer
 * in a few plain words out, and what the aircraft can do about it by itself.
 */
export const FT = 3.28084, KT = 3600 / 1852;
export const LOSES = 126; // kt an aircraft loses by itself while the door is made ready: nobody is told anything about those
const LEVEL = 10000, CLEAR = 3500; // ft over the sea it goes down to, and at least over the ground
const HIGHLAND = 4000; // ft over the ground: whoever lives there breathes that air
const CEILING = 37000; // ft at which the cabin is as high as its row says; on the way there it climbs evenly

/** kPa of the air h m over the sea. */
export const airAt = (h) => (h < 11000 ? 101.325 * (1 - 2.25577e-5 * Math.max(-600, h)) ** 5.25588 : 22.632 * Math.exp((11000 - h) / 6341.6));
/** kPa the cabin has more than the air outside, h m over the sea. */
export function pressed(row, h) {
  if (!row.psi) return 0;
  const feels = (row.cabin * clamp((h * FT) / CEILING, 0, 1.2)) / FT;
  return clamp(airAt(feels) - airAt(h), 0, row.psi * 6.89476);
}
/** Tonnes that hold a door so large shut. */
export const tonnes = (row, h) => (pressed(row, h) * row.door[0] * row.door[1]) / 9.80665;
/** g the wind pushes a body with that meets it at so many knots. */
export const blowAt = (kt) => (0.5 * 1.225 * (kt / KT) ** 2 * 0.7) / (95 * 9.80665);

const feet = (m) => `${(Math.round((m * FT) / 100) * 100).toLocaleString('en-US')} ft`;
const TOO = {
  liner: 'the wind would tear the door off', stairs: 'the wind would tear the stairs off', ramp: 'too fast for the ramp', mustang: 'the canopy opens below 130', cessna: 'the door opens below 80', glider: 'too fast to let go of the canopy',
  cockpit: 'too fast to climb out', hatch: 'too fast for the hatch',
};

/**
 * id: of the aircraft; flies: { y m over the sea, ground m, ias kt }. Answers { ok, why, cure, does }: two short lines, and what the aircraft does by itself:
 * { seat } or { y m, kt }; null when all is well.
 */
export function mayLeave(id, { y, ground = 0, ias }) {
  const row = rowOf(id), top = Math.max(row.top, ground * FT + HIGHLAND) / FT, high = y > top, fast = ias > row.open + (row.way === 'cockpit' ? 0 : LOSES);
  if (!high && !fast) return { ok: true, why: null, cure: null, does: null };
  const kt = `${Math.round(ias / 10) * 10} kt`;
  if (row.seat && (fast || high)) return { ok: false, why: high && !fast ? `${feet(y)}: too high for the hatch` : `${kt}: ${TOO[row.way]}`, cure: 'again: the ejection seat', does: { seat: true } };
  if (high) {
    const t = tonnes(row, y), down = Math.min(top, Math.max(row.way === 'ramp' ? row.top : LEVEL, ground * FT + CLEAR) / FT);
    const why = row.way === 'ramp' ? `${feet(y)}: too high, even with oxygen` : t > 1 ? `${feet(y)}: ${Math.round(t)} tonnes of air hold the door shut` : `${feet(y)}: too little air to breathe out there`;
    return { ok: false, why, cure: 'again: go down for it', does: { y: down, kt: row.leaves } };
  }
  return { ok: false, why: `${kt}: ${TOO[row.way]}`, cure: 'again: slow down for it', does: { y, kt: row.leaves } };
}
