import assert from 'node:assert/strict';
import { register } from 'node:module';
import { Scene, PerspectiveCamera, ShaderLib, UniformsUtils } from 'three';

register('./_node-resolve.mjs',import.meta.url);
globalThis.window = {
  location: { search: '?flags=SCENIC_LIGHT,SCENIC_ROOFS,SCENIC_SKY,DISTANT_CITY' },
  matchMedia: () => ({ matches: false }),
  __flyWorldPassTierOverride: { preset: 'high', mobile: false },
};
const { installUrlFlags } = await import('../lib/fly/fly-pins.js');
installUrlFlags();
const { installShadowKernel } = await import('../lib/fly/shadow-kernel.js');
installShadowKernel();
const { createSatelliteArchitectureMaterial } = await import('../lib/fly/satellite-architecture-material.js');
const { CinemaShadows } = await import('../lib/fly/cinema-shadows.js');
const { useFlyStore } = await import('../stores/fly-store.js');
for (const cascades of [2, 3]) {
  useFlyStore.setState({mapStyle:'satellite',visuals:'enhanced',qualityPreset:cascades === 2 ? 'high' : 'ultra',qualityTier:'high'});
  const rig = new CinemaShadows(new PerspectiveCamera(60,1,.2,100000),new Scene(),
    {name:cascades === 2 ? 'high':'ultra',cascades,shadowSize:2048,shadowRangeM:9000});
  for (const distant of [false,true]) {
    const m = createSatelliteArchitectureMaterial({distant});
    rig.setupMaterial(m);
    const shader = { ...ShaderLib.standard, uniforms: UniformsUtils.clone(ShaderLib.standard.uniforms) };
    m.onBeforeCompile(shader, { properties: {get:()=>null} });
    const f = shader.fragmentShader;
    assert.ok(m.customProgramCacheKey().includes('scenic-light'));
    assert.ok(f.includes('vec3 coating'));
    assert.equal(f.includes('float bayRoofPcf'),!distant);
    assert.ok(!f.includes('bayCityVisibility'), 'Scenic lighting has no Bay visibility accumulator');
    m.dispose();
  }
  rig.dispose();
  console.log('PASS near and far architecture with',cascades,'cascades');
}
