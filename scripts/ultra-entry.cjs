// Diagnostic only. Start after the loading hold clears, before the first
// measured flight window. Keep full trace data local, return a small index.
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');

// Install before the page creates GL or worker objects. This is deliberately
// absent from flight timings. Limit marks to one per category per frame,
// except for first uses, canvas reallocations and slow synchronous calls.
function markFirstUse() {
  const ids = new WeakMap(), seen = new WeakSet(), contexts = new WeakMap();
  let serial = 0, frame = 0;
  const stream=window.ultraTraceEvents={workers:[],batches:[]};
  let batch;
  const last = new Map();
  function mark(name, force = false) {
    if (!window.audit?.tracing || (!force && last.get(name) === frame)) return;
    last.set(name, frame);
    performance.mark('ultra:' + name);
  }
  requestAnimationFrame(function next() {
    frame++;
    batch=null;
    requestAnimationFrame(next);
  });
  const proto = WebGL2RenderingContext.prototype;
  for (const method of ['linkProgram','useProgram','bufferData','bufferSubData','texImage2D','texSubImage2D',
    'texStorage2D','texImage3D','texSubImage3D','drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']) {
    const orig = proto[method];
    proto[method] = function(...args) {
      if (method === 'linkProgram') {
        ids.set(args[0], ++serial);
        seen.delete(args[0]);
        mark('link-' + serial,true);
      } else if (method === 'useProgram') contexts.set(this, args[0]);
      else if (method.startsWith('draw')) {
        const program = contexts.get(this);
        if (program && !seen.has(program)) {
          seen.add(program);
          mark('firstDraw-' + ids.get(program));
        }
        mark('draw');
      } else mark(method);
      if (!window.audit?.tracing) return orig.apply(this,args);
      const start = performance.now();
      if (!batch) stream.batches.push(batch={t:start,draws:0,uploads:0,uses:0,glMs:0});
      if(method.startsWith('draw'))batch.draws++;
      else if(method==='useProgram')batch.uses++;
      else if(method!=='linkProgram')batch.uploads++;
      const result = orig.apply(this,args);
      const dt = performance.now()-start;
      batch.glMs+=dt;
      if (dt > 4) mark(method+'-blocked-'+Math.round(dt)+'ms',true);
      return result;
    };
  }
  for (const name of ['width','height']) {
    const proto=HTMLCanvasElement.prototype, desc=Object.getOwnPropertyDescriptor(proto,name);
    Object.defineProperty(proto,name,{...desc,set(v){
      mark('canvas-'+name+'-'+v,true);
      desc.set.call(this,v);
    }});
  }
  window.Worker = class extends Worker {
    constructor(...args) {
      super(...args);
      const id = ++serial;
      this.addEventListener('message',()=>{
        if(window.audit?.tracing) stream.workers.push(performance.now());
        mark('worker-'+id);
      });
    }
  };
}

module.exports = async function entryTrace(page, cdp, dir, id, moving=false) {
  const marker='ultra-entry-start';
  const file=path.join(dir,id+'-entry.trace.json');
  await cdp.send('Tracing.start',{
    categories:'toplevel,blink.user_timing,devtools.timeline,v8,gpu,benchmark,latencyInfo,disabled-by-default-devtools.timeline,disabled-by-default-v8.cpu_profiler',
    transferMode:'ReturnAsStream',
    options:'record-as-much-as-possible',
  });
  const start=await page.evaluate(({name,moving})=>{
    window.audit.tracing=true;
    window.audit.phase=moving?'flight':'park';
    const entry=performance.mark(name);
    return entry.startTime;
  },{name:marker,moving});
  if(moving){
    await page.waitForTimeout(3000);await page.keyboard.down('ArrowRight');await page.waitForTimeout(1650);await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(3300);await page.keyboard.down('ArrowLeft');await page.waitForTimeout(1600);await page.keyboard.up('ArrowLeft');
    await page.waitForTimeout(11450);
  }else await page.waitForTimeout(12000);
  const sample=await page.evaluate(()=>{
    window.audit.tracing=false;
    window.audit.phase='end';
    performance.mark('ultra-entry-end');
    const {rows,inputs,long,telemetry}=window.audit;
    return {rows:rows.filter(r=>r.draw),held:rows.filter(r=>!r.draw).length,inputs,long,telemetry,
      ...window.ultraTraceEvents,end:performance.now(),gl:window.__flyComposer.renderer.getContext().getError()};
  });
  const completed=once(cdp,'Tracing.tracingComplete');
  await cdp.send('Tracing.end');
  const [{ stream, dataLossOccurred }]=await completed;
  const fd=fs.openSync(file,'wx');
  try {
    let done=false;
    while(!done){
      const {data,base64Encoded,eof}=await cdp.send('IO.read',{handle:stream,size:1024*1024});
      fs.writeFileSync(fd,base64Encoded?Buffer.from(data,'base64'):data);
      done=eof;
    }
  } finally { fs.closeSync(fd); await cdp.send('IO.close',{handle:stream}); }
  if(dataLossOccurred)throw Error('Incomplete diagnostic trace');
  const events=JSON.parse(fs.readFileSync(file,'utf8')).traceEvents;
  const stamp=events.find(e=>e.name===marker && e.cat?.includes('user_timing'));
  if(!stamp||sample.rows.length<2)throw Error('No usable trace marker or draws');
  const names=new Map(events.filter(e=>e.name==='thread_name').map(e=>[e.pid+'/'+e.tid,e.args.name]));
  const round=n=>Math.round(n*100)/100;
  const intervals=sample.rows.slice(1).map((r,i)=>{
    const prev=sample.rows[i].end;
    return {at:round(prev-start),duration:round(r.end-prev),between:round(r.start-prev),calls:r.calls,tris:r.tris,
      before:round(r.compStart-r.start),composer:round(r.compEnd-r.compStart),after:round(r.end-r.compEnd)};
  }).sort((a,b)=>b.duration-a.duration);
  const all=intervals.splice(Math.max(5,intervals.filter(r=>r.duration>50).length));
  const tasks=events.filter(e=>e.ph==='X'&&e.dur>=2000);
  const marks=events.filter(e=>e.pid===stamp.pid && e.name.startsWith('ultra:') && e.cat?.includes('user_timing'));
  for(const gap of intervals){
    const begin=stamp.ts+gap.at*1000,end=begin+gap.duration*1000;
    const overlaps=tasks.filter(e=>e.ts<end && e.ts+e.dur>begin)
      .sort((a,b)=>b.dur-a.dur);
    const record=e=>({name:e.name,thread:names.get(e.pid+'/'+e.tid)||e.tid,
      ms:round(e.dur/1000),cpuMs:e.tdur==null?null:round(e.tdur/1000),at:round((e.ts-stamp.ts)/1000)});
    const main=e=>e.pid===stamp.pid && e.tid===stamp.tid;
    const from=start+gap.at,until=from+gap.duration;
    gap.deliveries=sample.workers.filter(t=>t>=from&&t<until).length;
    gap.batches=sample.batches.filter(b=>b.t>=from-50&&b.t<until).map(b=>({...b,t:round(b.t-from),glMs:round(b.glMs)}));
    gap.gpuTasks=overlaps.filter(e=>names.get(e.pid+'/'+e.tid)==='CrGpuMain').slice(0,5).map(record);
    gap.marks=marks.filter(e=>e.ts>=begin-100000 && e.ts<=end)
      .map(e=>[round((e.ts-begin)/1000),e.name.slice(6)]);
    gap.workers=overlaps.filter(e=>names.get(e.pid+'/'+e.tid)?.includes('Worker')).slice(0,4).map(record);
    gap.main=overlaps.filter(main).slice(0,10).map(record);
    gap.other=overlaps.filter(e=>!main(e)).slice(0,6).map(record);
    // Top-level task names repeat down Chrome's task stack. Keep nested
    // command names as well so a long raster flush is not lost to truncation.
    gap.gpu=overlaps.filter(e=>names.get(e.pid+'/'+e.tid)==='CrGpuMain' &&
      /Raster|Graphite|WebGL|GLES|Compile|LinkProgram|SwapBuffers|Present/.test(e.name)).slice(0,8).map(record);
    gap.longTasks=sample.long.filter(([t,ms])=>t-start < gap.at+gap.duration && t+ms-start>gap.at)
      .map(([t,ms])=>[round(t-start),ms]);
  }
  const frames=sample.telemetry.filter(t=>t.t>=start);
  const native=frames.length>0&&frames.every(t=>t.dpr===1.5&&t.rung===0&&!t.hidden&&!t.waiting);
  const inputs=sample.inputs.map(e=>({code:e.code,name:e.name,at:round(e.t-start),delivery:round(e.received-e.t),
    draw:round(sample.rows.find(r=>r.start>=e.received)?.end-e.t)}));
  fs.writeFileSync(path.join(dir,id+'-entry-rows.json'),JSON.stringify({start,stamp:stamp.ts,...sample}),{flag:'wx'});
  return {file:path.basename(file),marks:marks.length,seconds:round((sample.end-start)/1000),draws:sample.rows.length,
    moving,native,held:sample.held,inputs,deliveries:sample.workers.length,over50:intervals.filter(r=>r.duration>50).length,
    missed:[...intervals,...all].filter(r=>r.duration>16.67).length,
    rendererThread:names.get(stamp.pid+'/'+stamp.tid),gl:sample.gl,intervals};
};
module.exports.markFirstUse=markFirstUse;
