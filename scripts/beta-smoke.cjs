/* Production fixture checks: real emitted JavaScript, workers and WebGL.
 * SwiftShader / viewport emulation prove correctness, never device performance. */
const {spawn}=require('node:child_process');
const {mkdirSync,writeFileSync,readdirSync,readFileSync}=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {attachFixture,fixturePin}=require('./_fixture');
const {departureId,waitForDeparture}=require('./_hangar-pick'); // G2G W0.8: either hangar departure UI
const { evidence, buildDir } = require('./beta-paths.cjs');
const OUT=path.resolve(evidence);mkdirSync(OUT,{recursive:true});
const PORT=Number(process.env.PORT||3094),base=`http://127.0.0.1:${PORT}`;
const flags=process.env.BETA_FLAGS||'';
const desktopQuality=process.env.BETA_QUALITY||'high';
// Keep bundled Chromium as the CI default; local runs can select installed
// Chrome with the same PLAYWRIGHT_CHANNEL override as the World Pass tools.
const browserChannel=process.env.PLAYWRIGHT_CHANNEL;
if(!['low','medium','high','ultra'].includes(desktopQuality))throw Error('Invalid BETA_QUALITY');
const rows=[];
function check(name,ok,detail){rows.push({name,ok,detail});console.log(`${ok?'PASS':'FAIL'} ${name}${detail?' '+JSON.stringify(detail):''}`);if(!ok)throw Error(name);}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
// SHIP PASS RL-1 (FLY_SHIP_PASS.md 4.1 W0.5b): on software GL (SwiftShader:
// the CI runner and the cloud venue) the live title renders at 1-3 fps and a
// trusted Playwright click never completes — the actionability log reads
// "done scrolling" and the CDP mouse dispatch is never acknowledged (measured:
// `title-settings` and `Invert pitch` each sat 90 s). The product is fine on a
// GPU; the input pipeline is starved. So on software GL every press asserts
// what Playwright's actionability would (attached, visible, enabled, in view,
// and the topmost element at its centre is the control itself) IN THE PAGE,
// then clicks through the DOM; keys are dispatched as DOM KeyboardEvents. Every
// check still asserts the EFFECT. On a GPU the trusted path is unchanged.
let software=false;const presses={trusted:0,dom:0};
async function reachable(locator){
  await locator.waitFor({state:'visible'});
  const r=await locator.evaluate(el=>{
    el.scrollIntoView({block:'center',inline:'center'});
    const b=el.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2,hit=document.elementFromPoint(x,y);
    const style=getComputedStyle(el);
    return{size:b.width>0&&b.height>0,enabled:!el.disabled&&el.getAttribute('aria-disabled')!=='true',events:style.pointerEvents!=='none'&&style.visibility!=='hidden',
      hit:!!hit&&(hit===el||el.contains(hit)||[...(el.labels||[])].some(l=>l===hit||l.contains(hit))),top:hit?hit.outerHTML.slice(0,120):null};
  });
  if(!(r.size&&r.enabled&&r.events&&r.hit))throw Error('control is not actionable: '+JSON.stringify(r));
}
async function press(locator){
  if(!software){await locator.click();presses.trusted++;return;}
  await reachable(locator);await locator.evaluate(el=>el.click());presses.dom++;
}
async function tick(locator){
  if(!software){await locator.check();presses.trusted++;return;}
  await reachable(locator);
  if(!await locator.evaluate(el=>{if(!el.checked)el.click();return el.checked;}))throw Error('checkbox did not check');
  presses.dom++;
}
const KEY_CODES={Escape:'Escape',p:'KeyP',l:'KeyL'};
async function key(page,k){
  if(!software){await page.keyboard.press(k);presses.trusted++;return;}
  await page.evaluate(([k,code])=>{const t=document.activeElement&&document.activeElement!==document.body?document.activeElement:document;
    for(const type of['keydown','keyup'])t.dispatchEvent(new KeyboardEvent(type,{key:k,code,bubbles:true,cancelable:true,composed:true}));},[k,KEY_CODES[k]||k]);
  presses.dom++;
}
// Evidence screenshots are not checks. On software GL the live canvas can keep
// Playwright's screenshot waiting on a frame for minutes (the R24 lesson; CI run
// 51 sat 30 s on journal-desktop.png and failed a run whose checks all passed),
// so they get the software allowance and, there only, a miss is logged instead
// of failing the smoke. On a GPU a screenshot failure still fails the run.
async function shot(pg,file){
  try{await pg.screenshot({path:path.join(OUT,file),timeout:software?120000:30000});}
  catch(e){if(!software)throw e;console.log(`NOTE screenshot ${file} not captured on software GL (evidence only): ${String(e.message).split('\n')[0]}`);}
}
async function ready(){for(let i=0;i<120;i++){try{if((await fetch(base)).ok)return;}catch{}await delay(500);}throw Error('Production server did not become ready');}
(async()=>{
 let server,browser,fixture,page;let log='',renderer='unavailable';
 try{
  if(!process.env.BETA_EXTERNAL_SERVER){server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(PORT)],{env:{...process.env,FLY_BUILD_DIR:buildDir,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe'],windowsHide:true});server.stdout.on('data',b=>{log+=b;});server.stderr.on('data',b=>{log+=b;});}
  await ready();
  browser=await chromium.launch({...(browserChannel?{channel:browserChannel}:{}),args:[...(process.env.BETA_SOFTWARE==='1'?['--use-angle=swiftshader']:process.platform==='win32'?['--use-angle=d3d11']:[]),'--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
  fixture=await attachFixture(context);
  // Exercise the real weather adapter with an observation, rather than the
  // world fixture's intentional {found:false} response. No runtime weather pin.
  await context.route('**/api/weather?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({found:true,source:'beta-fixture',cloudCoverPct:70,visM:20000,windMps:5,windDirDeg:90,precip:'none',tempC:20,observedAt:Date.now(),availability:'live'})}));
  await context.addInitScript(({pin,quality})=>{window.__flyTileFixture=pin;localStorage.setItem('fly-sound-on','0');localStorage.setItem('fly-quality-tier',quality);},{pin:fixturePin(fixture.url),quality:desktopQuality});
  page=await context.newPage();const errors=[];page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
  // Review exposes the existing diagnostic handles. No feature, world-style,
  // title-bypass or quality-governor pins are applied.
  await page.goto(base+'/?graphicsReview=1'+(flags?'&flags='+encodeURIComponent(flags):''),{waitUntil:'domcontentloaded'});
  await page.getByTestId('title-screen').waitFor({timeout:60000});
  renderer=await page.evaluate(()=>{const g=document.createElement('canvas').getContext('webgl2');const e=g?.getExtension('WEBGL_debug_renderer_info');const name=e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'unknown';g?.getExtension('WEBGL_lose_context')?.loseContext();return name;});
  console.log('Renderer',renderer);
  software=process.env.BETA_TRUSTED_INPUT!=='1'&&/SwiftShader|llvmpipe|softpipe|Software/i.test(renderer);console.log('Input',software?'DOM presses (software GL)':'trusted');
  // Software GL also blocks the page's main thread for minutes at a time while
  // it links first-use programs (measured here: a locator.evaluate on a visible
  // button sat 90 s). Waits get the room; no check is relaxed.
  if(software)page.setDefaultTimeout(Number(process.env.BETA_SOFTWARE_TIMEOUT_MS||300000));
  check('production title offers destination discovery',await page.getByTestId('title-explore').isVisible());
  await press(page.getByTestId('title-settings'));
  await page.getByLabel('Steering sensitivity',{exact:true}).waitFor();
  check('settings keep weather and time live without condition presets',await page.getByTestId('conditions-panel').count()===0);
  check('?graphicsReview=1 keeps both look rows (PLAYER_SURFACE review surface)',await page.getByTestId('settings-visuals-classic').isVisible()&&await page.getByTestId('settings-visuals-enhanced').isVisible()&&await page.getByTestId('settings-style-toy').isVisible());
  await page.getByLabel('Steering sensitivity',{exact:true}).fill('1.25');
  await tick(page.getByLabel('Invert pitch',{exact:true}));
  check('comfort settings persist',await page.evaluate(()=>JSON.parse(localStorage.getItem('fly-explorer-preferences-v1')).settings.invertPitch));
  await press(page.getByTestId('settings-close'));
  await press(page.getByTestId('title-logbook'));
  await page.getByText('Your world, one flight at a time',{exact:true}).waitFor();
  check('journal has six regional collections',await page.locator('.explorer-collections article').count()===6);
  await shot(page,'journal-desktop.png');
  await key(page,'Escape');
  await press(page.getByTestId('title-takeoff-landing'));
  await page.getByTestId('hangar').waitFor();
  await page.getByLabel('Find an airport or runway').fill('LOWI');
  const picker=page.getByRole('region',{name:'Worldwide airports'});
  // The search answers with a row or with a reason: fail with the reason, not after five silent minutes.
  const innsbruck=picker.getByRole('button',{name:/Innsbruck.*LOWI/}).first();
  await innsbruck.or(picker.getByRole('alert')).first().waitFor();
  if(!await innsbruck.count())throw Error('Airport search failed: '+await picker.getByRole('alert').innerText());
  // The picker gives a request 15 s. On software GL the page's own thread stands still for longer than that (CI run on
  // 29 December: "The user aborted a request. Retry search"), so there, and there only, press the row again as a player would.
  const airportError=picker.getByRole('alert');
  for(let again=0;;again++){
    await press(innsbruck);
    await page.waitForFunction(()=>document.querySelector('#departure-airport')?.value.startsWith('LOWI:') ||
      document.querySelector('.airport-picker [role="alert"]'),null,{polling:100});
    if(!await airportError.count())break;
    const said=await airportError.innerText();
    if(!software||again===4||!/abort|timed? ?out/i.test(said))throw Error('Innsbruck selection failed: '+said);
    console.log('NOTE the airport took longer than its 15 s on software GL, pressed again');
  }
  await waitForDeparture(page,'LOWI:');
  check('regional airport loads into preparation',await departureId(page).then(v=>!!v&&v.startsWith('LOWI:')));
  check('generic airport does not promise apron operations',await page.getByRole('button',{name:'Apron',exact:true}).count()===0);
  await shot(page,'airport-desktop.png');
  // Execute the actual webpack worker asset, using Comlink's wire protocol.
  // This catches errors hidden by a successful bundler/static lint pass.
  const chunks=path.resolve(buildDir,'static/chunks');
  const workerModule=readdirSync(chunks).find(f=>f.endsWith('.js')&&readFileSync(path.join(chunks,f),'utf8').includes('async buildTile('));
  const moduleId=workerModule?.split('.')[0];
  // Webpack splits the worker module from its executable bootstrap. Loading
  // the module chunk alone only registers factories and cannot answer RPCs.
  // The minifier writes chunk 6000 as 6e3 in that list: no worker was found on GitHub on 26 December.
  const workerFile=moduleId&&readdirSync(chunks).find(f=>{if(!f.endsWith('.js'))return false;const code=readFileSync(path.join(chunks,f),'utf8');const group=code.match(/Promise\.all\(\[([\de,]+)\]\.map\([\w$]+\.e,[\w$]+\)\)/)?.[1].split(',').map(n=>String(Number(n)));return code.includes('importScripts(')&&(code.includes(`.e(${moduleId})`)||group?.includes(moduleId));});
  check('production vector worker asset located',!!workerFile,workerFile);
  const worker=await page.evaluate(async file=>{
    const w=new Worker('/_next/static/chunks/'+file);let n=0;
    const rpc=(method,args=[])=>new Promise((resolve,reject)=>{const id=String(++n),timer=setTimeout(()=>{w.removeEventListener('message',message);reject(Error('worker RPC timeout '+method));},30000);const message=e=>{if(e.data.id!==id)return;clearTimeout(timer);w.removeEventListener('message',message);e.data.type==='HANDLER'?reject(Error(JSON.stringify(e.data.value))):resolve(e.data.value);};w.addEventListener('message',message);w.postMessage({id,type:'APPLY',path:[method],argumentList:args.map(value=>({type:'RAW',value}))});});
    try{await rpc('init');const z=14,lon=-73.9857,lat=40.7484,x=Math.floor((lon+180)/360*2**z),y=Math.floor((1-Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))/Math.PI)/2*2**z);const tile=await rpc('buildTile',[z,x,y,'full',{}]);return {empty:tile.empty,vertices:tile.building?.pos?.length||tile.land?.pos?.length||0,keys:Object.keys(tile)};}finally{w.terminate();}
  },workerFile);
  check('bundled worker builds real fixture geometry',worker.vertices>0&&!worker.empty,worker);
  await press(page.getByTestId('hangar-back'));
  await press(page.getByTestId('title-explore'));
  await press(page.getByTestId('hangar-fly'));
  await page.getByTestId('explorer-guide').waitFor({timeout:software?300000:90000});
  check('first flight starts with skippable guidance',await page.getByRole('button',{name:'Skip tips',exact:true}).isVisible());
  await press(page.getByRole('button',{name:'Skip tips',exact:true}));
  // The title is visible before streaming engines latch their worker request.
  // Judge the normal first flight after the world is ready, without forcing a
  // latch or bypassing any title/hangar controls.
  await page.waitForFunction(()=>window.__fly?.worldLoading!==true&&window.__flyBoot?.pct===100&&!!window.__flyStats?.worldPass?.request);
  const world=await page.evaluate(()=>window.__flyStats.worldPass);
  const worldAllowed=['high','ultra'].includes(desktopQuality);
  const worldStreams=['truth','arrival','reach','look','ground'];
  check('desktop smoke exercises the selected World Pass tier',world.state.preset===desktopQuality&&world.state.allowed===worldAllowed&&worldStreams.every(stream=>world.request[stream]?.on===(worldAllowed&&!flags.split(',').includes('-WORLD_'+stream.toUpperCase()))),{quality:desktopQuality,key:world.state.key});
  await page.waitForFunction(()=>window.__fly.weather?.wx.source==='beta-fixture');
  await key(page,'p');await page.getByTestId('photo-composition').waitFor();
  check('photo composition has no weather or time override controls',await page.getByTestId('flight-conditions').count()===0&&await page.getByTestId('photo-conditions').count()===0&&await page.getByTestId('conditions-panel').count()===0);
  const frozen=await page.evaluate(()=>({position:window.__fly.flight.pos.toArray(),time:window.__fly.explorerVisualTime}));
  await delay(2000);
  check('photo composition freezes flight and local animation time',await page.evaluate(before=>{const r=window.__fly;return r.flight.pos.toArray().every((v,i)=>v===before.position[i])&&r.explorerVisualTime===before.time;},frozen));
  const liveWeather=await page.evaluate(()=>JSON.stringify(window.__fly.weather.wx));
  // Historical session preferences must not become a hidden weather override.
  await page.evaluate(()=>{window.__flyStore.getState().setConditionsWeather('fog');window.__flyStore.getState().setConditionsHour(0);});
  await delay(1500);
  check('legacy condition choices cannot alter the frozen live scene',await page.evaluate(before=>JSON.stringify(window.__fly.weather.wx)===before,liveWeather));
  // The failed encode must not earn a photograph or leave the shutter busy.
  await page.evaluate(()=>{window.__betaToBlob=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(callback){callback(null);};});
  await press(page.getByTestId('photo-shutter'));await page.getByText('capture failed',{exact:true}).first().waitFor();
  check('failed photo encoding awards no photograph',await page.evaluate(()=>!(JSON.parse(localStorage.getItem('fly-exploration-v1')||'{"photos":[]}').photos?.length)));
  await page.evaluate(()=>{HTMLCanvasElement.prototype.toBlob=window.__betaToBlob;delete window.__betaToBlob;});
  // Windows Chrome can offer native file sharing too. This check asserts the
  // download fallback, so record native support for the actual exported File
  // while declining sharing for this one capture. Restore the browser's
  // original capability immediately after the checked export, even on failure.
  await page.evaluate(()=>{
    const originalCanShare=navigator.canShare,ownCanShare=Object.getOwnPropertyDescriptor(navigator,'canShare');
    const nativeWouldShare=[];
    window.__betaPhotoShare={nativeWouldShare,restore:()=>{
      if(ownCanShare)Object.defineProperty(navigator,'canShare',ownCanShare);else delete navigator.canShare;
    }};
    Object.defineProperty(navigator,'canShare',{configurable:true,value(data){
      try{nativeWouldShare.push(typeof originalCanShare==='function'&&originalCanShare.call(navigator,data));}catch(error){nativeWouldShare.push(String(error));}
      return false;
    }});
  });
  try{
    // A picture may take the software card longer than the fifteen seconds the shutter waits for one: then a player presses again.
    const shutter=page.getByTestId('photo-shutter'),failed=page.getByText('capture failed',{exact:true}).first();
    await failed.waitFor({state:'hidden'});
    const arrives=page.waitForEvent('download');arrives.catch(()=>{});
    let download=null;
    for(let n=0;!download&&n<(software?12:1);n++){
      await press(shutter);
      download=await Promise.race([arrives,failed.waitFor().then(()=>null,()=>null)]);
      if(!download)await failed.waitFor({state:'hidden'});
    }
    if(!download)throw Error('every photograph failed');
    await download.saveAs(path.join(OUT,'flight-memory.png'));
    const bytes=readFileSync(path.join(OUT,'flight-memory.png'));
    const photoDownload={filename:download.suggestedFilename(),bytes:bytes.length,png:bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))};
    check('photo export produces a PNG',photoDownload.filename.endsWith('.png')&&photoDownload.png,photoDownload);
  }finally{
    const nativeWouldShare=await page.evaluate(()=>{
      const state=window.__betaPhotoShare;if(!state)return [];
      try{return state.nativeWouldShare;}finally{state.restore();delete window.__betaPhotoShare;}
    });
    console.log('Photo native sharing support',JSON.stringify(nativeWouldShare));
  }
  await press(page.getByTestId('photo-exit'));
  await key(page,'Escape');
  check('flight and pause menus have no manual condition controls',await page.getByTestId('flight-conditions').count()===0&&await page.getByTestId('conditions-panel').count()===0);
  await press(page.getByRole('button',{name:'Resume',exact:true}));
  await delay(1500);
  check('photo exit automatically resumes feed weather despite legacy preferences',await page.evaluate(()=>{const w=window.__fly.weather;return w.wx.source===w.data.source&&w.wx.source!=='player'&&w.wx.source!=='adventure';}));
  await key(page,'l');
  await page.locator('.explorer-photos figure').first().waitFor();
  check('successful photograph appears in the journal',await page.locator('.explorer-photos figure').count()===1);
  await shot(page,'memory-journal.png');await key(page,'Escape');
  // The player is told the feed is gone: the classic status line ("Live traffic
  // is unavailable...") or, with CALM_HUD (on since the Play Pass), the dock
  // notice ("Live traffic is offline for now..."), which shows 15 s after the
  // loss for 9 s. An in-page observer records whichever text appears, so a
  // starved software-GL page cannot miss the 9 s window between polls.
  await page.evaluate(()=>{window.__betaTrafficNotice=null;const re=/Live traffic is (?:unavailable|offline)[^.]*\./;
    const look=t=>{if(!window.__betaTrafficNotice&&t){const m=re.exec(t);if(m)window.__betaTrafficNotice=m[0];}};
    new MutationObserver(ms=>{for(const m of ms){if(m.type==='characterData')look(m.target.data);for(const n of m.addedNodes){if(n.nodeType===3)look(n.data);else if(n.nodeType===1&&n.tagName!=='SCRIPT')look(n.textContent);}}}).observe(document.body,{subtree:true,childList:true,characterData:true});});
  await context.route('**/api/aircraft?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ac:[],availability:'unavailable',error:'offline'})}));
  await page.waitForFunction(()=>window.__fly?.dataStatus?.traffic?.state==='unavailable',null,{timeout:software?300000:60000});
  await page.waitForFunction(()=>!!window.__betaTrafficNotice,null,{timeout:software?300000:60000});
  check('feed loss is told to the player',/^Live traffic is (unavailable|offline)/.test(await page.evaluate(()=>window.__betaTrafficNotice)),await page.evaluate(()=>window.__betaTrafficNotice));
  check('feed loss leaves exploration available',await page.getByTestId('title-screen').count()===0);
  await page.evaluate(()=>{const gl=[...document.querySelectorAll('canvas')].map(c=>c.getContext('webgl2')).find(Boolean);window.__betaContext=gl.getExtension('WEBGL_lose_context');if(!window.__betaContext)throw Error('Context-loss extension missing');window.__betaContext.loseContext();});
  await page.getByRole('alertdialog',{name:'Graphics recovery'}).waitFor();
  check('context loss exposes a recovery action',await page.getByRole('button',{name:'Restart Skyloom',exact:true}).isVisible());
  await page.evaluate(()=>window.__betaContext.restoreContext());await press(page.getByRole('button',{name:'Resume flight',exact:true}));
  check('restored graphics resume through an explicit action',await page.getByRole('alertdialog',{name:'Graphics recovery'}).count()===0);
  await context.close();
  const phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});await attachFixture(phone);
  await phone.addInitScript(pin=>{window.__flyTileFixture=pin;localStorage.setItem('fly-quality-tier','low');Object.defineProperty(navigator,'webdriver',{get:()=>false});},fixturePin(fixture.url));
  const p=await phone.newPage();p.setDefaultTimeout(software?Number(process.env.BETA_SOFTWARE_TIMEOUT_MS||300000):90000);p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'/'+(flags?'?flags='+encodeURIComponent(flags):''),{waitUntil:'domcontentloaded'});await p.getByTestId('title-explore').waitFor({timeout:software?300000:60000});
  check('phone viewport title has no horizontal overflow',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await press(p.getByTestId('title-settings'));await p.getByLabel('Steering sensitivity',{exact:true}).waitFor();
  check('phone settings have no manual condition controls',await p.getByTestId('conditions-panel').count()===0);
  // SHIP PASS RL-3 (D11, PLAYER_SURFACE on): an ordinary player gets one look,
  // so the Visuals and Map style rows are gone outside review and automation.
  check('ordinary players get one look: no Visuals or Map style rows',await p.getByTestId('settings-visuals').count()===0&&await p.getByTestId('settings-visuals-classic').count()===0&&await p.getByTestId('settings-style-toy').count()===0);
  await shot(p,'settings-phone.png');
  await press(p.getByTestId('settings-close'));await press(p.getByTestId('title-explore'));await p.getByTestId('hangar').waitFor();await shot(p,'prepare-phone.png');
  check('phone preparation supports the same destination flow',await p.getByTestId('hangar-mode').getAttribute('data-mode')==='free');
  check('production browser has no uncaught errors',errors.length===0,errors);
  await phone.close();
 }catch(e){rows.push({name:'smoke completed',ok:false,detail:e.stack});console.error(e.message);if(page&&!page.isClosed()){await page.screenshot({path:path.join(OUT,'failure.png'),timeout:10000}).catch(()=>{});const state=await page.evaluate(()=>({boot:window.__flyBoot,loading:window.__fly?.worldLoading,phase:window.__flyStore?.getState().phase,camera:window.__flyStore?.getState().cameraMode,screen:window.__flyStore?.getState().screen})).catch(()=>null);console.error('Failure state',state);}process.exitCode=1;}
 finally{await browser?.close();await fixture?.close();server?.kill();writeFileSync(path.join(OUT,'production-server.log'),log);writeFileSync(path.join(OUT,'smoke.json'),JSON.stringify({at:new Date().toISOString(),venue:renderer+'; phone viewport emulated',input:software?'dom (software GL)':'trusted',presses,flags,rows},null,2));}
})();
