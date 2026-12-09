// Link the qualitative review to the artifacts that actually ran.
// node finish-evidence.cjs REVIEW_DIRECTORY BUILD_SOURCE_RECEIPT [COMPACT_RESULTS_PATH]
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const dir=path.resolve(process.argv[2]), read=p=>JSON.parse(fs.readFileSync(path.join(dir,p)));
const write=(p,d)=>fs.writeFileSync(path.join(dir,p),JSON.stringify(d,null,2)+'\n');
const digest=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,p))).digest('hex');
const align=read('compare/alignment.json'),play=read('inspection/playback.json'),timing=read('timing.json');
const phone=read('checks/phone-emulation/report.json'),measured=read('regions.json'),tracked=read('compare/tracked-daylight.json');
const receipts=read(process.argv[3]),art=read('inspection/visual-review.json');
const flights={};
for(const id of ['daylight','broken','sunset','sunline']){
  const a=read('before/'+id+'/manifest.json'),b=read('after/'+id+'/manifest.json'),c=align[id];
  assert.ok(c?.matched&&c.inputDisagreements===0);
  assert.equal(b.build,timing.build);assert.equal(phone.build,timing.build);
  assert.ok(a.complete&&b.complete&&c.frames.every(n=>n===360)&&c.settingsSame.buffer&&c.settingsSame.gpu);
  assert.ok(play.files.some(f=>f.file==='compare/'+id+'.mp4'&&f.duration===12&&f.readyState>=3));
  const fv=word=>{const d=c.terrain[word].visible;return {counts:d.counts,identical:d.jaccard===1,onlyBefore:d.onlyBefore,onlyAfter:d.onlyAfter};};
  flights[id]={originalBuild:a.build,candidateBuild:b.build,originalSource:'6a049e20',
    candidateRendererSource:receipts.sourceSha256,aircraft:a.first.aircraft,livery:a.first.livery,camera:a.first.cameraMode,
    native:a.first.buffer,quality:a.first.quality,map:a.first.map,look:a.first.visuals,weather:a.first.weather.state,
    utc:a.scene.utc,windXZ:[a.first.weather.windX,a.first.weather.windZ],traffic:a.first.traffic,
    distancesM:[a.distanceMetres,b.distanceMetres],frames:c.frames,nativeFilmDurationSeconds:12,
    maxCameraDeltaM:c.maxima.cameraWorldM,maxCameraDegrees:c.maxima.cameraAngleDeg,inputsDifferent:c.inputDisagreements,
    maxSolarDegrees:c.maxima.solarAngleDeg,flagOverrides:b.first.flagOverrides,
    loadingFrames:c.loadingFrames,terrainSharpFrames:c.sharpFrames,tileIDs:{start:fv('first'),end:fv('last')},
    acceptedCameraReplay:b.cameraReplay||null,errors:[a.errors,b.errors],failedProviders:[a.failedProviders,b.failedProviders],
    movie:'compare/'+id+'.mp4',filmSHA256:digest('compare/'+id+'.mp4'),art:art.scenes[id]};
}
for(const name of ['biscayne-broken','paris','adaptive'])assert.ok(timing.routes[name]?.medians);
const report={build:timing.build,rendererSource:receipts.sourceSha256,flags:timing.flags,shipDefaults:'All three flags off',
  procedure:'Native Enhanced Satellite render with original and candidate game builds. Four fixed-control flights plus close/overhead/edge stills. Appearance uses a 30 Hz stepped game clock. Real-time performance has fresh unrecorded boots and no capture.',
  flights,assessment:art,playback:{...play,source:'inspection/playback.json'},
  movingDaylight:{source:'compare/tracked-daylight.json',limitations:tracked.limitations,groups:tracked.groups},
  imageRegions:{source:'regions.json',method:measured.method,wholeImageRGBCodeDifference:Object.fromEntries(Object.entries(measured.scenes).map(([id,d])=>[id,d.wholeImageDifference]))},
  desktopTiming:{source:'timing.json',method:timing.method,medians:Object.fromEntries(Object.entries(timing.routes).map(([k,v])=>[k,v.medians]))},
  emulatedPhone:{source:'checks/phone-emulation/report.json',physical:false,renderer:phone.observed.gpu,profile:phone.observed.engineProfile.name,
    colourBuffer:phone.observed.worldBuffer,quality:phone.observed.quality,flagPins:phone.observed.pins,glError:phone.observed.glError,pageErrors:phone.pageErrors},
  physicalIPhone:{status:'unmeasured',reason:'No physical iPhone or iOS Safari session was available. Desktop touch emulation exercises the shader branch only.'}};
  report.compatibility=read('checks/final/relief-compat-attestation.json');
  report.compatibility.combinedGpuLink=read('checks/final/relief-combined-gpu.json');
  if(fs.existsSync(path.join(dir,'compat-smoke/broken/manifest.json'))){
    const check=read('inspection/checked-source.json'),m=read('compat-smoke/broken/manifest.json');
    assert.ok(m.complete&&m.build===check.compiledBuildId&&m.errors.length===0);
    report.compatibility.checkedProduction={source:check.sourceSha256,build:m.build,scene:'broken',still:'compat-smoke/broken/still.png',manifest:'compat-smoke/broken/manifest.json'};
  }
  report.aircraftReceiver=read('checks/final/skylark-direct-sun.json');
  if(fs.existsSync(path.join(dir,'inspection/airliner-off-diagnosis.json'))){
    const {comparison,interpretation}=read('inspection/airliner-off-diagnosis.json');
    report.closeFacadeControl={source:'inspection/airliner-off-diagnosis.json',finding:comparison?.verdict??interpretation,historicalCause:comparison?.historicalCause};
  }
  const warm=(route,arm)=>timing.routes[route].runs.filter(v=>v.arm===arm).map(v=>v.routeCheck?.cloudCompileMs).filter(Number.isFinite);
  report.cloudProgramReadinessMs={fixedBiscayneOff:warm('biscayne-broken','off'),fixedBiscayneOn:warm('biscayne-broken','on')};
  if(fs.existsSync(path.join(dir,'inspection/paris-run-cadence.json'))){
    report.desktopTiming.parisContext={source:'inspection/paris-run-cadence.json',byObservedRefresh:read('inspection/paris-run-cadence.json').byObservedRefresh};
  }
  write('qa.json',report);
  if(process.argv[4]){
    const concise={candidateBuild:report.build,capturedSource:report.rendererSource,checkedProduction:report.compatibility.checkedProduction,originalBuild:flights.daylight.originalBuild,
      originalCommit:flights.daylight.originalSource,renderer:phone.observed.gpu,reviewDate:'2026-12-09',
      flags:report.flags,defaultEnabled:false,ownerSignOff:'pending',gallery:'.graphics-review/biscayne-lighting-v2/index.html',
      nativeResolution:flights.daylight.native,playableRecordings:play.files.length,
      flights:Object.fromEntries(Object.entries(flights).map(([name,v])=>[name,{
        camera:v.camera,aircraft:v.aircraft,weather:v.weather,utc:v.utc,framesPerArm:v.frames,seconds:v.nativeFilmDurationSeconds,
        metres:Math.round(v.distancesM[0]),maxCameraDeltaMetres:v.maxCameraDeltaM,maxAngleDegrees:v.maxCameraDegrees,
        inputDisagreements:v.inputsDifferent,sharpFrames:v.terrainSharpFrames,loadingFrames:v.loadingFrames,
        identicalVisibleTiles:[v.tileIDs.start.identical,v.tileIDs.end.identical],
        visibleTileCounts:{entry:v.tileIDs.start.counts,exit:v.tileIDs.end.counts},sha256:v.filmSHA256}])),
      tileException:art.motion.alignment,closeFacadeControl:report.closeFacadeControl,wholeImageDifference:report.imageRegions.wholeImageRGBCodeDifference,
      timing:{method:timing.method,routes:report.desktopTiming.medians,priorParis:timing.priorParis,cloudProgramReadinessMs:report.cloudProgramReadinessMs,parisContext:report.desktopTiming.parisContext},
      daylightTemporalResiduals:tracked.groups,
      phone:{...report.emulatedPhone,physical:report.physicalIPhone.status},
      limits:{build:'The Next production build produced working output and subsequently exited 1 on the existing Next.js dependency advisory.',
        flags:'The existing LADDER_GAIN reader and device-report assertions still fail.',
        water:'The original and candidate fail the same five sea-seam hash or source-text assertions. The actual GPU water-field and numeric seam tests pass.'}};
    fs.writeFileSync(path.resolve(process.argv[4]),JSON.stringify(concise,null,2)+'\n');
  }
  console.log('Recorded '+Object.keys(flights).length+' films and '+play.files.length+' playable exports for '+timing.build);
