// node scripts/inspect-preview/measure.cjs before|after [desktop|portrait|landscape] [origin]
const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const [arm = 'after', view = 'desktop', origin = 'http://127.0.0.1:3256'] = process.argv.slice(2);
assert.ok(['before','after'].includes(arm), 'Choose before or after');
const before = arm === 'before', touch = view !== 'desktop';
const [width, height] = ({desktop:[1440,900],portrait:[390,844],landscape:[844,390]})[view];
const out = path.resolve('.graphics-review/inspect', arm + (process.env.RUN_LABEL || ''), view);
fs.mkdirSync(out, {recursive:true});
const result = {arm, view, width, height, errors:[]};

function instrument() {
  const contexts = [], seen = new WeakSet();
  const old = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    const start = performance.now();
    const ctx = old.call(this, type, ...args);
    if (ctx && type.includes('webgl') && !seen.has(ctx)) {
      seen.add(ctx);
      const ext = ctx.getExtension('WEBGL_debug_renderer_info');
      contexts.push({t:start, cost:performance.now()-start, gpu:ext && ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)});
    }
    return ctx;
  };
  const find = id => document.querySelector('[data-testid="inspect-' + id + '"]');
  const shown = el => {
    let opacity = 1;
    for (let e = el; e && opacity >= .9; e = e.parentElement) opacity *= +getComputedStyle(e).opacity;
    return el && opacity >= .9;
  };
  const rows = [];
  let current;
  function begin(e) {
    if (window.cycling && e.type==='keydown' && ['e','q'].includes(e.key)) {
      // Warp changes the distance order. Capture the expected neighbour at
      // each input before the game's key listener runs, including on touch.
      const list = window.__fly.traffic.items.filter(t=>t.meta && t.stale!==2).sort((a,b)=>a.distM-b.distM);
      const from = window.__flyStore.getState().inspectHex;
      const i = list.findIndex(t=>t.hex===from);
      const next = list[(i + (e.key==='e'?1:-1) + list.length) % list.length];
      window.cycling.push({from, key:e.key, expected:next.hex, flight:next.meta.flight.trim()});
    }
    if (!window.armed) return;
    const {kind, hex, event} = window.armed;
    if (e.type !== event) return;
    window.armed = null;
    current = {kind, hex, t:performance.now()};
    rows.push(current);
  }
  for (const type of ['keydown','pointerup','pointerdown','click']) addEventListener(type,begin,true);
  function sample() {
    const t = performance.now(), row = current;
    if (row) {
      const delta = t - row.t;
      const card = find('card');
      const s = window.__flyStore.getState();
      if (!row.hex && !card && !s.inspectHex) { row.returned = delta; current = null; }
      else if (row.hex && row.hex === s.inspectHex && card) {
        const live = window.__fly.traffic.tracks.get(row.hex);
        const title = card.querySelector('h2');
        if (title?.textContent.trim() === live?.meta?.flight?.trim()) {
          row.dom ??= delta;
          if (row.ready == null && shown(title) && shown(find('chase')) && shown(find('warp'))) row.ready = delta;
          const speed = find('telemetry')?.querySelectorAll('output')[1];
          const gs = Math.round(Math.hypot(live.fix1.vE, live.fix1.vN)*1.943844);
          if (row.speed == null && parseInt(speed?.textContent,10) === gs && shown(speed)) row.speed = delta;
          const stage = find('turntable');
          if (row.model == null && (stage?.dataset.ready === row.hex || stage?.querySelector('div[aria-hidden="true"]')?.style.opacity === '0')) row.model = delta;
          if (row.model != null && row.speed != null && row.ready != null) current = null;
        }
      }
    }
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
  window.takeResults = () => ({
    rows: rows.map(r => {
      const gl = contexts.filter(c=>c.t>=r.t && c.t<r.t+1200);
      return {...r, contexts:gl.length, contextMs:gl.reduce((a,c)=>a+c.cost,0)};
    }),
    gpu:contexts[0]?.gpu, tier:window.__flyStore.getState().qualityTier,
    contexts:contexts.filter(c=>c.t>=rows[0].t), sceneRemounts:window.__flyStats?.sceneRemounts,
  });
}
function project(hex) {
  const f = window.__fly, t = f.traffic.tracks.get(hex);
  const d = Math.hypot(t.rx - f.flight.pos.x, t.rz - f.flight.pos.z);
  const p = f.flight.pos.clone().set(t.rx - f.origin.anchor.x, t.ryd - window.__flyAirDrop(d,t.ryd), t.rz - f.origin.anchor.z).project(f.camera);
  return [(p.x+1)*innerWidth/2, (1-p.y)*innerHeight/2];
}
(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist']});
  const page = await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1});
  page.on('pageerror',e=>result.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error' && /GLSL|WebGLProgram|Shader Error/.test(m.text())) result.errors.push(m.text().slice(0,1500))});
  const shot = name=>page.screenshot({path:path.join(out,name+'.png')});
  const wait = ms=>page.waitForTimeout(ms);
  const armNow = (kind,hex,event='keydown')=>page.evaluate(data=>{window.armed=data},{kind,hex,event});
  const press = async (key,hex,kind='switch')=>{
    await armNow(kind,hex); await page.keyboard.press(key); await wait(hex ? 1260 : 820);
    assert.equal(await page.evaluate(()=>window.__flyStore.getState().inspectHex),hex);
  };
  const tap = async locator => touch ? locator.tap() : locator.click();
  const first = 'a01c01', second = 'a01c02', third = 'a01c03';
  try {
    await page.addInitScript(instrument);
    await page.addInitScript({path:path.join(__dirname,'scenario.js')});
    await page.goto(origin+'/?graphicsReview=1&measure=1'+(before?'&flags=-QUICK_INSPECT':''),{waitUntil:'domcontentloaded',timeout:90000});
    await page.waitForFunction(()=>window.inspectReady,undefined,{timeout:190000});
    assert.equal(await page.locator('[data-fly-root][data-flight-ui]').count(),before?0:1);
    await wait(Number(process.env.SETTLE || 2600));
    const [x,y] = await page.evaluate(project,first);
    console.log('pick',x,y);
    if (!touch) {
      await page.mouse.move(x,y);
      await page.waitForFunction(h=>window.__fly.hoverHex===h,first,{timeout:3000});
    }
    await armNow('open',first,touch?'pointerdown':'pointerup');
    if(touch) await page.touchscreen.tap(x,y); else await page.mouse.click(x,y);
    await wait(1350);
    await shot('open');
    assert.equal(await page.evaluate(()=>window.__flyStore.getState().inspectHex),first);
    if(touch) {
      const next = page.getByRole('button',{name:'Next nearby aircraft'});
      await armNow('switch',second,'click'); await tap(next); await wait(1400);
      assert.equal(await page.evaluate(()=>window.__flyStore.getState().inspectHex),second);
    } else await press('e',second);
    await shot('photo');
    for(const [key,hex] of [['e',third],['q',second],['q',first],['e',second],['e',third],['q',second],['q',first]]) await press(key,hex);
    await press('Escape',null,'close');
    Object.assign(result,await page.evaluate(()=>window.takeResults()));
    assert.equal(result.rows.length, 10);
    assert.ok(result.rows.slice(0,9).every(r=>Number.isFinite(r.ready) && Number.isFinite(r.speed)));
    if(!before) assert.equal(result.contexts.length, 0, 'A new WebGL context was created');
    console.table(result.rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==='number'?Math.round(v):v]))));
    console.log(result.gpu, result.tier);
    const open = hex=>page.evaluate(h=>window.__flyStore.getState().setInspectHex(h),hex);
    await open(first); await wait(1300);
    await tap(page.getByTestId('inspect-chase')); await wait(1450);
    result.escort = await page.evaluate(()=>{
      const s=window.__flyStore.getState();
      return {hex:s.lockedHex, lock:s.lockState, camera:s.cameraMode, inspect:s.inspectHex, order:window.__fly.escort?.hex};
    });
    await shot('escort');
    console.log(result.escort);
    assert.ok(result.escort.order===first && !result.escort.inspect && result.escort.camera==='cinema' && ['formation','intercepting'].includes(result.escort.lock));
    if (touch) await tap(page.getByRole('button',{name:'Release the escort'}));
    else await page.keyboard.press('f');
    await wait(450);
    assert.equal(await page.evaluate(()=>window.__fly.escort),null);
    await open(third); await wait(1200);
    const epoch = await page.evaluate(()=>window.__flyStore.getState().warpEpoch);
    await tap(page.getByTestId('inspect-warp')); await wait(1200);
    result.warp = await page.evaluate(()=>{const s=window.__flyStore.getState();return {epoch:s.warpEpoch,inspect:s.inspectHex}});
    assert.equal(result.warp.epoch,epoch+1); assert.equal(result.warp.inspect,null);
    if (!before) {
      const test = page.getByTestId('inspect-card');
      const portrait = page.getByTestId('inspect-turntable');
      await open(second);
      await page.locator('[data-ready="'+second+'"]').waitFor();
      await wait(350);
      // The delayed photo may offer a button, but it cannot replace the mesh.
      const model = await portrait.locator('canvas').elementHandle();
      await tap(test.getByRole('button',{name:'Photo',exact:true}));
      assert.ok(await page.getByTestId('inspect-photo-credit').isVisible());
      await tap(test.getByRole('button',{name:'Model',exact:true}));
      assert.ok(await model.evaluate(c=>c.isConnected));
      result.photoKeepsCanvas = true;
      const cardInfo = await test.evaluate(c=>{
        const css = el=>el.getBoundingClientRect().toJSON();
        const targets = [...c.querySelectorAll('button')].map(css);
        const scroll = c.querySelector('[data-scroll]');
        return {rect:css(c), overflow:c.scrollWidth-c.clientWidth, scroll:scroll.scrollHeight-scroll.clientHeight,
          controls:targets.length, smallest:Math.min(...targets.flatMap(v=>[v.width,v.height])),
          credit:css(document.querySelector('[data-zone="attribution"] > div')),
          action:css(c.querySelector('[data-testid="inspect-warp"]'))};
      });
      console.log('layout',cardInfo);
      result.layout=cardInfo;
      assert.ok(cardInfo.smallest>=44 && cardInfo.overflow===0 && cardInfo.action.bottom<=height);
      if (view === 'portrait') assert.equal(cardInfo.scroll, 0, 'Initial phone view must show all actions');
      assert.ok(cardInfo.rect.bottom <= cardInfo.credit.top + 1, 'Credit bar obscured');
      const rect = await portrait.boundingBox();
      const signature = ()=>model.evaluate(c=>c.toDataURL('image/webp',.7).length);
      const old = await signature();
      const px=rect.x+rect.width*.4,py=rect.y+rect.height*.45;
      if(touch){
        const cdp=await page.context().newCDPSession(page);
        const finger=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y}]:[]});
        await finger('touchStart',px,py);
        await finger('touchMove',px+85,py+15);
        await finger('touchEnd');
      }else{
        await page.mouse.move(px,py);await page.mouse.down();
        await page.mouse.move(px+110,py+16,{steps:12});await page.mouse.up();
      }
      await wait(350);
      result.rotated=await signature()!==old;
      assert.ok(result.rotated);
      await shot('rotated');
      const details = test.getByRole('button',{name:/^Details/});
      await details.evaluate(button=>{
        window.detailEvents=[];
        for(const type of ['pointerdown','pointerup','pointercancel','click']) {
          button.addEventListener(type,()=>window.detailEvents.push(type),{once:true});
        }
      });
      await tap(details);
      await wait(250);
      result.detailEvents = await page.evaluate(()=>window.detailEvents);
      assert.ok(result.detailEvents.includes('click'), JSON.stringify(result.detailEvents));
      assert.equal(await page.getByTestId('inspect-hex').textContent(),second.toUpperCase());
      assert.ok(await page.getByTestId('inspect-spot-log').count());
      await page.getByTestId('inspect-spot-log').scrollIntoViewIfNeeded();
      await shot('record');
      await tap(test.getByRole('button',{name:/^Back to flight data/}));
      await tap(test.getByRole('button',{name:'Close aircraft details'}));
      await open(first);
      await wait(150);
      await page.evaluate(()=>{window.cycling=[]});
      const keys = ['e','e','q','e','q','e'];
      for (const key of keys) await page.keyboard.press(key);
      await wait(750);
      const steps = result.cycles = await page.evaluate(()=>window.cycling);
      assert.equal(steps.length,keys.length);
      assert.equal(steps[0].from,first);
      for (let i=1; i<steps.length; i++) assert.equal(steps[i].from,steps[i-1].expected);
      assert.equal(await page.evaluate(()=>window.__flyStore.getState().inspectHex),steps.at(-1).expected);
      result.rapid=await portrait.getAttribute('data-ready');
      assert.equal(result.rapid,steps.at(-1).expected);
      assert.equal(await test.locator('h2').textContent(),steps.at(-1).flight);
      await page.evaluate(()=>{
        const r=window.__fly;
        r.traffic.tracks.set('fffacc',{hex:'fffacc',meta:{flight:'HOLD',r:'N100',t:'C172',iconType:'prop'},archetype:2,stale:2,fix1:null,
          rx:r.flight.pos.x+1500,ry:r.flight.pos.y,rz:r.flight.pos.z+350,distM:1540});
        window.__flyStore.getState().setInspectHex('fffacc');
      });
      await wait(200);
      result.frozen=await page.getByTestId('inspect-chase').isDisabled();
      assert.ok(result.frozen && await page.getByTestId('inspect-warp').isEnabled());
      await page.evaluate(()=>window.__fly.traffic.tracks.delete('fffacc'));
      await wait(1300);
      assert.equal(await test.count(),0);
      result.autoClosed = true;
      console.log('PASS photo, controls, drag, details, rapid switches, stale and lost');
    }
    assert.deepEqual(result.errors,[]);
  } catch(e) {
    await shot('error').catch(()=>{});
    console.error(result.errors.slice(0,2)); throw e;
  } finally {
    fs.writeFileSync(path.join(out,'metrics.json'),JSON.stringify(result,null,2));
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1});
