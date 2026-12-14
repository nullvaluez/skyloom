// Diagnostic only. Replay a just-completed moving snapshot in the SAME JS
// task. A second page with timed network replies could consume a different
// worker result, LOD, or traffic sample. Here all arms see the very same
// uploads, live contacts, matrices and clock. Never count these as game frames.
function recordArrivals() {
  const tape = window.motionTape = { traffic:[], tiles:[], workers:[], poses:[], samples:[] };
  const stamp = () => [performance.now(), window.audit?.rows.length ?? 0];
  let worker = 0;
  window.Worker = class extends Worker {
    constructor(...args) {
      super(...args);
      const id=++worker;
      this.addEventListener('message',e=>{
        const d=e.data;
        tape.workers.push([...stamp(),id,d?.id??null,d?.type??null,d?.key??d?.value?.key??null]);
      });
    }
  };
  // This observer does not intercept, reorder or throttle tile downloads.
  new PerformanceObserver(list=>{
    for (const r of list.getEntries()) {
      const url=new URL(r.name);
      if (url.origin!==location.origin || /tile|terrain|imagery/.test(url.pathname))
        tape.tiles.push([r.responseEnd,url.hostname+url.pathname,r.decodedBodySize]);
    }
  }).observe({type:'resource',buffered:true});
  const json=Response.prototype.json;
  Response.prototype.json=async function() {
    const data=await json.call(this);
    if (this.url && new URL(this.url).pathname==='/api/aircraft') {
      tape.traffic.push([...stamp(),this.status,structuredClone(data)]);
    }
    return data;
  };
}

function installMotion({period}) {
  const rt=window.__fly, api=window.__flyUltraReview, composer=window.__flyComposer;
  let world=rt.engine.object;
  while(world.parent)world=world.parent;
  const state=world.__r3f.root.getState(), renderer=state.gl, main=renderer.__flyMainDraw;
  if (!api?.get() || !rt.traffic || composer.renderer!==renderer) throw Error('Review handles missing');
  const subs=state.internal.subscribers.filter(s=>[-.9,-.5,1].includes(s.priority));
  if (subs.map(s=>s.priority).join()!=='-0.9,-0.5,1') throw Error('Unexpected render chain');
  const tape=window.motionTape, realNow=performance.now.bind(performance);
  const grains=composer.passes.flatMap(p=>[...(p.effects||[])]).filter(e=>e.name==='FilmGrade');
  const view=state.camera, lod=rt.engine.map;
  // A streamed object's JS shape is a launch-time property. A second draw
  // cannot rewind that history. Use independent launches for its CPU cost.
  const singles=Object.keys(api.paths).filter(k=>api.paths[k] && !['contacts','trails','mask','preflight','place','glsl','raster'].includes(k));
  const variants=api.select && singles.length>1 ? [...singles,'all'] : ['all'];
  let last=-Infinity;
  const info=renderer.info.render;
  let list;
  const descriptions=new Map();
  function explain(entries,index) {
    const start=Math.max(0,Math.floor(index/9)-2)*9;
    const rows=[];
    for(let j=start;j<Math.min(start+45,entries.length);j+=9){
      const [cam,id,geo,mat,first,count,groupAt,groupN,instances]=entries.slice(j,j+9);
      rows.push({cam,id,geo,mat,first,count,groupAt,groupN,instances,object:descriptions.get(id)});
    }
    return rows;
  }
  const direct=renderer.renderBufferDirect;
  function record(camera,scene,geometry,material,object,group) {
    const range=geometry.drawRange;
    if(range.count&&(!object.isInstancedMesh||object.count)){
      if(!descriptions.has(object.id))descriptions.set(object.id,[object.type,object.name,object.parent?.name,material.type,material.name]);
      list.push(camera.id,object.id,geometry.id,material.id,range.start,range.count,group?.start,group?.count,object.count);
    }
    return direct.apply(this,arguments);
  }
  function measure(name) {
    api.set(name!=='control');
    if (api.select && name!=='control') api.select(name);
    const before=main.frames, calls=info.calls, tris=info.triangles, stats={...api.stats};
    let seed=3;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for (const grain of grains) grain.frame=0;
    const start=realNow();
    for(const s of subs)s.ref.current(state,0,undefined);
    const ms=realNow()-start;
    const delta=Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,api.stats[k]-v]));
    return {name,ms,completed:main.frames-before,calls:info.calls-calls,tris:info.triangles-tris,delta};
  }
  window.replaySnapshot=row=>{
    if(!row.draw||row.phase!=='flight'||tape.failure)return;
    const pose={t:row.end,seq:row.seq,arrivals:[tape.workers.length,tape.traffic.length,tape.tiles.length],
      camera:[...view.matrixWorld.elements,...view.projectionMatrix.elements],pos:rt.flight.pos.toArray(),
      sun:[rt.sun?.sinEl,rt.sun?.az],tracks:rt.traffic.items.length,z:rt.terraStats?.camTileZ,
      tiles:rt.satBuildings?.stats?.ready,sharp:!!rt.terraStats?.sharp,triangles:row.tris};
    tape.poses.push(pose);
    if(row.end-last<period)return;
    last=row.end;
    const time=realNow(), date=Date.now(), saved=[performance.now,Date.now,Math.random,lod.autoUpdate];
    const grainFrames=grains.map(g=>g.frame);
    const sample={seq:row.seq,rows:[]};
    try {
      // Gameplay has already performed the full LOD update for this tick.
      // Never advance it a second time during the diagnostic subrenders.
      performance.now=()=>time;
      Date.now=()=>date;
      lod.autoUpdate=false;
      const i=tape.samples.length, variant=variants[i%variants.length];
      const pair=Math.floor(i/variants.length);
      // First two replays calibrate the reference. Alternate the timed pair
      // independently for every enabled path, with both orders represented.
      const order=pair%2 ? [variant,'control'] : ['control',variant];
      let reference;
      descriptions.clear();
      renderer.renderBufferDirect=record;
      try {
        for(const name of ['control','control',variant]) {
          list=[];
          const result=measure(name);
          if(name==='control')sample.rows.push(result);
          if(!reference)reference=list;
          else if(!list.length || list.length!==reference.length || list.some((v,j)=>v!==reference[j])){
            const differs=list.findIndex((v,j)=>v!==reference[j]);
            const index=differs<0?Math.min(reference.length,list.length):differs;
            const changed=list;
            const diagnostic={name,index,refCount:reference.length/9,newCount:changed.length/9,
              ref:explain(reference,index),test:explain(changed,index),result};
            // A following control distinguishes state drift between duplicate
            // renders from a change specific to the selected path. Fail both.
            list=[];
            diagnostic.after=measure('control');
            diagnostic.post=explain(list,index);
            diagnostic.postMatchesReference=list.length===reference.length&&list.every((v,j)=>v===reference[j]);
            diagnostic.postMatchesTest=list.length===changed.length&&list.every((v,j)=>v===changed[j]);
            sample.mismatch=diagnostic;
            throw Error('Ordered nonempty submissions changed on '+name);
          }
        }
      } finally {renderer.renderBufferDirect=direct;}
      for(const name of order)sample.rows.push(measure(name));
      const [ref,again,...timed]=sample.rows;
      if(sample.rows.some(r=>r.completed!==1))throw Error('A replay was held');
      if(!ref.tris || !ref.calls || ref.tris!==again.tris || ref.calls!==again.calls)throw Error('Control did not reproduce itself');
      // r185 counts zero-index draws as calls. Account for precisely the
      // marked empty calls after verifying every nonempty range in order.
      if(timed.some(r=>r.tris!==ref.tris || r.calls+r.delta.empty!==ref.calls))throw Error('Workload changed between arms');
      if(renderer!==window.__flyComposer.renderer || view.matrixWorld.elements.some((v,j)=>v!==pose.camera[j]) ||
          view.projectionMatrix.elements.some((v,j)=>v!==pose.camera[16+j]) || rt.traffic.items.length!==pose.tracks ||
          rt.terraStats?.camTileZ!==pose.z || rt.satBuildings?.stats?.ready!==pose.tiles)throw Error('Snapshot changed');
    } catch(e) {tape.failure={seq:row.seq,message:e.message};}
    finally {
      [performance.now,Date.now,Math.random,lod.autoUpdate]=saved;
      grains.forEach((grain,j)=>{grain.frame=grainFrames[j]});
      api.set(true);
      tape.samples.push(sample);
    }
  };
}

function reportMotion(tape,stats) {
  const byPath={};
  for(const {rows} of tape.samples) {
    const [ref,again,a,b]=rows;
    if(!b)continue;
    const [control,test]=a.name==='control'?[a,b]:[b,a];
    const data=byPath[test.name]??={pairs:[],control:[],test:[],noise:[],counters:{},first:0};
    data.control.push(control.ms);data.test.push(test.ms);
    data.pairs.push(control.ms-test.ms);data.noise.push(ref.ms-again.ms);
    if(a===test)data.first++;
    for(const [key,value] of Object.entries(test.delta))data.counters[key]=(data.counters[key]||0)+value;
  }
  for(const data of Object.values(byPath)) {
    for(const k of ['control','test','pairs','noise'])data[k]=stats(data[k]);
  }
  return {poses:tape.poses.length,tiles:tape.tiles.length,workers:tape.workers.length,replies:tape.traffic.length,
    traffic:stats(tape.poses.map(p=>p.tracks)),samples:tape.samples.length,byPath,failure:tape.failure};
}
module.exports={recordArrivals,installMotion,reportMotion};
