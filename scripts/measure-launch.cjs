// Run against a fresh local production build, with the Chrome window visible.
// FLY_BUILD_DIR=.next-launch node scripts/measure-launch.cjs --port 3196 --flags SCENIC_FLIGHTS,DISTANT_CITY --warm
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { chromium } = require('playwright');
const sharp = require('sharp');

const { values: args } = parseArgs({ options: {
  port: { type: 'string' },
  flags: { type: 'string', default: '' },
  warm: { type: 'boolean' },
} });
const port = Number(args.port);
assert(Number.isInteger(port) && port > 0 && port <= 65535, 'Supply --port for the loopback production server');
assert(!args.flags || /^-?[A-Z][A-Z0-9_]*(,-?[A-Z][A-Z0-9_]*)*$/.test(args.flags), 'Expected comma-separated flags');
const url = new URL('http://127.0.0.1:' + port + '/?graphicsReview=1');
url.searchParams.set('flags', args.flags);
const buildId = fs.readFileSync(path.join(process.env.FLY_BUILD_DIR || '.next', 'BUILD_ID'), 'utf8').trim();
const out = path.join('.graphics-review', 'beta', 'launch-' + Date.now());
const viewport = { width: 1440, height: 900 };

// Runs before any application script, including on the warm navigation.
function instrumentTitle() {
  if (window.top !== window) return;
  const timing = window.__launchTiming = { hidden: document.hidden, timeOrigin: performance.timeOrigin };
  document.addEventListener('visibilitychange', () => { timing.hidden ||= document.hidden; });
  performance.setResourceTimingBufferSize(12000);
  localStorage.setItem('fly-quality-tier', 'ultra');
  localStorage.setItem('fly-sound-on', '0');
  localStorage.setItem('fly-last-setup-v1', JSON.stringify({ v: 1, flightMode: 'free', aircraftId: 'fighter', dest: 'grand-canyon', at: 1 }));
  localStorage.setItem('fly-explorer-preferences-v1', JSON.stringify({ version: 1, settings: { tutorial: 'skipped' } }));

  let title;
  function check() {
    if (timing.hidden) return;
    if (!title) {
      const button = document.querySelector('[data-testid="title-explore"]');
      if (button && !button.disabled && button.checkVisibility({ opacityProperty: true })) {
        const r = button.getBoundingClientRect();
        if (button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) {
          timing.titleHitMs ??= performance.now();
          // A button can accept a hit on the first almost transparent frame.
          let opacity = 1;
          for (let el = button; el; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity);
          if (opacity >= 0.9) {
            title = button.closest('[data-testid="title-screen"]');
            timing.titleInteractiveMs = performance.now();
          }
        }
      }
    }
    if (window.__flyBoot?.pct === 100) timing.engineReadyMs ??= performance.now();
    if (title && timing.engineReadyMs) {
      timing.sameTitleNode = title === document.querySelector('[data-testid="title-screen"]');
    } else requestAnimationFrame(check);
  }
  requestAnimationFrame(check);
}

// Sample composited frames only during hangar entry. The model-ready callback
// precedes the first draw, and the canvas alone misses a still underneath it.
async function enterHangar(page) {
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    frames.push({ at: metadata.timestamp * 1000, data });
    void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: 320, maxHeight: 200 });
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      if (document.querySelector('[data-testid="hangar"]')) {
        window.__launchTiming.hangarAt = performance.timeOrigin + performance.now();
        observer.disconnect();
      }
    });
    observer.observe(document.body, { subtree: true, childList: true });
  });
  await page.getByTestId('title-explore').click();
  await page.getByTestId('hangar').waitFor();
  await page.waitForFunction(() => document.querySelector('[data-testid="hangar-fly"]:enabled'));
  // The GLB can be ready seconds before the HDR and prewarm finish.
  const [mounted, ready] = await page.evaluate(() => [window.__launchTiming.hangarAt, performance.timeOrigin + performance.now()]);
  const started = Date.now();
  let firstDark = null, longest = 0, samples = 0, bright = 0;
  while (Date.now() - started < 30000 && bright < 3) {
    const frame = frames.shift();
    if (!frame) {
      await page.waitForTimeout(25);
      continue;
    }
    if (frame.at < mounted) continue;
    // Sample above the loading caption at 53% height, between the side panels.
    const image = sharp(Buffer.from(frame.data, 'base64'));
    const { width, height } = await image.metadata();
    const pixels = await image.extract({ left: Math.floor(width * 0.4), top: Math.floor(height * 0.3),
      width: Math.floor(width * 0.2), height: Math.floor(height * 0.14) }).greyscale().raw().toBuffer();
    const dark = pixels.filter(y => y < 26).length >= pixels.length * 0.95;
    if (dark) {
      firstDark ??= frame.at;
      bright = 0;
    } else {
      if (firstDark !== null) longest = Math.max(longest, frame.at - firstDark);
      firstDark = null;
      if (frame.at >= ready) bright++;
    }
    samples++;
  }
  await cdp.send('Page.stopScreencast');
  await cdp.detach();
  assert(bright >= 3, 'Could not observe the illuminated hangar');
  return { blackGapMs: Math.round(longest), samples };
}

async function sampleFlight(page) {
  return page.evaluate(async () => {
    const stats = window.__flyStats;
    const start = performance.now();
    stats.frame.reset();
    const samples = [];
    const intervals = [];
    while (performance.now() - start < 12000) {
      await new Promise(resolve => setTimeout(resolve, 500));
      const { drawCalls, triangles, tier, dpr } = window.__graphicsReview;
      samples.push({ drawCalls, triangles, tier, dpr, heapBytes: performance.memory?.usedJSHeapSize });
      // The 600-frame ring wraps before the end of a fast 12-second flight.
      const added = stats.frame.count - intervals.length;
      if (added > 0) intervals.push(...stats.frame.ring().slice(-added));
    }
    const ms = performance.now() - start;
    const frame = stats.frame.sample();
    if (!intervals.length || intervals.length !== frame.count) throw Error('Incomplete frame sample');
    intervals.sort((a, b) => a - b);
    const p95Ms = intervals[Math.floor(intervals.length * 0.95)];
    // Keep the engine snapshot intact. Its rolling minute contains only this run.
    return { ms, fps: 1000 * frame.count / ms, p95Ms, stallCount: frame.stalls, frame, fx: stats.fx, samples };
  });
}

async function farWarp(page, destination) {
  const epoch = await page.evaluate(d => {
    const store = window.__flyStore;
    const before = store.getState().warpEpoch;
    const t0 = performance.now();
    const ok = window.__fly.warpToGeo(d.lat, d.lon, { name: d.name, kind: 'city', altM: d.altM, headingRad: d.headingDeg * Math.PI / 180 });
    const { warpKind, warpEpoch } = store.getState();
    if (!ok || warpKind !== 'far' || warpEpoch === before) throw Error('Manhattan warp refused or not far');
    window.__launchTiming.warpStart = t0;
    return warpEpoch;
  }, destination);
  // Require this epoch's release, not the gap before WarpFlash starts its effect.
  await page.waitForFunction(epoch => {
    const rt = window.__fly, gate = window.__flyStats.warpGate;
    const timing = window.__launchTiming;
    if (gate?.epoch !== epoch || gate.revealAt == null || rt.worldLoading) return false;
    if (document.querySelector('[data-testid="warp-hold"]:not([data-stage="reveal"])')) return false;
    timing.firstLiveMs ??= performance.now() - timing.warpStart;
    // Use the visibility threshold from arrivalCovered, even during a long fade tail.
    if (rt.arrival?.veil > 0.02) return false;
    timing.veilClearMs = performance.now() - timing.warpStart;
    return true;
  }, epoch);
  return page.evaluate(() => {
    const { firstLiveMs, veilClearMs } = window.__launchTiming;
    return { firstLiveMs, veilClearMs, warpGate: window.__flyStats.warpGate, oneReveal: window.__flyStats.oneReveal };
  });
}

// Include worker requests and cross-origin response sizes that the page's
// Resource Timing entries can omit. Exclude synthetic service-worker replies.
async function titleResponses(requests, boot) {
  const deadline = boot.timeOrigin + boot.titleInteractiveMs;
  const sizes = await Promise.all(requests.map(async request => {
    const { startTime, responseEnd } = request.timing();
    if (responseEnd < 0 || startTime + responseEnd > deadline) return 0;
    const response = await request.response();
    if (response?.fromServiceWorker()) return 0;
    const { responseBodySize, responseHeadersSize } = await request.sizes();
    return responseBodySize + responseHeadersSize;
  }));
  return sizes.reduce((sum, bytes) => sum + bytes, 0);
}

async function measure(context, cache, destination) {
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  const collect = request => { if (/^https?:/.test(request.url())) requests.push(request); };
  context.on('requestfinished', collect);
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(90000);
  try {
    await page.bringToFront();
    await page.goto(url.href, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__launchTiming.hidden || window.__launchTiming.sameTitleNode !== undefined);
    const boot = await page.evaluate(() => {
      const t = window.__launchTiming;
      if (t.hidden) throw Error('Tab hidden during boot. Discarding run.');
      const resources = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')];
      const bytes = (until, pattern) => resources.reduce((sum, r) =>
        sum + (r.responseEnd <= until && pattern.test(r.name) ? r.transferSize : 0), 0);
      const gl = document.querySelector('canvas[data-engine]')?.getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        firstPaintMs: performance.getEntriesByName('first-paint')[0]?.startTime,
        fcpMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
        ...t, windowTitleTransferBytes: bytes(t.titleInteractiveMs, /./),
        materialTransferBytes: bytes(t.engineReadyMs, /earth-scans-v1\/(?:color|detail)-\d+\.ktx2/),
        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
        flags: window.__flyUrlFlags, spawn: window.__flyStore.getState().spawn?.destId,
        bootGate: window.__flyStats.bootGate, oneReveal: window.__flyStats.oneReveal,
      };
    });
    context.off('requestfinished', collect);
    boot.titleResponseBytes = await titleResponses(requests, boot);
    assert.equal(boot.spawn, 'grand-canyon');
    await page.getByTestId('boot-screen').waitFor({ state: 'hidden' });
    const hangar = await enterHangar(page);
    await page.getByTestId('hangar-fly').click();
    await page.waitForFunction(() => window.__flyStore.getState().screen === 'flight' && !window.__fly.worldLoading);
    await page.getByTestId('warp-hold').waitFor({ state: 'hidden' });
    const grandCanyon = await sampleFlight(page);
    const warp = await farWarp(page, destination);
    const manhattan = await sampleFlight(page);
    warp.after = await page.evaluate(() => window.__flyStats.oneReveal.after);
    assert(!await page.evaluate(() => window.__launchTiming.hidden || document.hidden), 'Tab hidden. Discarding run.');
    assert.deepEqual(errors, []);
    const report = { url: url.href, buildId, cache, chrome: context.browser().version(), viewport, boot, hangar, grandCanyon, warp, manhattan };
    fs.writeFileSync(path.join(out, cache + '.json'), JSON.stringify(report, null, 2));
    console.log(cache, { hitMs: boot.titleHitMs, titleMs: boot.titleInteractiveMs, titleResponseBytes: boot.titleResponseBytes,
      engineMs: boot.engineReadyMs, timedOut: boot.bootGate?.timedOut, bootRelease: boot.oneReveal?.hold?.released,
      hangar, firstLiveMs: warp.firstLiveMs,
      veilClearMs: warp.veilClearMs, canyonFps: grandCanyon.fps, manhattanFps: manhattan.fps, output: out });
  } catch (error) {
    console.error('Stage', await page.evaluate(() => ({
      hidden: document.hidden || window.__launchTiming?.hidden, screen: window.__flyStore?.getState().screen,
      boot: window.__flyBoot?.phase, loading: window.__fly?.worldLoading, warp: window.__flyStore?.getState().warpKind,
    })).catch(() => null), errors);
    throw error;
  } finally {
    context.off('requestfinished', collect);
    await page.close();
  }
}

async function main() {
  const { destinationById } = await import('../lib/fly/destinations.js');
  const manifest = await fetch(new URL('/_next/static/' + buildId + '/_buildManifest.js', url));
  assert(manifest.ok && (await manifest.text()).includes('__BUILD_MANIFEST'), 'Server does not match BUILD_ID ' + buildId);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--enable-gpu'] });
  try {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1.5 });
    await context.addInitScript(instrumentTitle);
    await measure(context, 'fresh', destinationById('manhattan'));
    if (args.warm) await measure(context, 'warm', destinationById('manhattan'));
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
