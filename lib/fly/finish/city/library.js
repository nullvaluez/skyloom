import { useFlyStore } from '@/stores/fly-store';
import { openTexturePack } from '../texture-pack.js';
import { nightPalette } from '../land/night-palette.js';
import { curveAt, solarHour } from '../../night-rhythm.js';
import { architectureRegion } from '../../living-regions.js';
import { FAMILIES, ROOFS, familiesIn, sheetsOf } from './families.js';
import { familiesOfLook, lookNear } from './blocks/looks.js';
import { regionKey } from './region.js';
import { newYear, zoneOf } from './new-year.js';
import { LIGHT_WALLS_ON } from './request.js';
import { createShine } from './shine.js';
import { Show } from './show.js';
import { placesAt, signsNear } from './signs.js';
import { CITY_UNIFORMS as U, writeFamilies, writeRegion } from './uniforms.js';

const FOCUS_SEC = 0.8; // facades sharpen from their mean colour, they never pop in
const HOLD_MS = 6000; // buildings wait this long for their facades, no longer
const SHOW_M = 7000; // so near a place with screens they run
const REGION_SEC = 9; // the surveyed horizon changes over to a new region one house after another

// Share of lit windows by solar hour. A window has its own threshold, so they go out one at a time.
const OFFICES = [[0, 0.22], [2, 0.1], [5, 0.08], [7, 0.35], [9, 0.7], [17, 0.75], [18, 0.72], [20, 0.62], [22, 0.36], [24, 0.22]];
const HOMES = [[0, 0.32], [2, 0.08], [5, 0.06], [6.5, 0.3], [8, 0.16], [16, 0.12], [17, 0.25], [18.5, 0.45], [20.5, 0.62], [22.5, 0.56], [24, 0.32]];
const COOL_HOMES = { japan: 0.4, hongkong: 0.5, 'east-asia': 0.5, tropical: 0.5, africa: 0.4, arid: 0.4, latam: 0.3, mediterranean: 0.16, paris: 0.07, london: 0.08, europe: 0.09 }; // kitchens and stairs under fluorescent light
const SHOPS = [[0, 0.25], [5, 0.15], [7, 0.6], [9, 1], [20, 1], [22, 0.6], [24, 0.25]];

const state = { ready: false, openedAt: 0, pack: null, region: null };
/** The detailed ring holds its first meshes until this is true (sat-building-engine.js). Nobody waits for a library that was never opened. */
export const facadesReady = () => state.ready || !state.openedAt || performance.now() - state.openedAt > HOLD_MS;

const deep = (rgb, by) => rgb.map((v) => v ** by); // the tone curve pales what is bright, so a lamp starts deeper than it should look

/** Brings the sheets a region shows, and no others: the roofs first, then its families. Until a sheet is there its wall has the sheet's mean colour. */
function fetchRegion() {
  const { pack, region } = state;
  if (!pack || !region) return;
  state.ready = false;
  const look = state.look; // the sheets of a city's own look come with those of its region
  pack.request([...ROOFS, ...sheetsOf([...new Set([...familiesIn(region), ...familiesOfLook(look)])])].map(pack.layer)).then(() => { if (region === state.region && look === state.look) state.ready = true; }, (error) => { console.error('[city] facade library', error); });
}

/** The sheets of the signs, once, when the first place that has any comes near. */
function fetchSigns(renderer) {
  state.signs = 'asked';
  openTexturePack('/finish/city/signs/pack.json', renderer).then((pack) => { U.uKitS.value = pack.maps.S; return pack.request(); }).then(() => { state.signs = 'here'; }, (error) => { console.error('[city] signs', error); });
}

/** Loads the facade library and keeps the material's shared uniforms: region, night, sharpness. */
export function createCityLibrary(renderer, runtime) {
  let region = null, lat = NaN, lon = NaN, show = null, asked = 0, close = false, last = null;
  const shine = createShine(runtime);
  /** The walls of light: their programme is drawn while a place that has them is near, and they come on softly. */
  const play = (dt) => {
    const time = U.uCityTime.value, geo = runtime.geo;
    if (!LIGHT_WALLS_ON || state.signs !== 'here' || !geo) return;
    if (++asked % 45 === 1) close = placesAt(geo.y, geo.x, SHOW_M).length > 0;
    const k = 1 / Math.cos((geo.y * Math.PI) / 180);
    if (!close) { time.z = 0; shine(k, 0); return; }
    show ??= new Show(renderer);
    // By the clock of the picture: a film of midnight has the ball where it hung; photo mode holds it, for it adds up many moments.
    const film = runtime.replay?.taken ? 1000 * (runtime.traffic?.shiftSec || 0) : 0, eve = last = last && useFlyStore.getState().cameraMode === 'photo' ? last : newYear((globalThis.window?.__flySunOverride ?? Date.now()) + film, zoneOf(geo.x));
    U.uCityBall.value.set(eve.down, eve.light);
    time.z = show.update(time.x, eve) ? Math.min(1, time.z + dt / FOCUS_SEC) : 0;
    shine(k, time.z);
  };
  state.openedAt ||= performance.now();
  openTexturePack('/finish/city/facades/pack.json', renderer).then((pack) => {
    U.uKitA.value = pack.maps.A;
    U.uKitD.value = pack.maps.D;
    writeFamilies(pack.layer);
    state.sheets = [ROOFS, ...FAMILIES.map((_, i) => sheetsOf([i]))].map((names) => names.map(pack.layer));
    state.pack = pack;
    fetchRegion();
  }, (error) => { console.error('[city] facade library', error); });
  runtime.city = { get ready() { return facadesReady(); }, stats: { region: null } };
  runtime.arrivals?.expect('facades', () => state.ready);

  return function update(dt) {
    const time = U.uCityTime.value;
    if (useFlyStore.getState().cameraMode !== 'photo') time.x = (time.x + dt) % 7200;
    if (state.signs === 'here' && time.y < 1) time.y = Math.min(1, time.y + dt / FOCUS_SEC);
    play(dt);
    if (state.pack) state.sheets.forEach((layers, i) => { // each family focuses when both its sheets are there
      const now = i ? U.uCityFocus.value[i - 1] : U.uCityKit.value;
      if (now >= 1 || layers.some((l) => !state.pack.arrived[l])) return;
      const next = Math.min(1, now + dt / FOCUS_SEC);
      if (i) U.uCityFocus.value[i - 1] = next; else U.uCityKit.value = next;
    });
    const geo = runtime.geo;
    if (!geo) return;
    const turn = U.uCityRegion.value;
    if (turn.z < 1) turn.z = Math.min(1, turn.z + dt / REGION_SEC);
    if (!(Math.abs(geo.y - lat) < 0.05 && Math.abs(geo.x - lon) < 0.05)) {
      const jumped = !(Math.abs(geo.y - lat) < 0.5 && Math.abs(geo.x - lon) < 0.5);
      ({ y: lat, x: lon } = geo);
      const next = regionKey(lat, lon, architectureRegion(lat, lon)), look = lookNear(lat, lon);
      if (next !== region || look !== state.look) {
        state.look = look;
        writeRegion(runtime.city.stats.region = state.region = region = next, jumped ? 1 : 0, look);
        U.uCityHome.value = COOL_HOMES[region] ?? 0.12;
        fetchRegion();
      }
      if (!state.signs && signsNear(lat, lon, region)) fetchSigns(renderer);
      const p = nightPalette(lat, lon), lamp = U.uCityLamp.value;
      lamp[0].set(...deep(p.home, 1.45), p.homeRadiance[1] * 0.8);
      lamp[1].set(...deep(p.officeWarm, 1.6), p.officeRadiance[1] * 1.15);
      lamp[2].set(...deep(p.officeCool, 1), p.officeRadiance[1] * 1.15);
      lamp[3].set(...deep(p.shop, 2), p.shopRadiance * 0.95);
      U.uCityOcc.value.w = p.officeCoolShare * 0.7;
    }
    const hour = solarHour(runtime.sun, lat);
    U.uCityOcc.value.x = curveAt(OFFICES, hour);
    U.uCityOcc.value.y = curveAt(HOMES, hour);
    U.uCityOcc.value.z = curveAt(SHOPS, hour);
  };
}
