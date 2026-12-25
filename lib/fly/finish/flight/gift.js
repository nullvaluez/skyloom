import { rollSpeed } from './state.js';

/**
 * A flight worth a film is offered one: after a landing, a trap, a medal, in a low sun, after a wild stretch. One
 * sentence for a few seconds, in the first quiet moment; meanwhile the replay key opens the short film (reel.js)
 * instead of the last seconds.
 */
const STANDS = 10; // s the sentence stands
const REST = 150; // s between two of them
const AGAIN = 600; // s before the same thing is worth one again
const ENOUGH = 45; // s of flight on record
const GOLD = [-0.045, 0.11, 70]; // the height of the sun, from and to, and s flown in that light
const WILD = 28; // s of low, fast and hard flight, a long one is worth less than it lasts
const KEY = 'fly-flight-landed-v1';
const CALM = [2.5, 1]; // s without a hand before it is said, in the air and on the wheels

export function createGift({ recording, replay }) {
  const last = {}; // what for -> when
  let now = 0;
  let told = -REST;
  let ends = null; // s until the sentence goes
  let wish = null; // { id, text }: worth a film, and no quiet moment yet
  let quiet = 0;
  let gold = 0;
  let wild = 0;
  let landing = null;
  const want = (id, text) => { if (now - (last[id] ?? -AGAIN) >= AGAIN && !(wish && ['landing', 'medal'].includes(wish.id))) wish = { id, text }; };
  const close = (prompts) => {
    prompts?.drop('gift');
    ends = null;
    if (replay.offer?.gift) replay.offer = null;
  };
  /** The first landing of a pilot has a name of its own. */
  const landed = () => {
    let first = false;
    try {
      first = !globalThis.localStorage?.getItem(KEY);
      globalThis.localStorage?.setItem(KEY, '1');
    } catch { /* blocked: just a landing */ }
    want('landing', first ? 'Your first landing, as a film' : 'This landing, as a film');
  };

  return {
    /** thrill: 0 to 3, what the moment is worth (reel.js); sun: its direction; free: nobody else has the pilot's eyes. */
    update(s, dt, { prompts, thrill, sun, free }) {
      now += dt;
      const film = replay.state !== 'off';
      for (const e of film ? [] : s.events) {
        if (e.type === 'touchdown') landing = e;
        if (e.type === 'liftoff' || e.type === 'rewind') landing = null;
        if (e.type === 'trap') want('landing', e.wire ? `Wire ${e.wire}, as a film` : 'This trap, as a film');
        if (e.type === 'run-finish' && e.medal) want('medal', `${e.name ?? 'This run'}, ${e.medal}, as a film`);
      }
      if (film || !free) {
        quiet = 0;
        if (ends != null) close(prompts);
        return;
      }
      const still = s.grounded && rollSpeed(s) < 1; // rolling, the same key is reverse thrust
      if (landing && still) {
        landing = null;
        landed();
      }
      if (!s.grounded && sun && sun[1] > GOLD[0] && sun[1] < GOLD[1]) gold += dt;
      if (gold > GOLD[2]) {
        gold = 0;
        want('sun', sun[0] < 0 ? 'This sunset, as a film' : 'This sunrise, as a film');
      }
      wild = Math.max(0, wild + (thrill > 1 ? dt : -0.15 * dt));
      if (wild > WILD) {
        wild = 0;
        want('wild', 'That ride, as a film');
      }

      quiet = still || (!s.grounded && s.n < 1.8 && Math.abs(s.stick.x) < 0.3 && Math.abs(s.stick.y) < 0.3) ? quiet + dt : 0;
      if (ends != null && ((ends -= dt) < 0 || (s.grounded && !still))) close(prompts);
      if (!wish || quiet < CALM[+still] || now - told < REST || recording.t1 - recording.t0 < ENOUGH) return;
      told = last[wish.id] = now;
      ends = STANDS;
      replay.offer = { reel: true, gift: wish.id };
      prompts?.push({ id: 'gift', key: 'R', pad: 'View', text: wish.text, priority: 6, ttlMs: 1000 * STANDS }); // before what a ship offers next (physics/ship/offers.js)
      wish = null;
    },
  };
}
