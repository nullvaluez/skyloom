const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const sharp=require('sharp'),{once}=require('node:events');
const [id,...modes]=process.argv.slice(2);
assert.match(id,/^[a-z0-9-]+$/);
const file=path.join(__dirname,'raw',id+'-kernels.json');
assert.ok(!fs.existsSync(file));
(async()=>{
  const {warmPlaceFilters}=await import('./place-kernel-trial.mjs');
  const results=[];
  for(const mode of modes){
    const b=await chromium.launch({channel:'chrome',args:['--use-angle=d3d11']});
    try{
      const p=await b.newPage({viewport:{width:1440,height:900}});
      await p.setContent(`<style>
      body{margin:0;background:radial-gradient(ellipse at 50% 62%,#0a0f22 0%,#04060f 62%,#02030a 100%);height:100vh}
      div#poi{position:absolute;left:50%;top:20px;translate:-50% 0;display:flex;align-items:center;flex-direction:column;gap:8px}
      #text{color:white;font:italic 900 17px/1.1 sans-serif;letter-spacing:-.022em;padding-inline-end:.1em;white-space:nowrap;text-shadow:0 1px 4px #051528b0,0 3px 15px #05152880}
      #dot{position:absolute;top:400px;color:white;will-change:transform}</style>
      <div id="poi"><span id="text">Paris</span><span>1.29 NW</span></div><div id="dot">•</div>`);
      await p.evaluate('window.warm='+warmPlaceFilters);
      const snap=async()=>sharp(await p.screenshot({clip:{x:0,y:0,width:510,height:290}})).raw().toBuffer();
      await p.waitForTimeout(500);
      const ref=await snap();
      const cdp=await p.context().newCDPSession(p);
      await cdp.send('Tracing.start',{categories:'-*,gpu,blink.user_timing,toplevel,devtools.timeline,disabled-by-default-skia',transferMode:'ReturnAsStream'});
      await p.evaluate(mode=>{
        const host=document.createElement('div');document.body.append(host);
        performance.mark('kernel:load');
        if(mode!=='cold'&&mode!=='steps')window.warm(host,mode);
        window.host=host;
        const dot=document.querySelector('#dot'),text=document.querySelector('#text');
        window.pauses=[];let last,prev;
        requestAnimationFrame(function loop(){
          const now=performance.now();
          if(last&&now-last>40)window.pauses.push([Math.round(now-last),prev]);
          last=now;prev=[text.textContent,getComputedStyle(text).filter];
          dot.style.transform='translateX('+(now%900)+'px)';requestAnimationFrame(loop);
        });
      },mode);
      await p.waitForTimeout(750);
      const test=await snap();
      const pauses=await p.evaluate(async mode=>{
        const wait=t=>new Promise(r=>setTimeout(r,t));
        await wait(450);window.host.remove();
        const el=document.querySelector('#text');
        if(mode==='steps'){
          el.style.opacity='.83';
          for(const v of [3,2.6,2.2,1.8,1.5,1.2,.95,.75,.52,.42,.32,.2,.16,.12,.08,.05,.01]){
            performance.mark('kernel:'+v);el.style.filter='blur('+v+'px)';
            el.style.letterSpacing=(v*.14-.022)+'em';
            await wait(125);
          }
          el.removeAttribute('style');
        }
        for(const name of ['Clichy','Saint-Denis','Aéroport','Le Bourget Airport']){
          performance.mark('kernel:'+name);el.textContent=name;
          el.animate([{opacity:0,letterSpacing:'.42em',filter:'blur(3px)'},{opacity:1}],{duration:900,easing:'cubic-bezier(.16,1,.3,1)'});
          await wait(1200);
        }
        return window.pauses;
      },mode);
      const done=once(cdp,'Tracing.tracingComplete');
      await cdp.send('Tracing.end');
      const [{stream,dataLossOccurred}]=await done;
      assert.ok(!dataLossOccurred);
      let body='';
      for(;;){
        const r=await cdp.send('IO.read',{handle:stream,size:1048576});
        body+=r.base64Encoded?Buffer.from(r.data,'base64').toString():r.data;
        if(r.eof)break;
      }
      await cdp.send('IO.close',{handle:stream});
      const events=JSON.parse(body).traceEvents,marks=events.filter(e=>e.name.startsWith('kernel:')).sort((a,b)=>a.ts-b.ts);
      const gpu=events.find(e=>e.name==='thread_name'&&e.args.name==='CrGpuMain');
      const dawn=events.filter(e=>e.pid===gpu.pid&&e.name==='DawnPlatformImpl::RunWorkerTask'&&e.dur>20000).map(e=>{
        const mark=marks.findLast(m=>m.ts<=e.ts);
        const task=events.filter(t=>t.tid===gpu.tid&&t.ts<e.ts+e.dur&&t.ts+t.dur>e.ts&&t.name==='RunTask').sort((a,b)=>b.dur-a.dur)[0];
        return [mark?.name.slice(7),Math.round((e.ts-mark?.ts)/1e3),Math.round(e.dur/1e3),Math.round(e.tdur/1e3),Math.round(task?.dur/1e3)];
      });
      const result={mode,diff:ref.reduce((n,x,i)=>n+(x!==test[i]),0),pauses,dawn};
      results.push(result);console.log(JSON.stringify(result));
      fs.writeFileSync(file,JSON.stringify(results));
    }finally{await b.close()}
  }
})().catch(e=>{console.error(e);process.exitCode=1});
