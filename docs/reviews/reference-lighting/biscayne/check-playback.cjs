// Open the finished gallery locally. Test play, decoded frames and seeking in
// all comparison and individual movies. Decode matched frames for inspection.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process');
const {chromium}=require('playwright'),sharp=require('sharp');
const dir=path.resolve(process.argv[2]||process.env.FLY_BISCAYNE_REVIEW_DIR||'.graphics-review/biscayne-lighting');
const ids=['daylight','broken','sunset'];
if(fs.existsSync(path.join(dir,'compare','sunline.mp4')))ids.push('sunline');
async function contactSheet(id){
  const file=path.join(dir,'compare',id+'.mp4');
  const select="select='eq(n,0)+eq(n,90)+eq(n,180)+eq(n,270)+eq(n,345)',scale=1184:-2";
  const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','json',file])).streams[0];
  const width=1184,height=2*Math.round(width*meta.height/meta.width/2);
  const strip=execFileSync('ffmpeg',['-v','error','-nostdin','-i',file,'-vf',select,'-fps_mode','passthrough','-frames:v','5','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],{maxBuffer:30e6,windowsHide:true});
  assert.equal(strip.length,5*width*height*3);
  await sharp(strip,{raw:{width,height:5*height,channels:3}}).jpeg({quality:92})
    .toFile(path.join(dir,'inspection',id+'-flight-samples.jpg'));
}
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const files=[],errors=[];
  try {
    const p=await browser.newPage({viewport:{width:1420,height:900}});
    p.on('pageerror',e=>errors.push(String(e)));
    await p.goto(pathToFileURL(path.join(dir,'index.html')).href);
    const movies=await p.locator('video').evaluateAll(vs=>vs.map(v=>[(v.currentSrc||v.getAttribute('src')||v.querySelector('source')?.src).split('/').pop(),v.controls]));
    assert.equal(movies.length,ids.length);assert.ok(movies.every(x=>x[1]));
    for(const id of ids)for(const rel of ['compare/'+id+'.mp4','before/'+id+'/flight.mp4','after/'+id+'/flight.mp4']){
      const play=await p.evaluate(async rel=>{
        const v=document.createElement('video');v.muted=true;v.playsInline=true;
        v.style.cssText='position:fixed;top:0;left:0;width:75vw;z-index:9999';document.body.append(v);
        const next=ev=>Promise.race([new Promise((res,rej)=>{v.addEventListener(ev,res,{once:true});v.addEventListener('error',()=>rej(Error('Media error '+v.error?.code)),{once:true});}),new Promise((_,rej)=>setTimeout(()=>rej(Error('Timed out '+ev)),15000))]);
        try {
          const ready=next('loadeddata');v.src=rel;await ready;
          await v.play();
          const frame=()=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Decoded frame timed out')),10000);
            v.requestVideoFrameCallback((_,info)=>{clearTimeout(timer);resolve(info.mediaTime);});});
          const t0=await frame(),t1=await frame();
          v.pause(); const sought=next('seeked');v.currentTime=11.5;await sought;
          return {duration:v.duration,width:v.videoWidth,height:v.videoHeight,frameTimes:[t0,t1],
            seek:v.currentTime,readyState:v.readyState,decoded:v.getVideoPlaybackQuality().totalVideoFrames};
        }finally{v.pause();v.removeAttribute('src');v.load();v.remove();}
      },rel);
      assert.equal(play.duration,12);assert.ok(play.frameTimes[1]>play.frameTimes[0]&&play.decoded>0&&Math.abs(play.seek-11.5)<.05);
      if(rel.startsWith('compare'))assert.equal(play.width,1920);
      else assert.deepEqual([play.width,play.height],[1600,900]);
      files.push({file:rel,...play});
    }
    await p.setViewportSize({width:390,height:844});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    const r={method:'Actual local-file playback in Chrome plus FFmpeg decode at frames 0, 90, 180, 270 and 345. Frame stepping in the production capture is independent of this playback check and of the timed GPU runs.',browser:browser.version(),galleryVideoControls:movies,allPlayable:files.length===3*ids.length,playableFiles:files.length,phoneWidthLayoutFits:true,files,pageErrors:errors};
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(dir,'inspection','playback.json'),JSON.stringify(r,null,2)+'\n');
  }finally{await browser.close();}
  for(const id of ids)await contactSheet(id);
}
main().catch(e=>{console.error(e);process.exitCode=1;});
