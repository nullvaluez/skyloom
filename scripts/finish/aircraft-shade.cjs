/** Run with node scripts/finish/aircraft-shade.cjs. The two hangar shadow passes on software WebGL2. */
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');

async function check(browser) {
  const page = await browser.newPage();
  const origin = 'http://localhost:9';
  await page.route(origin + '/**', (route) => {
    const url = new URL(route.request().url());
    const file = url.pathname;
    if (file === '/') return route.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/":"/node_modules/three/"}}</script>' });
    if (!/^\/(lib\/fly|node_modules\/three|public\/finish\/aircraft)\//.test(file)) return route.abort();
    const contentType = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.json') ? 'application/json' : 'application/octet-stream';
    return route.fulfill({ body: fs.readFileSync(path.join(root, file)), contentType });
  });
  await page.goto(origin + '/');
  const checks = await page.evaluate(async () => {
    const T = await import('three');
    const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
    const { readMeshes } = await import('/lib/fly/finish/aircraft/hero.js');
    const { heroUniforms, shadowMaterial } = await import('/lib/fly/finish/aircraft/hero-material.js');
    const { solveParts } = await import('/lib/fly/finish/aircraft/hero-rig.js');
    const { AircraftShade } = await import('/lib/fly/finish/screens/hall-cast.js');
    const { installNoColour } = await import('/lib/fly/finish/pace/no-colour.js');
    const { heroFacts } = await import('/lib/fly/finish/aircraft/models.js');
    await MeshoptDecoder.ready;
    const renderer = new T.WebGLRenderer({ reversedDepthBuffer: true });
    const gl = renderer.getContext();
    installNoColour(renderer);
    const shade = new AircraftShade(renderer);
    shade.from.setSize(192,192);
    shade.cast.setSize(192,192);
    shade.under.setSize(80,80);
    const results = [];
    for (const id of ['bane', 'shrike']) {
      const base = '/public/finish/aircraft/' + id + '/' + id;
      const model = await fetch(base + '.json').then(r => r.json());
      const meshes = readMeshes(await fetch(base + '.glb').then(r => r.arrayBuffer()), model.unit);
      const transforms = new Float32Array(model.parts.length * 16);
      solveParts(model.parts, {}, transforms);
      const depth = shadowMaterial(heroUniforms(model, transforms));
      const group = new T.Group(), plane = new T.Group();
      group.add(plane);
      const facts = heroFacts(id);
      plane.position.y = facts.clearanceM;
      for (const name of ['skin', 'hard']) {
        const mesh = new T.Mesh(meshes[name].geometry, new T.MeshBasicMaterial());
        mesh.customDepthMaterial = depth;
        mesh.frustumCulled = false;
        plane.add(mesh);
      }
      group.updateMatrixWorld(true);
      const u = { uUnder: {}, uUnderR: {}, uCast: {}, uCastOn: {}, uCastVP: {value: new T.Matrix4()},
        uSunDir: {value: new T.Vector3(.3,.9,.25).normalize()}, uSun: {value: new T.Color(1,1,1)} };
      for (let i = 0; i < 120 && !u.uCastOn.value; i++) {
        shade.update(renderer, id, plane, group, facts, u);
        if (!u.uCastOn.value) await new Promise(resolve => requestAnimationFrame(resolve));
      }
      if (!u.uCastOn.value) throw Error('Shadow programs did not link for ' + id);
      const pixels = new Uint8Array(80 * 80 * 4);
      renderer.readRenderTargetPixels(shade.under, 0, 0, 80, 80, pixels);
      results.push({id, error: gl.getError(), min: Math.min(...pixels), max: Math.max(...pixels), restored: renderer.getRenderTarget() === null});
      for (const mesh of plane.children) mesh.material.dispose();
      for (const {geometry} of Object.values(meshes)) geometry.dispose();
      depth.dispose();
    }
    shade.dispose();
    renderer.dispose();
    return results;
  });
  for (const r of checks) {
    console.log(r);
    assert.equal(r.error, 0);
    assert.ok(r.restored && r.max - r.min > 30);
  }
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try { await check(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
