// node docs/reviews/photo-fidelity/pair.cjs [before arm] [after arm] [comma-separated scene IDs]
// The raw clips must already exist. No optical flow, time warping, cropping, or grading.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict'),sharp=require('sharp');
const root=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||'.graphics-review/photo-fidelity');
const [before='original',after='candidate',selected='daylight,broken,sunset,sunline,airliner,overhead,edge']=process.argv.slice(2);
assert.ok([before,after].every(n=>/^[\w-]+$/.test(n)));
const out=path.join(root,'compare',before+'-vs-'+after);
const label=arm=>({original:'Original',previous:'Previous Biscayne pass',candidate:'Photographic candidate','checkpoint-motion':'Photographic candidate','diagnostic-compiled-cloud':'Compiled C | PHOTO_CLOUDS + previous flags','off-final':'All six flags off'}[arm]||arm);
fs.mkdirSync(out,{recursive:true});
const load=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const write=(p,o)=>fs.writeFileSync(p,JSON.stringify(o,null,2)+'\n');
const isSame=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const d3=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
function quatDegrees(a,b){
  const c=Math.abs(a.reduce((sum,v,i)=>sum+v*b[i],0)/(Math.hypot(...a)*Math.hypot(...b)));
  return 2*Math.acos(Math.min(1,c))*180/Math.PI;
}
function solarVector([az,sinEl]){
  const c=Math.sqrt(Math.max(0,1-sinEl*sinEl));return [-Math.sin(az)*c,sinEl,Math.cos(az)*c];
}
const skyAngle=(a,b)=>2*Math.asin(Math.min(1,d3(solarVector(a),solarVector(b))/2))*180/Math.PI;
const cameraWorld=t=>t.camera.map((v,i)=>v+t.origin[i]);
function worldMetres(a,b,lat){const k=Math.cos(lat*Math.PI/180);return Math.hypot((a[0]-b[0])*k,a[1]-b[1],(a[2]-b[2])*k);}
function coverage(a,b){const aa=new Set(a),bb=new Set(b),inter=[...aa].filter(x=>bb.has(x)).length;
  return {counts:[aa.size,bb.size],common:inter,jaccard:inter/(aa.size+bb.size-inter),onlyBefore:[...aa].filter(x=>!bb.has(x)),onlyAfter:[...bb].filter(x=>!aa.has(x))};}
// Separate an LOD replacement from a different geographical footprint. For
// each visible terrain model, subtract the union of the other arm's parent
// or child tiles. Mean weights models equally, so a nearby high-detail tile
// cannot be hidden in the tiny projected area of a distant low-detail tile.
function geoCover(input,other){
 const parsed=other.map(s=>s.split('/').map(Number)),examples=[];let sum=0,missing=0,partial=0,full=0;
 for(const id of input){
   const [z,x,y]=id.split('/').map(Number);
   const contains=(p,k,ix,iy)=>p[0]<=k&&Math.floor(ix/2**(k-p[0]))===p[1]&&Math.floor(iy/2**(k-p[0]))===p[2];
   let area=0;
   if(parsed.some(p=>contains(p,z,x,y)))area=1;
   else{
     const local=parsed.filter(([k,ix,iy])=>k>z&&contains([z,x,y],k,ix,iy)).sort((a,b)=>a[0]-b[0]),roots=[];
     for(const t of local)if(!roots.some(p=>contains(p,...t))){roots.push(t);area+=4**(z-t[0]);}
   }
   area=Math.min(1,area);sum+=area;
   if(area===1)full++;else{if(area===0)missing++;else partial++;examples.push({tile:id,covered:area});}
 }
 return {models:input.length,fullyCovered:full,partial,uncovered:missing,meanCoveredFraction:sum/Math.max(1,input.length),uncoveredModels:examples};
}
function probe(file){
  return JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries',
    'stream=codec_name,width,height,pix_fmt,avg_frame_rate,nb_frames,duration,color_space,color_range:frame=best_effort_timestamp_time',
    '-of','json',file],{encoding:'utf8',windowsHide:true}));
}
async function compareFirstPixels(file,rawDirs){
  const pixels=execFileSync('ffmpeg',['-v','error','-i',file,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'],
    {maxBuffer:8*1024*1024,windowsHide:true});
  assert.equal(pixels.length,1920*580*3);
  return Promise.all(rawDirs.map(async(dir,side)=>{
    const native=await sharp(path.join(dir,'still.png')).removeAlpha().resize(960,540,{kernel:'lanczos3'}).raw().toBuffer();
    let sum=0,absolute=0;
    for(let y=0;y<540;y++){
      const dst=(1920*(y+40)+960*side)*3,src=y*960*3;
      for(let i=0;i<960*3;i++){const d=pixels[dst+i]-native[src+i];sum+=d;absolute+=Math.abs(d);}
    }
    return {meanSigned:sum/native.length,meanAbsolute:absolute/native.length};
  }));
}
async function header(){
  const file=path.join(out,'labels.png');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="40"><rect width="1920" height="40" fill="#141a21"/><path d="M960 8v24" stroke="#586169"/><g font-family="Segoe UI,Arial,sans-serif" font-size="19" font-weight="600" fill="#fff"><text x="16" y="27">'+label(before)+'</text><text x="976" y="27">'+label(after)+'</text></g></svg>';
  await sharp(Buffer.from(svg)).png().toFile(file);return file;
}
async function edgePoster(dirs,h){
 const inputs=dirs.map(dir=>path.join(dir,'still.png'));
 const full=await Promise.all(inputs.map(img=>sharp(img).resize(960,540).png().toBuffer()));
 // Same sample rectangle in each native 1600 x 900 draw. The crop is displayed 1:1.
 const region={left:320,top:348,width:960,height:270};
 const crops=await Promise.all(inputs.map(img=>sharp(img).extract(region).png().toBuffer()));
 const caption=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="38"><rect width="1920" height="38" fill="#141a21"/><text x="16" y="26" font-family="Segoe UI,Arial,sans-serif" font-size="18" fill="#fff">Wing and glazing at native resolution</text></svg>');
 await sharp({create:{width:1920,height:888,channels:3,background:'#141a21'}}).composite([
   {input:h,left:0,top:0},{input:full[0],left:0,top:40},{input:full[1],left:960,top:40},
   {input:caption,left:0,top:580},{input:crops[0],left:0,top:618},{input:crops[1],left:960,top:618}
 ]).png().toFile(path.join(out,'wing-edge.png'));
 return {path:'wing-edge.png',nativeCrop:region};
}
async function main(){
 const h=await header(),reportFile=path.join(out,'alignment.json'),report=fs.existsSync(reportFile)?load(reportFile):{};
 for(const id of selected.split(',')){
  assert.match(id,/^[a-z0-9-]+$/);
  const aDir=path.join(root,before,id),bDir=path.join(root,after,id),a=load(path.join(aDir,'manifest.json')),b=load(path.join(bDir,'manifest.json'));
  assert.ok(a.complete&&b.complete);
  const trace=(dir,m)=>{const p=path.join(dir,'track.json');return fs.existsSync(p)?load(p):m.shutter?.track?[m.shutter.track]:(()=>{throw Error('No measured shutter track in '+dir);})();};
  // Single-boot artwork studies record one observed shutter inside their
  // native manifest and have no later frame. This fallback never invents
  // a pose or substitutes a track from the other arm.
  a.last??=a.first;b.last??=b.first;
  const ta=trace(aDir,a),tb=trace(bDir,b);
  const stat={scene:id,arms:[before,after],builds:[a.build,b.build],frames:[ta.length,tb.length],settingsSame:{},tolerance:{cameraPositionMetres:.01,quaternionDegrees:.02,fovDegrees:.02,solarAngleDegrees:.035,driftMetres:.03,cloudPhaseWorldUnits:.04,windMps:.001,waveSeconds:1e-6},
   maxima:{},inputDisagreements:0,sharpFrames:[0,0],sharpStatusDisagreements:0,loadingFrames:[0,0],minResidentChunks:[[Infinity,Infinity],[Infinity,Infinity]]};
  const checkpoint=(['checkpoint-motion','diagnostic-compiled-cloud'].includes(after)&&id==='broken'&&ta.length===360&&tb.length===90);
  if(checkpoint){ta.length=tb.length;stat.partial=true;stat.acceptedInterval='The first 90 shutters of the 360-frame source and all 90 of the compiled candidate. There is no time stretching.';}
  else if(ta.length!==tb.length){assert.ok(tb.length===1||ta.length===1);ta.length=1;tb.length=1;stat.partial=true;}
  const q=stat.maxima;const max=(k,v)=>{q[k]=Math.max(q[k]||0,v);};
  for(const k of ['gpu','buffer','quality','preset','governor','map','visuals','aircraft','livery','cameraMode','seated','chaseFraming','traffic']){
    stat.settingsSame[k]=isSame(a.first[k],b.first[k]);
  }
  if(a.first.cameraMode==='photo')stat.settingsSame.activeStockPhoto=isSame(a.first.photo,b.first.photo);
  else stat.inactivePhotoRig={values:[a.first.photo,b.first.photo],note:'The dormant Photo rig is not a chase-camera input. Actual rendered position, rotation and FOV are tested at every shutter.'};
  stat.settingsSame.weather=isSame(a.first.weather,b.first.weather);
  const recipe=x=>Object.fromEntries(['id','aircraft','utc','wx','lat','lon','altM','headingDeg','orbit','turn','leadTurn','movie','openWater'].map(k=>[k,x[k]]));
  stat.settingsSame.requested=isSame(recipe(a.scene),recipe(b.scene));
  for(let i=0;i<ta.length;i++){
    const x=ta[i],y=tb[i];
    assert.ok(x.i===y.i&&x.i===i&&x.t===y.t);
    if(!isSame(x.cmd,y.cmd))stat.inputDisagreements++;
    max('worldPositionM',worldMetres(x.position,y.position,x.geo[1]));max('cameraWorldM',worldMetres(cameraWorld(x),cameraWorld(y),x.geo[1]));
    max('cameraAngleDeg',quatDegrees(x.quaternion,y.quaternion));max('fovDeg',Math.abs(x.fov-y.fov));max('solarAngleDeg',skyAngle(x.sun,y.sun));
    max('windMps',d3(x.wind,y.wind));max('waveSeconds',Math.abs(x.waveTime-y.waveTime));max('visualWaterSeconds',Math.abs(x.waterTime-y.waterTime));
    max('cloudDriftM',d3(x.cloudDrift,y.cloudDrift));max('cloudPhaseWorldUnits',d3(x.cloudPhase,y.cloudPhase));max('headingDeg',Math.abs(x.h-y.h)*180/Math.PI);
    max('pitchDeg',Math.abs(x.p-y.p)*180/Math.PI);max('bankDeg',Math.abs(x.b-y.b)*180/Math.PI);max('speedMps',Math.abs(x.speed-y.speed));
    if(x.sharp!==y.sharp)stat.sharpStatusDisagreements++;
    [x,y].forEach((t,j)=>{if(t.sharp)stat.sharpFrames[j]++;if(t.loading)stat.loadingFrames[j]++;
      stat.minResidentChunks[j][0]=Math.min(stat.minResidentChunks[j][0],t.near);stat.minResidentChunks[j][1]=Math.min(stat.minResidentChunks[j][1],t.far);
      assert.deepEqual(t.buffer,[1600,900]);});
  }
  stat.terrain=Object.fromEntries((stat.partial?['first']:['first','last']).map(k=>[k,{
    resident:coverage(a[k].resident,b[k].resident),visible:coverage(a[k].visibleTileModels,b[k].visibleTileModels),
    visibleGeographicCoverage:{beforeInAfter:geoCover(a[k].visibleTileModels,b[k].visibleTileModels),afterInBefore:geoCover(b[k].visibleTileModels,a[k].visibleTileModels)},
    surface:[a[k].surface,b[k].surface],content:[a[k].settledStreamers,b[k].settledStreamers],
    baselineProviders:a.failedProviders,candidateProviders:b.failedProviders
  }]));
  stat.flagEvidence={before:a.first.flagOverrides,after:b.first.flagOverrides,photo:b.first.photographic,activeMarch:b.first.activeMarch,
   cloudCompositorAtFirst:b.first.cloudExecution,cloudCompositorAtLast:b.last.cloudExecution,
   afterCompiled:[...new Set([...b.first.compiledTags,...b.first.compiledBaySymbols,...b.last.compiledTags,...b.last.compiledBaySymbols])]};
  const sunTrace=tb.map(t=>t.aircraftSunTransmission).filter(v=>Number.isFinite(v)&&v>=0);
  if(sunTrace.length)stat.aircraftSunTransmission={samples:sunTrace.length,
    first:sunTrace[0],last:sunTrace.at(-1),min:Math.min(...sunTrace),max:Math.max(...sunTrace),
    firstAtOrAbove99Pct:tb.find(t=>Number.isFinite(t.aircraftSunTransmission)&&t.aircraftSunTransmission>=.99)?.i??null,
    method:'The game reports the fraction of direct sun transmitted at the moving aircraft. This is separate from measured display luminance.'};
  stat.matched=Object.values(stat.settingsSame).every(Boolean)&&!stat.inputDisagreements&&Math.max(...stat.loadingFrames)===0&&q.worldPositionM<=.01&&q.cameraWorldM<=.01&&q.cameraAngleDeg<=.02&&q.fovDeg<=.02&&q.solarAngleDeg<=.035&&q.cloudDriftM<=.03&&q.cloudPhaseWorldUnits<=.04&&q.headingDeg<=.001&&q.bankDeg<=.001&&q.pitchDeg<=.001&&q.speedMps<=.001&&q.windMps<=.001&&q.waveSeconds<=1e-6&&q.visualWaterSeconds<=1e-6;
  report[id]=stat;write(reportFile,report);
  assert.ok(stat.matched,'Mismatch in '+id+': '+JSON.stringify({settings:stat.settingsSame,maxima:q}));
  if(id==='edge')stat.poster=await edgePoster([aDir,bDir],h);
  if(ta.length>1){
   const files=[aDir,bDir].map(dir=>path.join(dir,'flight.mp4')),pp=files.map(probe);
   const pts=p=>p.frames.map(x=>+x.best_effort_timestamp_time);
   const ts=pp.map(p=>checkpoint?pts(p).slice(0,90):pts(p));
   stat.decoded={raw:pp.map(p=>p.streams[0]),maxRawPTSDifferenceS:Math.max(...ts[0].map((v,i)=>Math.abs(v-ts[1][i]))),
     offsetMovieToFirstPoseS:ts[0][0],endPTS:ts[0].at(-1)};
   assert.deepEqual(ts[0],ts[1]);assert.equal(ts[0].length,ta.length);
   const dest=path.join(out,id+'.mp4');
   // Re-range the full-range MJPEG-derived input on normal H.264 limited-range output.
   // This preserves light levels in standards-compliant players. Labels sit above both frames.
   const scale='scale=960:540:flags=lanczos:in_range=full:out_range=tv:out_color_matrix=bt601,format=yuv420p,setsar=1';
   execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y','-i',files[0],'-i',files[1],'-i',h,
     '-filter_complex','[0:v]'+scale+'[l];[1:v]'+scale+'[r];[l][r]hstack=inputs=2,pad=iw:ih+40:0:40[base];[base][2:v]overlay=0:0[final]',
     '-map','[final]','-an',...(checkpoint?['-frames:v','90']:[]),'-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-colorspace','bt470bg','-color_range','tv','-movflags','+faststart',dest],{windowsHide:true});
   const p=probe(dest);assert.deepEqual(pts(p),ts[0]);assert.equal(+p.streams[0].duration,ta.length/30);
   assert.deepEqual([p.streams[0].width,p.streams[0].height],[1920,580]);
   stat.decoded.compare=p.streams[0];stat.compareSha256=crypto.createHash('sha256').update(fs.readFileSync(dest)).digest('hex');
   stat.decoded.firstFramePanelVsNativeRGB255=await compareFirstPixels(dest,[aDir,bDir]);
   // A range mismatch can substantially brighten blacks or suppress highlights in a review encode.
   // Measure the actual delivered pixels against the native still in addition to checking its tags.
   assert.ok(stat.decoded.firstFramePanelVsNativeRGB255.every(p=>Math.abs(p.meanSigned)<4&&p.meanAbsolute<7),'Review encode levels do not match the native still');
  }
  write(reportFile,report);console.log(id+' aligned '+ta.length+' native frames. Camera '+q.cameraWorldM.toPrecision(3)+' m / '+q.cameraAngleDeg.toPrecision(3)+' degrees.');
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
