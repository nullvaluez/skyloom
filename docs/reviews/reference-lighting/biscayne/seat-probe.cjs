// Fresh same-camera pages in an alternating order. Each native image is stored
// uncensored. Only the diagnostic arms collect building vertex and height data.
// node seat-probe.cjs ORIGINAL_ORIGIN FINAL_ORIGIN TAG [airliner,overhead] [tape|live]
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const [original,final,suffix='a',list='airliner,overhead',rig='tape']=process.argv.slice(2);
assert.match(suffix,/^[a-z0-9_-]+$/);assert.ok(['tape','live'].includes(rig));
const scenes=list.split(',');assert.ok(scenes.every(k=>['airliner','overhead'].includes(k)));
process.env.BISCAYNE_FACADE_DIAGNOSTIC='1';
if(rig==='tape')process.env.BISCAYNE_CAMERA_REFERENCE_ARM='before';else delete process.env.BISCAYNE_CAMERA_REFERENCE_ARM;
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
 try{for(const scene of scenes)for(const [src,arm,mode] of [[original,'original','base'],[final,'minus','off']]){
   process.argv=[process.execPath,'capture.cjs',src,'airliner-probe-'+arm+'-'+suffix,mode,scene,'stills'];
   delete require.cache[require.resolve('./capture.cjs')];
   const c=require('./capture.cjs');await c.shoot(b,c.scenes[0]);
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
