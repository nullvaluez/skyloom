// Optional offline density diagnostic. These counts describe the volume in
// the actual recorded camera rays. They are not substitute gameplay renders.
import fs from 'node:fs';
import {sampleCinemaCloudVolume as noise,loadCinemaCloudVolume} from '../../../lib/fly/cinema-cloud-volume.js';
import {photoCloudDensity,loadPhotoWeather,photoDirectT} from '../../../lib/fly/photo-cloud-field.js';
const dir=process.argv[2]||'.graphics-review/photo-fidelity/previous';
const reachM=+(process.env.PHOTO_CLOUD_REACH_M||46000);
const originalFetch=globalThis.fetch;globalThis.fetch=async(url)=>{const b=fs.readFileSync('public'+url);return{ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};};
await Promise.all([loadCinemaCloudVolume(),loadPhotoWeather()]);globalThis.fetch=originalFetch;
const out={};for(const s of fs.readdirSync(dir).sort()){
 if(!fs.existsSync(dir+'/'+s+'/manifest.json')||!fs.existsSync(dir+'/'+s+'/track.json'))continue;
 const m=JSON.parse(fs.readFileSync(dir+'/'+s+'/manifest.json')).first,track=JSON.parse(fs.readFileSync(dir+'/'+s+'/track.json')),g=track[0],A=g.cameraMatrixWorld,P=g.projection;
 if(!A||!P)continue;
 const layer=m.clouds,k=layer.scale,[az,sy]=g.sun,sz=Math.sqrt(1-sy*sy),K={x:-Math.sin(az)*sz,y:sy,z:Math.cos(az)*sz};
 const bins={clear:0,thin:0,partial:0,thick:0},first=[],rows=[],below=[];
 for(let y=0;y<20;y++){let row='';for(let x=0;x<36;x++){
   const a=(2*(x+.5)/36-1)/P[0],b=(1-2*(y+.5)/20)/P[5],v=[A[0]*a+A[4]*b-A[8],A[1]*a+A[5]*b-A[9],A[2]*a+A[6]*b-A[10]],n=Math.hypot(v[0]/k,v[1],v[2]/k);let tau=0,sub=0,entry=null;
   for(let t=30;t<reachM&&tau<8;t+=90){const px=g.camera[0]+v[0]/n*t,pz=g.camera[2]+v[2]/n*t,py=g.camera[1]+v[1]/n*t+(px*px+pz*pz)/(2*6371000*k*k);if(py<0)break;
     const d=photoCloudDensity(px+g.cloudPhase[0],py,pz+g.cloudPhase[2],layer,noise,true);
     tau+=d*90*.0027;if(entry===null&&tau>.12)entry=t;if(py<layer.base-100)sub+=d*90*.0027;
   }if(entry!==null)first.push(entry);if(sub>.10)below.push(sub);
   const bin=tau<.05?'clear':tau<.30?'thin':tau<1.65?'partial':'thick';bins[bin]++;row+=({clear:' ',thin:'.',partial:'o',thick:'#'})[bin];
 }rows.push(row);}
 const p=g.position;const direct=photoDirectT(p[0]-(g.cloudDrift?.[0]||0),p[1],p[2]-(g.cloudDrift?.[1]||0),layer,k,K,noise,true);first.sort((a,b)=>a-b);
 out[s]={reachM,bins,subBaseRays:below.length,entryP10m:first[Math.floor(first.length*.1)],entryP75m:first[Math.floor(first.length*.75)],directAircraft:direct,rows};
}console.log(JSON.stringify(out,null,2));
