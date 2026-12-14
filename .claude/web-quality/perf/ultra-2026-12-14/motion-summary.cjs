// Compact local results only. Do not copy aircraft replies, URLs, screenshots,
// source maps or raw Chrome events to the implementation record.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const raw=path.join(__dirname,'raw');
const read=id=>JSON.parse(fs.readFileSync(path.join(raw,id+'.json'),'utf8'));
const round=x=>Math.round(x*100)/100;
function describe(values){
  const v=values.filter(Number.isFinite).sort((a,b)=>a-b);
  if(!v.length)return null;
  const q=f=>round(v[Math.floor((v.length-1)*f)]);
  return {n:v.length,mean:round(v.reduce((a,b)=>a+b,0)/v.length),med:q(.5),p95:q(.95),p99:q(.99),max:q(1)};
}
function gaps(rows){
  const intervals=rows.slice(1).map((r,i)=>({
    ms:r.end-rows[i].end,between:r.start-rows[i].end,pre:r.compStart-r.start,
    composer:r.compEnd-r.compStart,post:r.end-r.compEnd,
  }));
  const dt=rows.at(-1).end-rows[0].end;
  const stats=describe(intervals.map(t=>t.ms));
  const worst=intervals.reduce((a,b)=>a.ms>b.ms?a:b);
  const misses=intervals.filter(t=>t.ms>16.67);
  return {drawsPerSecond:round(intervals.length*1000/dt),intervals:stats.n,p95:stats.p95,p99:stats.p99,
    missed:misses.length,missPct:round(100*misses.length/stats.n),over50:intervals.filter(t=>t.ms>50).length,
    worst:Object.fromEntries(Object.entries(worst).map(([k,v])=>[k,round(v)])),
    lateMean:Object.fromEntries(['between','pre','composer','post'].map(k=>[k,describe(misses.map(t=>t[k]))?.mean]))};
}
function inspect(id) {
  const d=read(id), f=read(id+'-summary').flight;
  const frames=d.telemetry.filter(t=>t.phase==='flight'),rows=d.rows.filter(t=>t.phase==='flight');
  assert.ok(d.glError===0&&f.held===0&&rows.every(r=>r.draw && r.completed===1 && r.tris>0));
  assert.ok(frames.length && frames.every(t=>t.dpr===1.5 && t.buf.join()===d.start.buf.join()&&!t.waiting&&!t.hidden&&t.rung===0));
  assert.ok(d.traffic.some(t=>t.n>0)&&d.gpu.includes('RTX 5080'));
  const sharp=d.telemetry.find(t=>t.sharp), peak=key=>Math.max(...frames.map(t=>t.memory[key]||0));
  const a=d.phases.park.stop.scene.ultra,b=d.phases.flight.stop.scene.ultra;
  const counters=a&&Object.fromEntries(['trailFrames','trailSlots','shadowLists','roots','fallback','reused','empty','maskWrites','maskPixels'].filter(k=>k in b)
    .map(k=>[k,b[k]-a[k]]));
  const half=rows[0].end+(rows.at(-1).end-rows[0].end)/2;
  return {id,build:d.build,visible:d.visible,buffer:d.start.buf,grade:d.start.grade,paths:b?.paths??null,
    ...gaps(rows),cpuMs:f.perDraw.ThreadTime,mainCpuPct:f.mainCpuPct,held:f.held,raf:f.raf,pre:f.pre,composer:f.composer,
    gpuFrame:f.gpuFrame,gpuComposer:f.gpuComposer,entryMax:read(id+'-summary').park?.gaps.max,
    inputMs:f.inputToNextDraw,peakHeapMiB:round(peak('heap')/1048576),
    peakGeometry:peak('geometries'),peakTextures:peak('textures'),triangles:Math.round(f.triangles.mean),calls:f.calls.mean,
    firstSharpSampleMs:sharp?round(sharp.t):null,sharpReason:sharp?.reason,z:describe(frames.map(t=>t.tileZ)),
    tracks:describe(d.traffic.map(t=>t.n)),esri:d.network['server.arcgisonline.com 200'],ofm:d.network['tiles.openfreemap.org 200'],
    gl:d.glError,bootErrors:d.errors.filter(e=>e[0]==='boot').length,
    otherErrors:d.errors.filter(e=>e[0]!=='boot').length,counters,secondHalf:gaps(rows.filter(r=>r.end>=half))};
}
function pairs(label) {
  const {candidate,control,results}=read(label+'-comparison');
  const rows=results.map(r=>{const row=inspect(r.id);return {...row,on:r.on??!!row.paths}});
  assert.equal(rows.length,6);
  assert.equal(new Set(rows.map(r=>r.build)).size,1);
  const pairs=[];
  for(let i=1;i<rows.length;i+=2){
    const [on,off]=rows[i-1].on?[rows[i-1],rows[i]]:[rows[i],rows[i-1]];
    assert.ok(on.on&&!off.on&&on.paths&&on.buffer.join()===off.buffer.join());
    pairs.push({on:on.id,off:off.id,delta:Object.fromEntries(['drawsPerSecond','cpuMs','p95','p99','missPct','peakHeapMiB']
      .map(k=>[k,round(on[k]-off[k])]))});
  }
  const pool=on=>{
    const intervals=[];
    let cpu=0,seconds=0,n=0;
    for(const item of rows.filter(r=>r.on===on)){
      const data=read(item.id),m=data.metrics.flight;
      const frames=data.rows.filter(r=>r.phase==='flight');
      // No interval spans the last draw of one Chrome process and the first
      // of another. Weight percentiles by real intervals, CPU by real draws.
      for(let i=1;i<frames.length;i++)intervals.push(frames[i].end-frames[i-1].end);
      seconds+=(frames.at(-1).end-frames[0].end)/1000;
      cpu+=(m.after.ThreadTime-m.before.ThreadTime)*1000;
      n+=frames.length;
    }
    if(!n)return null;
    const missed=intervals.filter(ms=>ms>16.67).length;
    return {drawsPerSecond:round(intervals.length/seconds),cpuMs:round(cpu/n),gaps:describe(intervals),
      missed,missPct:round(100*missed/intervals.length),over50:intervals.filter(ms=>ms>50).length};
  };
  return {candidate,control,rows,pairs,pooled:{on:pool(true),off:pool(false)}};
}
function proof(id) {
  const p=read(id+'-frozen-proof');
  assert.ok(p.pass&&p.batches.every(b=>b.sharp&&!b.gl&&b.triangles===p.batches[0].triangles));
  return {id,build:p.build,paths:p.paths,bytes:p.measured,geometryBytes:p.geometryBytes,geometryMismatch:p.geometryMismatch,masks:p.masks,
    draws:p.shots[0].draws,triangles:p.batches[0].triangles,ordered:p.shots.every(s=>s.sameDraws),
    byteDiffs:p.shots.flatMap(s=>Object.values(s.diff)).reduce((a,b)=>a+b,0),
    control:describe(p.batches.filter(b=>!b.on).map(b=>b.cpu)),candidate:describe(p.batches.filter(b=>b.on).map(b=>b.cpu))};
}
function entry(id) {
  const trace=read(id+'-entry');
  const gap=trace.intervals[0];
  const events=read(id+'-entry.trace').traceEvents;
  const marker=events.find(e=>e.name==='ultra-entry-start').ts;
  const gpu=events.find(e=>e.name==='thread_name'&&e.args.name==='CrGpuMain');
  const start=marker+gap.at*1000;
  const tasks=events.filter(e=>e.tid===gpu.tid&&e.pid===gpu.pid&&e.ph==='X'&&e.ts<start+gap.duration*1000&&e.ts+e.dur>start)
    .sort((a,b)=>b.dur-a.dur);
  return {id,build:trace.build,visible:trace.visible,mode:trace.mode,draws:trace.draws,at:gap.at,ms:gap.duration,between:gap.between,
    before:gap.before,composer:gap.composer,main:gap.main[0]?.ms,worker:gap.workers[0]?.ms,
    gpuTasks:tasks.filter(e=>e.name==='RunTask'||/WebGL|Graphite/.test(e.name)).slice(0,6)
      .map(e=>({name:e.name,at:round((e.ts-start)/1000),wall:round(e.dur/1000),cpu:round(e.tdur/1000)})),
    marks:gap.marks};
}
function soak(id) {
  const {build,minutes}=read(id+'-minutes');
  const full=inspect(id);
  assert.equal(build,full.build);
  assert.ok(minutes.length>=15 && full.intervals && !full.held);
  const checkpoints=minutes.map(({stats:f,scene:t,traffic,requests},i)=>{
    assert.ok(f.held===0&&t.preset==='ultra'&&t.cascades===3&&t.shadowSize===2048&&t.visuals==='enhanced');
    return {minute:i+1,draws:f.fps,cpu:f.perDraw.ThreadTime,p95:f.gaps.p95,p99:f.gaps.p99,missPct:round(100*f.missed/f.gaps.n),
      worst:f.gaps.max,triangles:Math.round(f.triangles.mean),heapMiB:round(t.memory.heap/1048576),
      geometries:t.memory.geometries,textures:t.memory.textures,programs:t.programs,near:t.near,far:t.far,
      traffic,esri:requests['server.arcgisonline.com 200'],ofm:requests['tiles.openfreemap.org 200'],
      writes:t.ultra?.maskWrites};
  });
  const d=read(id), telemetry=d.telemetry.filter(t=>t.phase==='flight');
  assert.ok(telemetry.every(t=>t.ready&&!t.waiting&&t.preset==='ultra'&&t.cascades===3&&t.shadowSize===2048));
  let metres=0;
  for(let i=1;i<telemetry.length;i++){
    const [lon,lat]=telemetry[i].geo,[x,y]=telemetry[i-1].geo;
    const k=Math.PI/180;
    metres+=6371000*k*Math.hypot((lon-x)*Math.cos((lat+y)*.5*k),lat-y);
  }
  const seconds=round((d.phases.flight.stop.t-d.phases.flight.t)/1000);
  assert.ok(seconds>=900&&metres>1000);
  const heap=rows=>describe(rows.map(t=>t.memory.heap/1048576));
  return {full,checkpoints,seconds,approxDistanceKm:round(metres/1000),programs:describe(telemetry.map(t=>t.programs)),
    first120HeapMiB:heap(telemetry.slice(0,120)),last120HeapMiB:heap(telemetry.slice(-120))};
}
function low(id) {
  const d=read(id),{low:l,masks:m}=d;
  const frames=d.telemetry.filter(t=>t.phase==='flight');
  assert.ok(!l.diffs&&l.checks&&l.hits.length&&d.rows.every(r=>r.draw)&&!d.glError);
  return {id,build:d.build,checks:l.checks,diffs:l.diffs,hits:l.hits.map(t=>t.kind),
    minAgl:round(l.minAgl),rebases:l.rebases,contacts:d.phases.flight.stop.scene.ultra.contacts,
    overlaySamples:frames.filter(t=>t.waiting).length,readySamples:l.epochs.map(([t],i)=>frames.filter(s=>
      s.t>=t&&s.t<(l.epochs[i+1]?.[0]??Infinity)&&s.ready&&!s.waiting).length),
    masks:m&&{writes:m.writes,pixels:m.pixels,diffs:m.diffs}};
}
function replay(id){
  const d=read(id), summary=read(id+'-replay');
  const tape=read(id+'-tape');
  const end=d.rows.at(-1).end;
  const active=tape.traffic.filter(t=>t[0]<=end);
  // The v1 harness saved its tape separately, and could capture one more
  // reply after the last pose. Every reply during the route must be present.
  assert.ok(!summary.failure && summary.samples && summary.replies===tape.traffic.length);
  assert.ok(active.length>0&&active.length===tape.poses.at(-1).arrivals[1]);
  assert.ok(d.traffic.length>=active.length&&d.traffic.length<=summary.replies);
  for(let i=0;i<active.length;i++){
    assert.equal(active[i][2],200);
    assert.equal(active[i][3].ac.length,d.traffic[i].n);
  }
  summary.inFlightThroughLastPose=active.length;
  assert.ok(d.rows.every(r=>r.draw)&&!d.glError);
  return {id,build:d.build,...summary};
}
module.exports={inspect,pairs,proof,entry,describe,soak,low,replay};
if(require.main===module){
  for(const label of process.argv.slice(2)){
    assert.match(label,/^[a-zA-Z0-9_-]+$/);
    const data=pairs(label);
    console.table(data.rows.map(r=>({id:r.id,draws:r.drawsPerSecond,cpu:r.cpuMs,p95:r.p95,p99:r.p99,
      missed:r.missPct,worst:r.worst.ms,lateP95:r.secondHalf.p95,tri:r.triangles,heap:r.peakHeapMiB})));
    console.table(data.pairs.map(p=>p.delta));
  }
}
