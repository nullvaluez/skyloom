// COCKPIT_CRAFT benchmark deck: Mustang (aircraft id 'warbird-prop').
// Fitted over vintage(k,true) in light-cockpits.js through the same cockpit
// kit: parts join existing finish batches (no new material, draw or pivot).
// Station numbers mirror that builder; the gate checks the instrument layout.
export const MUSTANG_DECK = Object.freeze({ w:.475, rim:-.39, panelZ:-.90, frame:'#6b7051',
  bow:{ h:.78, z:-.70, rake:.17 }, stick:[0,-.817,-.55,.345], quadrant:[-.345,-.455,-.366] });

const signs=[-1,1];
const ring=(x,y,z,r,n=24)=>Array.from({length:n+1},(_,i)=>[x+Math.cos(i*2*Math.PI/n)*r,y+Math.sin(i*2*Math.PI/n)*r,z]);

export const MUSTANG_INSTRUMENTS = Object.freeze([
  // six-pack plate (gauge plane z+.023)
  ...[0,1,2,3,4,5].map(i=>[-.101+(i%3-1)*.108,-.345-Math.floor(i/3)*.108,.091,.023]),
  // engine cluster (gauge plane z+.007)
  [.135,-.342,.090,.007],[.249,-.355,.092,.007],[.141,-.458,.076,.007],[.251,-.461,.076,.007],[.355,-.459,.056,.007],
]);

export function fitMustangDeck(k) {
  const {w,rim,panelZ:z,frame,bow}=MUSTANG_DECK;
  // Canopy frame: sill rails tie the windscreen bow to the aft bow, with a
  // bright rolled edge and riveted doubler plates at each frame station.
  for(const s of signs) {
    const rail=(dx,dy)=>[[s*(w*.98+dx),rim+.035+dy,bow.z-.02],[s*(w*1.01+dx),rim+.04+dy,-.2],[s*(w*1.02+dx),rim+.05+dy,.2],[s*(w*.99+dx),rim+.06+dy,.5]];
    k.tube('paint',frame,rail(0,0),.013,16,6);
    k.tube('alloy','#a1a196',rail(-.011,.009),.0026,16,4);
    for(const pz of [-.52,-.06,.38]) {
      k.box('paint','#62674a',[s*(w*1.0),rim+.012,pz],[.018,.05,.06],[0,0,0],.004);
      for(const t of signs) k.rod('alloy','#9a9a8a',[s*(w*.99),rim+.012+t*.016,pz],[s*(w*.99-.004),rim+.012+t*.016,pz],.0035,8);
    }
    // Painted fuselage frames down the tub wall; the stringer shadow sits behind.
    for(const pz of [-.38,-.06,.26]) {
      k.tube('paint','#5f6447',[[s*w*1.0,rim-.01,pz],[s*w*.98,rim-.16,pz],[s*w*.92,rim-.33,pz]],.011,10,6);
      k.shade([s*w*.95,rim-.16,pz+.03],.09,.30);
    }
    // Hand-contact wear: the sill where the pilot's forearm rests and the
    // canopy rail grab point are worn through to bare aluminium.
    k.wear([s*w,rim+.03,-.18],.13,'#9c9d92',.9);
    k.wear([s*w*.98,rim+.04,bow.z+.02],.07,'#a4a497',.7);
  }
  // Windscreen base frame across the nose decking.
  k.rod('paint',frame,[-w*.9,-.335,-1.10],[w*.9,-.335,-1.10],.012,10);
  // Individually recessed analog instruments: a raised bezel lip around each
  // face so the dial sits back from it, four screws and a contact shadow.
  for(const [x,y,d,dz] of MUSTANG_INSTRUMENTS) {
    const pz=z+dz;
    k.tube('rubber','#151816',ring(x,y,pz+.012,d*.505),.0055,24,5);
    k.tube('alloy','#77786c',ring(x,y,pz+.016,d*.515),.0018,24,4);
    k.shade([x,y,pz+.006],d*.62,.36);
  }
  // Control column: torque tube housing, mount yoke and leather boot.
  const [sx,sy,sz,height]=MUSTANG_DECK.stick;
  k.rod('paint','#4e5340',[sx-.13,sy-.045,sz],[sx+.13,sy-.045,sz],.024,14);
  for(const s of signs) k.box('alloy','#7c7f72',[sx+s*.06,sy-.03,sz],[.014,.05,.06],[0,0,0],.004);
  for(let j=0;j<4;j++) k.rod('leather',j%2?'#4d3c2c':'#3e3125',[sx,sy+.006+j*.012,sz],[sx,sy+.016+j*.012,sz],.042-.006*j,16);
  k.shade([sx,sy-.04,sz],.18,.40);
  // Hand-contact wear on the grip and throttle knob (inside their pivots).
  k.wearControl('stick',[0,height*.88,.02],.06,'#7d7262',1);
  k.wearControl('throttle',[0,.10,-.034],.04,'#6a6b62',1);
  const [qx,qy,qz]=MUSTANG_DECK.quadrant;
  k.shade([qx,qy-.06,qz],.16,.34);
  // Panel underside and the footwell beneath it.
  k.shade([0,-.60,z+.05],.36,.22);
  k.shade([0,-.86,-.55],.40,.30);
}
