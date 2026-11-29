import { pinned } from './fly-pins.js';
import { COCKPIT_CRAFT } from './fly-constants.js';

/*
 * COCKPIT_CRAFT (FLY_LOUNGE_COCKPITS_60FPS.md, Phase 3): the three benchmark
 * decks. The flag block in fly-constants.js carries only `enabled`; the
 * tunables live here, under the pinned block, so a pin such as
 * `window.__flyCockpitCraftOverride = { enabled:true, decks:{ f35:false } }`
 * can switch one benchmark off for one page load.
 *
 * Off (the shipped default) every aircraft runs its existing builder. On, only
 * the three benchmark ids below take their craft deck; the other ten decks are
 * untouched until the benchmarks are approved.
 */
export const COCKPIT_CRAFT_DEFAULTS = Object.freeze({
  // aircraft id (lib/fly/player-aircraft.js) -> benchmark deck
  decks: Object.freeze({ airliner: 'stratoliner', 'warbird-prop': 'mustang', f35: 'f35' }),
  // Baked contact shadow: the darkest a vertex may become (multiplier).
  aoFloor: .46,
  // Hand-contact wear: the most a worn vertex moves toward its bare tone.
  wearMax: .42,
  // Geometry budget (scripts/gate-cockpit-craft.cjs). A craft deck adds at
  // most this share of its base deck's triangles, and no draws or pivots:
  // it may only use finishes its builder already batches.
  budget: Object.freeze({ triangleShare: .30, addedDraws: 0, addedPivots: 0 }),
});

// Finishes the bake may darken or wear. Glass, faces, lettering and the HUD
// keep their colour so symbology and instrument textures are untouched.
export const CRAFT_FINISHES = Object.freeze(['paint','rubber','alloy','cloth','leather','suit','belt']);

const linear = hex => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => {
    const c = v / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
};

/**
 * Bake contact shadows and hand-contact wear into vertex colours, in place.
 * parts: non-indexed geometries with position and (linear) color attributes.
 * shade: [x,y,z,radius,depth]; wear: [x,y,z,radius,'#bare',amount=1].
 * Pure arithmetic on the attribute arrays; runs only for a selected craft deck.
 */
export function bakeCockpitCraft(parts, shade, wear, cfg = COCKPIT_CRAFT_DEFAULTS) {
  if (!shade.length && !wear.length) return;
  const floor = cfg.aoFloor, wearMax = cfg.wearMax;
  const tones = wear.map(([x, y, z, r, hex, amount = 1]) => [x, y, z, r, linear(hex), wearMax * Math.min(1, amount)]);
  for (const g of parts) {
    const p = g.attributes.position?.array, c = g.attributes.color?.array;
    if (!p || !c) continue;
    for (let i = 0, n = p.length / 3; i < n; i++) {
      const x = p[3*i], y = p[3*i+1], z = p[3*i+2];
      let ao = 1, w = 0, tone = null;
      for (const [sx, sy, sz, r, depth] of shade) {
        const q = (x-sx)**2 + (y-sy)**2 + (z-sz)**2;
        if (q >= r*r) continue;
        const f = 1 - Math.sqrt(q) / r;
        ao *= 1 - depth * f * f;
      }
      for (const [sx, sy, sz, r, rgb, most] of tones) {
        const q = (x-sx)**2 + (y-sy)**2 + (z-sz)**2;
        if (q >= r*r) continue;
        const t = most * (1 - Math.sqrt(q) / r);
        if (t > w) { w = t; tone = rgb; }
      }
      if (ao === 1 && !tone) continue;
      ao = Math.max(floor, ao);
      for (let j = 0; j < 3; j++) {
        const v = c[3*i+j];
        c[3*i+j] = (tone ? v + (tone[j] - v) * w : v) * ao;
      }
    }
    g.attributes.color.needsUpdate = true;
  }
}

export const cockpitCraft = () => pinned(COCKPIT_CRAFT, '__flyCockpitCraftOverride');

export function cockpitCraftOn() {
  return cockpitCraft().enabled === true;
}

/** The resolved tunables: defaults with the pinned block merged over them. */
export function cockpitCraftConfig() {
  const block = cockpitCraft();
  return {
    ...COCKPIT_CRAFT_DEFAULTS,
    ...block,
    decks: { ...COCKPIT_CRAFT_DEFAULTS.decks, ...(block.decks || null) },
  };
}

/**
 * The benchmark deck that replaces `aircraftId`'s builder, or null. Null when
 * the flag is off, when the id is not a benchmark, or when the pin disables
 * that one deck (`decks:{ airliner:false }`).
 */
export function cockpitCraftDeck(aircraftId) {
  if (!cockpitCraftOn()) return null;
  const deck = cockpitCraftConfig().decks[aircraftId];
  return typeof deck === 'string' ? deck : null;
}
