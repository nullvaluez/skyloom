import { Data3DTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGFormat, RepeatWrapping, Vector4 } from 'three';
import { loadCinemaCloudVolume } from '../cinema-cloud-volume.js';
import { LOOK_ATMOS_ON } from '../look-atmos.js';
import { EARTH_SURFACE, STYLIZED_EARTH } from '../stylized-earth.js';
import { WILD_MIST_CFG, WILD_MIST_ON } from '../wild-earth.js';

/**
 * WILD EARTH, second round (WILD_MIST): mist where mist lies.
 *
 * lib/fly/ground-mist.js already finds the valley floors and marches the air
 * in them. This gives it three kinds of mist, each with its own reason:
 *
 *   valley  cold air pools between two walls: a sea at dawn, burned to wisps by
 *           midday, back in the evening. Never on a plain, a ridge or a coast,
 *           which has a wall on one side only.
 *   water   a low bank over rivers, lakes and harbours on a cool morning.
 *   wood    scraps lifting off forest while it is wet from rain.
 *
 * And when the feed reports real fog in still air, a low sheet over all of the
 * lowland, with hills and towers standing out of it.
 *
 * What is water and what is forest comes from the mapped ground classes, read
 * into a second half of the same height grid, so it fades with that grid and
 * needs no texture unit of its own. Banks are cut from the clouds' noise, which
 * drifts with the real wind and slowly turns over, and never re-seeds.
 */
const C = {
  // Share of full mist in an enclosed valley by true sun elevation, rising and setting sun.
  valley: {
    am: [[-14, 0.6], [-4, 0.95], [5, 1], [14, 0.7], [26, 0.5], [42, 0.46], [60, 0.38]],
    pm: [[-14, 0.6], [-5, 0.55], [3, 0.5], [12, 0.42], [26, 0.48], [42, 0.46], [60, 0.38]],
  },
  water: { am: [[-14, 0.2], [-3, 0.4], [5, 0.45], [14, 0.25], [24, 0.05], [32, 0]], pm: [[-14, 0.2], [-6, 0.12], [2, 0.04], [8, 0]] },
  wood: [[-14, 0.7], [0, 1], [20, 0.85], [45, 0.5], [65, 0.4]], // while wet; a dry forest has none
  walls: [70, 260], // rise (m) of the lower of two facing walls over which ground counts as a valley
  wallsM: 3600, // how far away a wall may stand
  extinction: 0.0046, // per metre on a valley floor at full strength
  waterM: 24, woodM: 34, // e-fold heights of the two low layers (m)
  waterExt: 0.0024, woodExt: 0.013,
  key: [0.2, 0.55], // how much sun the mist scatters, high sun and low
  fog: [0.74, 0.97], fogM: 55, fogExt: 0.0012, // reported fog (weather-model fogT) that lays the sheet, its e-fold (m), its thickness
  coolC: [15, 6], // air this cool or cooler over water makes a full bank
  drift: 0.55, // of the surface wind
  steps: { ultra: 14, 'ultra-balanced': 12, high: 10, 'high-balanced': 8, medium: 6, low: 4 },
  turnSec: 420, // the banks turn over once in about this long
  ...WILD_MIST_CFG,
};
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const curve = (rows, x) => {
  if (x <= rows[0][0]) return rows[0][1];
  for (let i = 1; i < rows.length; i++) if (x <= rows[i][0]) {
    const [a, b] = [rows[i - 1], rows[i]];
    return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
  }
  return rows.at(-1)[1];
};

/**
 * How much of each mist the hour and the weather allow. Pure. `evening` is
 * mood.js's eveningShare: 0 a rising sun, 1 a setting one.
 * wx.humidT (0..1), wx.wetT (rain in the last hours, 0..1) and wx.airC come damped from
 * weather-model.js; with no feed the air is mild, neither dry nor damp, and the woods are dry.
 */
export function wildMistLevels(elDeg, evening, wx, calmMps = [4, 10]) {
  const at = (t) => { const am = curve(t.am, elDeg); return am + (curve(t.pm, elDeg) - am) * evening; };
  const wind = Math.hypot(wx?.windX ?? 5, wx?.windZ ?? 0), calm = 1 - 0.92 * smooth(calmMps[0], calmMps[1], wind);
  const fog = clamp01(wx?.fogT ?? 0), rain = clamp01(wx?.precipT ?? 0), lid = clamp01(wx?.overcastT ?? 0);
  // Dry desert air thins mist and damp air feeds it.
  const humid = 0.45 + 0.95 * clamp01(wx?.humidT ?? 0.47);
  const cool = 1 - smooth(C.coolC[1], C.coolC[0], wx?.airC ?? 10);
  const wet = Math.max(rain, clamp01(wx?.wetT ?? 0));
  // Under a lid the sun does not burn it off, and a damp day keeps it.
  const stay = Math.max(0.5 * lid * wet, 0.4 * fog);
  return {
    valley: calm * humid * Math.max(at(C.valley), stay) + 0.2 * fog,
    water: calm * (0.35 + 0.65 * humid) * cool * Math.max(at(C.water), 0.35 * fog),
    wood: (0.35 + 0.65 * calm) * wet * curve(C.wood, elDeg),
    sheet: calm * smooth(C.fog[0], C.fog[1], fog),
    // How much of the pool is torn into wisps: a sheet at dawn, scraps at noon.
    torn: clamp01(0.9 * smooth(4, 30, elDeg) * (1 - 0.6 * lid) - 0.4 * fog),
  };
}

/** Mapped water and forest under an absolute scene point: 0 none, 1 water, 2 forest; the finest band that knows. */
export function mistClassAt(x, z, anchor, U) {
  if (!(U?.uEarthOn.value > 0.5)) return 0;
  for (let i = STYLIZED_EARTH.bands.length - 1; i >= 0; i--) {
    const b = U[`uEarthBounds${i}`].value, s = U[`uEarthSlots${i}`].value, size = STYLIZED_EARTH.bands[i].size;
    const u = (x - anchor.x - b.x) / b.z, v = (z - anchor.z - b.y) / b.z;
    if (!(u >= 0 && v >= 0 && u < 4 && v < 4)) continue;
    const image = U[`uEarthClass${i}`].value?.image, cx = (Math.floor(u) + s.x) % 4, cy = (Math.floor(v) + s.y) % 4;
    if (!image?.data || image.width !== size * 4) continue;
    const id = image.data[(cy * size + Math.floor((v % 1) * size)) * size * 4 + cx * size + Math.floor((u % 1) * size)];
    if (id === 0) continue;
    return id === EARTH_SURFACE.water ? 1 : id === EARTH_SURFACE.wood ? 2 : 0;
  }
  return 0;
}

let noise = null, loading = false, loaded = false, askAt = 0;
export const WILD_MIST_UNIFORMS = {
  uWMNoise: { value: null },
  uWMAmount: { value: new Vector4(0, 0, 0, 0) }, // valley, water, wood, torn
  uWMShape: { value: new Vector4(C.waterM, C.woodM, C.waterExt, C.woodExt) },
  uWMTurn: { value: new Vector4(0, 0, C.fogM, 0) }, // turnover phase, fog sheet (per metre), its e-fold, the noise's arrival (0 to 1)
};

/** The noise the banks are cut from: the clouds' own volume, its mips made once. A failed download is asked for again. */
export function mistNoise() {
  if (!WILD_MIST_ON || loading || loaded || performance.now() < askAt) return;
  noise ??= placeholder();
  loading = true;
  const mine = noise;
  loadCinemaCloudVolume().then((data) => {
    if (noise !== mine) return;
    noise.dispose(); // immutable storage: retire the placeholder first
    noise.image = { data, width: 64, height: 64, depth: 64 };
    noise.needsUpdate = true;
    loaded = true;
  }).catch(() => { askAt = performance.now() + 20000; }).finally(() => { loading = false; });
}
function placeholder() {
  const noise = new Data3DTexture(new Uint8Array(2).fill(128), 1, 1, 1);
  Object.assign(noise, { format: RGFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, wrapR: RepeatWrapping, unpackAlignment: 1, generateMipmaps: true, colorSpace: NoColorSpace, name: 'wild-mist-noise', needsUpdate: true });
  WILD_MIST_UNIFORMS.uWMNoise.value = noise;
  return noise;
}
export function disposeMistNoise() { noise?.dispose(); noise = null; loaded = false; WILD_MIST_UNIFORMS.uWMNoise.value = null; WILD_MIST_UNIFORMS.uWMTurn.value.w = 0; }

export const WILD_MIST = C;
if (globalThis.window && WILD_MIST_ON && new URLSearchParams(window.location?.search).has('graphicsReview')) window.__wildMist = C;

/**
 * GLSL, in place of ground-mist's march. The noise repeats every 2048 and 512
 * scene units, whole parts of the phase period (16384), so a rebase never moves
 * a bank. Anything that scales the position must scale the phase with it.
 * The land half of the grid is (water share, forest share, water level,
 * valley).
 */
export const WILD_MIST_GLSL = /* glsl */ `
uniform highp sampler3D uWMNoise;
uniform vec4 uWMAmount,uWMShape,uWMTurn;
// q: scene position plus uGMDrift.xy. foot filters the noise: a stride longer than a bank reads its mean.
float wmNoise(vec2 q,float y,float foot){
  float lod=log2(max(1.,foot/32.));
  return textureLod(uWMNoise,vec3(q*(1./2048.),y*(1./900.)+uWMTurn.x),lod).r*.70
    +textureLod(uWMNoise,vec3(q.yx*(1./512.),y*(1./300.)-uWMTurn.x*3.),lod+2.).r*.30;
}
// The bank there, 0 clear to 1. Torn air keeps the thick of the noise only, and is denser where it is left.
// The noise lies between .53 and .70 with its middle at .62, so that is where it has to be cut.
float wmBank(float n,float torn){
  return smoothstep(mix(.14,.62,torn),mix(.60,.735,torn),n)*mix(1.15,1.6,torn);
}
// The mean of exp(-h/H) over one step between two heights above the floor.
float wmLayer(float a,float b,float H){
  a=max(a,0.);b=max(b,0.);
  return b-a>1.?H*(exp(-a/H)-exp(-b/H))/(b-a):exp(-a/H);
}
// Extinction per metre over one step from height ya to yb, the ground read at its middle.
float wmSegment(vec2 xz,float ya,float yb,float foot){
  vec4 land,f=gfFieldLand(xz,land);
  if(f.w<=0.)return 0.;
  float lo=min(ya,yb),hi=max(ya,yb),D=max(f.z,1.),pool=0.,low=0.;
  float valley=uWMAmount.x*land.w;
  if(valley>.001&&lo-f.x<D)pool=valley*uGMParams.y*wmLayer(lo-f.x,hi-f.x,D*mix(.30,.17,uWMAmount.w))
    *(1.-smoothstep(.45*D,D,.5*(max(lo-f.x,0.)+max(hi-f.x,0.))));
  float water=uWMAmount.y*smoothstep(.35,.85,land.x); // open water: none of it on the quays and streets beside it
  if(water>.001)low=water*uWMShape.z*wmLayer(lo-land.z,hi-land.z,uWMShape.x);
  float sheet=uWMTurn.y>0.?uWMTurn.y*mix(.5,1.,smoothstep(.35,.85,land.x))*wmLayer(lo-f.x,hi-f.x,uWMTurn.z):0.; // half on land
  if(pool+low+sheet<=1e-7)return 0.;
  float n=wmNoise(xz+uGMDrift.xy,.5*(ya+yb),foot);
  // Open water breathes in wisps even at dawn, and reported fog lies in banks: a city in it must stay a city.
  return (pool*wmBank(n,uWMAmount.w)+(low+sheet)*wmBank(n,.9))*f.w;
}
// Mist between the eye and a ground pixel: the ground (and its own light) seen
// through it, plus the light it scatters. city = the night lights under it.
void gmApply(vec3 world,vec3 metricRay,vec3 city,inout vec3 ground,inout vec3 emit){
  if(uGMParams.x<=0.)return;
  vec2 dw=world.xz-uBendCenter;
  float trueY=world.y+dot(dw,dw)*uBendK;
  // True height along the straight scene ray P(t) = eye + A t is a convex
  // parabola on the bent world; solve where it lies below the slab top.
  vec3 A=world-uCamPos;
  vec2 ce=uCamPos.xz-uBendCenter;
  float a=uBendK*dot(A.xz,A.xz),b=A.y+2.*uBendK*dot(ce,A.xz),c=uCamPos.y+uBendK*dot(ce,ce)-uGMParams.w;
  float t0=0.,t1=1.;
  if(a>1e-7){
    float disc=b*b-4.*a*c;
    if(disc<=0.)t1=0.;
    else {
      float q=-.5*(b+(b<0.?-1.:1.)*sqrt(disc)),r0=q/a,r1=c/q;
      t0=min(r0,r1);t1=max(r0,r1);
    }
  } else if(abs(b)>1e-6){
    float tc=-c/b;
    if(b<0.)t0=tc;else t1=tc;
  } else if(c>0.)t1=0.;
  t0=max(t0,0.);t1=min(t1,1.);
  float dM=length(metricRay),n=uGMParams.z,h=floor(n*.5);
  // Half the steps walk the last 420 m of descent, where a floor's mist is, and
  // half the way there, short ones first.
  float tb=max(t0,t1-420./max(abs(A.y),1.));
  float tau=0.,weight=0.,last=t0;
  vec3 pa=uCamPos+A*t0,mean=vec3(0.);
  vec2 da=pa.xz-uBendCenter;
  float ya=pa.y+dot(da,da)*uBendK,lenXZ=length(A.xz);
  for(int i=0;i<18;i++){
    if(t1<=t0||float(i)>=n||tau>6.)break;
    float k=float(i+1),t=k<=h?mix(t0,tb,pow(k/h,1.7)):mix(tb,t1,(k-h)/(n-h)),dt=t-last;
    vec3 pb=uCamPos+A*t;
    vec2 db=pb.xz-uBendCenter;
    float yb=pb.y+dot(db,db)*uBendK;
    if(dt>1e-6){
      float s=wmSegment(.5*(pa.xz+pb.xz),ya,yb,lenXZ*dt)*dt*dM;
      tau+=s;weight+=s*exp(-tau);mean+=.5*(pa+pb)*s*exp(-tau);
    }
    pa=pb;ya=yb;last=t;
  }
  // Scraps lift off wet forest low on a valley's sides. The grid is too coarse to follow a slope, so they lie on the one under the pixel.
  float scrap=0.;
  if(uWMAmount.z>.001){
    vec4 land,f=gfFieldLand(world.xz,land);
    // The pixel's own height over the floor: the grid's terrain is smoothed, low on a spur and high over a river.
    float wood=uWMAmount.z*smoothstep(.25,.75,land.y)*land.w*(1.-smoothstep(60.,260.,trueY-f.x))*f.w;
    // Not on an aircraft: only what stands on this ground, and not at arm's length. Far off the valley's own mist is enough.
    wood*=(1.-smoothstep(130.,280.,trueY-f.y))*smoothstep(40.,320.,dM)*(1.-smoothstep(4000.,9000.,dM));
    if(wood>.001){
      // A gradual cut, and no more than two depths of it at a flat angle: hard or solid patches read as snow.
      float s=wood*uWMShape.w*uWMShape.y/max(.5,abs(metricRay.y)/dM)*smoothstep(.52,.88,wmNoise(world.xz+uGMDrift.xy,trueY*2.,dM*.0035));
      scrap=s*exp(-tau);weight+=scrap;mean+=world*scrap;tau+=s;
    }
  }
  tau*=uGMParams.x;
  if(tau<=1e-4)return;
  float T=exp(-tau);
  // Is the mist itself in the sun? The terrain grid along the key's azimuth, against the key's rise.
  vec3 pm=mean/max(weight,1e-9);
  vec2 dm=pm.xz-uBendCenter;
  float ym=pm.y+dot(dm,dm)*uBendK;
  vec3 key=uCinemaKey;
  float kh=length(key.xz),vis=1.;
  if(kh>1e-4){
    vec2 dir=key.xz/kh*uGMDrift.w;
    float rise=key.y/kh;
    vis*=smoothstep(-50.,50.,ym+rise*700.-gfField(pm.xz+dir*700.).y);
    vis*=smoothstep(-70.,70.,ym+rise*1900.-gfField(pm.xz+dir*1900.).y);
    vis*=smoothstep(-90.,90.,ym+rise*4200.-gfField(pm.xz+dir*4200.).y);
  }
  float mu=dot(metricRay/dM,key),g=uGMLight.x;
  float hg=(1.-g*g)/pow(max(1.+g*g-2.*g*mu,1e-4),1.5);
  // In shade it is lit by blue sky alone.
  vec3 source=uGMLight.z*(mix(uCinemaCloudLower,uCinemaCloudUpper,.5)*uGMLight.w*mix(vec3(.80,.96,1.24),vec3(1.),vis)
    +mix(vec3(dot(uCinemaKeyColor,vec3(.2126,.7152,.0722))),uCinemaKeyColor,.42)*uCinemaAir.w*vis*mix(1.,hg,uGMLight.y${LOOK_ATMOS_ON ? '*uGMLook.z' : ''})*uGMKey)+city;
  // Half seen through over sunlit trees, a scrap is mist when it is white and bare ground when it is not.
  source=mix(source,dot(source,vec3(.2126,.7152,.0722))*vec3(1.25,1.30,1.37),scrap/max(weight,1e-9));
  ground=ground*T+source*(1.-T);
  emit*=T;
}
`;

/** Per frame: this hour's amounts. Returns the march's steps (0 = nothing to draw). The mist fades in once its noise is here. */
export function updateMist(levels, dt, stepsLimit) {
  const U = WILD_MIST_UNIFORMS;
  U.uWMAmount.value.set(levels.valley, levels.water, levels.wood, levels.torn);
  U.uWMTurn.value.x = (U.uWMTurn.value.x + dt / C.turnSec) % 1;
  U.uWMTurn.value.y = levels.sheet * C.fogExt;
  if (loaded) U.uWMTurn.value.w = Math.min(1, U.uWMTurn.value.w + dt / 1.5);
  return U.uWMTurn.value.w > 0 && Math.max(levels.valley, levels.water, levels.wood, levels.sheet) > 0.004 ? stepsLimit : 0;
}
