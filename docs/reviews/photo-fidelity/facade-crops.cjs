// Identical native rectangles from the actual airliner shutter.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),sharp=require('sharp'),assert=require('node:assert/strict');
const [a='trial-b',b='candidate']=process.argv.slice(2),root=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||'.graphics-review/photo-fidelity');assert.ok([a,b].every(v=>/^[\w-]+$/.test(v)));
const dir=path.join(root,'compare',a+'-vs-'+b);fs.mkdirSync(dir,{recursive:true});const rects=[{left:990,top:230,width:290,height:225},{left:1370,top:260,width:170,height:125}],names=['Close tower','Distant stack'];
const line=(w,h,s)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="6" y="${h-7}" font-family="Segoe UI,Arial,sans-serif" font-size="15" fill="#20343a">${s}</text></svg>`);
async function main(){
 const width=290,height=30,size=2*width,rows=30+rects.reduce((p,r)=>p+r.height+height,0),o=[{input:line(width,height,a),left:0,top:0},{input:line(width,height,b),left:width,top:0}],meta={arms:[a,b],scene:'airliner',rectangles:rects,source:[],scale:1};
 for(const [j,arm] of [a,b].entries()){const file=path.join(root,arm,'airliner','still.png'),src=fs.readFileSync(file),m=await sharp(src).metadata();assert.equal(m.width,1600);assert.equal(m.height,900);meta.source.push({file:path.relative(root,file).replaceAll('\\','/'),sha256:crypto.createHash('sha256').update(src).digest('hex')});let y=30;
  for(const [k,r] of rects.entries()){if(!j)o.push({input:line(size,height,names[k]+' at 1:1 / x '+r.left+' y '+r.top+' / '+r.width+' x '+r.height),left:0,top:y});
   o.push({input:await sharp(src).extract(r).png().toBuffer(),left:j*width,top:y+height});y+=height+r.height;}
 }
 await sharp({create:{width:size,height:rows,channels:3,background:'#eeede7'}}).composite(o).png().toFile(path.join(dir,'native-facades.png'));
 fs.writeFileSync(path.join(dir,'native-facades.json'),JSON.stringify(meta,null,2)+'\n');
}main().catch(e=>{console.error(e);process.exitCode=1;});
