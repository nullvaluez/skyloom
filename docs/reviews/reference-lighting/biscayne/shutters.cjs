// Verify frame zero in every evidence arm, including the repeated controls and
// explicitly disabled final build, without invoking a renderer or transcoder.
// FLY_BISCAYNE_REVIEW_DIR=... node docs/reviews/reference-lighting/biscayne/shutters.cjs
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const dir=path.resolve(process.env.FLY_BISCAYNE_REVIEW_DIR||'.graphics-review/biscayne-lighting-v2');
const scenes=['daylight','broken','sunset','airliner','overhead','edge','sunline'],arms=['before','repeat','after','off'];
const load=(...parts)=>JSON.parse(fs.readFileSync(path.join(dir,...parts),'utf8'));
const digest=(...parts)=>crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,...parts))).digest('hex');
const dist=(a,b)=>Math.hypot(...a.map((v,j)=>v-b[j]));
const quat=(a,b)=>2*Math.acos(Math.min(1,Math.abs(a.reduce((n,v,j)=>n+v*b[j],0)/(Math.hypot(...a)*Math.hypot(...b)))))*180/Math.PI;
const camera=t=>t.camera.map((v,j)=>v+t.origin[j]);
const out={method:'Compare the first native shutter from four independent game boots. Uniform checks read the linked terrain/water material when present. The separate vector water material need not be drawn at this location.',scenes:{}};
for(const id of scenes){
  const files=arms.map(arm=>[arm,load(arm,id,'manifest.json'),load(arm,id,'track.json')]);
  const a=files[0][1],x=files[0][2][0],rows={};
  for(const [arm,m,track] of files){
    assert.ok(m.complete&&m.first.terrainSharp&&!m.first.worldLoading);const y=track[0];
    assert.deepEqual(m.first.buffer,a.first.buffer);
    assert.equal(m.first.visuals,'enhanced');assert.equal(m.first.map,'satellite');assert.equal(m.first.quality,'high');
    assert.equal(m.first.aircraft,a.first.aircraft);assert.equal(m.first.livery,a.first.livery);assert.equal(m.first.cameraMode,a.first.cameraMode);
    assert.deepEqual(m.first.weather,a.first.weather);assert.deepEqual(y.cmd,x.cmd);
    const differences={positionWorldUnits:dist(y.position,x.position),cameraWorldUnits:dist(camera(y),camera(x)),cameraAngleDeg:quat(x.quaternion,y.quaternion),
      fovDeg:Math.abs(x.fov-y.fov),sunAzRad:Math.abs(x.sun[0]-y.sun[0]),sunSinElevation:Math.abs(x.sun[1]-y.sun[1]),windMps:dist(x.wind,y.wind),cloudDrift:dist(x.cloudDrift,y.cloudDrift),
      cloudPhase:dist(x.cloudPhase,y.cloudPhase),earthSeconds:Math.abs(x.waveTime-y.waveTime),visualSeconds:Math.abs(x.waterTime-y.waterTime)};
    assert.ok(differences.positionWorldUnits<.01&&differences.cameraWorldUnits<.01&&differences.cameraAngleDeg<.02&&differences.fovDeg<.02&&differences.sunAzRad<.0006&&differences.sunSinElevation<.0006&&differences.windMps<.001&&differences.cloudDrift<.03&&differences.cloudPhase<.04&&differences.earthSeconds<1e-6&&differences.visualSeconds<1e-6);
    assert.equal(digest(arm,id,'still.png'),m.stillSha256);assert.equal(digest(arm,id,'track.json'),m.trackSha256);
    if(arm==='off'||arm==='after'){
      const on=arm==='after';assert.deepEqual(m.first.pins,{Light:on,Surfaces:on,Clouds:on});
      assert.ok(m.first.cloudExecution.needsSwap&&m.first.cloudExecution.warm.status==='ready');
      assert.equal(m.first.activeMarch.visibleBank,on);assert.equal(m.first.activeMarch.interior,on);assert.equal(m.first.activeMarch.casterBank,on);
    }
    const observed={};
    for(const [field,expected] of [['uEarthTime','waveTime'],['uWaterTime','waterTime']]){
      const samples=track.flatMap(t=>(t.observedShaderTime?.[field]||[]).map(value=>Math.abs(value-t[expected])));
      if(samples.length){const maxSeconds=Math.max(...samples);assert.ok(maxSeconds<1e-6);observed[field]={samples:samples.length,maxSeconds};}
    }
    rows[arm]={build:m.build,nativeSha256:m.stillSha256,trackSha256:m.trackSha256,firstFrame:differences,observedClockAgreement:observed,visibleTerrain:m.first.visibleTileModels.length,
      commonVisibleIDs:m.first.visibleTileModels.filter(k=>a.first.visibleTileModels.includes(k)).length,pins:m.first.pins??null,compiled:m.first.compiledTags??null,cloudWarm:m.first.cloudExecution?.warm??null};
  }
  assert.equal(rows.before.build,rows.repeat.build);assert.equal(rows.after.build,rows.off.build);
  out.scenes[id]=rows;
}
fs.writeFileSync(path.join(dir,'compare','shutters.json'),JSON.stringify(out,null,2)+'\n');
console.log('Verified all '+(arms.length*scenes.length)+' native frame-zero files and available per-frame water shader clocks.');
