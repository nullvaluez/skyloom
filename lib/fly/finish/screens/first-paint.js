import { DESTINATIONS } from '../../destinations.js';
import { FINISH_ARRIVAL, FLIGHT_PLAN } from '../../fly-constants.js';
import { STILLS } from '../../stills-manifest.mjs';
import { FRESH_MS } from './own-still-age.js';

/**
 * Runs while the HTML is parsed (app/layout.js), before anything is painted and four megabytes before the title can draw:
 * may this browser show the finish pass's own first words? The same test as lib/fly/finish-line.js, which is not loaded yet.
 * And the title's photograph is on the screen from the first moment: the one this PC has kept of the place where the last
 * flight began, with the aircraft one flies, in about this light and season (pick() in own-still.js, the same rules); else ours of that place, or, on a first visit, of the place the title
 * will open on (title-start.js). The sun is that of sun-model.js. The title then finds the same picture standing there and changes nothing.
 */
const OURS = Object.fromEntries(DESTINATIONS.map((d) => [d.id, [d.lat, d.lon, Object.values(STILLS[d.id] ?? {}).filter((s) => s.avif?.[640]).map((s) => [Math.round(s.sunElDeg * 10) / 10, s.climbs ? 1 : 0, s.avif[640].replace(/-640\.avif$/, ''), Object.keys(s.avif).map(Number)])]]).filter(([, p]) => p[2].length));
const FIRST = Object.keys(OURS).filter((id) => id !== 'columbus-practice'), { minSunElDeg: LOW, fallbackId } = FLIGHT_PLAN.titleSpot;

export const FIRST_PAINT = `try{(function(){if(location.pathname!=='/')return;var q=new URLSearchParams(location.search),h=document.documentElement;
if(/^(low|medium)$/.test(localStorage.getItem('fly-quality-tier'))||matchMedia('(pointer: coarse)').matches||q.getAll('flags').join(',').toUpperCase().split(',').indexOf('-FINISH_SCREENS')>=0)return;
h.setAttribute('data-finish-words','');var w=window,asks=['fly','at','watch','journey','captureTitle'].filter(function(k){return q.has(k)}),
falls=${FINISH_ARRIVAL.enabled}&&!(w.__flyFinishArrivalOverride&&w.__flyFinishArrivalOverride.enabled===false)&&q.getAll('flags').join(',').toUpperCase().split(',').indexOf('-FINISH_ARRIVAL')<0&&asks.indexOf('captureTitle')<0, /* a link to an airport or a journey falls to where the world loads for it: the title's own place */
to=function(p){if(!p||!isFinite(p.lat)||!isFinite(p.lon))return;w.__flyFirstPlace=p;h.setAttribute('data-fall','')};
if((w.__flyTitleBypass||asks.length)&&!falls)return;
var t=w.__flySunOverride||Date.now(),R=Math.PI/180,n=t/864e5-10957.5,g=((357.528+.9856003*n)%360)*R,L=((280.46+.9856474*n)%360+1.915*Math.sin(g)+.02*Math.sin(2*g))*R,E=23.439*R,D=Math.asin(Math.sin(E)*Math.sin(L)),Q=Math.atan2(Math.cos(E)*Math.sin(L),Math.cos(L))/R,F=${JSON.stringify(OURS)},A=w.innerWidth/w.innerHeight,
hour=function(lon){return(((18.697374558+24.06570982441908*n)%24*15+lon-Q+180)%360+360)%360-180},
sun=function(lat,lon){return Math.asin(Math.sin(lat*R)*Math.sin(D)+Math.cos(lat*R)*Math.cos(D)*Math.cos(hour(lon)*R))/R},
l=function(v){return Math.max(-14,Math.min(22,v))},
show=function(src,photo){photo.src=src;w.__flyFirstPhoto=photo;h.style.setProperty('--first','url('+src+')');h.setAttribute('data-first-photo',photo.url?'own':'ours')},
s=null,id=null;
if(q.has('fly')||q.has('at')){var at=(q.get('at')||'').split(',').map(Number),f=F[q.get('fly')];return to(f?{id:q.get('fly'),lat:f[0],lon:f[1]}:{lat:at[0],lon:at.length>1?at[1]:NaN,heading:isFinite(at[3])?at[3]:0})}
if(w.__flyTitleBypass)return;
try{s=JSON.parse(localStorage.getItem('${FLIGHT_PLAN.lastSetupKey}'))}catch(e){}
if(!s||s.v!==1||typeof s.aircraftId!=='string'||(s.flightMode!=='free'&&s.flightMode!=='ops'))s=null;
id=w.__flyTitleSelection||(s&&s.dest&&(s.dest.id||s.dest));
if(!id&&!s){var most=-9;id='${fallbackId}';${JSON.stringify(FIRST)}.forEach(function(p){var e=sun(F[p][0],F[p][1]),k=1-Math.abs(e-30)/50+(e<=18?.5:0);if(e>=${LOW}&&e<=50&&k>most){most=k;id=p}})}
if(falls)return to(F[id]?{id:id,lat:F[id][0],lon:F[id][1]}:s&&s.dest&&isFinite(s.dest.lat)?{id:id,lat:s.dest.lat,lon:s.dest.lon,heading:s.dest.headingDeg||0}:{id:'${fallbackId}',lat:F['${fallbackId}'][0],lon:F['${fallbackId}'][1]});
var ours=function(){var p=F[id];if(!p)return;var e=sun(p[0],p[1]),low=e>-9&&e<15,up=hour(p[1])<0?1:0,some=p[2].some(function(x){return x[1]}),off=function(x){return Math.abs(e-x[0])+(low&&some&&x[1]!==up?7:0)},x=p[2].reduce(function(a,b){return off(a)<=off(b)?a:b}),
W=x[3].slice().sort(function(a,b){return a-b}),wide=W[W.length-1]===3840,need=(wide?Math.max(w.innerWidth,3.56*w.innerHeight):w.innerWidth),r=w.devicePixelRatio||1,i=0;
while(i<W.length-1){var a=W[i]/need,b=W[i+1]/need;if(b<r||(r<=1?r>a:r>=Math.sqrt(a*b)))i++;else break}
var url=x[2]+'-'+W[i]+'.avif',img=new Image();img.fetchPriority='high';img.onload=function(){if(!w.__flyFirstPhoto)show(url,{of:id,still:x[2]})};img.src=url};
var ship=localStorage.getItem('fly-aircraft')||(s&&s.aircraftId)||'fighter',
own=id&&w.caches&&JSON.parse(localStorage.getItem('fly-own-stills-v1')||'[]').map(function(e){return[Math.abs(sun(e.lat,e.lon)-e.el),e]}).filter(function(x){var e=x[1],v=sun(e.lat,e.lon);return e.id===id&&e.ship===ship&&e.aspect>=A*.98&&Math.abs(t-e.at)<${FRESH_MS}&&Math.abs(l(v)-l(e.el))<=5&&(Math.abs(v)>15||!!e.climbs===hour(e.lon)<0)}).sort(function(a,b){return a[0]-b[0]})[0];
if(own)caches.open('skyloom-own-stills-1').then(function(c){return c.match(own[1].url)}).then(function(r){return r&&r.blob()}).then(function(b){if(b)show(URL.createObjectURL(b),{url:own[1].url});else ours()}).catch(ours);else ours()})()}catch(e){}`;
