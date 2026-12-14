// Run from the repo root. Browser jobs require the local production server.
// Keep all artifacts in the audit's ignored raw directory. Never reuse IDs.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname,'..');
const audit = path.join(root,'.claude/web-quality/perf/ultra-2026-12-14');
const raw = path.join(audit,'raw');
const [mode='check',base='http://127.0.0.1:3886',site='paris',label='ultra-'+Date.now()] = process.argv.slice(2);
const single = {entry:'player', warp:'warp', replay:'replay', low:'low', soak:'soak', gpu:'livegpu', profile:'livecpu',
  stalls:'player', warmstalls:'warp', flight:'player', cruise:'cruise', recovery:'recovery'};
if (!['check','proof','live','all',...Object.keys(single)].includes(mode)) throw Error('Unknown phase: '+mode);
if (!['paris','midtown','valley'].includes(site)) throw Error('Use paris, midtown or valley');
if (site==='valley' && ['proof','all'].includes(mode)) throw Error('City proof needs Paris or Midtown. Use live for Yosemite.');
if (mode==='recovery' && site!=='paris') throw Error('Recovery uses the Paris dawn course.');
assert.match(label,/^[a-z0-9_-]+$/i);
assert.ok(['127.0.0.1','localhost'].includes(new URL(base).hostname));
const size = site==='valley'?'2560x1440':'1440x900';
const candidate = process.env.ULTRA_FLAGS || 'ULTRA_SCENE,ULTRA_TRAILS,ULTRA_MASK,ULTRA_PREFLIGHT,ULTRA_GLSL,ULTRA_RASTER';
const control = process.env.ULTRA_CONTROL || '-ULTRA_CPU,-ULTRA_SCENE,-ULTRA_TERRAIN,-ULTRA_CITY,-ULTRA_CONTACTS,-ULTRA_SHADOWS,-ULTRA_TRAILS,-ULTRA_MASK,-ULTRA_PREFLIGHT,-ULTRA_PLACE,-ULTRA_GLSL,-ULTRA_RASTER';
function run(script,args=[],env={}) {
  const child = spawnSync(process.execPath,['--no-warnings',script,...args],{cwd:root,stdio:'inherit',env:{...process.env,...env}});
  if (child.error) throw child.error;
  if (child.status!==0) throw Error(script+' failed ('+child.status+')');
}
if (mode==='check' || mode==='all') {
  for (const name of ['ultra-cpu','ultra-preflight','ultra-glsl','ultra-trails','ultra-mask','tracer-spot','composer-preflight','coastal-prewarm','critical-terrain-prewarm','frame-loop','terrain-ground-query','worker-window','import-integrity','flight-cpu']) {
    run(path.join(__dirname,'verify-'+name+'.mjs'));
  }
}
const flight=path.join(audit,'flight.cjs');
const read=id=>JSON.parse(fs.readFileSync(path.join(raw,id+'.json'),'utf8'));
function launch(id,flightMode,flags) {
  assert.ok(!['.json','-proof.json','-entry.json','-entry.trace.json','-minutes.json','-recovery.json',
    '-low.json','-tape.json','-replay.json'].some(s=>fs.existsSync(path.join(raw,id+s))),'Choose a new session label');
  const seconds = Number(process.env.MOVE || (['soak','cruise'].includes(mode)?900:60));
  assert.ok(Number.isFinite(seconds)&&seconds>0);
  const calibration=process.env.ULTRA_CALIBRATION||((mode==='live'||mode==='all')?path.join(raw,label+'-device.json'):'');
  const trace = ['entry','warp'].includes(mode) ? '1' : ['stalls','warmstalls'].includes(mode) ? 'motion' : '0';
  // A named comparison arm is an exact list. Keep older four-path controls
  // from silently inheriting newly enabled paths from the player defaults.
  const pins=flags.split(',');
  if (pins.some(k=>k.startsWith('ULTRA_')) && !pins.includes('ULTRA_CPU') && !pins.includes('-ULTRA_CPU'))
    flags='-ULTRA_CPU,'+flags;
  run(flight,[base,site,flightMode,id,size],{ ULTRA_FLAGS:flags, ULTRA_TRACE:trace,
    ULTRA_NATIVE:'1', ULTRA_CALIBRATION:calibration, STILL:'8', MOVE:String(seconds) });
}
if (Object.hasOwn(single,mode)) launch(label,single[mode],process.env.ULTRA_FLAGS ||
  (['entry','warp','profile','flight'].includes(mode)?control:candidate));
if (mode==='proof'||mode==='all') {
  launch(label+'-frozen','proof',candidate);
  const proof=read(label+'-frozen-proof');
  assert.ok(proof.pass);
  if (proof.batches.length) {
    assert.ok(proof.batches.every(row=>!row.gl));
    assert.ok(proof.batches.every(row=>row.sharp && row.triangles>0 && row.triangles===proof.batches[0].triangles),
      'Terrain or triangle workload changed between timing blocks. Repeat on a settled scene.');
    console.table(proof.batches);
  }
}
if (mode==='live'||mode==='all') {
  const results=[];
  for (const arm of ['on1','off1','off2','on2','on3','off3']) {
    const id=label+'-'+arm;
    const on=arm.startsWith('on');
    launch(id,site==='valley'?'pilot':'player',on?candidate:control);
    const data=read(id), {flight:f,park}=read(id+'-summary');
    const pins=(on?candidate:control).split(',');
    const enabled=Object.entries(data.start.ultra?.paths||{}).filter(([,v])=>v).map(([k])=>'ULTRA_'+k.toUpperCase());
    if(!pins.includes('ULTRA_CPU'))assert.deepEqual(enabled.sort(),pins.filter(k=>!k.startsWith('-')).sort());
    else assert.ok(enabled.length);
    assert.ok(data.traffic.some(x=>x.n>0),'No aircraft returned. Repeat as a live run.');
    assert.ok(data.rows.filter(r=>r.phase==='flight').every(r=>r.completed===1 && r.tris>0),'Invalid world frame');
    assert.ok(data.inputs.length>=4 || process.env.ULTRA_TURNS==='0','Missing turn events');
    assert.ok(data.build && data.build=== (results[0]?.build || data.build),'Build changed during comparison');
    assert.equal(data.start.buf.join('x'),site==='valley'?'3840x2160':'2160x1350');
    assert.equal(data.glError,0);
    assert.equal(f.held,0);
    const row={id,on,build:data.build,drawsPerSec:f.fps,cpuMs:f.perDraw.ThreadTime,mainPct:f.mainCpuPct,p95:f.gaps.p95,p99:f.gaps.p99,
      missed:f.missed,intervals:f.gaps.n,worst:f.gaps.max,over50:f.over50,entryMax:park.gaps.max};
    if (on) {
      const a=data.phases.park.stop.scene.ultra,b=data.phases.flight.stop.scene.ultra;
      for (const k of ['empty','terrain','reused','uniforms','shadowLists','roots','fallback','trailSlots','trailFrames','maskWrites','maskPixels']) row[k]=(b[k]-a[k])/f.raf.n;
      if (b.paths.mask) assert.ok(row.maskWrites>0);
      if (b.paths.shadows && site!=='valley') assert.ok(row.shadowLists>0);
      if (b.paths.trails && site!=='valley') assert.ok(row.trailFrames>0);
      if (b.paths.terrain) assert.ok(row.reused>0);
      if (b.paths.city && site!=='valley') assert.ok(row.empty>0);
      if (b.paths.scene) assert.ok(b.scene.reads>a.scene.reads);
    }
    results.push(row);
    fs.writeFileSync(path.join(raw,label+'-comparison.json'),JSON.stringify({candidate,control,site,results},null,2)+'\n');
  }
  console.table(results);
  console.log('Live routes have variable arrivals. Inspect all pairs and the frozen proof before enabling any path.');
}
