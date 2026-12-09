// Native 1:1 PNG pixel crops. The diagnostics compare the same renderer
// shutter, and the review compares the same stock pose across actual builds.
// node .../cloud-crops.cjs sampling sampling-b | comparison candidate [trial-b]
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),sharp=require('sharp');
const [mode,arm,trial='trial-b',ids='sunset,broken,broken-terrace,edge']=process.argv.slice(2),root=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||'.graphics-review/photo-fidelity');
assert.ok(['sampling','comparison'].includes(mode));for(const s of [arm,trial])assert.match(s,/^[\w-]+$/);
const rects={sunset:{left:1192,top:166,width:360,height:208},broken:{left:255,top:32,width:360,height:208},'broken-terrace':{left:375,top:145,width:360,height:220},edge:{left:530,top:345,width:360,height:208}};
const folder=path.join(root,'compare',mode+'-'+arm+'-native-clouds');fs.mkdirSync(folder,{recursive:true});
const names=mode==='sampling'?['normal','steps-96','range-22km','steps-96-range-22km']:['original','previous',trial,arm],titles=mode==='sampling'?['Stock 72 steps','96 steps','72 steps, 22 km range','96 steps, 22 km range']:['Original','Previous Biscayne pass',trial==='trial-b'?'Trial B':trial,arm==='candidate'?'Photographic pass':arm==='trial-c'?'Trial C / production':arm==='diagnostic-compiled-cloud'?'Compiled C / cloud flag only':arm+' diagnostic'];
const svg=(w,h,txt,size=16)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="7" y="${h-8}" fill="#243439" font-family="Segoe UI,Arial,sans-serif" font-size="${size}">${txt}</text></svg>`),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
 const f=path.join(folder,'crops.json'),data=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{mode,arm,method:'RGB samples are copied from the native ungraded PNG at the identical integer coordinates in all columns. No resizing, contrast, denoising, sharpening or edge enhancement. Labels occupy new, separate margins.',rows:{}};
 for(const scene of ids.split(',')){const r=rects[scene],inputScene=scene==='broken-terrace'?'broken':scene;assert.ok(r);const W=r.width*2,H=(r.height+32)*2+32,o=[{input:svg(W,32,scene+' at native 1:1 | x '+r.left+'  y '+r.top+' | '+r.width+' x '+r.height,16),left:0,top:0}],rows=[];const orig=[];
  for(const [i,id] of names.entries()){const file=mode==='sampling'?path.join(root,arm,inputScene,'sampling',id+'.png'):path.join(root,id,inputScene,'still.png'),b=fs.readFileSync(file),m=await sharp(b).metadata();assert.equal(m.width,1600);assert.equal(m.height,900);
   const crop=await sharp(b).extract(r).png().toBuffer(),dest=scene+'-'+id+'.png';fs.writeFileSync(path.join(folder,dest),crop);const y=32+Math.floor(i/2)*(32+r.height),x=(i%2)*r.width;o.push({input:svg(r.width,32,titles[i]),left:x,top:y},{input:crop,left:x,top:y+32});const rgb=await sharp(crop).removeAlpha().raw().toBuffer();orig.push(rgb);
   rows.push({name:titles[i],source:path.relative(root,file).replaceAll('\\','/'),nativeSHA256:sha(b),crop:dest,sha256:sha(crop)});
  }
  rows.forEach((v,i)=>{let abs=0,n=0;for(let j=0;j<orig[0].length;j++){abs+=Math.abs(orig[i][j]-orig[0][j]);n++;}v.meanAbsRGBversusFirst=abs/n;});
  await sharp({create:{width:W,height:H,channels:3,background:'#eeede8'}}).composite(o).png().toFile(path.join(folder,scene+'.png'));data.rows[scene]={rectangle:r,inputs:rows};fs.writeFileSync(f,JSON.stringify(data,null,2)+'\n');
 }
}main().catch(e=>{console.error(e);process.exitCode=1;});
