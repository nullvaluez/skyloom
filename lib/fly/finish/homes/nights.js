/** The nights of the year on which people stay up. ms: UTC. Pure. */

/** From noon on 24 December to noon on the 26th by the place's own sun: strings of light burn through the night as in all these weeks, and candles stand in the windows. */
export const holyNight = (ms, lon) => { const h = (ms + lon * 240000 - Date.UTC(new Date(ms).getUTCFullYear(), 11, 24, 12)) / 3600000; return h > 0 && h < 48; };
/** The night the year turns, by the clocks of the place: from six in the evening until three hardly anybody sleeps. hours: ahead of Greenwich. */
export const yearsNight = (ms, hours) => { const d = new Date(ms + hours * 3600000), m = d.getUTCMonth(), day = d.getUTCDate(), h = d.getUTCHours(); return (m === 11 && day === 31 && h >= 18) || (m === 0 && day === 1 && h < 3); };
