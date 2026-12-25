import { mercatorScale } from '../../../coords.js';
import { CARRIER, Deck } from '../deck.js';
import { nearestWater, placeOf, shipNear } from './places.js';

const RAD = Math.PI / 180;
const LOST = 42000; // m from its water at which the ship is let go
const AWAY = 14000; // m: further off nobody sees it take up a new course, nor from BEHIND him when it is that far
const BEHIND = 4500;
const SHORT = 900; // m short of its named place it begins: whoever jumps there or comes from the land has it ahead
const PAST = 1500; // m beyond it: then it begins again as soon as nobody looks, so that it is never 3 km from where somebody jumps to
const OVER = 13.8; // m/s of wind over the deck the ship aims for, 27 kt

/** The course and the speed at which the wind (m/s, toward east and south) comes down the landing strip from ahead. */
export function course(windX, windZ) {
  const wind = Math.hypot(windX, windZ), speed = Math.min(14, Math.max(5.2, OVER - wind));
  if (wind < 0.8) return { heading: null, speed };
  let best = null;
  for (let i = 0; i < 360; i++) {
    const heading = i * RAD, way = heading - CARRIER.strip.turn;
    const x = windX - Math.sin(heading) * speed, z = windZ + Math.cos(heading) * speed; // the air as the deck meets it
    const along = -(x * Math.sin(way) - z * Math.cos(way)), across = Math.abs(x * Math.cos(way) + z * Math.sin(way)), worth = along - 6 * across;
    if (!best || worth > best.worth) best = { heading, worth };
  }
  return { heading: best.heading, speed };
}
/** How the sea moves a ship of this size at a wind: heave m, pitch and roll rad. */
export const seaOf = (wind) => ({ heave: 0.25 + 0.07 * wind, pitch: (0.2 + 0.045 * wind) * RAD, roll: (0.35 + 0.07 * wind) * RAD });

/**
 * Keeps one ship at sea near the player (runtime.deck): it sails into the wind of the hour past its place and, when it
 * has gone on and nobody looks, begins again.
 */
export function createWaters(runtime) {
  let water = null;
  let wind = [0, 0];
  let wait = 0;
  function launch() {
    const { windX = 4, windZ = 2 } = runtime.sky ?? {};
    wind = [windX, windZ];
    const u = Math.hypot(windX, windZ), { heading, speed } = course(windX, windZ), h = heading ?? 5.2, [x, z] = placeOf(water), back = SHORT * mercatorScale(water.lat);
    runtime.deck = Object.assign(new Deck({ x: x - Math.sin(h) * back, z: z + Math.cos(h) * back, heading: h, speed, ...seaOf(u) }), { water });
  }
  return {
    get water() { return water; },
    /** unseen(deck): whether it lies outside the picture. */
    update(dt, pos, unseen) {
      if ((wait -= dt) > 0 && !runtime.worldLoading) return;
      wait = 1;
      const near = nearestWater(pos);
      if (near.metres > LOST) { water = null; delete runtime.deck; return; }
      if (near.water !== water) { if (!shipNear(pos)) return; water = near.water; launch(); return; }
      const { deck } = runtime, away = Math.hypot(deck.pos.x - pos.x, deck.pos.z - pos.z) / deck.k, [x, z] = placeOf(water), past = ((deck.pos.x - x) * deck.ahead.x + (deck.pos.z - z) * deck.ahead.z) / deck.k;
      const { windX = wind[0], windZ = wind[1] } = runtime.sky ?? {};
      const turned = Math.hypot(windX - wind[0], windZ - wind[1]) > Math.max(1.5, 0.3 * Math.hypot(...wind));
      if ((turned || past > PAST) && (away > AWAY || runtime.worldLoading || (away > BEHIND && unseen(deck)))) launch();
      else if (past > water.clear - 1200 && deck.speed > 0) deck.slow(Math.max(0, deck.speed - 0.4)); // somebody stays on her: she heaves to before the shallows
    },
    dispose() { delete runtime.deck; },
  };
}
