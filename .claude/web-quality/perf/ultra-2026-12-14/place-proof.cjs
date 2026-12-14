// After the GL proof, put a clone of the live label over an opaque plate.
// Compare the same paused keyframes with and without the layer hint; no
// screenshot, style override or clock change runs during flight timing.
const sharp=require('sharp');
const assert=require('node:assert/strict');
module.exports=async page=>{
  const clip=await page.evaluate(async()=>{
    const label=document.querySelector('[data-testid="hud-poi"]');
    const plate=document.createElement('div');
    plate.style.cssText='position:fixed;inset:0;z-index:99999;background:#415367;pointer-events:none';
    const clone=label.cloneNode(true);
    clone.style.cssText='opacity:1;transition:none;';
    plate.appendChild(clone);
    label.closest('[data-fly-root]').appendChild(plate);
    const name=clone.querySelector('.calm-place-name');
    name.textContent='Saint-Denis';
    clone.querySelector('.calm-place-dist').textContent='1.6nm W';
    await document.fonts.ready;
    const anim=name.animate([{opacity:0,letterSpacing:'.42em',filter:'blur(3px)'},{opacity:1}],
      {duration:900,easing:'cubic-bezier(.16,1,.3,1)'});
    anim.pause();
    window.placeSample=async({on,t,parent})=>{
      clone.style.willChange=parent?on:'';
      name.style.willChange=parent?'':on;
      anim.currentTime=t;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const css=getComputedStyle(name),r=name.getBoundingClientRect();
      const keys=['font','letterSpacing','opacity','filter','textShadow','color','padding','lineHeight'];
      return {style:keys.map(k=>css[k]).join('|'),bounds:[r.x,r.y,r.width,r.height].join(),willChange:parent?getComputedStyle(clone).willChange:css.willChange};
    };
    return {x:innerWidth/2-310,y:0,width:620,height:132};
  });
  const reports=[];
  for(const t of [60,190,410,680,920]){
    async function shot(on='',parent=false){
      const props=await page.evaluate(args=>window.placeSample(args),{on,t,parent});
      assert.equal(props.willChange,on||'auto');
      return {...props,buf:await sharp(await page.screenshot({clip})).raw().toBuffer()};
    }
    const a=await shot(),b=await shot();
    const trials=process.env.ULTRA_HUD_MATRIX?['filter, opacity, transform','filter','opacity','transform','parent:transform','parent:filter','parent:opacity']:['filter, opacity, transform'];
    for(const hint of trials){
    const c=await shot(hint.split(':').at(-1),hint.startsWith('parent:'));
    let changed=0,max=0,ink=0;
    for(let i=0;i<a.buf.length;i++){
      if(a.buf[i]!==a.buf[i%3])ink++;
      if(a.buf[i]!==c.buf[i]){changed++;max=Math.max(max,Math.abs(a.buf[i]-c.buf[i]))}
    }
    assert.ok(ink>0,'No text on the plate');
    reports.push({t,hint,stable:a.buf.equals(b.buf),style:a.style===c.style,bounds:a.bounds===c.bounds,ink,changed,max});
    }
  }
  return reports;
};
