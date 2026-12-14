import { dt, example, finalApproach, sample, result, target, endZone, maxSink, pullBand, releaseBand } from './approach.mjs';
import { stage } from './scene.mjs';
import { EngineRecording } from '../../lib/fly/engine-recording.js';
import { flightRecording } from '../../lib/fly/fleet-recordings.js';

const el = id => document.getElementById(id);
const show = (id, text) => { el(id).textContent = text; };
const pressed = (id, on) => el(id).setAttribute('aria-pressed', String(on));
const cameras = [...document.querySelectorAll('[data-camera]')];
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const speeds = [1, .5, .25];
let tape, shot='runway', playing=false, time=0, speed=.5, run=null, debt=0;
let view, last=0, attempts=0, best=null, control=null;
const voice = new EngineRecording();
let context, bus, audible=false;

async function toggleSound() {
  audible=!audible;
  pressed('sound',audible);
  if (!audible) {
    voice.quiet();
    if (context) await context.suspend();
    return;
  }
  try {
    if(!context) {
      context=new AudioContext();
      bus=context.createGain();
      bus.gain.value=.36;
      bus.connect(context.destination);
      voice.select({...flightRecording('airliner'),url:window.previewMedia.sound});
    }
    await context.resume();
    await voice.load(context,bus);
    if (!voice.voice && !voice.pending) throw Error('Audio unavailable');
    if (!run && !playing && audible) play();
  } catch {
    audible=false;
    pressed('sound',false);
    el('sound').title='This browser cannot play the engine recording';
  }
}

function metric(id, value, unit, okay) {
  const label=document.createElement('em');
  label.textContent=unit;
  el(id).replaceChildren(String(value),label);
  el(id).className=okay==null?'':okay?'good':'miss';
}

const height = h => 7+Math.min(1,h/12)*29;
function timeline() {
  const duration=tape.frames.at(-1).t;
  el('seek').max=duration;
  const points=tape.frames.filter((_,i)=>i%4===0);
  points.push(tape.frames.at(-1));
  const path=points.map((p,i)=>(i?'L':'M')+(1000*p.t/duration).toFixed(2)+' '+(44-height(p.h)).toFixed(2)).join(' ');
  for(const id of ['trace','progress']) el(id).setAttribute('d',path);
  el('shadow').setAttribute('d',path+' L1000 44 H0Z');
  const mark=(id,t)=>{
    el(id).hidden=t==null;
    if(t==null)return;
    el(id).style.left=100*t/duration+'%';
    el(id).style.setProperty('--h',height(sample(tape,t).h)+'px');
    el(id).onclick=()=>seek(t);
  };
  const hold=el('holdSpan');
  hold.hidden=!tape.flare;
  if(tape.flare){
    hold.style.left=100*tape.flare.t/duration+'%';
    hold.style.width=100*result(tape).duration/duration+'%';
  }
  mark('flareMark',tape.flare?.t);
  mark('touchMark',tape.bounce?.t??tape.touchdown);
  show('touchMark',tape.bounce?'Bounce':'Touchdown');
  el('touchMark').classList.toggle('bounce',!!tape.bounce);
}

function review(record, demo=false) {
  tape=record;
  run=null;
  const {hit,perfect,headline,tip,error,sink,duration}=result(tape);
  show('mode',demo?'Sample replay':'Landing '+attempts+'  /  Replay');
  show('quality',headline);
  show('sinkLabel',tape.bounce?'First impact':'Sink rate');
  metric('sink',sink.toFixed(2),' m/s',!tape.bounce && sink<=maxSink);
  metric('distance',Math.round(tape.score.alongM),' m',tape.score.alongM>=target && tape.score.alongM<=endZone);
  metric('flareHeight',tape.flare?tape.flare.height.toFixed(2):'None',tape.flare?' m':'');
  show('flareMark',tape.flare?'Flare '+duration.toFixed(2)+' s':'Flare');
  let advice=tip;
  if(demo) advice='Aim for 300 m, within 10 m. Keep the sink rate at 1.25 m/s or less.';
  else if(hit){
    const better=!best || (perfect!==best.perfect ? perfect : error<best.error);
    if(best && better) advice='New best. Just '+error.toFixed(1)+' m from the 300 m mark.';
    if(!better && !perfect) advice='On target. Your best was '+best.error.toFixed(1)+' m from the 300 m mark.';
    if(better) best={error,perfect,height:tape.flare.height,duration};
  }
  show('tip',advice);
  el('fly').querySelector('span').textContent=demo?'Fly the landing':'Try again';
  el('review').hidden=false;
  el('practice').hidden=true;
  timeline();
  camera('runway',false);
  seek((tape.bounce?.t??tape.touchdown)+.25);
  if(!demo){
    el('fly').focus({preventScroll:true});
    if(!reduce.matches) {
      time=Math.max(0,(tape.bounce?.t??tape.touchdown)-1.25);
      render();
      startPlayback(.5);
    }
  }
}

function camera(name,draw=true) {
  shot=name;
  for(const btn of cameras) btn.setAttribute('aria-pressed',String(btn.dataset.camera===name));
  if(draw) render();
}
function paused() {
  playing=false;
  pressed('play',false);
  el('play').setAttribute('aria-label','Play replay');
  voice.quiet();
}
function startPlayback(value) {
  speed=value;
  show('speed',speed+'×');
  playing=true;
  pressed('play',true);
  el('play').setAttribute('aria-label','Pause replay');
  last=performance.now();
  request();
}
function play() {
  if(playing) return paused();
  if(time>=tape.frames.at(-1).t-.02 || time===tape.touchdown+.25) time=0;
  startPlayback(speed);
}
function seek(t) {
  paused();
  time=Math.max(0,Math.min(t,tape.frames.at(-1).t));
  render();
}

function begin() {
  paused();
  run?.dispose();
  run=finalApproach(attempts);
  tape=run.tape;
  debt=0;
  control=null;
  attempts++;
  el('review').hidden=true;
  el('practice').hidden=false;
  el('flare').disabled=false;
  el('flare').innerHTML='Hold to flare <kbd>Space</kbd>';
  el('flare').focus({preventScroll:true});
  camera(reduce.matches?'runway':'chase',false);
  show('mode','Columbus   /   28L');
  last=performance.now();
  render();
  request();
}
// Integrate right up to each input edge so a short pull between frames
// still reaches the fixed-step model. No slowdown or automatic flare.
function advanceTo(now){
  debt+=Math.max(0,Math.min(.1,(now-last)/1000));
  last=Math.max(last,now);
  while(debt>=dt && !tape.done) {run.step();debt-=dt;}
}
function pull(id) {
  if(!run || control!=null || tape.flare) return;
  advanceTo(performance.now());
  run.pull();
  if(tape.flare) control=id;
}
function release(id) {
  if(!run || control==null || id!==control) return;
  advanceTo(performance.now());
  run.release();
  control=null;
}
function position(h) {
  return h>6 ? (12-h)*22/6 : 100-13*h;
}
function practiceHud(p) {
  const down=tape.touchdown!=null;
  const started=!!tape.flare;
  const locked=down || !!tape.bounce || tape.flare?.release!=null;
  const elapsed=started ? (tape.flare.release??tape.bounce?.t??tape.touchdown??p.t)-tape.flare.t : 0;
  const left=started ? releaseBand[0]*100 : position(pullBand[1]);
  const right=started ? releaseBand[1]*100 : position(pullBand[0]);
  const marker=started ? Math.min(100,elapsed*100) : position(p.h);
  el('band').style.left=left+'%';
  el('band').style.width=(right-left)+'%';
  el('pin').style.left=marker+'%';
  el('personal').hidden=!best;
  if(best) el('personal').style.left=(started?Math.min(100,best.duration*100):position(best.height))+'%';
  el('practice').classList.toggle('lifting',started);
  el('flare').classList.toggle('armed',!locked&&marker>=left&&marker<=right);
  if(el('flare').disabled!==locked) el('flare').disabled=locked;
  if(locked) show('flare',down?'Landed':tape.bounce?'Bounce':'Released');
  else if(started) show('flare','Holding');
  show('prompt',down?'Wheels down':tape.bounce?'Bounce':locked?'Settling':
    started?'Release in gold':'Pull in green');
  show('hint',down?'Braking automatically':tape.bounce?'Waiting for the wheels to settle.':
    locked?'Watch where the wheels touch.':started?'Let go as the pointer crosses the gold band.':
    'Hold in green, then release in gold.');
  show('elevation',started ? elapsed.toFixed(2)+' s pull   /   '+p.h.toFixed(1)+' m above runway' :
    p.h.toFixed(1)+' m above runway');
}

function render(){
  const p=run?run.current:sample(tape,time);
  if(run) practiceHud(p);
  else{
    const ratio=p.t/tape.frames.at(-1).t;
    el('seek').value=p.t;
    el('seek').setAttribute('aria-valuetext',p.t.toFixed(2)+' seconds, '+p.h.toFixed(1)+' metres above runway');
    el('played').setAttribute('width',1000*ratio);
    el('track').style.setProperty('--t',100*ratio+'%');
    el('track').style.setProperty('--h',height(p.h)+'px');
  }
  view.render(p,tape,shot);
  if(audible && context && (run || playing)) voice.update(context,p.spool,false,false,shot==='gear'?15:58,p.spool);
}

let pending=false;
function request(){
  if(!pending){pending=true;requestAnimationFrame(update);}
}
function update(now) {
  pending=false;
  if(!playing && !run)return;
  const elapsed=Math.max(0,Math.min(.1,(now-last)/1000));
  if(run) {
    advanceTo(now);
    if(tape.done) {
      run.dispose();
      review(tape);
      return;
    }
  } else {
    last=now;
    time=Math.min(time+elapsed*speed,tape.frames.at(-1).t);
    if(time>=tape.frames.at(-1).t) paused();
  }
  render();
  if(playing||run)request();
}

let previous;
function startAttempt() {previous={tape,time,shot};begin();}
function exitAttempt(){
  if(!run) return;
  run.dispose();
  run=null;
  tape=previous.tape;
  attempts--;
  show('mode',attempts?'Landing '+attempts+'  /  Replay':'Sample replay');
  el('review').hidden=false;
  el('practice').hidden=true;
  camera(previous.shot,false);
  seek(previous.time);
  el('fly').focus({preventScroll:true});
}

async function main(){
  // The pin is scoped to this standalone document. Nothing in the app imports it.
  window.__flyRunwayFlightOverride={enabled:true};
  view=await stage(el('film'),window.previewMedia);
  review(example(),true);
  show('speed',speed+'×');
  el('fly').onclick=startAttempt;
  el('exit').onclick=exitAttempt;
  el('play').onclick=play;
  el('sound').onclick=toggleSound;
  el('seek').oninput=e=>seek(+e.target.value);
  el('flare').onpointerdown=e=>{
    if(e.button!==0 || !e.isPrimary)return;
    el('flare').setPointerCapture(e.pointerId);
    pull(e.pointerId);
  };
  for (const name of ['pointerup','pointercancel','lostpointercapture']) {
    el('flare').addEventListener(name,e=>release(e.pointerId));
  }
  window.addEventListener('blur',()=>release(control));
  window.addEventListener('keyup',e=>release(e.code));
  el('speed').onclick=()=>{
    speed=speeds[(speeds.indexOf(speed)+1)%speeds.length];
    show('speed',speed+'×');
  };
  for(const btn of cameras) btn.onclick=()=>camera(btn.dataset.camera);
  window.addEventListener('resize',()=>{view.resize();render();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) {release(control);voice.quiet();if(playing)paused();}
    last=performance.now();
  });
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    if(run){
      if(e.code==='Escape')exitAttempt();
      if(e.code==='Space'||(e.code==='Enter'&&e.target===el('flare'))){
        e.preventDefault();
        if(!e.repeat)pull(e.code);
      }
      if(e.code==='KeyR' && !e.repeat) begin();
    }else if(e.code==='Space' && !e.target.closest('button')){
      e.preventDefault();if(!e.repeat) play();
    }else if(e.code==='KeyR' && !e.repeat) startAttempt();
    else if(e.target!==el('seek') && ['ArrowLeft','ArrowRight'].includes(e.code)){
      e.preventDefault();seek(time+(e.code==='ArrowLeft'?-.1:.1));
    }
  });
  el('loading').hidden=true;
}
main().catch(e=>{console.error(e);show('loading','Could not start the replay. Open the preview in a WebGL 2 browser.');});
