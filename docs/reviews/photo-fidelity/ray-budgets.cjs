// Diagnostic target from the real GPU march before either cloud filter.
// Keep the unmodified half floats as well as top-left-origin display masks.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),sharp=require('sharp');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function grabMarch(){
 const q=window.__bayTake,r=q.renderer,gl=r.getContext(),c=q.cloud,p=c.r25.march,old=r.render;let result=null;
 r.render=function(scene,cam){const match=scene===c.scene&&c.fullscreenMaterial===p,out=old.call(this,scene,cam);if(match){
  const t=r.getRenderTarget();if(t!==c.target||t.texture.type!==1016)throw Error('Expected unfiltered march RGBA16F target');
  const b=new Uint16Array(t.width*t.height*4);r.readRenderTargetPixels(t,0,0,t.width,t.height,b);
  const u=new Uint8Array(b.buffer);let binary='';for(let i=0;i<u.length;i+=16384)binary+=String.fromCharCode(...u.subarray(i,i+16384));
  result={w:t.width,h:t.height,type:t.texture.type,format:t.texture.format,rangeM:c.uniforms.rangeM.value,steps:c.uniforms.steps.value,
    framebufferComplete:gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE,world:q.r.flight.pos.toArray(),camera:q.r.camera.position.toArray(),
    littleEndian:new Uint8Array(new Uint16Array([1]).buffer)[0]===1,bytes:btoa(binary)};
 }return out;};
 try{window.__flyComposer.render(0);}finally{r.render=old;}
 if(!result)throw Error('No real march was observed');return result;
}
async function survey(page,dir,files,scene){
 const receipt={scene,channels:['fraction of iteration budget','near water-cloud opacity','last marching distance / live range','total transmittance including cirrus'],method:'Immediately after the real production march draw and before spatial filters, read the native RGBA16F target. Float files use WebGL bottom row first and little-endian half floats. The separate grayscale channel PNGs run top row first and map [0,1] linearly to 0–255.',inputs:{}};
 const folder=path.join(dir,'ray-budgets');fs.mkdirSync(folder,{recursive:true});const original=await page.evaluate(()=>window.__bayTake.cloud.r25.march.fragmentShader);
 for(const spec of files){
  assert.match(spec.name,/^[\w-]+$/);const src=fs.readFileSync(spec.file,'utf8');assert.equal(sha(src),spec.sha);const marker='photo budget '+spec.sha;
  await page.evaluate(({src,marker})=>{const m=window.__bayTake.cloud.r25.march;m.fragmentShader=src+'\n// '+marker;m.needsUpdate=true;},{src,marker});
  await page.waitForFunction(marker=>{const q=window.__bayTake,R=q.renderer,g=R.getContext(),p=R.properties.get(q.cloud.r25.march)?.currentProgram,e=g.getExtension('KHR_parallel_shader_compile');return p?.program&&(!e||g.getProgramParameter(p.program,e.COMPLETION_STATUS_KHR))&&g.getProgramParameter(p.program,g.LINK_STATUS)&&g.getShaderSource(p.fragmentShader)?.includes(marker);},marker,{timeout:160000,polling:250});
  const entry=await page.evaluate(grabMarch),buf=Buffer.from(entry.bytes,'base64');delete entry.bytes;assert.ok(entry.littleEndian&&entry.framebufferComplete);assert.equal(buf.length,entry.w*entry.h*8);
  const raw=spec.name+'.rgba16f';fs.writeFileSync(path.join(folder,raw),buf);
  const half=n=>{const e=n>>10&31,m=n&1023;return(n>>15?-1:1)*(e===31?NaN:e?2**(e-15)*(1+m/1024):m/16777216);},names=['budget','opacity','distance','transmission'],stats={};
  for(const [ch,n] of names.entries()){const gray=Buffer.alloc(entry.w*entry.h),vals=[],roi=[];const rect=scene==='broken'?[375,145,360,220]:[1192,166,360,208];
   for(let y=0;y<entry.h;y++)for(let x=0;x<entry.w;x++){const i=(entry.h-1-y)*entry.w+x,v=half(buf.readUInt16LE((4*i+ch)*2));gray[y*entry.w+x]=Number.isFinite(v)?Math.round(255*Math.max(0,Math.min(1,v))):0;
    if(Number.isFinite(v)){vals.push(v);const px=(x+.5)*1600/entry.w,py=(y+.5)*900/entry.h;if(px>=rect[0]&&px<rect[0]+rect[2]&&py>=rect[1]&&py<rect[1]+rect[3])roi.push(v);}
   }
   const summary=a=>{a.sort((x,y)=>x-y);return {n:a.length,min:a[0],p10:a[Math.floor(a.length*.1)],p50:a[Math.floor(a.length*.5)],p90:a[Math.floor(a.length*.9)],max:a.at(-1),atLeast99Percent:a.filter(v=>v>=.99).length};};
   const file=spec.name+'-'+n+'.png';await sharp(gray,{raw:{width:entry.w,height:entry.h,channels:1}}).png().toFile(path.join(folder,file));stats[n]={file,whole:summary(vals),nativeRectangle:rect,region:summary(roi)};
  }
  receipt.inputs[spec.name]={...entry,file:raw,sha256:sha(buf),source:path.basename(spec.file),shaderSHA256:spec.sha,stats};fs.writeFileSync(path.join(folder,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');
 }
 await page.evaluate(src=>{const m=window.__bayTake.cloud.r25.march;m.fragmentShader=src;m.needsUpdate=true;},original);
}
module.exports={survey};
