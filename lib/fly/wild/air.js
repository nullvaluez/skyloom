import { Vector4 } from 'three';
import { lookLightingAllowed } from '../look-tier.js';
import { WILD_AIR_CFG, WILD_AIR_ON, WILD_MOOD_ON, wildWeight } from '../wild-earth.js';
import { MOOD_AIR_GLSL, WILD_MOOD_AIR_UNIFORMS, applyMoodAir } from './mood.js';

/**
 * WILD EARTH C (AIR): the haze between the pilot and the land.
 *
 * It stands in for LOOK_ATMOS's boundary layer. That one shaped its opacity
 * and colour by the view angle around the horizon, which drew a level line
 * across any mountain that rose through eye height, and it was dense enough to
 * wash out a coast 5 km away. Here opacity is a function of distance and
 * height alone: the optical depth of a slab of air, in closed form. The first
 * few kilometres stay clear, ridges step back in blue, and the far field turns
 * to the sky behind it.
 */
const num = (v, d) => (Number.isFinite(v) ? v : d);
const H = { betaKm: 0.026, topM: 1500, fadeM: 1400, clearM: 2500, clearPerEye: 0.9, cap: 0.82, blue: 0.75, golden: 1.1, night: 0.35, glow: 0.05, lobe: 0.16, lobeG: 0.72, ...(WILD_AIR_CFG.haze ?? {}) };

// Below High the streamed city and forest stop close to the aircraft. Clear air
// only shows the bare photo past them, so the haze thickens and the land ends
// where it used to. Eased, so a quality step never jumps the horizon.
const LEAN = { betaKm: 0.11, clearM: 1200, cap: 0.86, blue: 0.6 };
let share = null, shareAt = 0;
function wildShare(profile) {
  const now = performance.now(), target = wildWeight(profile);
  share = share === null ? target : share + (target - share) * (1 - Math.exp(-Math.min(0.1, (now - shareAt) / 1000) / 1.5));
  shareAt = now;
  return share;
}
const mix = (a, b, t) => a + (b - a) * t;

export const WILD_AIR_UNIFORMS = {
  // extinction per metre at the ground, slab top (m), e-fold above it (m), weight
  uWildAirA: { value: new Vector4(0, H.topM, H.fadeM, 0) },
  // clear radius (m), more of it per metre of eye height, opacity ceiling, blue share
  uWildAirB: { value: new Vector4(H.clearM, H.clearPerEye, H.cap, H.blue) },
  // sunlit scatter, forward lobe, lobe g, low-sun weight
  uWildAirC: { value: new Vector4(0, 0, H.lobeG, 0) },
  ...(WILD_MOOD_ON ? WILD_MOOD_AIR_UNIFORMS : {}),
};

const DENSITY = /* glsl */ `uniform vec4 uWildAirA,uWildAirB,uWildAirC;
// WILD EARTH (AIR), lib/fly/wild/air.js.
float waF(float h){return h<uWildAirA.y?h:uWildAirA.y+uWildAirA.z*(1.-exp(-(h-uWildAirA.y)/uWildAirA.z));}
float waD(float h){return h<uWildAirA.y?1.:exp(-(h-uWildAirA.y)/uWildAirA.z);}
`;
const HAZE = /* glsl */ `vec3 wildAir(vec3 lit,vec3 metricRay,float trueY){
  float dM=length(metricRay);
  vec3 dir=metricRay/max(dM,1.);
  float he=uCamPos.y-uGroundY,hp=trueY-uGroundY,dh=hp-he;
  float dens=abs(dh)<1.?waD(he):(waF(hp)-waF(he))/dh;
  float clear=uWildAirB.x+uWildAirB.y*max(he,0.);
  // Soft start: path length measured from the clear radius, with no kink.
  float past=max(0.,dM-clear),path=past*past/(past+clear);
  float tau=uWildAirA.x*path*max(dens,0.);
  float op=uWildAirB.z*(1.-exp(-tau));
  // The air takes the sky's own colour in this azimuth. Thin air is blue
  // against the land behind it, deep air pales toward the horizon.
  vec3 row=cinemaSky(normalize(vec3(dir.x,.045,dir.z)));
  float l=dot(row,vec3(.2126,.7152,.0722));
  vec3 col=mix(row,l*vec3(.55,.86,1.52),uWildAirB.w*exp(-tau*1.35));
  float g=uWildAirC.z,mu=dot(dir,uCinemaSun);
  float hg=(1.-g*g)/pow(max(1.+g*g-2.*g*mu,1e-4),1.5)*.0796;
  // Toward a low sun the aureole row would white out the mid ground.
  vec2 a=normalize(uCinemaSun.xz+1e-5),b=normalize(dir.xz+1e-5);
  float toward=uWildAirC.w*smoothstep(.2,1.,dot(a,b));
  col=mix(col,min(col,vec3(l)*vec3(1.05,.78,.52)),toward*.6);
  col+=uCinemaKeyColor*uCinemaAir.w*(uWildAirC.x+hg*uWildAirC.y)*(1.-toward*.55);
  return mix(lit,col,op*(1.-toward*.35));
}
`;
const GLSL = DENSITY + (WILD_MOOD_ON ? MOOD_AIR_GLSL : HAZE);

/** The Enhanced aerial text with this haze in LOOK_ATMOS's place. */
export function wildAirShader(src, at) {
  const main = 'void mainImage(';
  for (const anchor of [at, main]) if (src.split(anchor).length !== 2) throw new Error(`wild-air: anchor ${anchor.slice(0, 40)}`);
  return src.replace(at, () => `      if(uWildAirA.w>0.)lit=wildAir(lit,metricRay,trueY);\n${at}`).replace(main, () => GLSL + main);
}

/**
 * Cloud shadow on the ground. The base text shades only ground below the cloud
 * base, a hard cut that drew a level line across every mountain taller than it,
 * and kept most of a shadow's strength through any depth of haze, which stamped
 * dark islands along the horizon. Both ease out instead.
 */
export function wildCloudShadow(src) {
  if (!WILD_AIR_ON) return src;
  let out = src;
  for (const [from, to] of [
    ['if(p.y<base&&shadowDir.y>.08&&', 'if(p.y<base+thickness*.3&&shadowDir.y>.08&&'],
    ['   shade*=casterVisibility;', '   casterVisibility*=1.-smoothstep(base-350.,base+thickness*.3,p.y);\n   casterVisibility*=exp(-length(p-metric(eye))/17000.);\n   shade*=casterVisibility;'],
  ]) {
    if (out.split(from).length !== 2) throw new Error(`wild-air: cloud shadow anchor ${from.slice(0, 40)}`);
    out = out.replace(from, () => to);
  }
  return out;
}

/**
 * The cloud march. It used to cut the ray into equal steps, often 100 m or
 * more, and blur the density field to match, so every cloud was a smooth puff.
 * This one strides through open air, 55 m at a time up close and further with
 * distance, steps back when it meets a cloud, then walks the visible surface in
 * steps of 6 to 80 m that lengthen with depth. Detail is filtered to the step actually taken.
 * Every stride also grows by the one factor that still reaches the far end in the
 * steps left, so a cheaper profile loses detail far away, never the far clouds.
 */
const MARCH_LOOP = `  float sampleJitter=uCinema>.5?.25+.5*cloudSampleJitter(gl_FragCoord.xy,i):jitter;
  float t=a+(float(i)+sampleJitter)*stride;
  vec3 p=metric(eye+ray*t);
  footprint=max(stride,t*rayCone);
  float d=densityAt(p,footprint);if(d<.002)continue;`;
// The key-light taps as one loop. Written out per profile they inlined the
// whole density field fourteen times, most of this program's link time.
const LIGHT_TAPS = `float livKeyDepth(vec3 p,float fp){
 const vec3 W[14]=vec3[14](vec3(170.,0.,300.),vec3(600.,0.,600.),
  vec3(110.,0.,170.),vec3(340.,0.,335.),vec3(780.,0.,600.),
  vec3(80.,20.,130.),vec3(260.,65.,260.),vec3(600.,150.,445.),vec3(1150.,290.,550.),
  vec3(50.,12.,75.),vec3(150.,38.,140.),vec3(330.,82.,235.),vec3(620.,155.,385.),vec3(1100.,275.,480.));
 int n=uLivTaps>4.5?5:uLivTaps>3.5?4:uLivTaps>2.5?3:2,at=n==5?9:n==4?5:n==3?2:0;
 float t=0.;
 for(int i=0;i<5;i++){if(i>=n)break;vec3 w=W[at+i];t+=densityAt(p+uCinemaKey*w.x,max(fp,w.y))*w.z;}
 return t*uLivLight.x;
}`;
let marched = false;
export function wildCloudMarch(src) {
  if (!WILD_AIR_ON) return src;
  const body = /float livKeyDepth\(vec3 p,float fp\)\{[\s\S]*?return t\*uLivLight\.x;\n\}/;
  if (!body.test(src)) return src; // LIVING_CLOUDS rolled back: the previous march, at its own range
  let out = src.replace(body, () => LIGHT_TAPS);
  for (const [from, to] of [
    [' for(int i=0;i<96;i++){\n  if(float(i)>=steps||trans<.015)break;', ` float wSkip=max(55./metricRay,min(a*.035,max(stride*2.,45./metricRay)));
 float wT=a+wSkip*cloudSampleJitter(gl_FragCoord.xy,7),wN=-1.,wGap=0.,wFrom=a,wSeg=stride;
 for(int i=0;i<200;i++){
  if(float(i)>=steps*2.||trans<.015||wT>=b)break;`],
    [MARCH_LOOP, `  float t=wT;
  vec3 p=metric(eye+ray*t);
  float wNeed=t*(pow(b/max(t,55./metricRay),1./max(1.,steps*2.-float(i)))-1.);
  if(wN<0.){
   wSkip=max(wNeed,max(55./metricRay,min(t*.035,max(stride*2.,45./metricRay))));
   if(densityAt(p,wSkip*metricRay*.7)<.002){wT+=wSkip;continue;}
   wT=max(wFrom,t-wSkip);wN=cloudSampleJitter(gl_FragCoord.xy,i);wGap=0.;
   wT+=wN*clamp(wT*metricRay*.0035,6.,80.)/metricRay;continue;
  }
  wSeg=max(wNeed*.5,min(max(stride,60./metricRay),clamp(t*metricRay*.0035,6.,80.)*(1.+wN*.17)/metricRay));
  footprint=max(wSeg*.7*metricRay,t*rayCone);
  wT+=wSeg;wN+=1.;
  float d=densityAt(p,footprint);
  if(d<.002){wGap+=wSeg;if(wGap>wSkip*1.25){wN=-1.;wFrom=wT;}continue;}
  wGap=0.;`],
    ['-d*stride*metricRay*', '-d*wSeg*metricRay*'],
    // One more octave on nearby edges, where the step is short enough to hold it. Only LOOK_LAYERS shapes edges.
    ...(!src.includes('lookEdge') ? [] : [[' float d=max(0.,d0+lookEdge*((erosion-.5)*uLookForm.x+(lookFine-.5)*uLookForm.y)*2.)*4.;',
      ` float wLod=log2(max(1.,footprint*27./128.)),wCrisp=0.;
 if(uLookForm.y>0.&&wLod<2.&&lookEdge>.001)wCrisp=(textureLod(cinemaNoiseVolume,q.zxy*27./8.+vec3(.13,.61,.29),wLod).r-.5)*(1.-smoothstep(1.,2.,wLod));
 float d=max(0.,d0+lookEdge*((erosion-.5)*uLookForm.x+(lookFine-.5)*uLookForm.y+wCrisp*uLookForm.y*.6)*2.)*4.;`]]),
  ]) {
    if (out.split(from).length !== 2) throw new Error(`wild-air: cloud march anchor ${from.slice(0, 50)}`);
    out = out.replace(from, () => to);
  }
  marched = true;
  // Half-lit cloud went to a neutral grey, which reads as brown beside a blue sky.
  if (WILD_MOOD_ON) out = out.replace('vec3(.9,.98,1.13),lookCool)', 'vec3(.78,.97,1.30),lookCool)');
  return out;
}

/** How far solid clouds are marched before the flat far deck takes over (the
 * old range is 16 to 22 km), and their light, on the High and Ultra effect
 * profiles. null = the caller's own values. */
const CLOUD_AIR = { fadeStartM: 30000, fadeEndM: 42000, ...WILD_AIR_CFG.cloudAir };
const CLOUD_LIGHT = { keyExtinction: 0.0046, direct: 1.12, ambient: 0.9, powder: 0.6, ...WILD_AIR_CFG.cloudLight };
const OLD_AIR = { fadeStartM: 16000, fadeEndM: 22000 }, OLD_LIGHT = { keyExtinction: 0.0031, direct: 1, ambient: 1, powder: 0.6 };
const blend = (from, to, w) => (w >= 1 ? to : Object.fromEntries(Object.keys(to).map((k) => [k, mix(from[k], to[k], w)])));
const eased = (from, to) => (profile) => {
  const w = WILD_AIR_ON ? share ?? wildWeight(profile) : 0;
  return w > 0.002 ? blend(from, to, w) : null;
};
const cloudAir = eased(OLD_AIR, CLOUD_AIR);
export const wildCloudAir = (profile) => (marched ? cloudAir(profile) : null);
export const wildCloudLight = eased(OLD_LIGHT, CLOUD_LIGHT);

/**
 * Sky light in the shade. A low sun left the key eight times the fill, so
 * every slope facing away from it went black. Open sky gives shaded ground a
 * quarter to a third of the sun's light at that hour. The clear-air rows only:
 * under an overcast lid the fill is already the light.
 */
const LIGHT = { fillDay: 0.35, fillGolden: 3.4, envDay: 0.16, envGolden: 1.75, exposureGolden: 0.24, ...(WILD_AIR_CFG.light ?? {}) };
export function applyWildLight(e, profile) {
  if (!WILD_AIR_ON || !e || !lookLightingAllowed(profile)) return;
  const clear = 1 - 0.7 * Math.min(1, Math.max(0, num(e.overcast, 0)));
  const golden = num(e.golden, 0) * clear, day = num(e.day, 1) * (1 - num(e.golden, 0)) * clear;
  e.fill *= 1 + LIGHT.fillDay * day + LIGHT.fillGolden * golden;
  e.environment *= 1 + LIGHT.envDay * day + LIGHT.envGolden * golden;
  e.exposure *= 1 + LIGHT.exposureGolden * golden;
}

/** Per frame. `env` is the cinema environment, `weather` the boundary-layer share the weather leaves. */
export function updateWildAir(env, weather, profile) {
  const A = WILD_AIR_UNIFORMS.uWildAirA.value;
  if (!WILD_AIR_ON || !env) { A.w = 0; return; }
  const day = num(env.day, 1), golden = num(env.golden, 0), w = wildShare(profile);
  A.set((mix(LEAN.betaKm, H.betaKm, w) / 1000) * (H.night + (1 - H.night) * day) * (1 + golden * H.golden) * weather, H.topM, H.fadeM, 1);
  WILD_AIR_UNIFORMS.uWildAirB.value.set(mix(LEAN.clearM, H.clearM, w), H.clearPerEye, mix(LEAN.cap, H.cap, w), mix(LEAN.blue, H.blue, w) * day);
  WILD_AIR_UNIFORMS.uWildAirC.value.set(H.glow * (0.25 + golden), H.lobe * (0.3 + golden), H.lobeG, golden);
  if (WILD_MOOD_ON) applyMoodAir(A, WILD_AIR_UNIFORMS.uWildAirB.value, weather, w, LEAN);
}

/**
 * Where the world melts into the sky, in scene units. The planet is drawn at
 * its true curvature, so the land ends at the geometric horizon and nowhere
 * nearer: 80 km from 500 m up, 350 km from 9,500 m.
 */
export function wildWorldFade(base, eyeM, scale) {
  const horizon = Math.sqrt(2 * 6371008.8 * Math.max(0, eyeM)) * scale;
  const startM = mix(base.startM, Math.max(base.startM, Math.min(horizon, 420000 * scale) * 0.98), share ?? 1);
  return { startM, endM: Math.max(base.endM, startM * 1.25) };
}

if (globalThis.window && WILD_AIR_ON && new URLSearchParams(window.location?.search).has('graphicsReview')) window.__wildAir = { H, LIGHT, CLOUD_LIGHT, uniforms: WILD_AIR_UNIFORMS };
