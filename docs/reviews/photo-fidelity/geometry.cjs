// Geographic and lighting-angle receipt for native shutters. Recomputes a
// common metric basis even for archive tracks predating the live light probe.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||'.graphics-review/photo-fidelity'),arms=(process.argv[2]||'original,previous,candidate').split(',');
const rad=Math.PI/180,round=v=>Math.round(v*10000)/10000,norm=a=>{const d=Math.hypot(...a);return a.map(v=>v/d);};
const data={arms,method:'Rotate native camera forward (0,0,-1) by the measured quaternion. Convert horizontal Web Mercator displacements to local metres using cos(latitude) while preserving vertical metres. Compare against the physical unit solar direction from the in-game azimuth/elevation. All heights are metres. DEM-derived AGL is recorded only when measured in that arm.',scenes:{}};
for(const a of arms){assert.match(a,/^[\w-]+$/);let d=path.join(root,a);if(!fs.existsSync(d))continue;
 for(const id of fs.readdirSync(d)){const folder=path.join(d,id),j=path.join(folder,'manifest.json'),t=path.join(folder,'track.json');if(!fs.existsSync(j)||!fs.existsSync(t))continue;
  const m=JSON.parse(fs.readFileSync(j)),rows=JSON.parse(fs.readFileSync(t));if(!m.complete)continue;
  function metric(r){const [x,y,z,w]=norm(r.quaternion),p=[-2*(x*z+y*w),-2*(y*z-x*w),-1+2*(x*x+y*y)],c=Math.cos(r.geo[1]*rad),v=norm([p[0]*c,p[1],p[2]*c]),[az,sy]=r.sun,ce=Math.sqrt(Math.max(0,1-sy*sy)),sol=[-Math.sin(az)*ce,sy,Math.cos(az)*ce],dot=v.reduce((s,k,i)=>s+k*sol[i],0);
   return {catalogMSL:m.scene.altM,lon:r.geo[0],lat:r.geo[1],MSL:round(r.geo[2]),viewToSunDegrees:round(Math.acos(Math.max(-1,Math.min(1,dot)))/rad),solarElevationDeg:round(Math.asin(sy)/rad),solarBearingDeg:round((360+Math.atan2(sol[0],-sol[2])/rad)%360),aircraftHeadingDeg:round((360+r.h/rad)%360),aircraftBankDeg:round(r.b/rad),fovDeg:round(r.fov),cameraForwardENU:[v[0],-v[2],v[1]].map(round),sunENU:[sol[0],-sol[2],sol[1]].map(round)};}
  const row={build:m.build,first:metric(rows[0]),last:metric(rows.at(-1)),frames:rows.length,windXZ:m.first.weather&&[m.first.weather.windX,m.first.weather.windZ],weather:m.first.weather?.state,shutterAGL:m.first.photographic?.actualAGLMetres??null,shutterGroundSample:m.first.photographic?.groundAtAircraft??null};
  (data.scenes[id]??={})[a]=row;
 }}
fs.writeFileSync(path.join(root,'geometry.json'),JSON.stringify(data,null,2)+'\n');
