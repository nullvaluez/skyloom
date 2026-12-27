import { isAirliner } from '../aircraft/airliners.js';

/** The order of the hangar's line of shapes once the airliners stand in it: by kind, and in each from small to large. */
const KINDS = [
  ['Fighters', ['warbird-prop', 'warbird-jet', 'military', 'f35', 'fighter', 'shrike']],
  ['Light', ['glider', 'prop', 'bizjet', 'business']],
  ['Airliners', ['crj', 'ejet', 'a220', 'a320', 'b737', 'b757', 'b767', 'airliner', 'b787', 'a330', 'a350', 'b777', 'concorde']],
  ['Heavy', ['c17', 'flying-wing', 'bane', 'cargo']],
];
/** fleet: PLAYER_AIRCRAFT. [{ kind, list }]; without the airliners one group without a name, as it was. Whoever is in no list comes last. */
export function fleetGroups(fleet) {
  if (!fleet.some((a) => isAirliner(a.id))) return [{ kind: null, list: fleet }];
  const known = new Map(fleet.map((a) => [a.id, a])), groups = KINDS.map(([kind, ids]) => ({ kind, list: ids.map((id) => known.get(id)).filter(Boolean) }));
  const rest = fleet.filter((a) => !KINDS.some(([, ids]) => ids.includes(a.id)));
  return rest.length ? [...groups, { kind: 'Others', list: rest }] : groups;
}
export const inOrder = (fleet) => fleetGroups(fleet).flatMap((g) => g.list);
