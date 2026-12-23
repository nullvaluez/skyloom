// The environment reflects across a wind-roughened dielectric interface.
// The PMREM contains the sky and clouds but no solar disc. Direct reflection
// comes from the same directional beam that lights the aircraft and ground.
export const PHOTO_WATER_GLSL=`
#ifdef PHOTO_WATER_IBL
vec3 photoWaterEnvironment(vec3 ray,float rough);
#endif
vec3 photoSea(vec3 world,vec2 metres,vec3 eye,float time,float pixelM,float shore,vec4 region,SeaSample s,vec3 n,vec3 tx,vec3 ty,vec2 variance,float F){
 vec3 key=uCinemaKey,beam=uCinemaKeyColor*uCinemaAir.w;
 float illumination=max(0.,key.y);
 vec3 ray=reflect(-eye,n);
 // A facet reflected into a trough sees wave masking and the nearby horizon.
 // Preserve the azimuth and filter unresolved slopes instead of flipping the
 // ray to a bright part of the upper sky.
 ray=normalize(vec3(ray.x,max(.004,ray.y),ray.z));
 float rough=clamp(pow(max(.0001,.5*s.unresolved),.25),.12,.48);
 #ifdef PHOTO_WATER_IBL
 vec3 env=photoWaterEnvironment(ray,rough);
 #else
 vec3 env=cinemaSky(ray);
 #endif
 // Project the actual reflected scenery into the incident radiance BEFORE
 // dividing energy between reflection and transmission. Geometry is already
 // lit and premultiplied in this half-float target. Keep it in linear units.
 if(uCoastReady>.5&&abs(world.y)<5.){
   vec4 pr=uCoastMatrix*vec4(world.x,0.,world.z,1.);vec2 uv=pr.xy/max(.001,pr.w)+s.slope*vec2(.006,.012);
   float edge=smoothstep(0.,.04,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
   if(pr.w>0.&&edge>0.){
     vec4 city=coastalCitySample(uv,clamp(sqrt(s.unresolved)*.68,2.*uCoastTexel.y,.13));
     env=mix(env,city.rgb/max(.001,city.a),edge*clamp(city.a,0.,1.));
   }
 }
 vec3 body=seaBody(vec3(.0035,.014,.022),region);
 vec3 diffuseSky=max(uCinemaCloudUpper,vec3(0.));
 vec3 irradiance=diffuseSky*3.14159265+beam*illumination;
 float base=seaSunBRDF(key,eye,n,tx,ty,variance),glitterWeight;
 float spec=seaGlitter(metres,time,pixelM,key,eye,n,tx,ty,variance,base,glitterWeight);
 vec3 direct=beam*spec*smoothstep(-.01,.025,dot(key,n))*smoothstep(-.02,.045,key.y);
 // White water intercepts the interface's reflection and scattered body
 // light over its true wind-dependent fractional area.
 float caps=0.;if(uSeaState.w>1.e-5){
   float threshold=uSeaFoam.y-(s.rough-1.)*.6;
   if(s.crestResolved>.001)threshold+=seaNoise(mod(metres,4096.)/64.+vec2(time*.21,-time*.17),64.).x*2.2;
   float core=smoothstep(threshold-.05,threshold+.30,s.crest),halo=.12*smoothstep(threshold-.75,threshold,s.crest);
   caps=clamp(mix(uSeaState.w*(.85+.15*s.rough),max(core,halo)*clamp(.75+.35*s.fine,0.,1.),s.crestResolved),0.,1.);
 }
 return mix(body*(1.-F)*irradiance*.318309886+env*F+direct,vec3(.56)*irradiance*.318309886,caps);
}`;

export function waterEnvironment(ocean) {
 return `
vec3 photoWaterEnvironment(vec3 ray,float rough){
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
  return textureCubeUV(envMap,envMapRotation*ray,rough).rgb${ocean?'':'*envMapIntensity'};
#else
  return cinemaSky(ray);
#endif
}
`;
}
export const PHOTO_WATER_IBL_GLSL=waterEnvironment(false);
