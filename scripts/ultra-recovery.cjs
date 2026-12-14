// Adversarial transitions are confined to a disposable review context, well
// away from the native Ultra flight samples. No settings are saved.
const assert = require('node:assert/strict');
module.exports = async function recovery(page,save) {
  const rows=[];
  async function checkpoint(name,condition) {
    if(condition) await page.waitForFunction(condition,undefined,{timeout:60000,polling:200});
    const initial=await page.evaluate(()=>window.audit.snapshot().main);
    await page.waitForFunction(i=>{
      const s=window.audit.snapshot(), warm=window.__flyStats.composerWarm;
      return (s.main>i+10 || (s.main>10 && s.main<i)) && !s.waiting && s.ready &&
        !window.__fly.contextLost && !warm.globalPending && !warm.initialPending && !warm.error;
    },initial,{timeout:60000,polling:150});
    const data=await page.evaluate(()=>{
      const s=window.audit.snapshot(), r=window.__fly, renderer=window.__flyComposer.renderer;
      const gl=renderer.getContext();
      return {scene:s,sun:r.sun?.sinEl,origin:r.origin.anchor.toArray(),lost:gl.isContextLost(),
        depth:!!window.__flyComposer.depthTexture,gl:gl.getError(),warm:window.__flyStats.composerWarm.status};
    });
    rows.push({name,...data});save(rows);
    assert.ok(!data.lost && data.depth && data.warm!=='failed',name+' did not recover');
    return data;
  }
  const base=await checkpoint('start');
  await page.evaluate(()=>{
    window.__flySunOverride=Date.parse('2026-06-21T03:54:00Z');
    if(!window.__fly.warpToGeo(48.868,2.33,{headingRad:0.6,altM:580}))throw Error('Warp refused');
  });
  const dawn=await checkpoint('dawn',()=>Math.abs(window.__fly.sun?.sinEl)<.12&&window.__fly.terraStats?.sharp);
  assert.notDeepEqual(dawn.origin,base.origin);
  await page.evaluate(()=>window.__flyStore.getState().setQualityPreset('medium'));
  await checkpoint('medium',()=>window.audit.snapshot().tier==='medium');
  await page.evaluate(()=>window.__flyStore.getState().setQualityPreset('ultra'));
  const back=await checkpoint('ultra',()=>{
    const s=window.audit.snapshot();
    return s.preset==='ultra' && s.cascades===3 && s.shadowSize===2048;
  });
  assert.deepEqual(back.scene.buf,base.scene.buf);
  await page.evaluate(async()=>{
    const gl=window.__flyComposer.renderer.getContext(), ext=gl.getExtension('WEBGL_lose_context');
    if(!ext)throw Error('Context loss extension unavailable');
    const canvas=gl.canvas;
    await new Promise((resolve,reject)=>{
      const alarm=setTimeout(()=>reject(Error('Restore event timeout')),30000);
      canvas.addEventListener('webglcontextlost',()=>setTimeout(()=>ext.restoreContext(),650),{once:true});
      canvas.addEventListener('webglcontextrestored',()=>{clearTimeout(alarm);resolve();},{once:true});
      ext.loseContext();
    });
    if(window.__flyStore.getState().phase!=='paused')throw Error('Context loss did not pause simulation');
    window.__flyStore.getState().setPhase('flying');
  });
  const restored=await checkpoint('restored',()=>!window.__fly.contextLost && window.__flyStore.getState().phase==='flying');
  assert.deepEqual(restored.scene.buf,base.scene.buf);
  const final=await checkpoint('resumed',()=>window.__fly.terraStats?.sharp);
  assert.ok(final.scene.main>restored.scene.main);
  if(final.scene.ultra.paths.shadows)assert.ok(final.scene.ultra.shadowLists>restored.scene.ultra.shadowLists);
  else assert.equal(final.scene.ultra.shadowLists,0);
  if(final.scene.ultra.paths.scene)assert.ok(final.scene.ultra.scene.reads>restored.scene.ultra.scene.reads);
  assert.equal(final.gl,0);
  assert.equal(final.scene.cascades,3);
  assert.equal(final.scene.shadowSize,2048);
  return rows;
};
