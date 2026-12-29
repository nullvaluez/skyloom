/**
 * The designs of us-paints.js, drawn as those of paint-glsl.js are: metres on the hull, no texture. Each is compiled only when it is worn (paints.js patternsOf).
 * uPlan says where wing and fin of this hull stand (US_PLANS), so that a feather ends at the trailing edge and a line runs along the leading one.
 */
export const US_HEAD = /* glsl */ `
#ifdef DRAWN_US
uniform vec4 uPlan[4]; // station and sweep of the leading edge, of the trailing edge; where the leading edge bends, its sweep from there, tip, half width of the body; fin: first station, least distance from the middle, foot, top; its sweep, last station, 0, 0
float lead(float x){return uPlan[0].x+uPlan[0].y*min(x,uPlan[1].x)+uPlan[1].y*max(x-uPlan[1].x,0.);}
float line(float d,float w){float a=max(fwidth(d),1e-5);return saturate((w*.5-abs(d))/a+.5)*min(1.,w/a);} // w metres wide; thinner than a pixel it pales instead of flickering
float checks(vec2 q){return abs(stripe(q.x*.5,.5)-stripe(q.y*.5,.5));}
vec3 film(float t){return .5+.5*cos(6.2832*(t+vec3(0.,.33,.62)));} // the colours of a thin skin, by its thickness
#endif
`;
export const US_DRAWN = /* glsl */ `
#ifdef DRAWN_US
  float le=lead(ax),te=uPlan[0].z+uPlan[0].w*ax,k0=ax<uPlan[1].x?uPlan[0].y:uPlan[1].y;
  float dLe=(p.z-le)/sqrt(1.+k0*k0),dTe=(te-p.z)/sqrt(1.+uPlan[0].w*uPlan[0].w),v=(p.z-le)/max(te-le,.3*s); // metres behind the leading edge and before the trailing one; share of the chord
  bool fin=p.z>uPlan[2].x&&ax>uPlan[2].y&&p.y>uPlan[2].z;float up=(p.y-uPlan[2].z)/(uPlan[2].w-uPlan[2].z); // 0 at the foot of a fin, 1 at its top
  float dFin=min((p.z-uPlan[2].x-(p.y-uPlan[2].z)*uPlan[3].x)*.7,min(uPlan[3].y-p.z,uPlan[2].w-p.y)); // metres inside its edges
  bool wing=!fin&&ax>uPlan[1].w&&v<1.03,aft=!fin&&ax>uPlan[1].w&&v>=1.03; // aft: the tailplane
  float facing=abs(dot(turnTo,normalize(vViewPosition)));
#endif
#if defined(DRAWN_23)
  if(style==23){ // nose station, wing sweep, width and tip station, normalized to a 20 m hull
    vec3 q=p/s;
    float span=abs(q.x),d=q.z-fit.x-span*fit.y+.48*q.y;
    float w=fit.z*(1.-.43*saturate(span/fit.w));
    col=mix(c[0],c[3],smoothstep(.25,.8,under));
    float sash=cut(w-abs(d)),inlay=cut(.13*w-abs(d-1.33*w));
    col=mix(col,c[1],sash);
    col=mix(col,c[2],inlay);
    col=mix(col,c[3],cut(.064*w-abs(d+.64*w)));
    // The narrow edge catches the light in a bank. Let the pair merge at distance.
    float seam=cut(.032*w-abs(d-1.62*w))*saturate(w/max(fwidth(d),.001)*.16);
    col=mix(col,c[2],seam);
    float tip=span-fit.w,fin_=q.y-1.6-.22*(q.z-6.);
    float edge=max(tip,min(fin_,min(q.z-3.8,span-1.56)));
    float tipLine=cut(.14-abs(edge+.25));
    col=mix(col,c[1],cut(edge));
    col=mix(col,c[2],tipLine);
    sheet=mix(sheet,.06,sash);
    sheet=mix(sheet,.41,max(tipLine,max(inlay,seam)));
  }
#endif
#if defined(DRAWN_24)
  if(style==24){ // Low-visibility paint. Scale, shear, size of digital cutouts in metres, seed.
    vec3 q=p;
    if(fit.z>0.) q=mix((floor(p/fit.z)+.5)*fit.z,p,smoothstep(.35,1.,length(fwidth(p))/fit.z));
    q.z+=fit.y*q.x;
    vec3 uvw=q/fit.x+vec3(fit.w,7.,fit.w*.48);
    float stain=paintNoise(uvw*2.3);
    float n=paintNoise(uvw+stain*.35)*.75+stain*.25;
    vec3 coat=mix(c[0],c[1],smoothstep(.405,.435,n));
    coat=mix(coat,c[2],smoothstep(.595,.625,n));
    col=mix(coat,c[3],smoothstep(.16,.74,under+.15*stain));
  }
#endif
#if defined(DRAWN_25)
  if(style==25){ // Squadron bands. Tip and fin extents, inboard station, aft limit of the wing.
    float station=abs(fit.z),width=fit.x-station;
    float onWing=cut(fit.w-p.z)*cut(.48*s-p.y);
    float wingTip=(ax-station)/width;
    float finTip=(p.y/fit.y-.71)*3.45;
    float onFin=cut(p.z-1.25*s)*cut(p.y-.38*fit.y);
    float t=max(mix(-2.,wingTip,onWing),mix(-2.,finTip,onFin));
    float band=cut(t),rim=cut(.067-abs(t+.18));
    col=mix(c[0],c[3],smoothstep(.27,.83,under)*.44);
    col=mix(col,c[1],cut(t+.068));
    col=mix(col,c[2],band);
    col=mix(col,c[3],cut(.025-abs(t-.17)));
    col=mix(col,c[2],rim);
    sheet*=1.-max(rim,band);
  }
#endif
#if defined(DRAWN_26)
  if(style==26){ // A single panorama across both wings, with the sun between the peaks; woods in front of it on whatever stands further aft.
    float x=p.x/fit.x,h=(fit.y-p.z)/fit.z;
    float grain=paintNoise(vec3(x*49.,h*29.,1.));
    float sun=length(vec2(p.x-fit.w,p.z-fit.y+fit.z*.47));
    float haze=exp(-sun/(1.84*s));
    col=mix(c[2],c[0],smoothstep(.23,.82,h+.07*(grain-.5)));
    col+=haze*c[3]*.35;
    col=mix(col,c[3],cut(.64*s-sun));
    for(int i=0;i<3;i++){
      float k=float(i),u=x*3.2+k*2.13;
      float ridge=.32-.124*k+.15*(1.-abs(fract(u*.53)*2.-1.));
      ridge+=.112*(paintNoise(vec3(u*3.7,k,1.))-.5)+.033*(grain-.5);
      vec3 peak=mix(c[1],c[0],.92-.44*k);
      peak=mix(peak,c[2],(.18+.36*haze)*(.95-.45*k));
      float snow=cut(h-ridge+(.030+.034*paintNoise(vec3(x*21.,h*17.,k)))*smoothstep(.36,.47,ridge))*smoothstep(.36,.42,ridge); // it lies on the summits and runs down between the rocks
      peak=mix(peak,mix(c[3],vec3(1.),.35*step(fit.x,10.)),.85*snow*step(k,1.5)*(fit.x>10.?.55:1.)); // over a wildfire it is the light on them
      col=mix(col,peak,cut(ridge-h));
    }
    for(int i=0;i<3;i++){ // rows of firs with mist between them
      float k=float(i),u=(fin?p.z*.9:p.x)*(2.9-.55*k)/s+k*3.7,n=floor(u),f=abs(fract(u)-.5),tall=.30+.62*paintHash(vec3(n,k,4.))+.10*k;
      float at=fin?(uPlan[2].w-p.y)*.75-.55*s-.62*s*k:p.z-fit.y-(.35+.95*k)*s,tree=at+(tall*(1.-2.*f)-.05*step(.5,fract((at+.5*f)*7./s)))*s;
      col=mix(col,mix(c[1]*(.74-.18*k),mix(c[0],c[2],.22),.34*smoothstep(.1,1.1*s,at)*(1.-.2*k)),cut(tree)); // dark tops, mist between the rows
    }
    col=mix(col,c[1],smoothstep(.18,.86,under));
  }
#endif
#if defined(DRAWN_27)
  if(style==27){ // Corona around a dark disc. Centre X/Z, radius, wind.
    vec2 q=(p.xz-fit.xy)/fit.z;
    float r=length(q),d=r-1.,a=atan(q.y,q.x),fume=paintNoise(p/(3.4*s));
    vec3 dir=vec3(cos(a),sin(a),fume);
    float rays=swirl(dir*4.7+vec3(fit.w,0.,r*.62));
    float stream=exp(-abs((p.z+.31*p.x)/s+4.8*(fume-.5))*.56);
    vec3 halo=mix(c[1],c[2],rays);
    col=mix(c[0],c[1],.32*stream*fume+.13*rays);
    col+=halo*(.19+1.6*rays)*exp(-max(0.,d)*(3.8-2.6*rays));
    float rim=exp(-abs(d)*19.)/(1.+7.*fwidth(r));
    col=mix(c[0]*.48,col,cut(d))+c[3]*rim*1.6;
    float spark=step(.976,paintHash(vec3(floor(plan*3./s),1.)))*saturate(1.-6.*length(fwidth(plan))/s);
    col+=c[3]*spark*cut(.067-length(fract(plan*3./s)-.5))*smoothstep(1.,1.3,r);
    glow=c[2]*rim*.27+c[1]*stream*.025;
  }
#endif
#if defined(DRAWN_28)
  if(style==28){ // A bird's wing: width of a flight feather, how strongly they are barred (below 0: a pale bar over the coverts and a white rump), spots on the coverts, sheen that moves with the light.
    float m=length(fwidth(p))+1e-5,near=saturate(1.5-m*22.);vec3 hue=film(.25+1.3*facing+.08*p.z/s);
    if(fit.w>.5)hue=mix(vec3(.15,.03,.34),vec3(.01,.20,.17),.5+.5*sin(7.*facing+.55*p.z/s))*.42; // violet and green, and only where the light falls
    col=mix(c[0],c[0]*.72+hue*.22,fit.w);
    if((wing||aft)&&nb.y>-.35){
      float tip=uPlan[1].z,z0=aft?te+.35*s:le,far=aft?2.7*s:max(te-le,.3*s),h=p.z-z0,span=ax/tip;
      vec3 bird=c[1]*.62; // what shows between the tips
      for(int i=0;i<5;i++){ // flight feathers first, then each shorter row over them
        float r=float(i),w=fit.x*(i==0?1.:.86-.13*r),ends=far*(i==0?.965:.60-.135*(r-1.))-(aft?.1*far:0.);
        float fan=mix(.04,i==0?.62:.38,smoothstep(.25,1.,span)),x0=(ax-h*fan)/w+.5*mod(r,2.)+17.,no=floor(x0),u=x0-no-.5,own=paintHash(vec3(no,r,3.));
        float edge=ends-(i==0?.55:.95)*w*pow(abs(2.*u),2.4)-h+.10*w*(own-.5); // metres to its tip
        if(edge<-m)continue;
        vec3 q=(i==0?c[1]:mix(c[1],c[0],.45+.18*r))*(.80+.34*own)*(1.-.30*(u+.5)); // one vane lies in the shade of the next feather
        q=mix(q,q*.70+hue*.30,fit.w*(.45+.4*own));
        if(fit.y>0.)q=mix(q,c[3]*(.72+.2*own),fit.y*(i==0?stripe((edge+.16*abs(u))/(.42*s),.42)*step(.10*s,edge):.0));
        q*=1.-.16*near*stripe((edge+1.1*w*abs(u+.12))*16./s,.4); // barbs
        q=mix(q,i==0?c[2]:c[3],(i==0?.75:.35)*line((u+.12)*w,.020*s)*step(.05*s,edge)); // the shaft
        q=mix(q,c[3],(i==0?.45:.62)*saturate(1.-edge/(.075*s))); // a pale hem
        if(fit.y<0.&&i==1)q=mix(q,c[3],.78*smoothstep(.62*s,.30*s,edge));
        if(i>0)q=mix(q,c[3]*1.05,fit.z*cut(.17*w-length(vec2(u*w,edge-.26*w))));
        q*=mix(.62,1.,smoothstep(-.5,-.40,u)); // where the neighbour ends
        bird=mix(bird,q,cut(edge));
      }
      col=bird;
    }else if(!fin&&nb.y>-.35){ // small ones on body and back, like tiles
      vec2 q=vec2(plan.x,-p.z)/(.30*s);float r=floor(q.y*1.6),own=1.;
      for(int j=1;j>=0;j--){float y=r+float(j),x=q.x+.5*mod(y,2.),d=length(vec2(fract(x)-.5,(q.y*1.6-y)*.7));own=d<.62?smoothstep(.62,.40,d):own;}
      col*=1.-.26*(1.-own)*saturate(1.6-m*30.);
    }
    col=mix(col,c[2]*(.86+.22*paintNoise(p*vec3(5.,5.,1.6)/s)),smoothstep(.12,.42,under));
    if(fit.y<0.){float d=min(p.z-uPlan[0].z+.75*s,uPlan[0].z+.55*s-p.z)+.12*s*(paintNoise(p*vec3(6.,6.,1.)/s)-.5);if(!fin&&(ax<uPlan[1].w||aft))col=mix(col,c[3],cut(d)*step(-.2,nb.y));}
    sheet*=1.-smoothstep(uPlan[1].w,uPlan[1].w+.1,ax);
  }
#endif
#if defined(DRAWN_29)
  if(style==29){ // A diamondback: length of a diamond, its half width, size of a scale, first station.
    float m=length(fwidth(p))+1e-5,near=saturate(1.7-m*9./(fit.z*4.));
    vec2 g=(flat_?vec2(p.x,p.z):vec2(p.y,p.z))/vec2(fit.z,fit.z*1.45);g=vec2(g.x+g.y,g.x-g.y);vec2 cell=floor(g),f=abs(fract(g)-.5);float own=paintHash(vec3(cell,2.)),seam=smoothstep(.36,.5,max(f.x,f.y));
    float dust=swirl(p*.8/s);col=mix(c[0],c[2],.55*smoothstep(.35,.7,dust));
    float body=1.-smoothstep(uPlan[1].w*.95,uPlan[1].w*1.15,ax),t=(p.z-fit.w)/fit.x,z=abs(fract(t)-.5)*2.,taper=mix(.45,1.,smoothstep(-8.*s,-1.*s,p.z)); // the chain down the back
    float mid=1.05-z-ax/(fit.y*taper);
    float cw=.5*(le+te),t2=(ax-uPlan[1].w)/(fit.x*.92),z2=abs(fract(t2)-.5)*2.,side=1.02-z2-abs(p.z-cw)/(.30*max(te-le,.3*s)); // and one out along each wing
    float d=(body>.5||nb.y<.2?mid:wing?side:aft?1.02-abs(fract((ax-uPlan[1].w)/(fit.x*.7))-.5)*2.-abs(p.z-te-1.7*s)/(.8*s):-1.)-.10*(own-.5)*near; // whole scales change colour, so its rim is stepped
    if(fin)d=1.02-abs(fract(up*1.5)-.5)*2.-abs(p.z-(uPlan[2].x+uPlan[3].y)*.5-.35*(p.y-uPlan[2].z))/(1.1*s);
    col=mix(col,c[3],cut(d+.17));col=mix(col,c[1],cut(d));col=mix(col,c[2]*.82,cut(d-.24));col=mix(col,c[1]*.75,cut(d-.60));
    col*=(.86+.26*own)*(1.-.42*seam*near);
    col=mix(col,c[3]*(.92+.12*own),smoothstep(.20,.55,under));
  }
#endif
#if defined(DRAWN_30)
  if(style==30){ // Enamel whose colour turns with the light: white bands (0 none, else the share of them), stripes down the flanks (metres apart), strength of the turn, half height of the flank.
    float t=saturate(1.15*(1.-facing)*fit.z+.18*(paintNoise(p*.7/s)-.5));
    col=mix(c[0],c[3],smoothstep(.05,.55,t));col=mix(col,film(.55+t*.8)*.7+.1,.45*smoothstep(.45,1.,t));
    if(fit.y>0.){ // a marlin: silver below, pale bars on the blue
      float low=smoothstep(.10*s,-.45*s,p.y)*(1.-step(uPlan[1].w,ax));col=mix(col,vec3(.62,.70,.74),low);
      float bar=stripe(p.z/fit.y+.25*p.y/s,.24)*smoothstep(-fit.w,-.3*fit.w,p.y)*smoothstep(fit.w*1.25,.4*fit.w,p.y)*step(ax,uPlan[1].w)*step(-5.*s,p.z);
      col=mix(col,c[3]*1.25+.08,.75*bar);
    }
    if(fit.x>0.){ // chalk white: a ring behind the propeller, one before the tail, the top of the fin, a band on each wing
      float ring=max(cut(.17-abs(p.z+3.35)),cut(.16-abs(p.z-2.95)))*(1.-step(uPlan[1].w+.1,ax)),cap=fin?cut(up-.60):0.,band=wing?cut(.24-abs(ax-uPlan[1].z*.44)):0.;
      col=mix(col,c[2],max(ring,max(cap,band)));sheet*=1.-max(ring,max(cap,band));
    }else col=mix(col,c[2],max(wing?line(dLe-.16*s,.05*s):0.,fin?line(dFin-.16*s,.05*s):0.));
  }
#endif
#if defined(DRAWN_31)
  if(style==31){ // Splinters with straight edges, whole across wing and body: their mean width, two seeds.
    vec3 n[4];n[0]=vec3(.64,.42,.64);n[1]=vec3(-.72,.36,.59);n[2]=vec3(.22,-.55,.80);n[3]=vec3(.93,.25,-.26);float k=0.,near=1e3,bit=0.;
    for(int i=0;i<4;i++){float f=float(i),t=sin(dot(p,n[i])*(3.1416/fit.x)*(1.-.13*f)+f*1.9+fit.w),d=abs(t)/max(fwidth(t),1e-4),b=exp2(f);k+=b*step(0.,t);if(d<near){near=d;bit=t>0.?-b:b;}}
    float a=paintHash(vec3(k,3.,fit.y)),b=paintHash(vec3(k+bit,3.,fit.y));
    col=mix(a<.40?c[0]:a<.74?c[1]:c[2],b<.40?c[0]:b<.74?c[1]:c[2],saturate(.5-near));
    col=mix(col,c[3],cut(under-.30));
  }
#endif
#if defined(DRAWN_32)
  if(style==32){ // Fog that drifts aft over dark water: size of a bank, seed.
    vec3 q=p/fit.x,w=vec3(paintNoise(q*vec3(1.1,1.5,.42)+fit.w),paintNoise(q*vec3(1.3,1.2,.38)+9.),paintNoise(q*.7+3.))-.5;
    float a=1.-abs(2.*paintNoise(q*vec3(1.5,2.,.50)+w*1.9)-1.),b=1.-abs(2.*paintNoise(q*vec3(3.3,4.,1.05)+w*2.6+5.)-1.),deep=paintNoise(q*vec3(.7,.9,.35)+w+12.);
    col=mix(c[1],c[0],smoothstep(.30,.70,deep));
    float c2=1.-abs(2.*paintNoise(q*vec3(7.,8.,2.3)+w*4.4+17.)-1.),bank=smoothstep(.50,.95,a),curl=smoothstep(.62,.99,b),wisp=smoothstep(.70,1.,c2);
    col=mix(col,c[2],.60*bank*(.45+.55*deep));col=mix(col,c[3],.85*curl*smoothstep(.15,.8,bank+.35*deep));col=mix(col,c[3],.50*wisp*smoothstep(.1,.7,bank));
    col=mix(col,c[3],smoothstep(.22,.75,under));
  }
#endif
#if defined(DRAWN_33)
  if(style==33){ // Two tones that flow aft in long tongues, alike on both sides: their width, seed; the lower third is pale.
    vec3 q=vec3(ax*1.1-.40*p.z,p.y*1.2,.33*p.z+.22*ax)/fit.x+fit.w;float m=length(fwidth(p))+1e-5;
    float n=paintNoise(q)*.80+paintNoise(q*2.3+4.)*.20-.49,d=n/max(fwidth(n),1e-5)*m*.7;
    col=mix(c[0],c[1],saturate(d/m+.5));
    float n2=n-.17,d2=n2/max(fwidth(n2),1e-5)*m*.7;col=mix(col,c[2],saturate(d2/m+.5));
    col=mix(col,c[3],.9*saturate((.022*s-abs(d))/m+.5)*min(1.,.044*s/m));
    float low=under-.28+.10*sin(p.z*1.1/s);col=mix(col,c[3],cut(low));
  }
#endif
#if defined(DRAWN_34)
  if(style==34){ // Broad bands of red earth and olive over sand, each swelling and ending: distance from one to the next, seed.
    float t=(p.z*.86+ax*.62+p.y*.55)/fit.x+1.15*(paintNoise(p*.80/fit.x+fit.w)-.5)+.28*(paintNoise(p*2.6/fit.x)-.5),f=abs(fract(t)-.5),wide=.17+.34*paintNoise(vec3(floor(t)*3.7,ax*.8,p.y+floor(t)));
    float on=saturate((wide-f)/max(fwidth(t),1e-4)+.5);
    col=mix(c[0],mod(floor(t),2.)<.5?c[1]:c[2],on);
    float low=under-.24+.12*sin(p.z*2.1/s);col=mix(col,c[3],cut(low));
  }
#endif
#if defined(DRAWN_35)
  if(style==35){ // The commander's own: dark back and fins, gold lines, a row of checks.
    col=mix(c[0],c[3],cut(under-.30));
    float back=(.20+.020*(p.z/s+3.2))*s-ax,on=step(.2,nb.y)*step(-3.05*s,p.z)*(fin?0.:1.);
    col=mix(col,c[1],cut(back)*on);col=mix(col,c[2],line(back+.045*s,.045*s)*on);
    float glare=min(.30*s-ax+.045*(p.z+6.2*s),min(p.z+7.9*s,-6.05*s-p.z));col=mix(col,c[1],cut(glare)*step(.25,nb.y));
    if(wing){float t=ax-uPlan[1].z+.62*s;col=mix(col,c[1],cut(t));col=mix(col,c[2],line(t+.07*s,.06*s));}
    if(aft){float t=ax-uPlan[1].z*.62;col=mix(col,c[1],cut(t));col=mix(col,c[2],line(t+.07*s,.05*s));}
    if(fin){
      float side=checks(vec2(p.z,p.y)/(.27*s)),band=cut((up-.52)*2.)*cut((.80-up)*2.);
      col=mix(c[1],mix(c[1]*.7,c[2],side),band);col=mix(col,c[2],max(line((up-.485)*2.3*s,.045*s),line((up-.835)*2.3*s,.045*s)));col=mix(col,c[2],cut(up-.94));
    }
  }
#endif
#if defined(DRAWN_36)
  if(style==36){ // The map of a mountain: size of a massif, lines from the valley to the summit, seed. Nose, fins and tips in the colour of a rescue helicopter.
    float m=length(fwidth(p))+1e-5;vec3 q=p/fit.x+fit.z;
    float n=paintNoise(q*.55)*.62+paintNoise(q*1.25+11.)*.27+paintNoise(q*2.6+5.)*.11,t=n*fit.y,g=fwidth(t)/m,calm=saturate(1.5-2.6*fwidth(t));
    col=mix(c[0]*.90,mix(c[0],vec3(1.),.35),smoothstep(.30,.72,n));
    col=mix(col,c[1],calm*(.70*stripe(t,clamp(.030*s*g,.0,.4))+.95*stripe(t*.2,clamp(.070*s*g*.2,.0,.4))));
    float nose=-p.z-7.35*s,tip=wing?ax-uPlan[1].z+1.05*s:aft?ax-uPlan[1].z*.56:-1.,on=max(cut(nose),max(cut(tip),fin?1.:0.)),rim=max(line(nose+.10*s,.06*s),line(tip+.10*s,.06*s));
    col=mix(col,c[2],on);col=mix(col,c[1],rim);
    if(fin){col=mix(col,c[3],max(line((up-.66)*2.3*s,.10*s),line((up-.58)*2.3*s,.035*s)));col=mix(col,c[1],cut((up-.90)));}
    col=mix(col,c[0],.6*smoothstep(.3,.6,under)*(1.-on));
  }
#endif
#if defined(DRAWN_37)
  if(style==37){ // Polished metal, and checks where a crowd can see them: size of a check.
    float side=0.,on=0.,rim=0.;
    if(fin){side=checks(vec2(p.z-.35*p.y,p.y)/fit.x);on=cut(up-.02);rim=line((up-.02)*2.*s,.06*s);}
    else if(ax<uPlan[1].w&&p.z<-4.9){float a=atan(p.x,p.y+.12);side=checks(vec2(a*1.9099,(p.z+4.9)/fit.x*1.05));on=1.;}
    else if(wing){float t=ax-uPlan[1].z*.72;side=checks(vec2(t,p.z-.0)/fit.x);on=cut(t);rim=max(line(t+.10,.10),0.);}
    col=mix(col,mix(c[2],c[3],side),on);col=mix(col,c[2],rim);
    float z=(p.z+4.9)/9.2,mid=abs(p.y-.20-.05*z)/(.17*(1.-.75*z)),flash=(ax<uPlan[1].w&&!fin&&abs(nb.y)<.93&&z>0.&&z<1.)?cut(1.-mid):0.,trim=(ax<uPlan[1].w&&!fin&&abs(nb.y)<.93&&z>0.&&z<1.)?cut(1.35-mid):0.;
    col=mix(col,c[3],trim);col=mix(col,c[2],flash);
    sheet*=1.-max(max(on,rim),trim);
  }
#endif
#if defined(DRAWN_38)
  if(style==38){ // Three stripes of a sunset on polished metal: along the leading edges, down the body and up into the fin: width of one, how far behind the edge.
    float w=fit.x,y=.10+.26*pow(max(p.z-1.1,0.),1.75)-.05*p.z,d=-9.;
    if(wing)d=(dLe-fit.y)/w;else if(ax<uPlan[1].w||fin)d=abs(nb.y)<.90||fin?(y+1.5*w-p.y)/(w*(p.z>1.1?1.25:1.)):-9.;
    float on=0.;vec3 q=c[2];
    for(int i=0;i<3;i++){float k=float(i),a=cut(.46-abs(d-k-.5));q=i==0?c[1]:i==1?c[2]:c[3];col=mix(col,q,a);on=max(on,a);}
    sheet*=1.-on;
  }
#endif
#if defined(DRAWN_39)
  if(style==39){ // Scallops of an air racer: width of one on the wing, how long its points are; checks on the rudder.
    float m=length(fwidth(p))+1e-5,u,d;
    if(fin){u=fract(p.y/(fit.x*.62)+.35)-.5;d=.16+fit.y*.42*(1.-sqrt(max(0.,1.-3.95*u*u)))-(p.z-uPlan[2].x-(p.y-uPlan[2].z)*uPlan[3].x);}
    else if(wing||aft){float z0=aft?3.62:le;u=fract((ax-uPlan[1].w)/fit.x)-.5;d=.30+fit.y*(aft?.55:1.)*(1.-sqrt(max(0.,1.-3.95*u*u)))-(p.z-z0);}
    else{u=fract(atan(p.x,p.y+.05)*.9549+.5)-.5;d=-2.35+fit.y*1.9*(1.-sqrt(max(0.,1.-3.95*u*u)))-p.z;}
    float a=saturate(d/max(fwidth(d),1e-5)+.5);col=mix(c[0],c[2],a);
    float e=abs(d)/max(fwidth(d),1e-5)*m*.7;col=mix(col,c[1],saturate((.022-e)/m+.5)*min(1.,.05/m));
    if(fin&&p.z>4.72){col=mix(c[3],c[1],checks(vec2(p.z-4.72,p.y)/.21));}
    float tip=wing?ax-uPlan[1].z+.28:-1.;col=mix(col,c[1],cut(tip));
    sheet*=1.-a;
  }
#endif
#if defined(DRAWN_40)
  if(style==40){ // Cygnus, the Northern Cross: Albireo at the nose, Deneb at the tail, its wings along these.
    vec2 q=vec2(p.x,p.z);float m=length(fwidth(q))+1e-5,axis=p.x*.55+1.6*(paintNoise(p*.22)-.5)*3.,milk=exp(-axis*axis*.050)*smoothstep(.25,.80,swirl(p*.42+3.));
    col=mix(c[1],c[0],smoothstep(1.,.1,ax/uPlan[1].z)*.8+.2*paintNoise(p*.3));col+=mix(c[3],c[2],.35)*milk*.20;
    for(int i=0;i<2;i++){float cell=i==0?.95:.46;vec2 g=floor(q/cell);float r=paintHash(vec3(g,float(i)*7.+1.));if(r<.52)continue;
      vec2 at=(g+.2+.6*vec2(paintHash(vec3(g,3.)),paintHash(vec3(g,4.))))*cell;float big=(i==0?.040:.022)*(.5+r*r);col+=mix(c[3],vec3(1.,.85,.66),step(.8,paintHash(vec3(g,6.))))*saturate((big-length(q-at))/m+.5)*min(1.,big*big*3./(m*m))*.8;}
    vec3 st[9];st[0]=vec3(-.5,-7.6,.17);st[1]=vec3(-.6,-3.1,.12);st[2]=vec3(0.,.3,.22);st[3]=vec3(-.5,5.0,.32);st[4]=vec3(-9.4,-.9,.18);st[5]=vec3(-15.6,3.0,.12);st[6]=vec3(-18.8,5.1,.11);st[7]=vec3(8.7,-1.4,.20);st[8]=vec3(16.2,3.3,.15); // x, z, how bright: beta, eta, gamma, alpha, delta, iota, kappa, epsilon, zeta
    float lines=0.;for(int i=0;i<8;i++){int a=i==0?0:i==1?1:i==2?2:i==3?2:i==4?4:i==5?5:i==6?2:7,b=i==0?1:i==1?2:i==2?3:i==3?4:i==4?5:i==5?6:i==6?7:8;vec2 A=st[a].xy,B=st[b].xy,e=B-A;float l=length(e),t=saturate(dot(q-A,e)/(l*l)),far=length(q-A-e*t),gap=smoothstep(.45,.62,t*l)*smoothstep(.45,.62,l-t*l);lines=max(lines,gap*saturate((.030-far)/m+.5)*min(1.,.06/m));}
    vec3 light=c[3]*lines*.85;
    for(int i=0;i<9;i++){vec2 e=q-st[i].xy;float b=st[i].z,r=length(e),ray=max(0.,1.-abs(e.x)*abs(e.y)*60./(b*b)*.09)*exp(-r/(b*1.7));light+=mix(c[3],vec3(1.),.7)*(saturate((b*.62-r)/m+.5)*1.1+.55*ray*ray+.28*exp(-r*r/(b*b*6.)));}
    float top=step(-.2,nb.y);col+=light*top;glow+=light*top*.32+c[3]*milk*.010;
  }
#endif
#if defined(DRAWN_41)
  if(style==41){ // Black lacquer with coach lines in platinum along every edge: how far inside, how wide.
    float t=1.-facing;col=mix(c[0],c[1],smoothstep(.02,.45,t));col=mix(col,film(.30+.55*t)*.30,.30*smoothstep(.45,1.,t));
    float d=1e3;if(fin)d=dFin;else if(wing)d=min(min(dLe,dTe),uPlan[1].z-ax);else if(aft)d=1e3;
    float a=max(line(d-fit.x,fit.y),.8*line(d-fit.x-2.4*fit.y,fit.y*.36));
    if(!wing&&!fin&&!aft){float r=(.30+.016*(p.z/s+8.))*s;a=max(line(ax-r,fit.y),.8*line(ax-r+2.2*fit.y,fit.y*.36))*step(.05,nb.y)*step(-9.*s,p.z);a=max(a,max(line(p.z+7.55*s,fit.y),.8*line(p.z+7.36*s,fit.y*.36)));}
    if(aft){float r=uPlan[1].z*.60-ax;a=max(line(r,fit.y),.8*line(r-2.4*fit.y,fit.y*.36));}
    col=mix(col,c[2],a);sheet=mix(.10,.92,a);
  }
#endif
#if defined(DRAWN_42)
  if(style==42){ // Opal: dark stone with patches of fire, each lit from its own angle: size of a patch.
    vec2 q=plan/fit.x+.55*vec2(paintNoise(p*.8/fit.x),paintNoise(p*.8/fit.x+9.));vec3 a=cells(q*vec2(1.,.62)),b=cells(q*vec2(2.6,1.7)+7.);
    float grain=paintNoise(vec3(q*vec2(9.,2.5),a.z*31.)),t=a.z*1.9+2.3*facing+.22*b.z+.12*grain;
    float lit=smoothstep(.62,1.,.5+.5*cos(6.2832*(a.z*3.3+3.1*facing)))*smoothstep(.0,.42,a.y-a.x),small=smoothstep(.80,1.,.5+.5*cos(6.2832*(b.z*2.7+4.3*facing+.3)))*smoothstep(.0,.26,b.y-b.x);
    vec3 fire=mix(vec3(.02,.30,.34),vec3(.05,.42,.14),smoothstep(.0,.35,fract(t)));fire=mix(fire,vec3(.58,.24,.05),smoothstep(.45,.72,fract(t)));fire=mix(fire,vec3(.26,.05,.34),smoothstep(.78,1.,fract(t))); // sea green, green, amber, violet
    col=mix(c[1],c[0],.5+.5*paintNoise(p*.6/s));
    col=mix(col,fire,.85*lit*(.35+.85*grain));col=mix(col,fire.gbr*.8,.45*small*(1.-lit));glow=fire*lit*.03;
    float d=fin?dFin:wing?min(dLe,uPlan[1].z-ax):1e3;col=mix(col,c[3],line(d-.13*s,.045*s));
    col=mix(col,c[1],smoothstep(.2,.7,under));sheet*=.5+.5*lit;
  }
#endif
#if defined(DRAWN_43)
  if(style==43){ // Titanium that the air has heated: from the leading edge inward straw, copper, violet, blue, then graphite: how deep, size of a sheet.
    vec2 cell=floor(vec2(p.x+.35*p.z,p.z)/fit.y);float own=paintHash(vec3(cell,5.)),d=max(dLe,0.)+1.1*(paintNoise(p*.55/s)-.5)+.55*(own-.5),t=saturate(d/fit.x);
    vec3 straw=vec3(.70,.56,.30),copper=vec3(.52,.23,.10),violet=vec3(.24,.10,.34),blue=vec3(.06,.18,.48),sky=vec3(.20,.40,.55);
    col=mix(straw,copper,smoothstep(.02,.17,t));col=mix(col,violet,smoothstep(.17,.34,t));col=mix(col,blue,smoothstep(.34,.52,t));col=mix(col,sky,smoothstep(.52,.68,t));col=mix(col,c[0],smoothstep(.66,1.,t));
    col*=.82+.32*own;col=mix(col,col*1.35+.02,.6*pow(1.-facing,2.));
    col=mix(col,c[1],smoothstep(.15,.6,under));sheet=.62*(1.-smoothstep(.15,.6,under));
  }
#endif
#if defined(DRAWN_44)
  if(style==44){ // Black lacquer and brass, as a theatre of 1930: width of the edge, rays in a quarter turn.
    float t=1.-facing;col=mix(c[0],c[1],.5+.5*t);
    float m=length(fwidth(p.xz))+1e-5,a=max(cut(fit.x-dLe),max(line(dLe-fit.x-.20,.07),line(dLe-fit.x-.36,.035)));
    vec2 q=vec2(ax,6.9-p.z);float r=length(q),g=atan(q.x,q.y)*.63662*fit.y,k=floor(g+.5),long_=mod(k,2.)<.5?11.2:7.4,on=step(2.2,r)*cut(long_-r)*cut(dLe-fit.x-.75);
    float ray=saturate((.018+.0075*r-abs(g-k)/fit.y*1.5708*r)/m+.5);a=max(a,ray*on);
    a=max(a,(line(r-2.2,.12)+line(r-2.45,.045))*cut(dLe-fit.x-.75));
    float cup=abs(fract(g*.5)-.5)*2.,arc=r-7.4-1.1*sqrt(max(0.,1.-cup*cup));a=max(a,.0*arc);
    for(int i=0;i<3;i++){float n=float(i),y=dLe-fit.x-1.05-.34*n;a=max(a,line(y,.085-.018*n)*cut(ax-8.6-1.7*n)*cut(21.2-1.5*n-ax));} // speed lines, each shorter than the last
    a*=step(-.25,nb.y);col=mix(col,c[2]*(.85+.3*paintNoise(vec3(p.xz*.5,2.))),a);sheet=mix(.05,.88,a);
  }
#endif
#if defined(DRAWN_45)
  if(style==45){ // Two soft-edged tones over a pale belly, a light band before the tail and yellow on the leading edges: size of the fields, seed.
    vec3 q=p/fit.x+fit.w;float n=paintNoise(q*vec3(.8,.8,1.)+.6*paintNoise(q*1.7))*.8+paintNoise(q*2.4)*.2;
    col=mix(c[0],c[1],smoothstep(.485,.525,n));
    float low=under-.20+.0*n;col=mix(col,vec3(.36,.41,.44),smoothstep(-.03,.03,low));
    float ring=cut(.23-abs(p.z-3.05))*(1.-step(uPlan[1].w+.15,ax)),nose=cut(-3.62-p.z);col=mix(col,c[3],max(ring,nose));
    float yellow=wing?cut(ax-2.9)*cut(5.35-ax)*cut(.13-dLe):0.;col=mix(col,c[2],yellow);
  }
#endif
`;
