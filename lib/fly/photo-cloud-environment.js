// Low-frequency illumination for the PMREM. Shared texture holders point
// to the live pass's geographic weather and three-dimensional density field.
import {Vector4} from 'three';
import {PHOTO_FIELD_GLSL} from './photo-cloud-field.js';
export const PHOTO_ENV_CLOUD_UNIFORMS={
  uPhotoEnvWeather:{value:null},uPhotoEnvNoise:{value:null},
  uPhotoEnvCumulus:{value:null},uPhotoEnvNeighbours:{value:null},uPhotoEnvBanks:{value:null},
  uPhotoEnvObserver:{value:new Vector4(0,0,0,1)}, // projected x, true altitude, projected z, k
  uPhotoEnvLayer:{value:new Vector4(1500,2300,.5,0)}, // base, thickness, coverage, readiness
};
const field=PHOTO_FIELD_GLSL.replaceAll('cinemaDensity','photoEnvDensity').replaceAll('uPhotoWeather','uPhotoEnvWeather')
  .replaceAll('uPhotoCumulus','uPhotoEnvCumulus').replaceAll('uPhotoNeighbours','uPhotoEnvNeighbours').replaceAll('uPhotoBanks','uPhotoEnvBanks').replaceAll('thickness','uPhotoEnvLayer.y')
  .replaceAll('photoColumn','photoEnvColumn').replaceAll('cinemaNoiseVolume','uPhotoEnvNoise')
  .replaceAll('coverage','uPhotoEnvLayer.z').replaceAll('cinemaNoiseReady','uPhotoEnvLayer.w');
export const PHOTO_ENV_CLOUD_GLSL=`
uniform highp sampler3D uPhotoEnvNoise;
uniform vec4 uPhotoEnvObserver,uPhotoEnvLayer;
${field}
vec3 photoCloudEnvironment(vec3 trueRay,vec3 clearSky){
 if(uPhotoEnvLayer.w<=.001)return clearSky;
 photoMapScale=uPhotoEnvObserver.w;
 vec3 r=normalize(trueRay);float y=uPhotoEnvObserver.y,b=uPhotoEnvLayer.x,H=uPhotoEnvLayer.y;
 float sy=abs(r.y)>.0001?r.y:(r.y<0.?-.0001:.0001);
 float t0=(b-.55*H-y)/sy,t1=(b+H-y)/sy;
 float lo=max(0.,min(t0,t1)),hi=min(22500.,max(t0,t1));
 if(hi<=lo)return clearSky;
 float T=1.,stepM=(hi-lo)/4.,mu=dot(r,uCinemaKey);
 vec3 L=vec3(0.);
 for(int i=0;i<4;i++){
  float t=lo+(float(i)+.47)*stepM,h=(y+r.y*t-b)/H;
  vec2 q=(uPhotoEnvObserver.xz+r.xz*(t*uPhotoEnvObserver.w))/1024.;
  float d=photoEnvDensity(vec3(q.x,h*H/1024.,q.y),max(96.,t*.014),h);if(d<.003)continue;
  float a=1.-exp(-d*.0027*min(1500.,stepM));
  float ndl=dot(photoOuterNormal,uCinemaKey),up=.5+.5*photoOuterNormal.y;
  float tau=(max(0.,photoEnvColumn.x)/max(.16,ndl)+max(0.,-ndl)*390.)*d*.0027;
  float open=exp(-min(16.,tau)),sky=up*exp(-max(0.,photoEnvColumn.x)*.0017);
  vec3 c=mix(uCinemaCloudLower,uCinemaCloudUpper,.22+.72*sky)*(.52+.48*sky);
  c+=uCinemaKeyColor*uCinemaAir.w*(.11*exp(-tau*.29)+open*(.029+.32*pow(max(0.,mu),14.)));
  L+=T*a*c;T*=1.-a;
 }return T*clearSky+L;
}`;
