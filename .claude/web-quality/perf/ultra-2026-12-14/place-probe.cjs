// Isolate Chrome's first raster of the moving HUD text from Three and the sim.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const output=path.join(__dirname,'raw',process.argv[2]+'-probe.json');
assert.match(process.argv[2],/^[a-z0-9-]+$/);
assert.ok(!fs.existsSync(output));
(async()=>{
 const {warmPlaceFilters}=await import('./place-warm-trial.mjs');
 const results=[];
 for (const mode of process.argv.slice(3)){
   const b=await chromium.launch({channel:'chrome',args:['--use-angle=d3d11']});
   try{
     const p=await b.newPage({viewport:{width:1440,height:900}});
     await p.setContent(`<style>body{background:radial-gradient(ellipse at 50% 62%, #0a0f22 0%, #04060f 62%, #02030a 100%);margin:0;height:100vh}
     #place{position:absolute;left:50%;top:20px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:8px}
     #name{color:white;font:italic 900 17px/1.1 sans-serif;letter-spacing:-.022em;text-shadow:0 1px 4px #051528b0,0 3px 15px #05152880}
     #dist{color:white;font:10px monospace}
     #warm{position:absolute;width:280px;height:124px;top:20px;left:20px;pointer-events:none;overflow:hidden}
     #dot{position:absolute;top:300px;color:white}</style>
     <div id="place"><span id="name">Paris</span><span id="dist">1.27 NW</span></div><div id="dot">•</div>`);
     await p.evaluate('window.warm='+warmPlaceFilters);
     await p.waitForTimeout(700);
     const snap=async()=>require('sharp')(await p.screenshot({clip:{x:0,y:0,width:340,height:200}})).raw().toBuffer();
     await p.evaluate(()=>{document.getElementById('dot').style.willChange='transform'});
     const ref=await snap();
     await p.evaluate(mode=>{
       window.gaps=[];window.stalls=[];let last,previous;
       const dot=document.getElementById('dot');
       requestAnimationFrame(function loop(){
         const now=performance.now();
         if(last)window.gaps.push(now-last);
         const el=document.getElementById('name');
         if(last&&now-last>75)window.stalls.push([Math.round(now),Math.round(now-last),previous]);
         previous=[el.textContent,getComputedStyle(el).filter,el.offsetWidth];
         last=now;dot.style.transform='translateX('+(now%900)+'px)';requestAnimationFrame(loop);
       });
       const host=document.createElement('div');
       host.id='warm';document.body.appendChild(host);
       if(mode==='screen')host.style.mixBlendMode='screen';
       if(mode==='mask'||mode==='exact'||mode==='steps')host.style.maskImage='linear-gradient(transparent,transparent)';
       if(mode==='fade')host.style.opacity='.001';
       if(mode==='covered'){
         const cover=document.createElement('div');cover.style.cssText='position:absolute;inset:0;background:inherit';
         document.body.appendChild(cover);
         setTimeout(()=>cover.remove(),1550);
       }
       if(mode!=='cold')window.stopWarm=window.warm(host);
       if(mode==='exact'||mode==='steps'){
         host.style.width='700px';host.style.height='640px';
         for (const span of host.children) {
           span.style.color='white';
           span.style.textShadow='0 1px 4px #051528b0,0 3px 15px #05152880';
         }
         if(mode==='steps')for(let i=1;i<=12;i++){
           const span=host.children[1].cloneNode(true);
           host.appendChild(span);
           span.animate([{opacity:.5,filter:'blur('+i/4+'px)'},{opacity:.8,filter:'blur('+(i-1)/4+'px)'}],{duration:1600});
         }
       }
     },mode);
     await p.waitForTimeout(270);
     const test=await snap();
     const identical=ref.equals(test), diff=ref.reduce((n,x,i)=>n+(x!==test[i]),0);
     await p.waitForTimeout(1700);
     const out=await p.evaluate(async()=>{
       window.stopWarm?.();document.getElementById('warm').remove();
       const result=[];
       for (const name of ['Clichy','Saint-Denis','Aéroport']){
         const el=document.getElementById('name');el.textContent=name;
         result.push(window.gaps.splice(0).sort((a,b)=>b-a).slice(0,5).map(Math.round));
         el.animate([{opacity:0,letterSpacing:'.42em',filter:'blur(3px)'},{opacity:1}],{duration:900,easing:'cubic-bezier(.16,1,.3,1)'});
         await new Promise(resolve=>setTimeout(resolve,1550));
       }
       result.push(window.gaps.sort((a,b)=>b-a).slice(0,5).map(Math.round));
       return {result,stalls:window.stalls};
     });
     results.push({mode,identical,diff,out});console.log(mode,identical,diff,JSON.stringify(out));
     fs.writeFileSync(output,JSON.stringify(results));
   }finally{await b.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
