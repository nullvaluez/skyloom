import { FINISH_PACE_ON } from '../../finish-line.js';
import { budgetK } from '../../harness-budget.js';

/**
 * Buildings past the detailed ring stand on a coarse height first and settle
 * on the drawn ground in the background, within a time limit a frame that was
 * used up in every frame of a flight. What they settle on stays the same; in
 * flight they take longer to get there, behind the curtain they do not.
 */
export const farGroundShare = () => (FINISH_PACE_ON && budgetK() <= 1 ? 0.3 : 1);
