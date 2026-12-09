// Contact sheets of native pixels decoded from the actual H.264 flight.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),sharp=require('sharp'),{execFileSync}=require('node:child_process');
const [arm='candidate',selection='broken,sunset']=process.argv.slice(2),root=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||'.graphics-review/photo-fidelity');assert.match(arm,/^[\w-]+$/);
const regions={broken:[375,145,360,220],sunset:[1192,166,360,208]};
const dir=path.join(root,'compare','motion-'+arm);fs.mkdirSync(dir,{recursive:true});
async function main(){
 for(const id of selection.split(',')){const [x,y,w,h]=regions[id],src=path.join(root,arm,id,'flight.mp4'),m=JSON.parse(fs.readFileSync(path.join(root,arm,id,'manifest.json'))),frames=m.frames===90?[0,15,30,45,60,89]:[0,30,90,180,270,359];assert.ok(m.complete&&[90,360].includes(m.frames));
  const sel=frames.map(n=>'eq(n,'+n+')').join('+'),raw=execFileSync('ffmpeg',['-v','error','-threads','2','-i',src,'-vf',`select='${sel}',crop=${w}:${h}:${x}:${y}`,'-fps_mode','passthrough','-f','rawvideo','-pix_fmt','rgb24','-'],{windowsHide:true,maxBuffer:12*1024*1024});
  assert.equal(raw.length,w*h*3*6);const o=[],header=30,cap=28,bg='#ecebe5',svg=(width,height,s)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><text x="7" y="${height-7}" font-size="15" font-family="Segoe UI,Arial,sans-serif" fill="#24343a">${s}</text></svg>`);
  o.push({input:svg(3*w,header,`${id} / ${arm} / consecutive flight sample study at native size / x ${x}, y ${y}, ${w} x ${h}`),left:0,top:0});
  for(const [i,n] of frames.entries()){const left=(i%3)*w,top=header+Math.floor(i/3)*(h+cap);o.push({input:svg(w,cap,'Frame '+n+' / '+(n/30).toFixed(2)+' s'),left,top},{input:await sharp(raw.subarray(i*w*h*3,(i+1)*w*h*3),{raw:{width:w,height:h,channels:3}}).png().toBuffer(),left,top:top+cap});}
  await sharp({create:{width:3*w,height:header+2*(h+cap),channels:3,background:bg}}).composite(o).png().toFile(path.join(dir,id+'-cloud-at-native-size.png'));
  fs.writeFileSync(path.join(dir,id+'-cloud-at-native-size.json'),JSON.stringify({arm,scene:id,source:path.relative(root,src).replaceAll('\\','/'),videoSHA256:m.videoSha256,frames,fps:30,rectangle:{x,y,w,h},scale:1,method:'Static full-resolution screen rectangle sampled from selected decoded native H.264 frames. The stock camera and clouds move through it. There is no resampling, optical stabilization or color change.'},null,2)+'\n');
 }
}main().catch(e=>{console.error(e);process.exitCode=1;});
