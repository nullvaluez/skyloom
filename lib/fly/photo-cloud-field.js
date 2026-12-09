// Periodic water-cloud field. The same four first-party atlas channels and
// the same two band-limited 3D samples drive the march, sunlight, the ground
// receiver and cockpit visibility. x/z follow the established 128 km weather
// phase. The layer's local condensation level can differ from its datum.
import {samplePhotoCumulus,loadPhotoCumulus,loadPhotoNeighbours,photoNeighbours} from './photo-cumulus-volume.js';
import {cinemaBankData} from './cinema-cloud.js';
const bankSeeds=cinemaBankData();
export const PHOTO_WEATHER_SIZE=512, PHOTO_WEATHER_PERIOD=131072;
let atlas=null,pending=null;
export function loadPhotoWeather(){
  return pending??=Promise.all([loadPhotoCumulus(),loadPhotoNeighbours(),fetch('/materials/photo-clouds/weather.rgba').then(r=>{
    if(!r.ok)throw Error(`Cloud weather field ${r.status}`);return r.arrayBuffer();
  }).then(b=>{if(b.byteLength!==512*512*4)throw Error('Invalid cloud weather volume');return atlas=new Uint8Array(b);})]).then(result=>result[2])
  .catch(e=>{pending=null;throw e;});
}
const s01=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=s01((x-a)/(b-a));return t*t*(3-2*t);};
const scratch=new Float64Array(4);
export function samplePhotoWeather(x,z,out=scratch,bytes=atlas){
  if(!bytes){out.fill(0);return out;}
  const px=x/256-.5,pz=z/256-.5,ix=Math.floor(px),iz=Math.floor(pz),fx=px-ix,fz=pz-iz;
  const a=4*((ix&511)+512*(iz&511)), b=4*(((ix+1)&511)+512*(iz&511));
  const c=4*((ix&511)+512*((iz+1)&511)), e=4*(((ix+1)&511)+512*((iz+1)&511));
  for(let i=0;i<4;i++)out[i]=((bytes[a+i]*(1-fx)+bytes[b+i]*fx)*(1-fz)+(bytes[c+i]*(1-fx)+bytes[e+i]*fx)*fz)/255;
  return out;
}
export function photoCloudDensity(x,y,z,{base,thickness,coverage},noise,relative=true,bytes=atlas){
  const h=(y-base)/thickness;if(!bytes||h<=-.55||h>=1)return 0;
  const w=samplePhotoWeather(x,z,scratch,bytes),qx0=x/1024,qz0=z/1024;
  const xx=qx0-2*qz0,zz=2*qx0+qz0,pair=photoNeighbours(xx,zz);
  const clusterCover=coverage+.13*smooth(.46,.66,coverage)-.30*(1-smooth(.409,.437,coverage));
  const wetGrowth=smooth(.585,.742,coverage),convective=smooth(.445,.608,coverage);
  const floor=(w[1]-.5)*.22+.018,height=h-floor;let dist=-10000;
  for(let j=0;j<2;j++){
    const id=j===0?pair&255:pair>>>8,o=4*id,cx=id&15,cz=id>>>4,u=bankSeeds[o+1],v=bankSeeds[o+2];
    const presence=smooth(-.10,.10,clusterCover-bankSeeds[o]);if(presence<=0)continue;
    let dx=xx-8*cx-2-4*u,dz=zz-8*cz-2-4*v;dx-=128*Math.round(dx/128);dz-=128*Math.round(dz/128);
    const scale=1.12+.42*v,X=1024*(dx+2*dz)/5/scale,Z=1024*(dz-2*dx)/5/scale;
    const clip=1430+325*wetGrowth-Math.hypot(X,Z);if(clip<-220)continue;
    const idx=(cx*19+cz*29)%49,growth=.69+.69*v,gx=(idx%7+.5)/7+.012*height*(u-.5),gz=(Math.floor(idx/7)+.5)/7+.015*height*(v-.5);
    const lowRise=.29+.24*u+.13*w[2],lowWidth=1.04+.20*(1-v),lift=.023+.088*v+.022*w[1];
    const lowY=Math.max(96,(height-lift)*2304/(growth*lowRise));
    let sdf=Math.min((height-lift)*thickness+35,samplePhotoCumulus(gx+X/(16384*lowWidth),(lowY+384)/3072,gz+Z/(16384*lowWidth))*1280-768-Math.max(0,lowY-2656));
    if(convective>0){const deepY=Math.max(96,height*2304/growth);
      const deep=samplePhotoCumulus(gx+X/16384,(deepY+384)/3072,gz+Z/16384)*1280-768-Math.max(0,deepY-2656)-(1-convective)*1450;
      sdf=Math.max(sdf,deep);
    }
    const excess=(presence-1)*1090+(coverage-.56)*420+(w[0]-.50)*245+610*wetGrowth;
    dist=Math.max(dist,Math.min(clip,sdf+excess));
  }if(dist < -310)return 0;
  const qx=x/1024,qy=(relative?y-base:y)/1024,qz=z/1024;
  const ax=3.75*qx+.875*qz,ay=4.25*qy+.25*qx,az=3.75*qz-.875*qx;
  const a=noise(ax,ay,az,0)-.612,b=noise(ax,ay,az,1)-.545;
  dist+=a*366+b*245;
  const baseDistance=height*thickness+32*b+22*a;
  const body=smooth(-31,60,dist)*smooth(-64,86,baseDistance)*(2.75+.38*smooth(.08,.53,height));
  const wet=smooth(.50,.78,w[3])*smooth(.46,.65,coverage)*smooth(10,161,dist);
  const skirts=wet*smooth(-.50,-.11,height)*(1-smooth(-.035,.047,height))*.17*smooth(-.12,.12,a*.87+b*.35);
  return (body+skirts)*smooth(-.55,-.46,h)*(1-smooth(.944,1,h));
}
export function photoDirectT(x,y,z,layer,k,key,noise,relative,ready=1,bytes=atlas){
  const lo=Math.max(layer.base-.55*layer.thickness,y),hi=layer.base+layer.thickness;
  if(key.y<=.035||lo>=hi||ready<=0||!bytes)return 1;
  const dh=(hi-lo)/24,ds=dh/key.y;let sum=0;
  for(let i=0;i<24;i++){const h=lo+(i+.5)*dh,t=(h-y)/key.y;
    sum+=photoCloudDensity(x+t*key.x*k,h,z+t*key.z*k,layer,noise,relative,bytes);
  }return Math.exp(-sum*ds*.0027*ready);
}

export const PHOTO_FIELD_GLSL=`
uniform sampler2D uPhotoWeather;
uniform highp sampler3D uPhotoCumulus;
uniform sampler2D uPhotoNeighbours,uPhotoBanks;
vec2 photoColumn;vec3 photoOuterNormal;
float photoFreeM,photoMapScale=1.;
float photoInterval=0.;vec3 photoDirection=vec3(0.,1.,0.);
float photoEdgeIntegral(float x){if(x<=0.)return 0.;if(x>=1.)return x-.5;return x*x*x*(1.-.5*x);}
float cinemaDensity(vec3 q,float footprint,float h){
 // All rotated cells and fine bands are periodic here. Reduce to their
 // shared domain before matrix arithmetic and GPU subtexel filtering.
 q.xz=mod(q.xz,128.);
 vec4 w=textureLod(uPhotoWeather,q.xz/128.,0.);
 vec2 keyp=vec2(q.x-2.*q.z,2.*q.x+q.z);
 vec2 pair=round(textureLod(uPhotoNeighbours,keyp/128.,0.).rg*255.);
 float clusterCover=coverage+.13*smoothstep(.46,.66,coverage)-.30*(1.-smoothstep(.409,.437,coverage));
 float wetGrowth=smoothstep(.585,.742,coverage),convective=smoothstep(.445,.608,coverage);
 float floorH=(w.g-.5)*.22+.018,height=h-floorH,dist=-10000.;vec3 n=vec3(0.,1.,0.);
 // The neighbouring cell cache bounds empty travel even when both closest
 // centres are dry. Outside a wet cell's envelope, skip toward its bound.
 float invScale=1./max(1.,photoMapScale),emptyM=1850.*invScale;
 float wet=smoothstep(.50,.78,w.a)*smoothstep(.46,.65,coverage);
 float vBelow=max(0.,-(height+(wet>.002?.50:.035))*thickness);
 for(int j=0;j<2;j++){
  float id=j==0?pair.x:pair.y;vec2 cell=vec2(mod(id,16.),floor(id/16.));
  vec3 seed=textureLod(uPhotoBanks,(cell+.5)/16.,0.).rgb;
  float presence=smoothstep(-.10,.10,clusterCover-seed.r);if(presence<=0.)continue;
  vec2 delta=mod(keyp-8.*cell-2.-4.*seed.gb+64.,128.)-64.;
  float scale=1.12+.42*seed.b;vec2 local=vec2(delta.x+2.*delta.y,delta.y-2.*delta.x)*(204.8/scale);
  float clip=1430.+325.*wetGrowth-length(local);
  if(clip < -220.){emptyM=min(emptyM,max(vBelow,max(0.,-clip-190.)*scale*invScale));continue;}
  float idx=mod(cell.x*19.+cell.y*29.,49.),growth=.69+.69*seed.b;
  vec2 centre=(vec2(mod(idx,7.),floor(idx/7.))+.5)/7.+height*(seed.gb-.5)*vec2(.012,.015);
  // Shallow convection has wider shoulders and unequal lifted bases.
  // Once moisture supports deeper growth it augments the same low cells.
  float lowRise=.29+.24*seed.g+.13*w.b,lowWidth=1.04+.20*(1.-seed.b),lift=.023+.088*seed.b+.022*w.g;
  float lowY=max(96.,(height-lift)*2304./(growth*lowRise));
  vec2 xz=centre+local/(16384.*lowWidth);
  vec4 low=textureLod(uPhotoCumulus,vec3(xz.x,(lowY+384.)/3072.,xz.y),0.);
  // The top texel is centred at 2656 m. Some exceptional updrafts still
  // contain water there. Continue their distance outside the atlas rather
  // than extruding that final clamped texel to the top of every weather slab.
  float lowBase=(height-lift)*thickness+35.,sdf=min(lowBase,low.r*1280.-768.-max(0.,lowY-2656.));
  vec3 ns=sdf==lowBase?vec3(0.,-1.,0.):low.gba*2.-1.;
  ns.y=mix(ns.y,1.,smoothstep(2656.,2760.,lowY))*2304.*scale*lowWidth/max(200.,thickness*growth*lowRise);
  if(convective>0.){
    float deepY=max(96.,height*2304./growth);xz=centre+local/16384.;
    vec4 high=textureLod(uPhotoCumulus,vec3(xz.x,(deepY+384.)/3072.,xz.y),0.);
    float deep=high.r*1280.-768.-max(0.,deepY-2656.)-(1.-convective)*1450.;
    if(deep>sdf){sdf=deep;ns=high.gba*2.-1.;ns.y=mix(ns.y,1.,smoothstep(2656.,2760.,deepY))*2304.*scale/max(250.,thickness*growth);}
  }
  float excess=(presence-1.)*1090.+(coverage-.56)*420.+(w.r-.50)*245.+610.*wetGrowth;
  float d0=min(clip,sdf+excess);
  float metres=min(scale*invScale,thickness*growth*mix(lowRise,1.,convective)/2304.);
  emptyM=min(emptyM,max(vBelow,max(0.,-d0-172.)*metres));
  if(d0>dist){dist=d0;n=ns;n.xz*=photoMapScale;}
 }
 photoFreeM=emptyM;
 if(dist < -310.)return 0.;
 vec3 p1=vec3(3.75*q.x+.875*q.z,4.25*q.y+.25*q.x,3.75*q.z-.875*q.x);
 vec2 ab=textureLod(cinemaNoiseVolume,p1/8.,max(0.,log2(max(1.,footprint*4.26/128.)))).rg-vec2(.612,.545);
 dist+=dot(ab,vec2(366.,245.));
 float baseD=height*thickness+32.*ab.y+22.*ab.x;
 n=dot(n,n)>.02?normalize(n):vec3(0.,1.,0.);
 float atBase=1.-smoothstep(-40.,130.,baseD);
 n=normalize(mix(n,vec3(.001,-1.,0.),atBase*.96));
 photoOuterNormal=n;photoColumn=vec2(dist,baseD);
 photoFreeM=max(vBelow,max(0.,-dist-55.)*.62*invScale);
 // A screen pixel integrates a segment through the front of a coherent
 // surface. Convolve its smooth optical boundary over that segment along
 // the field gradient. This removes latitude bands without blurring the
 // whole side of the turret or treating the whole interval as a 3D mip.
 float span=clamp(photoInterval*abs(dot(n,photoDirection)),0.,440.);
 float t=(dist+31.)/91.,qspan=span/91.;
 float occ=qspan<.015?smoothstep(0.,1.,t):(photoEdgeIntegral(t+.5*qspan)-photoEdgeIntegral(t-.5*qspan))/qspan;
 float baseWidth=clamp(photoInterval*abs(photoDirection.y),0.,155.);
 float body=clamp(occ,0.,1.)*smoothstep(-64.-.5*baseWidth,86.+.5*baseWidth,baseD)*(2.75+.38*smoothstep(.08,.53,height));
 float skirts=wet*smoothstep(10.,161.,dist)*smoothstep(-.50,-.11,height)*(1.-smoothstep(-.035,.047,height))*.17*smoothstep(-.12,.12,ab.x*.87+ab.y*.35);
 return (body+skirts)*smoothstep(-.55,-.46,h)*(1.-smoothstep(.944,1.,h))*cinemaNoiseReady;
}`;
