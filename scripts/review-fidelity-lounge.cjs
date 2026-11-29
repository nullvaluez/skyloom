// Exercise the shipping lounge entry and optics. Visual and timing modes run in
// separate browser processes. Example: node scripts/review-fidelity-lounge.cjs
// <url-with-flags> <output-directory> timing|views [airport] [noon|dusk|night|rain]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { replayPoll } = require('./fidelity-traffic-replay.cjs');
const { flightBuildId } = require('./fidelity-run-meta.cjs');
const { captureMotion } = require('./fidelity-motion.cjs');

const [base, output, mode, airport = 'KCMH', light = 'noon'] = process.argv.slice(2);
assert.ok(base && output && ['timing', 'views', 'trace'].includes(mode), 'Supply a URL, output directory and timing, views or trace');
const airportHours = {
  KCMH: [17, 0, 5], KJFK: [16, 0, 4], EGLL: [12, 20, 0], LOWI: [11, 19, 0], YSSY: [2, 7, 13],
};
const hours = airportHours[airport];
assert.ok(hours && ['noon', 'dusk', 'night', 'rain'].includes(light));
const url = new URL(base);
url.searchParams.set('graphicsReview', '1');
const hour = hours[light === 'dusk' ? 1 : light === 'night' ? 2 : 0];
url.searchParams.set('sunUtc', new Date(Date.UTC(2026, 5, 21, hour)).toISOString());
url.searchParams.set('weather', light === 'rain' ? 'overcast' : 'baseline');

function summarize(intervals) {
  if (!intervals.length) return null;
  const sorted = intervals.slice().sort((a, b) => a - b);
  const n = sorted.length, ms = sorted.reduce((total, value) => total + value, 0);
  const p = fraction => sorted[Math.min(n - 1, Math.floor(n * fraction))];
  const over25 = sorted.filter(value => value > 25).length;
  const over100 = sorted.filter(value => value > 100).length;
  return { intervals: n, durationMs: ms, fps: n * 1000 / ms, p50: p(.5), p95: p(.95), p99: p(.99),
    worst: sorted.at(-1), over25, over25Pct: 100 * over25 / n, over100, over100PerMinute: 60000 * over100 / ms };
}

async function run() {
  fs.mkdirSync(output, { recursive: true });
  const args = ['--use-angle=d3d11', '--ignore-gpu-blocklist'];
  // The throughput harness uses the same player counter path. WebDriver would
  // otherwise enable the diagnostic per-draw census in a capture-free run.
  if (mode === 'timing') args.push('--disable-blink-features=AutomationControlled');
  const browser = await chromium.launch({ channel: 'chrome', args });
  const report = { airport, light, mode, url: url.href, browser: browser.version(), shots: [], errors: [], states: [] };
  const save = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    if (process.env.FLY_REVIEW_CLIP_EDGES === '0') {
      await page.addInitScript(() => { window.__flyLoungeSmoothOverride = { enabled:true, clipAirfieldEdges:false }; });
      report.airfieldEdges = 'original sample range, with the other lounge smoothing changes enabled';
    }
    page.on('pageerror', error => report.errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && /Shader Error|WebGLProgram|context lost/i.test(message.text())) report.errors.push(message.text());
    });
    if (process.env.FLY_RECORDED_TRAFFIC) {
      const feed = JSON.parse(fs.readFileSync(process.env.FLY_RECORDED_TRAFFIC, 'utf8'));
      assert.ok(Array.isArray(feed.ac ?? feed.aircraft));
      report.trafficReplay = (feed.ac ?? feed.aircraft).length;
      await page.route('**/api/aircraft?*', route => route.fulfill({ json: replayPoll(feed) }));
    }
    await page.addInitScript(({rain, views}) => {
      localStorage.setItem('fly-controls-seen', '1');
      localStorage.setItem('fly-sound-on', '0');
      if (views) {
        localStorage.setItem('fly-quality-tier', 'high');
        window.__flyGovPin = 'hold';
        window.__flyCloudFreeze = true;
      }
      if (rain) window.__flyWeatherOverride = { cloudCoverPct: 100, visM: 7500, precip: 'rain', tempC: 12, windDirDeg: 230, windMps: 8 };
    }, {rain: light === 'rain', views: mode === 'views'});
    const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 120000 });
    assert.ok(response?.ok(), 'The game document did not load');
    report.buildId = flightBuildId(await response.text());
    await page.getByTestId('title-screen').getByTestId('watch-airport').click({ timeout: 120000 });
    await page.locator('#airport-search').fill(airport);
    await page.getByTestId('airport-result-' + airport).click();
    const enteredAt = Date.now();
    const entryState = () => page.evaluate(() => {
      const runtime = window.__fly, watch = runtime?.airportWatch, state = window.__flyStore?.getState();
      const geo = watch?.center && runtime.engine?.worldToGeo?.(watch.center);
      const ground = geo && runtime.engine?.getGroundAt?.(geo.x,geo.y);
      const drawn = watch?.center && runtime.engine?.getGroundInfoAtWorld?.(watch.center);
      let drawnTile = drawn?.object;
      while (drawnTile && !drawnTile.isTile) drawnTile = drawnTile.parent;
      const provided = watch?.center && runtime.engine?._groundProvider?.(watch.center.x,watch.center.z);
      return { screen:state?.screen, browserOpen:state?.airportBrowserOpen, loading:runtime?.worldLoading,
        boot:window.__flyBoot?.pct, active:watch?.active, validated:watch?.validated, notice:watch?.notice,
        seatPending:watch?.seatPending, site:watch?.site?.ident, runway:watch?.site?.runwayId,
        centre:watch?.center, ground:ground ? { zoom:ground.tileZ, elevation:ground.elev } : null,
        drawn:drawn ? { zoom:drawnTile?.z, elevation:drawn.location?.z } : null,
        provided, terrain:runtime?.terraStats, terrainFocus:runtime?.engine?.map?.rootTile?.flyArrivalGround ?? null,
        text:document.body.innerText.slice(0,1500) };
    });
    const delayedEntry = mode === 'views' && process.env.FLY_REVIEW_ENTRY_DIAG === '1'
      ? setTimeout(async () => {
        try {
          const state = await entryState();
          fs.writeFileSync(path.join(output,'entry-progress.json'),JSON.stringify(state,null,2));
        } catch { /* The tab may have closed as the delayed probe started. */ }
      }, 50000) : null;
    try {
      await page.waitForFunction(() => window.__fly?.airportWatch?.validated && window.__flyBoot?.pct === 100 &&
        !window.__fly.worldLoading && window.__flyComposer?.renderer, null, { timeout: 180000 });
    } catch (error) {
      report.entry = await entryState();
      if (mode === 'views') await page.screenshot({path:path.join(output,'entry-failure.png')});
      throw error;
    } finally {
      clearTimeout(delayedEntry);
    }
    report.readyMs = Date.now() - enteredAt;
    if (mode === 'views' && process.env.FLY_REVIEW_ENTRY_DIAG === '1') report.placement = await entryState();
    report.hardware = await page.evaluate(() => {
      const renderer = window.__flyComposer.renderer, gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
      return { renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null,
        viewport: [innerWidth, innerHeight], buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        dpr: renderer.getPixelRatio(), preset: window.__flyStore.getState().qualityTier, governor: window.__flyGov?.state?.(),
        cadence: window.__flyFrame?.cadenceState?.(), requested: window.__flyFrame?.frameCadence?.() };
    });
    const state = async label => {
      const current = await page.evaluate(() => {
        const r = window.__fly, w = r.airportWatch, renderer = window.__flyComposer.renderer;
        const weather = r.weather?.wx;
        return { seat: w.seatId, eye: { ...w.eyeLocal }, yaw: w.yaw, pitch: w.pitch, mag: w.optics?.mag, binocular: w.binocular,
          weather: weather ? { sky:weather.state, precipitation:weather.precip, intensity:weather.precipT } : null,
          exposureStops: r.loungeExposureStops, verifiedSubject: !!w.observatory?.selectedIsVisible,
          opticDensity: window.__flyComposer.passes.flatMap(pass=>pass.effects??[]).find(effect=>effect.uniforms?.has('opticDensity'))?.uniforms.get('opticDensity').value ?? 0,
          cadence: window.__flyFrame?.cadenceTruthState?.() ?? null,
          selected: w.selected, tracking: w.tracking, traffic: r.traffic?.tracks?.size, room: r.loungeStats,
          calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, dpr: renderer.getPixelRatio() };
      });
      report.states.push({ label, ...current });
      if (mode === 'views') {
        const file = airport + '-' + light + '-' + label + '.png';
        await page.screenshot({ path: path.join(output, file) });
        report.shots.push(file);
      }
      save();
    };
    const sit = async id => {
      await page.evaluate(id => {
        const w = window.__fly.airportWatch;
        w.binoculars(false); w.clearSelection(); w.sit(id);
      }, id);
      await page.waitForFunction(id => {
        const w = window.__fly.airportWatch;
        return w.posture === 'seated' && w.seatId === id;
      }, id, { timeout: 90000 });
      await page.evaluate(() => window.__fly.airportWatch.resetLook());
    };
    const raise = async () => {
      return page.evaluate(() => {
        const w = window.__fly.airportWatch;
        const rows = w.snapshot().filter(row => row.inFront && row.stale === 0 && row.category !== 'ground');
        const visible = w.observatory?.snapshot().contacts ?? [];
        const subject = rows.find(row => visible.some(contact => contact.hex === row.hex && contact.visibility === 'verified-airfield')) ?? rows[0];
        if (subject) w.select(subject.hex);
        w.binoculars(true, { acquire: Boolean(subject) }); w.setMagnification(20);
        return { selected: w.selected, available: !!subject };
      });
    };
    if (mode === 'views') {
      if (light === 'rain') await page.waitForFunction(() => {
        const weather = window.__fly?.weather?.wx;
        return weather?.precip === 'rain' && weather.precipT > 0.1;
      }, null, { timeout: 90000 });
      await page.waitForTimeout(5000);
      const seats = await page.evaluate(() => window.__fly.airportWatch.seats.map(s => s.id));
      for (const id of seats) {
        await sit(id);
        await page.waitForTimeout(800);
        await state(id);
        if (id === 'window') {
          report.subject = await raise();
          await page.waitForTimeout(1400);
          await state('binocular');
        }
      }
      // Revisit after streaming, keeping the cold first view as its own image.
      await sit('window');
      await page.waitForTimeout(2000);
      await state('window-settled');
      await captureMotion(page,output,'raise-binoculars',async () => {
        await page.waitForTimeout(500);
        report.settledSubject = await raise();
        await page.waitForTimeout(2500);
      });
      await state('binocular-settled');
      // Capture the optical curve and its zero-weight control on one locked
      // sightline. The original update still runs on both arms. Rendering and
      // tracking continue during the captures and are recorded in each state.
      if (process.env.FLY_OPTICS_CALIBRATE === '1') {
        const found = await page.evaluate(() => {
          const effect = window.__flyComposer.passes.flatMap(p=>p.effects??[]).find(e=>e.uniforms?.has('opticDensity'));
          if (!effect) return false;
          const update = effect.update;
          effect.update = function (...args) {
            update.apply(this,args);
            this.uniforms.get('opticDensity').value = 0;
          };
          window.__restoreReviewMeter = () => { effect.update = update; };
          return true;
        });
        assert.ok(found,'The optical response is absent from the served render chain');
        await page.waitForTimeout(250);
        await state('optics-neutral');
        await page.evaluate(() => { window.__restoreReviewMeter(); delete window.__restoreReviewMeter; });
        await page.waitForTimeout(250);
        await state('optics-metered');
      }
    } else {
      // Mark intervals by their ending draw. The first frame across each action
      // stays in the distribution, including long transitions and first raises.
      await page.evaluate(diagnostic => {
        const composer = window.__flyComposer, original = composer.render;
        const meter = window.__fidelityLoungeMeter = { phase: 'wide', rows: [], hidden: false };
        if (diagnostic && PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) {
          meter.longFrames = [];
          meter.observer = new PerformanceObserver(entries => {
            for (const e of entries.getEntries()) meter.longFrames.push({
              start:e.startTime, end:e.startTime+e.duration, duration:e.duration,
              scripts:e.scripts.map(s=>({name:s.sourceFunctionName,invoker:s.invoker,ms:s.duration,
                bundle:s.sourceURL?.split('/').at(-1),position:s.sourceCharPosition})),
            });
          });
          meter.observer.observe({type:'long-animation-frame'});
        }
        composer.render = function (...args) {
          const result = original.apply(this, args);
          meter.rows.push([performance.now(), meter.phase]);
          if (document.hidden) meter.hidden = true;
          return result;
        };
        meter.restore = () => { composer.render = original; };
      },mode === 'trace');
      const phase = name => page.evaluate(name => { window.__fidelityLoungeMeter.phase = name; }, name);
      await page.waitForTimeout(22000);
      await phase('first-binocular');
      report.subject = await raise();
      await page.waitForTimeout(22000);
      let cpu;
      if (mode === 'trace' && process.env.FLY_REVIEW_SEAT_CPU === '1') {
        cpu = await page.context().newCDPSession(page);
        await cpu.send('Profiler.enable');
        await cpu.send('Profiler.setSamplingInterval',{interval:250});
        await cpu.send('Profiler.start');
      }
      await phase('seat-transition');
      await sit('upper-nook');
      await phase('reading-nook');
      if (cpu) {
        await page.waitForTimeout(1200);
        const {profile} = await cpu.send('Profiler.stop');
        fs.writeFileSync(path.join(output,'terrain-transition.cpuprofile'),JSON.stringify(profile));
        await cpu.detach();
      }
      await page.waitForTimeout(cpu ? 20800 : 22000);
      const sample = await page.evaluate(diagnostic => {
        const meter = window.__fidelityLoungeMeter;
        meter.restore();
        meter.observer?.disconnect();
        const census=diagnostic?window.__flyStats?.census:null;
        return { rows: meter.rows, hidden: meter.hidden, longFrames:meter.longFrames,
          stalls:census?.stalls?.intervals,programs:census?.programs?.afterReveal };
      },mode === 'trace');
      assert.ok(!sample.hidden && sample.rows.length > 20, 'The timing window lost visibility or the main composer');
      const byPhase = {}, all = [];
      for (let i = 1; i < sample.rows.length; i++) {
        const [now, label] = sample.rows[i], dt = now - sample.rows[i - 1][0];
        (byPhase[label] ??= []).push(dt);
        all.push(dt);
      }
      report.frames = summarize(all);
      report.phases = Object.fromEntries(Object.entries(byPhase).map(([label, values]) => [label, summarize(values)]));
      report.raw = sample.rows;
      if (mode === 'trace') {
        const draws = sample.rows.slice(1).map(([to,label],i)=>({label,from:sample.rows[i][0],to,ms:to-sample.rows[i][0]}));
        report.traces = Object.fromEntries(Object.keys(byPhase).map(label=>{
          const frame = draws.filter(d=>d.label===label).sort((a,b)=>b.ms-a.ms)[0];
          const overlaps = (a,b) => a<frame.to && b>frame.from;
          return [label,{...frame,stalls:sample.stalls?.filter(s=>overlaps(s.from,s.to)),
            longFrames:sample.longFrames?.filter(e=>overlaps(e.start,e.end))}];
        }));
        report.firstUsePrograms = sample.programs;
        report.airfieldHeights = await page.evaluate(() => {
          const r = window.__fly, ground = r.airfieldGround, site = r.airportWatch.site;
          const extent = ground?.model?.extent;
          if (!extent || !ground.ready) return null;
          const values = [];
          for (let j=0;j<=32;j++) for (let i=0;i<=32;i++) {
            const x=extent.minX+(extent.maxX-extent.minX)*i/32;
            const z=extent.minZ+(extent.maxZ-extent.minZ)*j/32;
            values.push(ground.surfaceY(site.x+x*site.k,site.z+z*site.k));
          }
          return {extent,version:ground.version,values};
        });
      }
      await state('end');
      console.log(JSON.stringify({ airport, frames: report.frames, subject: report.subject }));
    }
    if (mode === 'views') report.ledger = await page.evaluate(() => window.__flyFrameLedger?.() ?? window.__flyStats?.census?.stalls?.summary?.() ?? null);
    assert.deepEqual(report.errors, []);
  } catch (e) {
    report.failure = e.message;
    throw e;
  } finally {
    save();
    await browser.close();
  }
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
