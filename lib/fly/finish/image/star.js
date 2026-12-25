/**
 * The aircraft one flies beside. Like one's own it has a number in the scene's alpha (movers.js), so its outline is its
 * own and takes nothing from the ground that races past behind it. detailed-traffic.js names it and paints the number;
 * the number itself comes from movers.js, one picture later.
 */
export const star = { hex: null, id: 0 };

const LARGE = 0.09, STAYS = 0.06, SHY = 1.3; // of the picture's height: from here on; so long it stays; how much larger another must be
const LOW_M = 420; // below that the light of the place falls on it (light/light-pass.js), which passes over what has a number

/** items: who is drawn, `moved` those that stand elsewhere than they are (screens/visit.js). */
export function nameStar(items, heightPx) {
  let best = null, most = 0;
  for (const t of items) {
    const was = t.hex === star.hex, up = t.fleet?.groundY == null ? Infinity : t.ryd - t.fleet.groundY;
    if (t.moved || t.flags & 1 || up < LOW_M || t.fleetPx < (was ? STAYS : LARGE) * heightPx) continue;
    const size = t.fleetPx * (was ? SHY : 1);
    if (size > most) { best = t; most = size; }
  }
  star.hex = best?.hex ?? null;
}

/** 0..1: near enough to be lit in its shade like one's own, as an actor is (skylight.js HERO). */
export function liftOf(t, heightPx) {
  if (t.flags & 1) return 0;
  const x = Math.min(1, Math.max(0, (t.fleetPx / heightPx - LARGE) / 0.2));
  return x * x * (3 - 2 * x);
}

const STEPS = 63;
/** Both beside the seed of its paint (0..1023) in one number of the instance; fleet-material.js takes them apart again. */
export const packStar = (seed, t, heightPx) => seed + (t.hex === star.hex ? 1024 * star.id : 0) + 8192 * Math.round(STEPS * liftOf(t, heightPx));
export const STAR_VERT = `
vFleetInst.y = mod( aFleetB.y, 1024. );
vFleetMover = int( mod( floor( aFleetB.y / 1024. ), 8. ) );
vFleetLift = floor( aFleetB.y / 8192. ) / ${STEPS}.;
`;
export const STAR_DECL = 'flat varying int vFleetMover;\nflat varying float vFleetLift;\n';
/** What image/shader-gate.js and chunk.js ask a material for: its number, and whose light it has in the shade. */
export const STAR_DEFINES = { FLY_MOVER: 'vFleetMover', FLY_SHADE_AS: 'vFleetLift' };
