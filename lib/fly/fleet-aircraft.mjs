import {SPECIAL_AIRCRAFT} from './special-aircraft.mjs';
import { AIRLINER_IDS, AIRLINERS } from './finish/aircraft/airliners.js';
import facts from './finish/aircraft/facts.js';
// Presentation only. Metres, +Y up, nose -Z. Physics stays in HANGAR/operations.
const rows = [
  ['military','talon',17,13.6,'twin-jet','#647781','#293c47','#bdc5c9'],
  ['warbird-jet','dart',12,9.6,'delta','#91a0a8','#344857','#ac5142'],
  ['warbird-prop','mustang',10,11.5,'warbird','#bdc6c3','#304f4a','#e2b660'],
  ['prop','skylark',9,11.8,'high-wing','#e4dfcd','#274c60','#d87748'],
  ['glider','whisper',8,19.2,'sailplane','#e9e6db','#376370','#d19055'],
  ['bizjet','meridian',20,21,'business','#dcded6','#264a57','#b18151'],
  ['airliner','stratoliner',57,59,'widebody','#dbded9','#2a4857','#c88348'],
  ['cargo','leviathan',70,65,'freighter','#9dadae','#294550','#d1a062'],
];
export const FLEET_PRESENTATION = Object.fromEntries(rows.map(([id,slug,length,span,type,hull,trim,accent])=>[id,{
  id,slug,length,span,type,colors:{hull,trim,accent},url:`/models/player-${slug}-hero-v3.glb`,mobileUrl:`/models/player-${slug}-mobile-v3.glb`,
  thumbnail:`/models/player-${slug}-v3.svg`,yawFixRad:0,forceVertexColors:false,canopyMaterial:'glass',
  parts:{ailerons:['aileron-left','aileron-right'],elevators:['elevator-left','elevator-right'],rudder:type==='twin-jet'?['rudder-left','rudder-right']:'rudder',propeller:['high-wing','warbird'].includes(type)?'propeller':null},
  liverySlots:['hull','trim','accent'],engines:type==='twin-jet'?[[-1.02,-.17,7.48],[1.02,-.17,7.48]]:type==='delta'?[[0,0,5.16]]:type==='business'?[-1,1].map(side=>[side*.13*length,.026*length,.3925*length]):['widebody','freighter'].includes(type)?[-1,1].flatMap(side=>(type==='freighter'?[.16,.29]:[.19]).map(x=>[side*x*length,-.087*length,(-.035+x*.45)*length])):[],
  author:'Skyloom',license:'MIT',revision:3,
}]));

// Umbra: an original stealth flying wing with its own builder
// (scripts/build-flying-wing.mjs); `custom` keeps build-adventure-fleet.mjs
// from regenerating it. No tail, no propeller: four swept elevons fly both axes.
// Engines are the two flat exhaust slots ahead of the trailing edge.
FLEET_PRESENTATION['flying-wing'] = {
  id:'flying-wing',slug:'umbra',length:18,span:44,type:'flying-wing',colors:{hull:'#3a4148',trim:'#242e37',accent:'#8997a3'},
  url:'/models/player-umbra-hero-v3.glb',mobileUrl:'/models/player-umbra-mobile-v3.glb',thumbnail:'/models/player-umbra-v3.svg',
  yawFixRad:0,forceVertexColors:false,canopyMaterial:'glass',
  parts:{ailerons:['aileron-left','aileron-right'],elevators:['elevator-left','elevator-right'],rudder:null,propeller:null},
  liverySlots:['hull','trim','accent'],engines:[[-5.1,.1,4.22],[5.1,.1,4.22]],
  // No fin to hang a tail strobe on: the white strobe sits on the skin just
  // ahead of the centre trailing edge, the landing lamps under the beak
  // (both probed off the hero GLB's surface, GLB-local metres).
  lights:{tail:[0,-.32,8.25],landing:[[-.8,-.93,-7.2],[.8,-.93,-7.2]]},
  author:'Skyloom',license:'MIT',revision:3,custom:true,
};

// The airliners exist only as new models (finish/aircraft): where those are not drawn, nobody is offered them (player-aircraft.js).
for (const id of AIRLINER_IDS) {
  const { paints: [[, , , hull, trim, accent]] } = AIRLINERS[id], { lengthM: length, spanM: span, engines } = facts[id];
  FLEET_PRESENTATION[id] = { ...FLEET_PRESENTATION.airliner, id, slug: id, length, span, colors: { hull, trim, accent }, engines: engines.map((e) => e.pos), thumbnail: `/boarding/${id}.webp`, newOnly: true }; // no older model of its own: `url` is the Stratoliner's and is never drawn
}

// The 2060 studies ship their own lightweight GLBs and boarding renders. hinges: the axes of the swept surfaces, from
// public/finish/aircraft/<id>/<id>.json: about its own x such a surface climbs out of the wing. lights: from finish/aircraft/facts.js.
for (const [id, length, span, type, colors, engines, parts, lights] of [
  ['bane', 26, 51.6, 'flying-wing', ['#384757','#19222d','#d58b43'], [[-4.23,.87,5.76],[4.23,.87,5.76]],
    { ailerons: ['elevon-1-left','elevon-1-right'], elevators: ['elevon-0-left','elevon-0-right'],
      hinges: { 'elevon-1-left': [.878,-.018,.477], 'elevon-1-right': [.878,.018,-.477], 'elevon-0-left': [.928,-.019,-.373], 'elevon-0-right': [.928,.019,.373] } },
    { tail: [0,.035,12.87], landing: [[-1.2,-.57,-9],[1.2,-.57,-9]] }],
  ['shrike', 20.8, 15.2, 'twin-jet', ['#a9bdc7','#455969','#df9845'], [[-1.51,-.084,9.34],[1.51,-.084,9.34]],
    { ailerons: ['aileron-left','aileron-right'], elevators: ['stab-left','stab-right'], rudder: ['rudder-left','rudder-right'],
      hinges: { 'aileron-left': [.985,.029,-.168], 'aileron-right': [.985,-.029,.168] } },
    { tail: [0,.12,10.414], landing: [[-1.59,-1.05,-2.77],[1.59,-1.05,-2.77]] }],
]) {
  const [hull, trim, accent] = colors;
  FLEET_PRESENTATION[id] = {
    id, slug: id, length, span, type, colors: { hull, trim, accent }, engines, parts, lights, yawFixRad: 0,
    url: `/models/player-${id}-hero-v5.glb`, mobileUrl: `/models/player-${id}-mobile-v5.glb`,
    thumbnail: `/boarding/${id}.webp`, canopyMaterial: 'glass', liverySlots: ['hull','trim','accent'],
    author: 'Skyloom', license: 'MIT', revision: 5, custom: true,
  };
}

Object.assign(FLEET_PRESENTATION,SPECIAL_AIRCRAFT);

export const VECTOR_PARTS = {ailerons:['vector-aileron-left','vector-aileron-right'],elevators:['vector-elevator-left','vector-elevator-right'],rudder:null,propeller:null};
