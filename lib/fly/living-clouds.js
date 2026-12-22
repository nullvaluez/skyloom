/**
 * LIVING WORLD — the Enhanced cloud march, relit and extended to the horizon
 * (FLY_LIVING_WORLD.md: LIVING_CLOUDS, FAR_CLOUDS, CIRRUS).
 *
 * Everything here PATCHES the already-built Enhanced march program text
 * (immersive-cloud-pass.js: tsMarch('cloud-march-r25', marchR25)), after the
 * TRUE_SCALE edits, so every gate that asserts that file's construction lines
 * and the Classic texts keeps reading exactly what it always read. Each edit is
 * an exact, single-match substitution that THROWS on a miss (the R25 swapExact
 * rule); with all three flags off the program is returned untouched.
 *
 * LIVING_CLOUDS — the key light is integrated as optical depth along 2–5 taps
 * (by profile) instead of a weighted density average; the phase function is a
 * two-lobe Henyey–Greenstein (forward + back), and multiple scattering is
 * Wrenninge's octave sum (each octave attenuates less, scatters less and is
 * more isotropic), so lit tops glow, edges toward the sun carry a silver
 * lining and interiors stay luminous grey instead of turning to slate. Beer's
 * "powder" darkens sun-facing interiors seen from the shadow side. The
 * authored ambient (cool lower, bright upper) keeps its shape, but its colour
 * and level are the physical sky's at the deck: the whole dome's irradiance,
 * not the zenith's (the zenith is the dimmest, bluest part of it), dimming
 * with the sky toward sunset as the key does. An ambient that stayed at its
 * daylight level while the key fell outweighed the backlit cores' warm,
 * forward-scattered sun 3:1 at golden hour and turned them zenith blue.
 *
 * FAR_CLOUDS — beyond the 22 km volume, the ray meets the curved cloud shell at
 * mid-deck; one wide-footprint density sample there, an analytic slant optical
 * depth and the same light model give the deck out to the horizon, fading in
 * across the volume's own 16–22 km fade so the two never double. Hazed by the
 * physical aerial volume at its own distance. A cumulus stands as tall as its
 * density clears the threshold, so the slant path runs through that column,
 * not the whole deck: edges are thin and soft, cores opaque. The column's top,
 * sloped by the neighbouring pixels' samples (screen-space derivatives, so no
 * second sample), is the visible surface: lit where it faces the sun, in the
 * cloud's own shadow where it turns away.
 *
 * CIRRUS — a thin, wind-streaked ice layer at ~9.5 km on the same curved world:
 * value noise stretched along the upper wind, strongly forward scattering, lit
 * by the sun as seen from the layer's altitude (it stays gold and pink for
 * minutes after the ground sunset), drifting with the jet-level wind.
 */
import { Vector2, Vector3, Vector4 } from 'three';
import { livingWorldOn, livingWorldBlock } from './living-world.js';
import { skyRadiance } from './atmosphere/model.js';
import { physSkyCpu, PSKY_UNIFORMS } from './atmosphere/runtime.js';
import { PHYS_SKY_TEXT_ACTIVE } from './cinema-sky.js';
import { R25_SKY } from './fly-constants.js';
import { wildCloudAir, wildCloudLight } from './wild/air.js';
// SHIP PASS SKY (SK-4): SKY_LITE's far-cloud reach on phones, and the aerial
// lookup through its reach edit (the base with the flag off).
import { skyLiteFarReachM, PSKY_AERIAL_LOOKUP_GLSL as ATMO_AERIAL_LOOKUP_GLSL } from './sky-lite.js';
// LOOK PASS D (LAYERS, FLY_LOOK_PASS.md): cloud body contrast, a horizon bank and
// the high layer. Every edit below is gated on its dial; flag off = the text above.
import { LOOK_LAYERS_DIALS, LOOK_VOL, LOOK_FORM, LOOK_BANK, LOOK_HIGH, LOOK_LAYERS_SUN, lookLayersProfile } from './look-layers.js';
import { FLIGHT_CLARITY_ON } from './world-clarity.js';
import { SKY_DEPTH_TEXT_ON, skyDepth, easeSkyDepth } from './sky-depth.js';
import { lookTierAllowed } from './look-tier';
import { BAY_CLOUDS_ON, BAY_LIGHT_ON } from './bay-light-flags.js';
import { BAY_CLOUD_LIGHT, bayKeyDepth } from './bay-clouds.js';
import { BAY_SUN_CLOUD } from './bay-light.js';
import { PHOTO_CLOUDS_ON } from './photo-flags.js';

const LIGHT_ON = livingWorldOn('LIVING_CLOUDS');
const FAR_ON = livingWorldOn('FAR_CLOUDS');
// LOOK LAYERS: the volume edit rides LIVING_CLOUDS' light model; the bank rides
// the far deck's helpers; the high layer is the CIRRUS layer on a new field.
const LOOK_VOLUME_ON = LIGHT_ON && LOOK_LAYERS_DIALS.volume > 0;
// The bank and the high layer ride the Living World far layers (their helpers and
// their reach), so pinning those off leaves no LOOK text either.
const LOOK_BANK_ON = FAR_ON && LOOK_LAYERS_DIALS.bank > 0;
const LOOK_HIGH_ON = (LIGHT_ON || FAR_ON) && LOOK_LAYERS_DIALS.high > 0;
const CIRRUS_ON = livingWorldOn('CIRRUS') || LOOK_HIGH_ON;
const LIGHT = livingWorldBlock('LIVING_CLOUDS');
const FAR = livingWorldBlock('FAR_CLOUDS');
const CIRRUS = livingWorldBlock('CIRRUS');

// SKY_DEPTH: cloud-base ambient leans a few percent toward / away from the key
// (text only when the flag is on at load and LIVING_CLOUDS shades the deck).
const SKY_DEPTH_CLOUD_ON = LIGHT_ON && SKY_DEPTH_TEXT_ON;
const SKY_DEPTH_BASE_FROM = 'smoothstep(.02,.92,h));\n';
const SKY_DEPTH_BASE_TO = 'smoothstep(.02,.92,h));\n    ambient*=1.+uSkyDepthCloud*mu*(1.-smoothstep(.02,.45,h));\n';
let skyDepthCloudW;

/** True when any of the three blocks changes the march. */
export const LIVING_MARCH_ACTIVE = LIGHT_ON || FAR_ON || CIRRUS_ON || LOOK_BANK_ON;

/** Per-program edit results ('patched' | 'off'), for the gate and the device report. */
export const LIVING_CLOUD_SHADERS = {};

function swap(src, from, to, name) {
  const at = src.indexOf(from);
  if (at < 0 || src.indexOf(from, at + from.length) >= 0)
    throw new Error(`living-clouds (${name}): anchor ${at < 0 ? 'missing' : 'repeated'}: ${from.slice(0, 70)}`);
  return src.slice(0, at) + to + src.slice(at + from.length);
}
function swapAll(src, from, to, count, name) {
  const parts = src.split(from);
  if (parts.length - 1 !== count) throw new Error(`living-clouds (${name}): ${parts.length - 1} of ${count} anchors: ${from.slice(0, 70)}`);
  return parts.join(to);
}

/** The shared uniform holders (merged into the Enhanced pass's uniforms). */
export const LIVING_CLOUD_UNIFORMS = {
  uLivTaps: { value: 3 },
  uLivPhase: { value: new Vector4(0.62, -0.22, 0.72, 0.24) }, // forward g, back g, forward weight, scale
  uLivOctave: { value: new Vector4(0.5, 0.52, 0.85, 3) }, // extinction, scattering, eccentricity per octave, count
  uLivLight: { value: new Vector4(0.0031, 1, 1, 0.6) }, // key extinction /m per density, direct gain, ambient gain, powder
  uLivSkyTint: { value: new Vector3(1, 1, 1) }, // the sky's light on the deck's upper ambient (colour x level)
  uLivGroundTint: { value: new Vector3(1, 1, 1) }, // the ground's on its lower ambient (the bases face it)
  uLivFar: { value: new Vector4(16000, 22000, 180000, 1) }, // fade in m (start, end), max m, density gain
  uLivFarShape: { value: new Vector4(0.42, 7000, 1, 1) }, // shell height fraction, path cap m, opacity gain, light gain
  uLivWeatherExt: { value: 0 },
  uLivFarAir: { value: new Vector4(0.55, 1, 0, 0) },
  uLivFarForm: { value: new Vector4(1, 2, 2, 0.5) }, // density at a full-deck column, relief, width/height, body density
  uLivFarRes: { value: new Vector4(900, 3500, 0.05, 0) }, // along-shell footprint (m) where the mean takes over (start, end), the mean's cover, -
  uLivCirrus: { value: new Vector4(9500, 0, 0.55, 1) }, // altitude m, coverage, opacity, gain
  uLivCirrusWind: { value: new Vector2(1, 0) },
  uLivCirrusPhase: { value: new Vector2(0, 0) },
  uLivCirrusSun: { value: new Vector4(0, 1, 1, 1) }, // sun elevation at the ground (rad), sun radiance above the air (rgb)
  // LOOK LAYERS (identity values; updateLivingClouds writes the look on High/Ultra)
  uLookVol: { value: new Vector4(0, 1, 0, 0) }, // sky-light extinction per key tau, ambient at the deck floor, rim gain, -
  uLookBank: { value: new Vector4(38000, 170000, 2.6, 0) }, // start m, end m, tower height (deck thicknesses), cover (0 = none)
  uLookBank2: { value: new Vector4(20, 0.92, 0.6, 0) }, // field cells per phase period, opacity, air mix, -
  uLookForm: { value: new Vector4(0, 0, 0.35, 0.45) }, // edge erosion gain, fine billow gain, edge density, base shading top (h)
  uLookHigh: { value: new Vector4(8, 220000, 320000, 0) }, // high layer slant cap, fade start m, fade end m, -
  uLookSun: { value: new Vector4(0, 0, 0, 0) }, // low-sun weight, night weight, high layer low-sun gain, -
};
// SKY_DEPTH: eased look-tier weight x cloudBaseSun (absent with the flag off).
if (SKY_DEPTH_CLOUD_ON) LIVING_CLOUD_UNIFORMS.uSkyDepthCloud = { value: 0 };

// ---------------------------------------------------------------------------
// GLSL
// ---------------------------------------------------------------------------
const DECL = `
uniform float uLivTaps;
uniform vec4 uLivPhase, uLivOctave, uLivLight, uLivFar, uLivFarShape, uLivCirrus, uLivCirrusSun;
uniform vec3 uLivSkyTint, uLivGroundTint;
uniform float uLivWeatherExt;
uniform vec4 uLivFarAir; // aerial mix, eye side of the deck (0 below .. 1 above), -, -
uniform vec4 uLivFarForm; // density at a full-deck column, relief, width/height, body density
uniform vec4 uLivFarRes; // along-shell footprint where the mean takes over (start, end), the mean's cover, -
uniform vec2 uLivCirrusWind, uLivCirrusPhase;
`;

const LIGHT_GLSL = `
// LIVING_CLOUDS: Henyey–Greenstein relative to isotropic (x4pi).
float livHG(float mu,float g){float g2=g*g;return (1.-g2)/pow(max(1.+g2-2.*g*mu,1e-4),1.5);}
float livPhase(float mu,float k){return mix(livHG(mu,uLivPhase.y*k),livHG(mu,uLivPhase.x*k),uLivPhase.z)*uLivPhase.w;}
// Wrenninge's octaves: o-th order light attenuates by a^o, scatters by b^o
// and loses eccentricity by c^o; the sum approximates multiple scattering.
float livScatter(float mu,float tau,float powder){
 float s=0.,a=1.,b=1.,c=1.;
 for(int o=0;o<4;o++){if(float(o)>=uLivOctave.w)break;s+=b*livPhase(mu,c)*exp(-tau*a);a*=uLivOctave.x;b*=uLivOctave.y;c*=uLivOctave.z;}
 // Beer–powder: light builds up a short way inside the cloud, so the sunlit
 // body seen from its shadow side reads darker than its silhouette edge.
 return s*mix(1.,powder,uLivLight.w*(.5-.5*mu));
}
// Optical depth toward the key: density x segment length per tap (5, 4, 3 or
// 2 taps by profile), with the footprint widening along the light path (soft,
// stable self-shadow). Each tap is a full density lookup inside the march, so
// the tap count is the cloud light's main cost.
float livKeyDepth(vec3 p,float fp){
 float t;
 if(uLivTaps>4.5)t=densityAt(p+uCinemaKey*50.,max(fp,12.))*75.+densityAt(p+uCinemaKey*150.,max(fp,38.))*140.+densityAt(p+uCinemaKey*330.,max(fp,82.))*235.
  +densityAt(p+uCinemaKey*620.,max(fp,155.))*385.+densityAt(p+uCinemaKey*1100.,max(fp,275.))*480.;
 else if(uLivTaps>3.5)t=densityAt(p+uCinemaKey*80.,max(fp,20.))*130.+densityAt(p+uCinemaKey*260.,max(fp,65.))*260.
  +densityAt(p+uCinemaKey*600.,max(fp,150.))*445.+densityAt(p+uCinemaKey*1150.,max(fp,290.))*550.;
 else if(uLivTaps>2.5)t=densityAt(p+uCinemaKey*110.,fp)*170.+densityAt(p+uCinemaKey*340.,fp)*335.+densityAt(p+uCinemaKey*780.,fp)*600.;
 else t=densityAt(p+uCinemaKey*170.,fp)*300.+densityAt(p+uCinemaKey*600.,fp)*600.;
 return t*uLivLight.x;
}
`;

const OVER_GLSL = `
// Front-to-back "over" of a premultiplied layer behind what is already held.
void livOver(inout vec3 L,inout float A,vec3 l,float a){L+=(1.-A)*l;A+=(1.-A)*a;}
// First crossing of the bent ray with a true-height shell (cloudRayBounds' terms).
float livShellHit(vec3 r,float y){
 vec2 d=eye.xz-bendCenter;float qa=bendK*dot(r.xz,r.xz),qb=r.y+2.*bendK*dot(d,r.xz),qc=eye.y+bendK*dot(d,d)-y;
 if(abs(qa)<1e-12)return abs(qb)>1e-9?-qc/qb:-1.;
 float disc=qb*qb-4.*qa*qc;if(disc<0.)return -1.;
 float q=-.5*(qb+(qb<0.?-1.:1.)*sqrt(disc));
 float r0=q/qa,r1=abs(q)>1e-12?qc/q:-1.,lo=min(r0,r1),hi=max(r0,r1);
 return lo>=0.?lo:hi;
}
// d(true height)/d(true metre) of the bent ray at t: the slant through a layer.
float livSlope(vec3 r,float t,float metricRay){vec2 d=eye.xz+r.xz*t-bendCenter;return (r.y+2.*bendK*dot(d,r.xz))/metricRay;}
`;

// The air in front of a far layer: the physical aerial volume at its own
// distance (PHYS_SKY), or the authored extinction toward the sky otherwise,
// then the weather-only veil, exactly as the composite treats near clouds.
const AIR_GLSL = PHYS_SKY_TEXT_ACTIVE
  ? `${ATMO_AERIAL_LOOKUP_GLSL}
vec3 livAir(vec3 r,vec3 tr,float m,vec3 c){
 vec3 S,T,dir=normalize(vec3(r.x/metricScale,r.y,r.z/metricScale));
 pskyAerial(dir,m*.001,S,T);
 // The aerial pass mixes the same physics into the terrain at uLivFarAir.x
 // (AerialPerspective's 0.55): far layers take the same mix, so a cloud and
 // the ground behind it fade into one air instead of the cloud yellowing.
 c=mix(c,c*T+S*uPskySunIllum+pskyNightAir(dir)*(1.-T),uLivFarAir.x);
 return mix(cinemaSky(tr),c,exp(-uLivWeatherExt*m));
}
`
  : `
vec3 livAir(vec3 r,vec3 tr,float m,vec3 c){return mix(cinemaSky(tr),c,exp(-(uCinemaAir.x*uLivFarAir.x+uLivWeatherExt)*m));}
`;

const FAR_GLSL = `
// FAR_CLOUDS: the light on a far cloud of density d whose visible surface faces
// n. Seen from above, that surface is the column's top: the sun reaches a slope
// that faces it through little cloud and the far slope through the cloud's
// body (at least uLivFarForm.w dense; its own shadow side); the sky lights what
// faces up, the walls see the ground too. From below, the base under the whole
// deck.
vec3 livFarLight(float d,vec3 n,vec3 tr,float above){
 float tauBase=d*uLivLight.x*thickness*.62/max(uCinemaKey.y,.04);
 float tau=mix(tauBase,max(d,uLivFarForm.w)*uLivLight.x*thickness*(.5-.5*dot(n,uCinemaKey)),above);
 float mu=dot(tr,uCinemaKey),powder=1.-exp(-d*2.4);
 vec3 amb=mix(uCinemaCloudLower*uLivGroundTint,uCinemaCloudUpper*uLivSkyTint,mix(.62,.2+.8*n.y,above));
 return amb*uLivLight.z*(.62+.38*powder)+uCinemaKeyColor*uCinemaAir.w*livScatter(mu,tau,powder)*uLivLight.y*uLivFarShape.w;
}
// FAR_CLOUDS: the deck past the volume, on the curved mid-deck shell.
void livFarDeck(vec3 r,vec3 tr,float metricRay,float rayCone,float sceneT,inout vec3 L,inout float A){
 if(uLivFar.z<=0.)return;
 // From above the volume shows cloud tops, from below their bases: the far
 // sample sits where the volume's visible surface is, so the two agree across
 // the hand-over band instead of stacking a flat mid-deck slice under the tops.
 float side=uLivFarAir.y;
 float shell=base+thickness*mix(uLivFarShape.x-.14,uLivFarShape.x+.2,side);
 float t=livShellHit(r,shell);
 float m=t*metricRay;
 float reach=t>0.?smoothstep(uLivFar.x,uLivFar.y,m)*(1.-smoothstep(uLivFar.z*.72,uLivFar.z,m)):0.;
 // Out of the ring there is nothing to draw (and its edge is where the fade
 // is 0, so a slope lost across it is never seen).
 if(reach<=.001)return;
 vec3 p=metric(eye+r*t);
 // A pixel's footprint along the shell: across a grazing view it spans
 // kilometres and many clouds (measured: 6-11 km per cloud-resolution row near
 // the horizon from cruise; the whole far ring from just under the deck).
 float slope=max(abs(livSlope(r,t,metricRay)),.005),along=t*rayCone/slope;
 // A footprint this wide reads only the bank and billow scales: the far deck
 // never carries detail that would crawl as the camera moves.
 float d=densityAt(p,max(max(t*rayCone*1.6,600.),along*.5))*uLivFar.w;
 // A cumulus stands as tall as its density clears the threshold: the column
 // under this sample, and its top's horizontal slope from the neighbouring
 // pixels (a 2x2 solve of the column's screen derivatives against the shell
 // position's), so the one sample also gives the cloud its shape. Behind
 // terrain the sample is still taken, so a ridge does not slope the clouds
 // beside it.
 float col=thickness*smoothstep(0.,uLivFarForm.x,d);
 vec3 px=dFdx(p),py=dFdy(p);float cx=dFdx(col),cy=dFdy(col),det=px.x*py.z-px.z*py.x;
 vec2 g=abs(det)>1.?vec2(py.z*cx-px.z*cy,px.x*cy-py.x*cx)/det:vec2(0.);
 g*=uLivFarForm.y/max(1.,length(g)*.2);
 // No return from here on: one would let the compiler sink the derivatives
 // into divergent flow (measured: zero slope in every quad a cloud's edge
 // crosses). An empty or hidden sample only weighs nothing.
 // The slant path crosses that column, not the whole deck, and at a grazing
 // angle no more of it than a cumulus is wide (about its height times
 // uLivFarForm.z): thin edges let the ground through and fade, cores stay opaque.
 float path=min(col*min(.8/max(slope,.025),uLivFarForm.z),uLivFarShape.y);
 float a=(1.-exp(-d*.0027*path*uLivFarShape.z))*step(.002,d);
 // Where a pixel spans more of the shell than single clouds, it sees the
 // deck's mean instead: uLivFarRes.z of it covered, lit like a top. Structure
 // a pixel cannot resolve is replaced by its mean, never aliased, so the deck
 // runs to the horizon as one soft band and holds still in motion.
 float u=smoothstep(uLivFarRes.x,uLivFarRes.y,along),aBand=uLivFarRes.z;
 vec3 n=normalize(vec3(-g.x,1.,-g.y));
 // From above the tops' own slopes take the sun at any height, a low one too
 // (the base model's slant through the whole deck left far tops grey at sunset).
 float above=side;
 float cover=mix(a,aBand,u);
 vec3 c=(livFarLight(d,n,tr,above)*a*(1.-u)+livFarLight(uLivFarForm.w,vec3(0.,1.,0.),tr,above)*aBand*u)/max(cover,1e-4);
 c=livAir(r,tr,m,c);
 cover*=t<sceneT?reach:0.;
 livOver(L,A,c*cover,cover);
}
`;

const CIRRUS_GLSL = `
// CIRRUS: value noise whose lattices tile the cloud phase's 131072-unit period
// exactly (x cells 2048 units, z cells 512: 64 and 256 per period; octaves at
// integer multiples; hash period 64), so the periodic phase wraps without a
// seam. Streaks run west-east, the prevailing jet-stream direction: rotating
// the field by the live wind would swing the whole pattern about a point
// thousands of kilometres away whenever the wind veered.
float livCH(vec2 c,vec2 period){c=mod(c,period);vec3 q=fract(vec3(c.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float livCN(vec2 p,vec2 period){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(livCH(i,period),livCH(i+vec2(1,0),period),f.x),mix(livCH(i+vec2(0,1),period),livCH(i+vec2(1,1),period),f.x),f.y);}
float livCirrusDensity(vec2 xz,float lod){
 // Where the layer is at all: soft patches tens of kilometres across.
 vec2 pa=xz/16384.;
 float cover=livCN(pa,vec2(8.))*.65+livCN(pa*2.+vec2(3.,1.),vec2(16.))*.35;
 float cov=uLivCirrus.y;
 float area=smoothstep(1.-cov-.12,1.-cov+.18,cover);
 if(area<=0.)return 0.;
 // Filaments: thin ridges along the streak axis, bent gently by the cover
 // field (the hooked "mares' tails"), with a finer grain inside them.
 vec2 ps=vec2(xz.x/4096.,xz.y/256.+(cover-.5)*6.);
 float ridge=1.-abs(livCN(ps,vec2(32.,64.))*2.-1.);
 float fil=ridge*ridge*ridge*ridge;
 float fine=livCN(vec2(xz.x/2048.,xz.y/128.),vec2(64.));
 // Unresolved filaments are replaced by their mean, never aliased.
 return area*mix(fil*(.55+.45*fine),.3,lod);
}
void livCirrus(vec3 r,vec3 tr,float metricRay,float rayCone,float sceneT,inout vec3 L,inout float A){
 if(uLivCirrus.y<=.001)return;
 float t=livShellHit(r,uLivCirrus.x);
 if(t<=0.||t>=sceneT)return;
 float m=t*metricRay;
 vec3 p=metric(eye+r*t);
 // The cloud field's own geographic frame (the periodic phase), plus the
 // layer's faster upper-wind drift.
 vec2 xz=vec2(p.x*metricScale+phase.x,p.z*metricScale+phase.z)+uLivCirrusPhase;
 float lod=clamp(log2(max(1.,t*rayCone*2.5/256.))/3.,0.,1.);
 float d=livCirrusDensity(xz,lod);
 if(d<.003)return;
 float slant=1./max(abs(livSlope(r,t,metricRay)),.06);
 float a=(1.-exp(-d*.42*min(slant,8.)))*uLivCirrus.z*(1.-smoothstep(220000.,320000.,m));
 // The sun seen from the layer: ~3 degrees of horizon dip at 9.5 km keep it
 // lit after the ground sunset, reddened by the long path (fleet-trails' law).
 float dip=sqrt(2.*uLivCirrus.x/6371000.),el=uLivCirrusSun.x+dip;
 float lit=smoothstep(-.012,.012,el);
 float airMass=exp(-uLivCirrus.x/8500.)/(sin(max(el,0.))+.028);
 vec3 sunTint=exp(-vec3(.032,.072,.16)*airMass);
 // Ice crystals: a strong forward lobe and a faint 22-degree-halo shoulder.
 float mu=dot(tr,uCinemaSun);
 float ph=.55+1.6*pow(max(0.,mu),6.)+.18*smoothstep(.90,.93,mu)*(1.-smoothstep(.93,.96,mu));
 vec3 sun=uLivCirrusSun.yzw*sunTint*lit*ph;
 vec3 c=(sun+mix(uCinemaCloudLower,uCinemaCloudUpper,.9)*uLivSkyTint*.55)*uLivCirrus.w;
 c=livAir(r,tr,m,c);
 livOver(L,A,c*a,a);
}
`;

// ---------------------------------------------------------------------------
// LOOK LAYERS (FLY_LOOK_PASS.md, stream D)
// ---------------------------------------------------------------------------
const LOOK_DECL = `
uniform vec4 uLookVol, uLookBank, uLookBank2, uLookHigh, uLookSun;
`;

// The cloud form (march only): the cellular body billows at its edges. The
// existing erosion octave and a finer billow octave (the body's own cellular
// channel at 10/8 the frequency, ~100-200 m lobes) are added zero-mean where
// the density is low, so the deck keeps its coverage while its silhouettes and
// thin edges break into lobes; cores stay solid. The fine octave fades to its
// mean as the footprint grows (never aliased) and is not fetched past it.
// Identity at uLookForm.xy = 0.
const LOOK_FORM_DECL_FROM = 'float cinemaDensity(vec3 q,float footprint,float h){';
const LOOK_FORM_DECL_TO = 'uniform vec4 uLookForm;\nfloat cinemaDensity(vec3 q,float footprint,float h){';
const LOOK_FORM_FROM = ' float d=max(0.,body-max(0.,1.-shape)*.52-.19-(1.-erosion)*.18)*4.;';
const LOOK_FORM_TO = ` float d0=body-max(0.,1.-shape)*.52-.19-(1.-erosion)*.18;
 float lookEdge=uLookForm.x+uLookForm.y>0.?1.-smoothstep(0.,uLookForm.z,d0):0.;
 float lookFineLod=log2(max(1.,footprint*10./128.));
 float lookFine=.5;
 if(uLookForm.y>0.&&lookFineLod<3.&&lookEdge>.001)lookFine=mix(textureLod(cinemaNoiseVolume,q*10./8.+vec3(.37,.11,.73),lookFineLod).r,.5,smoothstep(1.5,3.,lookFineLod));
 float d=max(0.,d0+lookEdge*((erosion-.5)*uLookForm.x+(lookFine-.5)*uLookForm.y)*2.)*4.;`;

// At grazing angles the ray stride can exceed 100 m. The fine octave then
// averages out before the bank has any visible surface relief. Use a broader,
// decorrelated billow at those scales, still filtered by the actual footprint.
// This uses the existing edge sampler and leaves the base cloud field intact.
const CLARITY_FORM = ` float d0=body-max(0.,1.-shape)*.52-.19-(1.-erosion)*.18;
 float edge=1.-smoothstep(0.,uLookForm.z,d0);
 float billow=.5;
 float lod=log2(max(1.,footprint*3.5/128.));
 if(uLookForm.y>0.&&lod<3.&&edge>.001){
   float sampleValue=textureLod(cinemaNoiseVolume,q.zxy*(3.5/8.)+vec3(.37,.11,.73),lod).r;
   billow=mix(sampleValue,.5,smoothstep(1.5,3.,lod));
 }
 float d=max(0.,d0+edge*((erosion-.5)*uLookForm.x+(billow-.5)*uLookForm.y)*2.)*4.;`;

// The cloud body: the bulk between a sample and the sky (the key's optical
// depth stands in for it) shades the sky light, and the deck floor sees least
// sky, so bases go flat and shaded under bright crowns; thin cloud seen toward
// the sun takes a silver edge. Identity at uLookVol.xyz = (0, 1, 0).
const LOOK_LIGHT_TO_B = `    float powder=1.-exp(-d*2.4);
    // r3: the ground's bounce tint (green-brown over the Alps) read as dirt on the
    // bases at noon; it is mostly greyed and cooled (identity at uLookVol.y = 1).
    // r5: at noon (no low-sun or night weight) the bounce is fully greyed, not 0.8.
    vec3 lookGT=mix(uLivGroundTint,vec3(dot(uLivGroundTint,vec3(.3,.55,.15)))*vec3(.94,.99,1.08),min(.8+.2*(1.-smoothstep(0.,.25,uLookSun.x))*(1.-uLookSun.y),(1.-uLookVol.y)*2.4));
    vec3 ambient=mix(uCinemaCloudLower*lookGT,uCinemaCloudUpper*uLivSkyTint,smoothstep(.02,.92,h));
    // The key's depth stands in for the bulk overhead only while the key is high.
    // r3: at night the bulk overhead never takes a base below ~0.65 of its sky light
    // (black holes in night clouds); the base shading goes cool blue-grey, not brown.
    float lookBd=(1.-smoothstep(0.,uLookForm.w,h))*(1.-uLookVol.y);
    ambient*=max(exp(-cloudShade*uLookVol.x*smoothstep(.12,.6,uCinemaKey.y)),uLookSun.y*.65);
    ambient=mix(ambient,vec3(dot(ambient,vec3(.3,.55,.15)))*vec3(.9,.98,1.12),min(1.,lookBd*1.8))*(1.-lookBd);
    // r3: toward a low sun the forward lobe and the silver edge are capped, so the
    // clouds round the sun stay warm and translucent instead of a white sheet.
    float lookSunNear=uLookSun.x*smoothstep(.6,.95,mu);
    color=ambient*uLivLight.z*(.62+.38*powder)+uCinemaKeyColor*uCinemaAir.w*(livScatter(mu,cloudShade,powder)*uLivLight.y*(1.-.4*lookSunNear)
      +pow(max(0.,mu),6.)*exp(-cloudShade*.5)*(1.-powder)*uLookVol.z*(1.-.8*lookSunNear));
`;

// The horizon bank: four rings of cumulus towers at fixed ground distances past
// the volume, front to back (one exact sample per ring). Lattices tile the cloud
// phase's 131072-unit period (cells per period = uLookBank2.x, a multiple of 4).
// r4: the shaded band under a lit crown read brown at noon (a warm key, dimmed, under
// the art grade's warm lit end): there the whole colour goes to a cool blue-grey of the
// same luminance. Noon only (off by a 0.25 low-sun weight and at night), so golden,
// dusk and night are untouched; identity at uLookVol.y = 1.
// r5: the half-lit band just above the base (1-lit 0.1..0.4) still read tan on powell and
// street noon; the cool now starts at 1-lit 0.02 and is full by 0.4 (lit tops keep 0).
const LOOK_COOL_FROM = '+uCinemaKeyColor*silver*.65*(1.-uCinemaLight.w),art);';
const LOOK_COOL_TO = `+uCinemaKeyColor*silver*.65*(1.-uCinemaLight.w),art);
    float lookCool=min(1.,(1.-uLookVol.y)*2.4)*(1.-smoothstep(0.,.25,uLookSun.x))*(1.-uLookSun.y)*smoothstep(.02,.4,1.-lit);
    color=mix(color,vec3(dot(color,vec3(.2126,.7152,.0722)))*vec3(.9,.98,1.13),lookCool);`;

const LOOK_BANK_GLSL = `
// Smooth union of two heights (k scales with the smaller, so nothing is added where
// either is 0): neighbouring turrets merge into one mass instead of a row of bumps.
float lookSmax(float a,float b,float k){k*=clamp(min(a,b)*6.,0.,1.);if(k<1e-4)return max(a,b);float h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25;}
// A cumulus silhouette is a union of rounded turrets: domes on a jittered lattice
// (cells per phase period n). cover is the share of cells that hold a tower;
// tallK lets a few of them stand as towering cumulus (height 1) above the rest.
// Value noise (tried first) peaked into tents and read as snow mountains.
float lookDomes(vec2 u,float n,float cover,float seed,float tallK){
 vec2 c=floor(u);float h=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 cc=c+vec2(float(i),float(j));
  float a=livCH(cc+seed,vec2(n)),b=livCH(cc+seed+vec2(17.,5.),vec2(n)),e=livCH(cc+seed+vec2(3.,29.),vec2(n));
  float on=smoothstep(a,a+.2,cover);
  if(on<=0.)continue;
  float tall=tallK*smoothstep(.8,.94,fract(e*7.31+b*3.17));
  float hg=mix((.28+.72*b*b)*.6,1.,tall)*on;
  vec2 o=cc+.15+.7*vec2(b,e);
  float d=length(u-o)/mix(.36+.42*e,.42+.12*e,tall);
  // Round domes; a towering one is a column with a rounded crown.
  float d2=d*d;
  h=lookSmax(h,hg*sqrt(max(0.,1.-mix(d2,d2*d2,tall))),.08);
 }
 return h;
}
// The tower field: x the top (0..1 of the bank height), y the cluster field.
// Towers gather in groups tens of kilometres across with clear gaps between
// them, the groups carry a low connecting mass, and the tall ones stand there.
vec2 lookBankTop(vec2 xz,float lod){
 float n=uLookBank2.x;vec2 u=xz/131072.*n;
 float cl=smoothstep(.22,.78,livCN(u*.25+vec2(.13,.71),vec2(n*.25)));
 float big=lookDomes(u,n,uLookBank.w*mix(.2,1.8,cl),0.,cl);
 float mass=smoothstep(.45,.9,cl)*(.02+.14*smoothstep(.3,.9,livCN(u*3.+vec2(.4,.9),vec2(n*3.))));
 big=lookSmax(big,mass,.1);
 if(big<=0.)return vec2(0.,cl);
 float small=lod<.99?lookDomes(u*3.+vec2(.37,.61),3.*n,.75,7.,0.):0.;
 return vec2(min(1.,big+mix(small,.4,lod)*.22*smoothstep(0.,.15,big)),cl);
}
void lookBank(vec3 r,vec3 tr,float metricRay,float rayCone,float sceneT,inout vec3 L,inout float A){
 if(uLookBank.w<=.001)return;
 // Four rings of towers at fixed ground distances from the eye, front to back.
 // Each ring is one sample: where the ray crosses that distance, it is inside a
 // tower if the tower field's top stands above the ray's true height there. A
 // ray march across the ring (tried first) needed 28 jittered steps and still
 // read as speckle; a ring is exact and costs a few field reads.
 float hz=length(r.xz);
 if(hz<1e-4)return;
 float topH=thickness*uLookBank.z;
 float eyeY=metric(eye).y;
 // From above the bank tops its rings would read as cards: it stands down there.
 float vis=1.-smoothstep(base+topH*.9,base+topH*1.35,eyeY);
 if(vis<=.001)return;
 // Under the towers the bank's base dissolves into the boundary-layer haze down
 // to the horizon (yG, sea level in tower units); thinner seen from above.
 float above=smoothstep(base,base+thickness*1.5,eyeY);
 float yG=-base/topH;
 vec2 kd=normalize(uCinemaKey.xz+vec2(1e-5,0.));
 float mu=dot(tr,uCinemaKey);
 float ph=livPhase(mu,1.)+.08;
 float low=uLookSun.x,nt=uLookSun.y;
 vec3 sky=vec3(-1.);
 for(int i=0;i<4;i++){
  float k=float(i)/3.;
  float m=mix(uLookBank.x*1.55,uLookBank.y*.88,k*k*.6+k*.4);
  float t=m*metricScale/hz;
  if(t>=sceneT)break;
  vec3 p=metric(eye+r*t);
  float y=(p.y-base)/topH;
  if(y<yG||y>1.)continue;
  // Each ring reads the field shifted, so the rings are different towers.
  vec2 xz=vec2(p.x*metricScale+phase.x,p.z*metricScale+phase.z)+vec2(9137.,4721.)*float(i);
  float lod=smoothstep(600.,2400.,t*rayCone);
  vec2 tc=lookBankTop(xz,lod);
  float top=tc.x;
  // Soft edges (the near clouds' softness at this distance), softer on far rings.
  float w=.05+.05*k+.08*lod;
  float body=smoothstep(0.,w,top-y);
  float skirt=max(smoothstep(0.,.1,top),smoothstep(.4,.85,tc.y)*.8)*(1.-above)*(1.-smoothstep(-.12,.04,y));
  float inside=max(body,skirt);
  if(inside<=.001)continue;
  // Self-shadow: the tower still standing at this height one step sunward.
  float sunward=lookBankTop(xz+kd*3000.,lod).x;
  // (A low sun grazes over the neighbours: full self-shadow there left only a thin
  // lit rim on every crown, which read as an outline.)
  float shade=smoothstep(y-.05,y+.2,sunward)*(1.-.6*clamp(uCinemaKey.y*1.6,0.,1.))*(1.-.6*low);
  float rel=clamp(y/max(top,.05),0.,1.),crown=smoothstep(.3,.95,rel)*step(0.,y);
  // The lower tower stands in the shadow of its own overhang and the bank's mass.
  float lit=mix(1.,.22,shade*(1.-crown*.7))*mix(.3,1.,smoothstep(.05,.7,rel));
  // The lit cap a low sun reaches: the top of the tower only.
  float cap=smoothstep(.4,.95,rel)*step(0.,y);
  vec3 amb=mix(uCinemaCloudLower*uLivGroundTint,uCinemaCloudUpper*uLivSkyTint,mix(.15,1.,crown));
  // A low sun lights only the crowns; bodies and bases stand in shadow.
  amb*=mix(1.,.5,low*(1.-cap));
  vec3 c=amb*uLivLight.z*(.7+.3*crown)+uCinemaKeyColor*uCinemaAir.w*uLivLight.y*lit*ph*mix(1.,cap*1.15,low)*(1.-nt);
  if(sky.x<0.)sky=cinemaSky(tr);
  // Atmospheric perspective by ring: the nearest keeps its contrast, the farthest
  // merges into the horizon's own colour (peach toward a low sun, lavender away).
  c=mix(c,livAir(r,tr,m,c),min(1.,uLookBank2.z*mix(.55,1.25,k)+.35*(1.-smoothstep(-.1,.3,y))));
  // A low sun leaves the bodies dark in the horizon's tint; the far rings and the
  // sinking bases take the haze itself.
  c=mix(c,sky*.55,low*(1.-cap)*.75);
  c=mix(c,sky,clamp(.55*k*k+(1.-smoothstep(-.15,.08,y))*.65,0.,1.));
  // Night: silhouettes darker than the sky behind them, no lit rim.
  c=mix(c,sky*.4,nt*.9);
  float a=inside*uLookBank2.y*vis*mix(1.,.82,k);
  livOver(L,A,c*a,a);
  if(A>.985)break;
 }
}
`;

// The high layer: fibres from the cellular cloud volume stretched 6:1 along the
// streak axis and bent by the cover field, in place of the value-noise ridges
// on a fixed lattice that read as fish scales (CIRRUS's 2026-10-20 report).
// Lattices tile the phase period (131072/6 and 131072/36 units per volume).
// uLookVol.w is the fibre threshold.
const LOOK_CIRRUS_FROM = ` vec2 ps=vec2(xz.x/4096.,xz.y/256.+(cover-.5)*6.);
 float ridge=1.-abs(livCN(ps,vec2(32.,64.))*2.-1.);
 float fil=ridge*ridge*ridge*ridge;
 float fine=livCN(vec2(xz.x/2048.,xz.y/128.),vec2(64.));
 // Unresolved filaments are replaced by their mean, never aliased.
 return area*mix(fil*(.55+.45*fine),.3,lod);`;
const LOOK_CIRRUS_FADE_FROM = 'float a=(1.-exp(-d*.42*min(slant,8.)))*uLivCirrus.z*(1.-smoothstep(220000.,320000.,m));';
// Grazing stacks of fibres near the horizon would sum to one white band: the
// slant gain is capped lower and the layer thins out well before the horizon.
// r3: at a low sun the layer THINS (uLookSun.x the low-sun weight, z the thinning),
// and more so within ~40 deg of the sun (uLookHigh.w), so the sun reads as a disc
// with a glow, not a white sheet. Below the horizon (dusk, uLookSun.w the dimming)
// the fibres' sun light drops and goes rose-grey, under the horizon glow.
const LOOK_CIRRUS_FADE_TO = `float lookLow=uLookSun.z*uLookSun.x;
 float lookNear=uLookSun.x*uLookHigh.w*smoothstep(.77,.98,dot(tr,uCinemaSun));
 float lookDusk=uLookSun.w*(1.-smoothstep(-.035,.05,uLivCirrusSun.x));
 float a=min(.95,(1.-exp(-d*.42*min(slant,uLookHigh.x)))*uLivCirrus.z)*(1.-lookLow)*(1.-lookNear)*(1.-.5*lookDusk)*(1.-smoothstep(uLookHigh.y,uLookHigh.z,m));`;
// r4: golden hour keeps a light high layer AWAY from the sun (more than ~70 deg from
// it): uLookBank2.w adds cover there (the patch field decides where, so it varies by
// place); within 70 deg of the sun nothing changes. The sun term is already warm.
const LOOK_AWAY_DECL_FROM = 'float livCirrusDensity(vec2 xz,float lod){';
const LOOK_AWAY_DECL_TO = 'float lookCovAway=0.;\nfloat livCirrusDensity(vec2 xz,float lod){';
const LOOK_AWAY_COV_FROM = ' float cov=uLivCirrus.y;';
const LOOK_AWAY_COV_TO = ' float cov=uLivCirrus.y+lookCovAway;';
const LOOK_AWAY_FROM = ' float d=livCirrusDensity(xz,lod);';
const LOOK_AWAY_TO = ' lookCovAway=uLookBank2.w*(1.-smoothstep(0.,.34,dot(tr,uCinemaSun)));\n float d=livCirrusDensity(xz,lod);';
const LOOK_CIRRUS_SUN_FROM = 'vec3 sun=uLivCirrusSun.yzw*sunTint*lit*ph;';
const LOOK_CIRRUS_SUN_TO = `vec3 sun=uLivCirrusSun.yzw*sunTint*lit*ph*mix(vec3(1.),vec3(1.,.86,.7),uLookSun.x)*(1.-.55*lookNear);
 sun=mix(sun,vec3(dot(sun,vec3(.3,.5,.2)))*vec3(1.,.84,.9),min(1.,lookDusk*1.25))*(1.-lookDusk);`;
const LOOK_CIRRUS_TO = ` // Bend the fibres by a kilometre-scale field so no two run parallel for long.
 float bend=livCN(vec2(xz.x/8192.,xz.y/4096.),vec2(16.,32.))-.5;
 // r3: half the streak length (12 volumes per period, was 6): long fibres fanned out
 // overhead like a radial blur.
 vec3 qa=vec3(xz.x/10922.667,.37+cover*.15,xz.y/6553.6+(cover-.5)*1.2+bend*.45);
 float lodT=lod*3.;
 float s=textureLod(cinemaNoiseVolume,qa,lodT).r*.5
  +textureLod(cinemaNoiseVolume,vec3(qa.x*2.,qa.y+.29,qa.z*2.6+bend*.3),lodT+.6).r*.3
  +textureLod(cinemaNoiseVolume,qa*vec3(4.,1.,5.)+vec3(.31,.19,.57),lodT+1.5).g*.2;
 float fil=smoothstep(uLookVol.w,uLookVol.w+.22,s);
 // Unresolved fibres are replaced by their mean, never aliased.
 return area*mix(fil,.3,lod)*cinemaNoiseReady;`;

// ---------------------------------------------------------------------------
// The march patch
// ---------------------------------------------------------------------------
const LIGHT_FROM_A = `    float cloudShade;
    if(lightSamples<2.5)cloudShade=densityAt(p+uCinemaKey*170.,footprint)*.55+densityAt(p+uCinemaKey*600.,footprint)*.45;
    else cloudShade=densityAt(p+uCinemaKey*110.,footprint)*.38+densityAt(p+uCinemaKey*340.,footprint)*.34+densityAt(p+uCinemaKey*780.,footprint)*.28;
    float lit=exp(-cloudShade*mix(4.1,5.5,uCinemaArt*uCinemaLight.x));
`;
const LIGHT_TO_A = `    // LIVING_CLOUDS: integrated optical depth toward the key (cloudShade is tau now).
    float cloudShade=livKeyDepth(p,footprint);
    float lit=exp(-cloudShade);
`;
const LIGHT_FROM_B = `    float phase=.24+.38*pow(max(0.,mu),8.)+.10*pow(max(0.,-mu),3.);
    float powder=1.-exp(-d*2.4);
    float multi=(1.-exp(-cloudShade*1.2))*.085;
    vec3 ambient=mix(uCinemaCloudLower,uCinemaCloudUpper,smoothstep(.02,.92,h));
    color=ambient*(.43+.20*powder)+uCinemaKeyColor*uCinemaAir.w*(lit*phase*(.82+.24*powder)+multi);
`;
const LIGHT_TO_B = `    float powder=1.-exp(-d*2.4);
    vec3 ambient=mix(uCinemaCloudLower*uLivGroundTint,uCinemaCloudUpper*uLivSkyTint,smoothstep(.02,.92,h));
    color=ambient*uLivLight.z*(.62+.38*powder)+uCinemaKeyColor*uCinemaAir.w*livScatter(mu,cloudShade,powder)*uLivLight.y;
`;
// The art's "cool interiors" multiplied shade by (.70,.80,1.02): with the sky's
// own colour now in the ambient that counted the blue twice (measured: shaded
// bases at a 30-deg sun went violet, b/r 1.8). The sculpting stays, neutral.
const ART_FROM = 'color*mix(vec3(.70,.80,1.02),vec3(1.10,1.04,.92),lit)';
const ART_TO = 'color*mix(vec3(.80),vec3(1.10,1.04,.92),lit)';

/**
 * Patch the built Enhanced march (after TRUE_SCALE). Returns the input when
 * every block is off.
 */
export function livingMarch(src, name = 'cloud-march-r25') {
  if (!LIVING_MARCH_ACTIVE) {
    LIVING_CLOUD_SHADERS[name] = 'off';
    return src;
  }
  const ts = src.includes('vec3 tsTrueRay(vec3 r)');
  const trueRay = ts ? 'tsTrueRay(ray)' : 'ray';
  const sceneDist = ts ? 'tsSceneDistanceAt(vUv)' : 'distanceAt(vUv)';
  const look = LOOK_VOLUME_ON || LOOK_BANK_ON || LOOK_HIGH_ON;
  let cirrusText = CIRRUS_GLSL;
  if (LOOK_HIGH_ON) {
    cirrusText = swap(swap(swap(cirrusText, LOOK_CIRRUS_FROM, LOOK_CIRRUS_TO, name), LOOK_CIRRUS_FADE_FROM, LOOK_CIRRUS_FADE_TO, name), LOOK_CIRRUS_SUN_FROM, LOOK_CIRRUS_SUN_TO, name);
    cirrusText = swap(swap(swap(cirrusText, LOOK_AWAY_DECL_FROM, LOOK_AWAY_DECL_TO, name), LOOK_AWAY_COV_FROM, LOOK_AWAY_COV_TO, name), LOOK_AWAY_FROM, LOOK_AWAY_TO, name);
  }
  let out = swap(src, 'void main(){', `${DECL}${SKY_DEPTH_CLOUD_ON ? 'uniform float uSkyDepthCloud;\n' : ''}${look ? LOOK_DECL : ''}${LIGHT_GLSL}${OVER_GLSL}${AIR_GLSL}${FAR_GLSL}${cirrusText}${LOOK_BANK_ON ? LOOK_BANK_GLSL : ''}\nvoid main(){`, name);
  if (LOOK_VOLUME_ON) {
    out = swap(out, LOOK_FORM_DECL_FROM, LOOK_FORM_DECL_TO, name);
    out = swap(out, LOOK_FORM_FROM, FLIGHT_CLARITY_ON ? CLARITY_FORM : LOOK_FORM_TO, name);
  }
  if (LIGHT_ON) {
    out = swap(out, LIGHT_FROM_A, LIGHT_TO_A, name);
    const lightToB = LOOK_VOLUME_ON ? LOOK_LIGHT_TO_B : LIGHT_TO_B;
    out = swap(out, LIGHT_FROM_B, SKY_DEPTH_CLOUD_ON ? swap(lightToB, SKY_DEPTH_BASE_FROM, SKY_DEPTH_BASE_TO, name) : lightToB, name);
    out = swap(out, ART_FROM, ART_TO, name);
    if (LOOK_VOLUME_ON) out = swap(out, LOOK_COOL_FROM, LOOK_COOL_TO, name);
    if (!PHOTO_CLOUDS_ON && (BAY_CLOUDS_ON || BAY_LIGHT_ON)) {
      if(BAY_CLOUDS_ON)out=bayKeyDepth(out);
      // Keep the original moonlight. The daytime body and the low-sun light
      // can be enabled independently, and neither touches silhouette rejection.
      const from='    float powder=1.-exp(-d*2.4);', end='\n  }\n  float alpha=';
      const i=out.indexOf(from), j=out.indexOf(end,i);
      if(i<0||j<0||out.indexOf(from,i+from.length)>=0)throw Error('Biscayne cloud lighting anchor changed');
      const original=out.slice(i,j);
      const form=BAY_CLOUDS_ON?'    if(uCinemaSun.y>-.10){'+BAY_CLOUD_LIGHT+'    }else{\n'+original+'\n    }':original;
      out=out.slice(0,i)+form+(BAY_LIGHT_ON?BAY_SUN_CLOUD:'')+out.slice(j);
    }
  }
  if (FAR_ON || CIRRUS_ON || LOOK_BANK_ON) {
    // The far layers sit behind everything the volume holds (the camera is
    // below the cirrus everywhere it flies at cruise; above it, the cirrus
    // goes in front, the second branch). Computed before the slab bounds so
    // the empty-slab early returns still carry them.
    const far = FAR_ON ? ` if(uCinema>.5)livFarDeck(ray,livTR,metricRay,rayCone,livSceneT,livFarL,livFarA);\n` : '';
    const bank = LOOK_BANK_ON ? ` if(uCinema>.5)lookBank(ray,livTR,metricRay,rayCone,livSceneT,livFarL,livFarA);\n` : '';
    const cirrus = CIRRUS_ON ? ` if(uCinema>.5&&eye.y<uLivCirrus.x)livCirrus(ray,livTR,metricRay,rayCone,livSceneT,livFarL,livFarA);\n` : '';
    const front = CIRRUS_ON ? ` vec3 livTopL=vec3(0.);float livTopA=0.;if(uCinema>.5&&eye.y>=uLivCirrus.x)livCirrus(ray,livTR,metricRay,rayCone,livSceneT,livTopL,livTopA);\n` : ` vec3 livTopL=vec3(0.);float livTopA=0.;\n`;
    out = swap(out, ' float low=base-600.,high=base+thickness;',
      ` vec3 livTR=${trueRay};float livSceneT=${sceneDist};\n vec3 livFarL=vec3(0.);float livFarA=0.;\n${front}${far}${bank}${cirrus} float low=base-600.,high=base+thickness;`, name);
    // Empty-slab exits keep the layers behind (and the cirrus in front).
    out = swapAll(out, 'gl_FragColor=vec4(0,0,0,1);return;}',
      'livOver(livTopL,livTopA,livFarL,livFarA);gl_FragColor=vec4(livTopL,1.-livTopA);return;}', 2, name);
    out = swap(out, ' gl_FragColor=vec4(light,trans);\n}',
      ' light+=trans*livFarL;trans*=1.-livFarA;\n vec3 livOL=livTopL;float livOA=livTopA;livOver(livOL,livOA,light,1.-trans);\n gl_FragColor=vec4(livOL,1.-livOA);\n}', name);
  }
  LIVING_CLOUD_SHADERS[name] = 'patched';
  return out;
}

// ---------------------------------------------------------------------------
// FAR_CLOUDS: the upsampling
// ---------------------------------------------------------------------------
// The cloud-resolution filter and the composite's reconstruction weigh
// neighbours by how alike their SCENE depths are, so cloud never bleeds across
// a silhouette. Within 0.8% of the distance, though, terrain seen at a grazing
// angle differs by ~3% per cloud row past ~15 km: neither ever blurred the far
// deck vertically, and it upsampled as 2.5-pixel blocks. Past the volume the
// tolerance widens to 4%, and (as the composite's reconstruction does, see
// immersive-cloud-pass.js) every depth beyond the volume's reach counts as one:
// grazing terrain and the sky blend under the deck; real silhouettes (an
// aircraft, a ridge in front of a valley) still differ by far more.
const farTolerance = (d) => `max(2.,${d}*mix(.008,.04,smoothstep(15000.,30000.,${d})))`;
const FILTER_WEIGHT = 'weight*=exp(-abs(distanceAt(uv)-dist)/max(2.,dist*.008));';

/** The Enhanced cloud-resolution filter (common + CLOUD_FILTER_GLSL) for the far deck; null when FAR_CLOUDS is off. */
export function livingFarFilter(src, name = 'cloud-filter-r25') {
  if (!FAR_ON) return null;
  const out = swap(src, 'void main(){', 'uniform float rangeM;\nvoid main(){', name);
  return swap(out, FILTER_WEIGHT, `{float livReach=rangeM*max(metricScale,1.)*1.1,fa=min(distanceAt(uv),livReach),fb=min(dist,livReach);weight*=exp(-abs(fa-fb)/${farTolerance('fb')});}`, name);
}

/** The Enhanced composite's reconstruction, the same tolerance; untouched when FAR_CLOUDS is off. */
export function livingComposite(src, name = 'cloud-composite-r25') {
  if (!FAR_ON) return src;
  const d = src.includes('min(distView,cloudReach)*.008') ? 'distView' : 'dist';
  return swap(src, `max(2.,min(${d},cloudReach)*.008)`, farTolerance(`min(${d},cloudReach)`), name);
}

// ---------------------------------------------------------------------------
// The sky a deck sees (PHYS_SKY)
// ---------------------------------------------------------------------------
// The scalar irradiance of the upper hemisphere at the deck's own height: three
// Gauss–Legendre rings in sin(elevation), each the 1:2:1 mean toward the sun,
// across and away (runtime.js's horizon average), within 2% of a 48x48
// integral and 3% in chroma from noon to the end of twilight. Ring radiances
// are cached on the deck height and the sun; the sky's own grade (illuminance,
// saturation, night floor, weather veil) is applied every frame, so the deck
// sees exactly the sky the composite draws.
const RINGS = [[0.1127, 0.2778], [0.5, 0.4444], [0.8873, 0.2778]];
const RING_UP = RINGS.map(([s]) => Math.pow(s, 0.46)); // the sky shader's up for a ray at that elevation
const deckSky = { h: NaN, muS: NaN, rings: RINGS.map(() => [0, 0, 0]), tap: [0, 0, 0] };
function deckSkyIrradiance(hKm, muS, out) {
  if (!(Math.abs(hKm - deckSky.h) <= 0.05 && Math.abs(muS - deckSky.muS) <= 2e-4)) {
    const c = physSkyCpu();
    deckSky.h = hKm;
    deckSky.muS = muS;
    for (let i = 0; i < RINGS.length; i++) {
      const L = deckSky.rings[i];
      L[0] = L[1] = L[2] = 0;
      for (const [lvc, w] of [[1, 0.25], [0, 0.5], [-1, 0.25]]) {
        const r = skyRadiance(c.p, c.trans, c.ms, hKm, RINGS[i][0], lvc, muS, 16, deckSky.tap);
        for (let k = 0; k < 3; k++) L[k] += r[k] * w;
      }
    }
  }
  const U = PSKY_UNIFORMS, illum = U.uPskySunIllum.value.x, g = U.uPskyGrade.value;
  const nH = U.uPskyNightH.value, nZ = U.uPskyNightZ.value, vH = U.uPskyVeilH.value, vZ = U.uPskyVeilZ.value;
  out[0] = out[1] = out[2] = 0;
  for (let i = 0; i < RINGS.length; i++) {
    const L = deckSky.rings[i], up = RING_UP[i], w = RINGS[i][1];
    const l = (0.2126 * L[0] + 0.7152 * L[1] + 0.0722 * L[2]) * illum;
    for (let k = 0; k < 3; k++) {
      const night = nH.getComponent(k) + (nZ.getComponent(k) - nH.getComponent(k)) * up;
      const veil = vH.getComponent(k) + (vZ.getComponent(k) - vH.getComponent(k)) * up;
      const graded = Math.max(0, l + (L[k] * illum - l) * g.x) + night * g.z;
      out[k] += Math.max(0, graded + (veil - graded) * g.y) * w;
    }
  }
  return out;
}
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const _sky = [0, 0, 0], _amb = [0, 0, 0];

// ---------------------------------------------------------------------------
// Per-frame uniforms
// ---------------------------------------------------------------------------
const TAPS = { ultra: 5, 'ultra-balanced': 4, high: 4, 'high-balanced': 3, medium: 3, low: 2 };

/**
 * @param u        the Enhanced uniforms holder (immersive-cloud-pass r25)
 * @param profile  the live cinema profile ({ name, ... })
 * @param ctx      { env: cinemaEnvironment, sky: [r,g,b] physical zenith radiance or null,
 *                   wx: runtime.weather.wx, sinEl, dt, paused, weatherExt, k: world units per metre }
 */
export function updateLivingClouds(u, profile, ctx) {
  if (!LIVING_MARCH_ACTIVE || !u.uLivTaps) return;
  const name = profile?.name ?? 'high';
  const phone = name.startsWith('phone');
  // The pilot's preset selects the visible layers. A cheaper march still
  // draws the same deck, including when the governor reaches Low effects.
  let skyProfile = ctx.preset ?? name;
  if (phone && ctx.preset) skyProfile = ctx.preset === 'low' ? 'phone-low' : 'phone';
  u.uLivTaps.value = LIGHT_ON ? (phone ? 2 : TAPS[name] ?? 3) : 3;
  const ph = LIGHT.phase ?? {};
  u.uLivPhase.value.set(ph.gForward ?? 0.62, ph.gBack ?? -0.22, ph.wForward ?? 0.72, ph.scale ?? 0.24);
  const oc = LIGHT.octaves ?? {};
  u.uLivOctave.value.set(oc.a ?? 0.5, oc.b ?? 0.52, oc.c ?? 0.85, phone || skyProfile === 'low' ? 2 : oc.count ?? 3);
  const li = wildCloudLight(name) ?? LIGHT.light ?? {};
  u.uLivLight.value.set(li.keyExtinction ?? 0.0031, li.direct ?? 1, li.ambient ?? 1, li.powder ?? 0.6);
  if (SKY_DEPTH_CLOUD_ON && u.uSkyDepthCloud) {
    const sd = skyDepth();
    skyDepthCloudW = easeSkyDepth(skyDepthCloudW, !!profile && lookTierAllowed(profile), ctx.dt, sd);
    u.uSkyDepthCloud.value = skyDepthCloudW * Math.min(0.15, Math.max(0, sd.cloudBaseSun ?? 0.06));
  }
  // The sky's light on the deck, relative to the authored ambient: colour
  // (desaturated by skyTint) and level, the scalar irradiance the deck receives
  // over the authored ambient's luminance, times skyLevel, never above 1 (the
  // authored daylight ambient is the cap; the sky only ever dims it). Measured
  // (deck 2-5.5 km): ~1 from a high sun to ~25 deg, 0.65-0.75 at a 5-deg sun,
  // ~0.2 just after sunset, 1 again at night and under overcast.
  const tint = u.uLivSkyTint.value;
  const env = ctx.env;
  if (LIGHT_ON && PHYS_SKY_TEXT_ACTIVE && env?.cloudLower) {
    const deckKm = Math.max(0.001, ((ctx.cloudBase ?? 1500) + 0.5 * (ctx.cloudThickness ?? 2300)) / 1000);
    const E = deckSkyIrradiance(deckKm, Math.max(-1, Math.min(1, env.sunDir[1])), _sky), l = Math.max(1e-6, lum(E));
    for (let k = 0; k < 3; k++) _amb[k] = 0.5 * (env.cloudLower[k] + env.cloudUpper[k]);
    const level = Math.min(1, (LIGHT.skyLevel ?? 6.5) * l / Math.max(1e-6, lum(_amb)));
    const k = LIGHT.skyTint ?? 0.35;
    tint.set(level * (1 + (E[0] / l - 1) * k), level * (1 + (E[1] / l - 1) * k), level * (1 + (E[2] / l - 1) * k));
    // The bases face the ground, lit by the sun and the sky (the IBL's lower
    // hemisphere): near neutral by day, so a shaded base reads grey, not the
    // sky's blue (which tinting the already-blue authored lower ambient doubled).
    const G = PSKY_UNIFORMS.uPskyGround.value, gl = Math.max(1e-6, 0.2126 * G.x + 0.7152 * G.y + 0.0722 * G.z);
    u.uLivGroundTint.value.set(level * (1 + (G.x / gl - 1) * k), level * (1 + (G.y / gl - 1) * k), level * (1 + (G.z / gl - 1) * k));
  } else if (ctx.sky && LIGHT_ON) {
    // Without the physical sky: the zenith at the eye tints the authored ambient.
    const s = ctx.sky, l = Math.max(1e-4, 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2]);
    const k = LIGHT.skyTint ?? 0.35;
    tint.set(1 + (s[0] / l - 1) * k, 1 + (s[1] / l - 1) * k, 1 + (s[2] / l - 1) * k);
    u.uLivGroundTint.value.copy(tint);
  } else {
    tint.set(1, 1, 1);
    u.uLivGroundTint.value.set(1, 1, 1);
  }
  const far = FAR ?? {};
  // SHIP PASS SKY (SKY_LITE): a phone profile gets the policy's share of the
  // High deck (null = the previous rule, which flag off always is).
  const farLite = skyLiteFarReachM(skyProfile, far.maxKm ?? 180, ctx.tier);
  const farMax = farLite ?? (phone || skyProfile === 'low' ? 0 : skyProfile === 'medium' ? (far.mediumKm ?? 90) * 1000 : (far.maxKm ?? 180) * 1000);
  // Fade in across the volume's own fade-out (R25_SKY.cloudAir), so the two never double.
  const { fadeStartM: f0, fadeEndM: f1 } = wildCloudAir(name) ?? R25_SKY.cloudAir;
  u.uLivFar.value.set(f0 + (f1 - f0) * (far.overlap ?? 0.4), f1 + (f1 - f0) * 0.15, FAR_ON ? farMax : 0, far.density ?? 1);
  u.uLivFarShape.value.set(far.shell ?? 0.42, far.pathCapM ?? 7000, far.opacity ?? 1, far.light ?? 1);
  u.uLivFarForm.value.set(far.formDensity ?? 1, far.relief ?? 2, far.aspect ?? 2, far.bodyDensity ?? 0.5);
  // The mean cover follows the deck's own coverage (measured from cruise: 0.024-0.096
  // of the far ring covered at coverage 0.44, 0.05 on average).
  const res = far.resolveM ?? [900, 3500];
  u.uLivFarRes.value.set(res[0], res[1], Math.min(0.3, ((far.meanCover ?? 0.05) * (ctx.coverage ?? 0.44)) / 0.44), 0);
  u.uLivWeatherExt.value = ctx.weatherExt ?? 0;
  // Which side of the deck the eye is on (0 below the base, 1 above the tops).
  const span = Math.max(1, ctx.cloudThickness ?? 2300), baseM = ctx.cloudBase ?? 1500;
  const side = Math.min(1, Math.max(0, ((ctx.eyeY ?? baseM) - baseM) / span));
  u.uLivFarAir.value.set(far.airMix ?? 0.55, side * side * (3 - 2 * side), 0, 0);
  // Cirrus cover: a deterministic slow wander (a few hours of period) under
  // the weather's own cover, thinning to nothing under a full overcast lid
  // (the lid hides it anyway) and in the cleanest clear air.
  const ci = CIRRUS ?? {};
  const wx = ctx.wx;
  const overcast = Math.min(1, Math.max(0, wx?.overcastT ?? 0));
  const presence = Math.min(1, Math.max(0, wx?.presenceFrac ?? 0.5));
  const hours = (ctx.timeMs ?? 0) / 3600000;
  const wander = 0.5 + 0.5 * Math.sin(hours * 0.9 + 1.3) * Math.cos(hours * 0.37 + 0.4);
  const cover = CIRRUS_ON && skyProfile !== 'low' ? ((ci.cover ?? 0.34) + (ci.coverRange ?? 0.26) * (wander - 0.5) * 2) * (0.55 + 0.45 * presence) * (1 - 0.8 * overcast) : 0;
  u.uLivCirrus.value.set(ci.altitudeM ?? 9500, Math.max(0, Math.min(0.85, cover)), ci.opacity ?? 0.55, ci.gain ?? 1);
  // Preserve the selected sky's light and silhouettes. Fine erosion can
  // follow the active sampling budget without removing a layer of clouds.
  const lookOn = lookLayersProfile(skyProfile);
  const dv = lookOn ? LOOK_LAYERS_DIALS.volume : 0, db = lookOn ? LOOK_LAYERS_DIALS.bank : 0, dh = lookOn ? LOOK_LAYERS_DIALS.high : 0;
  if (u.uLookVol) {
    // The light the bank and the high layer key off: a low-sun weight (golden hour)
    // and a night weight, from the true sun elevation (identity off High/Ultra).
    const elDeg = (Math.asin(Math.max(-1, Math.min(1, ctx.sinEl ?? 1))) * 180) / Math.PI;
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const sunCfg = LOOK_LAYERS_SUN;
    const night = lookOn ? 1 - ss(sunCfg.nightDeg[1], sunCfg.nightDeg[0], elDeg) : 0;
    const lowSun = lookOn ? (1 - ss(sunCfg.goldenDeg[1], sunCfg.goldenDeg[0], elDeg)) * (1 - night) : 0;
    // r3: z is the high layer's low-sun THINNING (0..0.9), w its dusk dimming; the night
    // weight also feeds the cloud body's night floor (volume dial).
    u.uLookSun.value.set(lowSun * Math.min(1, Math.max(db, dh, dv)), night * Math.min(1, Math.max(db, dv)), Math.min(0.9, LOOK_HIGH.lowSun ?? 0) * Math.min(1, dh), (LOOK_HIGH.duskDim ?? 0.4) * Math.min(1, dh));
    u.uLookVol.value.set(LOOK_VOL.occK * dv, 1 + (LOOK_VOL.baseDark - 1) * Math.min(1, dv), LOOK_VOL.rim * dv, LOOK_HIGH.fibre ?? 0.5);
    if (dv > 0) u.uLivOctave.value.y = (oc.b ?? 0.52) + ((LOOK_VOL.scatterB ?? 0.4) - (oc.b ?? 0.52)) * Math.min(1, dv);
    // A multiple of 4, so the cluster field (a quarter the frequency) tiles the phase too.
    const cellsPerPeriod = Math.max(4, Math.round(131072 / Math.max(1000, LOOK_BANK.scaleM) / 4) * 4);
    u.uLookBank.value.set(LOOK_BANK.startM, LOOK_BANK.endM, LOOK_BANK.towerH, Math.min(0.9, LOOK_BANK.cover * db) * (1 - 0.7 * overcast));
    // w: r4's golden-hour high-layer cover away from the sun (sun above ~+1 deg only).
    const away = Math.min(0.3, LOOK_HIGH.awayCover ?? 0) * lowSun * ss(1, 3, elDeg) * Math.min(1, dh);
    u.uLookBank2.value.set(cellsPerPeriod, Math.min(1, LOOK_BANK.opacity * Math.max(1, db)), LOOK_BANK.airMix, away);
    const detail = lookLayersProfile(name) ? dv : 0;
    u.uLookForm.value.set(LOOK_FORM.erosion * detail, LOOK_FORM.fine * detail, LOOK_FORM.edge ?? 0.35, dv > 0 ? LOOK_VOL.baseTop ?? 0.6 : 0.45);
    const fade = LOOK_HIGH.fadeM ?? [30000, 120000];
    u.uLookHigh.value.set(dh > 0 ? 8 + ((LOOK_HIGH.slantCap ?? 3) - 8) * Math.min(1, dh) : 8, dh > 0 ? fade[0] : 220000, dh > 0 ? fade[1] : 320000, dh > 0 ? Math.min(0.95, LOOK_HIGH.sunClear ?? 0.6) : 0);
    if (dh > 0 && !livingWorldOn('CIRRUS')) {
      // r3: lowSunCover is the share of cover a low sun REMOVES (golden and dusk skies had
      // a third to half of the sky in one streak pattern); the patch field then decides
      // which places keep any.
      const c2 = Math.min(LOOK_HIGH.coverCap ?? 0.3, Math.max(cover, (LOOK_HIGH.coverFloor ?? 0.2) * (1 - 0.8 * overcast))) * (1 - Math.min(0.9, LOOK_HIGH.lowSunCover ?? 0.4) * lowSun) * Math.min(1, dh);
      u.uLivCirrus.value.y = Math.max(0, Math.min(0.85, c2));
      u.uLivCirrus.value.z = (LOOK_HIGH.opacity ?? 0.6) * dh;
    } else if (!livingWorldOn('CIRRUS')) u.uLivCirrus.value.y = 0;
  }
  // Jet-level wind: the surface wind's direction, faster (capped), in scene units.
  const wxX = wx?.windX ?? 5, wxZ = wx?.windZ ?? 0, sp = Math.hypot(wxX, wxZ) || 1;
  u.uLivCirrusWind.value.set(wxX / sp, wxZ / sp);
  if (!ctx.paused) {
    const jet = Math.min(ci.windMaxMps ?? 38, Math.max(12, sp * (ci.windK ?? 4)));
    const dt = Math.min(ctx.dt ?? 0, 0.1), k = ctx.k ?? 1, P = 131072;
    const cp = u.uLivCirrusPhase.value;
    cp.x = (((cp.x - (wxX / sp) * jet * k * dt) % P) + P) % P;
    cp.y = (((cp.y - (wxZ / sp) * jet * k * dt) % P) + P) % P;
  }
  // The sun above the air (the trails' near-white), at the strength of the
  // authored clear key, so a sunlit layer matches the sunlit deck below it.
  const el = Math.asin(Math.max(-1, Math.min(1, ctx.sinEl ?? 1)));
  const sunK = (ci.sun ?? 0.85) * (ctx.keyStrength ?? 5.58) * 0.22;
  u.uLivCirrusSun.value.set(el, sunK, sunK * 0.97, sunK * 0.92);
}
