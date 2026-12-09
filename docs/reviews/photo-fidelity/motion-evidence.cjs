// Full-frame temporal strips for visual inspection of the actual encoded flight.
// No alignment or color adjustments. Native source hashes and frame numbers retained.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),sharp=require('sharp');
const {execFileSync}=require('node:child_process'),root=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||'.graphics-review/photo-fidelity');
const [candidate='candidate',selection='daylight,broken,sunset,sunline']=process.argv.slice(2);assert.match(candidate,/^[\w-]+$/);
const label=(s,w,h,f=16)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="8" y="${h-8}" font-family="Segoe UI,Arial,sans-serif" font-size="${f}" fill="#203138">${s}</text></svg>`);
async function main(){
 const folder=path.join(root,'compare','motion-'+candidate);fs.mkdirSync(folder,{recursive:true});
 const frames=[0,90,180,270,359],rows=['original','previous',candidate],w=320,h=180,margin=28;
 const out={shutters:frames,arms:rows,source:'Decoded native 1600 x 900 H.264 flights. Each full shutter is uniformly scaled to fit the strips. Look to the individual native videos for edge detail.',flights:{}};
 for(const id of selection.split(',')){assert.match(id,/^[a-z-]+$/);const overlays=[],entry={};for(const [i,arm] of rows.entries()){
   const f=path.join(root,arm,id,'flight.mp4'),args=['-hide_banner','-v','error','-threads','2','-i',f,'-vf',`select='${frames.map(n=>'eq(n,'+n+')').join('+')}',scale=${w}:${h}:flags=lanczos`,'-fps_mode','passthrough','-f','rawvideo','-pix_fmt','rgb24','pipe:1'];
   const raw=execFileSync('ffmpeg',args,{maxBuffer:6*1024*1024,windowsHide:true});assert.equal(raw.length,frames.length*w*h*3);
   entry[arm]={file:path.relative(root,f).replaceAll('\\','/'),sha256:crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'),decodedStills:frames.length};
   const top=margin+i*(h+margin);overlays.push({input:label(arm==='original'?'Original':arm==='previous'?'Previous Biscayne pass':'Photographic pass',w*frames.length,margin),left:0,top});
   for(let j=0;j<frames.length;j++){const img=await sharp(raw.subarray(j*w*h*3,(j+1)*w*h*3),{raw:{width:w,height:h,channels:3}}).png().toBuffer();overlays.push({input:img,left:j*w,top:top+margin});}
  }
  frames.forEach((n,j)=>overlays.push({input:label((n/30).toFixed(2)+' s',w,margin),left:j*w,top:0}));
  await sharp({create:{width:w*frames.length,height:margin+rows.length*(h+margin),channels:3,background:'#eeede7'}}).composite(overlays).png().toFile(path.join(folder,id+'.png'));
  out.flights[id]=entry;fs.writeFileSync(path.join(folder,'sources.json'),JSON.stringify(out,null,2)+'\n');
 }
}main().catch(e=>{console.error(e);process.exitCode=1;});
