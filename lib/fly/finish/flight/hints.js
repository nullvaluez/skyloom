import { clamp, smooth } from './core.js';

/**
 * The keys a pilot does not find alone, each said in the moment it would help, a few times in a life, and never
 * again once he has used it. `when` reads m: seconds of flight without a hand (`calm`), in the seat (`seated`),
 * of a full pull (`pulling`), of a wing that has stopped flying (`stalled`), and since something worth seeing
 * again (`wow`). `used` is what tells that the key is known.
 */
export const HINTS = [
  { id: 'stall', key: 'W', pad: 'Stick', text: 'Nose down: the wing has stopped flying', times: 4, rest: 15, when: (m) => m.stalled > 0.5, used: () => false },
  { id: 'again', key: 'R', pad: 'View', text: 'Watch that again', times: 3, rest: 20, when: (m) => m.wow > 1.6 && m.wow < 6, used: (m) => m.film },
  { id: 'through', key: '5', text: 'See through the aircraft', times: 3, when: (m) => m.seated > 5 && m.seat?.through === 'ready', used: (m) => m.seat?.through === 'open' },
  { id: 'panel', key: 'Z', pad: 'R3', text: 'Hold to read the instruments', times: 2, when: (m) => m.seated > 7, used: (m) => m.s.view.inside && m.seat?.zoom > 0.5 },
  { id: 'tight', key: 'Space', pad: 'LT', text: 'Brake in a pull: the tightest turn there is', times: 2, when: (m) => m.pulling > 2.5, used: (m) => m.s.highG > 0.6 },
  { id: 'views', key: 'V', pad: 'Y', text: 'The other cameras', times: 2, when: (m) => m.calm > 18, used: (m) => m.s.view.id !== 'chase' && !m.film },
  { id: 'crew', key: 'C', pad: 'B', text: 'Let a film crew fly along', times: 2, when: (m) => m.calm > 50, used: (m) => m.crew },
];
const KEY = 'fly-flight-hints-v1';
const REST = 45; // s between two of them, unless a hint cannot wait

export function createHints() {
  let said = {};
  try { said = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') ?? {}; } catch { /* blocked or damaged: say them once more */ }
  const keep = (id, n) => {
    said[id] = n;
    try { globalThis.localStorage?.setItem(KEY, JSON.stringify(said)); } catch { /* this session only */ }
  };
  const m = { calm: 0, seated: 0, pulling: 0, stalled: 0, wow: Infinity, film: false, crew: false, s: null, seat: null };
  let since = REST - 12; // the first one may come after twelve seconds
  let thrill = 0;
  let shown = null;
  return {
    /** free: nobody else teaches or times the pilot. film, crew: a replay runs, the director films. */
    update(s, dt, { prompts, seat, film, crew, free }) {
      if (!prompts || !dt) return;
      const hand = Math.max(Math.abs(s.stick.x), Math.abs(s.stick.y)) > 0.1;
      m.s = s;
      m.seat = seat;
      m.film = film;
      m.crew = crew;
      m.calm = hand || film || crew || s.grounded ? 0 : m.calm + dt;
      m.seated = s.view.inside ? m.seated + dt : 0;
      m.pulling = Math.abs(s.stick.y) > 0.9 && s.n > 4 ? m.pulling + dt : 0;
      m.stalled = s.stall > 0.6 && !s.grounded ? m.stalled + dt : 0;
      // Low, fast and hard at once: the moments people want to see again.
      const now = 0.8 * smooth(260, 40, Math.min(s.agl, 2 * s.near)) + 0.5 * smooth(5, 9, s.n) + 0.4 * s.reheat + 0.3 * smooth(180, 320, s.tas) - (s.grounded ? 9 : 0);
      thrill = clamp(thrill + (now > 1 ? dt : -0.7 * dt), 0, 1.8);
      if (thrill > 1.5) m.wow = 0;
      else m.wow += dt;
      since += dt;
      for (const h of HINTS) if ((said[h.id] ?? 0) < h.times && h.used(m)) {
        keep(h.id, h.times);
        if (shown === h.id) prompts.drop('hint');
      }
      if (!free || film || crew) {
        if (shown) prompts.drop('hint');
        shown = null;
        return;
      }
      const [h] = HINTS.filter((x) => (said[x.id] ?? 0) < x.times && x.when(m) && since > (x.rest ?? REST)).sort((a, b) => (said[a.id] ?? 0) - (said[b.id] ?? 0));
      if (!h) return;
      since = 0;
      shown = h.id;
      keep(h.id, (said[h.id] ?? 0) + 1);
      prompts.push({ id: 'hint', key: h.key, pad: h.pad, text: h.text, priority: 3, ttlMs: 6000 });
    },
  };
}
