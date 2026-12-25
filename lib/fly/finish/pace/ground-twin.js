import { AddEquation, Color, ConstantAlphaFactor, CustomBlending, MeshStandardMaterial, OneMinusConstantAlphaFactor } from 'three';
import { cinemaOn } from '../../cinema-policy';
import { FINISH_PACE_ON } from '../../finish-line.js';
import { dressGround } from '../../r25-ground';
import { stylizedEarthOn } from '../../stylized-earth';

/**
 * The ground in its first seconds.
 *
 * On a card that has never seen it the ground program links for half a minute:
 * the compiler's time grows with the square of the instructions, and the ground
 * has more than any other program. Its twin is the same material with the parts
 * left out that show close up (earth-surface-material.js, `rich`): the sea as
 * it looks from afar, no rock and snow relief, no scans. It links in a tenth of
 * the time, so the curtain waits for that. When the full program is there, each
 * tile fades from one to the other: both are drawn for a moment, the full one
 * over the twin with a constant alpha, so neither text knows of the other.
 */
export const groundTwinOn = () => FINISH_PACE_ON && cinemaOn() && stylizedEarthOn();
const FADE_MS = 900;

/** The twin of a tile's material. It reads the same photo, relief and crossfade as the tile, live. */
export function groundTwin(source) {
  const m = new MeshStandardMaterial({ map: source.map, side: source.side, transparent: source.transparent, opacity: source.opacity, alphaTest: source.alphaTest,
    roughness: source.roughness, metalness: source.metalness, fog: source.fog, toneMapped: source.toneMapped, depthTest: source.depthTest, depthWrite: source.depthWrite });
  m.userData.groundTwin = true;
  if (source.userData.__lodFade) m.userData.__lodFade = source.userData.__lodFade;
  dressGround(m);
  const key = m.customProgramCacheKey;
  m.customProgramCacheKey = function () { return `${key.call(this)}|twin`; };
  const mine = m.userData.__r25Ground, theirs = source.userData.__r25Ground;
  if (mine && theirs) for (const k of ['uR25Relief', 'uR25HasRelief', 'uR25TileXf']) mine[k] = theirs[k];
  return m;
}

const fading = new Map(), BLACK = new Color(0, 0, 0); // material -> its share
/**
 * Once for a renderer. The blend of a fading tile is set behind three's back:
 * three builds another program for a material that blends (OPAQUE), and for the
 * ground that would be the half minute again, in the middle of a flight.
 */
export function installFades({ state }) {
  const set = state.setMaterial;
  state.setMaterial = function fadedMaterial(material, ...rest) {
    set.call(state, material, ...rest);
    if (fading.size !== 0 && fading.has(material)) state.setBlending(CustomBlending, AddEquation, ConstantAlphaFactor, OneMinusConstantAlphaFactor, null, null, null, BLACK, fading.get(material));
  };
}

/** Draws `material` over what lies there, from nothing to all of it, then calls done(). Returns a function that ends it at once; its step() is called every frame. */
export function fadeOver(material, done) {
  const t0 = performance.now();
  let timer = 0;
  const end = () => { if (!timer) return; clearTimeout(timer); timer = 0; fading.delete(material); done(); };
  timer = setTimeout(end, FADE_MS);
  end.step = () => { const x = Math.min(1, (performance.now() - t0) / (FADE_MS - 60)); fading.set(material, x * x * (3 - 2 * x)); };
  end.step();
  return end;
}
