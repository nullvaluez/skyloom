// The sky-view LUT already contains the in-scatter along a ray which reaches
// Earth. The stock sky consumer deliberately clips every such ray to the last
// sky texel. Above the finite terrain mesh that paints one flat belt. Return
// the below-tangent samples and add only transmitted, distant ground light.
import {ATMO_TABLES,atmosphereParams} from './atmosphere/model.js';
import {PHOTO_MEDIUM} from './atmosphere/photo-medium.js';
const m=atmosphereParams(PHOTO_MEDIUM), f=n=>Number.isInteger(n)?n+'.0':String(n);
export const HORIZON_GROUND_GLSL=`
vec3 photoSkyAndEarth(vec3 ray){
 float h=max(.001,uPskyEye.x),r=ATMO_BOTTOM+h,mu=ray.y;
 float c=h*(2.*ATMO_BOTTOM+h),tangent=-sqrt(c)/r;
 if(mu>=tangent)return pskySky(ray)*uPskySunIllum;
 float root=sqrt(max(0.,r*r*mu*mu-c)),d=c/max(.001,-r*mu+root);
 vec2 uv=atmoSkyUv(h,mu,pskyLightViewCos(ray),${ATMO_TABLES.skyView.map(f).join(',')},false);
 vec3 scatter=texture(uPskyView,uv).rgb*(1./ATMO_GAIN)*uPskySunIllum;
 vec3 tau=vec3(0.);
 for(int i=0;i<3;i++){
   float t=d*(float(i)+.5)/3.,q=t*(2.*r*mu+t);
   float y=max(0.,h+q/(sqrt(max(1.,r*r+q))+r));
   tau+=vec3(${m.rayleighScattering.map(f).join(',')})*exp(-y/${f(m.rayleighScaleKm)})+
        vec3(${f(m.mieExtinction)}*exp(-y/${f(m.mieScaleKm)})+${f(m.boundary.extinction)}*exp(-y/${f(m.boundary.heightKm)}))+
        vec3(${m.ozoneAbsorption.map(f).join(',')})*max(0.,1.-abs(y-ATMO_OZONE_C)/ATMO_OZONE_W);
 }
 vec3 ground=scatter+uPskyGround*exp(-tau*d/3.);
 // The curved limb is optically thick. Blend across the adjacent sky table
 // row to avoid a one-texel discontinuity at a moving geometric tangent.
 return mix(pskySky(ray)*uPskySunIllum,ground,smoothstep(0.,.0035,tangent-mu));
}
`;
export function photoHorizonShader(src){
  const d='uniform vec4 uPskyGrade;',s=' vec3 sky=pskySky(ray)*uPskySunIllum;';
  if(src.split(d).length!==2||src.split(s).length!==2)throw Error('Physical horizon shader anchors changed');
  return src.replace(d,d+HORIZON_GROUND_GLSL).replace(s,' vec3 sky=photoSkyAndEarth(ray);');
}
