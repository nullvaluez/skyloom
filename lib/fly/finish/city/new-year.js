/**
 * New Year's Eve on the squares made of light, by the real clock of the place. From 26 December the ball on the corner
 * tower of Times Square burns; in the last minute of the year it comes down its mast, the walls of light count the
 * seconds, and then they show the year. A quiet present for whoever is there. Pure.
 */
export const DROP_M = 26; // how far the ball comes down (worker/light-walls.js builds its mast)
const HOUR = 3600, DAY = 24 * HOUR;
const AFTER_S = 1800, BACK_S = 120; // so long it stays down and the walls hold the year; so long it takes back up

/** Hours a place is ahead of Greenwich in winter: near enough for the places of signs.js. */
export const zoneOf = (lon) => (lon > 124 ? 9 : lon > 104 ? 8 : Math.round(lon / 15));

/**
 * nowMs: Date.now(). to: seconds to the nearest midnight on which a year begins there, below 0 after it; year: that year;
 * down: metres the ball has come down; light: how bright it burns, 1 on an evening before the last.
 */
export function newYear(nowMs, zone) {
  const here = new Date(nowMs + zone * HOUR * 1000), year = here.getUTCFullYear() + (here.getUTCMonth() < 6 ? 0 : 1), to = (Date.UTC(year, 0, 1) - here) / 1000;
  const down = to > 60 || to < -AFTER_S - BACK_S ? 0 : to > 0 ? 1 - to / 60 : to > -AFTER_S ? 1 : 1 + (to + AFTER_S) / BACK_S;
  const light = to > 6 * DAY || to < -DAY ? 0.12 : to > 60 || to < -AFTER_S ? 1 : 2.2;
  return { to, year, down: down * DROP_M, light };
}
