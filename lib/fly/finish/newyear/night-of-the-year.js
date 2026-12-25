/** Whether this is the night: small, for it is asked on every day. Pure. */
/** From 31 December, 10:00 UTC, to 1 January, 12:00 UTC, it is about to be midnight somewhere, or has just been. */
export const nightOfTheYear = (nowMs) => { const d = new Date(nowMs), hours = (nowMs - Date.UTC(d.getUTCFullYear() + (d.getUTCMonth() > 5 ? 1 : 0), 0, 1)) / 3.6e6; return hours > -14 && hours < 12; };

/** `?eve=40`: forty seconds to midnight at the place one is over, whatever the day; below zero after it. null: the real clock. */
export function eveOf(search) { const v = new URLSearchParams(search).get('eve'); return v !== null && v !== '' && Number.isFinite(+v) ? +v : null; }
