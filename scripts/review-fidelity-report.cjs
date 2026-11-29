// Gather one fidelity review into a portable local HTML gallery.
// node scripts/review-fidelity-report.cjs <capture-root> <flight-throughput-root>
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const [captureRoot, throughputRoot] = process.argv.slice(2);
assert.ok(captureRoot && throughputRoot, 'Supply both report directories');
const out = path.resolve(captureRoot);
const data = { flights:[], lounge:[], seats:[], journeys:[], displays:[], pictures:[], checks:[] };
function read(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function names(dir) { return fs.readdirSync(dir, {withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name).sort(); }
function html(s) { return String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function link(file,label) { return '<a href="'+html(file)+'">'+html(label)+'</a>'; }
function median(numbers) {
  const a = numbers.filter(Number.isFinite).sort((a,b)=>a-b);
  if (!a.length) return null;
  const mid = Math.floor(a.length/2);
  return a.length%2 ? a[mid] : (a[mid-1]+a[mid])/2;
}
function table(headers,rows) { return '<div class="scroll"><table><thead><tr>'+headers.map(h=>'<th>'+html(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'; }
const f = v => Number.isFinite(v) ? v.toFixed(1) : 'Unmeasured';
const arms = {off:'Off',on:'On'};
const flags = 'CADENCE_TRUTH, LOUNGE_SMOOTH, LOUNGE_FIDELITY, COCKPIT_CRAFT, CITY_THRIFT, SKY_DEPTH';

function displayedFrames(file) {
  if (!fs.existsSync(file)) return null;
  const [head,...lines] = fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
  const cols = head.toLowerCase().replaceAll('"','').split(',');
  const elapsed = cols.indexOf('msbetweendisplaychange'), address = cols.indexOf('swapchainaddress');
  const dropped = cols.indexOf('dropped');
  if (elapsed < 0 || address < 0) return null;
  const chains = new Map();
  for (const line of lines) {
    const values = line.replaceAll('"','').split(','), dt = Number(values[elapsed]);
    if (!(dt>0) || (dropped>=0 && ['1','true'].includes(values[dropped]?.toLowerCase()))) continue;
    const key = values[address];
    if (!chains.has(key)) chains.set(key,[]);
    chains.get(key).push(dt);
  }
  const times = [...chains.values()].sort((a,b)=>b.length-a.length)[0];
  if (!times?.length) return null;
  return { inputs:times.length, swapChains:chains.size, fps:1000*times.length/times.reduce((a,b)=>a+b,0), medianMs:median(times) };
}
for (const id of names(throughputRoot).filter(v=>v.startsWith('review-'))) {
  for (const preset of names(path.join(throughputRoot,id))) for (const kind of names(path.join(throughputRoot,id,preset))) {
    const dir=path.join(throughputRoot,id,preset,kind), source=path.join(dir,'report.json');
    if (!fs.existsSync(source)) continue;
    const report=read(source), target=path.join(out,'flight',id);
    fs.mkdirSync(target,{recursive:true});
    const reviewFiles=['report.json','cockpit.png','approach.mp4','terrain.json','display.csv','display.log','quality-views.json','quality-high.png','quality-ultra.png','quality-medium.png','quality-low.png'];
    for (const file of reviewFiles) if (fs.existsSync(path.join(dir,file))) fs.copyFileSync(path.join(dir,file),path.join(target,file));
    const rows=report.rows.filter(x=>x.phase==='moving'), ids=id.split('-'), paired=/^review-(off|on)-(\d+x\d+)-(timing|player)-(\d+)$/.exec(id);
    const item={id,kind,preset,arm:paired?.[1] ?? ids.at(-1),route:report.routeName,rep:paired ? Number(paired[4]) : null,
      size:report.viewport.width+'×'+report.viewport.height,build:report.served.buildId,browser:report.browser,gpu:report.gpu,
      url:report.url,traffic:report.traffic,dpr:[...new Set(rows.map(x=>x.dpr))],buffers:[...new Set(rows.map(x=>x.drawingBuffer?.join('×')).filter(Boolean))],
      summary:report.summary.moving,stationary:report.summary.stationary??report.summary.entry,cadence:rows.at(-1)?.cadenceTruth,
      medianTris:median(rows.map(x=>x.triangles)),peakTris:Math.max(0,...rows.map(x=>x.triangles??0)),
      medianBuildingShadowTris:median(rows.map(x=>x.layers?.find(l=>l.key==='shadow/sat-buildings')?.triangles)),
      href:'flight/'+id+'/report.json'};
    data.flights.push(item);
    if (report.headed) data.displays.push({id,hz:Number(id.split('-')[2]),empty:report.emptyDisplay,
      summary:report.summary.moving,metrics:report.display?.metrics,osTrace:displayedFrames(path.join(dir,'display.csv')),href:item.href});
    if (kind==='pixels') data.pictures.push({group:'World',name:id,files:fs.readdirSync(target).filter(file=>/\.(png|mp4)$/.test(file)).map(file=>'flight/'+id+'/'+file)});
  }
}
for (const id of names(out).filter(name=>name.startsWith('review-'))) {
  const dir=path.join(out,id), file=path.join(dir,'report.json'), reports=fs.existsSync(file)?read(file):null;
  if (reports?.mode==='timing' && reports.frames) data.lounge.push({id,arm:id.split('-')[2],rep:Number(id.split('-')[3]),
    summary:reports.frames,phases:reports.phases,build:reports.buildId,browser:reports.browser,gpu:reports.hardware.renderer,hardware:reports.hardware,href:id+'/report.json'});
  if (id.startsWith('review-journey-')&&reports) data.journeys.push({id,arm:id.split('-')[2],events:reports.events.map(e=>({name:e.name,actionMs:e.actionMs,worst:e.worst,firstDrawMs:e.firstDrawMs})),failure:reports.failure,href:id+'/report.json'});
  const images=fs.readdirSync(dir).filter(file =>
    /\.(png|mp4)$/.test(file) && (file !== 'entry-failure.png' || reports?.failure));
  for (const side of ['landscape','portrait']) {
    const folder=path.join(dir,side);
    if (fs.existsSync(folder)&&fs.statSync(folder).isDirectory()) images.push(...fs.readdirSync(folder).filter(file=>file.endsWith('.png')).map(file=>side+'/'+file));
  }
  if (reports?.mode==='views'&&reports.airport) {
    const seats=new Set(['window','back','corner-left','corner-right','upper-front','upper-back','upper-nook','upper-east']);
    data.seats.push({airport:reports.airport,light:reports.light,arm:id.split('-').at(-1),count:new Set(reports.states.filter(row=>seats.has(row.label)).map(row=>row.label)).size,
      subjects:reports.settledSubject??reports.subject,trafficReplay:reports.trafficReplay,href:id+'/report.json',failure:reports.failure});
  }
  if (images.length) data.pictures.push({group:id.includes('cockpits')?'Cockpits':'Lounge',name:id,files:images.map(file=>id+'/'+file)});
}
for (const status of fs.readdirSync(out).filter(s=>/^status-(review-|edge-).*\.json$/.test(s))) data.checks.push(read(path.join(out,status)));
const routeRows=[];
data.routeSummaries=[];
function summaryRow(label,arm,items) {
  if (!items.length) return;
  const intervals=items.reduce((n,j)=>n+j.summary.intervals,0);
  const slow=items.reduce((n,j)=>n+j.summary.over25,0);
  const long=items.reduce((n,j)=>n+j.summary.over100,0), ms=items.reduce((n,j)=>n+j.summary.durationMs,0);
  const metrics={route:label,arm,runs:items.length,medianFps:median(items.map(j=>j.summary.fps)),medianP95:median(items.map(j=>j.summary.p95)),
    medianP99:median(items.map(j=>j.summary.p99)),worst:Math.max(...items.map(j=>j.summary.worst)),over25Pct:100*slow/intervals,over100PerMinute:60000*long/ms};
  data.routeSummaries.push(metrics);
  routeRows.push([html(label),arms[arm],items.length,f(metrics.medianFps),f(metrics.medianP95),f(metrics.medianP99),f(metrics.worst),f(metrics.over25Pct)+'%',f(metrics.over100PerMinute),
    items.map((j,i)=>link(j.href,String(i+1))).join(' · ')]);
}
for(const size of ['2560×1440','1440×900']) for(const kind of ['timing','player']) for(const arm of ['off','on'])
  summaryRow('Paris '+(kind==='player'?'adaptive':'fixed High')+' · '+size,arm,data.flights.filter(x=>x.rep&&x.kind===kind&&x.size===size&&x.arm===arm));
for(const arm of ['off','on'])summaryRow('Columbus lounge · 1920×1080',arm,data.lounge.filter(x=>x.arm===arm));
const journeyRows=[];
for(const arm of ['off','on']){
  const journeys=data.journeys.filter(j=>j.arm===arm&&!j.failure);
  const cols=['stage-airliner','enter-airliner','first-head-turn','outside','stage-warbird-prop','enter-warbird-prop'];
  for(const name of cols){const rows=journeys.flatMap(j=>j.events.filter(e=>e.name===name));if(rows.length)journeyRows.push([html(name),arms[arm],rows.length,f(median(rows.map(e=>e.actionMs))),f(median(rows.map(e=>e.firstDrawMs))),f(median(rows.map(e=>e.worst))),f(Math.max(...rows.map(e=>e.worst)))]);}
}
const headers=['Route / viewport','Flags','Runs','FPS','p95 ms','p99 ms','Worst ms','Over 25 ms','Over 100 ms/min','Raw runs'];
const windows = new Map();
function addWindow(name, value) {
  if (!Number.isFinite(value)) return;
  if (!windows.has(name)) windows.set(name,[]);
  windows.get(name).push(value);
}
for(const j of data.journeys.filter(j=>j.arm==='off'&&!j.failure))for(const event of j.events)addWindow('Hangar / '+event.name,event.worst);
for(const j of data.lounge.filter(j=>j.arm==='off'))for(const [phase,stats] of Object.entries(j.phases))addWindow('Columbus / '+phase,stats.worst);
for(const j of data.flights.filter(j=>j.rep && j.arm==='off'))addWindow('Paris / '+j.size+' / '+j.kind,j.summary.worst);
const repeats=[...windows].filter(([,v])=>v.length>=3).sort((a,b)=>median(b[1])-median(a[1])).slice(0,3);
data.slowestRepeatedWindows=repeats.map(([name,values])=>({name,runs:values.length,medianWorst:median(values),shortest:Math.min(...values),longest:Math.max(...values)}));
const repeatRows=repeats.map(([name,values])=>[html(name),values.length,f(median(values)),f(Math.min(...values))+'–'+f(Math.max(...values))]);
const displayModes=new Map();
for (const name of ['physical-display.json','physical-display60.json']) {
  if (!fs.existsSync(path.join(out,name))) continue;
  for (const test of read(path.join(out,name)).tested??[]) displayModes.set(test.id,test);
}
const displayRows=data.displays.map(run=>{
  const test=displayModes.get(run.id),mode=[].concat(test?.activeTargetHz??[]).find(hz=>hz>0)??test?.mode?.[2]??run.hz;
  run.osMode=test?.mode;run.activeTargetHz=test?.activeTargetHz;
  return [f(mode),f(run.empty ? 1000/run.empty.medianMs : null),f(run.summary.fps),f(run.summary.p95),f(run.summary.p99),f(run.summary.worst),f(run.summary.over25Pct)+'%',f(run.osTrace?.fps),link(run.href,'Report')];
});
const seatRows=['KCMH','EGLL','KJFK','LOWI','YSSY'].map(airport=>[html(airport),...['noon','dusk','night','rain'].map(light=>{
  const seat=data.seats.find(s=>s.airport===airport&&s.light===light&&s.arm==='on');
  return seat?link(seat.href,seat.count+' / 8'):'Unmeasured';
})]);
const gallery = group => data.pictures.filter(v=>v.group===group).map(v=>{
  const image=v.files.find(s=>s.includes('window-settled'))??v.files.find(s=>s.endsWith('/airliner.png'))??v.files.find(s=>s.endsWith('.png'));
  return '<details><summary>'+html(v.name.replace(/^review-/,''))+' <small>'+v.files.length+' files</small></summary>'+(image?'<a href="'+html(image)+'"><img loading="lazy" src="'+html(image)+'" alt="'+html(v.name)+'"></a>':'')+
    '<div class="links">'+v.files.map(file=>link(file,path.basename(file))).join(' ')+'</div></details>';
}).join('');
const build=data.flights.find(x=>x.rep&&x.arm==='on')?.build??data.lounge[0]?.build??'Pending';
const headline=data.flights.filter(x=>x.rep&&x.preset==='high'&&x.size==='2560×1440'&&x.kind==='timing'&&x.arm==='on');
const display60=data.displays.filter(x=>x.hz===60);
const release=[...display60,...headline].some(r=>r.summary.fps<59||r.summary.over25Pct>1||r.summary.over100PerMinute>1)?'Desktop release gate missed':'Desktop certification open';
const p = filename => fs.existsSync(path.join(out,filename));
const soakPath='review-soak/report.json';
const soak=p(soakPath)?read(path.join(out,soakPath)):null;
if (soak) data.soak={checks:soak.checks,visits:(soak.visits??[]).map(v=>({airport:v.airport,exerciseMs:v.exerciseMs,completedDraws:v.completedDraws,legacyFrames:v.frames,returnToFlight:v.returnToFlight})),href:soakPath};
const edgeSoakFile='edge-soak/report.json', edgeSoak=p(edgeSoakFile)?read(path.join(out,edgeSoakFile)):null;
const soakRows=[];
for (const [label,run,file] of [['Initial',soak,soakPath],['Final review build',edgeSoak,edgeSoakFile]]) {
  for (const v of run?.visits??[]) {
    const s=v.completedDraws;
    if (s) soakRows.push([html(v.airport+' · '+label),f(v.exerciseMs/60000),f(s.fps),f(s.p95),f(s.p99),f(s.max),f(s.over25Pct)+'%',f(s.over100PerMinute),link(file,'Report')]);
  }
}
const soakSection=soakRows.length?'<h2>Twenty-minute lounge walk</h2>'+table(['Airport','Minutes','Draws/s','p95 ms','p99 ms','Worst ms','Over 25 ms','Over 100 ms/min','Source'],soakRows):'';
const edgeRows=[];
data.airfieldComparison={runs:[],soak:edgeSoak?.visits?.[0]?.completedDraws};
for (const arm of ['control','on']) {
  const runs=[];
  for (let i=1;i<=3;i++) {
    const file='edge-'+arm+'-'+i+'/report.json';
    if (!p(file)) continue;
    const r=read(path.join(out,file));
    if (r.frames) runs.push({arm,rep:i,build:r.buildId,frames:r.frames,phases:r.phases,href:file});
  }
  data.airfieldComparison.runs.push(...runs);
  if (!runs.length) continue;
  const sum=k=>runs.reduce((n,r)=>n+r.frames[k],0);
  edgeRows.push([arm==='on'?'Clipped':'Original sample range',runs.length,f(median(runs.map(r=>r.frames.fps))),f(median(runs.map(r=>r.frames.p95))),f(median(runs.map(r=>r.frames.p99))),
    f(Math.max(...runs.map(r=>r.frames.worst))),f(100*sum('over25')/sum('intervals'))+'%',f(60000*sum('over100')/sum('durationMs')),runs.map(r=>link(r.href,String(r.rep))).join(' · ')]);
}
const residentFile = 'resident-airfield.json';
const resident = p(residentFile) ? read(path.join(out, residentFile)) : null;
const residentRows = (resident?.cases ?? []).map(test => [
  html(test.seat), test.sourceCount, test.originalVisits.toLocaleString('en-US'), test.clippedVisits.toLocaleString('en-US'),
  f(median(test.original.map(run => run.totalMs))), f(median(test.clipped.map(run => run.totalMs))), Math.max(...test.nodeDifferences),
]);
const residentSection = residentRows.length
  ? '<h3>Rebuilding the same live terrain</h3>' +
    table(['Seat','Terrain buffers','Original samples','Clipped samples','Original rebuild, ms','Clipped rebuild, ms','Changed grid nodes'], residentRows) +
    '<p>Each pair rebuilt the same terrain buffers in one browser task. Times are medians of five warm runs. The grid check compares every height and tile zoom.</p>'
  : '';
const edgeSection = edgeRows.length
  ? '<h2>Columbus airfield height comparison</h2>' +
    table(['Airfield edges','Runs','Draws/s','p95 ms','p99 ms','Worst ms','Over 25 ms','Over 100 ms/min','Sources'],edgeRows) +
    '<p>Both arms use the same production build and recorded aircraft with the six review features enabled. The control retains the full terrain-edge sampling range.</p>' + residentSection
  : '';
data.mobileGestures = [];
for (const [label, directory] of [['Flags off','review-gestures-control'],['Original flagged build','review-gestures'],['Timed touch reproduction','review-touch-repeat'],['Final flagged build','review-gestures-final']]) {
  const file = directory + '/report.json';
  if (!p(file)) continue;
  const report = read(path.join(out,file));
  const failed = report.checks.filter(check => !check.pass);
  data.mobileGestures.push({label,passed:report.checks.length - failed.length,total:report.checks.length,
    failed:failed.map(check => check.name),errors:report.errors,href:file});
}
const gestureSection = data.mobileGestures.length
  ? '<h2>Chromium phone gestures</h2>' +
    table(['Test','Passed','Checks','Browser errors','Details'],data.mobileGestures.map(run =>
      [html(run.label),run.passed,run.total,run.errors.length,link(run.href,'Report')])) +
    '<p>Touch input was sent through Chrome in portrait and landscape. The physical iPhone Safari and thermal checks remain open.</p>' +
    (p('review-touch.jpg') ? link('review-touch.jpg','Portrait and landscape binocular views') : '')
  : '';
const boards=[['review-columbus.jpg','Columbus window, reading nook and binoculars'],['review-decks.jpg','Three benchmark decks'],['review-cockpit-light.jpg','The benchmark decks at noon, dusk and night'],['review-fleet.jpg','Thirteen pilot-eye views'],['review-world.jpg','Paris, Innsbruck and JFK'],['review-seats-off.jpg','Eight original Columbus seats in four conditions'],['review-seats-on.jpg','Eight revised Columbus seats in four conditions'],['review-airports.jpg','The window at four other airports']].filter(([name])=>p(name)).map(([name,label])=>'<figure><a href="'+name+'"><img loading="lazy" src="'+name+'" alt="'+html(label)+'"></a><figcaption>'+html(label)+'</figcaption></figure>').join('');
const other=['physical-display.json','physical-display60.json','display-modes.json',soakPath,edgeSoakFile,'review-soak/progress.json','review-optical-on/report.json','review-optical-off/report.json','review-binocular-trace-on/report.json','review-binocular-trace-off/report.json','review-seat-cpu/terrain-transition.cpuprofile','edge-trace-control/terrain-transition.cpuprofile','edge-trace-on/terrain-transition.cpuprofile','airfield-comparison.json',residentFile,'review-gestures/report.json','optics-review.json','cockpit-values.json','world-pixels.json','render-costs.json','geometry-comparison.json','final-source/checks.json','lounge-node-verified.log','fidelity-light.log','baseline-light.log','changed-lint.log','baseline-lint.log'].filter(p);
for (const file of [
  'baseline-director.log','fidelity-director.log','fidelity-living-earth.log','review-frame-pace.log','coverage-check.json',
  'sydney-entry-original/noon-report.json','sydney-entry-original/noon-entry-failure.png',
  'sydney-entry-original/dusk-entry-progress.json','sydney-entry-original/dusk-entry-failure.png'
]) {
  if (p(file)) other.push(file);
}
const htmlDoc='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Skyloom fidelity review</title><style>'+
  ':root{color-scheme:light;font-family:Inter,"Segoe UI",sans-serif;color:#142840;background:#f4f6f8}*{box-sizing:border-box}body{max-width:1250px;margin:auto;padding:clamp(18px,4vw,58px)}h1{font-size:clamp(34px,6vw,68px);line-height:1;letter-spacing:-.055em;margin:.3em 0}h2{margin:2em 0 .55em}h3{margin-top:1.5em}p{max-width:88ch;line-height:1.5}a{color:#074e79;text-underline-offset:3px}.verdict{font-weight:650;color:#8a3218}table{border-collapse:collapse;width:100%;font-size:.9rem;font-variant-numeric:tabular-nums;background:white}th,td{text-align:right;padding:.55em .6em;border-bottom:1px solid #d7e0e6}th:first-child,td:first-child{text-align:left}thead{background:#e6edf2}.scroll{overflow-x:auto}code{overflow-wrap:anywhere}details{padding:.55em 0;border-bottom:1px solid #d4dee6}summary{cursor:pointer}small{color:#526575;margin-left:1em}.boards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(310px,100%),1fr));gap:14px}figure{margin:0}img{max-width:100%;height:auto}details img{max-width:min(100%,650px);margin:.7em 0}.links{display:flex;flex-wrap:wrap;gap:8px 16px;margin:6px 0}figcaption{margin:.4em 0}footer{margin-top:3rem;color:#53697a}@media print{body{padding:0}.media,details,footer{display:none}h2{margin-top:1em}table{font-size:9pt}}' +
  '</style><main><h1>Skyloom fidelity review</h1><p class="verdict">'+release+'</p><p>RTX 5080 · Windows Chrome · native D3D11. Physical iPhone Safari remains unmeasured. Repeated route build <code>'+html(build)+'</code>. Each source records its own served build.</p>'+
  '<h2>Foreground display check</h2>'+table(['Windows Hz','Unloaded rAF Hz','Game draws/s','p95 ms','p99 ms','Worst ms','Over 25 ms','Displayed swaps/s','Source'],displayRows)+
  '<p>The game counts completed world draws. The separate PID-scoped PresentMon capture returned no displayed-swap intervals on this workstation. Windows was restored to its original 120 Hz mode.</p>'+
  '<h2>Capture-free headless Chrome routes</h2>'+table(headers,routeRows)+'<p>Each Paris moving window lasts 24 seconds. FPS, p95 and p99 are medians of the runs. Worst is the largest interval. Rates use all intervals in the row. Fixed High uses a recorded traffic snapshot with refreshed poll timestamps. Adaptive launches use live traffic. Timing runs omit screenshots and browser profiling.</p>'+
  edgeSection+soakSection+'<h2>Cold entry and aircraft change</h2>'+table(['Action','Flags','Runs','Action ready, ms','First draw, ms','Median worst, ms','Worst, ms'],journeyRows)+
  '<p>Ready includes loading and the UI transition. The first draw starts at the review input marker. The interval preceding that marker can include the on-demand hangar sleeping. Each raw report preserves it.</p><h2>Revised lounge seats photographed</h2>'+table(['Airport','Noon','Dusk','Night','Rain'],seatRows)+'<div class="media"><h2>Visual comparisons</h2><div class="boards">'+boards+'</div>'+
  ['Lounge','Cockpits','World'].map(g=>'<h3>'+g+'</h3>'+gallery(g)).join('')+'</div><h2>Evidence</h2><div class="links">'+other.map(s=>link(s,s)).join(' ')+
  ' '+link('measurements.json','Measurement index')+' '+link('baseline.html','One-page baseline')+'</div>'+gestureSection+'<p>The revised runs enabled <code>'+html(flags)+'</code>. These switches now default on. The measurement index includes the separate profiling and image-capture runs.</p></main></html>';
fs.writeFileSync(path.join(out,'index.html'),htmlDoc);
const baseline=htmlDoc.slice(0,htmlDoc.indexOf('<main>'))+'<main><h1>Desktop baseline</h1><p>Same-build flags-off controls · RTX 5080 · Windows Chrome · production build <code>'+html(build)+'</code>.</p><h2>Frame delivery</h2>'+
  table(headers,routeRows.filter(row=>row[1]==='Off'))+'<p>FPS and percentile columns are medians across independent boots. The over-25 ms percentage uses all intervals. The slowest frame is retained. Each raw report identifies the browser, preset, drawing buffer and route.</p>'+
  '<h2>Three slowest repeated windows</h2>'+table(['Route / event','Repeats','Median worst frame, ms','Range, ms'],repeatRows)+
  '<p>Ranked by the median of three or more worst intervals. Intervals identify when a hitch occurred. Shader links, WebGL uploads and building-shadow submissions have separate diagnostic runs.</p>'+
  '<h2>Visual requirements</h2><p>Keep the live aircraft visible between the open reticle marks, retain buildings and their visible shadows across the Paris skyline, and keep the three benchmark flight decks readable while the head turns.</p><p>'+link('index.html','Full fidelity review and screenshots')+'</p></main></html>';
fs.writeFileSync(path.join(out,'baseline.html'),baseline);
fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify(data,null,2));
console.log('Indexed '+data.flights.length+' flight reports, '+data.lounge.length+' lounge timings and '+data.pictures.length+' image sets');
