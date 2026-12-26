import { Color, DataArrayTexture, Vector2, Vector3, Vector4 } from 'three';
import { frontsOf } from './blocks/looks.js';
import { FAMILIES, ROOFS, ROOF_SETS, familiesOf, roofSetOf, tonesOf } from './families.js';
import { SHEETS } from './signs.js';

const nothing = new DataArrayTexture(new Uint8Array(4), 1, 1, 1); // until the signs of a place are fetched
nothing.needsUpdate = true;
const vectors = (n) => Array.from({ length: n }, () => new Vector4());
/** Shared by every building material (material.js). library.js keeps them. */
export const CITY_UNIFORMS = {
  uCitySnow: { value: 0 }, // how white the ground is here by the season (HomesLayer.jsx writes it)
  uKitA: { value: null }, uKitD: { value: null },
  uKitS: { value: nothing }, uCitySign: { value: SHEETS.map((s) => new Vector4(...s)) }, // signs.js
  uCityShow: { value: null }, // what runs on the walls of light (show.js)
  uCityBall: { value: new Vector2(0, 0.12) }, // the ball over Times Square (new-year.js): metres it has come down, how bright it burns
  uCityTime: { value: new Vector3(0, 0, 0) }, // seconds, how far the signs' sheets have come 0..1, how far the walls of light are on
  uFam: { value: vectors(FAMILIES.length * 4) },
  uRoof: { value: new Float32Array(ROOFS.length) }, // pack layer of each roof surface
  uCityFocus: { value: new Float32Array(FAMILIES.length) }, // a family's sheets: 0 their mean colours .. 1 full sharpness, so facades focus instead of popping in
  // The surveyed horizon draws from the region: four families for each [height band * 8 + kind], eight wall paints, linear, and a roof set.
  // Twice, the region before and this one behind it: house by house the horizon changes over as uCityRegion.z runs from 0 to 1.
  uCityPick: { value: vectors(48) },
  uCityTone: { value: Array.from({ length: 16 }, () => new Color()) },
  uCityRegion: { value: new Vector3(0, 0, 1) }, // roof set before, now, share that has changed
  uCityRoofs: { value: ROOF_SETS.map((s) => new Vector4(...s)) }, // roof surfaces: pitched, dark flat, light flat, red
  uCityKit: { value: 0 }, // the same for the roofs
  uCityMip: { value: 1 }, // exp2 of the frame's mip bias
  uCityOcc: { value: new Vector4(0.4, 0.4, 1, 0.33) }, // share of lit offices, homes, shops; share of cool offices
  uCityHome: { value: 0.12 }, // share of homes with cool white lamps
  uCityLamp: { value: vectors(4) }, // home, office warm, office cool, shop: linear rgb, radiance
  uCityCrown: { value: ['#5f9dff', '#ff5a3c', '#4ce0b4', '#b07bff'].map((c) => new Color(c)) }, // the few towers with a colour of their own
};

/** Family rows of the uniform table; `layer` maps a pack layer name to its index. */
export function writeFamilies(layer) {
  FAMILIES.forEach((f, i) => {
    const u = CITY_UNIFORMS.uFam.value;
    u[i * 4].set(f.bay, f.storey, layer(`${f.name}-shaft`), Math.max(0, layer(`${f.name}-trim`)));
    u[i * 4 + 1].fromArray(f.glass);
    u[i * 4 + 2].fromArray(f.belt);
    u[i * 4 + 3].set(f.window[0], f.window[1], f.window[2], f.use);
  });
  ROOFS.forEach((r, i) => { CITY_UNIFORMS.uRoof.value[i] = layer(r); });
}

/** A new region for the horizon; at once, or beginning at a share of 0 that library.js moves on. */
export function writeRegion(region, at = 1, look = null) {
  const { uCityPick: { value: pick }, uCityTone: { value: tone }, uCityRegion: { value: now } } = CITY_UNIFORMS;
  for (let i = 0; i < 24; i++) pick[i].copy(pick[24 + i]);
  for (let i = 0; i < 8; i++) tone[i].copy(tone[8 + i]);
  now.set(now.y, roofSetOf(region), at);
  (look?.walls ?? tonesOf(region)).slice(0, 8).forEach((hex, i) => tone[8 + i].set(hex));
  for (let band = 0; band < 3; band++) for (let kind = 0; kind < 8; kind++) {
    const ids = frontsOf(look, kind, band) ?? familiesOf(region, kind, band);
    pick[24 + band * 8 + kind].fromArray([0, 1, 2, 3].map((k) => ids[Math.floor((k + 0.5) / 4 * ids.length)]));
  }
}
writeRegion('manhattan');
