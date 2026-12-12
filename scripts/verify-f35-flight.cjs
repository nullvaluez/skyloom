/** Run with the app on port 3000, or set FLY_URL to a running build. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: { width: 1060, height: 700 }, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', err => { errors.push(err.stack || err.message); console.error('Page error', err.stack || err.message); });
  const wait = fn => page.waitForFunction(fn, null, { timeout: 90000 });
  try {
    await page.addInitScript(() => {
      localStorage.setItem('fly-quality-tier', 'low');
      localStorage.setItem('fly-f35-view', 'outside');
      localStorage.setItem('fly-sound-on', '1');
      localStorage.setItem('fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done', steeringInput: 'keyboard' } }));
    });
    const url = new URL(process.env.FLY_URL || 'http://127.0.0.1:3000');
    url.searchParams.set('fly', 'yosemite');
    url.searchParams.set('aircraft', 'f35');
    url.searchParams.set('graphicsReview', '1');
    await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 180000 });
    // The game initializes audio only on an actual gesture.
    await page.keyboard.press('Control');
    await wait(() => window.__flyStore?.getState().screen === 'flight' &&
      window.__flyStore.getState().aircraftId === 'f35' && !window.__fly?.worldLoading);
    await page.keyboard.press('2');
    await wait(() => !!window.__fly?.audio?.recording?.voice);
    const bankTrace = await page.evaluate(() => {
      const f = window.__fly.flight;
      window.flightReview = { lastBank: f.bank, angle: 0, high: f.bank, low: f.bank };
      const sample = () => {
        const r = window.flightReview;
        if (!r) return;
        const diff = f.bank - r.lastBank;
        r.angle += Math.atan2(Math.sin(diff), Math.cos(diff));
        r.lastBank = f.bank;
        r.high = Math.max(r.high, f.bank);
        r.low = Math.min(r.low, f.bank);
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
      return f.cfg.rollControl;
    });
    assert.equal(bankTrace, true);
    await page.keyboard.down('e');
    await page.keyboard.down('s');
    await wait(() => window.flightReview.angle > 2 * Math.PI);
    await page.keyboard.up('s');
    await page.keyboard.up('e');
    const roll = await page.evaluate(() => {
      const r = window.flightReview;
      delete window.flightReview;
      return [r.low, r.high].map(v => Math.round(v * 180 / Math.PI));
    });
    assert.ok(roll[0] < -150 && roll[1] > 150);
    console.log('PASS Full keyboard roll and pull in Free Flight', roll);
    await page.evaluate(() => {
      window.f35CameraDistance = () => {
        const {camera, flight, origin} = window.__fly;
        const cos = Math.cos(flight.latDeg * Math.PI / 180);
        return Math.hypot((camera.position.x + origin.anchor.x - flight.pos.x) * cos, camera.position.y - flight.pos.y,
          (camera.position.z + origin.anchor.z - flight.pos.z) * cos);
      };
      window.f35InitialDistance = window.f35CameraDistance();
    });
    await page.mouse.move(530, 350);
    await page.mouse.wheel(0, 260);
    await wait(() => window.__fly.chaseRig.zoom > 1.4 && window.f35CameraDistance() > window.f35InitialDistance * 1.22);
    await page.mouse.wheel(0, -2200);
    await wait(() => window.__fly.input.pilotLook);
    await wait(() => window.__fly.audio.recording.voice.filter.frequency.value < 2300);
    await page.mouse.wheel(0, 150);
    await wait(() => !window.__fly.input.pilotLook && !window.__flyStore.getState().f35PilotSeat);
    await wait(() => window.__fly.audio.recording.voice.filter.frequency.value > 3000);
    const sound = await page.evaluate(() => {
      const { core: {source}, gain } = window.__fly.audio.recording.voice;
      return { url: window.__fly.audio.recording.url, duration: source.buffer.duration, channels: source.buffer.numberOfChannels,
        gain: gain.gain.value, state: source.context.state, loop: source.loop };
    });
    assert.ok(sound.duration > 10 && sound.channels === 2 && sound.gain > 0 && sound.loop && sound.state === 'running');
    const level = await page.evaluate(async () => {
      const { gain, core: {source} } = window.__fly.audio.recording.voice;
      const meter = source.context.createAnalyser();
      gain.connect(meter);
      await new Promise(done => setTimeout(done, 180));
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      gain.disconnect(meter);
      return Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
    });
    assert.ok(level > 0.005, 'The F-35 engine must deliver a signal to the effects bus');
    sound.rms = level;
    console.log('PASS Wheel zoom, cockpit return and decoded engine', sound);

    // Set up a level crossing on the resident Yosemite terrain, choose the
    // start from its actual heights, then let the game's normal frame loop fly it.
    await wait(() => window.__fly.crashSys.armed && window.__fly.crash.state === 'idle');
    const route = await page.evaluate(() => {
      const {engine, flight, input, crashSys} = window.__fly;
      const lon = -119.636, startLat = 37.722, alt = 1530;
      const ground = engine.getElevationAt(lon, startLat);
      const summit = engine.getElevationAt(lon, 37.734);
      if (ground == null || summit == null || ground > alt - 25 || summit < alt + 25)
        throw Error('Yosemite cliff has not streamed: ' + JSON.stringify({ground,summit}));
      // Test placement inside a running flight, just like an already armed
      // player approaching the wall. No arm-time, terrain or velocity override.
      if (!crashSys.armed) throw Error('Crash detector has not armed');
      flight.pos.copy(engine.geoToWorld(lon, startLat, alt));
      flight.heading = flight.pitch = flight.bank = flight.turnRate = flight.pitchRate = 0;
      flight.resetRoll();
      flight.armWarpTrim(alt);
      input.reset();
      window.f35CrashStart = window.__flyStore.getState().crashEpoch;
      return {ground, summit, alt};
    });
    await wait(() => window.__flyStore.getState().crashEpoch > window.f35CrashStart);
    await wait(() => window.__fly.crash.state === 'idle');
    const recovery = await page.evaluate(() => ({
      kind: window.__flyStore.getState().lastCrash.kind, pose: window.__fly.crash.respawn,
      phase: window.__fly.operations.phase, pitch: window.__fly.flight.pitch
    }));
    assert.equal(recovery.kind, 'terrain');
    assert.equal(recovery.phase, 'airborne');
    assert.ok(recovery.pose.y - recovery.pose.elev >= 399 && Math.abs(recovery.pitch) < 0.1);
    console.log('PASS Level cliff impact and automatic restart', { route, recovery });

    // Stream Midtown through the ordinary Atlas warp and cross a wall on a
    // resident building. Pick a vertical triangle well above the pavement.
    await page.evaluate(() => {
      if (!window.__fly.warpToGeo(40.7505, -73.984, { altM: 760 })) throw Error('Midtown warp refused');
    });
    await page.waitForFunction(() => {
      const r = window.__fly;
      if (!r?.crashSys?.armed || r.worldLoading || r.crash.state !== 'idle') return false;
      const centre = r.engine.geoToWorld(-73.984, 40.7505, 0);
      const columns = r.satBuildings?.queryColumns(centre.x, centre.z, 1600, Infinity, true, 120) ?? [];
      for (const col of columns) {
        if (!col.run || !col.chunk?.mesh.visible) continue;
        const {geometry,position} = col.chunk.mesh;
        const pos = geometry.attributes.position, ids = geometry.index.array;
        for (let t = 0; t < ids.length; t += 3) {
          const i = ids[t], j = ids[t+1], k = ids[t+2];
          if (i < col.run.start || i >= col.run.end) continue;
          const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i);
          const bx = pos.getX(j)-ax, by = pos.getY(j)-ay, bz = pos.getZ(j)-az;
          const cx = pos.getX(k)-ax, cy = pos.getY(k)-ay, cz = pos.getZ(k)-az;
          const nx = by*cz - bz*cy, nz = bx*cy - by*cx, ny = bz*cx - bx*cz;
          const length = Math.hypot(nx,nz);
          const y = position.y + ay + (by+cy)/3;
          if (length < 20 || Math.abs(ny) > length*0.15 || y < 60) continue;
          const x = col.chunk.cx + ax + (bx+cx)/3, z = col.chunk.cz + az + (bz+cz)/3;
          const f = r.flight, dx = nx/length, dz = nz/length;
          f.pos.set(x+dx*60, y, z+dz*60);
          f.heading = Math.atan2(-dx, dz);
          f.pitch = f.bank = f.turnRate = f.pitchRate = 0;
          f.resetRoll();
          f.armWarpTrim(y);
          r.input.reset('cruise');
          window.f35CityStart = window.__flyStore.getState().crashEpoch;
          window.f35Wall = {height: y, roof: col.topY};
          return true;
        }
      }
      return false;
    }, null, {polling: 500, timeout: 120000});
    await wait(() => window.__flyStore.getState().crashEpoch > window.f35CityStart && window.__fly.crash.state === 'idle');
    const city = await page.evaluate(() => ({ wall: window.f35Wall, kind: window.__flyStore.getState().lastCrash.kind,
      pose: window.__fly.crash.respawn, phase: window.__fly.operations.phase }));
    assert.equal(city.kind, 'building');
    assert.ok(city.phase === 'airborne' && city.pose.y >= city.pose.elev + 399);
    console.log('PASS Streamed Manhattan building collision and automatic restart', city);
    await page.keyboard.down('Shift');
    await wait(() => window.__fly.flight.boosting && window.__fly.audio.recording.voice.exhaust.gain.gain.value > 0.3);
    await page.keyboard.up('Shift');
    await page.evaluate(() => window.__flyStore.getState().setSoundOn(false));
    await wait(() => window.__fly.audio.master.gain.value < 0.001);
    await page.evaluate(() => window.__flyStore.getState().setSoundOn(true));
    await wait(() => window.__fly.audio.master.gain.value > 0.01);
    await page.evaluate(() => window.__flyStore.getState().setAircraftId('prop'));
    await wait(() => window.__fly.audio.recording.url?.endsWith('/skylark-states.flac') &&
      !!window.__fly.audio.recording.voice && !window.__fly.audio._lfo);
    const media = '**/audio/immersive/f35a-engine-states.flac';
    await page.route(media, route => route.fulfill({status: 503, body: ''}));
    await page.evaluate(() => window.__flyStore.getState().setAircraftId('f35'));
    await wait(() => window.__fly.audio.recording.retryAt > 0 && window.__fly.audio.engGain.gain.value < 0.00001);
    await page.unroute(media);
    await page.evaluate(() => window.__flyStore.getState().setAircraftId('prop'));
    await page.evaluate(() => window.__flyStore.getState().setAircraftId('f35'));
    await wait(() => !!window.__fly.audio.recording.voice?.core.source.buffer);
    console.log('PASS Boost, mute, aircraft changes and recovery after unavailable audio');
    await page.keyboard.press('Escape');
    const collisions = page.getByTestId('pause-collisions');
    await collisions.waitFor({ state: 'visible' });
    const score = await page.evaluate(() => localStorage.getItem('fly-challenge-v1'));
    await collisions.click();
    assert.equal(await page.evaluate(() => localStorage.getItem('fly-collision-mode')), 'forgiving');
    assert.equal(await page.evaluate(() => localStorage.getItem('fly-challenge-v1')), score);
    await collisions.click();
    assert.equal(await page.evaluate(() => localStorage.getItem('fly-collision-mode')), 'stakes');
    console.log('PASS Forgiving toggles from the pause menu independently of scoring');
    assert.deepEqual(errors, []);
  } catch (err) {
    console.error('Flight state', await page.evaluate(() => ({screen:window.__flyStore?.getState().screen,
      boot:window.__flyBoot?.pct, held:window.__fly?.worldLoading, audio:window.__fly?.audio?.ctx?.state,
      zoom:window.__fly?.chaseRig?.zoom, seat:window.__fly?.input?.pilotLook,
      crash:window.__fly?.crash?.state, mode:window.__flyStore?.getState().cameraMode,
      text:document.body.innerText.slice(-500)})).catch(() => null), errors);
    throw err;
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
