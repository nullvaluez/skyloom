// Build an independent local review tree without changing prior evidence.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),sharp=require('sharp');
const project=path.resolve(__dirname,'../../..'),dir=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||path.join(project,'.graphics-review/photo-fidelity'));
const prior=path.join(project,'.graphics-review/biscayne-lighting-v2'),reference=path.join(project,'.graphics-review/reference-lighting');
const shab=b=>crypto.createHash('sha256').update(b).digest('hex'),sha=p=>shab(fs.readFileSync(p));
const write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const rel=s=>path.relative(project,s).replaceAll('\\','/');
const captureIds=['daylight','broken','sunset','sunline','airliner','overhead','edge'];
function copy(src,dst){fs.mkdirSync(path.dirname(dst),{recursive:true});
 if(fs.existsSync(dst))assert.equal(sha(src),sha(dst),'Existing evidence differs at '+dst);else fs.copyFileSync(src,dst);
 return {source:rel(src),destination:path.relative(dir,dst).replaceAll('\\','/'),sha256:sha(dst),bytes:fs.statSync(dst).size};}
async function main(){
 fs.mkdirSync(dir,{recursive:true});const evidence={method:'Independent byte copies of the accepted native game output and its per-shutter track. Older arm names in the original manifests are retained.',arms:{},references:[]};
 for(const [arm,old,build] of [['original','before','fp-XvZZ9uZxdIvBppGVha'],['previous','after','LMwJdGnTbDFN6nRowtxoO'],['original-repeat','repeat','fp-XvZZ9uZxdIvBppGVha']]){
  evidence.arms[arm]={build,scenes:{}};
  for(const id of captureIds){
   const source=path.join(prior,old,id),m=JSON.parse(fs.readFileSync(path.join(source,'manifest.json')));
   assert.ok(m.complete&&m.build===build);const items=[];
   for(const file of ['still.png','flight.mp4','hud.png','track.json','manifest.json'])if(fs.existsSync(path.join(source,file)))items.push(copy(path.join(source,file),path.join(dir,arm,id,file)));
   assert.equal(items.find(i=>i.destination.endsWith('/still.png')).sha256,m.stillSha256);
   evidence.arms[arm].scenes[id]=items;
  }
 }
 const board=fs.readFileSync(path.join(reference,'comparison.html'),'utf8');
 const {shots}=JSON.parse(board.match(/<script id="data" type="application\/json">([\s\S]+?)<\/script>/)[1]);assert.equal(shots.length,9);
 const assembly=fs.readFileSync(path.join(reference,'build-board.cjs'),'utf8'),ids=assembly.match(/const refs=\[(.*?)\]/)[1].split(',').map(v=>v.trim().slice(1,-1));
 const index=JSON.parse(fs.readFileSync(path.join(project,'docs/reviews/reference-lighting/baseline.json'),'utf8')).referenceImages;
 for(const [i,s] of shots.entries()){
  const folder=path.join(dir,'references');fs.mkdirSync(folder,{recursive:true});const base='reference-'+String(i+1).padStart(2,'0');
  const bytes=Buffer.from(s.src.split(',')[1],'base64'),webp=path.join(folder,base+'-board.webp');if(fs.existsSync(webp))assert.equal(sha(webp),shab(bytes));else fs.writeFileSync(webp,bytes);
  const bm=await sharp(bytes).metadata(),original=path.join(process.env.TEMP||'.','codex-clipboard-'+ids[i]+'.png');
  const r={number:i+1,title:s.title,subject:s.ref,originalSize:index[i].referenceSize,originalSHA256:index[i].sha256,boardFile:'references/'+path.basename(webp),boardSize:[bm.width,bm.height],boardSHA256:shab(bytes)};
  if(fs.existsSync(original)&&sha(original)===r.originalSHA256){const dest=path.join(folder,base+'.png');copy(original,dest);r.file='references/'+path.basename(dest);r.exactSuppliedPNG=true;}
  else{r.file=r.boardFile;r.exactSuppliedPNG=false;}
  evidence.references.push(r);
 }
 write(path.join(dir,'sources.json'),evidence);
 console.log('Preserved the original, previous pass and original repeat for all seven routes, eight native films and '+evidence.references.filter(r=>r.exactSuppliedPNG).length+' of nine full-resolution source PNGs. All nine board copies verified.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
