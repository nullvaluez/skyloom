import { FINISH_PACE_ON } from '../../finish-line.js';

/**
 * Nobody makes the graphics process wait for the card.
 *
 * All drawing of the page, all its canvases and the browser's own picture go through one thread of the graphics process. Two things stopped it until the
 * card was through with everything it had been given: a ground photo that came from a 2D canvas in the card's memory (up to 37 ms each, ten and more a
 * second in a turn), and the HUD's meter reading the picture back (up to 56 ms, eight times a second). Pictures of 50 to 100 ms were made of these.
 * photos: raster-cache.js, meter: ../screens/hud-luma.js. For review both can be switched in the running game: window.__flyPace.quiet.
 */
export const quiet = { photos: FINISH_PACE_ON, meter: FINISH_PACE_ON };
