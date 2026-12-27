// Versioned gameplay airport geometry. Runway endpoints/elevations: FAA NASR
// facts effective 2026-09-03, reproduced by airnav.com/airport/{icao}.
// Taxi corridors follow the FAA 2609 airport diagrams, simplified for gameplay.
// Stand positions/widths are authored approximations, NOT surveyed navigation.
// Coordinates are WGS84; heights/lengths are true metres. No external assets.
import { airlinerRows } from './finish/aircraft/airliners.js';
export const AIRPORT_OPERATIONS_VERSION = 1;
const end = (lat, lon, feet) => ({ lat, lon, elevation: feet * .3048 });
export const OPERATIONS_AIRPORTS = [
  { id: 'KOSU', name: 'Ohio State University', runway: '09R', reciprocal: '27L', width: 30.48,
    a: end(40 + 4.628820/60, -(83 + 4.896158/60), 901.3), b: end(40 + 4.670905/60, -(83 + 3.824775/60), 889.6),
    fleet: ['prop', 'warbird-prop'], taxiSide: 1, taxiOffset: 105, standAlong: 530 },
  { id: 'KCMH', name: 'John Glenn Columbus', runway: '10R', reciprocal: '28L', width: 45.72,
    a: end(39 + 59.619088/60, -(82 + 54.550703/60), 804.9), b: end(39 + 59.496837/60, -(82 + 52.390905/60), 815),
    taxiSide: 1, taxiOffset: 150, standAlong: 1250, exitAlong: 1525 },
  // Use the apron-facing runway: 05R has no southeast parallel taxiway.
  // Displaced landing thresholds are distinct from usable takeoff pavement.
  { id: 'KLCK', name: 'Rickenbacker International', runway: '05L', reciprocal: '23R', width: 45.72,
    a: end(39 + 48.201255/60, -(82 + 56.642443/60), 735.5), b: end(39 + 49.579945/60, -(82 + 54.835283/60), 737.3),
    thresholdA: 898*.3048, thresholdB: 989*.3048,
    taxiSide: -1, taxiOffset: 300, standAlong: 1400, exitAlong: 2200 },
];
export const AUTHORED_AIRPORT_IDS = new Set(OPERATIONS_AIRPORTS.map(a=>a.id));
const listeners=new Set();
let notificationPending=false;
export const subscribeAirports=fn=>{listeners.add(fn);return()=>listeners.delete(fn);};
function notifyAirports(){if(notificationPending)return;notificationPending=true;queueMicrotask(()=>{notificationPending=false;for(const fn of listeners)fn();});}
const REGISTERED = new Map(OPERATIONS_AIRPORTS.map(a=>[a.id,a]));
const GRID = new Map();
const GRID_M = 50000;
let registryRevision=0;
export const airportRegistryRevision=()=>registryRevision;
const candidateCache=new Map();
const gridKey = (x,z) => `${Math.floor(x/GRID_M)},${Math.floor(z/GRID_M)}`;
export const airportById = id => REGISTERED.get(id);
export const airportExitAlong = a => Math.min(FRAMES.get(a.id).length-100,a.exitAlong ?? a.standAlong+450);
/**
 * What each player aircraft needs from a catalog runway: usable length in
 * metres (displaced thresholds excluded) and width in metres. Authored Ohio
 * airports use their own fleet lists instead; the glider never starts on a
 * runway. lib/fly/ops-labels.mjs catalogEligible() applies the same table to
 * runway index rows.
 */
export const RUNWAY_MINIMA = Object.freeze({
  prop: Object.freeze({ length: 350, width: 12 }),
  'warbird-prop': Object.freeze({ length: 650, width: 12 }),
  'warbird-jet': Object.freeze({ length: 1000, width: 12 }),
  fighter: Object.freeze({ length: 1100, width: 12 }),
  military: Object.freeze({ length: 1500, width: 30 }),
  bizjet: Object.freeze({ length: 1200, width: 12 }),
  airliner: Object.freeze({ length: 2000, width: 30 }),
  cargo: Object.freeze({ length: 2400, width: 30 }),
  bane: Object.freeze({ length: 2400, width: 45 }),
  shrike: Object.freeze({ length: 1500, width: 30 }),
  ...airlinerRows((r) => Object.freeze({ length: r.t < 20 ? 1300 : r.t < 100 ? 1700 : r.t < 240 ? 2200 : 2600, width: r.t < 20 ? 15 : 30 })),
  'flying-wing': Object.freeze({ length: 2200, width: 30 }),
  f35: Object.freeze({ length: 1500, width: 30 }),
  c17: Object.freeze({ length: 1800, width: 45 }),
  concorde: Object.freeze({ length: 2600, width: 45 }),
});
export const airportEligible = (airport, aircraft) => {
  if(!airport || aircraft === 'glider' || (airport.fleet && !airport.fleet.includes(aircraft)))return false;
  if(airport.authored!==false)return true;
  const minimum=Object.hasOwn(RUNWAY_MINIMA,aircraft)?RUNWAY_MINIMA[aircraft]:null;
  return minimum!=null && airportFrame(airport).length-(airport.thresholdA||0)-(airport.thresholdB||0)>=minimum.length && airport.width>=minimum.width;
};
const R = 6378137, rad = Math.PI/180;
export function projectAirportPoint(lon, lat) {
  return { x: R * lon * rad, z: -R * Math.log(Math.tan(Math.PI/4 + lat*rad/2)) };
}
export function airportFrame(a) {
  const p = projectAirportPoint(a.a.lon,a.a.lat), q = projectAirportPoint(a.b.lon,a.b.lat);
  const k = 1/Math.cos(a.a.lat*rad), length = Math.hypot(q.x-p.x,q.z-p.z)/k;
  const ux=(q.x-p.x)/(length*k), uz=(q.z-p.z)/(length*k);
  return { ...p, k, length, ux, uz, heading: Math.atan2(ux,-uz) };
}
const FRAMES = new Map(OPERATIONS_AIRPORTS.map(a=>[a.id,airportFrame(a)]));
export const airportTaxiExits = a => [65,airportExitAlong(a),FRAMES.get(a.id).length-65];
const PAVEMENTS=new Map(OPERATIONS_AIRPORTS.map(a=>{
  const length=FRAMES.get(a.id).length,offset=a.taxiSide*a.taxiOffset,half=a.id==='KOSU'?10:24;
  const rect=(kind,s0,s1,c0,c1)=>Object.freeze({kind,s0,s1,c0,c1});
  return [a.id,Object.freeze([
    rect('runway',0,length,-a.width/2,a.width/2),
    rect('taxiway',40,length-40,offset-half,offset+half),
    ...airportTaxiExits(a).map(s=>rect('taxiway',s-half,s+half,Math.min(a.taxiSide*a.width/2,offset),Math.max(a.taxiSide*a.width/2,offset))),
    rect('apron',a.standAlong-90,a.standAlong+90,offset+a.taxiSide*45-90,offset+a.taxiSide*45+90),
  ])];
}));
/** Render, wheel contact, terrain flattening and exclusions share these bounds. */
export const airportPavements = a => PAVEMENTS.get(a.id);
export function registerAirport(a){
  if(!a||typeof a.id!=='string'||!a.a||!a.b)throw Error('Invalid airport record');
  if(REGISTERED.has(a.id))return REGISTERED.get(a.id);
  if(!/^[\w-]+:\d{1,2}[LRC]?-\d{1,2}[LRC]?$/.test(a.id)||typeof a.name!=='string'||a.name.length>160||!Number.isFinite(a.width)||a.width<4||a.width>500||![a.a.lat,a.a.lon,a.a.elevation,a.b.lat,a.b.lon,a.b.elevation].every(Number.isFinite)||[a.a,a.b].some(p=>Math.abs(p.lat)>85||Math.abs(p.lon)>180||p.elevation< -500||p.elevation>6000))throw Error('Invalid airport geometry');
  const f=airportFrame(a);
  if(f.length<150||f.length>10000)throw Error('Invalid runway length');
  const threshold=n=>Number.isFinite(n)?Math.max(0,Math.min(f.length*.8,n)):0;
  // Endpoint elevations are the immutable surface profile. DEM refinements
  // never move the runway under an approaching aircraft or its wheels.
  a=Object.freeze({id:a.id,name:a.name,ident:a.id.split(':')[0],runway:a.id.split(':')[1].split('-')[0],reciprocal:a.id.split('-').at(-1),width:a.width,a:Object.freeze({...a.a}),b:Object.freeze({...a.b}),thresholdA:threshold(a.thresholdA),thresholdB:threshold(a.thresholdB),lighted:!!a.lighted,authored:false,taxiSide:1,taxiOffset:0,standAlong:65});
  REGISTERED.set(a.id,a);OPERATIONS_AIRPORTS.push(a);FRAMES.set(a.id,f);
  PAVEMENTS.set(a.id,[Object.freeze({kind:'runway',s0:0,s1:f.length,c0:-a.width/2,c1:a.width/2})]);
  const end=projectAirportPoint(a.b.lon,a.b.lat),key=gridKey((f.x+end.x)/2,(f.z+end.z)/2);
  if(!GRID.has(key))GRID.set(key,[]);GRID.get(key).push(a);
  registryRevision++;candidateCache.clear();notifyAirports();
  return a;
}
export function nearbyOperationsAirports(x,z,radius=20000){
  if(![x,z,radius].every(Number.isFinite)||radius<0)return [];
  // The query is in ground metres; the grid is in Mercator metres. Coarse
  // terrain tiles can cover most of Earth. Walking every empty grid cell for
  // those queries stalls the main thread, so bound work by the loaded catalog.
  const k=Math.cosh(Math.min(Math.abs(z)/R,Math.PI));
  const pad=Math.ceil((radius+12000)*k/GRID_M),gx=Math.floor(x/GRID_M),gz=Math.floor(z/GRID_M);
  const key=`${gx},${gz},${pad}`;
  let candidates=candidateCache.get(key);
  if(!candidates){
    if((pad*2+1)**2>Math.max(64,GRID.size*4))candidates=[...REGISTERED.values()];
    else{candidates=OPERATIONS_AIRPORTS.filter(a=>AUTHORED_AIRPORT_IDS.has(a.id));for(let dx=-pad;dx<=pad;dx++)for(let dz=-pad;dz<=pad;dz++)candidates.push(...GRID.get(`${gx+dx},${gz+dz}`)||[]);}
    if(candidateCache.size>32)candidateCache.clear();candidateCache.set(key,candidates);
  }
  return candidates.filter(a=>{const p=airportLocal(a,x,z);return Math.hypot(p.cross,Math.max(0,-p.along,p.along-FRAMES.get(a.id).length))<=radius;});
}
export function airportPoint(a, along, cross=0, out={}) {
  const f=FRAMES.get(a.id);
  out.x=f.x+(f.ux*along-f.uz*cross)*f.k;
  out.z=f.z+(f.uz*along+f.ux*cross)*f.k;
  out.y=a.a.elevation+(a.b.elevation-a.a.elevation)*Math.max(0,Math.min(1,along/f.length));
  return out;
}
export function airportLocal(a,x,z) {
  const f=FRAMES.get(a.id), dx=(x-f.x)/f.k,dz=(z-f.z)/f.k;
  return { along:dx*f.ux+dz*f.uz,cross:-dx*f.uz+dz*f.ux };
}
export function taxiRoute(a, arrival=false, reverse=false, exitAlong=airportExitAlong(a)) {
  if(a.authored===false){const s=reverse?FRAMES.get(a.id).length-65:65;return [[s,0],[s,0],[s,0],[s,0],[reverse?s-125:s+125,0]];}
  const side=a.taxiSide, offset=a.taxiOffset*side;
  const start=reverse?FRAMES.get(a.id).length-65:65;
  const route=[[a.standAlong,offset+side*75],[a.standAlong,offset],[start,offset],[start,0],[reverse?start-125:190,0]];
  return arrival ? [[exitAlong,0],
    [exitAlong,offset],...route.slice(0,2).reverse()] : route;
}
export function airportSurface(a,x,z,margin=0) {
  const l=airportLocal(a,x,z);
  const surface=airportPavements(a).find(r=>l.along>=r.s0-margin&&l.along<=r.s1+margin&&l.cross>=r.c0-margin&&l.cross<=r.c1+margin);
  return surface ? { ...l, kind:surface.kind, airport:a, height:airportPoint(a,l.along).y } : null;
}
// Terrain support asks this for hundreds of streamed vertices per frame.
// Reject outside a conservative world-space pavement bound before allocating
// local coordinates or walking every taxi rectangle. Discovery must not turn
// a far-away runway into extra work for every ground sample.
const SURFACE_BOUNDS=new WeakMap();
const SURFACE_CELL=4096, SURFACE_INDEX_MARGIN=160;
const NO_SURFACES=Object.freeze([]);
let surfaceIndexRevision=-1;
const surfaceIndex=new Map();
const surfaceCellKey=(x,z)=>x+8192+(z+8192)*16384;
function pavementBounds(a){
  let bounds=SURFACE_BOUNDS.get(a);if(bounds)return bounds;
  const frame=FRAMES.get(a.id);
  bounds={minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity,padding:frame.k*(Math.abs(frame.ux)+Math.abs(frame.uz))};
  for(const r of airportPavements(a))for(const s of [r.s0,r.s1])for(const c of [r.c0,r.c1]){
    const p=airportPoint(a,s,c);bounds.minX=Math.min(bounds.minX,p.x);bounds.maxX=Math.max(bounds.maxX,p.x);bounds.minZ=Math.min(bounds.minZ,p.z);bounds.maxZ=Math.max(bounds.maxZ,p.z);
  }
  SURFACE_BOUNDS.set(a,bounds);return bounds;
}
/** Broad phase for a whole DEM mesh in absolute Mercator coordinates. */
export function terrainAirportsInBounds(box) {
  return OPERATIONS_AIRPORTS.filter(airport => {
    const b = pavementBounds(airport);
    const pad = SURFACE_INDEX_MARGIN * b.padding + .001;
    return box.min.x <= b.maxX + pad && box.max.x >= b.minX - pad &&
      box.min.z <= b.maxZ + pad && box.max.z >= b.minZ - pad;
  });
}
export function indexedSurfaces(x,z,margin){
  // A sparse conservative broad phase keeps distant discovered runways out of
  // every DEM/actor ground sample. Exact pavement tests still own the answer,
  // including overlap priority and arbitrary callers with a larger margin.
  if(!(margin<=SURFACE_INDEX_MARGIN))return OPERATIONS_AIRPORTS;
  if(surfaceIndexRevision!==registryRevision){
    surfaceIndex.clear();
    for(const a of OPERATIONS_AIRPORTS){
      const b=pavementBounds(a),pad=SURFACE_INDEX_MARGIN*b.padding+1e-6;
      for(let cx=Math.floor((b.minX-pad)/SURFACE_CELL);cx<=Math.floor((b.maxX+pad)/SURFACE_CELL);cx++)
        for(let cz=Math.floor((b.minZ-pad)/SURFACE_CELL);cz<=Math.floor((b.maxZ+pad)/SURFACE_CELL);cz++){
          const key=surfaceCellKey(cx,cz),list=surfaceIndex.get(key);
          if(list)list.push(a);else surfaceIndex.set(key,[a]);
        }
    }
    surfaceIndexRevision=registryRevision;
  }
  return surfaceIndex.get(surfaceCellKey(Math.floor(x/SURFACE_CELL),Math.floor(z/SURFACE_CELL)))||NO_SURFACES;
}
export function findAirportSurface(x,z,margin=0) {
  for(const a of indexedSurfaces(x,z,margin)){
    const b=pavementBounds(a),pad=Math.max(0,margin)*b.padding+1e-6;
    if(x<b.minX-pad||x>b.maxX+pad||z<b.minZ-pad||z>b.maxZ+pad)continue;
    const s=airportSurface(a,x,z,margin);if(s)return s;
  }
  return null;
}
export function nearestOperationsAirport(x,z) {
  const near=nearbyOperationsAirports(x,z,20000);
  return (near.length?near:OPERATIONS_AIRPORTS.filter(a=>AUTHORED_AIRPORT_IDS.has(a.id))).reduce((best,a)=>{
    const p=airportLocal(a,x,z), distance=Math.hypot(p.cross,Math.max(0,-p.along,p.along-FRAMES.get(a.id).length));
    return !best||distance<best.distance?{airport:a,distance}:best;
  },null);
}

// Retire only unprotected discovered geometry. Authored Ohio airports persist.
export function retainDiscoveredAirports(ids){
  const keep=new Set(ids),removed=new Set();
  for(let i=OPERATIONS_AIRPORTS.length-1;i>=0;i--){const a=OPERATIONS_AIRPORTS[i];if(!AUTHORED_AIRPORT_IDS.has(a.id)&&!keep.has(a.id)){OPERATIONS_AIRPORTS.splice(i,1);REGISTERED.delete(a.id);FRAMES.delete(a.id);PAVEMENTS.delete(a.id);removed.add(a.id);}}
  if(!removed.size)return;
  for(const [key,rows]of GRID){const next=rows.filter(a=>!removed.has(a.id));if(next.length)GRID.set(key,next);else GRID.delete(key);}
  registryRevision++;candidateCache.clear();notifyAirports();
}
