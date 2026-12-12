/** Measure the live F-35 mix in an isolated browser. Set FLY_URL to the server. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 650 }, serviceWorkers: 'block' });
    const wait = fn => page.waitForFunction(fn, null, { timeout: 90000 });
    const errors = [];
    page.on('pageerror', error => {
      errors.push(error.message);
      console.error('Browser error', (error.stack || error.message).slice(0, 650));
    });
    await page.addInitScript(() => {
      localStorage.setItem('fly-quality-tier', 'low');
      localStorage.setItem('fly-sound-on', '1');
      localStorage.setItem('fly-f35-view', 'outside');
      localStorage.setItem('fly-challenge-v1', '0');
      localStorage.setItem('fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done', steeringInput: 'keyboard' } }));

      // Measure at each actual output. Also tap the generic texture gains if
      // a previous aircraft has already constructed them in this session.
      const upstream = new WeakMap();
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (dest, ...args) {
        const result = connect.call(this, dest, ...args);
        const inputs = upstream.get(dest) ?? new Set();
        inputs.add(this);
        upstream.set(dest, inputs);
        return result;
      };
      window.sampleEngineMix = async seconds => {
        const a = window.__fly.audio, v = a.recording.voice;
        const nodes = { defaultEngine: a.engGain, music: a.music, airflow: a.windGain, master: a.master };
        if (v) Object.assign(nodes, { recording: v.gain, exhaust: v.exhaust.gain });
        for (const gain of upstream.get(a.effects) ?? []) {
          if (!(gain instanceof GainNode)) continue;
          const filter = [...(upstream.get(gain) ?? [])][0];
          if (!(filter instanceof BiquadFilterNode)) continue;
          const source = [...(upstream.get(filter) ?? [])][0];
          if (source instanceof AudioBufferSourceNode && source.loop && source !== a.windSrc) {
            nodes['texture-' + source.buffer.duration] = gain;
          }
        }
        const rows = Object.entries(nodes).map(([name, node]) => {
          const meter = a.ctx.createAnalyser();
          meter.fftSize = 16384;
          node.connect(meter);
          return { name, node, meter, levels: [] };
        });
        const samples = new Float32Array(16384);
        const until = a.ctx.currentTime + seconds;
        do {
          await new Promise(done => setTimeout(done, 250));
          for (const { meter, levels } of rows) {
            meter.getFloatTimeDomainData(samples);
            const rms = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
            levels.push(20 * Math.log10(Math.max(rms, 1e-8)));
          }
        } while (a.ctx.currentTime < until);
        const result = {};
        for (const { name, node, meter, levels } of rows) {
          node.disconnect(meter);
          levels.sort((x, y) => x - y);
          const db = q => Number(levels[Math.floor(q * (levels.length - 1))].toFixed(1));
          result[name] = { p10: db(0.1), median: db(0.5), p90: db(0.9), peak: db(1) };
        }
        return result;
      };
    });

    const url = new URL(process.env.FLY_URL || 'http://127.0.0.1:3000');
    for (const [key, value] of Object.entries({fly:'yosemite', aircraft:'f35', graphicsReview:'1'})) url.searchParams.set(key, value);
    await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await wait(() => window.__flyStore?.getState().screen === 'flight' && !window.__fly?.worldLoading);
    await page.keyboard.press('2');
    await wait(() => !!window.__fly?.audio?.recording.voice);
    await page.evaluate(() => {
      const f = window.__fly.flight;
      f.pos.y = 6500; // Leave headroom to measure at a fixed throttle for several loops.
      f.armWarpTrim(f.pos.y);
      window.firstCruiseVoice = window.__fly.audio.recording.voice;
    });
    await wait(() => Math.abs(window.__fly.audio.recording.voice.spool - 0.55) < 0.01);
    const cruise = await page.evaluate(() => window.sampleEngineMix(28));
    console.log('Held cruise in dBFS', cruise);
    assert.ok(cruise.recording.median > -45 && cruise.recording.p90 - cruise.recording.p10 < 2);
    assert.ok(cruise.airflow.median > -65 && cruise.master.median > -65);
    assert.ok(cruise.exhaust.peak < -95 && cruise.defaultEngine.peak < -95 && cruise.music.peak < -85);

    await page.keyboard.down('Shift');
    await wait(() => window.__fly.flight.boosting && window.__fly.audio.recording.voice.exhaust.gain.gain.value > 0.65);
    const boost = await page.evaluate(() => window.sampleEngineMix(1.2));
    assert.ok(boost.exhaust.median > -32 && boost.recording.median > cruise.recording.median + 4);
    await page.keyboard.up('Shift');
    await wait(() => !window.__fly.flight.boosting && window.__fly.audio.recording.voice.exhaust.gain.gain.value < 0.008);
    const releaseSpeed = await page.evaluate(() => window.__fly.flight.speed);
    assert.ok(releaseSpeed > 205, 'Exhaust should close while the aircraft still carries boost airspeed');
    await page.keyboard.press('1');
    await wait(() => window.__fly.audio.recording.voice.spool < 0.27 && window.__fly.flight.speed < 70);
    const slow = await page.evaluate(() => window.sampleEngineMix(2));
    assert.ok(slow.recording.median < cruise.recording.median - 3 && slow.exhaust.peak < -85);
    await page.keyboard.press('2');
    await wait(() => window.__fly.flight.enginePower > 0.75);
    await wait(() => Math.abs(window.__fly.flight.enginePower - 0.55) < 0.005 && Math.abs(window.__fly.audio.recording.voice.spool - 0.55) < 0.02);
    await page.mouse.move(500, 325);
    await page.mouse.wheel(0, -2200);
    await wait(() => window.__fly.input.pilotLook && window.__fly.audio.recording.voice.filter.frequency.value < 2150);
    const cockpit = await page.evaluate(() => window.sampleEngineMix(2));
    assert.ok(cockpit.recording.median < cruise.recording.median - 2.5 && cockpit.recording.median > -55);
    assert.ok(await page.evaluate(() => window.firstCruiseVoice === window.__fly.audio.recording.voice));
    console.log('Power and perspective in dBFS', { slow: slow.recording.median, cruise: cruise.recording.median,
      boost: boost.recording.median, cockpit: cockpit.recording.median, releaseSpeed });

    await page.evaluate(() => window.__flyStore.getState().setAircraftId('prop'));
    await wait(() => window.__fly.audio.recording.url?.endsWith('/skylark-states.flac') &&
      !!window.__fly.audio.recording.voice && !window.__fly.audio._lfo);
    await page.waitForTimeout(850);
    const prop = await page.evaluate(() => window.sampleEngineMix(1.3));
    assert.ok(prop.recording.median > -60 && prop.defaultEngine.peak < -85 && prop.music.peak < -85);
    assert.ok(Object.keys(prop).every(k => !k.startsWith('texture-') || prop[k].peak < -85));

    let releaseDownload;
    const hold = new Promise(resolve => { releaseDownload = resolve; });
    const media = '**/audio/immersive/f35a-engine-states.flac';
    await page.route(media, async route => {
      await hold;
      await route.fulfill({ status: 503, body: '' });
    });
    await page.evaluate(() => window.__flyStore.getState().setAircraftId('f35'));
    await wait(() => !!window.__fly.audio.recording.pending && window.__fly.audio.engGain.gain.value < 0.00001);
    await page.waitForTimeout(2200);
    const loading = await page.evaluate(() => window.sampleEngineMix(1));
    for (const [name, level] of Object.entries(loading)) {
      if (name === 'defaultEngine' || name === 'music' || name.startsWith('texture-')) assert.ok(level.peak < -85, name);
    }
    releaseDownload();
    await wait(() => window.__fly.audio.recording.retryAt > 0 && !window.__fly.audio.recording.pending);
    await page.unroute(media);
    const unavailable = await page.evaluate(() => window.sampleEngineMix(1));
    assert.ok(unavailable.defaultEngine.peak < -100 && !unavailable.recording);
    await wait(() => !!window.__fly.audio.recording.voice);
    assert.ok(await page.evaluate(() => window.__fly.beginDeparture('f35', 'KLCK', 'runway')));
    await wait(() => window.__fly.operations.phase === 'parked' && window.__fly.flight.enginePower === 0 &&
      window.__fly.audio.recording.voice.spool < 0.025);
    const idle = await page.evaluate(() => window.sampleEngineMix(2));
    assert.ok(idle.exhaust.peak < -95 && idle.recording.median > -55);
    assert.ok(await page.evaluate(() => window.__fly.operations.startTakeoff(window.__fly.flight)));
    await wait(() => window.__fly.operations.phase === 'takeoffRoll' && window.__fly.audio.recording.voice.exhaust.gain.gain.value > 0.5);
    const takeoff = await page.evaluate(() => window.sampleEngineMix(1));
    assert.ok(takeoff.exhaust.median > -36 && takeoff.recording.median > idle.recording.median + 6);
    assert.deepEqual(errors, []);
    console.log('Runway idle and takeoff in dBFS', { idle: idle.recording.median, takeoff: takeoff.recording.median });
    console.log('PASS Steady cruise, spool response, cockpit, aircraft changes, delayed media, automatic retry and runway power');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
