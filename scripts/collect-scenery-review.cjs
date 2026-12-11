// Rebuild the review record from completed, matched production flights.
// Screenshot and timing runs must be independent. Keep the raw JSON locally.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const root = path.resolve('.graphics-review/flight-throughput');
const depth=process.argv[2]==='--depth';
const out = path.resolve('docs/reviews/world-detail',depth?'depth':'.');
const inputs=process.argv.slice(depth?3:2);
const platesOnly=inputs[0]==='--captures-only';
if(platesOnly)inputs.shift();
const scenes=depth?[['blocks','high','paris-blocks'],['midtown','high','midtown'],['creek','high','alum-creek']]:
  [['seine','high'],['ohio','ultra']];
const timings=inputs.slice(2*scenes.length);
assert.ok(platesOnly ? inputs.length===2*scenes.length : timings.length>=2 && timings.length%2===0,
  'Supply two screenshot labels per location, then paired timing labels in run order');
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const proof={schema:1, captures:{}, flights:[]};
if(depth)proof.flags={before:'SCENERY_DETAIL',after:'SCENERY_DEPTH'};
const round = n => Math.round(n*100)/100;
function run(label,tier,kind) {
  assert.match(label,/^[\w-]+$/);
  const dir=path.join(root,label,tier,kind);
  const r=read(path.join(dir,'report.json'));
  assert.equal(r.preset,tier); assert.equal(r.kind,kind);
  assert.deepEqual(r.errors,[]);
  const meta={build:r.served.buildId,browser:r.browser,gpu:r.gpu,viewport:r.viewport,dpr:r.served.devicePixelRatio};
  if(proof.environment)assert.deepEqual(meta,proof.environment,'Mismatched build, machine or viewport');
  else proof.environment=meta;
  const enabled=depth ? r.served.flags.SCENERY_DEPTH===true : r.served.flags.SCENERY_DETAIL;
  assert.equal(typeof enabled,'boolean');
  if(depth)assert.equal(r.served.flags[enabled?proof.flags.after:proof.flags.before],true);
  const moving=r.rows.filter(row=>row.phase==='moving');
  if(depth && kind==='pixels') {
    assert.ok(r.rows.some(row=>row.phase==='stationary'));
    assert.ok(r.rows.every(row=>row.governor===0));
    return {r,dir,enabled};
  }
  assert.ok(moving.length>=15 && moving.every(row=>row.governor===0));
  const mean=k=>Math.round(moving.reduce((sum,row)=>sum+row[k],0)/moving.length);
  return {r,dir,enabled,calls:mean('calls'),triangles:mean('triangles')};
}

async function compare(name,tier,route,before,after) {
  let reference;
  for(const [label,armed] of [[before,false],[after,true]]) {
    const {dir,r,enabled}=run(label,tier,'pixels');
    assert.equal(enabled,armed);
    const v=read(path.join(dir,'view.json'));
    if(depth){
      assert.equal(r.routeName,route);
      assert.equal(v.detail.ready,v.detail.grid**2);
      assert.equal(v.detail.failures,0);
      assert.equal(v.detail.missingPhoto,0);
      assert.equal(!!v.district,armed);
      if(armed){
        assert.ok(v.district.peakTriangles<=18000);
        if(name==='blocks')assert.ok(v.district.profiles>0 && v.district.dormers>0);
        if(name==='midtown')assert.ok(v.district.units>0);
      }
    }
    const view={camera:v.camera,origin:v.origin,fov:v.fov,position:v.position,sun:v.sun};
    if(reference){
      assert.deepEqual(r.route,reference.route);
      for(const k in view) {
        if (k==='fov') {
          // The live speed lens eases by dt even while the pose is held.
          // Express the residual as actual projected displacement at the edge.
          const rad=Math.PI/360;
          const pixels=r.viewport.width*.5*Math.abs(1-Math.tan(reference.view.fov*rad)/Math.tan(view.fov*rad));
          assert.ok(pixels<1,name+' lens moved a pixel or more');
          reference.lensDeltaAtEdgePx=round(pixels);
          continue;
        }
        const a=[view[k]].flat(), b=[reference.view[k]].flat();
        assert.ok(a.length===b.length && a.every((n,i)=>Math.abs(n-b[i])<.0001),name+' camera '+k);
      }
      assert.equal(v.detail.ready,v.detail.grid**2);
      assert.equal(v.detail.failures,0);
    } else {
      if(!depth)assert.equal(v.detail,undefined);
      reference=proof.captures[name]={tier,route:r.route,view};
    }
    const arm=armed?'after':'before';
    const filename=name+'-'+arm+'.webp';
    // Same dimensions and full HUD, no crop or edits.
    await sharp(path.join(dir,'cockpit.png')).webp({quality:96,effort:5}).toFile(path.join(out,filename));
    const canopy=v.canopy;
    reference[arm]={filename,fov:v.fov,detail:v.detail,district:v.district,canopy:canopy && {near:canopy.near,far:canopy.far,triangles:canopy.triangles}};
  }
}
async function main(){
  fs.mkdirSync(out,{recursive:true});
  for(const [name,tier,route] of scenes)await compare(name,tier,route,inputs.shift(),inputs.shift());
  if(platesOnly){
    // A still-only review should never erase an existing timing record.
    const record=path.join(out,'measurements.json');
    if(!fs.existsSync(record))fs.writeFileSync(record,JSON.stringify(proof,null,2)+'\n');
    return;
  }
  for(const label of timings){
    const {r,enabled,calls,triangles}=run(label,'high','timing');
    assert.ok(r.playerCounters && r.timingStart.cloudsSubmitted && r.timingEnd.cloudsSubmitted);
    assert.equal(r.routeName,'paris');
    if(proof.route)assert.deepEqual(r.route,proof.route);
    else proof.route=r.route;
    const {moving,stationary}=r.summary;
    assert.ok(moving.durationMs>23500 && moving.durationMs<25000);
    assert.equal(!!r.timingEnd.worldDetail,depth||enabled);
    const delta=(name,key)=>(r.timingEnd[name]?.[key]??0)-(r.timingStart[name]?.[key]??0);
    proof.flights.push({enabled,stationaryFps:stationary.fps,movingFps:moving.fps,p50:round(moving.p50),p95:round(moving.p95),
      p99:round(moving.p99),worst:round(moving.worst),over50:moving.over50,over100:moving.over100,
      intervals:moving.intervals,durationMs:round(moving.durationMs),calls,triangles,
      startSharp:r.timingStart.terrainSharp,endSharp:r.timingEnd.terrainSharp,
      startTiles:r.timingStart.visibleTileModels.length,endTiles:r.timingEnd.visibleTileModels.length,
      startGeo:r.timingStart.geo,endGeo:r.timingEnd.geo,
      detail:r.timingEnd.worldDetail,farShadowRefreshes:delta('worldShadows','drawsRequested'),
      farShadowReuses:delta('worldShadows','reused'),mirrorCaptures:delta('reflections','captures'),
      mirrorReuses:delta('reflections','reused')});
  }
  const {flights}=proof;
  for(let i=0;i<flights.length;i+=2)assert.notEqual(flights[i].enabled,flights[i+1].enabled);
  fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify(proof,null,2)+'\n');
  console.table(flights.map(({enabled,movingFps,p95,calls,triangles})=>({enabled,movingFps,p95,calls,triangles})));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
