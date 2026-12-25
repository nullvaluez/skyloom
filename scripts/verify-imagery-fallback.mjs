import assert from 'node:assert/strict';
import { register } from 'node:module';
import { MeshBasicMaterial, MeshStandardMaterial, ShaderLib, UniformsUtils } from 'three';

register('./_node-resolve.mjs', import.meta.url);
register('./_alias-loader.mjs', import.meta.url);
globalThis.window = { location: { search: '', href: 'http://localhost/' }, __flyFinishLightOverride: { enabled: false } }; // the cascades of the game before LIGHT's own sun maps
const { useFlyStore } = await import('../stores/fly-store.js');
useFlyStore.setState({ mapStyle: 'satellite', visuals: 'enhanced', qualityTier: 'high', qualityPreset: 'high' });
const { applyEarthSurface } = await import('../lib/fly/earth-surface-material.js');
const { applyBendFade } = await import('../lib/fly/toy-world/world-bend.js');
const { terrainShadowMode } = await import('../lib/fly/terrain-shadow.js');
assert.ok(terrainShadowMode());
for (const [material, src] of [[new MeshBasicMaterial(), ShaderLib.basic], [new MeshStandardMaterial(), ShaderLib.standard]]) {
  if (material.isMeshBasicMaterial) material.userData.flyError = 1;
  applyBendFade(material);
  const key = material.customProgramCacheKey();
  applyEarthSurface(material);
  const shader = { ...src, uniforms: UniformsUtils.clone(src.uniforms), defines: {} };
  material.onBeforeCompile(shader, { capabilities: { isWebGL2: true } });
  if (material.isMeshBasicMaterial) {
    assert.equal(material.customProgramCacheKey(), key);
    assert.doesNotMatch(shader.fragmentShader, /earthTerrainLit/);
  } else assert.match(shader.fragmentShader, /earthTerrainLit/);
}
console.log('PASS unlit fallback retains bend and lit replacement receives terrain shadows');

const { flightSurfaceReady, imageryUnavailable, retryWorldContent } = await import('../lib/fly/world-readiness.js');
const ready = { modelsReady:true, framesRendered:1, terraStats:{camTileZ:12}, flight:{pos:{y:950},playerRig:{}} };
assert.equal(flightSurfaceReady(ready),true);
assert.equal(flightSurfaceReady({...ready,flight:{pos:{y:950}}}),false);
assert.equal(flightSurfaceReady({...ready,framesRendered:0}),false);
assert.equal(flightSurfaceReady({...ready,terraStats:{camTileZ:0}}),false);
const failed = { userData: {flyError:1} };
const tile = (m,visible=true) => {
  const t = { _rasterRetryAt: 5000, _rasterRetryAttempts: 9 };
  t.model = { parent:t, visible, material:[m] };
  return t;
};
const good=tile({}), missing=tile(failed), busy=tile(failed), hidden=tile(failed,false);
busy._rasterRetryActive=true;
const tiles=[good,hidden];
const engine={ forEachLoadedTile: cb=>tiles.forEach(cb) };
assert.equal(imageryUnavailable(engine),false);
tiles.push(missing,busy);
assert.equal(imageryUnavailable(engine),true);
retryWorldContent({engine});
assert.equal(missing._rasterRetryAt,0);
assert.equal(missing._rasterRetryAttempts,0);
for (const t of [good,hidden,busy]) assert.equal(t._rasterRetryAt,5000);
console.log('PASS retry only re-arms visible failed tiles without active work');

const { mappedWater, EarthSurfaceEngine } = await import('../lib/fly/earth-surface-engine.js');
const { EARTH_SURFACE } = await import('../lib/fly/stylized-earth.js');
const band = { size:2, span:40075016.68557849/8, slots:[] };
const sample = (x,z) => mappedWater(band,x*band.span,z*band.span);
assert.equal(sample(.2,.2),null);
band.slots[0]={tx:4,ty:4,state:'ready',mask:{classes:[EARTH_SURFACE.water,EARTH_SURFACE.asphalt,1,1]}};
assert.equal(sample(.2,.2),true);
assert.equal(sample(.8,.2),false);
assert.equal(sample(-3.8,-3.8),null);
band.slots[0].state='no-data';
assert.equal(sample(.2,.2),null);
console.log('PASS mapped water, dry control, stale slot and missing shoreline');

const { seaExposure }=await import('../lib/fly/ocean-swell.js');
const layers=[11,12,14].map((z,i)=>({
  z,i,span:40075016.68557849/2**z,size:2,minX:2**(z-1)-1,minY:2**(z-1)-1,
  slots:Array.from({length:16},()=>({generation:0})),born:new Float32Array(16),
}));
const mock={bands:layers,_clearSlot(){}};
EarthSurfaceEngine.prototype._select.call(mock,0);
assert.equal(mock.queue.length,48);
for (const job of mock.queue) {
  const slot=job.b.slots[job.index];
  slot.state='ready';
  slot.mask={classes:Array(4).fill(EARTH_SURFACE.water)};
}
const lookup=(x,z)=>mappedWater(layers[2],x,z)??mappedWater(layers[1],x,z)??mappedWater(layers[0],x,z);
assert.equal(mappedWater(layers[2],-12000,0),null);
assert.equal(lookup(-12000,0),true);
assert.equal(seaExposure(0,0,1.08,lookup,0),1);
console.log('PASS wide ocean exposure across three resident map layers');
