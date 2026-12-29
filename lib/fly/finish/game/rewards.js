import { PLAYER_AIRCRAFT } from '../../player-aircraft.js';
import { PAINTS } from '../aircraft/paints.js';
import { PAINTS_OPEN } from '../../finish-line.js';
import { bestRow, betterMedal, held } from './saves.js';

/**
 * What medals are good for: AIRCRAFT's paints, each once so many lines and landings are held in its medal or a better
 * one, in any aircraft. The hall lists them all with what is still to be flown; a result tells of the one just opened.
 */
const ROWS = Object.entries(PAINTS).flatMap(([aircraftId, list]) => list.map((paint) => ({ aircraftId, paint })));

/** How many are still to be flown for a row of paints.js: { left, medal }; left 0 and it is yours. */
export const paintLeft = ({ won: { medal, count } }) => ({ left: PAINTS_OPEN ? 0 : Math.max(0, count - held(medal)), medal });

/** Whether this medal on course `id` would open a paint for the aircraft at hand: its program takes seconds, and is asked for in time. */
export function paintNear(craft, id, medal) {
  const least = (m, won) => !!m && betterMedal(m, won) === m;
  return (PAINTS[craft] ?? []).some(({ won }) => paintLeft({ won }).left === 1 && least(medal, won.medal) && !least(bestRow(id)?.medal, won.medal));
}

/** Runs `keep`, which may save a result, and returns the paint that opened: one for the aircraft at hand before any other, or null. */
export function rewardOf(craft, keep) {
  const shut = ROWS.filter((r) => paintLeft(r.paint).left);
  keep();
  const open = shut.filter((r) => !paintLeft(r.paint).left);
  const r = open.findLast((o) => o.aircraftId === craft) ?? open.at(-1);
  if (!r) return null;
  return { kind: 'livery', id: r.paint.id, name: r.paint.name, aircraftId: r.aircraftId, aircraft: r.aircraftId === craft ? null : PLAYER_AIRCRAFT.find((a) => a.id === r.aircraftId).name, worn: false };
}
