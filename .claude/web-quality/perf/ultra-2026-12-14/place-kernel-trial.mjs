// Diagnostic variants only. These do not run in regular player launches.
export function warmPlaceFilters(host,mode='grid') {
  host.style.cssText='position:fixed;top:0;left:0;width:498px;height:288px;overflow:hidden;pointer-events:none;z-index:2147483646;mask-image:linear-gradient(transparent,transparent)';
  const radii=[.04,.1,.165,.2,.32,.34,.51,.68,.9,1.01,1.34,1.68,2.01,2.34,2.68,2.99];
  if(mode==='sweep'||mode==='center'||mode==='bands'){
    host.style.width='100%';
    host.style.height='252px';
    const anim=[];
    for(let i=0;i<(mode==='bands'?12:9);i++){
      const g=document.createElement('div'),n=document.createElement('span');
      g.style.cssText='position:absolute;display:flex;align-items:center;flex-direction:column;translate:-50% 0;left:'+(17+(i%3)*33)+'%;top:'+(20+82*Math.floor(i/3))+'px';
      if(mode==='bands')g.style.cssText='position:absolute;display:flex;align-items:center;flex-direction:column;translate:-50% 0;left:'+(i%4===0?50:i%4===1?26:i%4===2?74:38)+'%;top:'+(i<8?20:95)+'px';
      n.style.cssText='font:italic 900 17px/1.1 var(--flight-font,sans-serif);white-space:nowrap;color:#f5faff;letter-spacing:-.022em;padding-inline-end:.1em;text-shadow:0 1px 4px #051528b0,0 3px 15px #05152880';
      n.textContent=['Clichy','Saint-Denis','Le Bourget Airport'][i%3];
      n.className='probe-sweep';
      g.append(n);host.append(g);
      const a=n.animate([{opacity:0,letterSpacing:'.42em',filter:'blur(3px)'},{opacity:1}],{duration:900,easing:'cubic-bezier(.16,1,.3,1)'});
      a.pause();anim.push(a);
    }
    const labels=['Lyon','Clichy','Saint-Denis','Le Bourget Airport','Paris Charles de Gaulle'];
    let frame,tick=0;
    function paint(){
      if(!host.isConnected)return;
      if(tick>=(mode==='bands'?144:mode==='sweep'?60:75)){host.replaceChildren();return}
      for(let i=0;i<anim.length;i++){
        if(mode==='center'&&tick%15===0)anim[i].effect.target.textContent=labels[(i+tick/15)%labels.length];
        if(mode==='bands'&&tick%24===0)anim[i].effect.target.textContent=labels[(i+tick/24)%labels.length];
        anim[i].currentTime=mode==='bands'?4+(tick*13+i*71)%746:8+(tick*11+(i%3)*111+Math.floor(i/3)*217)%655;
      }
      tick++;frame=requestAnimationFrame(paint);
    }
    frame=requestAnimationFrame(paint);
    return ()=>{cancelAnimationFrame(frame);host.replaceChildren()};
  }
  if(['edge','spread','pass'].includes(mode)){
    host.style.width='100%';
    host.style.height='158px';
    const list=mode==='edge'?[.16,.43,1.21,2.07,2.84]:[.18,.5,1.21,2.09,2.85,.18,.5,1.21,2.09,2.85];
    for(let i=0;i<list.length;i++){
      const g=document.createElement('div'), n=document.createElement('span');
      g.style.cssText='position:absolute;display:flex;align-items:center;flex-direction:column;translate:-50% 0;left:'+(mode==='edge'?'50%':((i%5)*20+10)+'%')+';top:'+(i<5?20:86)+'px';
      n.style.cssText='font:italic 900 17px/1.1 sans-serif;white-space:nowrap;color:#f5faff;letter-spacing:-.022em;padding-inline-end:.1em;text-shadow:0 1px 4px #051528b0,0 3px 15px #05152880';
      n.textContent=i<5?'Saint-Denis':'Le Bourget Airport';
      g.append(n);host.append(g);
      const a=n.animate([{opacity:0,letterSpacing:'.42em',filter:'blur(3px)'},{opacity:1}],{duration:900,easing:'cubic-bezier(.16,1,.3,1)',iterations:2});
      a.currentTime=[340,232,120,52,10][i%5];
      if(mode==='pass')a.pause();
    }
    return ()=>host.replaceChildren();
  }
  for(let i=0;i<radii.length;i++){
    const g=document.createElement('div'),n=document.createElement('span');
    g.style.cssText='position:absolute;display:flex;align-items:center;flex-direction:column;translate:-50% 0;left:'+(62+i%4*124)+'px;top:'+(25+(i>>2)*67)+'px';
    n.style.cssText='font:italic 900 17px/1.1 sans-serif;white-space:nowrap;color:#f5faff;letter-spacing:-.022em;opacity:.83;text-shadow:0 1px 4px #051528b0,0 3px 15px #05152880';
    n.textContent='Clichy';
    g.append(n);host.append(g);
    n.style.filter='blur('+radii[i]+'px)';
    if(mode==='animated'){
      n.style.filter='';n.style.opacity='';
      const a=n.animate([{opacity:0,letterSpacing:'.42em',filter:'blur(3px)'},{opacity:1}],{duration:900,easing:'linear'});
      a.pause();a.currentTime=900-300*radii[i];
    }
  }
  return ()=>host.replaceChildren();
}
