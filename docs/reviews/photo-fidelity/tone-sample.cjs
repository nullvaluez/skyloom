// Runs on an isolated still after the stock camera has settled. Retain the
// actual HalfFloat RGBA input to the normal display pass, then run its stock
// display and AA passes for each operator. The HDR samples are never modified.
function takeToneInput(){
 const q=window.__bayTake,composer=window.__flyComposer,renderer=q.renderer;
 const pass=composer.passes.find(p=>p.effects?.some(e=>e.name==='ToneMappingEffect'));if(!pass)throw Error('No live display pass');
 const render=pass.render;pass.render=function(...args){
  pass.render=render;const input=args[1],copy=input.clone(),target=renderer.getRenderTarget();
  copy.depthTexture=null;copy.depthBuffer=false;copy.stencilBuffer=false;renderer.initRenderTarget(copy);
  renderer.copyTextureToTexture(input.texture,copy.texture);renderer.setRenderTarget(target);
  q.toneStudy={copy,pass,enabled:composer.passes.slice(composer.passes.indexOf(pass)).filter(p=>p.enabled),input};
  return render.apply(this,args);
 };
}
async function sampleTones(){
 const q=window.__bayTake,composer=window.__flyComposer,renderer=q.renderer,{copy,pass,enabled}=q.toneStudy,effect=pass.effects.find(e=>e.name==='ToneMappingEffect'),mode=effect.mode;
 if(copy.texture.type!==1016)throw Error('Expected a 16-bit floating-point linear HDR target');
 const raw=()=>{const ar=new Uint16Array(copy.width*copy.height*4);renderer.readRenderTargetPixels(copy,0,0,copy.width,copy.height,ar);return ar;};
 const hash=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a.buffer)),n=>n.toString(16).padStart(2,'0')).join('');
 const half=n=>{const e=n>>10&31,m=n&1023;return (n>>15?-1:1)*(e===31?Infinity:e?2**(e-15)*(1+m/1024):m/16777216);};
 const original=raw(),initialSHA=await hash(original),info={id:initialSHA,size:[copy.width,copy.height],type:copy.texture.type,colorSpace:copy.texture.colorSpace,exposure:q.r.photoLighting?.exposure,passes:enabled.map(p=>({name:p.name,effects:p.effects?.map(e=>e.name)})),exposureStops:q.r.photoLighting?.stops,solar:q.r.sun.sinEl,sampledBuffer:'The immutable real production half-float color target immediately before the effect pass containing ToneMappingEffect.'};
 const values=[];let pixelsOverOne=0;for(let i=0;i<original.length;i+=4){const p=Math.max(half(original[i]),half(original[i+1]),half(original[i+2]));if(p>1)pixelsOverOne++;if(i%64===0&&Number.isFinite(p))values.push(p);}
 values.sort((a,b)=>a-b);info.channelMax={pixelsOverOne,p50:values[Math.floor(.5*values.length)],p95:values[Math.floor(.95*values.length)],p99:values[Math.floor(.99*values.length)],peak:values.at(-1)};
 const images={},settings={};
 try{
  for(const [name,k] of Object.entries({AgX:7,ACES:6,Neutral:8})){
    effect.mode=k;pass.recompile();let input=copy;
    for(const p of enabled){const output=input===composer.inputBuffer?composer.outputBuffer:composer.inputBuffer;p.render(renderer,input,output,0,false);if(p.needsSwap)input=output;}
    images[name]=renderer.domElement.toDataURL('image/png').split(',')[1];
    settings[name]={mode:effect.mode,defines:Object.fromEntries(effect.defines),hdrSHA256:await hash(raw())};
    if(settings[name].hdrSHA256!==initialSHA)throw Error('A display pass modified the HDR source');
  }
 }finally{effect.mode=mode;pass.recompile();renderer.setRenderTarget(null);copy.dispose();delete q.toneStudy;}
 return {info,settings,images};
}
module.exports={takeToneInput,sampleTones};
