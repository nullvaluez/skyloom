// Exercise a production flight, including the optical camera and a hot hangar
// swap. Pass an optional directory to keep one actual cockpit image per aircraft.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { attachFixture, fixtureEnabled, fixturePin } = require('./_fixture');
const { captureMotion } = require('./fidelity-motion.cjs');
const { flightBuildId } = require('./fidelity-run-meta.cjs');

const airframes = ['fighter','military','warbird-jet','warbird-prop','prop','glider','bizjet','airliner','cargo','flying-wing','f35','c17','concorde'];
const reviewMode = process.argv[4];
const benchmarkDecks = ['airliner','warbird-prop','f35'];
const artReview = ['fidelity','compact','benchmarks'].includes(reviewMode);
const geometryReview = process.argv[4] === 'geometry' || process.env.FLY_REVIEW_MESH_HASHES === '1';
const reviewTurns = id => process.env.FLY_REVIEW_FLEET_SIDES === '1' || benchmarkDecks.includes(id);

async function hashOpticalDeck(page, id) {
  return page.evaluate(id => new Promise((resolve, reject) => {
    const r = window.__flyComposer.renderer, draw = r.render;
    const timer = setTimeout(() => { r.render = draw; reject(new Error('No optical draw for ' + id)); }, 20000);
    r.render = function (scene, camera) {
      const result = draw.call(this, scene, camera);
      if (camera?.near !== .016 || camera.far !== 14 || this.getScissorTest() ||
          window.__fly.cockpitPreparations?.[id]?.status !== 'ready' || window.__fly.flight.aircraftVisual?.id !== id) return result;
      clearTimeout(timer);
      this.render = draw;
      const rows = [];
      const hex = buffer => Array.from(new Uint8Array(buffer), value=>value.toString(16).padStart(2,'0')).join('');
      scene.traverse(mesh => {
        if (!mesh.isMesh) return;
        const geo = mesh.geometry, attrs = Object.entries(geo.attributes).sort(([a],[b])=>a.localeCompare(b));
        if (geo.index) attrs.unshift(['index',geo.index]);
        const buffers = attrs.map(async ([name,attribute]) => {
          const array = attribute.array ?? attribute.data?.array;
          const bytes = new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
          return [name,attribute.itemSize,attribute.normalized,array.constructor.name,hex(await crypto.subtle.digest('SHA-256',bytes))];
        });
        rows.push(Promise.all(buffers).then(buffers=>[mesh.name,buffers]));
      });
      Promise.all(rows).then(async meshes => resolve({
        meshes:meshes.length, sha256:hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(meshes)))),
      })).catch(reject);
      return result;
    };
  }), id);
}

async function matchedDeckViews(page, out, id, turns = reviewTurns(id)) {
  // Fixed Paris approach for image comparisons only. Run all the ordinary
  // controls and the real pilot/interior cameras after placing the aircraft.
  await page.evaluate(() => {
    const flight = window.__fly.flight;
    if (window.__fidelityFixedFlight === flight) return;
    window.__fidelityFixedFlight = flight;
    const step = flight.step.bind(flight);
    const x = 6378137 * 2.246 * Math.PI / 180;
    const z = -6378137 * Math.asinh(Math.tan(48.889 * Math.PI / 180));
    flight.step = (dt, controls) => {
      step(dt, controls);
      flight.pos.set(x, 2072 * .3048, z);
      flight.heading = 37 * Math.PI / 180; flight.pitch = -.055;
      flight.bank = 0; flight.turnRate = 0; flight.pitchRate = 0; flight.speed = 399 / 1.94384449;
    };
  });
  const angles = turns ? [['forward',0],['left',-.56],['right',.56]] : [['forward',0]];
  const states = [];
  for (const [look, yaw] of angles) {
    // Start at a repeatable head stop, then drive a fixed input delta. The
    // input must be consumed by a real pilot frame before taking the image.
    await page.evaluate(() => Object.assign(window.__fly.input.freeLook, { active:true, dx:-2, dy:2 }));
    await page.waitForFunction(() => window.__fly.input.freeLook.dx === 0);
    await page.evaluate(yaw => Object.assign(window.__fly.input.freeLook, {active:true, dx:(1.56+yaw)/2.8, dy:-.7/1.9}), yaw);
    await page.waitForFunction(() => window.__fly.input.freeLook.dx === 0);
    await page.waitForTimeout(600);
    const file = id + (look === 'forward' ? '' : '-' + look) + '.png';
    const data = await page.evaluate(() => {
      const r = window.__fly, camera = r.camera;
      const layers = window.__flyStats?.census?.layers;
      return { pose:r.flight.pos.toArray(), heading:r.flight.heading, camera:camera?.quaternion.toArray(), fov:camera?.fov,
        dpr:window.__flyComposer.renderer.getPixelRatio(), preparation:r.cockpitPreparation,
        layerTotals:layers ? {calls:layers.calls,triangles:layers.triangles,rows:layers.rows} : null };
    });
    await page.screenshot({path:path.join(out,file)});
    states.push({file,look,yaw,...data});
  }
  await page.evaluate(() => { window.__fly.input.freeLook.active = false; });
  fs.writeFileSync(path.join(out,id+'-views.json'),JSON.stringify(states,null,2));
}

async function runFlight(browser, base, out, mobile) {
  const viewport = mobile ? {width:844,height:390} : {width:1400,height:840};
  const context = await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1});
  const errors = [];
  let driverWarnings = 0;
  try {
    if (fixtureEnabled()) {
      const fixture = await attachFixture(context);
      await context.addInitScript(pin=>{window.__flyTileFixture=pin;},fixturePin(fixture.url));
    }
    await context.addInitScript(matched=>{
      localStorage.setItem('fly-controls-seen','1');
      localStorage.setItem('fly-sound-on','0');
      if (matched) {
        localStorage.setItem('fly-quality-tier','high');
        window.__flyGovPin='hold';
        window.__flyCloudFreeze=true;
      }
      localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done'}}));
    },artReview || geometryReview);
    const page = await context.newPage();
    page.on('pageerror',err=>{errors.push(err.message); console.error(err.message);});
    page.on('console',msg=>{
      const detail=msg.text();
      // Chrome/D3D11 also emits this driver warning with both cockpit flags
      // disabled. Keep its count visible alongside the actual shader failures.
      if (msg.type()==='warning' && detail.includes('GL_INVALID_VALUE: glGetProgramiv: Program object expected.')) driverWarnings++;
      else if (/Shader Error|GL_INVALID|error in program/i.test(detail)) errors.push(detail);
    });
    const url = new URL(base);
    url.searchParams.set('graphicsReview','1');
    url.searchParams.set('at',artReview || geometryReview?'48.889,2.246,2072':'48.835,2.305,4920');
    if (!(artReview || geometryReview) || !url.searchParams.has('sunUtc')) url.searchParams.set('sunUtc','2026-06-21T14:00:00Z');
    url.searchParams.set('weather','baseline');
    url.searchParams.set('aircraft',mobile?'concorde':'fighter');
    const launch = async () => {
      const response = await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:150000});
      if (out && (artReview || geometryReview)) fs.writeFileSync(path.join(out,mobile?'touch-run.json':'desktop-run.json'), JSON.stringify({
        url:url.href, buildId:flightBuildId(await response.text()), browser:browser.version(), viewport, mobile,
      }, null, 2));
      await page.waitForFunction(id=>
        window.__flyBoot?.pct===100 && window.__flyStore?.getState().screen==='flight' &&
        window.__fly?.lastLaunch?.aircraftId===id && window.__fly.flight.aircraftVisual?.id===id,
      url.searchParams.get('aircraft'),{timeout:180000});
    };
    await launch();
    const seat = desired => page.waitForFunction(on=>{
      const s=window.__flyStore.getState();
      return s.f35PilotSeat === on && window.__fly.input?.pilotLook === on && !window.__fly.worldLoading;
    },desired,{timeout:90000});
    const selectDeck = async id => {
      await page.evaluate(id=>window.__flyStore.getState().setAircraftId(id),id);
      await page.waitForFunction(id=>window.__fly.flight.aircraftVisual?.id===id,id);
      await seat(true);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    };
    await seat(true);
    if (mobile) {
      for (const desired of [false,true]) {
        await page.getByTestId('touch-fab').tap();
        await page.getByTestId('touch-seat').tap();
        await seat(desired);
      }
      if (out) await page.screenshot({path:path.join(out,'touch-concorde.png')});
      await page.setViewportSize({width:390,height:844});
      await page.getByTestId('touch-fab').tap();
      await page.getByTestId('touch-seat').tap();
      await seat(false);
      await launch();
      await seat(false);
      await page.getByTestId('touch-fab').tap();
      await page.getByTestId('touch-seat').tap();
      await seat(true);
      if (out) await page.screenshot({path:path.join(out,'touch-portrait.png')});
      console.log('Portrait touch controls and saved outside view passed');
      console.log('Touch panel switched the camera both ways');
      if (out && reviewMode === 'compact') {
        for (const [orientation, size] of [['portrait',{width:390,height:844}],['landscape',viewport]]) {
          await page.setViewportSize(size);
          const directory = path.join(out, orientation);
          fs.mkdirSync(directory,{recursive:true});
          for (const id of airframes) {
            await selectDeck(id);
            await matchedDeckViews(page,directory,id,false);
          }
          console.log('Recorded '+airframes.length+' compact decks in '+orientation);
        }
      }
    } else {
      const toggle = page.getByTestId('switch-f35-view');
      await toggle.click();
      await seat(false);
      await toggle.click();
      await seat(true);
      // The terrain reveal and airborne warp can briefly hold simulation after
      // the camera is ready. Wait for movement before sending flight hotkeys.
      const start = await page.evaluate(()=>window.__fly.flight.pos.toArray());
      await page.waitForFunction(([x,y,z])=>window.__fly.flight.pos.distanceTo({x,y,z})>10,start);
      console.log('Desktop button switched the camera both ways');
      const geometryHashes = {};
      for (const id of reviewMode === 'benchmarks' ? benchmarkDecks : airframes) {
        await selectDeck(id);
        if (geometryReview) geometryHashes[id] = await hashOpticalDeck(page,id);
        if(out && artReview) {
          if (reviewTurns(id)) await captureMotion(page,out,id+'-head-turn',()=>matchedDeckViews(page,out,id));
          else await matchedDeckViews(page,out,id);
        }
        else if(out && !geometryReview) await page.screenshot({path:path.join(out,id+'.png')});
        await page.keyboard.press('4'); await seat(false);
        await page.keyboard.press('4'); await seat(true);
        console.log(id+' cockpit → outside → cockpit');
      }
      if (geometryReview && out) fs.writeFileSync(path.join(out,'geometry-hashes.json'),JSON.stringify(geometryHashes,null,2));
      await page.keyboard.press('p');
      await page.waitForFunction(()=>window.__flyStore.getState().cameraMode==='photo' && !window.__fly.input.pilotLook);
      await page.keyboard.press('p'); await seat(true);
      console.log('Photo mode returned to the cockpit');
    }
    assert.deepEqual([...new Set(errors)],[]);
    if (driverWarnings) console.log('Chrome glGetProgramiv driver warnings: '+driverWarnings);
  } finally { await context.close(); }
}

async function main() {
  const base = process.argv[2] || 'http://localhost:3000';
  const out = process.argv[3];
  if (out) fs.mkdirSync(out,{recursive:true});
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
  try {
    if (reviewMode !== 'compact') await runFlight(browser,base,out,false);
    if (reviewMode !== 'geometry' && reviewMode !== 'benchmarks') await runFlight(browser,base,out,true);
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
