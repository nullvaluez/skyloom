// Keep the primary Paris series intact and show the cadence observed in each
// launch. A renderer's refresh estimate is a covariate, not a display-swap count.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.resolve(process.argv[2]),reports=process.argv.slice(3),read=f=>JSON.parse(fs.readFileSync(path.join(dir,f)));
assert.ok(reports.length);
const median=values=>{const x=[...values].sort((a,b)=>a-b);return (x[Math.floor((x.length-1)/2)]+x[Math.floor(x.length/2)])/2;};
const rounds=[];
for(const name of reports){
  const data=read(name);
  for(const run of data.routes.paris.runs){
    const raw=read(run.raw),rows=raw.rows.filter(r=>r.phase==='moving');
    assert.ok(rows.length>0&&rows.every(r=>r.activeTracks===66&&r.governor===0));
    const refresh=[...new Set(rows.map(r=>r.cadence?.refresh??r.refresh))].filter(Number.isFinite);
    rounds.push({series:name,order:run.sequence,arm:run.arm,raw:run.raw,refreshEstimatesHz:refresh,
      worldFps:run.moving.fps,p95Ms:run.moving.p95,rung:0,frameTarget:[...new Set(rows.map(r=>r.cadenceTruth?.inForce??r.target))],
      visibleModels:[run.routeCheck.visibleModelsAtStart,run.routeCheck.visibleModelsAtEnd],triangles:run.triangles.median});
  }
}
const groups={};
for(const r of rounds){const k=r.refreshEstimatesHz.join('/');(groups[k]??={off:[],on:[]})[r.arm].push(r);}
const describe=x=>x.length?{boots:x.length,medianFps:median(x.map(v=>v.worldFps)),medianP95Ms:median(x.map(v=>v.p95Ms))}:null;
const result={method:'Group the original and supplemental runs by the refresh estimate the renderer published in its moving window. Fixed High and 66 active contacts in each sample. Observational grouping cannot establish why the host cadence changed.',
  rounds,byObservedRefresh:Object.fromEntries(Object.entries(groups).map(([hz,v])=>[hz,{off:describe(v.off),on:describe(v.on)}]))};
fs.writeFileSync(path.join(dir,'inspection/paris-run-cadence.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result.byObservedRefresh));
