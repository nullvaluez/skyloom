import { Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';

// Same local metres as HangarExterior. The taxiway is 75 m beyond the stand.
// Batch the many repeated parts by finish, including the runway marker lights.
export const APRON_SUN = new Vector3(-.711, .071, .699).normalize();
export const STAND_SIZE = 208;

export function airfieldLayout(airport, length) {
  const steel = [], lamps = [], beacons = [];
  const runway = airport.taxiOffset + 75;
  const add = (batch, color, x, y, z, w, h, d, yaw = 0, roll = 0) => {
    const q = new Quaternion().setFromEuler(new Euler(0, yaw, roll, 'YXZ'));
    batch.push({ matrix: new Matrix4().compose(new Vector3(x,y,z), q, new Vector3(w,h,d)), color: new Color(color) });
  };
  const box = (...args) => add(steel, ...args);
  const light = (...args) => add(lamps, ...args);
  const beacon = (x,y,z,red = false) => {
    light(red ? '#ff3621' : '#fff3ce', x,y,z,.28,.24,.28);
    beacons.push(x,y,z);
  };

  // At the low viewing angle, the concrete specular reflection can wash
  // out the distant asphalt. Batch the pavement and its paint with the
  // unlit fixtures so markings remain readable even before imagery arrives.
  const paint = light;
  const center = (length / 2 - airport.standAlong) * airport.taxiSide;
  const nearEdge = runway - airport.width/2;
  const lane = (x0,z0,x1,z1,width) => {
    const d = Math.hypot(x1-x0,z1-z0);
    const angle = Math.atan2(z0-z1,x1-x0);
    const x = (x0+x1)*.5, z = (z0+z1)*.5;
    paint('#46434a',x,-.055,z,d,.026,width,angle);
    paint('#edb14e',x,-.019,z,d,.012,.52,angle);
    for (const side of [-1,1]) {
      const offset = side*(width/2-1);
      paint('#c5afa1',x+offset*Math.sin(angle),-.027,z+offset*Math.cos(angle),d,.012,.34,angle);
    }
  };

  // Parking pads and service lanes join the apron to the parallel taxiway.
  for(const side of [-1,1]){
    const x = side*184;
    paint('#62595d',x,-.082,6,168,.02,108);
    for(let i=0;i<5;i++) {
      const sx=side*(120+i*32);
      paint('#d39848',sx,-.051,29,.4,.015,78);
      paint('#eee1c8',sx,-.051,-10,6,.015,.68);
      paint('#c5b5a5',sx+14,-.051,9,.32,.015,64);
    }
    lane(side*101,44,side*395,44,9);
  }
  if (airport.taxiOffset>0) {
    lane(center-length/2+40,75,center+length/2-40,75,30);
    const far = nearEdge+1;
    for(const x of [-402,-179,145,359]) {
      if(Math.abs(x-center)>length/2-36) continue;
      lane(x,75,x,far,23);
      for (const dz of [0,1.6]) paint('#f7b54f',x,-.004,far-12-dz,21,.014,.68);
      for(let z=92;z<far-9;z+=13) {
        light('#77f9e0',x,.12,z,.55,.28,.55);
        for(const side of [-1,1]) light('#63bfff',x+side*11,.14,z,.5,.34,.5);
      }
    }
    lane(-62,88,-178,far,21);
  }

  // Runway length, width and station come from the selected field.
  paint('#262631', center,-.026,runway,length,.026,airport.width);
  for(const side of [-1,1]){
    paint('#fff0d0',center,.003,runway+side*(airport.width/2-1.4),length,.01,.75);
  }
  for (let along=30; along<length; along+=55) {
    const x = (along - airport.standAlong) * airport.taxiSide;
    paint('#fff3dc', x,.012,runway,30,.02,1.45);
    for (const side of [-1,1]) light('#ffe0a0', x,.21,runway+side*(airport.width/2+1),.85,.55,.85);
  }
  for (const side of [-1,1]) {
    const x = center + side * (length/2-12);
    for (let i=-5;i<=5;i++) if (i) paint('#ebdfcc',x,.013,runway+i*airport.width/13,17,.015,airport.width/26);
    for(const offset of [-1,1])paint('#f5e8cb',x-side*225,.013,runway+offset*airport.width*.26,38,.012,3.7);
  }
  for(let i=-32;i<=32;i++) {
    light('#57b4ff', i*10,.12,59,.32,.27,.32);
    light('#71ffe7', i*10,.12,75,.23,.14,.23);
  }

  // Two stepped concourses, with glazing bays, mullions, roof plant and jetways.
  for (const [cx,cz,n] of [[-1.38*(runway+98),runway+98,15],[137,runway+95,11],[-60,-160,15]]) {
    const span = n*14;
    const front = cz > 0 ? -1 : 1;
    const face = cz + front * 14;
    paint('#696166',cx,-.073,cz+front*22,span+28,.024,92);
    for(let x=-span/2;x<span/2;x+=42) {
      paint('#dda657',cx+x,-.04,cz+front*40,.6,.024,53);
      paint('#cbbfb5',cx+x+20,-.04,cz+front*39,.48,.024,48);
    }
    box('#536071',cx,6,cz,span,12,28);
    box('#9baab3',cx,12,cz,span+4,.55,34);
    box('#29313e',cx,7.7,face,span,6.8,1);
    for(let i=0;i<n;i++){
      const x = cx - span/2 + 7 + i*14;
      for (let j=0;j<6;j++){
        const xx=x-5.8+j*2.32;
        const warm = (i*11+j*7)%11 < 5;
        box(warm?'#544b49':'#273748',xx,7.9,face+front*.55,2.23,5.9,.17);
        light(warm?'#ffb95d':'#94b9d4',xx,9.6,face+front*.7,2.02,.18,.08);
        if((i+j)%3===1) light('#ffce86',xx,6.1,face+front*.7,1.95,1.1,.08);
      }
      box('#a4afbe',x-6.9,6,face+front*.9,.42,12,.5);
      if(i%3===1) {
        box('#515c68',x,12.86,cz,6,1.5,5);
        box('#7e8892',x,4.5,face+front*8,3.6,3.5,16);
        box('#303943',x,4.6,face+front*16,4.4,3.9,3.6);
        box('#535f6b',x,2,face+front*15,1.4,4,1.5);
      }
    }
    for(const end of [-1,1]) beacon(cx+end*span/2,12.6,cz,true);
  }

  // Cast-concrete tower with a faceted, outward-canted glazed cab.
  const tz=runway>190 ? 154 : runway+65, tx=-.56*tz;
  paint('#615963',tx,-.061,tz,60,.028,39);
  if(tz < runway) lane(tx+8,86,tx+8,tz,8);
  box('#585c65',tx,2.4,tz,32,4.8,15);
  box('#313642',tx,4.8,tz,34,.6,16);
  for (let i=-4;i<=4;i++) light(i%3?'#ffbc6f':'#94bee8',tx+i*3.4,3.4,tz-7.6,2.8,.68,.1);
  box('#9e9994',tx,12,tz,5.2,24,5.2);
  for (const dx of [-2,2]) box('#545969',tx+dx,12,tz-2.66,.65,24,.3);
  for (let i=0;i<10;i++) light('#ffc28a',tx,2+i*2.2,tz-2.62,.65,.46,.1);
  for (let i=0;i<12;i++) {
    const a=i*Math.PI/6;
    const floor=(r,y,w,h,c)=>box(c,tx+r*Math.sin(a),y,tz+r*Math.cos(a),w,h,.5,a);
    floor(4.1,23.5,2.3,2,'#73757a');
    floor(5.4,24.6,3.1,.52,'#343c4a');
    floor(4.75,26.4,2.6,3.2,'#142c40');
    floor(5.1,27.7,2.8,.5,'#36495c');
    floor(5.8,28.3,3.3,.65,'#39404a');
    light('#ffca91',tx+5.05*Math.sin(a),26.9,tz+5.05*Math.cos(a),2.3,.32,.15,a);
  }
  box('#3d4855',tx,27,tz,6,3.4,6);
  for (const [x,h] of [[0,6],[-2.8,2.4],[2.7,3.3]]) {
    box('#373840',tx+x,28+h/2,tz,.14,h,.14);
    beacon(tx+x,28+h,tz,true);
  }

  // Apron floodlights, outside the swept wing radius of the largest aircraft.
  for (const [x,z,h] of [[-73,12,17],[-111,63,20],[-234,70,21],[61,26,16],[95,76,16],[-85,-64,19],[35,-76,18]]) {
    box('#545d6b',x,h/2,z,.32,h,.32);
    box('#30313a',x,1.3,z,1,2.6,1);
    box('#d79937',x,1.5,z,1.05,.42,1.05);
    box('#283340',x,h,z,4.2,1.1,.6);
    for(let j=-2;j<=2;j++) light('#fff4ce',x+j*.8,h,z-.34,.65,.75,.22);
    beacon(x,h,z-.46);
  }

  // Ground service lane, equipment bays and illuminated taxiway direction boards.
  for(const [x,z] of [[-46,38],[36,49],[-69,-40],[59,-30]]) {
    box('#1a2029',x,.68,z,3.6,1.35,.72);
    light('#ffbe46',x,.73,z-.38,3.35,.96,.08);
    for(let j=0;j<4;j++) box('#302e2a',x-.95+j*.65,.72,z-.44,.34,.92,.08,0,-.42);
    for(let j=0;j<3;j++) {
      const zz=z+5+j*3.6;
      box('#41424a',x,.47,zz,1.65,.42,2.8);
      box('#8292a2',x,1.25,zz,1.56,1.2,2.6);
      box('#273543',x+.1,1.26,zz,1.6,.9,2.28);
      for(const dx of [-.75,.75]) for(const dz of [-.94,.94]) box('#191d22',x+dx,.23,zz+dz,.25,.46,.5);
    }
  }
  return { steel, lamps, beacons };
}
