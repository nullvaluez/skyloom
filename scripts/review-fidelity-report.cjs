// Gather one fidelity review into a portable local HTML gallery.
// node scripts/review-fidelity-report.cjs <capture-root> <flight-throughput-root>
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const [captureRoot, throughputRoot] = process.argv.slice(2);
assert.ok(captureRoot && throughputRoot, 'Supply both report directories');
const out = path.resolve(captureRoot);
const data = { flights:[], lounge:[], journeys:[], pictures:[], checks:[] };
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
for (const id of names(throughputRoot).filter(v=>v.startsWith('review-'))) {
  for (const preset of names(path.join(throughputRoot,id))) for (const kind of names(path.join(throughputRoot,id,preset))) {
    const dir=path.join(throughputRoot,id,preset,kind), source=path.join(dir,'report.json');
    if (!fs.existsSync(source)) continue;
    const report=read(source), target=path.join(out,'flight',id);
    fs.mkdirSync(target,{recursive:true});
    for (const file of ['report.json','cockpit.png','approach.mp4','terrain.json']) if (fs.existsSync(path.join(dir,file))) fs.copyFileSync(path.join(dir,file),path.join(target,file));
    const rows=report.rows.filter(x=>x.phase==='moving'), ids=id.split('-'), paired=/^review-(off|on)-(\d+x\d+)-(timing|player)-(\d+)$/.exec(id);
    const item={id,kind,preset,arm:paired?.[1] ?? ids.at(-1),route:report.routeName,rep:paired ? Number(paired[4]) : null,
      size:report.viewport.width+'×'+report.viewport.height,build:report.served.buildId,browser:report.browser,gpu:report.gpu,
      url:report.url,traffic:report.traffic,dpr:[...new Set(rows.map(x=>x.dpr))],buffers:[...new Set(rows.map(x=>x.drawingBuffer?.join('×')).filter(Boolean))],
      summary:report.summary.moving,stationary:report.summary.stationary??report.summary.entry,cadence:rows.at(-1)?.cadenceTruth,
      medianTris:median(rows.map(x=>x.triangles)),peakTris:Math.max(0,...rows.map(x=>x.triangles??0)),
      medianBuildingShadowTris:median(rows.map(x=>x.layers?.find(l=>l.key==='shadow/sat-buildings')?.triangles)),
      href:'flight/'+id+'/report.json'};
    data.flights.push(item);
    if (kind==='pixels') data.pictures.push({group:'World',name:id,files:fs.readdirSync(target).filter(file=>/\.(png|mp4)$/.test(file)).map(file=>'flight/'+id+'/'+file)});
  }
}
for (const id of names(out).filter(name=>name.startsWith('review-'))) {
  const dir=path.join(out,id), file=path.join(dir,'report.json'), reports=fs.existsSync(file)?read(file):null;
  if (reports?.mode==='timing' && reports.frames) data.lounge.push({id,arm:id.split('-')[2],rep:Number(id.split('-')[3]),
    summary:reports.frames,phases:reports.phases,build:reports.buildId,browser:reports.browser,gpu:reports.hardware.renderer,hardware:reports.hardware,href:id+'/report.json'});
  if (id.startsWith('review-journey-')&&reports) data.journeys.push({id,arm:id.split('-')[2],events:reports.events.map(e=>({name:e.name,actionMs:e.actionMs,worst:e.worst,firstDrawMs:e.firstDrawMs})),failure:reports.failure,href:id+'/report.json'});
  const images=fs.readdirSync(dir).filter(file=>/\.(png|mp4)$/.test(file));
  if (images.length) data.pictures.push({group:id.includes('cockpits')?'Cockpits':'Lounge',name:id,files:images.map(file=>id+'/'+file)});
}
for (const status of fs.readdirSync(out).filter(s=>s.startsWith('status-review-')&&s.endsWith('.json'))) data.checks.push(read(path.join(out,status)));
const routeRows=[];
function summaryRow(label,arm,items) {
  if (!items.length) return;
  const intervals=items.reduce((n,j)=>n+j.summary.intervals,0);
  const slow=items.reduce((n,j)=>n+j.summary.over25,0);
  const long=items.reduce((n,j)=>n+j.summary.over100,0), ms=items.reduce((n,j)=>n+j.summary.durationMs,0);
  routeRows.push([html(label),arms[arm],items.length,f(median(items.map(j=>j.summary.fps))),f(median(items.map(j=>j.summary.p95))),
    f(median(items.map(j=>j.summary.p99))),f(Math.max(...items.map(j=>j.summary.worst))),f(100*slow/intervals)+'%',f(60000*long/ms),
    items.map((j,i)=>link(j.href,String(i+1))).join(' · ')]);
}
for(const size of ['2560×1440','1440×900']) for(const kind of ['timing','player']) for(const arm of ['off','on'])
  summaryRow('Paris '+(kind==='player'?'adaptive':'fixed High')+' · '+size,arm,data.flights.filter(x=>x.kind===kind&&x.size===size&&x.arm===arm));
for(const arm of ['off','on'])summaryRow('Columbus lounge · 1920×1080',arm,data.lounge.filter(x=>x.arm===arm));
const journeyRows=[];
for(const arm of ['off','on']){
  const journeys=data.journeys.filter(j=>j.arm===arm&&!j.failure);
  const cols=['stage-airliner','enter-airliner','first-head-turn','outside','stage-warbird-prop','enter-warbird-prop'];
  for(const name of cols){const rows=journeys.flatMap(j=>j.events.filter(e=>e.name===name));if(rows.length)journeyRows.push([html(name),arms[arm],rows.length,f(median(rows.map(e=>e.actionMs))),f(median(rows.map(e=>e.firstDrawMs))),f(median(rows.map(e=>e.worst))),f(Math.max(...rows.map(e=>e.worst)))]);}
}
const headers=['Route / viewport','Flags','Runs','FPS','p95 ms','p99 ms','Worst ms','Over 25 ms','Over 100 ms/min','Raw runs'];
const gallery = group => data.pictures.filter(v=>v.group===group).map(v=>{
  const image=v.files.find(s=>s.includes('window-settled'))??v.files.find(s=>s.endsWith('/airliner.png'))??v.files.find(s=>s.endsWith('.png'));
  return '<details><summary>'+html(v.name.replace(/^review-/,''))+' <small>'+v.files.length+' files</small></summary>'+(image?'<a href="'+html(image)+'"><img loading="lazy" src="'+html(image)+'" alt="'+html(v.name)+'"></a>':'')+
    '<div class="links">'+v.files.map(file=>link(file,path.basename(file))).join(' ')+'</div></details>';
}).join('');
const build=data.flights[0]?.build??data.lounge[0]?.build??'Pending', headline=data.flights.filter(x=>x.preset==='high'&&x.size==='2560×1440'&&x.kind==='timing'&&x.arm==='on');
const release=headline.some(r=>r.summary.fps<59||r.summary.over25Pct>1||r.summary.over100PerMinute>1)?'Desktop release gate missed':'Desktop certification open';
const p = filename => fs.existsSync(path.join(out,filename));
const boards=[['review-columbus.jpg','Columbus window, reading nook and binoculars'],['review-decks.jpg','Three benchmark decks'],['review-fleet.jpg','Thirteen pilot-eye views'],['review-world.jpg','Paris, Innsbruck and JFK']].filter(([name])=>p(name)).map(([name,label])=>'<figure><a href="'+name+'"><img loading="lazy" src="'+name+'" alt="'+html(label)+'"></a><figcaption>'+html(label)+'</figcaption></figure>').join('');
const other=['review-soak/report.json','review-soak/progress.json','review-optical-on/report.json','review-optical-off/report.json','optics-review.json','cockpit-values.json','world-pixels.json','geometry-comparison.json','lounge-node-verified.log','fidelity-light.log','baseline-light.log','changed-lint.log','baseline-lint.log'].filter(p);
const htmlDoc='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Skyloom fidelity review</title><style>'+
  ':root{color-scheme:light;font-family:Inter,"Segoe UI",sans-serif;color:#142840;background:#f4f6f8}*{box-sizing:border-box}body{max-width:1250px;margin:auto;padding:clamp(18px,4vw,58px)}h1{font-size:clamp(34px,6vw,68px);line-height:1;letter-spacing:-.055em;margin:.3em 0}h2{margin:2em 0 .55em}h3{margin-top:1.5em}p{max-width:88ch;line-height:1.5}a{color:#074e79;text-underline-offset:3px}.verdict{font-weight:650;color:#8a3218}table{border-collapse:collapse;width:100%;font-size:.9rem;font-variant-numeric:tabular-nums;background:white}th,td{text-align:right;padding:.55em .6em;border-bottom:1px solid #d7e0e6}th:first-child,td:first-child{text-align:left}thead{background:#e6edf2}.scroll{overflow-x:auto}code{overflow-wrap:anywhere}details{padding:.55em 0;border-bottom:1px solid #d4dee6}summary{cursor:pointer}small{color:#526575;margin-left:1em}.boards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(310px,100%),1fr));gap:14px}figure{margin:0}img{max-width:100%;height:auto}details img{max-width:min(100%,650px);margin:.7em 0}.links{display:flex;flex-wrap:wrap;gap:8px 16px;margin:6px 0}figcaption{margin:.4em 0}footer{margin-top:3rem;color:#53697a}@media print{body{padding:0}.media,details,footer{display:none}h2{margin-top:1em}table{font-size:9pt}}' +
  '</style><main><h1>Skyloom fidelity review</h1><p class="verdict">'+release+'</p><p>RTX 5080 · Windows Chrome · native D3D11 · 120 Hz Windows display mode. Physical 60 Hz presentation and physical iPhone Safari remain unmeasured. Build <code>'+html(build)+'</code>.</p>'+
  '<h2>Frame delivery</h2>'+table(headers,routeRows)+'<p>Each Paris moving window lasts 24 seconds. FPS, p95 and p99 are medians of the runs. Worst is the largest interval. Rates use all intervals in the row. Fixed High uses a recorded traffic snapshot with refreshed poll timestamps. Adaptive launches use live traffic. Timing runs omit screenshots and browser profiling.</p>'+
  '<h2>Cold entry and aircraft change</h2>'+table(['Action','Flags','Runs','Action ready, ms','First draw, ms','Median worst, ms','Worst, ms'],journeyRows)+
  '<p>Ready includes loading and the UI transition. The first draw starts at the review input marker. The interval preceding that marker can include the on-demand hangar sleeping. Each raw report preserves it.</p><div class="media"><h2>Visual comparisons</h2><div class="boards">'+boards+'</div>'+
  ['Lounge','Cockpits','World'].map(g=>'<h3>'+g+'</h3>'+gallery(g)).join('')+'</div><h2>Evidence</h2><div class="links">'+other.map(s=>link(s,s)).join(' ')+
  ' '+link('measurements.json','Measurement index')+'</div><p>Review switches: <code>'+html(flags)+'</code>. Default values are off. Separate profiled and image-capture runs are included in the measurement index.</p></main></html>';
fs.writeFileSync(path.join(out,'index.html'),htmlDoc);
fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify(data,null,2));
console.log('Indexed '+data.flights.length+' flight reports, '+data.lounge.length+' lounge timings and '+data.pictures.length+' image sets');
