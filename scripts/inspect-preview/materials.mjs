// Exercise the actual tile, both building rings and the shared road material.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';
import { MeshBasicMaterial, ShaderLib, UniformsUtils } from 'three';

register('../_node-resolve.mjs', import.meta.url);
const arm = process.argv[2];
if (!arm) {
  const compile = flag => {
    const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), flag], {encoding:'utf8'});
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout.trim().split('\n').at(-1));
  };
  const before = compile('off');
  const live = compile('default');
  for (const name of Object.keys(live)) {
    assert.equal(live[name].reads, before[name].reads, name + ' texture count changed');
    assert.equal(before[name].active, false);
    assert.equal(live[name].active, ['near','far','roads'].includes(name), name);
    assert.equal(live[name].key !== before[name].key, live[name].active);
  }
  console.log('PASS roof and road bindings, keys, unchanged texture reads, terrain and Classic');
} else {
  if (arm === 'off') globalThis.window = {location:{search:''}, __flyCityMaterialsOverride:{enabled:false}};
  const { useFlyStore } = await import('../../stores/fly-store.js');
  const { buildR25TerrainTwin } = await import('../../lib/fly/r25-ground.js');
  const { createSatelliteArchitectureMaterial } = await import('../../lib/fly/satellite-architecture-material.js');
  const { applyBendRoadSat } = await import('../../lib/fly/toy-world/world-bend.js');
  const { SAT_ROADS, SUBURB_NIGHT } = await import('../../lib/fly/fly-constants.js');
  const { satelliteRoadLighting } = await import('../../lib/fly/night-city.js');
  const { cityMaterialDay } = await import('../../lib/fly/city-materials.js');
  delete globalThis.window;
  const record = {};
  function compile(name, m, source = ShaderLib.standard) {
    const shader = {uniforms:UniformsUtils.clone(source.uniforms), vertexShader:source.vertexShader,
      fragmentShader:source.fragmentShader, defines:{}};
    m.onBeforeCompile(shader, {capabilities:{isWebGL2:true}, extensions:{has:()=>true}});
    const active = shader.uniforms.uCityMaterialDay === cityMaterialDay;
    const sourceText = shader.vertexShader + shader.fragmentShader;
    assert.equal((sourceText.match(/uniform float uCityMaterialDay;/g) || []).length, +active);
    if (active && name!=='roads') {
      assert.equal(shader.uniforms.uCityRoofFinish.value.length, 48);
      assert.doesNotMatch(shader.fragmentShader, /uCityRoofFinish|uCityMaterialDay/);
    }
    const reads = (shader.fragmentShader.match(/\btexture\w*\s*\(/g) || []).length;
    record[name] = {active, reads, key:m.customProgramCacheKey()};
    m.dispose();
  }
  useFlyStore.setState({mapStyle:'satellite',visuals:'enhanced'});
  compile('terrain', buildR25TerrainTwin());
  for (const distant of [false,true]) compile(distant?'far':'near', createSatelliteArchitectureMaterial({distant}));
  const road = new MeshBasicMaterial({vertexColors:true, transparent:true});
  applyBendRoadSat(road,SAT_ROADS,SUBURB_NIGHT,satelliteRoadLighting());
  compile('roads',road,ShaderLib.basic);
  useFlyStore.setState({visuals:'classic'});
  compile('classic', buildR25TerrainTwin());
  console.log(JSON.stringify(record));
}
