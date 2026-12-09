// Independent, exact RGB comparisons of ungraded native production shutters.
// node docs/reviews/photo-fidelity/off-qa.cjs [checkout|final]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),sharp=require('sharp');
const mode=process.argv[2]||'final',root=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||'.graphics-review/photo-fidelity');
assert.ok(['checkout','final'].includes(mode));const out=path.join(root,'checks'),short=x=>Math.round(x*10000)/10000;
const rects={daylight:{water:[1010,647,202,86],shore:[255,501,118,25],distantTowers:[936,374,86,48]},broken:{crown:[449,82,156,80],recess:[482,271,157,65],terrace:[375,145,360,220],shadowedCity:[725,682,191,106]},
 sunset:{wing:[766,519,14,4],shadedPaint:[859,563,30,8],reflection:[729,846,144,45],outerCity:[175,549,90,20]},airliner:{litWall:[780,671,93,88],shadedFace:[909,669,46,82],wingPaint:[665,530,65,12],fuselageShade:[944,524,110,14],engine:[714,610,58,29]}};
const selections=mode==='checkout'?[['previous','checkout-control','daylight,broken,sunset']]:[
 ['original','off-final','daylight,broken,sunset'],['previous','previous-final','daylight,broken,sunset'],['checkout-control','previous-final','daylight,broken,sunset']];
const data={method:'Absolute RGB8 differences at the same original stock camera shutter. The entire 1600 x 900 frame plus fixed image regions are included. The original A/A is a reference for cross-boot variability in this venue. Values alone cannot attribute a threshold exceedance to renderer changes. The separate camera and shader receipts establish what actually ran.',mode,rows:{}};
const image=async(arm,scene)=>{const d=path.join(root,arm,scene),m=JSON.parse(fs.readFileSync(path.join(d,'manifest.json')));assert.ok(m.complete);const {data,info}=await sharp(path.join(d,'still.png')).removeAlpha().raw().toBuffer({resolveWithObject:true});assert.deepEqual([info.width,info.height,info.channels],[1600,900,3]);return {data,m};};
function metric(a,b,rect){const [x,y,w,h]=rect,n=w*h*3,dist=new Uint32Array(256);let d=0,s=0;
 for(let j=y;j<y+h;j++)for(let i=(1600*j+x)*3,stop=i+w*3;i<stop;i++){const v=b[i]-a[i],u=Math.abs(v);d+=u;s+=v;dist[u]++;}
 let k=0,j=0;for(;j<256;j++){k+=dist[j];if(k>=n*.95)break;}return {samples:n,meanAbsoluteRGB255:short(d/n),meanSignedRGB255:short(s/n),p95AbsoluteRGB255:j,identicalSamples:dist[0]};}
async function main(){for(const [first,last,ids] of selections){const pair=first+'-vs-'+last;data.rows[pair]={};
 for(const scene of ids.split(',')){const aa=await image('original',scene),bb=await image('original-repeat',scene),a=first==='original'?aa:await image(first,scene),b=await image(last,scene);
 const proof=path.join(root,'compare',pair,'alignment.json'),p=JSON.parse(fs.readFileSync(proof))[scene];assert.ok(p.matched);
 const result=data.rows[pair][scene]={builds:[a.m.build,b.m.build],shutterSHA256:[a.m.stillSha256,b.m.stillSha256],flags:[a.m.first.flagOverrides,b.m.first.flagOverrides],trackMatched:p.matched,meters:p.maxima.cameraWorldM,angle:p.maxima.cameraAngleDeg,visibleModels:[a.m.first.visibleTileModels.length,b.m.first.visibleTileModels.length],statistics:{}};
 for(const [name,rect] of Object.entries({whole:[0,0,1600,900],...rects[scene]})){const originalRepeat=metric(aa.data,bb.data,rect),measured=metric(a.data,b.data,rect);result.statistics[name]={rect,originalRepeat,measured};}
 console.log(pair+' '+scene+' mean absolute difference '+result.statistics.whole.measured.meanAbsoluteRGB255+' of 255, historical A/A '+result.statistics.whole.originalRepeat.meanAbsoluteRGB255);
 }}fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,mode==='checkout'?'checkout-control.json':'flags-off-regression.json'),JSON.stringify(data,null,2)+'\n');}
main().catch(e=>{console.error(e);process.exitCode=1;});
