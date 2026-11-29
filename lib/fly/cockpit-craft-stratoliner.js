// COCKPIT_CRAFT benchmark deck: Stratoliner (aircraft id 'airliner').
// Fitted over buildTransportCockpit('airliner') through the same cockpit kit,
// so every part joins an existing finish batch: no new material, no new draw,
// no new pivot. The station numbers mirror shapes.airliner in
// transport-cockpits.js; the gate checks they still agree.
export const STRATOLINER_DECK = Object.freeze({ seat:1.28, wall:.59, top:.57, depth:1.17, brow:-.19, rake:.48,
  panel:'#566267', trim:'#858e8e', pad:'#30393e' });

const zero = [0,0,0];
const shift = (p,dx,dy,dz) => [p[0]+dx,p[1]+dy,p[2]+dz];
const along = (a,b,t) => a.map((n,i)=>n+(b[i]-n)*t);
const toward = (p,c,t) => along(p,c,t);

// Same glazing stations as broadShell(): sill and crown per side.
function stations(d) {
  const cx=d.seat/2, half=cx+d.wall, out=[];
  for(const s of [-1,1]) {
    const p=(x,y,z)=>[cx+s*x,y,z];
    out.push({ s,
      base:[p(half+.04,d.brow-.14,.74),p(half,d.brow-.12,-.16),p(half-.04,d.brow-.068,-d.depth*.70),
        p(half-.16,d.brow-.005,-d.depth),p(0,d.brow+.024,-d.depth-.10)],
      crown:[p(half-.07,d.top+.06,.74),p(half-.095,d.top+.06,-.14),p(half-.14,d.top+.026,-d.depth*.45),
        p(half-.29,d.top-.004,-d.depth+d.rake),p(0,d.top+.06,-d.depth+d.rake-.16)] });
  }
  return out;
}

export function fitStratolinerDeck(k) {
  const d=STRATOLINER_DECK, cx=d.seat/2, half=cx+d.wall, z=-d.depth+.153;
  // Glare shield: a closed profile. The soffit returns from the crash pad to
  // the panel face, so the hood reads as one moulding with a lit trim edge.
  const span=Array.from({length:25},(_,i)=>cx+(i/12-1)*(half-.05));
  const soffit=(dy,dz)=>span.map(x=>[x,d.brow+dy,-d.depth+dz]);
  k.skin('paint','#3a4244',[soffit(-.004,.182),soffit(-.020,.166),soffit(-.031,.152)]);
  k.tube('alloy','#8d918b',soffit(-.021,.168),.0022,30,6);
  k.tube('rubber','#1c2122',soffit(-.031,.153),.0042,30,6);
  for(const x of [cx-half*.62,cx,cx+half*.62]) k.shade([x,d.brow-.06,z],.42,.30);
  // Windscreen posts and seals: every pane gets its own inset rubber seal and
  // a painted foot fairing where the post meets the sill.
  for(const {s,base,crown} of stations(d)) {
    for(let i=1;i<base.length;i++) {
      const c=along(along(base[i-1],base[i],.5),along(crown[i-1],crown[i],.5),.5);
      const loop=[base[i-1],base[i],crown[i],crown[i-1],base[i-1]].map(p=>toward(p,c,.035));
      k.tube('rubber','#171c1d',loop,.0055,28,6);
    }
    for(const i of [1,2,3]) {
      k.box('paint',d.trim,shift(base[i],-s*.012,-.022,0),[.11,.03,.07],[0,s*.2,0],.012);
      k.shade(base[i],.16,.32);
    }
    // Sill lip shadow where the side glazing meets the armrest liner.
    k.shade(shift(base[1],-s*.06,-.08,0),.30,.24);
  }
  // Recessed display assemblies: a stepped shadow box around each screen,
  // its own alloy edge and a contact shadow on the fascia around it.
  const y=d.brow-.204;
  for(const [x,w,h] of [[-.092,.252,.231],[.206,.252,.231],[cx,.254,.231],[d.seat-.206,.252,.231],[d.seat+.092,.252,.231]]) {
    for(const t of [-1,1]) {
      k.box('rubber','#151b1d',[x,y+t*(h/2+.022),z+.021],[w+.058,.012,.026],zero,.003);
      k.box('rubber','#151b1d',[x+t*(w/2+.023),y,z+.021],[.012,h+.032,.026],zero,.003);
      k.box('alloy','#6f7673',[x,y+t*(h/2+.029),z+.035],[w+.07,.0035,.004],zero,0);
    }
    k.shade([x,y,z+.02],w*.78,.22);
  }
  // Yoke columns: floor boot, collar and mount, connected to the floor pan.
  for(const x of [0,d.seat]) {
    for(let j=0;j<5;j++) k.rod('rubber',j%2?'#2b3031':'#1d2223',[x,-.905+j*.017,-.57],[x,-.890+j*.017,-.57],.061-.004*j,20);
    k.rod('alloy','#7a817d',[x,-.755,-.57],[x,-.73,-.57],.043,20);
    k.box('paint','#3d4443',[x,-.93,-.57],[.19,.03,.21],zero,.01);
    for(const t of [-1,1]) for(const u of [-1,1]) k.rod('alloy','#8a8f89',[x+t*.08,-.915,-.57+u*.09],[x+t*.08,-.911,-.57+u*.09],.006,8);
    k.shade([x,-.93,-.57],.26,.38);
  }
  // Pedestal as a connected structure: side cheeks carry it into the panel,
  // a capped fillet runs its top edge and a kick plate closes the foot.
  for(const s of [-1,1]) {
    const x=cx+s*.168;
    // Kept below the engine display and its key row (y -.536).
    k.skin('paint',d.panel,[[[x,-.525,-.86],[x,-.895,-.86]],[[x,-.565,-1.02],[x,-.895,-1.02]]]);
    k.tube('alloy','#8a8e88',[[x,-.525,-.86],[x,-.545,-.95],[x,-.565,-1.02]],.004,10,6);
    k.shade([x,-.89,-.9],.24,.34);
  }
  k.box('rubber','#22282a',[cx,-.955,-.26],[.35,.05,1.2],zero,.008);
  k.shade([cx,-.89,-.26],.36,.30);
  // Seats sit on rails; the cushions shadow the floor and the side liner.
  for(const x of [0,d.seat]) k.shade([x,-.95,.13],.42,.36);
}
