import { AUDIO, HANGAR } from '/fly-constants.js';
import { HANDLING, spoolEngine } from '/flight-character.js';
import { flightRecording } from '/fleet-recordings.js';
import { EngineRecording } from '/engine-recording.js';

const ids = {
  vector:'fighter', talon:'military', dart:'warbird-jet', mustang:'warbird-prop',
  skylark:'prop', whisper:'glider', meridian:'bizjet', stratoliner:'airliner',
  leviathan:'cargo', umbra:'flying-wing',
};

export function mountComparison(notes) {
  Object.assign(notes, {
    f35:'Look along the wing for the swept paint breaks, then turn to the rear for the metallic collar and revised fairings.',
    vector:'Paired inlet shoulders flow into the fuselage. Check the fin roots, contrasting flashes and exhaust rings from behind.',
    talon:'The intake shoulders and engine covers now form a continuous curve. Each tailpipe has a separate metal lip.',
    dart:'Check the open tailpipe from the rear and the raised wing fences from the front.',
    mustang:'Raised cam covers, a spinner ring and racing stripes distinguish the piston airframe. Inboard flaps move on approach.',
    skylark:'The struts meet the high wing at the new saddle. Look for the fuel caps, cowl stripe and inner flaps.',
    whisper:'Check the flush spoiler covers and tip bands along the long, narrow wing. The recording follows airspeed.',
    meridian:'Compare the windshield, swept wing, flap cuts, dorsal fairing and rear-mounted fan inlets.',
    stratoliner:'The wider nose carries inset cockpit panes. Look under the wings for the engine pylons and metal nacelle lips.',
    leviathan:'Look for the stepped upper deck, cargo hatch, cockpit panes and four suspended engines.',
    umbra:'The heat shields, glare panel and wing joints follow the double sweep of the original wing.',
    c17:'Compare the upper fairing, wing accents and loading hatch details on the aft fuselage.',
    concorde:'The paint follows the double delta. Turn to the rear to compare the four engine collars.',
  });
  document.querySelector('#before .label').textContent='CURRENT';
  document.querySelector('#after .label').textContent='FLEET FIDELITY';
  document.querySelector('h1').textContent='Fleet comparison';
  document.querySelector('header p').textContent='Orbit both models together. Choose a power setting to hear the selected aircraft.';
  const bar=document.createElement('nav');
  bar.setAttribute('aria-label','Listen to aircraft');
  bar.style.cssText='padding-top:0';
  bar.innerHTML='<span class="brand">SOUND</span><button data-stage="0">Idle</button><button data-stage="1">Cruise</button><button data-stage="2">Takeoff</button><button data-stage="-1" aria-pressed="true">Off</button><button id="inside" aria-pressed="false">Cockpit</button><span role="status"></span>';
  document.querySelector('main').before(bar);
  const status=bar.querySelector('[role=status]');
  const inside=bar.querySelector('#inside');
  const buttons=[...bar.querySelectorAll('[data-stage]')];
  const voice=new EngineRecording();
  let flight, ctx, bus, stage=-1, cockpit=false, last=0, id;
  function tick(){
    if(stage<0||!ctx)return;
    const dt=Math.min(.1,Math.max(0,ctx.currentTime-last));
    last=ctx.currentTime;
    const wind=id==='glider';
    const speeds=HANGAR.byId.glider.flight.speeds;
    const demand=wind?[speeds.slow/speeds.boost,speeds.cruise/speeds.boost,1][stage]:[0,flight.cfg.handling.trim,1][stage];
    const delivered=wind?demand:spoolEngine(flight,demand,dt);
    voice.update(ctx,wind?0:demand,!wind&&stage===2,cockpit,40,delivered);
  }
  async function play(){
    for(const b of buttons)b.setAttribute('aria-pressed',Number(b.dataset.stage)===stage);
    if(stage<0){
      voice.select(null);
      status.textContent='';
      return;
    }
    if(!ctx){
      ctx=new AudioContext();
      bus=ctx.createGain();
      bus.gain.value=AUDIO.masterGain;
      bus.connect(ctx.destination);
      setInterval(tick,40);
    }
    await ctx.resume();
    if(stage<0)return;
    const profile=flightRecording(id,HANGAR.byId[id]?.audio?.recording);
    voice.select(profile);
    if(!voice.voice&&!voice.pending){
      status.textContent='Loading recording…';
      await voice.load(ctx,bus);
      if(voice.profile!==profile)return;
      status.textContent=voice.voice?'':'Recording unavailable';
    }
    tick();
  }
  for(const button of buttons)button.onclick=()=>{
    stage=Number(button.dataset.stage);
    play();
  };
  inside.onclick=()=>{
    cockpit=!cockpit;
    inside.setAttribute('aria-pressed',cockpit);
    tick();
  };
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){stage=-1;play();}
  });
  return slug=>{
    const next=ids[slug]??slug;
    if(next===id)return;
    id=next;
    flight={cfg:{handling:HANDLING[id]},engineSpool:0};
    buttons[0].textContent=id==='glider'?'Slow glide':'Idle';
    buttons[2].textContent=id==='glider'?'Fast glide':'Takeoff';
    if(stage>=0)play();
  };
}
