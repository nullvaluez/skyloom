import { WILD_COVER_ON } from '../wild-earth.js';

/** What a worker request that needs land cover carries while WILD_COVER is on: use our own cached route (world-cover.js). */
export const coverRequest = () => (WILD_COVER_ON ? { landCover: true } : null);
