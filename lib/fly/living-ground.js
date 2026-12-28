/**
 * LIVING WORLD (GROUND) — the seam between the GROUND workstream and the
 * Enhanced aerial pass (components/fly/AerialPerspective.jsx). Two blocks:
 *
 *   NIGHT_LIGHTS  lib/fly/night-lights-atlas.js  city lights from altitude
 *   GROUND_MIST   lib/fly/ground-mist.js         valley mist
 *
 * Both are drawn where the aerial pass already knows each ground pixel's world
 * position, true height and the air in front of it, and both act on the
 * GROUND radiance before that air is applied, so lights and mist are hazed,
 * curved and faded by exactly the law the terrain is:
 *
 *   ground = terrain (the scene buffer); emit = night lights (own fades)
 *   mist:   ground = ground*T + mistLight*(1-T);  emit *= T
 *   air:    lit = ground*airT + inscatter ...;  lit += emit*airT
 *
 * Both read one terrain grid around the aircraft (ground-mist.js GroundField):
 * the mist pools in its basins, and the lights stay on its surface.
 *
 * TEXT. livingGroundAerial() PATCHES the built Enhanced text (after PHYS_SKY
 * and TRUE_SCALE, whose anchors it leaves intact) with exact, single-match
 * substitutions that THROW on a miss (the R25 swapExact rule). With both
 * blocks off it returns its input unchanged, the effect gains no uniforms and
 * update() never reaches this module: flag off is the previous program, key
 * and frame, and nothing is fetched or sampled.
 *
 * RUNTIME. The atlas and the field need the flight (absolute position, the
 * floating-origin anchor, sun, weather, the terrain engine), which the aerial
 * effect is never handed. attachLivingGround(runtime) is that hand-off, made
 * once by whoever owns both (FLY_LIVING_WORLD.md, GROUND); until it is made,
 * both blocks draw nothing. Per-frame work happens in the effect's own
 * update(), which postprocessing calls just before the pass draws.
 */
import { WATER_DYNAMICS_ON } from './scenic-flags.js';
import { livingWorldOn, livingWorldBlock } from './living-world';
import { NIGHT_LIGHTS_GLSL, NIGHT_LIGHTS_UNIFORMS, NightLightsAtlas } from './night-lights-atlas';
import { LightPattern } from './night-lights-pattern';
import {
  GROUND_FIELD_GLSL,
  GROUND_FIELD_UNIFORMS,
  GROUND_MIST_GLSL,
  GROUND_MIST_UNIFORMS,
  GroundField,
  groundMistPhase,
  groundMistStrength,
} from './ground-mist';
import { PHYS_SKY_TEXT_ACTIVE } from './cinema-sky';
import { TWILIGHT_BALANCE_ON } from './atmosphere/twilight-balance.js';
import { cinemaOn, cinemaProfile } from './cinema-policy';
import { useFlyStore } from '../../stores/fly-store';
import { getEdgeFade } from './toy-world/world-bend';
import { mercatorScale } from './coords';
import { SAT_ROADS } from './fly-constants';
import { graphicsReviewOn } from './satellite-visuals';
import { CITY_NIGHT_ON, updateCityBearing } from './city-night.js';
// WILD EARTH (WILD_MIST): what each hour, wind and rain allow, and the mapped ground it reads.
import { WILD_MIST_ON } from './wild-earth.js';
import { WILD_MIST, WILD_MIST_UNIFORMS, disposeMistNoise, mistNoise, updateMist, wildMistLevels } from './wild/mist.js';
import { eveningShare } from './wild/mood.js';
import { CITIES } from './poi/cities.js';
import { later } from './finish/pace/later.js';

const NL_ON = livingWorldOn('NIGHT_LIGHTS');
const GM_ON = livingWorldOn('GROUND_MIST');
const NL = livingWorldBlock('NIGHT_LIGHTS');
const GM = livingWorldBlock('GROUND_MIST');
const WORLD = 40075016.68557849;
const mod = (n, d) => ((n % d) + d) % d;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** True when either block changes the Enhanced aerial program. */
export const LIVING_GROUND_ACTIVE = NL_ON || GM_ON;

/** Every uniform the patched program declares (none with both blocks off). */
export const LIVING_GROUND_UNIFORMS = LIVING_GROUND_ACTIVE
  ? { ...GROUND_FIELD_UNIFORMS, ...(NL_ON ? NIGHT_LIGHTS_UNIFORMS : {}), ...(GM_ON ? GROUND_MIST_UNIFORMS : {}) }
  : {};

/** Per-program edit results ('patched' | 'off'), for the gate and the device report. */
export const LIVING_GROUND_SHADERS = {};

// Shared by both blocks: a hash and value noise on a lattice of period n cells
// (each block's phase period is a whole number of its lattices).
const COMMON_GLSL = /* glsl */ `
float lgHash(vec2 c){vec3 q=fract(vec3(c.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float lgNoise(vec2 p,float n){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  float a=lgHash(mod(i,n)),b=lgHash(mod(i+vec2(1.,0.),n)),c=lgHash(mod(i+vec2(0.,1.),n)),d=lgHash(mod(i+1.,n));
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
`;

/** Both blocks as one function, for the aerial pass and for the finish-line sky (finish/sky/pass-glsl.js). It needs uCamPos, uGroundY, uBendCenter and uBendK. */
export const LIVING_GROUND_GLSL = `${COMMON_GLSL}${GROUND_FIELD_GLSL}${NL_ON ? NIGHT_LIGHTS_GLSL : ''}${GM_ON ? GROUND_MIST_GLSL : ''}
// LIVING WORLD (GROUND): the ground pixel before the air in front of it.
void livingGround(vec3 world,vec3 metricRay,float dXZ,float trueY,inout vec3 ground,out vec3 emit){
  emit=vec3(0.);
  ${NL_ON ? 'vec3 city;emit=nlLights(world,metricRay,dXZ,trueY,city);' : ''}
  ${GM_ON ? `gmApply(world,metricRay,${NL_ON ? 'city*uNLMist' : 'vec3(0.)'},ground,emit);` : ''}
}
`;

const MAIN = 'void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {';
const AIR = '    float transmission=livingAirTransmission(length(metricRay),uCamPos.y-uGroundY,h);\n';
const PHYS_LIT = '      vec3 lit=inputColor.rgb*apT+apS*uPskySunIllum+pskyNightAir(apDir)*(1.-apT);\n';
const PHYS_OUT = '      outputColor=vec4(lit*uR25Exposure,inputColor.a);\n';
const LIVING_OUT = '    outputColor=vec4((inputColor.rgb*transmittance+haze*(1.-transmittance))*uR25Exposure,inputColor.a);\n';

function swap(src, from, to) {
  const at = src.indexOf(from);
  if (at < 0 || src.indexOf(from, at + from.length) >= 0)
    throw new Error(`living-ground: anchor ${at < 0 ? 'missing' : 'repeated'}: ${from.trim().slice(0, 70)}`);
  return src.slice(0, at) + to + src.slice(at + from.length);
}

/**
 * The Enhanced aerial text with the GROUND blocks in it (or unchanged with
 * both off). `phys` says whether the PHYS_SKY cinema branch is in the text.
 */
export function livingGroundAerial(src, phys = PHYS_SKY_TEXT_ACTIVE) {
  if (!LIVING_GROUND_ACTIVE) {
    LIVING_GROUND_SHADERS['aerial-enhanced'] = 'off';
    return src;
  }
  let out = swap(src, MAIN, `${LIVING_GROUND_GLSL}${MAIN}`);
  out = swap(out, AIR, `${AIR}    vec3 lgGround=inputColor.rgb,lgEmit;\n    livingGround(world,metricRay,dXZ,trueY,lgGround,lgEmit);\n`);
  if (phys) {
    out = swap(out, PHYS_LIT, PHYS_LIT.replace('inputColor.rgb*apT', 'lgGround*apT'));
    // AerialPerspective's physical branch has already dissolved the ground
    // into its directional sky over uR25WorldFade. The lights' geographic
    // fade ends farther out, so adding them here without that SAME dissolve
    // draws a luminous city band on terrain which has already vanished.
    // Keep both air attenuations and the lights' own fade; only close that gap.
    const worldFade = TWILIGHT_BALANCE_ON
      ? '*(uR25Mode.x>.5?1.-smoothstep(uR25WorldFade.x,uR25WorldFade.y,dXZ):1.)'
      : '';
    out = swap(out, PHYS_OUT, `      lit+=lgEmit*apT*transmission${worldFade};\n${PHYS_OUT}`);
  }
  out = swap(
    out,
    LIVING_OUT,
    '    outputColor=vec4((lgGround*transmittance+haze*(1.-transmittance)+lgEmit*transmittance)*uR25Exposure,inputColor.a);\n'
  );
  LIVING_GROUND_SHADERS['aerial-enhanced'] = 'patched';
  return out;
}

// ---------------------------------------------------------------------------
// Runtime
// ---------------------------------------------------------------------------

/** The satellite's night lights, or null before the first dusk (finish/sky/city-light.js reads them). */
export const nightLightsAtlas = () => _atlas;

let _rt = null;
let _atlas = null;
let _pattern = null;
let _field = null;
const _s = {
  vt: NaN, // runtime.explorerVisualTime at the last frame (stops in photo mode)
  driftX: 0,
  driftZ: 0,
  fieldFade: 0,
  lastPx: NaN,
  lastPz: NaN,
  profile: null,
  top: NaN, // the mist slab's top (true m), damped
  nightK: 0,
  mist: null,
  sourceLoading: false,
};

function quiet() {
  if (NL_ON) NIGHT_LIGHTS_UNIFORMS.uNLParams.value.x = 0;
  if (GM_ON) GROUND_MIST_UNIFORMS.uGMParams.value.x = 0;
}

// The city-light atlas and its cheaper city-pool fallback must agree on who
// draws the distant lights. The governor can reach Low effects while scenery
// is still High or Medium. Keep the selected light source during that flight.
export function nightCityTier(state) {
  if (!NL_ON || !cinemaOn(state)) return state.qualityTier;
  return state.qualityPreset === 'ultra' ? 'high' : state.qualityPreset;
}

/**
 * Hand the GROUND blocks the flight runtime (FlyMode's runtime object). Call
 * once from a component that owns it; returns the detach (which also frees
 * the atlas and the field). A no-op with both blocks off.
 */
export function attachLivingGround(runtime) {
  if (!LIVING_GROUND_ACTIVE || !runtime) return () => {};
  _rt = runtime;
  return () => {
    if (_rt !== runtime) return;
    if (CITY_NIGHT_ON) runtime.nightBearing = null;
    _rt = null;
    _atlas?.dispose();
    _atlas = null;
    _pattern?.dispose();
    _pattern = null;
    _field?.dispose();
    _field = null;
    if (WILD_MIST_ON) disposeMistNoise();
    if (NL_ON) NIGHT_LIGHTS_UNIFORMS.uNLAtlas.value = NIGHT_LIGHTS_UNIFORMS.uNLPat.value = null;
    GROUND_FIELD_UNIFORMS.uGFMap.value = null;
    GROUND_FIELD_UNIFORMS.uGFMapPrev.value = null;
    GROUND_FIELD_UNIFORMS.uGFBlend.value = 1;
    quiet();
  };
}

/**
 * Per frame, from the Enhanced aerial effect's update(). `frame` is the
 * aerial pass's own feed (camera basis, FOV); `heightPx` the render height.
 */
export function updateLivingGround(frame, heightPx) {
  const rt = _rt;
  const f = rt?.flight, a = rt?.origin?.anchor;
  const state = useFlyStore.getState();
  const profile = cinemaOn(state) ? cinemaProfile().name : null;
  _s.profile = profile;
  if (!f || !a || !profile || profile.startsWith('phone') || nightCityTier(state) === 'low') {
    if (CITY_NIGHT_ON && rt?.nightBearing) rt.nightBearing=null;
    return quiet();
  }
  const now = performance.now() / 1000;
  const vt = Number.isFinite(rt.explorerVisualTime) ? rt.explorerVisualTime : now;
  const dt = Number.isFinite(_s.vt) ? Math.max(0, Math.min(0.1, vt - _s.vt)) : 0;
  _s.vt = vt;
  const k = mercatorScale(f.latDeg ?? 0);
  const agl = f.pos.y - (f.groundElev ?? 0);
  // A warp (or a respawn) moves the aircraft tens of kilometres in one frame.
  const jumped = Number.isFinite(_s.lastPx) && Math.hypot(f.pos.x - _s.lastPx, f.pos.z - _s.lastPz) > 20000;
  _s.lastPx = f.pos.x;
  _s.lastPz = f.pos.z;
  const nightWants = NL_ON ? updateNightLights(rt, f, a, frame, heightPx, k, agl, now) : false;
  if (CITY_NIGHT_ON && nightWants && _atlas) {
    updateCityBearing(rt.nightBearing ??= {},_atlas,f.pos.x,f.pos.z,k,now,dt);
  }
  const mist = GM_ON ? (_s.mist = groundMistStrength(rt.sun, rt.weather?.wx, GM)) : null;
  let steps = GM_ON ? GM.steps?.[profile] ?? 0 : 0, mistWants = !!mist && steps > 0 && mist.strength > 0.002;
  if (WILD_MIST_ON && mist) {
    mistNoise();
    // The amounts carry the strength; the noise's arrival, the field's own fade and a lit city's clarity stay in uGMParams.x.
    mist.wild = wildMistLevels(mist.el, eveningShare(rt.sun), rt.weather?.wx, GM.calmMps);
    mist.wild.valley *= 1 - 0.92 * (rt.sky?.field?.below?.arid ?? 0) * (1 - (rt.weather?.wx?.wetT ?? 0)); // a desert gorge lies clear to its river, but for the morning after rain
    mist.wild.valley *= rt.run?.mist ?? rt.stage?.mist ?? 1; // FINISH LINE: a timed line down a gorge (finish/game/catalog.js)
    steps = updateMist(mist.wild, dt, WILD_MIST.steps[profile] ?? 0);
    mist.strength = WILD_MIST_UNIFORMS.uWMTurn.value.y;
    mistWants = steps > 0;
  }
  const live = updateField(rt, f, a, frame, k, agl, now, dt, jumped, nightWants || mistWants);
  if (GM_ON) updateGroundMist(rt, a, k, dt, mist, mistWants ? steps : 0, live);
}

/** The atlas and the lights' uniforms; returns whether the lights want the terrain grid. */
function updateNightLights(rt, f, a, frame, heightPx, k, agl, now) {
  const U = NIGHT_LIGHTS_UNIFORMS;
  const frac = rt.sun?.frac ?? 1;
  // The road network's own dusk ramp, so the city arrives together; and since
  // these are bright points that would glitter on a sunlit valley floor, gone
  // by sunrise (street lights switch at civil twilight).
  const ramp = SAT_ROADS.night;
  const el = (Math.asin(Math.max(-1, Math.min(1, rt.sun?.sinEl ?? 1))) * 180) / Math.PI;
  const twilight = NL.twilightEl ?? [-5, 0.5];
  const nightK = (_s.nightK = clamp01(1 - frac / ramp.dayFrac) ** ramp.gamma * (1 - smooth(twilight[0], twilight[1], el)));
  const want = frac < (NL.prefetchFrac ?? 0.45);
  if (want && !_atlas && !_s.sourceLoading) {
    // The GIBS source entry lives in tile-sources.js, which drags three-tile in;
    // load it when a night first needs it (it is already in the app's bundle).
    _s.sourceLoading = true;
    const owner = rt;
    import('./tile-sources')
      .then(({ NIGHT_LIGHTS_SOURCE }) => {
        if (_rt !== owner || _atlas) return;
        _atlas = new NightLightsAtlas(NL, NIGHT_LIGHTS_SOURCE);
        U.uNLAtlas.value = _atlas.texture;
        _pattern = new LightPattern(NL);
        U.uNLPat.value = _pattern.texture;
      })
      .catch(() => {})
      .finally(() => {
        _s.sourceLoading = false;
      });
  }
  if (!_atlas || !_pattern) {
    U.uNLParams.value.x = 0;
    return false;
  }
  // The street-light pattern is built once, a slice per frame, while the
  // dusk prefetch runs; the lights fade in once it is on the GPU.
  if (!_pattern.done && want) _pattern.step(now, NL.pattern?.budgetMs ?? 2.5);
  const ready = clamp01((now - _pattern.readyAt) / (NL.fadeSec ?? 1.2));
  _atlas.locate(f.pos.x, f.pos.z);
  if (want) _atlas.pump(now);
  _atlas.flush(now);
  _atlas.fades(now, NL.fadeSec ?? 1.2, U.uNLSlotFade.value);
  const span = _atlas.span;
  U.uNLBounds.value.set(_atlas.minX * span - WORLD / 2 - a.x, _atlas.minY * span - WORLD / 2 - a.z, span, 1 / span);
  U.uNLSlots.value.set(mod(_atlas.minX, 4), mod(_atlas.minY, 4), 0, 0);
  const pixelAngle = (2 * (frame.tanHalfFov ?? 0.5)) / Math.max(1, heightPx || 1);
  // A distant VIIRS pixel can represent hundreds of lamps. Preserve its
  // world-fixed pattern while pulling its mean below local street lighting.
  const cityNight = CITY_NIGHT_ON ? (rt.cinemaEnvironment?.night ?? 0) : 0;
  U.uNLParams.value.set(nightK, NL.gain*(1-.68*cityNight), NL.halo ?? 0, pixelAngle);
  U.uNLGlow.value.set(NL.glow[0], NL.glow[1], NL.glowView[0], NL.glowView[1]);
  U.uNLDensity.value.set(NL.density[0], NL.density[1], NL.density[2], NL.footprint ?? 1.5);
  // The pattern's phase: the floating-origin anchor wrapped into its period
  // (float64 here), so the lamps stay put across a rebase.
  const P = _pattern.period;
  U.uNLPatPlace.value.set(mod(a.x, P), mod(a.z, P), 1 / P, ready);
  U.uNLPatNorm.value.set(_pattern.norm[0], _pattern.norm[1], _pattern.norm[2], NL.edgeGain ?? 1);
  // Near: the generated road ring (true metres), which the climb retires.
  const roadK = 1 - smooth(SAT_ROADS.cullAglOnM, SAT_ROADS.cullAglOffM, agl);
  const ringM = (SAT_ROADS.ring.r / k) * roadK;
  const edge = getEdgeFade();
  U.uNLFade.value.set(NL.nearFade[0] * ringM, Math.max(1, NL.nearFade[1] * ringM), NL.farFade[0] * edge.endM, NL.farFade[1] * edge.endM);
  // FINISH LINE: where every lamp is a point of its own (finish/land/carpet.js) the pattern goes, from here to the horizon; the light it gives a mist stays.
  const lamps = rt.land?.lights ?? 0; if (lamps > 0) { U.uNLFade.value.x += 4e5 * lamps; U.uNLFade.value.y += 4.2e5 * lamps; }
  U.uNLMist.value = NL.mistGlow ?? 0;
  U.uNLSodium.value.set(...NL.sodium);
  U.uNLLed.value.set(...NL.led);
  if (cityNight>0) {
    U.uNLSodium.value.y -= .20*cityNight;
    U.uNLSodium.value.z -= .17*cityNight;
    U.uNLLed.value.x -= .28*cityNight;
    U.uNLLed.value.z += .16*cityNight;
  }
  return nightK > 0;
}

const notYet = () => -1;
/** WILD_MIST: has the map loaded round the aircraft, as far out as a city would clear its mist? Each cell farther off waits for its own part. */
function mapLoaded({ at, x, z }, k) {
  const r = WILD_MIST.cityM * 0.8 * k;
  for (let i = 0; i < 9; i++) if (at(x + ((i % 3) - 1) * r, z + (Math.floor(i / 3) - 1) * r) < 0) return false;
  return true;
}

let _cities = null;
/** WILD_MIST: the listed cities (poi/cities.js) that can matter to a grid, as absolute scene points, across the date line too. */
function listedCities({ x0, z0, size, cell, cellM }) {
  _cities ??= CITIES.map(([, lat, lon]) => [(lon / 360) * WORLD, (-Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)) * WORLD]);
  const cx = x0 + size / 2, cz = z0 + size / 2, reach = size / 2 + (WILD_MIST.listedM * cell) / cellM;
  return _cities.map(([x, z]) => [x + WORLD * Math.round((cx - x) / WORLD), z]).filter(([x, z]) => Math.abs(x - cx) < reach && Math.abs(z - cz) < reach);
}

/** The shared terrain grid: built while either block wants it; returns the live grid or null. */
function updateField(rt, f, a, frame, k, agl, now, dt, jumped, wanted) {
  const engine = rt.engine;
  if (wanted && engine && !_field) _field = new GroundField(GM);
  if (!_field) return null;
  if (jumped) _field.invalidate();
  if (wanted && engine) {
    // Centre the grid ahead of the view (the camera's -Z, on the ground plane).
    let fx = -frame.camZ[0], fz = -frame.camZ[2];
    const fl = Math.hypot(fx, fz);
    if (fl > 1e-4) { fx /= fl; fz /= fl; } else { fx = 0; fz = 0; }
    const w = _field.want(f.pos.x, f.pos.z, fx, fz, agl, k);
    const land = WILD_MIST_ON ? { at: rt.landAt ?? notYet, x: f.pos.x, z: f.pos.z, commits: rt.earthSurface?.commits ?? 0, cities: listedCities } : null;
    // A grid from before the map had loaded is built again: once the map near the aircraft is in, and once more when all of it is, as
    // from high up one only sees the far part. Behind the loading curtain that is fast and with no fade, since nobody sees it. The
    // title has no curtain: its shade can be up while the world still counts as loading.
    const old = _field.live, held = land !== null && rt.worldLoading === true && useFlyStore.getState().screen !== 'title';
    const mapIn = (old?.waits > 0 ? mapLoaded(land, k) : old?.far > 0 && rt.earthSurface?.pending === 0) && land.commits !== old.commits && now - old.born > 1.2;
    if (_field.stale(w, now, mapIn)) later('mist', () => _field?.step(engine, w, f.groundElev ?? 0, now, held && old ? WILD_MIST.loadMs : GM.map.budgetMs, land, WATER_DYNAMICS_ON ? rt.waterAt : null));
    if (held) _field.prev = null;
  }
  const live = _field.live;
  const U = GROUND_FIELD_UNIFORMS;
  // A new or lost grid eases in and out (the conditions are already damped).
  _s.fieldFade += ((live ? 1 : 0) - _s.fieldFade) * (1 - Math.exp(-dt / 1.2));
  if (!live) {
    _s.fieldFade = 0;
    _s.top = NaN;
    U.uGFBounds.value.set(0, 0, 1, 0);
    U.uGFBlend.value = 1;
    return null;
  }
  // A rebuild fades in over the grid it replaces (GroundField.blend).
  const blend = _field.blend(now), prev = _field.prev;
  U.uGFMap.value = _field.bufs[live.buf].texture;
  U.uGFBounds.value.set(live.x0 - a.x, live.z0 - a.z, live.size, live.base);
  U.uGFBlend.value = prev ? blend : 1;
  if (prev) {
    U.uGFMapPrev.value = _field.bufs[prev.buf].texture;
    U.uGFBoundsPrev.value.set(prev.x0 - a.x, prev.z0 - a.z, prev.size, prev.base);
  }
  // The slab top the march starts from moves smoothly too: the march's sample
  // positions follow it, so a jump would be a (small) pop of its own.
  const top = prev ? Math.max(live.top, prev.top) : live.top;
  _s.top = Number.isFinite(_s.top) ? _s.top + (top - _s.top) * (1 - Math.exp(-dt / 1.5)) : top;
  return live;
}

function updateGroundMist(rt, a, k, dt, s, steps, live) {
  const U = GROUND_MIST_UNIFORMS;
  if (!live || steps <= 0) {
    U.uGMParams.value.x = 0;
    return;
  }
  const night = CITY_NIGHT_ON ? (rt.cinemaEnvironment?.night ?? 0) : 0;
  // Thin only the fair-weather mist over a lit city. A reported fog bank
  // keeps its full optical depth and the weather pass is untouched.
  const clarity = night*(rt.cinemaEnvironment?.cityBounce ?? 0)*(1-(rt.weather?.wx?.fogT ?? 0));
  U.uGMParams.value.set(s.strength * _s.fieldFade*(1-.65*clarity), WILD_MIST_ON ? WILD_MIST.extinction : GM.extinction, steps, _s.top);
  const L = GM.light;
  U.uGMLight.value.set(L.g, L.forward, L.albedo, L.ambient);
  U.uGMKey.value = L.key;
  if (WILD_MIST_ON) { const [high, low] = WILD_MIST.key, g = rt.cinemaEnvironment?.golden ?? 0; U.uGMKey.value = high + (low - high) * g; }
  // Banks drift with the surface wind (scene units), slower than it.
  const wx = rt.weather?.wx;
  const drift = WILD_MIST_ON ? WILD_MIST.drift : GM.drift;
  _s.driftX = groundMistPhase(_s.driftX + (wx?.windX ?? 5) * k * dt * drift);
  _s.driftZ = groundMistPhase(_s.driftZ + (wx?.windZ ?? 0) * k * dt * drift);
  U.uGMDrift.value.set(groundMistPhase(a.x + _s.driftX), groundMistPhase(a.z + _s.driftZ), GM.patchiness, k);
}

/** What the blocks are doing now (dev handle, gates). */
export function livingGroundStats() {
  return {
    attached: !!_rt,
    profile: _s.profile,
    field: _field
      ? { ..._field.stats, live: _field.live ? { ..._field.live } : null, blending: !!_field.prev, blend: GROUND_FIELD_UNIFORMS.uGFBlend.value, top: _s.top, building: !!_field.build, fade: _s.fieldFade }
      : null,
    nightLights: NL_ON
      ? { nightK: _s.nightK, params: NIGHT_LIGHTS_UNIFORMS.uNLParams.value.toArray(), fade: NIGHT_LIGHTS_UNIFORMS.uNLFade.value.toArray(),
          atlas: _atlas ? { ..._atlas.census(), window: [_atlas.minX, _atlas.minY] } : null,
          pattern: _pattern ? { row: _pattern.row, done: _pattern.done, norm: _pattern.norm } : null }
      : null,
    groundMist: GM_ON ? { ...(_s.mist ?? {}), params: GROUND_MIST_UNIFORMS.uGMParams.value.toArray() } : null,
  };
}

// Dev / review handle: lets a harness attach a runtime before the integration
// seam exists, and read what the blocks are doing. Never on a player's build.
if (LIVING_GROUND_ACTIVE && typeof window !== 'undefined' && (process.env.NODE_ENV === 'development' || graphicsReviewOn())) {
  // `blocks` are the live tunables (per-frame reads land on the next frame).
  window.__flyLivingGround = { attach: attachLivingGround, stats: livingGroundStats, blocks: { NIGHT_LIGHTS: NL, GROUND_MIST: GM } };
}
