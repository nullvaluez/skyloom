/** Check the selected rig and real recording in the running production game.
 * Run with FLY_URL=http://127.0.0.1:3000. Requires Chrome and Playwright. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fleet = {
  f35:'f35', fighter:'vector', military:'talon', 'warbird-jet':'dart', 'warbird-prop':'mustang',
  prop:'skylark', glider:'whisper', bizjet:'meridian', airliner:'stratoliner', cargo:'leviathan',
  'flying-wing':'umbra', bane:'bane', shrike:'shrike', c17:'c17', concorde:'concorde',
};

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11']});
  const page=await browser.newPage({viewport:{width:1000,height:650},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror', e=>{errors.push(e.message); console.error((e.stack||e.message).slice(0,650));});
  page.on('console', m=>{if(m.type()==='error'&&/Shader Error|VALIDATE_STATUS|WebGLProgram/.test(m.text()))errors.push(m.text().slice(0,200));});
  try {
    const url=new URL(process.env.FLY_URL||'http://127.0.0.1:3000');
    url.searchParams.delete('flags');
    for(const [key,value] of Object.entries({fly:'yosemite',aircraft:'f35',graphicsReview:'1'}))url.searchParams.set(key,value);
    await page.addInitScript(()=>{
      performance.setResourceTimingBufferSize(20000);
      localStorage.setItem('fly-quality-tier','low');
      localStorage.setItem('fly-sound-on','1');
      localStorage.setItem('fly-f35-view','outside');
      localStorage.setItem('fly-challenge-v1','0');
      localStorage.setItem('fly-explorer-preferences-v1',JSON.stringify({version:1,settings:{tutorial:'done',steeringInput:'keyboard'}}));
    });
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:180000});
    await page.waitForFunction(()=>window.__flyStore?.getState().screen==='flight'&&window.__fly&&!window.__fly.worldLoading,null,{timeout:120000});
    await page.keyboard.press('2');
    for(const [id,slug] of Object.entries(fleet)){
      await page.evaluate(id=>{
        const f=window.__fly.flight;
        f.pos.y=6500;
        f.armWarpTrim(f.pos.y);
        window.__flyStore.getState().setAircraftId(id);
      },id);
      await page.waitForFunction(([id,slug])=>{
        const {flight,audio}=window.__fly;
        const name=id==='f35'?'f35a-engine':slug;
        const model=flight.playerRig?.getObjectByName('service-markings')?.parent;
        return audio?.recording?.url?.endsWith('/'+name+'-states.flac') && audio.recording.voice?.spool!=null &&
          model?.userData.revision===5 && window.performance.getEntriesByType('resource').some(e=>
            e.name.includes('/player-'+slug+'-')&&e.name.endsWith('-v5.glb')) && model!==window.lastModel;
      },[id,slug],{timeout:35000});
      const result=await page.evaluate(async()=>{
        const {flight:f,audio:a}=window.__fly;
        window.lastModel=f.playerRig.getObjectByName('service-markings').parent;
        // Render the in-game voice in isolation using the browser's own
        // decoder and automation, without changing speed or the live mix.
        const r=new a.recording.constructor();
        r.select(a.recording.profile);
        const ctx=new OfflineAudioContext(2,32000*6,32000);
        const output=ctx.createGain();
        // WebAudio mixes in float. Peak headroom is measured at the device
        // output, after the game's actual effects and master gain stages.
        output.gain.value=a.effects.gain.value*a.master.gain.value;
        output.connect(ctx.destination);
        await r.load(ctx,output);
        const wind=!!f.cfg.unpowered;
        const cruise=wind?f.cfg.speeds.cruise/f.cfg.speeds.boost:f.cfg.handling.trim;
        const levels=[wind ? .2 : 0,cruise,1,1];
        const set=i=>r.update(ctx,wind?0:levels[i],!wind&&i>=2,i===3,40,levels[i]);
        set(0);
        for(const i of [1,2,3])ctx.suspend(i*1.5).then(()=>{set(i);return ctx.resume();});
        const buffer=await ctx.startRendering();
        const data=buffer.getChannelData(0);
        const db=levels.map((_,i)=>{
          const part=data.subarray(48000*i+30000,48000*(i+1));
          const rms=Math.sqrt(part.reduce((s,x)=>s+x*x,0)/part.length);
          return Number((20*Math.log10(rms)).toFixed(1));
        });
        const right=buffer.getChannelData(1);
        const peak=Math.max(...[data,right].map(d=>d.reduce((m,x)=>Math.max(m,Math.abs(x)),0)));
        const energy=d=>d.reduce((s,x)=>s+x*x,0);
        const balance=10*Math.log10(energy(data)/energy(right));
        return {db,peak,balance,wind,synthetic:a.engGain.gain.value,rig:window.lastModel.name};
      });
      console.log(id,result.rig,'low / trim / full / cabin dBFS',result.db,'peak',result.peak.toFixed(2));
      const [low,cruise,full,cabin]=result.db;
      assert.ok(result.synthetic<.00001 && result.wind===(id==='glider'));
      assert.ok(low>-65 && cruise>low && full>cruise && cabin<full && result.peak<1,id);
      assert.ok(Math.abs(result.balance)<3,id+' left/right balance');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS all production aircraft changes, WebGL rigs and Web Audio banks');
  } catch (e) {
    console.log(await page.evaluate(()=>({
      state:window.__flyStore?.getState().screen,loading:window.__fly?.worldLoading,
      model:window.__fly?.flight?.playerRig?.getObjectByName('service-markings')?.parent?.userData,
      url:window.__fly?.audio?.recording?.url,text:document.body.innerText.slice(0,150),
    })).catch(()=>null));
    throw e;
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
