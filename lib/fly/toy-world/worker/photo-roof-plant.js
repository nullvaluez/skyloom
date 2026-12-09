// Inferred air-handling equipment on a real mapped building. Both the
// horizontal clearance and the available height are tested against the
// geometry the normal roof builder has already emitted.
export const PHOTO_PLANT_CAP=10;
function overlaps(t,x,z,w,d){
  if(Math.max(t[0],t[2],t[4])<x-w||Math.min(t[0],t[2],t[4])>x+w||
     Math.max(t[1],t[3],t[5])<z-d||Math.min(t[1],t[3],t[5])>z+d)return false;
  for(let i=0;i<6;i+=2){
    const j=(i+2)%6,nx=t[j+1]-t[i+1],nz=t[i]-t[j];
    const c=nx*x+nz*z,r=Math.abs(nx)*w+Math.abs(nz)*d;
    const a=nx*t[0]+nz*t[1],b=nx*t[2]+nz*t[3],e=nx*t[4]+nz*t[5];
    if(c+r<Math.min(a,b,e)||c-r>Math.max(a,b,e))return false;
  }
  return true;
}
function supports(t,x,z){
  const a=(t[2]-t[0])*(z-t[1])-(t[3]-t[1])*(x-t[0]);
  const b=(t[4]-t[2])*(z-t[3])-(t[5]-t[3])*(x-t[2]);
  const c=(t[0]-t[4])*(z-t[5])-(t[1]-t[5])*(x-t[4]);
  return Math.abs(a+b+c)>.001 && (Math.min(a,b,c)>=-.001||Math.max(a,b,c)<=.001);
}
export function addPhotoRoofPlant(mesh,vertex,item,style,levels,mTrue,k,toLocal,startIndex,stats){
  if(stats.banks>=PHOTO_PLANT_CAP||item.polys.length!==1||item.polys[0].holes.length||item.elevated||item.rawH<18)return;
  const ring=item.polys[0].outer;if(ring.length<4||ring.length>36)return;
  const a=ring[0],src=toLocal(a.x,a.y);let ux=0,uz=0,long=0,sign=0;
  for(let i=0;i<ring.length;i++){
    const b=ring[(i+1)%ring.length],c=ring[(i+2)%ring.length],dx=b.x-ring[i].x,dz=b.y-ring[i].y,len=Math.hypot(dx,dz);
    if(len>long){ux=dx/len;uz=dz/len;long=len;}
    const turn=dx*(c.y-b.y)-dz*(c.x-b.x);if(Math.abs(turn)>1e-6){if(sign&&sign!==Math.sign(turn))return;sign=Math.sign(turn);}
  }
  if(!sign||!long)return;
  const project=(x,z)=>[x*ux+z*uz,-x*uz+z*ux];
  const poly=ring.map(p=>project((p.x-a.x)*mTrue,(p.y-a.y)*mTrue));
  const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
  if(Math.min(x1-x0,z1-z0)<13||(x1-x0)*(z1-z0)<390)return;
  const end=mesh.idx.length,tris=[];
  let top=-Infinity;
  for(let i=startIndex;i<end;i+=3){
    const p=[];let high=-Infinity,low=Infinity;for(let j=0;j<3;j++){
      const n=mesh.idx[i+j]*3;
      p.push(...project((mesh.pos[n]-src[0])/k,(mesh.pos[n+2]-src[1])/k));high=Math.max(high,mesh.pos[n+1]);low=Math.min(low,mesh.pos[n+1]);
    }
    p.push(high,low);top=Math.max(top,high);tris.push(p);
  }
  const seed=style.seed,sgn=seed&1?1:-1;
  // Look for a large flat top inside an existing coping, then for exposed
  // shoulders underneath existing stepped mechanical levels.
  const decks=[item.h,...(levels??[]).slice(0,-1).reverse().map(l=>l.top)];
  for(const y of decks){
    const head=top-y-.12;if(head<.67)continue;
    const obs=tris.filter(t=>t[6]>y+.06);
    const deckTris=tris.filter(t=>Math.abs(t[6]-y)<.025&&Math.abs(t[7]-y)<.025);
    if(!deckTris.length)continue;
    const len=3.4+(seed%5)*.40,depth=1.88+(seed%3)*.22,gap=1.05+((seed>>4)%4)*.13;
    for(const count of [2,1]){
      const hw=len*.5,hd=(count*depth+(count-1)*gap)*.5;
      for(let j=0;j<47;j++){
        // Different roofs and plate aspect ratios choose different service locations.
        const fx=((seed*.013+j*.618033989)%1)*.88+.06,fz=((seed*.037+j*.414213562)%1)*.88+.06;
        const x=x0+fx*(x1-x0),z=z0+fz*(z1-z0);
        let fits=true;
        for(let i=0;i<poly.length;i++){
          const p=poly[i],q=poly[(i+1)%poly.length],dx=q[0]-p[0],dz=q[1]-p[1],n=Math.hypot(dx,dz);
          if(n<1e-5)continue;
          // Signed half-plane clearance for the entire oriented bank.
          if(sign*(dx*(z-p[1])-dz*(x-p[0]))<Math.abs(dx)*hd+Math.abs(dz)*hw+1.35*n){fits=false;break;}
        }
        if(!fits||obs.some(t=>overlaps(t,x,z,hw+.68,hd+.68)))continue;
        // A three-level tower can have more than one exposed terrace. All
        // four corners, including working clearance, must sit on actual
        // horizontal triangles at this precise elevation.
        if(![-1,1].every(i=>[-1,1].every(j=>deckTris.some(t=>supports(t,x+i*(hw+.68),z+j*(hd+.68))))))continue;
        const height=Math.min(head,1.38+.16*(seed%4)),ledge=Math.min(.18,height*.16),base=y+.035,deck=y+height-ledge;
        const shell=[.34,.345,.335],topCol=[.405,.415,.405],grille=[.115,.13,.13],inside=[.044,.052,.051];
        const v=(u,w,h,col)=>vertex(a.x+(ux*u-uz*w)/mTrue,a.y+(uz*u+ux*w)/mTrue,h,col);
        const quad=(p,q,r,s,col)=>{const i=[p,q,r,s].map(t=>v(...t,col));mesh.idx.push(i[0],i[2],i[1],i[0],i[3],i[2]);};
        for(let u=0;u<count;u++){
          const cz=z+(u-(count-1)*.5)*(depth+gap),corners=[[x-hw,cz-depth*.5],[x+hw,cz-depth*.5],[x+hw,cz+depth*.5],[x-hw,cz+depth*.5]];
          for(let c=0;c<4;c++){const l=corners[c],r=corners[(c+1)%4];
            quad([...l,base],[...r,base],[...r,deck],[...l,deck],c&1?shell:grille);}
          quad(...corners.map(p=>[...p,deck]),topCol);
          const fans=len>=4.15?2:1,r=Math.min(depth*.32,.76);
          for(let f=0;f<fans;f++){
            const fx=x+sgn*(f-(fans-1)*.5)*len*.44;
            const p=[],inner=[];for(let i=0;i<8;i++){const co=Math.cos(i*Math.PI/4),si=Math.sin(i*Math.PI/4);p.push([fx+co*r,cz+si*r]);inner.push([fx+co*r*.79,cz+si*r*.79]);}
            const cap=deck+ledge,centre=v(fx,cz,cap-.035,inside);
            for(let i=0;i<8;i++){const n=(i+1)%8;
              quad([...p[i],deck],[...p[n],deck],[...p[n],cap],[...p[i],cap],shell);
              quad([...p[i],cap],[...p[n],cap],[...inner[n],cap],[...inner[i],cap],topCol);
              mesh.idx.push(centre,v(...inner[n],cap-.035,inside),v(...inner[i],cap-.035,inside));
            }
          }
        }
        stats.banks++;stats.units+=count;stats.triangles+=(mesh.idx.length-end)/3;return;
      }
    }
  }
}
