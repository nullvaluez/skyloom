// Equal-solid-angle sky cover across deterministic geographic samples. Uses
// optical thickness and the requested march range, with no specific camera pose.
import fs from 'node:fs';
import {loadPhotoWeather,photoCloudDensity} from '../../../lib/fly/photo-cloud-field.js';
import {loadCinemaCloudVolume,sampleCinemaCloudVolume as noise} from '../../../lib/fly/cinema-cloud-volume.js';
globalThis.fetch=async u=>{const b=fs.readFileSync('public'+u);return{ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};};
await Promise.all([loadPhotoWeather(),loadCinemaCloudVolume()]);
const vals=process.argv.slice(2).length?process.argv.slice(2).map(Number):[.437,.50,.608,.83];
const reachM=+(process.env.PHOTO_CLOUD_REACH_M||46000);
for(const coverage of vals){let visible=0,opaque=0,total=0,meanT=0;
 for(let p=0;p<14;p++)for(let z=0;z<9;z++)for(let j=0;j<13;j++){
  const alt=500,base=1500,thickness=2500,S=(z+.5)/9,c=Math.sqrt(1-S*S),a=Math.PI*2*(j+(z*.45)%1)/13,dx=Math.sin(a)*c,dz=Math.cos(a)*c;
  const posX=131072*((.037+p*.61803399)%1),posZ=131072*((.17+p*.4142136)%1),L={base,thickness,coverage};let tau=0;
  const end=Math.min(reachM,(base+thickness-alt)/S);for(let t=45;t<end&&tau<5;t+=90){let y=alt+S*t;
   tau+=photoCloudDensity(posX+dx*t,y,posZ+dz*t,L,noise)*90*.0027;
  }const T=Math.exp(-tau);if(T<.85)visible++;if(T<.45)opaque++;total++;meanT+=T;
 }console.log({coverage,reachM,total,visible:visible/total,opaque:opaque/total,meanT:meanT/total});
}
