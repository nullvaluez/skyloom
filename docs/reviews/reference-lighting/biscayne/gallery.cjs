// Build the local review from its native media. The supplied shots never leave
// the embedded local boards. Run after 'before', 'after' and 'compare' exist.
// --preview=trial writes a clearly marked work-in-progress page under inspection.
// Add --proof-board to check the contact sheet layout using that same trial.
// --page-only refreshes the links/notes on a completed gallery without re-encoding the boards.
// --sunline-board renders just the supplemental sunset/reference comparison.
// --page-only --check-links checks the complete local package, including timing and QA.
const fs = require('node:fs'), path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash}=require('node:crypto');
const assert = require('node:assert/strict');
const sharp=require('sharp');
const root=path.resolve(__dirname,'../../../..');
const dir=process.env.FLY_BISCAYNE_REVIEW_DIR?path.resolve(process.env.FLY_BISCAYNE_REVIEW_DIR):path.join(root,'.graphics-review/biscayne-lighting');
const preview=process.argv.find(v=>/^--preview=[\w-]+$/.test(v))?.slice(10);
const pageOnly=process.argv.includes('--page-only');
const afterArm=preview||'after', beforeArm='before';
const firstDir=path.join(root,'.graphics-review/biscayne-lighting-v1');
const firstArchive=fs.existsSync(path.join(firstDir,'version-one.json'))&&JSON.parse(fs.readFileSync(path.join(firstDir,'version-one.json'),'utf8').replace(/^\uFEFF/,'')).immutableCopy;
const progression=!['biscayne-lighting','biscayne-lighting-v1'].includes(path.basename(dir))&&firstArchive;
const exists=p=>fs.existsSync(path.join(dir,p));
const read=p=>JSON.parse(fs.readFileSync(path.join(dir,p),'utf8'));
const align=!preview&&exists('compare/alignment.json')?read('compare/alignment.json'):{};
const n=(v,d=2)=>Number(v.toFixed(d)).toString();
const small=(v,d)=>v>0&&v<10**-d?'&lt;'+n(10**-d,d):n(v,d);
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const board=fs.readFileSync(path.join(root,'.graphics-review/reference-lighting/comparison.html'),'utf8');
const payload=board.match(/<script id="data" type="application\/json">([\s\S]+?)<\/script>/);
assert.ok(payload,'original reference board data');const {shots}=JSON.parse(payload[1]);
assert.equal(shots.length,9);assert(shots.every(s=>/^data:image\/webp;base64,/.test(s.src)));
const scenes=[
  {id:'daylight',short:'Daylight',title:'Crossing the causeway',refs:[3],film:true,
    note:'Follow the tree-lined shore into the city. Watch the wind texture near the plane and how the crossing separates from the water farther ahead.'},
  {id:'broken',short:'Broken clouds',title:'Beneath a cloud break',refs:[6],film:true,
    note:'Look for a bright crown, recessed folds and openings onto the city. Follow the wing edge and the ground shadows through the bank.'},
  {id:'sunset',short:'Sunset',title:'Backlit over the bay',refs:[7,8],film:true,
    note:'Follow the glint across the wing and water. Compare the paint in shade with the water away from the reflection.'},
  {id:'airliner',short:'Airliner',title:'Among the waterfront towers',refs:[1,2],film:false,
    note:'Compare the side of the Stratoliner with the shaded wall behind it. Follow the bands, piers and windows across the neighboring towers.'},
  {id:'overhead',short:'Rooftops',title:'Looking down on the block',refs:[9],film:false,
    note:'Inspect the adjoining roof colors, rooftop plant and shadows between buildings. The shadow-reception diagnostic below isolates the source of the broad bands in the control.'}
];
const link=(p,label)=>`<a href="${esc(p)}">${esc(label)}</a>`;
const m=(p)=>read(p+'/manifest.json');
const arms=fs.readdirSync(dir,{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>x.name);
function diagnostic(mode,id){
  // Do not show abandoned takes or call an earlier trial a final off control.
  if(mode==='repeat')return exists('repeat/'+id+'/manifest.json')?'repeat':null;
  const final=m(afterArm+'/'+id);
  return arms.find(arm=>{const p=arm+'/'+id+'/manifest.json';if(!exists(p))return false;
    const meta=read(p);return meta.mode==='off'&&meta.complete&&meta.build===final.build;});
}
function refCard(n){
  const s=shots[n-1];
  return `<figure class="ref ${n===3?'portrait':''}"><figcaption>Supplied reference ${String(n).padStart(2,'0')}</figcaption>
    <button type="button" class="ref-zoom" aria-label="Enlarge supplied reference ${n}, ${esc(s.title)}"><img alt="${esc(s.title)}" src="${s.src}" loading="lazy"></button>
    <div class="credit">${esc(s.title)}</div></figure>`;
}
function gameCard(arm,id,title,caption){
  const base=arm+'/'+id, metadata=m(base), source=base+'/still.png';assert(metadata.complete&&exists(source));
  return `<figure class="game"><figcaption><span class="badge ${title==='After'?'after':''}"></span>${title}<span class="dim">${caption}</span></figcaption>
  <a href="${source}" aria-label="Open native ${title.toLowerCase()} still for ${id}"><img alt="${esc(title+' game view, '+id)}" src="${source}" loading="lazy"></a>
  <div class="credit">${metadata.first.buffer.join(' × ')} PNG &nbsp;·&nbsp; ${link(source,'Open native still')}</div></figure>`;
}
function stillViewer(id,title){
  const [w,h]=m(afterArm+'/'+id).first.buffer;
  const img=(arm,side)=>`<img data-view="${side}" aria-hidden="${side==='before'}" alt="${esc(title+', '+side)}" width="${w}" height="${h}" loading="lazy" draggable="false" src="${arm}/${id}/still.png">`;
  return `<figure class="still-viewer" data-side="after" data-native="false" style="--native-w:${w}px;--native-h:${h}px;--ratio:${w}/${h}">
    <figcaption><span class="badge after" aria-hidden="true"></span><strong data-current aria-live="polite">After · Candidate</strong><span class="dim">${w} × ${h} PNG</span></figcaption>
    <div class="still-controls"><button type="button" data-flip aria-controls="stage-${id}">Show before</button>
    <button type="button" data-zoom aria-pressed="false" aria-controls="stage-${id}">1:1 pixels</button><a data-open href="${afterArm}/${id}/still.png">Open shown PNG</a></div>
    <div class="still-port" id="stage-${id}" role="region" aria-label="${esc(title+', matched game images')}" aria-describedby="help-${id}" tabindex="0">
      <div class="still-stack">${img(beforeArm,'before')}${img(afterArm,'after')}</div></div>
    <p class="credit" id="help-${id}">Switch frames in place with the button or press Space on the image. At 1:1, drag, swipe or use the arrow keys to pan. Select 1:1 again to fit the whole frame.</p>
    </figure>`;
}
function fileList(arm,id){
  const p=arm+'/'+id;const files=[['still.png','Still'],['hud.png','HUD'],['flight.mp4','Flight'],['manifest.json','Settings'],['track.json','Frame track']];
  return files.filter(([file])=>exists(p+'/'+file)).map(([f,t])=>link(p+'/'+f,t)).join(' ');
}
function additionalDiagnostics(id){
  return [['repeat','Repeat control'],['off','Candidate with flags off']].map(([key,label])=>{
    const arm=diagnostic(key,id);
    return arm?`<div class="file-row"><strong>${label}</strong><div>${fileList(arm,id)}</div></div>`:'';
  }).join('');
}
function flightQuery(scene,on=true){
  const signs=on?'':'-';
  return '?'+new URLSearchParams({at:[sDec(scene.lat),sDec(scene.lon),Math.round(scene.altM/.3048)].join(','),aircraft:scene.aircraft,
    sunUtc:scene.utc,weather:scene.wx,flags:['BAY_LIGHT','BAY_SURFACES','BAY_CLOUDS'].map(f=>signs+f).join(','),diag:'1'});
}
function film(s){
  if(!s.film)return '';
  const movie='compare/'+s.id+'.mp4',poster='compare/'+s.id+'-poster.jpg';
  if(!exists(movie)&&preview)return '<p class="tip">The synchronized film will be added after both arms have been recorded.</p>';
  assert(exists(movie),movie+' missing');
  if(!preview&&(!exists(poster)||fs.statSync(path.join(dir,poster)).mtimeMs<fs.statSync(path.join(dir,movie)).mtimeMs)){
    execFileSync('ffmpeg',['-v','error','-nostdin','-y','-i',path.join(dir,movie),'-frames:v','1','-q:v','2',path.join(dir,poster)],{windowsHide:true});
  }
  const take=m(beforeArm+'/'+s.id);
  return `<div class="film"><div class="film-head"><h3>Matched flight</h3><span>${take.outputSeconds} s · ${take.fps} fps export</span></div>
    <video controls playsinline preload="none" ${exists(poster)?'poster="'+poster+'"':''} aria-label="Synchronized before and after flight, ${s.short}"><source src="${movie}" type="video/mp4"></video>
    <div class="credit">${link(movie,'Open the comparison film')} &nbsp;·&nbsp; Before on the left, after on the right</div></div>`;
}
function edgeStudy(id){
  const png='compare/wing-edge.png';
  if(id!=='broken'||preview||!align.edge?.matched||![png,'before/edge/still.png','after/edge/still.png'].every(exists))return '';
  return `<details><summary>Wing crossing the cloud edge</summary>
    <p class="settings">This additional matched still pair places the wing against the cloud. Open the comparison for the native-pixel crops.</p>
    ${stillViewer('edge','Wing crossing the cloud edge')}<div class="credit">${link(png,'Open the matched frames and native crops')}</div>
    <div class="credit">${link('before/edge/still.png','Full original still')} &nbsp;·&nbsp; ${link('after/edge/still.png','Full candidate still')} &nbsp;·&nbsp; ${link('after/edge/manifest.json','Capture settings')} &nbsp;·&nbsp; ${link('compare/alignment.json','Shot alignment')}</div>${additionalDiagnostics('edge')}</details>`;
}
function sunlineStudy(id){
  const shot='sunline';
  if(id!=='sunset'||preview||!align[shot]?.matched||![beforeArm,afterArm].every(arm=>exists(arm+'/'+shot+'/manifest.json')))return '';
  const a=m(beforeArm+'/'+shot),b=m(afterArm+'/'+shot),flight='compare/'+shot+'.mp4';
  if(!a.complete||!b.complete)return '';
  return `<details><summary>Additional sunset flight · Banking across the sun</summary>
    <p class="settings">The stock Photo camera follows the aircraft from ${n(a.first.photo.dist,1)} m. Follow the lit edge of the wing and the shape of the reflection as the aircraft banks. ${exists('compare/sunline-detail.png')?link('compare/sunline-detail.png','Open matched wing and reflection detail'):''}</p>
    ${stillViewer(shot,'Banking across the sun')}${exists(flight)?film({id:shot,short:'Additional sunset bank',film:true}):''}<div class="records">
    ${link('compare/sunline-reference.jpg','Reference 7 beside the original and revised banked flight')}
    ${link('compare/alignment.json','Camera and flight alignment')}</div>
    <div class="file-row"><strong>Original</strong><div>${fileList(beforeArm,shot)}</div></div>
    <div class="file-row"><strong>Candidate</strong><div>${fileList(afterArm,shot)}</div></div>
    ${additionalDiagnostics(shot)}
    <p class="settings">${link(new URL(flightQuery(a.scene),b.origin).href,'Fly the low-sun bay route')} or ${link(new URL(flightQuery(a.scene,false),b.origin).href,'fly it with the pass off')}. Use heading ${a.scene.headingDeg}°, the ${esc(a.first.livery)} livery and Photo yaw ${a.scene.orbit[0]}°, pitch ${a.scene.orbit[1]}° from ${a.scene.orbit[2]} m.</p></details>`;
}
function tileRefinement(check){
  const first=check?.terrain.first.visible,last=check?.terrain.last.visible;
  if(!first||first.onlyBefore.length!==1||first.onlyAfter.length!==4||
    JSON.stringify(first.onlyBefore)!==JSON.stringify(last.onlyBefore)||JSON.stringify(first.onlyAfter)!==JSON.stringify(last.onlyAfter))return '';
  const [z,x,y]=first.onlyBefore[0].split('/').map(Number),kids=new Set(first.onlyAfter);
  for(const i of [0,1])for(const j of [0,1])if(!kids.has([z+1,2*x+i,2*y+j].join('/')))return '';
  return `At both ends one zoom-${z} tile in the original view is subdivided into four zoom-${z+1} tiles in the candidate. They cover the same geographic area.`;
}
function section(s,i){
  const a=m(beforeArm+'/'+s.id),b=m(afterArm+'/'+s.id),o=a.first;
  const rec=s.film?'Flight':'Detail';
  const query=flightQuery(a.scene),gpu=o.gpu.match(/NVIDIA GeForce RTX \d{4}/)?.[0]||o.gpu;
  const off=diagnostic('off',s.id),repeat=diagnostic('repeat',s.id),camera=o.cameraMode==='photo'?'Photo orbit':'World chase';
  const position=a.scene.orbit?`, yaw ${a.scene.orbit[0]}°, pitch ${a.scene.orbit[1]}°, distance ${a.scene.orbit[2]} m`:'';
  const check=align[s.id];
  if(!preview){
    assert.equal(a.mode,'base');assert.equal(b.mode,'on');assert.ok(check?.matched,'The '+s.id+' pair has not passed alignment.');
    assert.deepEqual(check.arms,[beforeArm,afterArm]);assert.deepEqual(check.builds,[a.build,b.build]);
    if(s.film){assert.equal(check.decoded?.compare?.codec_name,'h264');assert.equal(+check.decoded.compare.duration,a.outputSeconds);}
  }
  const tiles=k=>{const v=check.terrain[k].visible;return `${v.common} visible terrain tiles (${v.counts[0]} before, ${v.counts[1]} after)`;};
  const checks=check?`<p class="settings">The two tracks contain ${check.frames[0]} matched ${check.frames[0]===1?'pose':'poses'}.
   Maximum camera difference ${small(check.maxima.cameraWorldM,5)} m and ${small(check.maxima.cameraAngleDeg,5)}°. Input differences ${check.inputDisagreements}.
   World-loading frames ${check.loadingFrames.join(' / ')}. Frames marked sharp ${check.sharpFrames.join(' / ')} (before / after). Sharpness status differed on ${check.sharpStatusDisagreements} frames.
   The views shared ${tiles('first')}${check.frames[0]===1?'':' at the start and '+tiles('last')+' at the end'}. ${tileRefinement(check)}
   ${link('compare/alignment.json','Inspect resident and visible tile counts, sun, wind and camera checks')}.</p>`:'';
  const cameraReplay=b.cameraReplay?`<p class="settings">For this take the candidate replays the original Photo camera transforms before the game renders each frame. Both flights use the same stick inputs. The ${link(beforeArm+'/'+s.id+'/track.json','source track')} and its hash in the ${link(afterArm+'/'+s.id+'/manifest.json','candidate settings')} identify the camera recording.</p>`:'';
  const row=(label,items)=>`<div class="file-row"><strong>${label}</strong><div>${items}</div></div>`;
  return `<section id="${s.id}" aria-labelledby="h-${s.id}">
   <div class="section-title"><div><div class="kicker">${rec} ${String(i+1).padStart(2,'0')} / ${s.short}</div><h2 id="h-${s.id}">${s.title}</h2></div><p>${s.note}</p></div>
   <div class="still-pair"><div class="refs">${s.refs.map(refCard).join('')}</div>${stillViewer(s.id,s.title)}</div>
   ${s.id==='airliner'&&exists('inspection/airliner-off-diagnosis.json')?`<p class="settings">${exists('airliner-probe-minus-a/airliner/geometry.json')?'One flags-off control shifted the close tower’s windows about 3½ pixels vertically while its mean brightness held steady. Fresh original and flags-off captures hit identical wall triangles, UVs and ground heights. The repeated lit-wall difference returned to ordinary control variation. The earlier capture is preserved below.':'The flags-off control also shows variation on a close tower.'} ${link('inspection/airliner-off-diagnosis.json','Read the geometry and brightness measurements')}.</p>`:''}
   <details><summary>See both stills side by side</summary><div class="paired-cards">${gameCard(beforeArm,s.id,'Before','Control')}${gameCard(afterArm,s.id,'After','Flags on')}</div></details>
   ${film(s)}${edgeStudy(s.id)}${sunlineStudy(s.id)}
   <details><summary>Capture settings, raw files and flight link</summary>
    <p class="settings">${esc(a.scene.aircraft==='airliner'?'Stratoliner':'Skylark')} · ${esc(o.livery)} livery · ${camera}${position} · ${n(o.lens,2)}° vertical field of view · heading ${a.scene.headingDeg}° · ${a.scene.altM} m MSL at the start<br>
    ${esc(a.scene.utc)} · sun elevation ${(Math.asin(o.sun.sinEl)*180/Math.PI).toFixed(1)}° · ${esc(o.weather.state)} weather · wind X/Z ${o.weather.windX} / ${o.weather.windZ} m/s · ${o.traffic} traffic contacts<br>
    Enhanced Satellite · ${esc(o.quality)} · ${esc(gpu)} · ${o.buffer.join(' × ')} render buffer</p>
    ${checks}${cameraReplay}${row('Before',fileList(beforeArm,s.id))}${row('After',fileList(afterArm,s.id))}
    ${repeat?row('Repeat control',fileList(repeat,s.id)):''}
    ${off?row('Candidate with flags off',fileList(off,s.id)):''}
    ${exists('airliner-probe-original-a/'+s.id+'/still.png')?row('Geometry check on original',fileList('airliner-probe-original-a',s.id)):''}
    ${exists('airliner-probe-minus-a/'+s.id+'/still.png')?row('Geometry check with flags off',fileList('airliner-probe-minus-a',s.id)):''}
    ${s.id==='overhead'&&exists('before/overhead/diagnostic-no-city-receive.png')?row('Shadow diagnostic',link('before/overhead/diagnostic-no-city-receive.png','City casters retained, receivers disabled')):''}
    <p class="settings">Fly this scene on the local candidate server with ${link(new URL(query,b.origin).href,'the pass enabled')} or ${link(new URL(flightQuery(a.scene,false),b.origin).href,'all three changes off')}. Reuse the query on the review build. The links pin the location, aircraft, weather and sun. Set the heading, camera and livery shown above. The capture used an empty traffic replay.</p>
    <code>${esc(query)}</code></details></section>`;
}
function sDec(v){return Number(v).toString();}
const style=`
:root{color-scheme:dark;--bg:#11171a;--surface:#0a1013;--line:#38454a;--ink:#f7f4ec;--muted:#b6c0c3;--accent:#bce2d3;--warm:#e5bb84}
*{box-sizing:border-box}html{scroll-padding-top:4em}body{margin:0;font:16px/1.5 "Segoe UI",system-ui,sans-serif;background:var(--bg);color:var(--ink)}
.wrap{max-width:1510px;margin:auto;padding:0 clamp(16px,4vw,64px)}header{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:17px 0;border-bottom:1px solid var(--line)}header b{letter-spacing:.24em}header span,.kicker,nav a,.file-row strong,.film-head span{font:600 .73rem/1.4 Consolas,ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase}
header span,.kicker{color:var(--warm)}.intro{padding:clamp(22px,3vw,48px) 0 22px;display:grid;grid-template-columns:1fr minmax(300px,.74fr);gap:20px;align-items:end}h1,h2,h3,p,figure{margin:0}h1,h2{font:500 clamp(2.3rem,5.8vw,5.3rem)/1.02 Georgia,serif;letter-spacing:-.04em}h1{margin-top:7px}h2{font-size:clamp(1.8rem,3.3vw,3.25rem);margin-top:5px}
.intro p,.section-title p,.settings,.tip{color:var(--muted);max-width:72ch}.intro p{font-size:1.04rem}.intro small{display:block;color:var(--accent);font-size:.81rem;margin-top:.55rem}.kicker{display:block}
nav{display:flex;flex-wrap:wrap;gap:8px;position:sticky;top:0;z-index:3;background:var(--bg);border-block:1px solid var(--line);padding:9px 0}nav a{font-size:.81rem;color:var(--ink);padding:8px 11px;letter-spacing:.01em;border:1px solid transparent;text-decoration:none}nav a:hover,nav a:focus-visible{border-color:var(--accent)}
a{color:var(--accent);text-decoration-thickness:1px;text-underline-offset:3px}a:hover{color:white}a:focus-visible,button:focus-visible,summary:focus-visible,video:focus-visible{outline:2px solid var(--warm);outline-offset:3px}
section{padding:clamp(25px,3vw,42px) 0;border-bottom:1px solid var(--line);scroll-margin-top:3.4rem}.section-title{display:grid;grid-template-columns:1fr minmax(260px,.7fr);gap:22px;align-items:end;margin-bottom:18px}
.media{display:grid;grid-template-columns:minmax(150px,.59fr) repeat(2,minmax(0,1fr));gap:clamp(8px,1.25vw,18px);align-items:start}.refs{display:grid;gap:9px}.game a:has(img),.ref-zoom{display:grid;place-items:center;border:1px solid #29373a;background:var(--surface);width:100%;padding:0;overflow:hidden}.game img{display:block;width:100%;height:auto}.ref-zoom{cursor:zoom-in;aspect-ratio:16/9}.ref-zoom img{display:block;width:100%;height:100%;object-fit:contain;min-height:0}.refs:has(.ref+.ref){grid-template-columns:1fr 1fr}.refs:has(.ref+.ref) .ref-zoom{aspect-ratio:1}.refs:has(.ref+.ref) figcaption{font-size:.69rem}
figcaption,.film-head{display:flex;align-items:center;gap:7px;margin:0 0 6px;font-weight:650;font-size:.88rem}.dim,.credit,.film-head span{font-weight:400;color:var(--muted)}figcaption .dim{margin-left:auto;font-size:.79rem}.badge{width:7px;height:7px;display:inline-block;border-radius:50%;background:#aeb9bd}.badge.after{background:var(--accent)}
.credit{font-size:.8rem;margin-top:5px}.film{margin-top:18px}.film-head{justify-content:space-between}.film-head h3{font-size:.97rem}.film video{display:block;width:100%;height:auto;aspect-ratio:1920/580;background:var(--surface);border:1px solid #29373a}.edge-study{display:block;width:min(100%,1000px);height:auto}
@media(min-width:901px){.portrait .ref-zoom{aspect-ratio:1.05}.refs:has(.ref+.ref){grid-template-columns:1fr}.refs:has(.ref+.ref) .ref-zoom{aspect-ratio:2.2}}
details{margin-top:18px;border-top:1px solid var(--line);padding-top:12px}summary{cursor:pointer;font-weight:600}details p{margin:8px 0}.file-row{display:grid;grid-template-columns:minmax(142px,.2fr) 1fr;gap:14px;padding:5px 0}.file-row div{display:flex;flex-wrap:wrap;gap:0 16px}.file-row strong{padding-top:6px;color:var(--muted)}code{background:var(--surface);padding:8px 10px;line-height:1.4;display:block;overflow-wrap:anywhere;color:var(--accent);font-size:.8rem}
#records header{border:0}.records{display:flex;flex-wrap:wrap;gap:7px 20px;margin:13px 0}.context{display:grid;grid-template-columns:repeat(2,minmax(120px,260px));gap:15px;margin:12px 0}.foot{padding:24px 0 32px;color:var(--muted);font-size:.84rem}
dialog{width:min(96vw,1450px);height:min(95vh,1000px);background:var(--surface);color:var(--ink);border:1px solid var(--line);padding:10px 13px}dialog::backdrop{background:#000d}.dialog-head{display:flex;align-items:center;justify-content:space-between;height:42px;gap:8px}dialog img{display:block;width:100%;height:calc(100% - 42px);object-fit:contain}dialog button{padding:7px 15px;background:transparent;border:1px solid var(--line);color:var(--ink);cursor:pointer}
@media(max-width:900px){.media{grid-template-columns:repeat(2,minmax(0,1fr))}.refs{grid-column:1/-1;grid-template-columns:repeat(auto-fit,minmax(80px,190px))!important}.ref-zoom,.refs:has(.ref+.ref) .ref-zoom{aspect-ratio:16/9}.refs:has(.ref+.ref) figcaption{font-size:.8rem}.intro,.section-title{grid-template-columns:1fr;gap:11px}.intro{align-items:start}}
@media(max-width:620px){html{scroll-padding-top:0}nav{position:static;gap:2px}nav a{padding:8px 5px}section{scroll-margin-top:0}.media{display:flex;flex-direction:column;gap:12px}.refs{width:100%}.game{width:100%}.file-row{grid-template-columns:1fr;gap:0}.credit{margin-top:3px}header{font-size:.85rem}header span{font-size:.63rem}.film-head span{font-size:.67rem}}
`;
const nav=scenes.map((s,i)=>`<a href="#${s.id}">${String(i+1).padStart(2,'0')} ${s.short}</a>`).join('');
const viewerStyle=`
.still-pair{display:grid;grid-template-columns:minmax(150px,.30fr) minmax(0,1fr);align-items:start;gap:clamp(12px,1.5vw,24px)}
.still-viewer{min-width:0}.still-controls{display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px;margin:8px 0}
.still-controls button{font:600 .9rem/1.2 "Segoe UI",system-ui,sans-serif;min-height:40px;padding:8px 13px;border:1px solid var(--line);background:var(--surface);color:var(--ink);cursor:pointer}
.still-controls [data-flip]{min-width:108px;background:var(--accent);border-color:var(--accent);color:#15261f}.still-controls button[aria-pressed=true]{border-color:var(--accent);color:var(--accent)}.still-controls a{font-size:.83rem}
.still-port{width:100%;border:1px solid var(--line);background:var(--surface);overflow:hidden}.still-port:focus-visible{outline:2px solid var(--warm);outline-offset:2px}
.still-stack{width:100%;aspect-ratio:var(--ratio);position:relative}.still-stack img{display:block;position:absolute;inset:0;object-fit:contain;width:100%;height:100%;user-select:none}
.still-viewer[data-side=after] [data-view=before],.still-viewer[data-side=before] [data-view=after]{visibility:hidden}
.still-viewer[data-native=true] .still-port{max-height:min(75vh,var(--native-h));overflow:auto;overscroll-behavior:contain;cursor:grab}.still-viewer[data-native=true] .still-stack{width:var(--native-w);height:var(--native-h)}.still-viewer[data-native=true] .still-port.dragging{cursor:grabbing}
.paired-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:12px}.reading-help{border-bottom:1px solid var(--line);padding:12px 0;color:var(--muted)}.reading-help strong{color:var(--ink)}
@media(max-width:900px){.still-pair{grid-template-columns:1fr}.still-pair>.refs{max-width:100%}}@media(max-width:620px){.paired-cards{grid-template-columns:1fr}.still-controls{gap:7px}.still-controls button{min-height:44px}}
`;
const evidence=[['compare/alignment.json','Frame alignment and tile readiness'],['qa.json','Playback and visual inspection'],['regions.json','Image regions and A/A variation'],['timing.json','Capture-free desktop timing']];
for(const [p,t] of [
  ['compare/tracked-daylight.json','Daylight motion tracking'],['inspection/daylight-water-motion-crops.png','Native water detail at four times'],
  ['inspection/surface-program-comparison.txt','Surface shader and shadow tests'],['inspection/playback.json',exists('compare/sunline.mp4')?'Playback check for all twelve files':'Playback check for all nine files'],
  ['checks/facade-programs.txt','Facade shading, cast visibility and mesh cleanup'],['checks/water-regression.json','Original and candidate water checks'],
  ['checks/facade-sunset-patches.json','Backlit facade samples from the corrective preview'],
  ['checks/gallery-viewer.json','Mouse, keyboard and touch viewer checks'],
  ['checks/phone-emulation/report.json','Desktop Chrome touch emulation report'],['checks/phone-emulation/world.png','Desktop touch-emulation game frame']
]){
  if(exists(p))evidence.push([p,t]);
}
const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${preview?'<base href="../">':''}<title>Skyloom · Biscayne Bay visual review</title><style>${style}${viewerStyle}</style></head>
<body><div class="wrap"><header><b>SKYLOOM</b><span>Visual review &nbsp;/&nbsp; December 2026</span></header>
<main><div class="intro"><div><span class="kicker">${preview?'Work in progress · trial frames':'Enhanced Satellite · Candidate review'}</span><h1>Biscayne Bay</h1></div>
<p>Fly the Miami waterfront in daylight, broken clouds and sunset. Compare the native game frames with the supplied references, then watch each matched flight.${!preview&&align.sunline?.matched?' The sunset section includes a fourth flight banking across the sun.':''}
<small>Desktop High · RTX 5080 · 1600 × 900 per arm · No post-capture grade${preview?'':'<br><a href="compare/reference-board.jpg">Open the three-scene contact sheet</a>'}</small></p></div><nav aria-label="Review sections">${nav}<a href="#records">Records</a></nav>
<aside class="reading-help"><strong>Where to look.</strong> The wide chase shows a subtle change in water texture. The strongest surface differences are easier to see on the <a href="#airliner">aircraft and towers up close</a> and the <a href="#overhead">flat roofs overhead</a>. Use “Show before” to alternate at the same position.${exists('compare/visible-differences.png')?' '+link('compare/visible-differences.png','Open the native detail comparisons')+'.':''}</aside>
${progression&&!preview?`<aside class="reading-help"><strong>How the pass developed.</strong> ${link('compare/progression.jpg','Compare the original, first candidate and current candidate')}. Each row shows the same flight pose at the same scale. The first candidate is the version from the earlier review.</aside>`:''}
${scenes.map(section).join('')}
<section id="records"><span class="kicker">Review records</span><h2>Evidence &amp; conditions</h2>
<p class="settings">Each film pairs the same recorded game time and control inputs at 30 frames per second. The playback rate describes the export. The timing report measures completed game renders in separate sessions without capture.</p>
${progression&&!preview&&exists('timing.json')?`<p class="settings">The fixed-High Paris runs clustered at faster and slower frame cadences. That variation limits what the combined median can establish about the pass. See the ${link('timing.json','individual timing runs')}${exists('inspection/paris-run-cadence.json')?' and '+link('inspection/paris-run-cadence.json','the confirmation pair and measured cadence'):''}. On fresh Biscayne launches, median cloud-program readiness was 33.7 seconds with the pass off and 64.1 seconds with it on. Desktop touch emulation exercised the phone profile. Performance on a physical iPhone remains unmeasured.</p>`:''}
<div class="records">${evidence.map(([p,t])=>link(p,t)).join('')}</div>
<p class="settings">All three candidate flags default off. The owner’s desktop review and physical iPhone review remain open. Reference subjects, lenses and scenery differ from the game.</p>
<details><summary>Additional supplied context</summary><p>These two shots concern other routes and framing. They are included for context.</p><div class="context">${[4,5].map(refCard).join('')}</div></details>
</section></main><footer class="foot">Local review media · Biscayne Bay, Florida · The reference images are embedded only in review material.</footer></div>
<dialog aria-labelledby="full-title"><div class="dialog-head"><strong id="full-title"></strong><button type="button" id="close">Close</button></div><img alt=""></dialog><script>
const d=document.querySelector('dialog'),full=d.querySelector('img');for(const b of document.querySelectorAll('.ref-zoom'))b.addEventListener('click',()=>{const img=b.querySelector('img');full.src=img.src;full.alt=img.alt;document.querySelector('#full-title').textContent=b.closest('figure').querySelector('figcaption').textContent+' · '+img.alt;d.showModal()});document.querySelector('#close').onclick=()=>d.close();d.onclick=e=>{if(e.target===d)d.close()};
for(const v of document.querySelectorAll('video'))v.addEventListener('play',()=>{for(const other of document.querySelectorAll('video'))if(other!==v)other.pause()});
for(const f of document.querySelectorAll('.still-viewer')){
 const q=s=>f.querySelector(s),port=q('.still-port'),zoom=q('[data-zoom]'),flip=q('[data-flip]');
 let ticket=0,drag=null,pan=null;
 async function switchFrame(){
   const side=f.dataset.side==='after'?'before':'after',i=q('[data-view='+side+']'),req=++ticket;
   i.loading='eager';
   if(!i.complete||!i.naturalWidth){try{await i.decode()}catch{return}}
   if(req!==ticket)return;
   f.dataset.side=side;const isAfter=side==='after';
   for(const img of f.querySelectorAll('[data-view]'))img.setAttribute('aria-hidden',String(img!==i));
   q('[data-current]').textContent=isAfter?'After · Candidate':'Before · Original';q('.badge').classList.toggle('after',isAfter);
   q('[data-open]').href=i.getAttribute('src');flip.textContent=isAfter?'Show before':'Show after';
 }
 flip.addEventListener('click',switchFrame);
 zoom.addEventListener('click',()=>{
   const full=f.dataset.native!=='true';if(!full)pan=[port.scrollLeft,port.scrollTop];
   f.dataset.native=String(full);zoom.setAttribute('aria-pressed',String(full));
   if(full){port.scrollLeft=pan?pan[0]:(port.scrollWidth-port.clientWidth)/2;port.scrollTop=pan?pan[1]:(port.scrollHeight-port.clientHeight)/2;}
 });
 port.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();switchFrame()}});
 port.addEventListener('pointerdown',e=>{if(f.dataset.native!=='true'||e.pointerType!=='mouse'||e.button!==0)return;
   const bounds=port.getBoundingClientRect();if(e.clientX-bounds.left>=port.clientWidth||e.clientY-bounds.top>=port.clientHeight)return;
   drag=[e.clientX,e.clientY,port.scrollLeft,port.scrollTop,e.pointerId];port.setPointerCapture(e.pointerId);port.classList.add('dragging');port.focus({preventScroll:true});e.preventDefault();});
 port.addEventListener('pointermove',e=>{if(drag&&drag[4]===e.pointerId){port.scrollLeft=drag[2]+drag[0]-e.clientX;port.scrollTop=drag[3]+drag[1]-e.clientY;}});
 port.addEventListener('lostpointercapture',()=>{drag=null;port.classList.remove('dragging')});
}
</script></body></html>`;
const target=path.join(dir,preview?'inspection/gallery-layout-preview.html':'index.html');
fs.writeFileSync(target,html);console.log(`Wrote ${target} with ${shots.length} supplied images and ${scenes.length} matched scenes.`);

function checkLinks(){
  assert(!preview,'Check local links on the completed review.');
  const local=new Set(),embedded=new Set(),flies=[];
  for(const [,value] of html.matchAll(/\b(?:href|src|poster)="([^"]+)"/g)){
    const v=value.replaceAll('&amp;','&');
    if(v.startsWith('data:'))embedded.add(v);
    else if(v.startsWith('#'))assert(html.includes('id="'+v.slice(1)+'"'),'Missing section '+v);
    else if(/^https?:/.test(v))flies.push(v);
    else local.add(v);
  }
  assert.equal(embedded.size,9);assert(shots.every(s=>embedded.has(s.src)),'Changed reference image');
  assert.equal(flies.length,align.sunline?.matched?12:10);assert(flies.every(v=>new URL(v).searchParams.has('flags')));
  const files=[...local].sort(),missing=files.filter(p=>!exists(p));
  const report={exactSuppliedImages:embedded.size,flightLinks:flies.length,localTargets:files.length,missing,files};
  fs.writeFileSync(path.join(dir,'inspection/gallery-files.json'),JSON.stringify(report,null,2)+'\n');
  assert.deepEqual(missing,[],'Missing local media or evidence');console.log(`Verified ${files.length} local files and all nine original reference images.`);
}
if(process.argv.includes('--check-links'))checkLinks();

async function comparisonBoard(withReferences,withHistory=false,sunlineOnly=false){
  const rows=sunlineOnly?[['sunline',7,'Sunset · Banking across the sun']]:[
    withReferences?['airliner',1,'Daylight · Waterfront towers']:['daylight',null,'Daylight · Crossing the causeway'],
    ['broken',6,'Broken clouds · City and bay'],['sunset',7,'Sunset · Backlit wing']
  ];
  const w=withReferences?576:480,h=w*9/16,gutter=12,left=24,top=34,line=32,rowH=h+line+16;
  const headers=['Original game',preview?'Trial · '+preview:'Candidate'];
  if(sunlineOnly)headers.splice(0,2,'Original banked flight','Revised banked flight');
  if(withReferences)headers.unshift('Supplied reference');
  if(withHistory)headers.splice(1,1,'First candidate','Current candidate');
  const width=left*2+w*headers.length+gutter*(headers.length-1),height=top+rows.length*rowH+12,mat='#11171a',axis='#bce2d3';
  const at=c=>left+c*(w+gutter);
  const labels=headers.map((title,c)=>
    `<text x="${at(c)}" y="23" fill="${axis}" font-size="18">${title}</text>`);
  const inputs=[];
  for(const [r,[id,n,title]] of rows.entries()){
    const y=top+r*rowH;
    labels.push(`<text x="${left}" y="${y+22}" fill="#f7f4ec" font-size="16">${title}</text>`);
    labels.push(`<text x="${width-left}" y="${y+22}" text-anchor="end" fill="#aab6ba" font-size="14">${withReferences?'Reference '+String(n).padStart(2,'0'):'Skyloom · Biscayne Bay'}</text>`);
    const src=[path.join(dir,'before',id,'still.png'),path.join(dir,afterArm,id,'still.png')];
    if(withReferences)src.unshift(Buffer.from(shots[n-1].src.split(',')[1],'base64'));
    if(withHistory){
      const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
      const meta=arm=>JSON.parse(fs.readFileSync(path.join(firstDir,arm,id,'manifest.json'),'utf8'));
      const historical=path.join(firstDir,'after',id,'still.png');
      const alignment=JSON.parse(fs.readFileSync(path.join(firstDir,'compare/alignment.json'),'utf8'))[id];
      assert(alignment.matched&&meta('after').complete&&meta('after').mode==='on');
      assert.deepEqual(alignment.builds,[meta('before').build,meta('after').build]);
      assert.equal(hash(src[0]),meta('before').stillSha256,'First candidate has a different original '+id);
      assert.equal(hash(historical),meta('after').stillSha256,'First candidate native still changed '+id);
      assert.equal(hash(src[1]),m(afterArm+'/'+id).stillSha256,'Current candidate native still changed '+id);
      src.splice(1,0,historical);
    }
    for(const [c,file] of src.entries()){
      // Identical presentation scaling for every column. A portrait
      // reference keeps its complete frame in neutral side margins.
      const input=await sharp(file).resize(w,h,{fit:'contain',background:'#0a0d10',kernel:'lanczos3'}).removeAlpha().png().toBuffer();
      inputs.push({input,left:at(c),top:y+line});
    }
  }
  const overlay=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g font-family="Segoe UI,Arial,sans-serif">${labels.join('')}</g></svg>`);
  const documentImage=sharp({create:{width,height,channels:3,background:mat}}).composite([{input:overlay,left:0,top:0},...inputs]);
  // Only the game-only overview belongs in the checkout's review notes.
  const filename=sunlineOnly?path.join(dir,'compare/sunline-reference.jpg')
    :withHistory?path.join(dir,preview?'inspection/gallery-layout-progression.jpg':'compare/progression.jpg')
    :withReferences?path.join(dir,preview?'inspection/gallery-layout-board.jpg':'compare/reference-board.jpg')
    :preview?path.join(dir,'inspection/gallery-layout-game.webp'):path.join(__dirname,'game-comparison.webp');
  if(withReferences||withHistory)documentImage.jpeg({quality:withReferences?94:90,chromaSubsampling:'4:4:4'});
  else documentImage.webp({quality:86,smartSubsample:true});
  await documentImage.toFile(filename);
  console.log('Wrote '+filename+' ('+width+' × '+height+')');
}
if(!pageOnly&&(!preview||process.argv.includes('--proof-board')))(async()=>{
  const bankOnly=process.argv.includes('--sunline-board');
  if(!bankOnly){await comparisonBoard(true);await comparisonBoard(false);if(progression)await comparisonBoard(false,true);}
  if(!preview&&align.sunline?.matched)await comparisonBoard(true,false,true);
  else assert(!bankOnly,'No matched final supplemental flight for this review.');
})().catch(e=>{console.error(e);process.exitCode=1;});
