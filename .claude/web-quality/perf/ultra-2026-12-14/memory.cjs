// Separate ordinary-player runs. No CPU sampler, per-call hooks or sync
// transfers during motion. Sampled allocation sizes are estimates.
const {once}=require('node:events');
const assert=require('node:assert/strict');
exports.start=async (cdp,mode)=>{
  if(mode==='alloc'){
    await cdp.send('HeapProfiler.enable');
    await cdp.send('HeapProfiler.startSampling',{samplingInterval:65536,
      includeObjectsCollectedByMajorGC:true,includeObjectsCollectedByMinorGC:true});
  }else{
    assert.equal(mode,'gc');
    await cdp.send('Tracing.start',{categories:'-*,v8,blink.user_timing,disabled-by-default-v8.gc',
      options:'record-as-much-as-possible',transferMode:'ReturnAsStream'});
    await cdp.send('Runtime.evaluate',{expression:"performance.mark('ultra-gc-start').startTime"});
  }
};
exports.finish=async(cdp,mode,save)=>{
  if(mode==='alloc'){
    save('-alloc.json',(await cdp.send('HeapProfiler.stopSampling')).profile);
    await cdp.send('HeapProfiler.disable');
    return;
  }
  await cdp.send('Runtime.evaluate',{expression:"performance.mark('ultra-gc-stop').startTime"});
  const complete=once(cdp,'Tracing.tracingComplete');
  await cdp.send('Tracing.end');
  const [{stream,dataLossOccurred}]=await complete;
  assert.ok(!dataLossOccurred);
  let json='';
  try{
    for(;;){
      const {data,eof,base64Encoded}=await cdp.send('IO.read',{handle:stream,size:1048576});
      json+=base64Encoded?Buffer.from(data,'base64').toString():data;
      if(eof)break;
    }
  }finally{await cdp.send('IO.close',{handle:stream})}
  const all=JSON.parse(json).traceEvents;
  const anchor=all.find(e=>e.name==='ultra-gc-start');
  assert.ok(anchor);
  const main=all.filter(e=>e.pid===anchor.pid&&e.tid===anchor.tid);
  const end=main.find(e=>e.name==='ultra-gc-stop');
  assert.ok(end);
  const events=main.filter(e=>e.ph==='X'&&e.ts>=anchor.ts&&e.ts<end.ts&&/GC|Scavenge|MarkCompact/.test(e.name));
  assert.ok(events.length);
  save('-gc.json',{anchor,end,events});
};
