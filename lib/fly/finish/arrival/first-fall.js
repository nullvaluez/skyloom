import { FINISH_ARRIVAL } from '../../fly-constants.js';
import { DESTINATIONS } from '../../destinations.js';
import { AIRLINER_IDS } from '../aircraft/airliners.js';
import { firstPicture } from './first-earth.js';
import { workerText } from './worker-text.js';

/**
 * The fall begins with the HTML (app/layout.js): FIRST_EARTH stands in it as a picture, FIRST_FALL starts the worker that draws it from
 * then on, long before the game's own files have come. first-paint.js has decided whether this browser may, and where it goes to.
 * The page speaks to it through client.js; window.__flyFall is the only thing the two share.
 */
const CSS = '#sk-first,#sk-fall{position:fixed;inset:0;z-index:50;pointer-events:none;display:none;overflow:hidden}#sk-first{background:#000;z-index:49}[data-fall] #sk-first,[data-fall] #sk-fall{display:block}#sk-fall canvas{position:absolute;inset:0;width:100%;height:100%;opacity:0}#sk-first img{position:absolute;top:0;left:50%;height:100%;width:auto;max-width:none;aspect-ratio:16/3;margin-left:calc(-100vh*8/3);animation:sk-breathe 7s ease-in-out infinite alternate}[data-fall=alive] #sk-fall canvas{opacity:1;transition:opacity .3s}[data-fall=alive] #sk-first{visibility:hidden;transition:visibility 0s .35s}[data-fall=gone] #sk-first,[data-fall=gone] #sk-fall{opacity:0;transition:opacity .7s}[data-fall] .launch-screen{background:none!important;z-index:51}[data-fall] .launch-screen::after{display:none}@keyframes sk-breathe{from{opacity:.82}to{opacity:1}}@media (prefers-reduced-motion:reduce){#sk-first img{animation:none}}';
export const FIRST_EARTH = `<style>${CSS}</style>${firstPicture()}`;

const HEADINGS = Object.fromEntries(DESTINATIONS.map((d) => [d.id, d.title?.faceDeg ?? d.headingDeg ?? 0]));
const SLUGS = { fighter: 'vector', f35: 'f35', 'warbird-prop': 'mustang', cargo: 'leviathan', military: 'talon', airliner: 'stratoliner', concorde: 'concorde', c17: 'c17', prop: 'skylark', 'warbird-jet': 'dart', bizjet: 'meridian', 'flying-wing': 'umbra', glider: 'whisper', bane: 'bane', shrike: 'shrike', ...Object.fromEntries(AIRLINER_IDS.map((id) => [id, id])) };

export const FIRST_FALL = !FINISH_ARRIVAL.enabled ? '' : `try{(function(){var w=window,h=document.documentElement,el=document.createElement('div'),P=w.__flyFirstPlace;if(!P||!h.hasAttribute('data-fall'))return;
el.id='sk-fall';el.setAttribute('aria-hidden','true');h.appendChild(el); /* beside the body, where React never looks */
var H=${JSON.stringify(HEADINGS)},S=${JSON.stringify(SLUGS)},saved=null,ship=null;try{saved=localStorage.getItem('fly-reduced-motion');ship=localStorage.getItem('fly-aircraft')}catch(e){}
var still=saved==null?matchMedia('(prefers-reduced-motion:reduce)').matches:saved==='1',wait=[],f=w.__flyFall={place:P,still:still,began:performance.now(),worker:null,alive:0,white:0,over:false,post:function(m,t){if(f.worker)f.worker.postMessage(m,t||[]);else wait.push(m)},hear:function(d){if(d.alive){f.alive=d.alive;h.setAttribute('data-fall','alive')}if(d.dive){f.dive=d.dive;f.cloud=d.cloud}if(d.white)f.white=d.white;if(d.over){f.over=d.over;f.gaps=d.gaps}if(d.error){f.error=d.error;f.lost=true;h.setAttribute('data-fall','');console.warn('the Earth stands still',d.error)}f.last=d;w.dispatchEvent(new CustomEvent('sk-fall',{detail:d}))}};
if(P.heading==null)P.heading=H[P.id]||0;
if(!w.Worker||!w.OffscreenCanvas||!HTMLCanvasElement.prototype.transferControlToOffscreen){f.lost=true;return}
var c=document.createElement('canvas'),size=function(){var r=Math.min(w.devicePixelRatio||1,2);return[Math.max(2,Math.round(w.innerWidth*r)),Math.max(2,Math.round(w.innerHeight*r))]};el.appendChild(c);
f.url=URL.createObjectURL(new Blob([${JSON.stringify(workerText()).replace(/</g, '\\u003c')}],{type:'text/javascript'}));var begun=false,start=function(){if(begun)return;begun=true;var k=new Worker(f.url),off=c.transferControlToOffscreen();
k.onmessage=function(e){f.hear(e.data)};k.onerror=function(e){f.hear({error:e.message||'worker'})};f.worker=k;
k.postMessage({canvas:off,size:size(),base:location.href,place:P,ms:w.__flySunOverride||Date.now(),craft:S[ship]||'vector',still:still,fps:w.__flyFps},[off]);wait.forEach(function(m){k.postMessage(m)});w.addEventListener('resize',function(){k.postMessage({size:size()})})};
/* It fetches at once; the card it touches only when the first picture is on the glass (a page nobody sees has none), for a new context and its programs keep the graphics process from showing anything. */
var card=function(){if(card.done)return;card.done=true;f.post({card:true})};start();if(document.hidden)card();else{try{new PerformanceObserver(function(l,o){o.disconnect();card()}).observe({type:'paint',buffered:true})}catch(e){requestAnimationFrame(function(){requestAnimationFrame(card)})}setTimeout(card,1500)}})()}catch(e){console.warn(e)}`;
