// Fresh, capture-free browser session through the title, dispatch and both decks.
// Usage: node scripts/review-fidelity-journey.cjs URL-with-flags output-directory
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { enterHangar } = require('./_title');
const { flightBuildId } = require('./fidelity-run-meta.cjs');

const [base, directory] = process.argv.slice(2);
assert.ok(base && directory, 'A review URL and output directory are required');
fs.mkdirSync(directory, { recursive: true });
const report = { events: [], errors: [] };

async function review() {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-blink-features=AutomationControlled'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const url = new URL(base);
    url.searchParams.set('graphicsReview', '1');
    url.searchParams.set('sunUtc', '2026-06-21T13:00:00Z');
    url.searchParams.set('weather', 'baseline');
    report.url = url.href;
    report.browser = browser.version();
    page.on('pageerror', error => report.errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('fly-controls-seen', '1');
      localStorage.setItem('fly-sound-on', '0');
      localStorage.setItem('fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'done' } }));
    });
    const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 120000 });
    report.buildId = flightBuildId(await response.text());
    await enterHangar(page, 'free');
    await page.locator('#free-flight-search').fill('Paris');
    await page.getByTestId('hangar-dest-result-0').click();
    report.destination = await page.getByTestId('hangar-dest-selected').innerText();
    assert.match(report.destination, /Paris/i);
    await page.waitForFunction(() => window.__flyComposer?.renderer, null, { timeout: 120000 });
    // Measure completed composer draws on both sides of each input. Retain the
    // interval spanning the first draw after the action and keep menu waits separate.
    await page.evaluate(() => {
      const c = window.__flyComposer;
      const previous = c.render;
      const meter = window.__deckJourney = { label: null, previous: null, samples: {}, first: {} };
      c.render = function (...args) {
        const result = previous.apply(this, args), now = performance.now();
        if (meter.label && meter.previous != null) {
          (meter.samples[meter.label] ??= []).push(now - meter.previous);
          meter.first[meter.label] ??= now - meter.started;
        }
        meter.previous = now;
        return result;
      };
    });
    if (process.env.FLY_COCKPIT_PROFILE === '1') {
      report.profile = 'First three on-screen optical-camera draws per aircraft. Allocation and content uploads counted separately.';
      await page.evaluate(() => {
        const renderer = window.__flyComposer.renderer, gl = renderer.getContext(), render = renderer.render;
        const captured = window.__deckJourney.draws = {};
        let current = null;
        for (const name of ['linkProgram','texStorage2D','texImage2D','texSubImage2D','texStorage3D','texImage3D','texSubImage3D']) {
          if (typeof gl[name] !== 'function') continue;
          const invoke = gl[name];
          gl[name] = function (...args) {
            if (current) current[name] = (current[name] ?? 0) + 1;
            return invoke.apply(this,args);
          };
        }
        renderer.render = function (scene,camera) {
          const id = window.__fly.flight?.aircraftVisual?.id;
          const optical = camera?.isPerspectiveCamera && camera.near === .016 && camera.far === 14;
          const measure = id && optical && !renderer.getScissorTest() && (captured[id]?.length ?? 0) < 3;
          if (!measure) return render.call(this,scene,camera);
          const row = { at:performance.now(), action:window.__deckJourney.label };
          (captured[id] ??= []).push(row);
          const prior = current;
          current = row;
          try { return render.call(this,scene,camera); }
          finally { current = prior; row.cpuMs = performance.now()-row.at; }
        };
      });
    }
    const snapshot = () => page.evaluate(() => {
      const r = window.__fly, gl = window.__flyComposer.renderer, info = gl.getContext().getExtension('WEBGL_debug_renderer_info');
      return { screen: window.__flyStore.getState().screen, aircraft: r.flight?.aircraftVisual?.id, pilot: !!r.input.pilotLook,
        selectedPreparations: Object.keys(r.cockpitPreparations ?? {}), preparation: r.cockpitPreparation,
        programs: gl.info.programs?.length, textures: gl.info.memory.textures,
        buffer: [gl.domElement.width, gl.domElement.height], dpr: gl.getPixelRatio(),
        gpu: info ? gl.getContext().getParameter(info.UNMASKED_RENDERER_WEBGL) : null,
        cadence: window.__flyFrame?.cadenceTruthState?.() ?? window.__flyFrame?.cadenceState?.() };
    });
    const event = async (name, action, dwell = 0) => {
      const before = await snapshot();
      await page.evaluate(label => { window.__deckJourney.label = label; window.__deckJourney.started = performance.now(); }, name);
      const at = Date.now();
      await action();
      const actionMs = Date.now() - at;
      if (dwell) await page.waitForTimeout(dwell);
      const { intervals, firstDrawMs } = await page.evaluate(() => {
        const m = window.__deckJourney;
        const samples = m.samples[m.label] ?? [];
        const first = m.first[m.label] ?? null;
        m.label = null;
        return { intervals:samples, firstDrawMs:first };
      });
      // Keep the raw interval that straddles the marker, including any time
      // the on-demand hangar was asleep. Attribute only elapsed post-marker
      // time to the event itself.
      const sorted = (firstDrawMs === null ? intervals.slice() : [firstDrawMs,...intervals.slice(1)]).sort((a,b) => a-b);
      report.events.push({ name, actionMs, firstDrawMs, intervals, p95: sorted[Math.floor(sorted.length*.95)] ?? null,
        worst: sorted.at(-1) ?? null, before, after: await snapshot() });
    };
    const prepare = id => event('stage-' + id, async () => {
      await page.getByTestId('hangar-pick-' + id).click();
      await page.waitForFunction(id => window.__fly.cockpitPreparations?.[id]?.status === 'ready', id, { timeout: 90000 });
    });
    const depart = id => event('enter-' + id, async () => {
      await page.getByTestId('hangar-fly').click({ timeout: 90000 });
      await page.waitForFunction(id => { const r = window.__fly; return window.__flyStore.getState().screen === 'flight' &&
        !r.worldLoading && r.flight.aircraftVisual?.id === id && r.input.pilotLook; }, id, { timeout: 120000 });
    }, 1800);
    await prepare('airliner');
    await depart('airliner');
    await event('first-head-turn', async () => {
      await page.evaluate(() => Object.assign(window.__fly.input.freeLook, { active: true, dx: .19, dy: -.08 }));
      await page.waitForFunction(() => window.__fly.input.freeLook.dx === 0);
      await page.evaluate(() => { window.__fly.input.freeLook.active = false; });
    }, 1500);
    await event('outside', async () => {
      await page.getByTestId('switch-f35-view').click();
      await page.waitForFunction(() => !window.__fly.input.pilotLook);
    }, 1500);
    // Restore the saved seat before changing craft.
    await page.getByTestId('switch-f35-view').click();
    await page.waitForFunction(() => window.__fly.input.pilotLook);
    const conditions = page.getByTestId('flight-conditions');
    if (await conditions.isVisible()) await conditions.click();
    else {
      await page.locator('canvas').first().focus();
      await page.keyboard.press('Escape');
    }
    const hangar = page.getByTestId('pause-hangar');
    try { await hangar.waitFor({ state:'visible', timeout:5000 }); }
    catch {
      const visible = await page.evaluate(() => ({ phase:window.__flyStore.getState().phase,
        active:document.activeElement?.getAttribute('data-testid'), dialogs:[...document.querySelectorAll('[role=dialog]')].map(e=>e.getAttribute('aria-label')) }));
      report.firstPause = visible;
      await page.keyboard.press('Escape');
    }
    await hangar.click();
    const confirm = page.getByRole('button', {name: 'End flight and open hangar'});
    await Promise.race([confirm.waitFor(), page.getByTestId('hangar-pick-warbird-prop').waitFor()]);
    if (await confirm.isVisible()) await confirm.click();
    await prepare('warbird-prop');
    await depart('warbird-prop');
    if (report.profile) {
      report.opticalDraws = await page.evaluate(() => window.__deckJourney.draws);
      for (const id of ['airliner','warbird-prop']) assert.ok(report.opticalDraws[id]?.length, 'Missing optical render for '+id);
    }
    assert.deepEqual(report.errors, []);
  } catch (error) {
    report.failure = error.message;
    throw error;
  } finally {
    fs.writeFileSync(path.join(directory, 'report.json'), JSON.stringify(report, null, 2));
    await browser.close();
  }
}
review().catch(error => { console.error(error.message); process.exitCode = 1; });
