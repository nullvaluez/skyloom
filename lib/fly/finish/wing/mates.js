import { AIRFRAMES } from '../flight/airframes.js';

/**
 * Who flies with whom, by hangar id: a fighter beside a fighter of another shape, a warbird beside a warbird, two fighters
 * as the escort of a bomber, and beside an airliner never one: there it is a business jet.
 */
const MATES = {
  fighter: 'military', military: 'fighter', shrike: 'f35', f35: 'shrike', bane: 'fighter', 'flying-wing': 'fighter',
  'warbird-prop': 'warbird-prop', 'warbird-jet': 'warbird-jet', prop: 'prop', glider: 'prop',
  bizjet: 'bizjet', airliner: 'bizjet', cargo: 'bizjet', c17: 'bizjet', concorde: 'warbird-jet',
};
export const mateOf = (id) => MATES[id] ?? 'military';

/** Beside an aircraft of the same type he comes in a paint of his own; a plain one, so that the hull needs no program of its own. */
const PAINTS = {
  'warbird-prop': { hull: '#3f4a36', trim: '#d9d4c4', accent: '#c4452e' },
  'warbird-jet': { hull: '#c6c9cb', trim: '#23405f', accent: '#d8a23a' },
  prop: { hull: '#e9e6dc', trim: '#a5342a', accent: '#a5342a' },
  bizjet: { hull: '#e8e9e8', trim: '#1f3a55', accent: '#b98b3c' },
};
export const paintOfMate = (id) => PAINTS[id] ?? null;

const made = new Map();
/**
 * His airframe: the row of the type, with an engine and a limit never weaker than those of the aircraft he keeps up with.
 * A Skylark that tows a sailplane flies as slowly as one.
 */
export function airframeOf(id, beside) {
  const key = `${id}/${beside}`;
  let F = made.get(key);
  if (!F) {
    const own = AIRFRAMES[id];
    const led = AIRFRAMES[beside] ?? own;
    const wants = (led.eng === 'ab' ? led.wet : led.dry ?? 0) / led.m;
    const has = (own.eng === 'ab' ? own.wet : own.dry) / own.m;
    const more = Math.max(1, ((own.eng === 'ab' ? 1.25 : 2) * wants) / has);
    F = Object.freeze({
      ...own, dry: own.dry * more, p: (own.p ?? 0) * more, wet: (own.wet ?? 0) * more, ne: Math.max(own.ne, 1.05 * led.ne), nmax: Math.max(own.nmax, led.nmax), nhi: undefined, psm: 0,
      ias: { ...own.ias, slow: Math.min(own.ias.slow, led.ias.slow) }, clm: Math.max(own.clm, led.clm * (own.m / own.S) / (led.m / led.S)), over: undefined,
    });
    made.set(key, F);
  }
  return F;
}
