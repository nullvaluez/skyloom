const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
async function applyStudy(page,arm,build){
 const file=process.env.FLY_PHOTO_TRIAL_MARCH;if(!file)return null;
 assert.ok(path.isAbsolute(file)&&/^(diagnostic-|march-)/.test(arm),'Experimental source can only run in an isolated review arm');
 const source=fs.readFileSync(file,'utf8'),sha=crypto.createHash('sha256').update(source).digest('hex'),marker='photo review march '+sha;assert.ok(source.includes('void main()'));
 if(process.env.FLY_PHOTO_TRIAL_MARCH_SHA256)assert.equal(sha,process.env.FLY_PHOTO_TRIAL_MARCH_SHA256);
 await page.evaluate(({source,marker})=>{const q=window.__bayTake,c=window.__flyComposer.passes.find(p=>p.r25&&p.uniforms?.phase&&typeof p.driftX==='number');
  q.cloud=c;if(!c.r25.march.fragmentShader.includes(marker)){c.r25.march.fragmentShader=source+'\n// '+marker+'\n';c.r25.march.needsUpdate=true;}},{source,marker});
 await page.waitForFunction(marker=>{const q=window.__bayTake,g=q.renderer,gl=g.getContext(),p=g.properties.get(q.cloud.r25.march)?.currentProgram,ext=gl.getExtension('KHR_parallel_shader_compile');
  return !!(p?.program&&(!ext||gl.getProgramParameter(p.program,ext.COMPLETION_STATUS_KHR))&&gl.getProgramParameter(p.program,gl.LINK_STATUS)&&gl.getShaderSource(p.fragmentShader)?.includes(marker));},marker,{timeout:160000,polling:250});
 return {baseBuild:build,sourceFile:path.basename(file),sourceSHA256:sha,compiled:true,marker,method:'Isolated diagnostic shader replacement on the production stock scene. The linked WebGL shader contains the recorded marker. A rebuilt release still has to be measured.'};
}
module.exports={applyStudy};
