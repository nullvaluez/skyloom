// Run after the GL work, once per independent launch. The shots have
// reproducible background pixels, including a moving, composited plate.
const sharp=require('sharp'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');

function observe(){
  const probe=window.labelAudit={frames:0,changes:[],masked:true};
  function check(){
    const host=document.querySelector('[data-place-raster]');
    if(host?.childElementCount){
      probe.frames++;
      probe.masked&&=host.inert&&host.getAttribute('aria-hidden')==='true'&&
        getComputedStyle(host).maskImage.includes('rgba(0, 0, 0, 0)')&&
        document.querySelector('[data-testid="boot-screen"]')?.dataset.stage==='loading';
    }
    if(window.__flyBoot?.pct===100&&!document.querySelector('[data-testid="boot-screen"][data-stage="loading"]')){
      probe.present=!!host;
      return;
    }
    requestAnimationFrame(check);
  }
  requestAnimationFrame(check);
  const native=Element.prototype.animate;
  Element.prototype.animate=function(...args){
    const animation=native.apply(this,args);
    if(this.matches('.calm-place-name')&&this.closest('[data-testid="hud-poi"]')){
      const change={keyframes:args[0],timing:args[1],layer:getComputedStyle(this).willChange,samples:0};
      probe.changes.push(change);
      function sample(){
        if(animation.playState==='running'){
          change.samples++;
          requestAnimationFrame(sample);
        }
      }
      requestAnimationFrame(sample);
    }
    return animation;
  };
}
async function verify(page){
  const clip=await page.evaluate(async()=>{
    const live=document.querySelector('[data-testid="hud-poi"]'),plate=document.createElement('div');
    plate.style.cssText='position:fixed;inset:0;z-index:99999;background:#415367;pointer-events:none';
    const canvas=document.createElement('canvas');
    canvas.width=innerWidth;canvas.height=180;canvas.style.cssText='position:absolute;inset:0;will-change:transform';
    const ctx=canvas.getContext('2d');
    const clone=live.cloneNode(true);
    clone.style.cssText='opacity:1;transition:none';
    plate.append(canvas,clone);
    live.closest('[data-fly-root]').append(plate);
    const name=clone.querySelector('.calm-place-name');
    name.textContent='Saint-Denis';
    clone.querySelector('.calm-place-dist').textContent='1.6nm W';
    await document.fonts.ready;
    const anim=name.animate([{opacity:0,letterSpacing:'0.42em',filter:'blur(3px)'},{opacity:1}],
      {duration:900,easing:'cubic-bezier(.16,1,.3,1)'});
    anim.pause();
    window.samplePlace=async({t,moving})=>{
      if(moving){
        ctx.fillStyle='#132f55';ctx.fillRect(0,0,canvas.width,180);
        for(let i=-12;i<20;i++){
          ctx.fillStyle=i%2?'#ffefdb':'#6a7e91';
          ctx.fillRect(i*93+Math.round(t*.35),12,55,66);
        }
      }
      anim.currentTime=t;
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const css=getComputedStyle(name),box=name.getBoundingClientRect();
      return {style:['font','letterSpacing','opacity','filter','textShadow','color','padding','lineHeight','willChange'].map(k=>css[k]),
        rect:[box.x,box.y,box.width,box.height],time:anim.effect.getTiming()};
    };
    return {x:innerWidth/2-310,y:0,width:620,height:132};
  });
  const shots=[];
  for(const moving of [false,true])for(const t of (moving?[25,60,112,190,250,310,410,520,680,810,920]:[60,190,410,680,920])){
    const pose=await page.evaluate(s=>window.samplePlace(s),{t,moving});
    const capture=async()=>sharp(await page.screenshot({clip})).raw().toBuffer();
    const ref=await capture(),repeat=await capture();
    assert.ok(ref.equals(repeat),'Unstable plate at '+t);
    assert.ok(ref.some((v,i)=>v!==ref[i%3]));
    assert.equal(pose.style.at(-1),'auto');
    shots.push({moving,t,...pose,sha256:createHash('sha256').update(ref).digest('hex')});
  }
  return shots;
}
module.exports={observe,verify};
