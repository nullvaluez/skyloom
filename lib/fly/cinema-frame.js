import { Vector3, Vector4 } from 'three';
import { arrivalCovered } from './cloud-arrival.js';
import { hazeGroundY } from './cloud-calm';
import { createCinemaEnvironment, evaluateCinemaEnvironment } from './cinema-environment';
import { cinemaOn, cinemaArtOn, cinemaProfile, cinemaRenderScale } from './cinema-policy';
import { SKY_DEPTH_SKY_ACTIVE } from './cinema-sky.js';
import { skyDepth, easeSkyDepth, setGlowDepth } from './sky-depth.js';
import { lookTierAllowed } from './look-tier';
import { applyCinemaArt, updateCinemaCloudDatum } from './cinema-art';
import { BUILDING_REALISM_ON } from './architectural-realism';
import { applyArchitecturalDaylight, balanceDaylight, daylightAdaptation } from './architectural-daylight';
import { cityMaterialDay } from './city-materials';
import { CITY_DAYLIGHT } from './fly-constants';
import { pinned } from './fly-pins';
import { updateCinemaGeography } from './cinema-geography';
import { applyAdventureAtmosphere } from './adventure-environment.mjs';
import { TWILIGHT, TWILIGHT_ACTIVE, PHYS_SKY_TEXT_ACTIVE } from './cinema-sky.js';
import { PSKY_UNIFORMS, PHYS_TWILIGHT, applyPhysicalSky } from './atmosphere/runtime.js';
import { applyLookGradeEnvironment } from './look-grade';
import { applyLookShadowLowSun } from './look-shadow';
import { applyWildLight } from './wild/air.js';
import { WILD_MOOD_SKY_UNIFORMS, updateWildMood } from './wild/mood.js';
import { WILD_MOOD_ON } from './wild-earth.js';
import { FINISH_SKY_ON } from './finish-line.js';
import { SKY_TABLE_UNIFORMS } from './finish/sky/uniforms.js';
import { finishSkyEnvironment } from './finish/sky/environment.js';
import { getBend } from './toy-world/world-bend';
import { FINISH_IMAGE_ON } from './finish-line.js';
import { applySkylight } from './finish/image/skylight.js';
import { BAY_LIGHT_ON } from './bay-light-flags.js';
import { applyBayLight } from './bay-light.js';
import { PHOTO_LIGHT_ON } from './photo-flags.js';
import { PHOTO_LIGHT_UNIFORMS } from './photo-light.js';
import { CITY_NIGHT_ON, citySky, cityBounce, applyCityNight } from './city-night.js';

export const cinemaEnvironment=createCinemaEnvironment();
const adaptDaylight = pinned(CITY_DAYLIGHT, '__flyCityDaylightOverride').enabled === true;
export const CINEMA_UNIFORMS={
  uCinema:{value:0},uCinemaArt:{value:0},uCinemaKey:{value:new Vector3()},uCinemaKeyColor:{value:new Vector3()},
  uCinemaHorizon:{value:new Vector3()},uCinemaZenith:{value:new Vector3()},uCinemaFill:{value:new Vector3()},
  uCinemaCloudLower:{value:new Vector3()},uCinemaCloudUpper:{value:new Vector3()},
  uCinemaSun:{value:new Vector3(0,1,0)},uCinemaMoon:{value:new Vector3(0,1,0)},uCinemaOptics:{value:new Vector4(1,0,0,0)},
  uCinemaLight:{value:new Vector4(1,0,0,0)},uCinemaAir:{value:new Vector4(.00004,1700,1,1)},
};
// PHYS_SKY: the physical sky's consumer uniforms ride the same shared holders
// (aerial, clouds, terrain water, IBL). Flag off: CINEMA_UNIFORMS is unchanged.
if(PHYS_SKY_TEXT_ACTIVE)Object.assign(CINEMA_UNIFORMS,PSKY_UNIFORMS);
if(PHOTO_LIGHT_ON)Object.assign(CINEMA_UNIFORMS,PHOTO_LIGHT_UNIFORMS);
// SKY_DEPTH: the horizon band's holder, only when its text is live (flag off: absent).
if(SKY_DEPTH_SKY_ACTIVE)CINEMA_UNIFORMS.uSkyDepth={value:new Vector4(0,0,0,.08)};
if(WILD_MOOD_ON)Object.assign(CINEMA_UNIFORMS,WILD_MOOD_SKY_UNIFORMS);
if(FINISH_SKY_ON)Object.assign(CINEMA_UNIFORMS,SKY_TABLE_UNIFORMS);
let skyDepthW;
function updateSkyDepth(state,dt){
  const c=skyDepth(),allowed=lookTierAllowed(cinemaProfile(state?.qualityTier));
  skyDepthW=easeSkyDepth(skyDepthW,allowed,dt,c);
  CINEMA_UNIFORMS.uSkyDepth.value.set(skyDepthW,c.horizonGain??.03,c.horizonSunBias??.05,c.horizonHeight??.08);
  setGlowDepth(skyDepthW,c,cinemaRenderScale());
}
// The physical sky draws the real sun, so it brings TWILIGHT_FIX's key switch.
const KEY_SWITCH=TWILIGHT_ACTIVE?TWILIGHT:PHYS_SKY_TEXT_ACTIVE?PHYS_TWILIGHT:null;
export function updateCinemaFrame(runtime,state,dt=.016){
  const enabled=cinemaOn(state);CINEMA_UNIFORMS.uCinema.value=enabled?1:0;
  if (!enabled) cityMaterialDay.value = 0;
  CINEMA_UNIFORMS.uCinemaArt.value=enabled&&cinemaArtOn()?1:0;
  if(!enabled){if(SKY_DEPTH_SKY_ACTIVE){skyDepthW=0;CINEMA_UNIFORMS.uSkyDepth.value.x=0;setGlowDepth(0);}runtime.cinemaEnvironment=null;runtime.cinemaGeography=null;return null;}
  if(SKY_DEPTH_SKY_ACTIVE && !PHOTO_LIGHT_ON)updateSkyDepth(state,dt);
  runtime.cinemaGeography=updateCinemaGeography(runtime.cinemaGeography??{},runtime);
  const e=evaluateCinemaEnvironment(cinemaEnvironment,runtime.sun,runtime.weather?.wx,KEY_SWITCH);
  if(CINEMA_UNIFORMS.uCinemaArt.value){
    applyCinemaArt(e);
    runtime.cinemaCloudDatum=updateCinemaCloudDatum(runtime.cinemaCloudDatum,runtime.cinemaGeography,state.warpEpoch,arrivalCovered(runtime),dt,
      runtime.geo,(lon,lat)=>runtime.engine?.getGroundAt(lon,lat));
    e.cloudBase+=runtime.cinemaCloudDatum?.groundM??0;
  }
  if(BUILDING_REALISM_ON)applyArchitecturalDaylight(e);
  applyAdventureAtmosphere(runtime.adventureEnvironment,e,typeof window==='undefined'?undefined:window.__flyWeatherOverride);
  if (CITY_NIGHT_ON) {
    e.cityBounce = cityBounce(citySky.strength,runtime.cinemaGeography?.aglM ?? runtime.flight?.pos?.y ?? 0);
    applyCityNight(e,e.cityBounce);
  }
  if(PHYS_SKY_TEXT_ACTIVE)applyPhysicalSky(e,runtime,KEY_SWITCH,dt,state.warpEpoch);
  cityMaterialDay.value = daylightAdaptation(e.sunDir[1]);
  if(adaptDaylight && PHYS_SKY_TEXT_ACTIVE && !PHOTO_LIGHT_ON)balanceDaylight(e);
  if(!(PHOTO_LIGHT_ON&&PHYS_SKY_TEXT_ACTIVE)){
  applyLookGradeEnvironment(e,undefined,runtime.camera); // LOOK PASS E (GRADE): exposure law + cool fill; weight 0 = untouched
  applyLookShadowLowSun(e); // LOOK PASS B (SHADOW): less sky fill under a low sun so cast shadows read
  if(BAY_LIGHT_ON)applyBayLight(e);
  applyWildLight(e,cinemaProfile()); // WILD EARTH (AIR): sky light in the shade
  }
  if(WILD_MOOD_ON){
    // Over the ground the haze measures from, which eases: the raw one steps when a finer terrain tile lands.
    const g=runtime.cinemaGeography;
    updateWildMood(e,runtime.sun,g?g.altitudeM-hazeGroundY(runtime,g.groundM):0,cinemaProfile(),getBend().k*(g?.worldUnitsPerMetre??1)**2);
  }
  if(FINISH_SKY_ON)finishSkyEnvironment(e,runtime);
  if(FINISH_IMAGE_ON)applySkylight(e,runtime,dt); // FINISH LINE (IMAGE), last: one light in the shade, one exposure, at the end of the frame
  runtime.cinemaEnvironment=e;
  CINEMA_UNIFORMS.uCinemaKey.value.fromArray(e.keyDir);CINEMA_UNIFORMS.uCinemaKeyColor.value.fromArray(e.keyColor);
  CINEMA_UNIFORMS.uCinemaHorizon.value.fromArray(e.horizon);CINEMA_UNIFORMS.uCinemaZenith.value.fromArray(e.zenith);
  CINEMA_UNIFORMS.uCinemaFill.value.fromArray(e.fillColor);
  CINEMA_UNIFORMS.uCinemaSun.value.fromArray(e.sunDir);CINEMA_UNIFORMS.uCinemaMoon.value.fromArray(e.moonDir);
  // .w = the moon disc/aureole weight; only the TWILIGHT_FIX and PHYS_SKY shaders read it.
  CINEMA_UNIFORMS.uCinemaOptics.value.set(e.sunVisibility,e.night*(1-e.overcast)*(1-e.fog),e.fog,KEY_SWITCH?e.moonW:0);
  CINEMA_UNIFORMS.uCinemaCloudLower.value.fromArray(e.cloudLower);CINEMA_UNIFORMS.uCinemaCloudUpper.value.fromArray(e.cloudUpper);
  CINEMA_UNIFORMS.uCinemaLight.value.set(e.day,e.night,e.golden,e.overcast);
  CINEMA_UNIFORMS.uCinemaAir.value.set(e.extinction,e.heightM,e.exposure,e.sun);
  return e;
}
export { CINEMA_GLSL } from './cinema-sky.js';
