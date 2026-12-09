// Interleaved production checks. Run with the GPU free of capture, encoding and other tests.
// node docs/reviews/reference-lighting/biscayne/time-routes.cjs ORIGIN BUILD_ID LABEL [paris,biscayne-broken,adaptive]
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const {spawnSync}=require('node:child_process'), assert=require('node:assert/strict');
const [origin,build,label,selection='paris,biscayne-broken,adaptive']=process.argv.slice(2);
assert.ok(origin && build && /^[\w-]+$/.test(label));
const root=path.resolve(__dirname,'../../../..'),out=path.resolve(process.env.FLY_BISCAYNE_REVIEW_DIR||path.join(root,'.graphics-review/biscayne-lighting'));
const flags=['BAY_LIGHT','BAY_SURFACES','BAY_CLOUDS'];
const enabled=process.env.FLY_TIMING_ACTIVE_FLAGS?.split(',')||flags;
assert.ok(enabled.length&&enabled.every(f=>flags.includes(f)),'Unknown timing arm');
const pairs=Number(process.env.FLY_TIMING_PAIRS||3);
assert.ok(Number.isInteger(pairs)&&pairs>=1&&pairs<=5,'Choose 1–5 paired launches per fixed route');
const reportName=process.env.FLY_TIMING_REPORT||'timing.json';
assert.match(reportName,/^[\w-]+\.json$/);
const packedReplay=path.join(out,'timing','paris-66-contact-replay.json');
const parisFeed=process.env.FLY_RECORDED_TRAFFIC||(fs.existsSync(packedReplay)?packedReplay:path.join(root,'.graphics-review/fidelity-pass/paris-traffic.json'));
const digest=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const priorHash='f352c2f2f1b3c743eb913e909926b19b6a0b53d0cede1807fa19ed643add02f2';
const median=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return n%2?s[n>>1]:(s[n/2-1]+s[n/2])/2;};
const summary={build,baselineCommit:'6a049e20',flags:enabled,fixedPairsPerRoute:pairs,
  method:'Fresh headless Chrome boots on the same production build. Fixed High tests hold the governor at rung 0 and count completed world renders, with a stationary window and a 24-second moving window. No capture, profiler or GPU queries. Order within each fixed-route pair alternates. The short adaptive launches use the normal player, live traffic and a free governor. They do not replay the fixed turn. Live geography may vary. No display-swap, sustained thermal or physical iPhone measurement.',
  priorParis:{medianFPS:37.72,medianP95Ms:44.1,replaySHA256:priorHash},routes:{}};
const names=selection.split(',');
assert.ok(names.every(r=>['paris','biscayne-broken','adaptive'].includes(r)));
if(names.includes('paris'))assert.equal(digest(parisFeed),priorHash,'Expected the previously recorded 66-contact Paris feed');
fs.mkdirSync(path.join(out,'timing'),{recursive:true});
for(const which of names){
  const route=which==='adaptive'?'biscayne-broken':which,kind=which==='adaptive'?'player':'timing',preset=kind==='player'?'ultra':'high';
  const entry=summary.routes[which]={runs:[]};
  const order=kind==='player'?['off','on']:Array.from({length:pairs},(_,i)=>i%2?['on','off']:['off','on']).flat();
  for(const [i,arm] of order.entries()){
    const key=label+'-'+which+'-'+(i+1)+'-'+arm;
    const rel='timing/'+key+'.json', saved=path.join(out,rel), runDir=path.join(root,'.graphics-review/flight-throughput',key,preset,kind);
    if(!fs.existsSync(saved)){
      const logFile=path.join(out,'timing',key+'.log'),fd=fs.openSync(logFile,'w');
      const env={...process.env,FLY_CLEAN_TIMING:'1',FLY_REVIEW_ROUTE:route,
        FLY_REVIEW_FLAGS:flags.map(f=>(arm==='on'&&enabled.includes(f)?'':'-')+f).join(','),FLY_RECORDED_TRAFFIC:route==='paris'?parisFeed:'',
        FLY_REVIEW_MOTION:'0',FLY_PLAYER_HOLD:'0',FLY_PLAYER_PROFILE:'0',FLY_REVIEW_HEADED:'0',FLY_WAIT_RENDERED_CLOUDS:'1'};
      console.log('Starting '+key);
      let r;try{r=spawnSync(process.execPath,['scripts/review-flight-throughput.cjs',origin,key,preset,kind,'2560x1440'],
        {env,cwd:root,windowsHide:true,stdio:['ignore',fd,fd]});}finally{fs.closeSync(fd);}
      assert.equal(r.status,0,key+' failed. See '+logFile);
      fs.copyFileSync(path.join(runDir,'report.json'),saved);
    }
    const d=JSON.parse(fs.readFileSync(saved)), moving=d.rows.filter(x=>x.phase==='moving');
    assert.equal(d.served.buildId,build);assert.equal(d.routeName,route);
    assert.match(d.gpu,/RTX 5080/);assert.deepEqual(d.errors,[]);assert.equal(d.timer,false);assert.equal(d.playerCounters,true);
    for(const f of flags)assert.equal(d.served.flags[f],arm==='on'&&enabled.includes(f));
    let routeCheck=null;
    if(kind==='timing'){
      assert.ok(moving.every(x=>x.governor===0&&x.drawingBuffer.join('x')==='2560x1440'));
      assert.equal(d.traffic[0].count,route==='paris'?66:0);
      assert.equal(d.served.observed.visuals,'enhanced');assert.equal(d.served.observed.map,'satellite');
      if(route==='paris')assert.ok(moving.every(x=>x.activeTracks===66));
      else assert.equal(d.served.observed.weather,'broken');
      const a=moving[0].geo,b=moving.at(-1).geo,c=Math.cos(a[1]*Math.PI/180);
      const spanM=Math.hypot((a[0]-b[0])*c,a[1]-b[1])*111320;
      assert.ok(spanM>800,'The recorded moving samples did not traverse the route');
      assert.ok(d.timingStart.visibleTileModels.length && d.timingEnd.visibleTileModels.length);
      assert.ok(d.timingStart.cloudsSubmitted && d.timingEnd.cloudsSubmitted);
      routeCheck={first:a,last:b,spanMetres:Math.round(spanM),sharpSamples:moving.filter(x=>x.terrainSharp).length,samples:moving.length,
        visibleModelsAtStart:d.timingStart.visibleTileModels.length,visibleModelsAtEnd:d.timingEnd.visibleTileModels.length,
        texturesAtEnd:d.timingEnd.textures,textureBytes:null,cloudCompileMs:d.timingStart.cloudCompileMs??null};
    }
    const diag=key=>{const vals=moving.map(r=>r[key]).filter(Number.isFinite);return vals.length?{min:Math.min(...vals),median:median(vals),max:Math.max(...vals)}:null;};
    entry.runs.push({arm,raw:rel,sha256:digest(saved),sequence:i+1,gpu:d.gpu,browser:d.browser,
      renderBuffers:[...new Set(moving.map(s=>s.drawingBuffer?.join('x')))],quality:d.served.observed,rung:diag('governor'),
      draws:diag('calls'),triangles:diag('triangles'),contacts:diag('activeTracks'),routeCheck,feed:d.traffic,stationary:d.summary.stationary??d.summary.entry,moving:d.summary.moving});
    console.log(key+'  '+d.summary.moving.fps+' completed/s, p95 '+d.summary.moving.p95.toFixed(1)+' ms');
    fs.writeFileSync(path.join(out,reportName),JSON.stringify(summary,null,2)+'\n');
  }
  entry.medians={};
  for(const arm of ['off','on']){
    const a=entry.runs.filter(r=>r.arm===arm).map(r=>r.moving);
    entry.medians[arm]={fps:median(a.map(v=>v.fps)),p95:median(a.map(v=>v.p95)),p99:median(a.map(v=>v.p99)),
      worstMs:Math.max(...a.map(v=>v.worst)),over25Percent:100*a.reduce((s,v)=>s+v.over25,0)/a.reduce((s,v)=>s+v.intervals,0),
      over100Count:a.reduce((s,v)=>s+v.over100,0)};
  }
}
fs.writeFileSync(path.join(out,reportName),JSON.stringify(summary,null,2)+'\n');
