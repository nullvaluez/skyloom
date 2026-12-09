// Probe the actual sky-view parameterization at and around the solar aureole.
// The table stores integrated radiance. Factoring out an analytic phase shape
// before bilinear interpolation preserves a forward peak between elevation rows.
import * as M from '../../../lib/fly/atmosphere/model.js';
import {PHOTO_MEDIUM} from '../../../lib/fly/photo-light.js';
import {solarRowCenter,solarRow} from '../../../lib/fly/atmosphere/solar-rows.js';
const p=M.atmosphereParams(PHOTO_MEDIUM), t=M.buildTransmittanceTable(p), m=M.buildMultiScatteringTable(p,t);
const [w,h]=M.ATMO_TABLES.skyView, rad=Math.PI/180,lum=c=>.2126*c[0]+.7152*c[1]+.0722*c[2];
const F=nu=>1+4*Math.PI*((1-p.boundary.fraction)*M.miePhase(nu,p.mieG)+p.boundary.fraction*M.miePhase(nu,p.boundary.g));
const errors=[[],[],[]];
for(const km of [.1,.5,2,8])for(const sun of [3,12,30,59])for(const dy of [-8,-3,-.9,-.26,0,.26,.9,3,8])for(const az of [0,1,4,12,45,90,160]){
 const el=sun+dy;if(el<=.10)continue;
 const s=Math.sin(sun*rad),v=Math.sin(el*rad),a=Math.cos(az*rad),nu=M.viewSunCos(v,a,s);
 const [u,y]=M.skyViewUv(p,km,v,a,w,h,true),x=u*w-.5,j=Math.floor(x),center=solarRowCenter(km,s);
 const sum=[0,0,0];
 for(let warped=0;warped<=1;warped++){
 const b=(warped?solarRow(y,h,center,false):y)*h-.5,k=Math.floor(b);
 for(let k0=0;k0<2;k0++)for(let j0=0;j0<2;j0++){
  const yy=(Math.min(h-1,Math.max(0,k+k0))+.5)/h;
  const q=M.skyViewParams(p,km,(Math.min(w-1,Math.max(0,j+j0))+.5)/w,warped?solarRow(yy,h,center,true):yy,w,h);
  const l=lum(M.skyRadiance(p,t,m,km,q.viewZenithCos,q.lightViewCos,s));
  const b0=(k0?b-k:1-b+k)*(j0?x-j:1-x+j);
  if(warped)sum[2]+=b0*l;else{sum[0]+=b0*l;sum[1]+=b0*l/F(M.viewSunCos(q.viewZenithCos,q.lightViewCos,s));}
 }}
 const actual=lum(M.skyRadiance(p,t,m,km,v,a,s));sum[1]*=F(nu);
 sum.forEach((v,i)=>errors[i].push(Math.abs(v-actual)/Math.max(.002,actual)));
}
console.log(JSON.stringify(errors.map((e,i)=>{e.sort((a,b)=>a-b);return {method:['radiance','phase-normalized','solar-elevation sampling'][i],samples:e.length,median:e[e.length>>1],p95:e[Math.floor(e.length*.95)],max:e.at(-1)};}),null,2));
