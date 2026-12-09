import { cinemaBankData } from './cinema-cloud.js';

const sat = x => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = sat((x-a)/(b-a)); return t*t*(3-2*t); };
const lobe = (x, z) => 1-x*x-z*z;
let seeds;

// Sample the existing weather cells. Each occupied cell has a low, ragged
// condensation level and several updrafts of different heights. Neighbouring
// updrafts share their lower cloud and separate aloft. The bases climb
// slightly around the edges where dry air is mixed in.
function bank(x,z,h,cx,cz,coverage) {
  const px=x-8*cx, pz=z-8*cz;
  if(Math.max(Math.abs(px-4),Math.abs(pz-4))>9.5)return 0;
  const i=4*((cx&15)+16*(cz&15)), a=seeds[i], b=seeds[i+1], c=seeds[i+2];
  const occupied=coverage+.15*smooth(.46,.66,coverage);
  const presence=1-smooth(occupied-.08,occupied+.08,a);
  if(presence<=0)return 0;
  // A wetter report grows each cell through presence. Stretching the whole
  // cluster about its centre would move the side updrafts out of old clouds.
  const width=3.02*(.82+.62*c);
  const dx=(px-2-4*b-(h-.2)*(b-.5)*1.8)/width;
  const dz=(pz-2-4*c-(h-.2)*(c-.5)*1.8)/width;
  const ax=b-.47, az=c-.56, len=Math.hypot(ax,az);
  const u=len<.05?dx:(dx*ax+dz*az)/len, v=len<.05?dz:(-dx*az+dz*ax)/len;
  const base=lobe(u*.94,v*1.33);
  const crown=lobe((u+.29)*1.51,(v-.14)*1.59);
  const shoulder=lobe((u-.49-.12*b)*1.68,(v+.10)*1.74);
  const spur=lobe((u+.05-.34*c)*2.05,(v+.58+.13*b)*2.16);
  const footprint=Math.max(base,crown,shoulder,spur);
  const top=Math.max(0,.29*base,(.50+.27*b)*crown,(.31+.28*c)*shoulder,(.20+.23*a)*spur);
  const bottom=.016+.106*c+.13*(1-Math.max(0,footprint));
  // A soft support region, not the visible surface. Leave enough headroom for
  // cellular folds to grow above the centre and open holes below the shoulders.
  return Math.max(0,Math.min(1.23,.49+1.03*footprint,.49+(h-bottom)*3.8,.49+(bottom+top-h)*2.5))*presence;
}

/** Full-detail twin of the GPU field for the existing passage, audio and visibility sampler. */
export function bayCloudDensity(x,y,z,{base,thickness,coverage},noise,relative) {
  const h=(y-base)/thickness;
  if(h<=0||h>=1)return 0;
  seeds ??= cinemaBankData();
  const qx=x/1024, qz=z/1024, qy=(relative?y-base:y)/1024;
  // 3.66 km between updraft cells instead of 8.19 km. This integer
  // rotation and scale tiles both world axes exactly over the seed period.
  const xx=qx-2*qz, zz=2*qx+qz, cx=Math.floor(xx/8), cz=Math.floor(zz/8);
  let shape=0;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)shape=Math.max(shape,bank(xx,zz,h,cx+i,cz+j,coverage));
  if(shape<=0)return 0;
  const x1=1.3125*qx+.375*qz,y1=2.125*qy-.1875*qx,z1=.3125*qx-1.3125*qz;
  const x2=2.625*qz+.81,y2=3.5*qy+.31,z2=2.625*qx+.69;
  const n=(noise(x1,y1,z1,0)-.612)*2.58+(noise(x1,y1,z1,1)-.545)*.76+
    (noise(x2,y2,z2,0)-.612)*1.43+(noise(x2,y2,z2,1)-.545)*.49;
  return Math.max(0,(shape-.62)*.80+n)*2.34*smooth(0,.29,shape)*smooth(0,.055,h)*(1-smooth(.94,1,h));
}

// Integrate only the cloud above a receiver. The 24 midpoints are evaluated
// at one position on the aircraft, independently of the number of pixels it
// occupies. Both the Sun and the moving density use true distances here.
export function bayDirectT(x,y,z,layer,k,key,noise,relative,ready=1){
  const lo=Math.max(layer.base,y),hi=layer.base+layer.thickness,sy=key.y;
  if(sy<=.08||lo>=hi||ready<=0)return 1;
  const dh=(hi-lo)/24,ds=dh/sy;let sum=0;
  for(let i=0;i<24;i++){
    const h=lo+(i+.5)*dh,t=(h-y)/sy;
    sum+=bayCloudDensity(x+t*key.x*k,h,z+t*key.z*k,layer,noise,relative);
  }
  return Math.exp(-sum*ds*.0027*ready);
}

/** Cache in the moving geographic field. A warp or a different weather
 * state gets an immediate answer. Ordinary flight or advecting weather
 * refreshes at most 10 times a second and interpolates between estimates. */
export function createBaySunProbe(integrate=bayDirectT){
  let old=null,from=1,to=1,last=0;
  const sample=t=>from+(to-from)*smooth(0,100,t-last);
  return {
    clear(){old=null;from=to=1;},
    update(x,y,z,layer,k,key,noise,relative,ready,t){
      // Periodic distance keeps an ordinary origin rebase from becoming a warp.
      const wrapDiff=(v)=>v-Math.round(v/131072)*131072;
      const moved=old?Math.hypot(wrapDiff(x-old.x),y-old.y,wrapDiff(z-old.z)):Infinity;
      const turn=old?Math.abs(key.y-old.sy)+Math.abs(key.x-old.sx)+Math.abs(key.z-old.sz):Infinity;
      const reset=!old||t<last||moved>230||Math.abs(k-old.k)>.012||turn>.055||
        Math.abs(layer.coverage-old.c)>.035||Math.abs(layer.base-old.b)>65||Math.abs(layer.thickness-old.d)>160;
      const changed=reset||moved>3||turn>.0006||Math.abs(layer.coverage-old.c)>.002||
        Math.abs(layer.base-old.b)>4||Math.abs(layer.thickness-old.d)>8||Math.abs(ready-old.ready)>.06;
      if(reset||(changed&&t-last>=100)){
        const v=integrate(x,y,z,layer,k,key,noise,relative,ready);
        from=reset?v:sample(t);to=v;last=t;
        old={x,y,z,k,sx:key.x,sy:key.y,sz:key.z,c:layer.coverage,b:layer.base,d:layer.thickness,ready};
      }
      return sample(t);
    }
  };
}

// Each test uses the cell-local position. The four neighbourhoods outside a
// cell's possible support are skipped before reading the seed texture.
const BANK = `float bayCellRoof;
vec2 bayOptical;
float cinemaBank(vec2 x,float h,vec2 cell){
 vec2 local=x-8.*cell;
 if(max(abs(local.x-4.),abs(local.y-4.))>9.5)return 0.;
#ifdef CINEMA_BANK_LUT
 vec3 seed=textureLod(cinemaBanks,(mod(cell,16.)+.5)/16.,0.).rgb;
#else
 vec3 seed=vec3(cinemaHash(cell,1.),cinemaHash(cell,2.),cinemaHash(cell,3.));
#endif
 float a=seed.x,b=seed.y,c=seed.z;
 float occupied=coverage+.15*smoothstep(.46,.66,coverage);
 float presence=1.-smoothstep(occupied-.08,occupied+.08,a);
 if(presence<=0.)return 0.;
 float width=3.02*(.82+.62*c);
 vec2 p=(local-2.-4.*seed.yz-(h-.2)*(seed.yz-.5)*1.8)/width;
 vec2 axis=seed.yz-vec2(.47,.56);float axis2=dot(axis,axis);axis=axis2<.0025?vec2(1.,0.):axis*inversesqrt(axis2);
 vec2 uv=vec2(dot(p,axis),dot(p,vec2(-axis.y,axis.x)));
 vec2 b0=uv*vec2(.94,1.33),b1=(uv+vec2(.29,-.14))*vec2(1.51,1.59);
 vec2 b2=(uv+vec2(-.49-.12*b,.10))*vec2(1.68,1.74),b3=(uv+vec2(.05-.34*c,.58+.13*b))*vec2(2.05,2.16);
 vec4 caps=1.-vec4(dot(b0,b0),dot(b1,b1),dot(b2,b2),dot(b3,b3));
 float footprint=max(max(caps.x,caps.y),max(caps.z,caps.w));
 vec4 heights=caps*vec4(.29,.50+.27*b,.31+.28*c,.20+.23*a);
 float top=max(0.,max(max(heights.x,heights.y),max(heights.z,heights.w)));
 float bottom=.016+.106*c+.13*(1.-max(0.,footprint));
 bayCellRoof=bottom+top;
 return clamp(.49+min(1.03*footprint,min((h-bottom)*3.8,(bottom+top-h)*2.5)),0.,1.23)*presence;
}`;
const DENSITY = `float cinemaDensity(vec3 q,float footprint,float h){
 vec2 bayCells=vec2(q.x-2.*q.z,2.*q.x+q.z);
 vec2 cell=floor(bayCells/8.);float shape=0.,ceiling=0.;
 for(int z=-1;z<=1;z++)for(int x=-1;x<=1;x++){
   float s=cinemaBank(bayCells,h,cell+vec2(float(x),float(z)));
   if(s>shape){shape=s;ceiling=bayCellRoof;}
 }
 bayOptical=vec2(0.);
 if(shape<=0.)return 0.;
 // The actual volume's medians are .612 and .545. Its body channel still
 // spans .51..72 at mip 2 (10th and 90th percentiles). Use both channels of
 // the same two filtered lookups, with enough displacement to cut through
 // the analytic shoulders. Frequencies tile the 128 km rebase period.
 vec3 q1=vec3(1.3125*q.x+.375*q.z,2.125*q.y-.1875*q.x,.3125*q.x-1.3125*q.z);
 vec3 q2=q.zyx*vec3(2.625,3.5,2.625)+vec3(.81,.31,.69);
 vec2 a=textureLod(cinemaNoiseVolume,q1/8.,clamp(log2(max(1.,footprint*1.75/128.)),0.,2.)).rg;
 vec2 b=textureLod(cinemaNoiseVolume,q2/8.,log2(max(1.,footprint*3.5/128.))).rg;
 float n=dot(a-vec2(.612,.545),vec2(2.58,.76))+dot(b-vec2(.612,.545),vec2(1.43,.49));
 bayOptical=vec2(max(0.,ceiling+.11*n-h),dot(b-vec2(.612,.545),vec2(3.8,2.7)));
 float d=max(0.,(shape-.62)*.80+n)*2.34;
 return d*smoothstep(0.,.29,shape)*smoothstep(0.,.055,h)*(1.-smoothstep(.94,1.,h))*cinemaNoiseReady;
}`;

function replaceFunction(source, signature, replacement) {
  const start=source.indexOf(signature), end=source.indexOf('\n}',start);
  if(start<0||end<0||source.indexOf(signature,start+signature.length)>=0)throw Error('Biscayne cloud field anchor changed: '+signature);
  return source.slice(0,start)+replacement+source.slice(end+2);
}

/** Install the identical density in march, sun-depth, far deck and ground caster. */
export function bayCloudShader(source) {
  return replaceFunction(replaceFunction(source,'float cinemaBank(vec2 x,float h,vec2 cell){',BANK),
    'float cinemaDensity(vec3 q,float footprint,float h){',DENSITY);
}

const once=(src,from,to)=>{
  if(src.split(from).length!==2)throw Error('Biscayne cloud shader changed: '+from);
  return src.replace(from,()=>to);
};

// Keep the preset's sample count. On a long grazing ray the first kilometres
// need short intervals to resolve the face one is flying under. Its larger
// far steps get their own attenuation length and wider noise mip.
export function bayMarchIntervals(source){
  const stride=' float stride=(b-a)/steps;', point='  float t=a+(float(i)+sampleJitter)*stride;';
  const density='float d=densityAt(p,footprint);if(d<.002)continue;';
  return once(once(once(source,density,density+'\n  vec2 bayHere=bayOptical;'),stride,stride+`
 float bayLinearStride=stride;
 float bayNear=uCinema>.5?.61*smoothstep(2600.,12500.,(b-a)*metricRay):0.;`),point,`
  float bayIndex=float(i)/steps;
  float bayStart=float(i)*bayLinearStride*mix(1.,bayIndex,bayNear);
  stride=bayLinearStride*mix(1.,2.*bayIndex+1./steps,bayNear);
  float t=a+bayStart+sampleJitter*stride;`);
}

// Retain the nearest existing light tap. Its change in density measures
// whether a local fold opens towards the actual key, independent of height.
export function bayKeyDepth(source){
  const signature='float livKeyDepth(vec3 p,float fp){';
  if(!source.includes(signature))throw Error('Biscayne cloud key-depth signature changed');
  let count=0;
  let edit=source.replace(signature,'float baySunwardDensity,baySunwardFold;\nfloat bayLightSpan(){return mix(1.,mix(2.15,1.12,smoothstep(.08,.62,uCinemaSun.y)),smoothstep(-.06,.08,uCinemaSun.y));}\nfloat bayFirstLightTap(vec3 p,float fp){float v=densityAt(p,fp);baySunwardDensity=v;baySunwardFold=bayOptical.y;return v;}\nfloat livKeyDepth(vec3 p,float fp){')
    .replace(/t=densityAt\(p\+uCinemaKey\*(50|80|110|170)\.,(max\(fp,\d+\.\)|fp)\)\*/g,(_,m,fp)=>{
      count++;return 't=bayFirstLightTap(p+uCinemaKey*'+m+'.,'+fp+')*';
    });
  if(count!==4)throw Error('Biscayne cloud key-depth taps changed');
  const i=edit.indexOf(signature),j=edit.indexOf('\n}',i);
  const body=edit.slice(i,j).replace(' float t;', ' float t; float bayStep=bayLightSpan();')
    .replace(/p\+uCinemaKey\*(\d+)\./g,'p+uCinemaKey*($1.*bayStep)')
    .replace('return t*uLivLight.x;', 'return t*uLivLight.x*bayStep;');
  if(!body.includes('float bayStep=')||!body.includes('return t*uLivLight.x*bayStep;'))throw Error('Biscayne cloud light intervals changed');
  edit=edit.slice(0,i)+body+edit.slice(j);
  return edit;
}

// The lower face still receives reflected skylight, including inside the
// cast shadow. Its level depends on exposure to the dome and on distance
// to the sunlit surface, using the optical depth the march already paid for.
export const BAY_CLOUD_LIGHT = `
    float powder=1.-exp(-d*2.4);
    float bayFirstSpan=uLivTaps>4.5?50.:uLivTaps>3.5?80.:uLivTaps>2.5?110.:170.;
    float bayAlongLight=(d-baySunwardDensity)*(100./(bayFirstSpan*bayLightSpan()));
    float relief=smoothstep(-.17,.28,bayAlongLight);
    float bayTau=cloudShade*mix(1.43,1.18,smoothstep(.10,.62,uCinemaSun.y));
    float bayOpenSun=exp(-bayTau);
    float skyAccess=.018+.47*smoothstep(.025,.80,h)+.24*bayOpenSun+.10*relief;
    vec3 ambient=mix(uCinemaCloudLower*uLivGroundTint,uCinemaCloudUpper*uLivSkyTint,skyAccess);
    float skyY=dot(ambient,vec3(.2126,.7152,.0722));
    ambient=mix(ambient,skyY*vec3(.72,.87,1.14),.78);
    // In an optically thick fold, direct solar radiance no longer reaches the
    // viewer. The open sky and multiply scattered light keep its shade visible.
    ambient*=mix(.34,1.,exp(-.69*bayTau))*(.72+.28*relief);
    float bayFacing=pow(max(mu,0.),9.);
    float bayThin=bayOpenSun*(1.-.68*powder);
    float baySingle=min(1.38,livPhase(mu,1.))*bayOpenSun*(.38+.70*relief);
    float bayMultiple=livPhase(mu,.48)*.38*(exp(-bayTau*.40)-exp(-bayTau*1.48));
    float bayRim=(.11+.39*bayFacing+.40*pow(max(mu,0.),42.))*bayThin;
    color=ambient*uLivLight.z+uCinemaKeyColor*uCinemaAir.w*(baySingle+bayMultiple+bayRim)*uLivLight.y;
    // A fold shaded by its neighbour still sees the blue dome. A uniform
    // attenuation through the whole column would print a dark oval on the
    // bottom; require rising density towards the sun and spare the base.
    float recess=smoothstep(.012,.20,-bayAlongLight)*smoothstep(.15,1.05,cloudShade)
      *smoothstep(.10,.30,h)*smoothstep(.12,.43,uCinemaSun.y)*(1.-.40*uCinemaLight.w);
    float foldY=dot(color,vec3(.2126,.7152,.0722));
    color=mix(color,foldY*vec3(.76,.89,1.08),recess*.64)*(1.-.56*recess);
    // Bulk directly overhead limits the sky seen by a low face. Two
    // nearby folds at the same height see different sun: compare the
    // filtered cellular feature here and at the existing first light tap.
    // No extra texture, light tap, opacity change or hatch on the base.
    float bayDayShape=smoothstep(.16,.52,uCinemaSun.y)*(1.-.36*uCinemaLight.w);
    float bayFine=clamp((bayHere.y-baySunwardFold)*(130./(bayFirstSpan*bayLightSpan())),-.65,.65);
    float bayBulk=smoothstep(140.,820.,bayHere.x*thickness);
    float bayPocket=bayDayShape*bayBulk*(.24+.76*smoothstep(.07,1.05,bayTau))*(1.-.33*max(0.,bayFine));
    float bayValue=dot(color,vec3(.2126,.7152,.0722));
    color=mix(color,bayValue*vec3(.66,.84,1.18),.84*bayPocket)*(1.-.49*bayPocket);
    color*=1.+bayDayShape*bayFine*(.24+.25*bayBulk);
`;

/** Cast through the same drifting, geographic volume as the visible cloud.
 * The desktop composite used five neighbours in one horizontal slice. Spend
 * those five lookups on three heights along the actual light, plus two
 * positions along the air between the pilot and the ground. On a lower
 * profile the one original lookup still suffices for the ground shadow. */
export function bayGroundAndAir(source){
  const pos=source.includes('float dist=tsSceneDistanceAt(vUv);')?'float dist=tsSceneDistanceAt(vUv);':
    'vec3 ray=rayAt(vUv);float dist=distanceAt(vUv);';
  source=once(once(source,'void main(){','uniform vec4 uBayNearbySun;\nvoid main(){'),pos,pos+`
 // Derivatives of reconstructed TRUE positions are evaluated before the sky
 // branch. Reject a discontinuous quad for the local normal estimate.
 vec3 bayDepthPoint=metric(eye+ray*dist);
 vec3 bayDX=dFdx(bayDepthPoint),bayDY=dFdy(bayDepthPoint);
`);
  source=once(source,'vec3 p=metric(eye+ray*dist);','vec3 p=bayDepthPoint;');
  const guard='if(p.y<base&&shadowDir.y>.08&&!loungeInterior(eye+ray*dist)){';
  const start=source.indexOf(guard), body=start+guard.length;
  if(start<0||source.indexOf(guard,body)>=0)throw Error('Biscayne shadow projection changed');
  let end=body,depth=1;
  for(;end<source.length&&depth>0;end++){if(source[end]==='{')depth++;if(source[end]==='}')depth--;}
  if(depth!==0||!source.slice(body,end).includes('cloudShadowVisibility(projected'))throw Error('Biscayne shadow body changed');
  const old=source.slice(body,end-1);
  const hasTiers=source.includes('uniform vec4 uLookCloudShadow, uLookCloudShape;');
  const atmosphere=source.includes('pskyAerial(')?`
      vec3 bayS,bayT;
      pskyAerial(bayView,bayMetres*.001,bayS,bayT);
      bayVis*=dot(bayT,vec3(.2126,.7152,.0722));
      bayAir=max(vec3(0.),bayS*uPskySunIllum)*.55;
`:'';
  // Both contributions below the cloud are in the HDR scene, before its
  // unchanged depth-aware upsample. Protect the aerial light when blocking
  // direct light from a ground surface. The regional shaft is the change in
  // haze illuminated along this *world ray*, with distance and weather
  // controlling optical depth. There is no screen-space or camera-centred mask.
  const ray=`
   if(uCinema>.5&&uCinemaSun.y>.08){
    vec3 bayEye=metric(eye),bayRay=p-bayEye;
    float bayMetres=length(bayRay),baySlant=1./max(shadowDir.y,.08);
    vec3 bayView=bayRay/max(bayMetres,1.);
    float bayBottom=max(base,p.y),bayDepth=base+thickness-bayBottom;
    vec3 bayCast=p+shadowDir*((bayBottom+bayDepth*.33-p.y)*baySlant);
    float casterVisibility=cloudShadowVisibility(bayCast,bayEye,rangeM);
    if(casterVisibility>0.){
      float baySeg=min(bayDepth*baySlant,6500.);
      vec3 bayColumn=shadowDir*(bayDepth*baySlant);
      float bayMid=densityAt(bayCast,105.);
      float bayTau=bayMid*.71*baySeg*.0027;
      float bayAirSun=1.,bayAirCheck=0.;
      ${hasTiers?`if(uLookCloudShape.x>.001){
        float bayLo=densityAt(bayCast-bayColumn*.19,104.);
        float bayHi=densityAt(bayCast+bayColumn*.25,132.);
        bayTau=mix(bayTau,(.26*bayLo+.32*bayMid+.32*bayHi)*baySeg*.0027,uLookCloudShape.x);
        bayAirCheck=smoothstep(800.,3500.,bayMetres)*smoothstep(.48,.60,coverage)
          *smoothstep(.12,.32,uCinemaSun.y)*(1.-smoothstep(.70,.98,uCinemaLight.w))*uLookCloudShape.x;
        if(bayAirCheck>.002){
          vec3 a=mix(bayEye,p,.39),b=mix(bayEye,p,.76);
          a+=shadowDir*((base+thickness*.32-a.y)*baySlant);
          b+=shadowDir*((base+thickness*.32-b.y)*baySlant);
          float ta=densityAt(a,185.)*baySeg*.00195, tb=densityAt(b,185.)*baySeg*.00195;
          bayAirSun=.46*exp(-ta)+.54*exp(-tb);
        }
      }`:''}
      float bayVis=livingAirTransmission(bayMetres,eye.y-uR25GroundY,p.y-uR25GroundY);
      vec3 bayAir=vec3(0.);
      ${atmosphere}
      float bayProbe=uBayNearbySun.w<0.?0.:1.-smoothstep(42.,165.,length(p-uBayNearbySun.xyz));
      float bayTrans=mix(exp(-bayTau),max(0.,uBayNearbySun.w),bayProbe);
      float bayBlock=(1.-bayTrans)*casterVisibility*day*cloudMix;
      float baySurfaceLight=(.88-.22*uCinemaLight.w)*mix(.44,1.,smoothstep(.09,.28,uCinemaSun.y));
      if(bayProbe>.001){
        vec3 n=cross(bayDX,bayDY); float n2=dot(n,n);
        float continuous=float(n2>1e-12&&max(length(bayDX),length(bayDY))<max(.35,.014*bayMetres));
        n*=inversesqrt(max(n2,1e-12)); if(dot(n,bayView)>0.)n=-n;
        float sunE=max(0.,dot(n,shadowDir))*uCinemaAir.w*dot(uCinemaKeyColor,vec3(.2126,.7152,.0722));
        float skyE=.32+.54*(.5+.5*n.y)*dot(uCinemaFill,vec3(.2126,.7152,.0722));
        // On the away-facing belly the direct fraction is zero. This
        // composite estimates the sunlit part; it does not scale the entire
        // aircraft radiance or apply an independent foreground extinction.
        float directFraction=continuous*sunE/max(.001,sunE+skyE);
        baySurfaceLight=mix(baySurfaceLight,directFraction,bayProbe);
      }
      scene-=max(vec3(0.),scene-bayAir)*vec3(1.,.95,.83)*baySurfaceLight*bayBlock*bayVis;
      if(bayAirCheck>.002){
        float bayPath=(1.-exp(-bayMetres*.00015))*(1.-smoothstep(13000.,23500.,bayMetres));
        float bayShaft=bayAirCheck*bayPath*casterVisibility*cloudMix;
        // Open channels receive the solar spectrum; shaded air retains the
        // skylight and loses only its illuminated haze. Nearby paint is clear.
        float bayPhase=.38+.62*pow(max(0.,dot(bayView,shadowDir)),4.);
        vec3 bayIn=uCinemaKeyColor*uCinemaAir.w*.051*bayPhase*max(0.,bayAirSun-.48);
        vec3 bayOut=min(scene*.29,bayAir*.86+vec3(.023))*max(0.,.77-bayAirSun);
        scene=max(vec3(0.),scene+(bayIn-bayOut)*bayShaft);
      }
    }
   }else{${old}
   }
`;
  const extended='if((p.y<base||(uCinema>.5&&uCinemaSun.y>.08&&p.y<base+thickness))&&shadowDir.y>.08&&!loungeInterior(eye+ray*dist)){';
  return source.slice(0,start)+extended+ray+source.slice(end-1);
}
