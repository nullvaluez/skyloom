// First-party periodic weather field. The four bytes store moisture anomaly,
// cloud-base variation, convective growth and the supply of condensate below
// a bank. Nothing in this map is tied to a location, sun, aircraft or camera.
// node scripts/build-photo-cloud-weather.mjs
import {mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const W=512, out=new Uint8Array(W*W*4);
const wrap=(i,n)=>(i%n+n)%n;
function hash(x,z,s){let v=Math.imul(x,374761393)+Math.imul(z,668265263)+Math.imul(s,1274126177)|0;v=Math.imul(v^(v>>>13),1274126177);return((v^(v>>>16))>>>0)/4294967296;}
const gradients=new Map();
function grid(n,seed){const key=n+'_'+seed;if(gradients.has(key))return gradients.get(key);const data=new Float64Array(n*n*2);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=hash(i,j,seed)*Math.PI*2,k=2*(j*n+i);data[k]=Math.cos(a);data[k+1]=Math.sin(a);}gradients.set(key,data);return data;}
const fade=x=>x*x*x*(x*(x*6-15)+10),mix=(a,b,t)=>a+(b-a)*t;
function noise(x,z,n,s){const g=grid(n,s);x*=n;z*=n;const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz;function dot(a,b){const j=2*(wrap(ix+a,n)+n*wrap(iz+b,n));return g[j]*(fx-a)+g[j+1]*(fz-b);}return mix(mix(dot(0,0),dot(1,0),fade(fx)),mix(dot(0,1),dot(1,1),fade(fx)),fade(fz));}
function byte(x){return Math.round(255*Math.max(0,Math.min(1,x)));}
for(let j=0;j<W;j++)for(let i=0;i<W;i++){
  const x=(i+.5)/W,z=(j+.5)/W,t=4*(i+j*W);
  // Warp a set of lifting bands into irregular cells and extended streets.
  // Their base and width have much slower variation than their updrafts.
  const u=x+.022*noise(x,z,9,1)+.006*noise(x,z,27,2),v=z+.018*noise(x,z,11,3)+.008*noise(x,z,32,4);
  const regional=noise(u,v,11,5),cells=noise(u,v,37,6),street=noise(u+v,v-u,23,7);
  const local=noise(u,v,68,8),lift=noise(u,v,29,9);
  out[t]=byte(.5+.62*cells+.30*street+.24*regional+.22*local);
  out[t+1]=byte(.50+.48*noise(x,z,18,10)+.21*street+.10*local);
  out[t+2]=byte(.48+.36*cells+.46*lift+.40*noise(u,v,57,11)+.17*noise(u,v,95,12));
  out[t+3]=byte(.46+.48*noise(u,v,23,13)+.38*noise(u+v,u-v,28,14)+.18*regional);
}
const dir=new URL('../public/materials/photo-clouds/',import.meta.url);
mkdirSync(dir,{recursive:true});writeFileSync(new URL('weather.rgba',dir),out);
const desc={format:'RGBA8',size:W,periodProjectedMetres:131072,bytes:out.length,sha256:createHash('sha256').update(out).digest('hex'),license:'MIT',origin:'Procedurally generated geographic weather field'};
writeFileSync(new URL('weather.json',dir),JSON.stringify(desc,null,2)+'\n');console.log(desc);
