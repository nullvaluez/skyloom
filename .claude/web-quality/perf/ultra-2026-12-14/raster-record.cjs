// Create an aggregate report for a single immutable production build. No
// responses, poses, image bytes, source text or trace events leave raw/.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {inspect,proof,replay,low,describe}=require('./motion-summary.cjs');
const {sustained,query,recovery,traces,launches}=require('./cadence-record.cjs');
const {allocations,collections}=require('./memory-report.cjs');
const raw=path.join(__dirname,'raw');
const read=name=>JSON.parse(fs.readFileSync(path.join(raw,name+'.json'),'utf8'));
const round=n=>Math.round(n*100)/100;
const prefix=process.argv[2]||'raster-g';
assert.match(prefix,/^[a-z0-9-]+$/);
const id=s=>prefix+'-'+s;
const pins=on=>({scene:true,city:false,terrain:false,contacts:false,shadows:false,trails:true,
  mask:true,preflight:true,place:false,glsl:on,raster:on});
const reference=read(id('paris-frozen-label')), prior=read(id('baseline-frozen-label'));
const build=reference.build;
assert.equal(build,prior.build);
assert.deepEqual(reference.shots,prior.shots);
assert.ok(!prior.audit.frames&&reference.audit.frames&&reference.audit.masked&&!reference.audit.present);
const checks=['paris','midtown','baseline'].map(s=>{
  const r=proof(id(s));
  assert.equal(r.build,build);
  assert.deepEqual(r.paths,pins(s!=='baseline'));
  assert.ok(r.ordered&&!r.byteDiffs&&!r.geometryMismatch&&Object.keys(r.bytes).length===6);
  return r;
});
const moving=read(id('motion-label')).audit;
assert.ok(moving.changes.length&&moving.changes.every(s=>s.samples&&s.layer==='auto'&&s.timing.duration===900));
const report={build,measurement:'Completed new world draws in Chrome on the RTX 5080. Intervals in ms. Budget 16.67 ms. Instruments run separately.',
  proofs:checks,label:{solid:reference.shots.filter(s=>!s.moving).length,
    moving:reference.shots.filter(s=>s.moving).length,changed:0,maskedFrames:reference.audit.frames,
    liveSamples:moving.changes.map(c=>c.samples),duration:moving.changes[0].timing.duration},
  motion:replay(id('motion')),low:low(id('low')),recovery:recovery(id('recovery'))};
for(const item of [report.motion,report.low,report.recovery])assert.equal(item.build,build);
for(const key of ['motion','low'])assert.deepEqual(read(id(key)).start.ultra.paths,pins(true));
// Keep the entry and transition as well as the moving distribution. The
// phase transition includes the recorder's stop/start round trips.
function timeline(d){
  const rows=d.rows,first=rows.findIndex(t=>t.phase==='flight');
  assert.ok(first>1&&rows.slice(0,first).every(t=>t.phase==='park')&&rows.slice(first).every(t=>t.phase==='flight'));
  assert.ok(rows.every(r=>r.draw&&r.completed===1&&r.tris>0));
  const gaps=rows.slice(1).map((r,i)=>r.end-rows[i].end),entry=gaps.slice(0,first-1);
  const i=entry.indexOf(Math.max(...entry)),prev=rows[i],next=rows[i+1];
  return {entry:describe(entry),entryLate:entry.filter(t=>t>16.67).length,
    entryWorstAt:round(prev.end-d.phases.park.t),entryWorstBetween:round(next.start-prev.end),
    bridge:round(gaps[first-1]),all:describe(gaps),allLate:gaps.filter(t=>t>16.67).length};
}
function validate(name,on){
  const d=read(name);
  assert.equal(d.build,build);
  assert.deepEqual(d.start.ultra.paths,pins(on));
  assert.ok(!d.glError&&d.traffic.some(t=>t.n>0)&&d.start.grade==='high'&&d.start.placeLayer==='auto');
  assert.ok(d.start.buf.join()==='2160,1350'&&d.start.rung===0&&d.gpu.includes('RTX 5080'));
  assert.ok(!d.url.includes('graphicsReview'));
  const before=d.phases.park.stop.scene.ultra,after=d.phases.flight.stop.scene.ultra;
  const activity=Object.fromEntries(['surfaces','surfaceHits','includes','includeHits'].map(k=>[k,after[k]-before[k]]));
  if(on)assert.ok(activity.surfaceHits>0&&activity.includeHits>0);
  else assert.ok(Object.values(activity).every(v=>v===0));
  // A quiet loader can count as sharp even below the camera's target.
  // Bare memory runs deliberately have no periodic telemetry.
  const frames=d.telemetry.filter(t=>t.phase==='flight');
  const terrain=frames.length?{samples:frames.length,sharp:frames.filter(t=>t.sharp).length,
    target:frames.filter(t=>t.reason==='target').length,stalled:frames.filter(t=>t.reason==='stalled').length,
    cameraZoom:describe(frames.map(t=>t.tileZ)),requestedZoom:describe(frames.map(t=>t.targetZ))}:null;
  if(terrain)assert.equal(terrain.sharp,terrain.target+terrain.stalled);
  return {firstBoot100Sample:d.telemetry.find(t=>t.boot===100)?.t,readyCheck:round(d.start.t),
    warnings:d.errors.filter(e=>e[0]==='boot').length,errors:d.errors.filter(e=>e[0]!=='boot').length,
    turnEvents:d.inputs.map(t=>t.code),terrain,...activity};
}
function timing(){
  report.live=launches(id('pairs'));
  for(const item of report.live.rows){
    item.work=validate(item.id,item.on);
    item.timeline=timeline(read(item.id));
    assert.deepEqual(item.work.turnEvents,['ArrowRight','ArrowRight','ArrowLeft','ArrowLeft']);
    assert.equal(item.work.errors,0);
  }
}
function memory(){
  report.allocations=[];report.collections=[];
  for(const arm of ['control','on']){
    const name=id(arm+'-alloc'),r=allocations(name);
    const base=inspect(name);
    report.allocations.push({...r,work:validate(name,arm==='on'),triangles:base.triangles,calls:base.calls,sites:r.sites.slice(0,12)});
    for(const mode of ['gc','bare']){
      const name=id(arm+'-'+mode);
      const d=read(name);
      const duration=round((d.phases.flight.stop.t-d.phases.flight.t)/1000);
      report.collections.push({...collections(name),duration,work:validate(name,arm==='on')});
    }
  }
}
function diagnostics(){
  report.traces=traces([id('trace'),id('previous-trace')]);
  for(const r of report.traces){
    assert.equal(r.build,build);
    assert.ok(!r.gl&&!r.held&&r.native&&r.turnEvents.length===4);
  }
}
function gpu(){
  report.gpu=['gpu-control','gpu-on','gpu-on2','gpu-control2'].map(s=>{
    const name=id(s);
    return {...query(name),work:validate(name,s.startsWith('gpu-on'))};
  });
}
function cruise(){
  const name=id('cruise');
  report.cruise=sustained(name);
  const d=read(name);
  report.cruise.work=validate(name,true);
  report.cruise.timeline=timeline(d);
  const rows=d.rows.filter(r=>r.phase==='flight'),minutes=report.cruise.byMinute;
  const gaps=rows.slice(1).map((row,i)=>row.end-rows[i].end);
  assert.equal(report.cruise.summary.intervals,gaps.length);
  assert.equal(report.cruise.summary.missed,gaps.filter(t=>t>16.67).length);
  assert.equal(minutes.reduce((sum,r)=>sum+r.draws,0)+report.cruise.tailDraws,rows.length);
  assert.equal(report.cruise.cameraSamples,report.cruise.uniqueEye);
  report.cruise.boundaries=describe(minutes.map(m=>m.afterCheckpointMs));
  report.cruise.longestOnTimeRun=gaps.reduce(([best,cur],g)=>g>16.67?[best,0]:[Math.max(best,cur+1),cur+1],[0,0])[0];
}
for(const fn of [timing,memory,diagnostics,gpu,cruise]){
  if(process.argv[3]&&!process.argv.slice(3).includes(fn.name))continue;
  fn();
}
const out=id(process.argv[3]?'partial':'results')+'.json';
fs.writeFileSync(path.join(raw,out),JSON.stringify(report,null,2)+'\n');
console.log(build,Object.keys(report),report.live?.pooled);
