const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {inspect,describe}=require('./motion-summary.cjs');
const read=id=>JSON.parse(fs.readFileSync(path.join(__dirname,'raw',id+'.json'),'utf8'));
const round=n=>Math.round(n*100)/100;
function allocations(id,dir){
  const {head,samples}=read(id+'-alloc'), totals=new Map(), code=new Map();
  const run=inspect(id);
  let fromCompile=0, harness=0;
  const visit=(node,stack,compile=false,local=false)=>{
    const {url,functionName,lineNumber,columnNumber}=node.callFrame;
    const file=url.split('/_next/')[1]?.split('?')[0];
    compile||=functionName.includes('onBeforeCompile');
    if(file)local=false;
    else if(lineNumber>=0)local=true;
    if(compile)fromCompile+=node.selfSize;
    if(local)harness+=node.selfSize;
    const name=(functionName||'anonymous')+'@'+(file?file.split('/').at(-1):lineNumber<0?'native':'injected')+':'+(lineNumber+1)+':'+columnNumber;
    if(node.selfSize){
      if(!totals.has(name))totals.set(name,{name,bytes:0,file,lineNumber,columnNumber,caller:'',high:0});
      const item=totals.get(name);
      item.bytes+=node.selfSize;
      if(item.high<node.selfSize){
        item.high=node.selfSize;
        item.caller=stack.slice(-4).map(s=>s.split('@')[0]).join(' > ');
      }
    }
    for(const c of node.children)visit(c,[...stack,name],compile,local);
  };
  visit(head,[]);
  const rows=[...totals.values()].sort((a,b)=>b.bytes-a.bytes);
  const total=rows.reduce((a,t)=>a+t.bytes,0), per=n=>round(n/1024/(run.intervals+1));
  const sites=rows.slice(0,24).map(({bytes,name,file,lineNumber,columnNumber,caller})=>{
    let excerpt;
    if(dir&&file&&/^static\/[a-zA-Z0-9_./-]+\.js$/.test(file)&&!file.includes('..')){
      if(!code.has(file))code.set(file,fs.readFileSync(path.join(dir,file),'utf8').split('\n'));
      const line=code.get(file)[lineNumber];
      excerpt=line?.slice(Math.max(0,columnNumber-16),columnNumber+116);
    }
    return {KiB:per(bytes),pct:round(100*bytes/total),name,caller,excerpt};
  });
  return {id,build:run.build,draws:run.intervals+1,samples:samples.length,KiB:per(total),
    compileKiB:per(fromCompile),injectedKiB:per(harness),sites};
}
function collections(id){
  const {events,anchor}=read(id+'-gc'),d=read(id);
  const rows=d.rows.filter(r=>r.phase==='flight');
  if(rows.length)inspect(id);
  const draws=rows.length||d.phases.flight.stop.scene.main-d.phases.flight.first.main;
  assert.ok(draws>0&&!d.glError);
  const stamp=anchor.ts-1000*anchor.args.data.startTime;
  assert.ok(Number.isFinite(stamp));
  const report={id,build:d.build,draws,observed:rows.length>0};
  for(const key of ['MinorGC','MajorGC']){
    const list=events.filter(e=>e.name===key);
    if(!list.length)continue;
    const durations=list.map(e=>e.dur/1000);
    const largest=list.sort((a,b)=>b.dur-a.dur).slice(0,6).map(e=>{
      const t=(e.ts-stamp)/1000;
      const i=rows.findIndex(r=>r.end>=t);
      return {at:round(t-d.phases.flight.t),wall:round(e.dur/1000),cpu:e.tdur==null?null:round(e.tdur/1000),
        gap:i>0?round(rows[i].end-rows[i-1].end):null};
    });
    const reclaimed=list.reduce((total,e)=>total+e.args.usedHeapSizeBefore-e.args.usedHeapSizeAfter,0);
    report[key]={...describe(durations),msPer1000:round(durations.reduce((a,v)=>a+v,0)*1000/draws),
      netFreedKiBPerDraw:round(reclaimed/1024/draws),largest};
  }
  return report;
}
if(require.main===module)for(const id of process.argv.slice(2)){
  assert.match(id,/^[a-z0-9_-]+$/);
  console.log(id.endsWith('alloc')?allocations(id,process.env.FLY_BUILD_DIR):collections(id));
}
module.exports={allocations,collections};
