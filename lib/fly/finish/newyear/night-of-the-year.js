/** Whether this is the night: small, for it is asked on every day. Pure. */
/** From 29 December to 1 January, 12:00 UTC. The question is asked once, when the page is opened, and a page stays open for days: whoever has it open long before the first midnight on Earth (31 December, 10:00 UTC) must not miss his own. */
export const nightOfTheYear = (nowMs) => { const d = new Date(nowMs), hours = (nowMs - Date.UTC(d.getUTCFullYear() + (d.getUTCMonth() > 5 ? 1 : 0), 0, 1)) / 3.6e6; return hours > -72 && hours < 12; };
/** The first midnight on Earth is an hour away, or there is one tonight: from now on somebody may jump to it with ten seconds left. */
export const soonMidnight = (nowMs) => nightOfTheYear(nowMs) && nightOfTheYear(nowMs - 57 * 3.6e6);

/** `?eve=40&evesound=1`: the rehearsal with its thumps and bells, for whoever decides whether the night has them. */
export function loudOf(search) { return eveOf(search) !== null && new URLSearchParams(search).get('evesound') === '1'; }

/** `?eve=40`: forty seconds to midnight at the place one is over, whatever the day; below zero after it. null: the real clock. */
export function eveOf(search) { const v = new URLSearchParams(search).get('eve'); return v !== null && v !== '' && Number.isFinite(+v) ? +v : null; }
