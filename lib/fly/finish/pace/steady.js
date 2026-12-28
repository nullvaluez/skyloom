import { FINISH_STEADY_CFG, FINISH_STEADY_ON } from '../../finish-line.js';

/** Which cures of FINISH_STEADY work, asked anew in every picture: tools turn them over in a running page (window.__flyPace.steady), so that both arms fly in turn. */
export const steady = Object.fromEntries(Object.keys(FINISH_STEADY_CFG).filter((k) => k !== 'enabled').map((k) => [k, FINISH_STEADY_ON && FINISH_STEADY_CFG[k] !== false]));
