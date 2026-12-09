// Fresh, capture-free 5080 measurements at a real 2560 x 1440 drawing buffer.
// node docs/reviews/photo-fidelity/time-routes.cjs <origin> <build ID> [biscayne-broken,paris] [rounds]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const [origin,build,selection='biscayne-broken,paris',n='2']=process.argv.slice(2),rounds=Number(n);
assert.ok(origin&&build&&Number.isInteger(rounds)&&rounds>=1&&rounds<=4);
const repo=path.resolve(__dirname,'../../..'),root=path.resolve(process.env.FLY_PHOTO_REVIEW_DIR||path.join(repo,'.graphics-review/photo-fidelity'));
const dir=path.join(root,'timing');fs.mkdirSync(dir,{recursive:true});
const bay=['BAY_LIGHT','BAY_SURFACES','BAY_CLOUDS'],photo=['PHOTO_LIGHT','PHOTO_SURFACES','PHOTO_CLOUDS'],all=bay.concat(photo);
const arms={off:[],previous:bay,candidate:all},feed=path.join(dir,'paris-66-contact-replay.json');
const enabledArms=(process.env.FLY_PHOTO_TIMING_ARMS||'off,previous,candidate').split(',');assert.ok(enabledArms.length&&enabledArms.every(a=>a in arms));
if(!fs.existsSync(feed))fs.copyFileSync(path.join(repo,'.graphics-review/biscayne-lighting-v2/timing/paris-66-contact-replay.json'),feed);
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const feedSHA256=sha(feed);assert.equal(feedSHA256,'f352c2f2f1b3c743eb913e909926b19b6a0b53d0cede1807fa19ed643add02f2');
const sum=(a,key)=>a.reduce((s,x)=>s+x[key],0);
const median=x=>{const a=x.slice().sort((a,b)=>a-b),i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2;};
const report={origin,build,rounds,repeatOrder:[['off','previous','candidate'],['candidate','previous','off']],feedSHA256,arms,method:'Fresh Chrome/D3D11 boots of one production build. Fixed High with a 2560 x 1440 drawing buffer. The completed dry world-render intervals include CPU, GPU pacing and browser scheduling. There is no framebuffer readback, encoding, profiler or timer query in these runs. An independent GPU query run measures pass times.',routes:{}};
const filename=path.join(dir,'summary.json');
if(fs.existsSync(filename)){const prev=JSON.parse(fs.readFileSync(filename));assert.equal(prev.build,build);Object.assign(report.routes,prev.routes);}
for(const route of selection.split(',')){
 assert.ok(['paris','biscayne-broken'].includes(route));const trials=report.routes[route]={samples:[],medians:{}};
 for(let r=0;r<rounds;r++)for(const arm of report.repeatOrder[r%2].filter(a=>enabledArms.includes(a))){
  const name='photo-'+build.replace(/[^a-zA-Z0-9_-]/g,'')+'-'+route+'-'+(r+1)+'-'+arm,label=path.join(dir,name+'.json');
  const flags=all.map(f=>(arms[arm].includes(f)?'':'-')+f).join(','),env={...process.env,FLY_REVIEW_ROUTE:route,FLY_REVIEW_FLAGS:flags,FLY_CLEAN_TIMING:'1',FLY_RECORDED_TRAFFIC:route==='paris'?feed:'',FLY_WAIT_RENDERED_CLOUDS:'1',FLY_REVIEW_MOTION:'0',FLY_PLAYER_HOLD:'0',FLY_PLAYER_PROFILE:'0',FLY_REVIEW_HEADED:'0'};
  if(!fs.existsSync(label)){
   const fd=fs.openSync(path.join(dir,name+'.log'),'w');console.log(new Date().toISOString(),name);
   const res=spawnSync(process.execPath,['scripts/review-flight-throughput.cjs',origin,name,'high','timing','2560x1440'],{cwd:repo,env,windowsHide:true,stdio:['ignore',fd,fd]});fs.closeSync(fd);assert.equal(res.status,0,'See '+name+'.log');
   fs.copyFileSync(path.join(repo,'.graphics-review/flight-throughput',name,'high/timing/report.json'),label);
  }
  const d=JSON.parse(fs.readFileSync(label)),moving=d.rows.filter(x=>x.phase==='moving'),a=moving[0].geo,b=moving.at(-1).geo,c=Math.cos(a[1]*Math.PI/180),span=Math.hypot((b[0]-a[0])*c,b[1]-a[1])*111320;
  assert.equal(d.served.buildId,build);assert.match(d.gpu,/RTX 5080/);assert.equal(d.served.observed.visuals,'enhanced');assert.equal(d.served.observed.map,'satellite');assert.deepEqual(d.errors,[]);
  assert.equal(d.timer,false);assert.equal(d.playerCounters,true);assert.ok(span>800);assert.ok(d.timingStart.cloudsSubmitted&&d.timingEnd.cloudsSubmitted);assert.ok(d.timingStart.visibleTileModels.length&&d.timingEnd.visibleTileModels.length);
  assert.equal(d.traffic[0].count,route==='paris'?66:0);for(const f of all)assert.equal(d.served.flags[f],arms[arm].includes(f));
  assert.ok(moving.every(x=>x.governor===0&&x.drawingBuffer.join('x')==='2560x1440'&&(route!=='paris'||x.activeTracks===66)));
  const row={arm,round:r+1,raw:path.basename(label),sha256:sha(label),gpu:d.gpu,browser:d.browser,observed:d.served.observed,feed:d.traffic,settings:d.served.flags,moving:d.summary.moving,stationary:d.summary.stationary,
   movingSpanM:Math.round(span),sharpSamples:moving.filter(x=>x.terrainSharp).length,totalSamples:moving.length,observedRefresh:moving.map(x=>x.refresh),visibleTileCounts:[d.timingStart.visibleTileModels.length,d.timingEnd.visibleTileModels.length],initialShaderWarmMs:d.timingStart.cloudCompileMs};
  trials.samples.push(row);fs.writeFileSync(filename,JSON.stringify(report,null,2)+'\n');console.log(arm+' '+row.moving.fps+' completed frames/s, p95 '+row.moving.p95.toFixed(1)+' ms');
 }
 for(const arm of enabledArms){const m=trials.samples.filter(s=>s.arm===arm).map(s=>s.moving),vs=key=>m.map(v=>v[key]);trials.medians[arm]={runs:m.length,fps:median(vs('fps')),p50:median(vs('p50')),p95:median(vs('p95')),p99:median(vs('p99')),over100Count:sum(m,'over100'),over25Pct:100*sum(m,'over25')/sum(m,'intervals')};}
 fs.writeFileSync(filename,JSON.stringify(report,null,2)+'\n');
}
