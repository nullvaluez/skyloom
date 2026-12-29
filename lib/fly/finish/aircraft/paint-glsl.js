import { US_DRAWN, US_HEAD } from './us-paint-glsl.js';

/**
 * The paints that are drawn rather than coloured in (paints.js): every pattern is a function of the place on the hull in
 * metres (vHull: x right, y up, z aft), so a design costs a few numbers and no texture. Edges are one pixel soft at any
 * distance, and small things (stars, scales) lose light instead of flickering when they become smaller than a pixel.
 *
 * c[4] = hull, trim, accent and a fourth colour; fit = four numbers whose meaning stands beside each pattern;
 * nb = outward normal in body axes, style = a number of DRAWN (paints.js). `sheet` = share of bare metal, `glow` = light of its own, seen at night.
 * A hull asks only for patterns of its own type: DRAWN_<number> (hero.js).
 */
export const DRAWN_GLSL = /* glsl */ `
float cut(float d){return saturate(d/max(fwidth(d),1e-5)+.5);}
float stripe(float t,float share){return saturate((abs(fract(t)-.5)-.5+share*.5)/max(fwidth(t),1e-5)+.5);} // a band of that share round every whole number
vec2 turned(vec2 p,float a){float s=sin(a),c=cos(a);return vec2(c*p.x+s*p.y,c*p.y-s*p.x);}
float swirl(vec3 p){return paintNoise(p)*.62+paintNoise(p*2.6+7.)*.27+paintNoise(p*6.3+3.)*.11;}
// Nearest and second nearest of scattered points, and the number of the nearest one.
vec3 cells(vec2 p){
  vec2 g=floor(p),f=p-g;vec3 r=vec3(9.,9.,0.);
  for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){
    vec2 o=vec2(float(i),float(j)),at=g+o;float a=paintHash(vec3(at,1.));vec2 q=o+.12+.76*vec2(a,paintHash(vec3(at,5.)))-f;float d=dot(q,q);
    if(d<r.x)r=vec3(d,r.x,a);else r.y=min(r.y,d);
  }
  return vec3(sqrt(r.xy),r.z);
}
${US_HEAD}vec3 drawn(int style,vec3 c[4],vec4 fit,vec3 nb,vec3 turnTo,inout float sheet,inout vec3 glow){
  vec3 p=vHull,col=c[0];float ax=abs(p.x),s=uPaintStyle.w;
  bool flat_=abs(nb.y)>.55;vec2 plan=flat_?p.xz:vec2(p.y*sign(nb.x+1e-4)+31.,p.z); // the wing from above, the body from the side
  float under=-nb.y*step(p.y,.55*s); // 1 on the belly; canted fins turn their backs down too, but they are no belly
#if defined(DRAWN_4)
  if(style==4){ // five hand-laid bands on wing and body: width, where on the wing, where on the body, half width of the body
    float u=(ax>fit.w?ax-fit.y:p.z-fit.z)/fit.x+(paintNoise(p*2.1)-.5)*.13;
    vec3 chalk=mix(c[3],c[1]*.8,stripe((u-1.5)*.5,.5));
    col=mix(col,chalk*(.82+.30*paintNoise(p*vec3(5.,5.,1.3))),cut(u)*cut(5.-u));sheet*=1.-cut(u)*cut(5.-u);
  }
#endif
#if defined(DRAWN_5)
  if(style==5){ // dazzle: size of a patch in metres
    vec2 q=plan/fit.x;float k=0.;
    for(int i=0;i<4;i++){float a=.6+float(i)*2.1;k+=exp2(float(i))*step(0.,sin(dot(q,vec2(cos(a),sin(a)))*(2.1+.6*float(i))+float(i)*1.7));}
    float a=paintHash(vec3(k,3.,1.))*3.1416,f=1.1+2.2*paintHash(vec3(k,7.,2.)),h=paintHash(vec3(k,11.,5.));
    vec2 w=turned(q,a);w.y+=.16*w.x*w.x*step(.5,h); // some of them bend
    col=mix(h>.86?c[2]:c[0],c[1],stripe(w.y*f,.5));
  }
#endif
#if defined(DRAWN_6)
  if(style==6){ // sunburst: rays in half a turn, station of the sun, its radius, height of the sun
    float a=atan(length(vec2(ax,(p.y-fit.w)*1.4)),p.z-fit.y),r=length(vec3(p.x,(p.y-fit.w)*1.4,p.z-fit.y));
    float ray=stripe(a*.31831*fit.x,.5);col=mix(c[0],c[2],ray);
    col=mix(col,mix(col,c[1],.55),stripe(a*.31831*fit.x*2.+.5,.10)); // a fine line down the middle of each
    col=mix(col,c[3],cut(fit.z-r));col=mix(col,c[1],cut(.05*fit.z-abs(r-fit.z*1.12)));
  }
#endif
#if defined(DRAWN_7)
  if(style==7){ // the night sky, deepest at the nose: first station, length, size of the stars
    float h=saturate((p.z-fit.x)/fit.y+.22*(paintNoise(p*.55/s)-.5));
    col=mix(c[1],c[0],smoothstep(0.,.55,h));col=mix(col,c[2],.85*smoothstep(.55,1.05,h));
    float river=(p.x*.62+p.y*.8+p.z*.34)/s+.9*(paintNoise(p*.5/s)-.5)-.35,milk=exp(-river*river*1.4)*smoothstep(.25,.85,swirl(p*1.5/s));
    col+=c[3]*milk*.16;float w=length(fwidth(plan))+1e-5;
    for(int i=0;i<3;i++){
      float cell=(i==0?.62:i==1?.30:.15)*fit.z;vec2 g=floor(plan/cell);float r=paintHash(vec3(g,float(i)*7.+1.));
      if(r<(i==2?.45-.35*milk:.55))continue;
      vec2 at=(g+.18+.64*vec2(paintHash(vec3(g,3.)),paintHash(vec3(g,4.+float(i)))))*cell;
      float big=(i==0?.020:i==1?.012:.007)*fit.z*(.55+.9*r*r),d=length(plan-at),lit=saturate((big-d)/w+.5)*min(1.,big*big/(w*w)*3.);
      // Flakes in the lacquer: each star has the angle at which it flashes.
      float flash=.45+1.5*pow(.5+.5*sin(dot(turnTo,vec3(paintHash(vec3(g,8.)),paintHash(vec3(g,9.)),paintHash(vec3(g,10.)))-.5)*38.+r*40.),5.);
      vec3 tint=mix(vec3(1.,.80,.58),vec3(.66,.82,1.),paintHash(vec3(g,12.)));
      col+=tint*lit*flash*.9;glow+=tint*lit*flash*.55;
    }
    glow+=c[3]*milk*.012;
  }
#endif
#if defined(DRAWN_8)
  if(style==8){ // checks: their size, how far forward the tail's begin, how far out the wing's begin
    vec2 q=(flat_?p.xz:p.yz)/fit.x;float two=abs(stripe(q.x*.5,.5)-stripe(q.y*.5,.5));
    float on=max(cut(p.z-fit.y)*step(ax,fit.z),nb.y<-.2?cut(ax-fit.z):0.);col=mix(col,mix(c[3],c[1],two),on);
  }
#endif
#if defined(DRAWN_9) || defined(DRAWN_10)
  if(style==9||style==10){ // scales laid like tiles, tail over head: their size, first station, length, how strong their edges are
    vec2 q=plan/fit.x;q.y=-q.y;float ring=0.,own=0.;
    float row=floor(q.y*2.);
    for(int j=2;j>=-1;j--){ // the uppermost one that reaches this place
      float r=row-float(j),x=q.x-.5*mod(r,2.),cx=floor(x)+.5,d=length(vec2(x-cx,(q.y-r*.5)));
      if(d<.72){ring=d/.72;own=paintHash(vec3(cx,r,2.));break;}
    }
    float w=max(fwidth(q.x)+fwidth(q.y),1e-4),t=saturate((p.z-fit.y)/fit.z),near=saturate(1.6-w*7.);
    float line=max(smoothstep(.93-.7*w,.93+.7*w,ring),(style==9?.55:0.)*max(1.-abs(ring-.66)/(.05+w),0.));
    if(style==9){
      col=mix(c[3],c[2],smoothstep(.0,.30,t+.10*(own-.5)));col=mix(col,c[0],smoothstep(.22,.55,t+.14*(own-.5)));col=mix(col,c[1],smoothstep(.55,.95,t+.12*(own-.5)));
      col=mix(col*(.86+.28*own),mix(c[3],col,.35),line*fit.w*near);
    }else{ // a carp: white, with fields of vermilion and a few of ink
      vec3 k=vec3(p.x*.95+p.y*.4,p.y*.9,p.z*.48)/s;float n=paintNoise(k+3.)*.84+paintNoise(k*3.1+11.)*.16,m=paintNoise(k*2.1+41.)*.82+paintNoise(k*5.+5.)*.18,e=.003+fwidth(n),far=.12*smoothstep(1.6*s,4.*s,ax);
      col=mix(c[0],c[2],smoothstep(.50+far-e,.50+far+e,n)*(1.-smoothstep(.4,.95,under)));col=mix(col,c[1],smoothstep(.69+far,.69+far+2.*e,m)*smoothstep(.3,-.3,under));
      col*=1.-.20*line*fit.w*near;col=mix(col,col*1.12+.02,.5*(1.-ring)*near);
    }
  }
#endif
#if defined(DRAWN_11)
  if(style==11){ // tiger: stripes a metre, how they slant along the wing, share of black
    float n=paintNoise(p*.8/s),t=p.z*fit.x+ax*fit.y+(n-.5)*1.5+(paintNoise(p*3.1/s)-.5)*.45;
    float wide=fit.z*(.10+1.75*paintNoise(vec3(floor(t+.5)*3.1,ax*.75/s,p.y*.9/s)));float v=abs(fract(t)-.5); // each one swells, thins out and ends
    col=mix(c[0],c[3],smoothstep(.15,.75,under));col=mix(col,col*vec3(.80,.62,.45),.5*smoothstep(.35,.8,paintNoise(p*vec3(3.,3.,9.)/s)));
    col=mix(col,c[1],saturate((v-.5+wide*.5)/max(fwidth(t),1e-4)+.5)*(1.-.75*smoothstep(.3,.9,under)));
  }
#endif
#if defined(DRAWN_12)
  if(style==12){ // northern lights: first station, length, height of their foot, height of a curtain
    float t=(p.z-fit.x)/fit.y,l=ax*.42+p.y;col=mix(c[0],c[1],smoothstep(.1,1.,t+.2*(paintNoise(p*.2)-.5)));
    for(int i=0;i<3;i++){
      float k=float(i),foot=fit.z+(k-.9)*fit.w*.62+fit.w*.55*(sin(t*(7.+2.6*k)+k*2.1)+.8*sin(t*(15.+3.*k)+k)),h=(l-foot)/fit.w;
      float rays=.45+.75*paintNoise(vec3(p.z*2.4/s,k*9.,l*.35/s)),veil=smoothstep(-.06,.05,h)*exp(-max(h,0.)*1.9)*rays*(.5+.5*paintNoise(vec3(p.z*.5/s,k*5.,2.)));
      vec3 light=mix(c[2],c[3],smoothstep(.15,1.1,h));col+=light*veil*.62;glow+=light*veil*.16;
    }
  }
#endif
#if defined(DRAWN_13)
  if(style==13){ // as hot as its skin gets: station of the nose, slant, length
    float t=saturate((p.z-fit.x+ax*fit.y)/fit.z);t=t+.03*(paintNoise(p*.5/s)-.5);
    col=mix(c[0],c[2],smoothstep(.02,.30,t));col=mix(col,c[3],smoothstep(.28,.62,t));col=mix(col,c[1],smoothstep(.58,1.,t));
    col=mix(col,col*1.35+.03,stripe(t*14.,.05)); // lines of one temperature
  }
#endif
#if defined(DRAWN_14)
  if(style==14){ // a great moth: sweep, station of the leading edge, and where its eyes are (out, aft)
    float m=7.,u=(p.z-fit.y-ax*fit.x)/m,o=ax/m,wave=.10*sin(o*5.2)+.05*sin(o*11.+1.),b=u+wave;
    float hair=paintNoise(vec3(o*26.,b*3.2,1.))*.6+paintNoise(vec3(o*61.,b*5.,4.))*.4;
    col=mix(c[1],c[0],smoothstep(.02,.16,b));col=mix(col,c[3],cut(.022-abs(b-.36)));col=mix(col,c[2],cut(b-.50)*cut(.66-b));
    col=mix(col,c[1],cut(b-.70)*(1.-.75*smoothstep(.80,1.15,b)));col=mix(col,c[3],cut(.016-abs(b-.735)));
    float hem=((o<1.47?7.13-.655*ax:.40+.66*(ax-10.3))-p.z)/m+.018*sin(o*34.);col=mix(col,c[1]*.8,cut(.115-hem));col=mix(col,c[3],cut(.010-abs(hem-.135)));col=mix(col,c[2],cut(.026-abs(hem-.060))*step(.35,abs(fract(o*5.4)-.5)*2.)); // its hem, with a row of spots
    col=mix(col,c[1]*.7,1.-smoothstep(.05,.17,o));
    vec2 e=vec2(ax-fit.z,p.z-fit.w)/m;float r=length(e*vec2(1.,1.12)),r2=length(e-vec2(.46,.20));
    col=mix(col,c[1]*.6,cut(.200-r));col=mix(col,c[3],cut(.178-r));col=mix(col,c[2],cut(.146-r));col=mix(col,c[1]*.42,cut(.098-r));
    col=mix(col,vec3(.16,.30,.62),cut(.098-r)*cut(length(e-vec2(-.030,.036))-.090));col=mix(col,vec3(.85),cut(.020-length(e-vec2(-.030,-.034))));
    col=mix(col,c[1]*.6,cut(.072-r2));col=mix(col,c[3],cut(.058-r2));col=mix(col,c[1]*.5,cut(.034-r2));
    col*=.70+.60*hair;col=mix(col,mix(c[1],c[2],.35),.65*smoothstep(.3,.9,under));
  }
#endif
#if defined(DRAWN_15)
  if(style==15){ // black lacquer mended with gold: size of a shard, width of the gold in metres
    vec2 q=plan/fit.x+.35*vec2(paintNoise(p*.8/s),paintNoise(p*.8/s+9.));vec3 v=cells(q);float d=(v.y-v.x)*fit.x*.5,w=fit.y*(.35+1.3*paintNoise(p*1.7/s))+.002;
    vec3 v2=cells(q*2.9+5.);float fine=step(.70,v.z)*saturate((w*.5-(v2.y-v2.x)*fit.x*.17)/max(length(fwidth(plan)),1e-4)+.5)*.8;
    float gold=max(saturate((w-d)/max(length(fwidth(plan)),1e-4)+.5),fine);
    col=mix(c[0]*(.85+.35*v.z),c[2],gold);sheet=gold*.9;
  }
#endif
#if defined(DRAWN_16)
  if(style==16){ // a lightning bolt down each side: height, swing, first and last station
    float t=(p.z-fit.z)/(fit.w-fit.z),f=fract(t*3.),g=f<.74?f/.74:1.-(f-.74)/.26,slope=f<.74?1./.74:1./.26,y=fit.x+fit.y*(2.*g-1.)*(1.-.35*t);
    float d=abs(p.y-y)/sqrt(1.+pow(6.*fit.y*slope/(fit.w-fit.z),2.)),w=.17*s*(1.05-t),on=cut(t)*cut(1.-t)*step(ax,1.9*s)*step(abs(nb.y),.90);
    float rim=on*cut(w+.045*s-d),core=on*cut(w-d);col=mix(col,c[1],rim);col=mix(col,c[2],core);col=mix(col,c[3],on*cut(w*.36-abs(p.y-y+w*.5)));sheet*=1.-rim;
  }
#endif
#if defined(DRAWN_17)
  if(style==17){ // a hornet: width of a pair of rings, their slant along the wing, first station
    float t=(p.z+ax*fit.y+.10*s*sin(ax*3./s))/fit.x,on=cut(p.z+ax*fit.y-fit.z);
    col=mix(c[0],c[1],stripe(t,.46)*on);col*=.88+.24*paintNoise(p*vec3(9.,9.,30.)/s);
  }
#endif
#if defined(DRAWN_18)
  if(style==18){ // varnished ply and doped linen: distance of the ribs, spar at the root, its sweep, half width of the body
    float wing=smoothstep(fit.w,fit.w+.03,ax)*step(.4,abs(nb.y)),cloth=wing*cut(p.z-fit.y-ax*fit.z),rib=ax/fit.x;
    vec3 wood=c[2]*(.72+.50*paintNoise(vec3(p.x*.7,p.y*24.,p.z*(wing>.5?34.:1.1))+3.))*(.93+.14*paintHash(vec3(floor(wing>.5?rib*.5:p.z*1.1),2.,6.)));
    col=c[0]*(.93+.10*paintNoise(p*3.));float bone=stripe(rib,.05);col=mix(col,col*vec3(.74,.62,.46),bone);col*=1.-.10*smoothstep(.0,.5,abs(fract(rib)-.5))*(1.-bone); // the cloth sinks between them
    col=mix(wood,col,cloth);
  }
#endif
#if defined(DRAWN_19)
  if(style==19){ // a dragonfly: size of a vein's cell, half width of the body, station where the body's rings begin
    float wing=smoothstep(fit.y,fit.y+.04,ax),facing=abs(turnTo.z),t=facing*1.5+ax*.16/s+paintNoise(p*1.4)*.35;
    vec3 film=.5+.5*cos(6.2832*(t+vec3(.0,.33,.62)));film=mix(c[0],film*.80+.05,.62);
    vec3 v=cells(vec2(ax*.72,p.z*2.6)/fit.x);float w=.0052+.004*paintNoise(p*2.),vein=saturate((w-(v.y-v.x)*fit.x*.22)/max(length(fwidth(p.xz)),1e-4)+.5);
    film=mix(film*(.84+.26*v.z),c[1],vein*.9);
    vec3 body=mix(c[2],c[3],smoothstep(.2,.9,facing+.25*paintNoise(p*2.)));body=mix(body,c[1],stripe(p.z*1.9,.34)*step(fit.z,p.z));
    col=mix(body,film,wing);sheet=.35*(1.-wing);
  }
#endif
#if defined(DRAWN_20)
  if(style==20){ // the jet set: height of the lines, how far they climb into the fin, and between which stations; polished metal below
    float y=fit.x+fit.y*pow(saturate((p.z-fit.z)/(fit.w-fit.z)),2.2),w=.125*s,d=(p.y-y)/w,body=step(ax,3.4*s)*step(abs(nb.y),.95);
    float low=cut(-d-1.7);col=mix(col,c[3],low);sheet=max(sheet,low*.8);
    float a=cut(1.7-abs(d))*body;col=mix(col,c[1],a*cut(d+.2));col=mix(col,c[2],a*cut(-.2-d)*cut(d+1.15));col=mix(col,c[0],a*cut(.16-abs(d+.05)));
  }
#endif
#if defined(DRAWN_21)
  if(style==21){ // marks for the cameras of a first flight: radius, height, first station, distance
    float z=(p.z-fit.z)/fit.w,k=floor(z+.5);vec2 q=vec2((z-k)*fit.w,p.y-fit.y);float r=length(q),on=step(0.,k)*step(k,3.)*step(abs(nb.y),.85);
    float two=abs(step(0.,q.x)-step(0.,q.y));col=mix(col,mix(c[3],c[1]*.4,two),on*cut(fit.x-r));
  }
#endif
#if defined(DRAWN_22)
  if(style==22){ // three colours above, a pale belly: size of the fields
    vec3 q=p/fit.x;float n=swirl(q+paintNoise(q*.7)*1.2),w=max(fwidth(n),.004);
    col=mix(mix(c[0],c[1],smoothstep(.44-w,.44+w,n)),c[2],smoothstep(.60-w,.60+w,n));col=mix(col,c[3],smoothstep(.30,.38,under+.10*(paintNoise(p*2.)-.5)));
  }
#endif
${US_DRAWN}  return col;
}
`;
