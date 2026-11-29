// COCKPIT_CRAFT benchmark deck: F-35 (aircraft id 'f35').
// Fitted inside buildF35Interior through its own part helpers, so every part
// joins an existing finish bin (paint/rubber/alloy/suit/belt): no new
// material, draw or pivot. Nothing is placed over the panoramic display
// rectangle or above the coaming crown in the forward view, so the display
// and the sightline over the nose are unchanged.
export const F35_DECK = Object.freeze({
  // fitFlightDeck(): display plane, centred on mount(0,0,0), raked about x.
  rake:-.36, centre:[0,-.58,-.905], surround:[1.19,.518], display:[1,.40],
});

const signs=[-1,1];

/**
 * tools: { block, rod, tube, surface, bow, crown } from buildF35Interior.
 * Returns the contact-shadow marks for the static bins and the wear marks
 * for the stick bin, both in that builder's coordinates.
 */
export function fitF35Deck({ block, rod, tube, surface, bow, crown }) {
  const shade=[], wear=[];
  const {rake,centre}=F35_DECK, sin=Math.sin(rake), cos=Math.cos(rake);
  const mount=(x,y,z)=>[centre[0]+x,centre[1]+y*cos-z*sin,centre[2]+y*sin+z*cos];
  const rotation=[rake,0,0];
  // Canopy bow: an inner formed flange and a second seal bead, both inside the
  // existing spar depth so the bow silhouette against the sky is unchanged.
  const arch=(rx,ry,dz,n=55)=>Array.from({length:n},(_,i)=>bow(-Math.PI/2+i*Math.PI/(n-1),rx,ry,dz));
  surface('paint','#1d2225',[arch(.712,.906,-.030),arch(.716,.910,.010)]);
  tube('rubber','#0f1415',arch(.714,.908,-.031),.0042,58,6);
  for(let i=-6;i<=6;i++) {
    const p=bow(i*.24,.716,.912,-.006);
    rod('alloy','#6c706d',p,[p[0],p[1],p[2]+.003],.0034,8);
  }
  for(const s of signs) shade.push([...bow(s*1.45,.74,.94,0),.16,.30]);
  // Coaming: a dark rubber anti-glare bead along the leading edge and a
  // bright rolled trim beneath, following the crown under the glare line.
  const xs=Array.from({length:41},(_,i)=>.66*(i/20-1));
  const lip=(dz,dy)=>xs.map(x=>[x,crown(x)+dy,-.89+dz-.040*(1-(x/.68)**2)]);
  tube('rubber','#121718',lip(.046,-.030),.0034,44,6);
  tube('alloy','#5b6261',lip(.040,-.052),.0021,44,5);
  for(const x of [-.4,0,.4]) shade.push([x,crown(x)-.08,-.90,.30,.34]);
  // Display surround: a stepped outer gasket frame on the fascia slab edge,
  // outside the 1.0 x 0.40 display and its 1.045 x 0.427 alloy trim.
  const [sw,sh]=F35_DECK.surround;
  for(const t of signs) {
    block('rubber','#101517',mount(0,t*(sh/2+.004),-.006),[sw+.012,.010,.020],rotation,.003);
    block('rubber','#101517',mount(t*(sw/2+.004),0,-.006),[.010,sh+.018,.020],rotation,.003);
    block('alloy','#6a7376',mount(0,t*(sh/2-.006),.005),[sw-.03,.003,.003],rotation,0);
  }
  shade.push([...mount(0,0,-.02),.62,.18]);
  // Side consoles: edge rails, a kick strip on the inner wall and the shadow
  // where the console meets the floor and the pilot's leg.
  for(const s of signs) {
    rod('alloy','#7a8285',[s*.392,-.661,-.64],[s*.392,-.661,.46],.0045,8);
    block('rubber','#141a1b',[s*.392,-.80,-.09],[.008,.08,1.08],[0,0,0],.003);
    for(const pz of [-.5,-.1,.3]) shade.push([s*.40,-.83,pz,.24,.34]);
    shade.push([s*.235,-.80,-.27,.22,.30]);
  }
  // Seat textiles: the front roll of the seat pan between the knees, the
  // side bolsters and the crotch strap of the harness.
  block('suit','#3d4337',[0,-.835,-.02],[.40,.07,.20],[.10,0,0],.03);
  for(const s of signs) block('suit','#363c31',[s*.22,-.80,.05],[.06,.10,.26],[0,0,s*.06],.025);
  tube('belt','#5a6052',[[0,-.80,-.10],[0,-.77,-.04],[0,-.745,.03]],.012,10,6);
  block('alloy','#8a8a79',[0,-.79,-.08],[.04,.012,.03],[.3,0,0],.004);
  shade.push([0,-.84,-.05,.26,.32]);
  // Hand-contact wear on the sidestick grip (stick-local coordinates).
  wear.push([-.022,.15,.012,.05,'#5b6366']);
  return { shade, wear };
}
