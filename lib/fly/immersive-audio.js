import { groundAudioCue, nearGroundOn } from './near-ground';
import { cinematicEarthOn } from './cinematic-earth';

/** Optional CC0 audio texture layer; the existing synthesis remains the fallback. */
export class ImmersiveAudio {
  constructor(base){this.base=base;this.started=false;this.disposed=false;this.nodes=[];this.controller=new AbortController();this.status='idle';}
  async load(){
    if(this.started||!this.base.ctx||this.disposed)return;
    this.started=true;this.status='loading';const ctx=this.base.ctx;
    try {
      for(const name of ['wind','engine']){
        const response=await fetch(`/audio/immersive/${name}.${name==='wind'?'ogg':'mp3'}`,{signal:this.controller.signal});
        if(!response.ok)throw new Error(`Audio ${response.status}`);
        const decoded=await ctx.decodeAudioData(await response.arrayBuffer());
        if(this.disposed)return;
        // Fold a short tail into the head, producing a continuous loop boundary.
        const fade=Math.min(Math.floor(ctx.sampleRate*.2),Math.floor(decoded.length/4));
        const length=decoded.length-fade,buffer=ctx.createBuffer(decoded.numberOfChannels,length,ctx.sampleRate);
        for(let ch=0;ch<decoded.numberOfChannels;ch++){
          const input=decoded.getChannelData(ch),out=buffer.getChannelData(ch);out.set(input.subarray(0,length));
          for(let i=0;i<fade;i++){const t=i/fade;out[i]=input[length+i]*(1-t)+input[i]*t;}
        }
        const source=ctx.createBufferSource(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
        source.buffer=buffer;source.loop=true;gain.gain.value=0;filter.type='lowpass';filter.frequency.value=3000;
        source.connect(filter).connect(gain).connect(this.base.effects ?? this.base.master);source.start();
        this.nodes.push({name,source,gain,filter});
      }
      this.status='ready';
    }catch(error){this.status=this.disposed?'disposed':'fallback';this.error=error.name;}
  }
  update(runtime,store,active,distance=80){
    // The field recordings and the base airflow already cover a recorded
    // aircraft. Both generic textures have audible signatures of their own.
    const recorded = Boolean(this.base.profile.recording);
    const texturesOn = active && !recorded;
    if(texturesOn&&!this.base.muted)this.load();
    const ctx=this.base.ctx;if(!ctx||ctx.state!=='running')return;
    const f=runtime.flight,t=ctx.currentTime,speed=Math.min(1,f.speed/(f.cfg?.speeds.boost||750));
    const inside=runtime.immersiveClouds?.inside||0;
    const ground=store.mapStyle==='satellite'&&nearGroundOn('audio')?groundAudioCue(runtime.groundImmersion):0;
    const cockpit=runtime.input?.pilotLook===true;
    const audible=texturesOn&&store.phase==='flying'&&store.soundOn;
    const thrust=cinematicEarthOn(store)&&f.boosting&&!runtime.operations?.grounded?1:0;
    const engineMode=this.base.profile.mode;
    for(const node of this.nodes){
      const wind=node.name==='wind';
      let gain=0;
      if(audible&&wind) gain=.14*Math.pow(speed,.8)*(1+inside*.25)*(cockpit?.4:1);
      else if(audible&&engineMode!=='wind')
        gain=.09*(.4+speed)*(cockpit?.64:Math.min(1,100/Math.max(40,distance)));
      const jet=engineMode==='jet'||engineMode==='heavy';
      node.gain.gain.setTargetAtTime(gain*(1+ground*(wind?.07:.04))*(1+thrust*(wind?.12:jet?.32:.12)),t,recorded ? 0.04 : 0.25);
      const cutoff=wind?3800-inside*1800-ground*160:1600+speed*2800+thrust*600;
      node.filter.frequency.setTargetAtTime(cutoff*(cockpit?.5:1),t,.35);
      node.source.playbackRate.setTargetAtTime(wind?.8+speed*.25:.65+speed*.55+thrust*(jet?.08:.03),t,.35);
    }
    runtime.immersiveAudio={status:this.status,loops:this.nodes.length,inside,ground,paused:!audible};
  }
  dispose(){this.disposed=true;this.controller.abort();for(const n of this.nodes){n.source.stop();n.source.disconnect();n.filter.disconnect();n.gain.disconnect();}this.nodes=[];}
}
