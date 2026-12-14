// Recreate the compact report from local runs. No feed replies, Chrome
// profiles or per-frame positions are copied out of raw/.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {inspect,pairs,proof,low,replay,describe}=require('./motion-summary.cjs');
const read=id=>JSON.parse(fs.readFileSync(path.join(__dirname,'raw',id+'.json'),'utf8'));
const round=n=>Math.round(n*100)/100;
const prefix=process.argv[2]||'cadence-f-plain';
assert.match(prefix,/^[a-z0-9-]+$/);
const original=prefix==='cadence-f-plain';
const named=s=>prefix+'-'+s;
function meter(id) {
  if(!fs.existsSync(path.join(__dirname,'raw',id+'-device-log.json')))return ()=>undefined;
  const samples=read(id+'-device-log');
  return (start,end)=>{
    const part=samples.filter(x=>x.index===0&&x.time>=start&&x.time<end);
    return Object.fromEntries(['mhz','busy','tempC','watts','memoryMiB'].map(k=>[k,describe(part.map(r=>r[k]))]));
  };
}
function intervals(rows){
  return rows.slice(1).map((f,i)=>({calls:f.calls,tris:f.tris,gap:f.end-rows[i].end,between:f.start-rows[i].end,
    pre:f.compStart-f.start,composer:f.compEnd-f.compStart,post:f.end-f.compEnd}));
}
// Keep equal numbers of observations per shared draw-count and 100k
// triangle band. Select the first observations in each band on each side.
// Measure each interval from its real preceding draw, never across bins.
// This matches submission volume only. Replay checks exact content.
function commonWork(left,right){
  const bins=rows=>{
    const out=new Map();
    for(const item of intervals(rows)){
      const key=item.calls+'/'+Math.floor(item.tris/100000);
      if(!out.has(key))out.set(key,[]);
      out.get(key).push(item);
    }
    return out;
  };
  const a=bins(left),b=bins(right),first=[],second=[];
  for(const [key,x] of a){
    const y=b.get(key);
    if(!y)continue;
    const n=Math.min(x.length,y.length);
    first.push(...x.slice(0,n));second.push(...y.slice(0,n));
  }
  const distribution=rows=>Object.fromEntries(Object.keys(rows[0]||{}).map(k=>[k,describe(rows.map(r=>r[k]))]));
  return {n:first.length,first:distribution(first),second:distribution(second)};
}
function launches(label){
  const result=pairs(label);
  const flight=id=>read(id).rows.filter(t=>t.phase==='flight');
  for(const pair of result.pairs){
    const {n,first,second}=commonWork(flight(pair.off),flight(pair.on));
    pair.matched={n,control:first,candidate:second};
  }
  for(const row of result.rows){
    const d=read(row.id), frames=d.rows.filter(t=>t.phase==='flight');
    row.over100=longGaps(frames,d.phases.flight.t);
  }
  return result;
}
function longGaps(rows,start){
  const result=[];
  for(let i=1;i<rows.length;i++){
    const f=rows[i],prev=rows[i-1];
    if(f.end-prev.end<=100)continue;
    result.push({at:round(prev.end-start),ms:round(f.end-prev.end),between:round(f.start-prev.end),
      pre:round(f.compStart-f.start),composer:round(f.compEnd-f.compStart),post:round(f.end-f.compEnd)});
  }
  return result;
}
const section=(frames,metrics)=>{
  const elapsed=frames.at(-1).end-frames[0].end;
  const gaps=frames.slice(1).map((f,i)=>f.end-frames[i].end);
  const mean=fn=>round(frames.reduce((sum,f)=>sum+fn(f),0)/frames.length);
  const missed=gaps.filter(t=>t>16.67).length;
  return {draws:frames.length,rate:round(gaps.length*1000/elapsed),missed,missPct:round(100*missed/gaps.length),
    over50:gaps.filter(t=>t>50).length,gaps:describe(gaps),meanCalls:mean(f=>f.calls),meanTriangles:Math.round(mean(f=>f.tris)),
    pre:mean(f=>f.compStart-f.start),composer:mean(f=>f.compEnd-f.compStart),post:mean(f=>f.end-f.compEnd),
    between:describe(frames.slice(1).map((f,i)=>f.start-frames[i].end)),
    ...(metrics?{threadMs:metrics.perDraw.ThreadTime,mainPct:metrics.mainCpuPct}:{})};
};
function sustained(id){
  const d=read(id), {minutes,build}=read(id+'-minutes');
  const frames=d.telemetry.filter(t=>t.phase==='flight'),all=d.rows.filter(t=>t.phase==='flight');
  const duration=(d.phases.flight.stop.t-d.phases.flight.t)/1000;
  assert.ok(build===d.build&&duration>=900&&minutes.length>=15&&d.mode==='cruise'&&!d.url.includes('graphicsReview'));
  assert.ok(frames.every(t=>t.cascades===3&&t.shadowSize===2048&&t.launched==='launched'&&t.buf.join()==='2160,1350'));
  assert.ok(new Set(frames.map(t=>t.eye.join())).size>frames.length*.95);
  let offset=0;
  const device=meter(id);
  const byMinute=minutes.map(({stats,scene,wallEnd},i)=>{
    const local=all.slice(offset,offset+=stats.raf.n);
    assert.ok(local.length===stats.raf.n&&stats.held===0);
    // A per-minute table otherwise drops exactly the gap that overlaps
    // the test harness's own checkpoint. Always keep it in the full total.
    const next=all[offset],prior=all[offset-1];
    const afterCheckpointMs=next?round(next.end-prior.end):null;
    return {minute:i+1,...section(local,stats),afterCheckpointMs,heapMiB:round(scene.memory.heap/1048576),
      device:device(i?minutes[i-1].wallEnd:d.phases.flight.wallStart,wallEnd),
      geometries:scene.memory.geometries,textures:scene.memory.textures,programs:scene.programs};
  });
  const slow=byMinute.reduce((a,b)=>a.rate<b.rate?a:b);
  const fast=byMinute.reduce((a,b)=>a.rate>b.rate?a:b);
  function windowRows(minute){
    const lo=byMinute.slice(0,minute.minute-1).reduce((n,m)=>n+m.draws,0);
    return all.slice(lo,lo+minute.draws);
  }
  const {n,first,second}=commonWork(windowRows(fast),windowRows(slow));
  const matched={n,fast:fast.minute,slow:slow.minute,faster:first,slower:second};
  const heap=rows=>describe(rows.map(t=>t.memory.heap/1048576));
  return {summary:inspect(id),seconds:round(duration),byMinute,matched,tailDraws:all.length-offset,
    device:device(d.phases.flight.wallStart,d.phases.flight.wallEnd),
    over100:longGaps(all,d.phases.flight.t),afterMinuteOne:section(all.slice(byMinute[0].draws)),
    cameraSamples:frames.length,uniqueEye:new Set(frames.map(t=>t.eye.join())).size,
    programs:describe(frames.map(t=>t.programs)),
    first120HeapMiB:heap(frames.slice(0,120)),last120HeapMiB:heap(frames.slice(-120)),
    cascadeSizes:[...new Set(frames.map(t=>t.shadowSize))],sharpSamples:frames.filter(t=>t.sharp).length};
}
function query(id){
  const d=read(id);
  assert.ok(d.timer&&d.queryCount&&d.queryCount===d.results&&!d.disjoint);
  const rows=d.rows.filter(t=>t.phase==='flight'&&t.gpuFrame!=null);
  return {...inspect(id),returned:d.results,disjoint:d.disjoint,frameSamplesOverBudget:rows.filter(r=>r.gpuFrame>16.67).length,
    device:meter(id)(d.phases.flight.wallStart,d.phases.flight.wallEnd)};
}
function recovery(id){
  const {build,rows}=read(id+'-recovery');
  assert.equal(rows.at(-1).name,'resumed');
  assert.equal(rows.length,6);
  assert.ok(rows.every(r=>r.depth&&!r.gl&&!r.lost&&r.warm==='ready'&&r.scene.ultra.shadowLists===0));
  return {build,id,rows:rows.map(({name,gl,lost,scene:t,sun})=>({
    name,gl,lost,sun,buf:t.buf,cascades:t.cascades,shadowSize:t.shadowSize,
    preset:t.preset,main:t.main,shadowLists:t.ultra.shadowLists,sceneReads:t.ultra.scene.reads
  }))};
}
function traces(ids) {
  return ids.map(id=>{
    const {inputs,windows,...s}=read(id+'-stalls');
    const {intervals,bootGl,errors}=read(id+'-entry');
    // Keep the longest recorded major collection in each long window.
    // A top-ten task sample can omit shorter collections.
    const majorGC=intervals.flatMap(g=>{
      const gc=g.main.find(t=>t.name==='MajorGC');
      return gc?[{at:g.at,gap:g.duration,wall:gc.ms,cpu:gc.cpuMs}]:[];
    });
    return {...s,turnEvents:inputs.filter(i=>i.code.startsWith('Arrow')),otherInputs:inputs.filter(i=>!i.code.startsWith('Arrow')).length,
      bootGl,bootWarnings:errors.filter(e=>e[0]==='boot').length,majorGC,windows:windows.slice(0,5)};
  });
}
if(require.main===module) {
  const data={date:original?'2026-12-14':new Date().toLocaleDateString('en-CA'),machine:'RTX 5080, i9-14900KF, Windows, Chrome D3D11',
    measurement:'New main world draw completions. Time in ms. Budget 16.67 ms. GPU timers in separate flights. No physical display measurement.',
    diagnostics:traces(original?['cadence-d-cold','cadence-d-warm','cadence-d-masked','cadence-e-cold','cadence-e-layer','cadence-f-raster',
      named('trace'),'cadence-f-previous-trace']:[named('trace'),named('previous-trace')]),
    rejectedLayer:original?{proofs:['paris','midtown'].map(k=>({...proof('cadence-f-'+k),hud:read('cadence-f-'+k+'-frozen-hud').hud})),
      replay:replay('cadence-f-motion'),variants:read('cadence-f-plain-paris-frozen-hud').hud}:undefined,
    proofs:['paris','midtown'].map(k=>proof(named(k))),
    motion:replay(named('motion')),low:low(named('low')),recovery:recovery(named('recovery')),
    gpu:['gpu-control','gpu-on','gpu-on2','gpu-control2'].map(k=>query(named(k))),live:launches(named('pairs')),
    bulkCheckpoints:original?sustained(named('cruise')):undefined,endurance:sustained(named(original?'continuous':'cruise'))};
  const rows=[...data.proofs,data.motion,data.low,data.recovery,...data.gpu,...data.live.rows,data.endurance.summary];
  assert.equal(new Set(rows.map(r=>r.build)).size,1);
  if(data.bulkCheckpoints)assert.equal(data.endurance.summary.build,data.bulkCheckpoints.summary.build);
  const checkPaths=(p,preflight=true)=>assert.deepEqual(p,{scene:true,city:false,terrain:false,contacts:false,
    shadows:false,trails:true,mask:true,preflight,place:false});
  for(const r of [...data.live.rows,...data.gpu,data.endurance.summary]){
    assert.ok(!r.held&&!r.gl&&r.buffer.join()==='2160,1350'&&r.grade==='high');
    checkPaths(r.paths,r.on??!r.id.includes('gpu-control'));
  }
  for(const p of data.proofs){
    checkPaths(p.paths);
    assert.ok(p.ordered&&!p.geometryMismatch&&!p.byteDiffs&&Object.keys(p.bytes).length===6);
  }
  for(const r of [data.low,data.motion])checkPaths(read(r.id).start.ultra.paths);
  checkPaths(read(data.recovery.id+'-recovery').rows.at(-1).scene.ultra.paths);
  const output=original?'cadence-results.json':path.join('raw',named('results.json'));
  fs.writeFileSync(path.join(__dirname,output),JSON.stringify(data,null,2)+'\n');
  console.log('Measured build',data.motion.build,data.live.pooled);
}
module.exports={sustained,section,query,recovery,traces,launches};
