// Reserve more rows around the current solar elevation. The physical integral,
// horizontal parameterization, ground hemisphere, attachment sizes and sample
// count stay the same. The two tables can refresh at different instants.
import { ATMO_TABLES, EARTH_ATMOSPHERE } from './model.js';
const radius=.052, boost=2.75;
const skyH=ATMO_TABLES.skyView[1].toFixed(1),airH=ATMO_TABLES.aerial[1].toFixed(1);
export function solarRowCenter(h,muS){
 const R=EARTH_ATMOSPHERE.bottomKm, hh=Math.max(.000001,h);
 const zha=Math.PI-Math.acos(Math.sqrt(hh*(2*R+hh))/(R+hh));
 const theta=Math.acos(Math.max(-1,Math.min(1,muS)));
 return 1-Math.sqrt(Math.max(0,1-Math.min(theta,zha)/zha));
}
export function solarRow(uv,H,c,inverse){
 const y=(uv-.5/H)/(1-1/H);if(y<0||y>=.5)return uv;
 const v=2*y,lo=Math.max(0,c-radius),hi=Math.min(1,c+radius),span=hi-lo,n=1+boost*span;
 const a=v*n,b=inverse?(a<lo?a:a<hi+boost*span?(a+boost*lo)/(1+boost):a-boost*span):(v+boost*Math.min(span,Math.max(0,v-lo)))/n;
 return .5*b*(1-1/H)+.5/H;
}
const ROW_GLSL=`
float photoSolarRow(float uv,float H,float c,bool inverseMap){
 float y=atmoSubToUnit(uv,H);if(y<0.||y>=.5)return uv;
 float lo=max(0.,c-${radius}),hi=min(1.,c+${radius}),span=hi-lo,k=${boost};
 float v=2.*y,n=1.+k*span,a=v*n;
 float b=inverseMap?(a<lo?a:a<hi+k*span?(a+k*lo)/(1.+k):a-k*span):(v+k*clamp(v-lo,0.,span))/n;
 return atmoUnitToSub(.5*b,H);
}
`;
function once(src,anchor,replacement){
 if(src.split(anchor).length!==2)throw Error('Solar atmosphere row shader anchor changed: '+anchor);
 return src.replace(anchor,replacement);
}
export function solarRowPass(src){
 const a='  atmoSkyParams(h, uv, ';if(!src.includes(a))return src;
 const H=src.includes('out vec4 atmoScatter')?airH:skyH;
 return once(once(src,'void main() {',ROW_GLSL+'\nvoid main() {'),a,'  uv.y=photoSolarRow(uv.y,'+H+',uAtmoView.w,true);\n'+a);
}
export function solarRowLookups(src,aerial=false){
 if(!aerial){
  const p='uniform sampler2D uPskyView;',s='  return texture(uPskyView, uv).rgb';
  return once(once(src,p,ROW_GLSL+'\nuniform vec2 uPhotoSunRows;\n'+p),s,'  uv.y=photoSolarRow(uv.y,'+skyH+',uPhotoSunRows.x,false);\n'+s);
 }
 const s='  uv = clamp(uv, vec2(';
 return once(src,s,'  uv.y=photoSolarRow(uv.y,'+airH+',uPhotoSunRows.y,false);\n'+s);
}
