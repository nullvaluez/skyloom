import { WATER_WAKE_ON } from './scenic-flags.js';
import { GRID_SIZE } from './water-grid.js';
import { isMobileGraphicsClass } from './device-class.js';

// All inputs and outputs are linear radiance. The reflected sky, city
// capture, direct disc, water column and aerated surface have distinct paths.
export const OCEAN_OPTICS = `
#ifdef PHOTO_WATER_IBL
vec3 photoWaterEnvironment(vec3 ray,float rough);
#endif

// Only resolved short crests can break. Long swell still bends the
// reflected sky, but it cannot create sheets of foam at altitude.
float windFoam(SeaSample s,float pixelM){
 if(uSeaState.z<=7. || pixelM>=.55)return 0.;
 float threshold=uSeaFoam.y+.42*uWaveBands.w;
 float caps=smoothstep(threshold-.2,threshold+.2,s.fine)*smoothstep(.16,.63,s.lace);
 return caps*smoothstep(7.,10.,uSeaState.z)*(1.-smoothstep(.15,.55,pixelM));
}
vec3 oceanReflection(vec3 world,vec3 ray,vec2 slope,float scatter,float day){
 vec3 env;
 if(uCinema>.5){
   #ifdef PHOTO_WATER_IBL
    env=photoWaterEnvironment(ray,clamp(.035+scatter*.68,.06,.42));
   #else
    env=cinemaSky(ray);
   #endif
 }else{
   env=mix(vec3(.016,.03,.052),mix(vec3(.53,.68,.78),vec3(.105,.24,.46),sqrt(ray.y)),day);
 }
 if(uCoastReady>.5 && abs(world.y)<5.){
   vec4 projected=uCoastMatrix*vec4(world.x,0.,world.z,1.);
   vec2 uv=projected.xy/max(.001,projected.w)+slope*vec2(.026,.041);
   vec2 edge=min(uv,1.-uv);
   float fade=smoothstep(.0,.045,min(edge.x,edge.y));
   if(projected.w>0. && fade>0.){
     vec4 city=coastalCitySample(uv,clamp(scatter*.28,2.*uCoastTexel.y,.078));
     env=mix(env,city.rgb/max(.001,city.a),fade*clamp(city.a,0.,1.));
   }
 }
 return env;
}

vec3 coastalWater(vec3 world,vec2 metres,vec3 eye,vec3 sun,vec3 moon,float day,float night,float overcast,float time,float pixelM,float shore,vec4 regional){
 vec2 at=metres;
 vec4 swell=offshoreSwell(metres,pixelM);
 vec4 grid=vec4(0.);
 ${WATER_WAKE_ON?`#ifdef WATER_GRID_ATLAS
 grid=readWaterGrid(world.xz,shore);
 #endif`:''}
 ${isMobileGraphicsClass()?'':`
 // Intersect the view ray with the two long-wave bands. Leave the
 // shoreline and the horizon locked to the classified terrain.
 float parallax=(1.-smoothstep(.14,.62,pixelM))*smoothstep(.045,.24,eye.y)*smoothstep(.65,.995,shore);
 if(parallax>.001){
   vec2 shift=eye.xz*(parallax/max(.11,eye.y));
   at+=shift*(oceanElevation(at)+swell.z+grid.w);
 }`}
 SeaSample s=seaWithSwell(at,time,pixelM,swell);
 ${WATER_WAKE_ON?'float washFoam=disturbWater(s,world.xz,pixelM,shore);':''}
 s.slope+=grid.xy;
 s.height+=grid.w;
 s.unresolved+=.022*grid.z;
 float foam=grid.z*(.04+.18*s.lace);
 #ifdef OCEAN_FIELD_TOP
 if(uWaterFetch.z>0.){
   vec2 uv=(world.xz-uWaterFetch.xy)*uWaterFetch.z;
   vec2 edge=min(uv,32.-uv);
   float fade=smoothstep(.6,5.,min(edge.x,edge.y));
   if(fade>0.){
     vec2 pixel=uv+vec2(${GRID_SIZE+256}.,OCEAN_FIELD_TOP);
     float lee=fade*textureLod(uEarthAppearance,pixel/vec2(textureSize(uEarthAppearance,0)),0.).r;
     s.unresolved*=1.-.42*lee;
     s.slope*=1.-.24*lee;
   }
 }
 #endif
 // A visible wave face cannot point away from the viewer. Use the
 // conditional mean of the unresolved slopes at grazing angles. Folding
 // negative reflected elevations onto the sky would double the wave bands.
 vec2 axis=eye.xz*inversesqrt(max(.0001,dot(eye.xz,eye.xz)));
 float sigma=sqrt(max(.0001,s.unresolved*.5));
 vec2 slope=s.slope;
 float front=dot(slope,axis);
 float minSlope=-max(.001,eye.y)*.54;
 float visible=.5*(front+minSlope+sqrt((front-minSlope)*(front-minSlope)+.38*sigma*sigma));
 slope+=axis*(visible-front);
 vec3 n=normalize(vec3(slope.x,1.,slope.y));
 vec3 ray=reflect(-eye,n);
 ray.y=sqrt(max(0.,ray.y)*max(0.,ray.y)+.32*sigma*sigma);
 ray=normalize(ray);
 vec3 incident=oceanReflection(world,ray,slope,sigma,day);
 vec3 wind=vec3(uSeaState.x,0.,uSeaState.y)+vec3(.0001,0.,0.);
 vec3 tx=normalize(wind-n*dot(n,wind)),ty=cross(n,tx);
 vec2 variance=max(vec2(.00004),s.unresolved*seaSlopeAxes());
 float cosV=clamp(dot(eye,n),.001,1.);
 float fresnel=seaMeanFresnel(cosV,sqrt(seaAxisVariance(eye,tx,ty,variance)));
 vec3 key=uCinema>.5?uCinemaKey:(day>.01?sun:moon);
 vec3 beam=uCinema>.5?uCinemaKeyColor*uCinemaAir.w:mix(vec3(.08,.11,.16),vec3(5.6,5.2,4.9),day);
 float disc=uCinema>.5?uCinemaOptics.x:1.-overcast;
 float above=smoothstep(-.01,.07,key.y);
 vec3 diffuse=uCinema>.5?uCinemaCloudUpper:mix(vec3(.024,.045,.075),vec3(.64,.78,.94),day);
 vec3 irradiance=diffuse+beam*(max(0.,key.y)*.31831);
 // Integrate the disc over the wind ellipse. Resolved short facets
 // compress the sun path into isolated glints without temporal dithering.
 float spec=seaSunBRDF(key,eye,n,tx,ty,variance);
 vec3 direct=min(vec3(14.),beam*spec*above*disc*smoothstep(-.02,.06,dot(n,key)));
 // Spectral attenuation through the upper water column. Regional colours
 // are sampled only from the water-only atlas, never raw satellite tiles.
 vec3 deep=vec3(.004,.018,.029);
 vec3 pigment=mix(deep,seaBody(deep,regional),.52);
 float oblique=(1.-.7*smoothstep(.35,.75,eye.y))*(1.-smoothstep(.3,1.,pixelM));
 float depth=clamp(.65-oblique*(1.6*s.height+.12*s.crest),.0,1.);
 vec3 transmission=exp(-vec3(1.6,.67,.42)*(.35+depth));
 vec3 body=pigment*irradiance*(.65+.62*transmission);
 float back=max(0.,dot(-eye.xz,key.xz));
 float thin=smoothstep(.4,2.1,s.crest)*back*back*back*above*s.crestResolved;
 body+=vec3(.002,.024,.021)*beam*thin*disc*(1.-smoothstep(.2,.66,key.y));
 // The near side of a breaking front occludes the brighter far side.
 float face=mix(1.,clamp(.84+.18*s.crest+.14*s.fine,.56,1.16),oblique);
 // Preserve visible sky facets on darker, oblique wave faces. Scale
 // the contribution with the incident light, including at dawn and dusk.
 float sheen=.078*smoothstep(.16,.58,eye.y)*smoothstep(.015,.18,day);
 vec3 water=mix(body*face,incident,min(1.,fresnel+sheen))+direct;
 float edge=clamp(.22+.7*s.lace+.14*s.fine+.12*s.crest,.0,1.);
 foam+=(1.-foam)*windFoam(s,pixelM);
 ${WATER_WAKE_ON?'foam+=(1.-foam)*washFoam;':''}
 vec3 froth=irradiance*vec3(.48,.54,.55)*(.74+.26*edge);
 return mix(water,froth,clamp(foam,.0,.88));
}
`;
