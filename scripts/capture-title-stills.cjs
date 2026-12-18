// Production only. Keep the original shutter credit strip in every encoded image.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const sharp = require('sharp');

const dir = 'public/stills';
const file = path.join(dir, 'manifest.json');
const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const night = new Set(['manhattan', 'tokyo', 'dubai', 'sydney', 'rio']);
const widths = [640, 1280, 1920];
const variantList = d => night.has(d.id) ? ['day', 'night'] : ['day'];

function validate(dest, orbit, still) {
  const { lat, lon, title, headingDeg } = dest;
  assert.deepEqual(still.pose, { lat, lon, ...title, angleDeg: (headingDeg + 180) % 360, fovDeg: orbit.fovDeg, pitchDeg: orbit.pitchDeg });
  assert(still.credit && still.buildId && Number.isFinite(still.sunElDeg));
  for (const width of widths) for (const format of ['src', 'avif']) {
    const asset = 'public' + still[format][width];
    assert(fs.existsSync(asset), asset);
    if (width === 1280) assert(fs.statSync(asset).size <= 120000, asset);
  }
}

async function encode(raw, name, width, format) {
  const url = '/stills/' + name + '-' + width + '.' + format;
  for (let quality = format === 'avif' ? 58 : 82; quality >= 22; quality -= 6) {
    const buffer = await sharp(raw).resize(width)[format]({ quality, effort: 4 }).toBuffer();
    if (width === 1280 && buffer.length > 120000) continue;
    fs.writeFileSync('public' + url, buffer);
    return url;
  }
  throw Error('Over budget: ' + url);
}

async function capture(page, d, variant, orbit, buildId) {
  const sun = Date.UTC(2026, 8, 22, variant === 'day' ? 15 : 0) - Math.round(d.lon * 240000);
  const epoch = await page.evaluate(({ id, sun }) => {
    window.__flySunOverride = sun;
    const rt = window.__fly;
    if (!rt.stageDestination(id)) throw Error('Could not stage ' + id);
    return window.__flyStore.getState().warpEpoch;
  }, { id: d.id, sun });
  await page.waitForFunction(({ id, epoch, variant, angle }) => {
    const r = window.__fly, s = r.staging, stats = r.titleCam.stats;
    return s?.key === id && s.ready && !r.worldLoading && r.titleCaptureReady(performance.now()) &&
      (!s.warped || window.__flyStats.warpGate?.epoch === epoch)
      && Math.abs(stats.angleDeg - angle) < .01 && (variant === 'day' ? r.sun.sinEl > .12 : r.sun.sinEl < -.2);
  }, { id: d.id, epoch, variant, angle: (d.headingDeg + 180) % 360 }, { timeout: 48000, polling: 300 });
  await page.waitForTimeout(4200);
  const shot = await page.evaluate(async () => {
    const rt = window.__fly, state = window.__flyStore.getState(), cam = rt.titleCam.stats;
    if (!rt.titleCaptureReady(performance.now()) || rt.worldLoading) throw Error('Readiness changed before the shutter');
    const links = [...document.querySelectorAll('[data-testid=title-attribution] a')].map(a => a.textContent);
    const meta = { geo: [rt.geo.y, rt.geo.x], angle: cam.angleDeg, radius: cam.radiusM, fov: rt.camera.fov,
      sunElDeg: Math.asin(rt.sun.sinEl) * 180 / Math.PI, credit: links.join(' · '), preset: state.qualityPreset,
      materials: rt.earthSurface?.materials?.size, reason: rt.arrivalStats?.reason, missing: window.__flyStats.oneReveal.hold?.missingAtReveal };
    const { blob } = await rt.captureTitleStill();
    const data = await new Promise(resolve => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(blob); });
    return { ...meta, png: data.split(',')[1] };
  });
  const { png, ...meta } = shot;
  console.log(d.id, variant, JSON.stringify(meta));
  assert.equal(shot.preset, 'ultra');
  assert(Math.abs(shot.geo[0] - d.lat) < .001 && Math.abs(shot.geo[1] - d.lon) < .001);
  assert(Math.abs(shot.radius - d.title.radiusM) < 3 && Math.abs(shot.fov - orbit.fovDeg) < .1);
  assert(shot.credit.includes('Esri'));
  const raw = Buffer.from(png, 'base64');
  const name = d.id + '-' + variant;
  const blur = await sharp(raw).resize(12, 7).blur(1.1).webp({quality:50}).toBuffer();
  const still = { src: {}, avif: {}, blur: 'data:image/webp;base64,' + blur.toString('base64'), credit: shot.credit,
    pose: { lat:d.lat, lon:d.lon, ...d.title, angleDeg:Math.round(shot.angle) % 360, fovDeg:orbit.fovDeg, pitchDeg:orbit.pitchDeg },
    sunElDeg: shot.sunElDeg, buildId };
  for (const width of widths) {
    still.src[width] = await encode(raw, name, width, 'webp');
    still.avif[width] = await encode(raw, name, width, 'avif');
  }
  validate(d, orbit, still);
  (saved[d.id] ??= {})[variant] = still;
  fs.writeFileSync(file, JSON.stringify(saved, null, 2) + '\n');
}

async function main() {
  const { DESTINATIONS } = await import('../lib/fly/destinations.js');
  const { FRONT_DOOR: { orbit } } = await import('../lib/fly/fly-constants.js');
  if (process.argv.includes('--check')) {
    for (const d of DESTINATIONS) for (const variant of variantList(d)) validate(d, orbit, saved[d.id][variant]);
    console.log('PASS all title stills, destination poses and 1280px budgets');
    return;
  }
  const root = process.env.FLY_URL;
  assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(root));
  const buildId = fs.readFileSync(path.join(process.env.FLY_BUILD_DIR, 'BUILD_ID'), 'utf8').trim();
  assert((await fetch(root + '/_next/static/' + buildId + '/_buildManifest.js')).ok);
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ channel:'chrome', headless:true, args:['--use-angle=d3d11'] });
  try {
    const page = await browser.newPage({ viewport: { width:1920, height:1080 } });
    page.on('pageerror', e => console.error(e.message));
    await page.addInitScript(() => {
      window.__flyGovPin = 'hold';
      localStorage.setItem('fly-quality-tier','ultra');
      localStorage.setItem('fly-sound-on','0');
      const dest=new URLSearchParams(location.search).get('captureTitle');
      localStorage.setItem('fly-last-setup-v1',JSON.stringify({v:1,flightMode:'free',aircraftId:'fighter',dest,at:1}));
    });
    let staged;
    for (const d of DESTINATIONS) for (const variant of variantList(d)) {
      if (saved[d.id]?.[variant]?.buildId === buildId) continue;
      if (staged !== d.id) {
        const sun = Date.UTC(2026, 8, 22, 15) - Math.round(d.lon * 240000);
        await page.goto(root+'/?graphicsReview=1&captureTitle='+d.id+'&weather=baseline&sunUtc='+sun+'&flags=FAST_START,SCENIC_FLIGHTS,DISTANT_CITY', { waitUntil:'commit' });
        await page.waitForFunction(() => window.__flyBoot?.pct===100 && window.__fly?.captureTitleStill, null, { timeout:90000 });
        staged=d.id;
      }
      const gpu = await page.evaluate(() => {
        const gl = document.querySelector('canvas[data-engine]').getContext('webgl2');
        return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
      });
      console.log('Capture', buildId, gpu);
      assert.match(gpu, /RTX 5080/);
      try {
        await capture(page, d, variant, orbit, buildId);
      } catch (error) {
        console.error(d.id,variant,await page.evaluate(() => {
          const rt=window.__fly;
          return { stage:rt.staging, loading:rt.worldLoading, cam:rt.titleCam.stats, sun:rt.sun.sinEl,
            terrain:rt.terraStats?.camTileZ, target:rt.terraStats?.targetZ, epoch:window.__flyStore.getState().warpEpoch, gate:window.__flyStats.warpGate?.epoch };
        }));
        console.error(error.message);
        process.exitCode=1;
        staged=null;
      }
    }
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode=1; });
