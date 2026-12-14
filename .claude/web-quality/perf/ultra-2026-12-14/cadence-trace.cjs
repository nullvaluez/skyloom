// Reduce one full trace at a time. Keep complete nested spans separate from
// section wall times. A scheduler task can overlap a frame without being its
// cause. Thread time is unavailable on some tracks and must not become zero.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {describe}=require('./motion-summary.cjs');
const root=path.join(__dirname,'raw');
const read=name=>JSON.parse(fs.readFileSync(path.join(root,name+'.json'),'utf8'));
const round=n=>Math.round(n*100)/100;
function trace(id) {
  assert.match(id,/^[a-z0-9-]+$/);
  const meta=read(id+'-entry'),sample=read(id+'-entry-rows');
  const events=read(id+'-entry.trace').traceEvents;
  const ref=events.find(e=>e.name==='ultra-entry-start'), start=ref.ts;
  assert.equal(start,sample.stamp);
  const gpu=events.find(e=>e.name==='thread_name'&&e.args.name==='CrGpuMain');
  const isMain=e=>e.pid===ref.pid&&e.tid===ref.tid;
  const isGpu=e=>e.pid===gpu.pid&&e.tid===gpu.tid;
  const spans=events.filter(e=>e.ph==='X'&&e.dur>=1000);
  const main=spans.filter(e=>isMain(e)&&e.name==='FireAnimationFrame');
  const tasks=spans.filter(e=>e.name==='RunTask'&&isGpu(e));
  const dawn=spans.filter(e=>e.pid===gpu.pid&&e.name==='DawnPlatformImpl::RunWorkerTask');
  const present=events.filter(e=>isGpu(e)&&e.name==='DXGISwapChainImageBacking::Present');
  const phase=new Map(events.filter(e=>isMain(e)&&e.name.startsWith('phase:')&&Number.isFinite(e.tts)).map(e=>[e.name,e.tts]));
  const mainCPU=(seq,prior)=>{
    const at=(name,i=seq)=>phase.get('phase:'+name+':'+i);
    const times=[at('end',prior),at('start'),at('compose'),at('composed'),at('end')];
    if(!times.every(Number.isFinite))return null;
    return Object.fromEntries(['between','pre','composer','post'].map((k,i)=>[k,round((times[i+1]-times[i])/1000)]));
  };
  const sections=sample.rows.slice(1).map((r,i)=>mainCPU(r.seq,sample.rows[i].seq)).filter(Boolean);
  const meanCPU=sections.length?Object.fromEntries(Object.keys(sections[0]).map(k=>[k,round(sections.reduce((a,s)=>a+s[k],0)/sections.length)])):null;
  const phases=sample.rows.slice(1).map((r,i)=>[r.start-sample.rows[i].end,r.compStart-r.start,r.compEnd-r.compStart,r.end-r.compEnd]);
  const wall=Object.fromEntries(['between','pre','composer','post'].map((key,i)=>[key,describe(phases.map(p=>p[i]))]));
  const submissions=Object.fromEntries(['draws','uploads','uses','glMs'].map(key=>[key,describe(sample.batches.map(b=>b[key]))]));
  const calls=events.filter(e=>isMain(e)&&e.name.startsWith('ultra:'));
  const blocked=calls.filter(e=>e.name.includes('-blocked-'));
  const bursts=sample.rows.slice(1).map((r,i)=>sample.workers.filter(t=>t>=sample.rows[i].end&&t<r.end).length);
  const paints=events.filter(e=>e.name==='Paint'&&isMain(e)&&/calm-place-name|top-20 z-10.*text-amber/.test(e.args?.data?.nodeName));
  const longest=(list,begin,end)=>list.filter(e=>e.ts<end&&e.ts+e.dur>begin).sort((a,b)=>b.dur-a.dur)[0];
  const rec=e=>!e?null:{at:round((e.ts-start)/1000),wall:round(e.dur/1000),cpu:e.tdur==null?null:round(e.tdur/1000)};
  const windows=meta.intervals.map(g=>{
    const begin=start+g.at*1000,end=begin+g.duration*1000;
    const callback=begin+g.between*1000;
    const task=longest(tasks,begin,end);
    const before=task?.ts??begin;
    const recent=paints.filter(e=>e.ts>=before-60000&&e.ts<before);
    const batches=g.batches||[];
    const i=sample.rows.findIndex(r=>Math.abs(r.end-sample.start-g.at)<.02);
    return {at:g.at,ms:g.duration,between:g.between,pre:g.before,composer:g.composer,post:g.after,
      cpu:i>=0?mainCPU(sample.rows[i+1].seq,sample.rows[i].seq):null,
      calls:g.calls,triangles:g.tris,workerReplies:g.deliveries,
      mainCallback:rec(longest(main,callback+100,end-100)),gpuTask:rec(task),
      dawn:rec(longest(dawn,begin,end)),dxgi:rec(longest(present,begin,end)),
      lastPlacePaintMs:recent.length?round((before-Math.max(...recent.map(e=>e.ts)))/1000):null,
      blocked:g.marks.filter(m=>m[1].includes('blocked')),links:g.marks.filter(m=>m[1].startsWith('link')).length,
      gl:batches.slice(-2).map(b=>[b.t,b.draws,b.uploads,b.uses,b.glMs])};
  });
  const report={id,build:meta.build,visible:meta.visible,inputs:meta.inputs,draws:meta.draws,held:meta.held,native:meta.native,
    over50:meta.over50,missed:meta.missed,gl:meta.gl,dxgiSpans:present.length,deliveries:meta.deliveries,
    cpuFrames:sections.length,meanCPU,wall,submissions,workerBursts:describe(bursts),blocked:blocked.length,
    firstDraws:calls.filter(e=>e.name.startsWith('ultra:firstDraw-')).length,
    links:calls.filter(e=>e.name.startsWith('ultra:link-')).length,
    longDawn:dawn.filter(e=>e.dur>=50000).map(rec),windows};
  fs.writeFileSync(path.join(root,id+'-stalls.json'),JSON.stringify(report));
  console.table(windows.slice(0,6).map(w=>({at:w.at,ms:w.ms,between:w.between,pre:w.pre,composer:w.composer,
    cpu:w.mainCallback?.cpu,gpuTask:w.gpuTask?.wall,gpuCpu:w.gpuTask?.cpu,dawn:w.dawn?.wall,paint:w.lastPlacePaintMs})));
}
for(const id of process.argv.slice(2))trace(id);
