/** One scene-linear environment, authored for readable arcade flight. Pure and testable. */
import { moonDirFromSun, moonLightForSun, REAL_MOON_ON } from './sun-model';
import { SKY_LIVE } from './fly-constants';
import { visibilityWeight, weatherExtinction } from './weather-visibility.js';
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,Number.isFinite(x)?x:a));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const rgb=(out,a,b,t)=>{for(let i=0;i<3;i++)out[i]=mix(a[i],b[i],t);};
export function createCinemaEnvironment(){return {day:1,night:0,golden:0,overcast:0,fog:0,sun:3.6,fill:.16,environment:.65,haze:1,
  sunDir:[0,1,0],moonDir:[0,1,0],keyDir:[0,1,0],keyColor:[1,1,1],fillColor:[.45,.65,1],groundColor:[.12,.10,.075],
  horizon:[0,0,0],zenith:[0,0,0],cloudUpper:[0,0,0],cloudLower:[0,0,0],sunTint:[1,1,1],
  exposureStops:0,exposure:1,extinction:.000045,heightM:1700,bloomIntensity:.26,bloomThreshold:1.4,
  cloudBase:1500,cloudThickness:2300,cloudCoverage:.5,sunVisibility:1,moonW:0,keyGain:1,frame:0};}
/*
 * SHIP PASS SKY (SK-3, REAL_MOON): the night key follows the ephemeris moon
 * (lib/fly/sun-model.js moonLight): its intensity is today's full-moon key x
 * keyK (never above it), whatever the key cannot give a horizontal surface
 * (a low or set moon) arrives as shadowless sky fill up to D15's floor, the
 * disc fades out under the horizon, and the night exposure opens part way on
 * a dim night. FILL_PER_KEY converts "today's key on a horizontal surface" into
 * hemisphere-fill intensity: the night key (.32, colour [.57,.72,1]) at today's
 * moon elevation over the night fill colour [.20,.32,.55], by luminance.
 * REAL_MOON off (`realMoon` false): every expression below is the previous one.
 */
const LUM=(c)=>.2126*c[0]+.7152*c[1]+.0722*c[2];
const FILL_PER_KEY=.32*Math.sin(SKY_LIVE.nightSky.moonElRad)*LUM([.57,.72,1])/LUM([.20,.32,.55]);
export function evaluateCinemaEnvironment(out,sun={},weather={},twilight=null,realMoon=REAL_MOON_ON) {
  const sin=clamp(sun.sinEl??1,-1,1),az=Number.isFinite(sun.az)?sun.az:0,cos=Math.sqrt(1-sin*sin);
  const elevation=Math.asin(sin)*180/Math.PI;
  out.day=smooth(-7,12,elevation);out.night=1-smooth(-12,-2,elevation);
  out.overcast=clamp(weather.overcastT);out.fog=clamp(weather.fogT);
  out.visibilityWeight=visibilityWeight(weather);
  out.golden=smooth(-5,1,elevation)*(1-smooth(8,27,elevation))*(1-out.overcast);
  out.sunDir[0]=-Math.sin(az)*cos;out.sunDir[1]=sin;out.sunDir[2]=Math.cos(az)*cos;
  moonDirFromSun(az,out.moonDir,realMoon);
  const moon=1-smooth(-6,1,elevation);out.moonW=moon;out.keyGain=1;
  const ml=realMoon?moonLightForSun(az,true):null;
  if(ml)out.moonW=moon*ml.vis;
  let keyMoon=moon;
  if(twilight?.enabled){
    // TWILIGHT_FIX: SWITCH the key between two real bodies instead of blending
    // its direction (a blended key dragged the visible sun up the sky): the
    // legacy blend weight snapped to 0 or 1, so day and full night stay bit-
    // identical. The key intensity dips to zero at the switch, so the flip is
    // never seen.
    const at=Number.isFinite(twilight.switchElDeg)?twilight.switchElDeg:-4;
    const fade=Math.max(.001,Number.isFinite(twilight.fadeDeg)?twilight.fadeDeg:2);
    keyMoon=elevation<at?1:0;
    out.keyGain=smooth(0,fade,Math.abs(elevation-at));
  }
  let length=0;for(let i=0;i<3;i++){out.keyDir[i]=mix(out.sunDir[i],out.moonDir[i],keyMoon);length+=out.keyDir[i]**2;}
  length=Math.sqrt(length)||1;for(let i=0;i<3;i++)out.keyDir[i]/=length;
  rgb(out.keyColor,[.57,.72,1],[1,.93,.78],out.day);
  rgb(out.keyColor,out.keyColor,[1,.68,.36],out.golden*.5);
  rgb(out.fillColor,[.20,.32,.55],[.48,.67,1],out.day);
  rgb(out.groundColor,[.025,.035,.065],[.15,.13,.10],out.day);
  // Scene-linear radiance: sunlight can exceed display white. Exposure and
  // AgX resolve it once, preserving warm highlight color and cool open shade.
  out.sun=mix(ml?.32*ml.keyK:.32,6.2,out.day)*(1-.84*out.overcast)*out.keyGain;
  // Keep directional sunlight distinct from the diffuse sky. Excess noon
  // fill flattened roof/facade separation before AgX ever saw the image.
  out.fill=mix(ml?.12+ml.fillK*FILL_PER_KEY:.12,.18,out.day)*(1+1.60*out.overcast);
  out.environment=mix(.33,.62,out.day)*(1+.08*out.overcast);
  rgb(out.horizon,[.016,.029,.055],[.24,.48,.85],out.day);
  rgb(out.horizon,out.horizon,[1.08,.49,.20],out.golden*.50);
  rgb(out.zenith,[.002,.0045,.014],[.014,.085,.34],out.day);
  const veil=1-(1-out.overcast)*(1-out.fog*.75);
  rgb(out.horizon,out.horizon,[mix(.018,.34,out.day),mix(.026,.39,out.day),mix(.044,.46,out.day)],veil*.85);
  rgb(out.zenith,out.zenith,[mix(.006,.13,out.day),mix(.012,.18,out.day),mix(.025,.25,out.day)],veil*.85);
  rgb(out.cloudUpper,[.048,.073,.125],[.86,.96,1.10],out.day);
  rgb(out.cloudLower,[.018,.029,.053],[.10,.15,.24],out.day);
  rgb(out.sunTint,[.57,.72,1],out.keyColor,out.day);
  out.sunVisibility=(1-out.overcast)**2*(1-out.fog);
  // Clear air keeps the near city/mountain readable; weather still supplies
  // its full optical depth. The same coefficients feed terrain AND clouds.
  out.extinction=weatherExtinction(out,.000024);
  out.heightM=1850;out.haze=.35+.65*out.day;
  // Weather is already eased by its owner. This is deterministic metering,
  // not a screen histogram that pumps when a white aircraft enters the view.
  out.exposureStops=mix(.16,-.10,out.day)-.16*out.golden+.16*out.overcast;
  if(ml)out.exposureStops+=ml.exposureStops*out.night;
  out.exposure=2**out.exposureStops;
  out.bloomIntensity=mix(.34,.27,out.day);out.bloomThreshold=mix(1.10,1.65,out.day);
  out.cloudBase=1500;out.cloudThickness=2300+out.overcast*450;
  out.cloudCoverage=.41+.09*clamp(weather.presenceFrac??1)+.24*out.overcast;
  out.frame++;return out;
}
