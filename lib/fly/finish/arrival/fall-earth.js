/**
 * The Earth as one falls to it: one ray against a sphere for every pixel, written so that it holds from three thousand kilometres
 * down to three. Everything is told from the place one falls to: x east, y north, z up, in Earth radii, and the map as a way
 * from that place; so no number is ever the small difference of two large ones, as in the globe of the map (screens/globe.js).
 * From space it is yesterday's own photograph (NASA, VIIRS), clouds, season and all; as one comes near its clouds part and the photographs
 * of the game lie under them. By night the lamps say how bright a town is, and its real streets (fall-streets.js) where the light stands.
 * All of it lies in windows of tiles round the place, one a zoom; a zoom counts only when all of it stands (uTop, uDay.z), so it
 * comes in as focus and never as tiles. GLSL only, for the worker (fall.js), which has it compiled twice: first without WHOLE, for the
 * first second in space, when no window stands yet: a third of the work for the compiler, and the same picture.
 */
export const LAND = 7, TOP = 14, NX = 8, NY = 4; // the photographs: zooms, and how many tiles a window has room for
export const SKY = [4, 4, 5, 6, 7], LIT = [5, 6, 7], WAYS = [8, 10, 12], PUFFS = 9; // yesterday (the first zoom from both satellites), the lamps, the streets; clouds over the place

export const EARTH = /* glsl */ `#version 300 es
precision highp float;precision highp int;precision highp sampler2DArray;
in vec2 p;out vec4 o;
uniform vec3 uEye,uSun;uniform mat3 uCam;uniform vec4 uLens,uAt;       // tangents of half the lens and its shift; sine and cosine of the latitude, the place on the map
uniform vec4 uWin[${TOP - LAND + 1}],uDark[${LIT.length}];                // a zoom's window: the place in it, in tiles, and how far it reaches from its middle
uniform vec4 uDay[${SKY.length}],uWay[${WAYS.length}];                    // the place in yesterday's window, how far it has come, its zoom; the place among the streets, how wide the world is there, how far they have come
uniform vec4 uTop;                                                       // finest zoom of the land that stands, of the lamps; how far the world has come; how much of yesterday is to be seen
uniform vec4 uTone;                                                      // exposure, dark under the words, how near one is 0..1, seconds
uniform vec4 uShade[${PUFFS}];uniform vec4 uSeason;                       // the shadows of the clouds over the place: kilometres east and north, how wide; the sun's latitude, sine and cosine, how many clouds, how dark
uniform float uPx;                                                       // the angle of a pixel
uniform sampler2D uWorld,uNight,uGrain;uniform sampler2DArray uLand,uSky,uLit,uStreet;
const float TAU=6.2831853;const vec3 L=vec3(.3,.59,.11);
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
float h1(vec2 q){vec3 a=fract(vec3(q.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
// Smooth when a texel covers many pixels: out of focus, not in squares.
vec4 cubic(sampler2D m,vec2 u,float lod){
  vec2 n=vec2(textureSize(m,int(lod))),x=u*n-.5,f=fract(x),i=x-f,f2=f*f,f3=f2*f;
  vec2 a=(1.-f)*(1.-f)*(1.-f)/6.,c=(4.-6.*f2+3.*f3)/6.,e=(1.+3.*f+3.*f2-3.*f3)/6.,g=f3/6.,s=a+c,t=e+g,l=(i-.5+c/s)/n,r=(i+1.5+g/t)/n;
  return (textureLod(m,vec2(l.x,l.y),lod)*s.x+textureLod(m,vec2(r.x,l.y),lod)*t.x)*s.y+(textureLod(m,vec2(l.x,r.y),lod)*s.x+textureLod(m,vec2(r.x,r.y),lod)*t.x)*t.y;
}
// NASA's Earth without a cloud, in the colours of the photographs of the game (fitted over twenty places); snow and sea keep their own.
vec3 marble(vec3 c){float own=max(smoothstep(.02,.10,c.b-c.r*1.1),smoothstep(.42,.70,min(c.r,c.b)));return mix(clamp(mat3(1.271,.348,.189,-.209,.706,.351,-.139,-.269,.282)*c+vec3(.078,.089,.001),0.,1.),c*1.256,own);}
#ifdef WHOLE
vec3 tile(int l,vec2 d){return textureLod(uLand,vec3((uWin[l-${LAND}].xy+d*exp2(float(l)))/vec2(${NX}.,${NY}.),float(l-${LAND})),0.).rgb*(1.-.045*float(11-l));}
// How fine the windows reach this far from the place.
float reach(vec2 d){float z=${LAND - 1}.;for(int l=${LAND};l<=${TOP};l++){vec4 w=uWin[l-${LAND}];vec2 a=abs(w.xy+d*exp2(float(l))-vec2(${NX / 2}.,${NY / 2}.))/w.zw;z+=clamp((1.-max(a.x,a.y))*2.6,0.,1.);}return z;}
float shines(vec2 d){float z=${LIT[0] - 1}.;for(int i=0;i<${LIT.length};i++){vec4 w=uDark[i];vec2 a=abs(w.xy+d*exp2(float(i+${LIT[0]}))-vec2(4.,3.))/w.zw;z+=clamp((1.-max(a.x,a.y))*2.6,0.,1.);}return z;}
vec4 sky(int i,vec2 d){vec4 w=uDay[i];vec2 q=w.xy+d*exp2(w.w),e=abs(q-vec2(4.,3.))/vec2(3.98,2.98);float k=clamp((1.-max(e.x,e.y))*6.,0.,1.)*w.z;return k>0.?vec4(textureLod(uSky,vec3(q/vec2(8.,6.),float(i)),0.).rgb,k):vec4(0.);}
// Yesterday from space, as fine as a pixel asks. The sun in the sea lies elsewhere for the other satellite: of the two the darker one is true.
vec4 yesterday(vec2 d,float want,float glare){
  vec4 a=sky(0,d);float k=1.;if(glare>0.){vec4 b=sky(1,d);float x=dot(a.rgb,L),y=dot(b.rgb,L);k=mix(1.,(y+.012)/(x+.012),glare*b.a*smoothstep(-.01,.05,x-y));}
  for(int i=2;i<${SKY.length};i++){float w=smoothstep(float(i)+2.2,float(i)+3.,want);if(w<=0.)break;vec4 e=sky(i,d);a=mix(a,vec4(e.rgb,1.),e.a*w);}
  return vec4(a.rgb*k,a.a);
}
float white(vec3 c){float lo=min(c.r,min(c.g,c.b)),hi=max(c.r,max(c.g,c.b));return clamp((lo-.27)*1.5,0.,1.)*clamp((.34-(hi-lo)/(hi+.004))*5.,0.,1.);}
// A town's lamps, each its own, as large as a pixel wants them: their mean is one.
float dots(vec2 q){vec2 i=floor(q),f=fract(q)-.5;float h=h1(i),b=h*h*h;vec2 c=(vec2(h1(i+7.3),h1(i+2.9))-.5)*.62;return b*exp(-dot(f-c,f-c)*30.)*38.;}
float lamps(vec2 m,float px){float z=log2(max(px,.5)*3.4),k=floor(z);return mix(dots(m/exp2(k)),dots(m/exp2(k+1.)+31.),z-k);}
#endif
vec3 evening(float s){return mix(mix(vec3(1.,.42,.16),vec3(.62,.60,.60),smoothstep(-.10,.09,s)),vec3(.26,.52,1.),smoothstep(.05,.30,s));}
vec3 stars(vec3 d){
  vec3 a=abs(d);vec2 q=a.x>a.y&&a.x>a.z?d.yz/a.x:a.y>a.z?d.xz/a.y:d.xy/a.z;q*=210.;vec2 i=floor(q),f=fract(q)-.5;
  float h=h1(i+floor(a*3.).xy*17.),m=pow(h1(i+3.7),7.);vec2 c=(vec2(h1(i+1.3),h1(i+2.1))-.5)*.7;
  return step(.80,h)*m*smoothstep(.15,.0,length(f-c))*mix(vec3(1.,.86,.7),vec3(.75,.86,1.),h1(i+5.))*1.5;
}
void main(){
  vec2 q=(p+uLens.zw)*uLens.xy;vec3 d=normalize(uCam*vec3(q,-1.));
  float b=dot(uEye,d)+d.z,c=dot(uEye,uEye)+2.*uEye.z,h=b*b-c,up_=c/(1.+sqrt(1.+c));
  float miss=-h/(1.+sqrt(max(1.-h,0.))),limb=b<0.?clamp(.5-miss/(uPx*max(-b,1e-6)),0.,1.):0.; // the limb is a pixel wide wherever one looks from
  vec3 col=vec3(0.),top=normalize(uEye+vec3(0.,0.,1.)-d*min(b,0.));
  // The air over the limb.
  float sunTop=dot(top,uSun),thick=mix(.0017,.0065,smoothstep(.02,.5,up_)),high=b<0.?max(miss,0.):up_,day=smoothstep(-.20,.22,sunTop),over=exp(-max(b,0.)*7.);
  vec3 tint=evening(sunTop),blue=mix(vec3(.30,.44,.78),vec3(.24,.50,1.),smoothstep(-.02,.3,sunTop));
  float glow=exp(-high/thick)*.78*over,upper=exp(-high/(thick*3.6))*.17*over,ahead=max(dot(d,uSun),0.),fwd=pow(ahead,24.);
  float band=(high-.0135)*mix(1.,.7,smoothstep(.05,.6,up_));
  col=(vec3(.018,.030,.018)*mix(1.,.4,smoothstep(.03,.35,up_))*exp(-band*band*9e4)*smoothstep(.008,.05,up_)+vec3(.0030,.0058,.0110)*exp(-high*70.))*(1.-day)*over;
  col+=stars(d)*(1.-clamp(glow*3.+day*upper*8.,0.,1.))+(mix(blue,tint,smoothstep(0.,1.,glow*1.5))*glow+blue*upper)*day*(1.+3.*fwd);
  col+=vec3(1.,.90,.74)*(smoothstep(.99990,.99997,ahead)*40.+pow(ahead,6000.)*5.+pow(ahead,700.)*.55+pow(ahead,70.)*.045)*(1.-limb);
  if(limb>0.){
    float t=c/(-b+sqrt(max(h,0.)));vec3 P=uEye+d*t,n=normalize(P+vec3(0.,0.,1.));
    float sd=P.z*uAt.x+P.y*uAt.y,s=clamp(uAt.x+sd,-.9963,.9963),w=clamp(sd/(1.-s*uAt.x),-.999,.999),lat=sqrt(1.-s*s);
    vec2 dm=vec2(atan(P.x,(1.+P.z)*uAt.y-P.y*uAt.x),abs(w)<.002?-w:-.5*log((1.+w)/(1.-w)))/TAU,uv=uAt.zw+dm;
    float up=dot(n,uSun),view=max(dot(n,-d),.012);
    // A pixel lies on the ground as a long oval: four looks along it, as fine as it is wide.
    vec3 pole=vec3(0.,uAt.y,uAt.x),east=normalize(cross(pole,n)),north=cross(n,east),along=d-n*dot(d,n);
    float wide=t*uPx/(TAU*lat),long_=min(wide/view,wide*14.);vec2 ax=normalize(vec2(dot(along,east),-dot(along,north))+1e-9)*long_;
    float want=-log2(max(wide,long_*.22)*256.)+.15;
    vec3 land=lin(marble(cubic(uWorld,uv,max(0.,2.6-want)).rgb));
#ifdef WHOLE
    float z=min(min(want,uTop.x),reach(dm));if(z>${LAND - 1}.){int l=int(max(floor(z),${LAND}.));float f=z<${LAND}.?0.:fract(z);vec3 a=vec3(0.);
      for(int i=0;i<4;i++){vec2 e=dm+ax*(float(i)*.25-.375);a+=tile(l,e)*(1.-f);if(f>0.)a+=tile(l+1,e)*f;}
      land=mix(land,lin(a*.25),clamp(z-${LAND - 1}.,0.,1.));}
#endif
    float polar=smoothstep(.978,.9975,abs(s)+.004*sin(P.x*7.)+.003*sin(P.y*17.));land=mix(land,vec3(.70,.78,.86)*(s<0.?1.:.55),polar);
    // Where the sun hardly rises at this time of the year there is snow and cloud, not the summer of the map.
    float winter=smoothstep(.36,.16,lat*uSeason.y+s*uSeason.x);land=mix(land,vec3(.27,.30,.34)*(.7+.6*textureLod(uGrain,uv*61.,2.).y),winter*.85);
    float low=1.-smoothstep(.03,.32,up),leaf=max(land.g-land.r,0.);land+=vec3(.50,-.34,.16)*leaf*mix(1.,.2,uTone.z);float grey=dot(land,L);
    float sea=max(smoothstep(.0,.03,land.b-land.r*1.12),smoothstep(.06,.3,(land.b-.82*land.g)/(land.g+.002))*smoothstep(.12,.05,land.g)*step(land.r,land.g))*(1.-polar);
    // Water has the colour of its depth and, from low, of the sky; land seen through all that air is olive and grey, and wins its colour as one comes near.
    land=mix(mix(vec3(grey),land,mix(.78,1.14,uTone.z))*mix(vec3(1.06,.97,1.04),vec3(1.),uTone.z),mix(vec3(.0034,.0155,.046),land*vec3(.42,.62,.86),mix(.12,.66,smoothstep(.45,.9,uTone.z))),sea);
    vec3 sunTint=mix(vec3(1.18,.56,.22),vec3(1.,.97,.92),smoothstep(-.01,.28,up));
    float direct=smoothstep(-.015,.06,up)*(.12+.88*up),sky_=smoothstep(-.16,.10,up),cloud=0.,relief=0.;
    float noon=lat*uSeason.y+s*uSeason.x;
    // Yesterday: all of it from space; then the land under it comes through, and last the clouds part, the thin ones first.
#ifdef WHOLE
    if(uTop.w>0.){
      // Two passes of the satellite, a hundred minutes apart, meet in a straight cut: where there is cloud it is torn as clouds are; land and coasts stay where they lie.
      float lone=sea*smoothstep(.78,.92,noon);vec2 dw=dm+(textureLod(uGrain,uv*40.,log2(max(max(wide,long_*.4)*40.*256.,1.))).xy-.5)*.0044;vec4 y=yesterday(dm,want,lone),torn=yesterday(dw,want,lone);
      y=mix(y,torn,smoothstep(.03,.28,max(white(y.rgb),white(torn.rgb)))*torn.a);y.a*=smoothstep(.15,.34,noon);
      if(y.a>0.){
        float a=white(y.rgb),gone=(1.-uTop.w)*1.2,g=(textureLod(uGrain,uv*431.,log2(max(max(wide,long_*.4)*431.*256.,1.))).x-.5)*.5,k=y.a*max(smoothstep(.25,.95,uTop.w),smoothstep(gone-.34,gone+.12,a+g*a*(1.-uTop.w))*smoothstep(0.,.14,uTop.w));
        vec3 c_=lin(y.rgb);c_=c_*3.3/(1.+2.3*c_)/3.75*mix(1.,.42+.58*smoothstep(.40,.99,dot(y.rgb,L)),a)+vec3(.0010,.0042,.0125)*sea*(1.-a);
        // A low sun shows how high they stand.
        if(up<.6&&a>.02){vec2 to=vec2(dot(uSun,east),-dot(uSun,north))/(TAU*lat);int i=want>5.6?3:2;vec4 u=sky(i,dw),v=sky(i,dw-to*.0016);relief=clamp(dot(u.rgb-v.rgb,L),-.3,.3)*min(u.a,v.a)*a*k*smoothstep(.6,.1,up);}
        land=mix(land,c_,k);cloud=a*k;direct=mix(direct,smoothstep(-.03,.10,up)*(.40+.60*up),cloud);
      }
    }
#endif
    land*=uTop.z;
    vec3 surf=land*(sunTint*direct*max(1.+2.4*relief,.2)+vec3(.52,.72,1.)*.075*sky_)*3.75;
#ifdef WHOLE
    if(uSeason.w>0.){float dim=0.,rag=(textureLod(uGrain,P.xy*6371./14.,2.).r-.5)*.9;for(int i=0;i<int(uSeason.z);i++){vec2 g=(P.xy*6371.-uShade[i].xy)/uShade[i].z;dim=max(dim,smoothstep(1.25,.55,length(g)+rag));}surf*=1.-uSeason.w*dim;}
#endif
    vec3 half_=normalize(uSun-d);float nh=max(dot(n,half_),0.);sea*=1.-min(cloud*2.,1.);
    surf+=sea*mix(sunTint,vec3(1.),.55)*(pow(nh,130.)*.30+pow(nh,18.)*.045)*smoothstep(0.,.2,up)*uTop.z;
    float dark=smoothstep(.03,-.12,up);
    if(dark>0.){                                                         // moonlight, and the lamps
      float lum=textureLod(uNight,uv,max(0.,2.6-want)).r;
#ifdef WHOLE
      float zl=min(min(want-.4,uTop.y),shines(dm));if(zl>${LIT[0] - 1}.){int l=int(max(floor(zl),${LIT[0]}.));float f=zl<${LIT[0]}.?0.:fract(zl),a=0.;
        for(int i=0;i<2;i++){int k=min(l+i,${LIT.at(-1)});a+=textureLod(uLit,vec3((uDark[k-${LIT[0]}].xy+dm*exp2(float(k)))/vec2(8.,6.),float(k-${LIT[0]})),0.).r*(i==0?1.-f:f);}
        lum=mix(lum,a,clamp(zl-${LIT[0] - 1}.,0.,1.));}
#endif
      lum=max(lum-.05,0.)*1.12;float town=pow(lum,1.8),way=0.,known=0.,fine=smoothstep(6.3,8.1,want);
      // Where the light stands: on the streets there are, thinner threads the farther one is; between them single lamps.
#ifdef WHOLE
      if(fine>0.){
        for(int i=0;i<${WAYS.length};i++){vec4 g=uWay[i];vec2 u=g.xy+dm*g.z,e=abs(u-.5);float k=smoothstep(.5,.40,max(e.x,e.y))*g.w;if(k<=0.)continue;
          float lod=log2(max(wide,long_*.42)*g.z*2048.);way=mix(way,textureLod(uStreet,vec3(u,float(i)),max(lod,0.)).r*exp2(clamp(lod,0.,3.)*.62),k*(i==0?1.:smoothstep(4.2,2.4,lod)));known=max(known,k);}
        vec2 m=P.xy*6371000.;float spark=lamps(m,sqrt(wide*long_)*TAU*lat*6371000.);
        town=town*mix(1.,mix(.40+.60*spark,.20+.26*spark+2.7*way,known),fine)+fine*known*way*(.010+.10*lum);
      }
#endif
      float hue=(textureLod(uGrain,P.xy*6371./26.,1.5).x-.5)*.9;
      surf+=dark*(land*vec3(.075,.105,.16)+vec3(.0008,.0013,.0024)+mix(vec3(1.,.46,.14),vec3(1.,.77,.47),clamp(town*.55+hue*fine+.12,0.,1.))*town*mix(2.3,1.55,uTone.z))*(1.-.75*cloud);
    }
    // The air between, thicker toward the limb.
    float path=pow(1.-view,3.2),facing=pow(max(dot(normalize(along+1e-6),normalize(uSun-n*up)),0.),2.);
    vec3 veil=mix(mix(blue,vec3(.33,.45,.72),.6*low),tint,max(smoothstep(.7,1.,path),.75*low*facing*smoothstep(.12,.7,path)));
    col=mix(col,mix(surf,veil*(.34+.52*path)*smoothstep(-.18,.22,up)*(1.+3.*fwd*path)+dark*vec3(.0036,.0066,.0130),(.022+.978*path)*mix(1.,.55,uTone.z)),limb);
  }
  col*=uTone.x;
  // Under the words the light is held back where it is bright; the dark stays as it is.
  vec2 at=vec2(p.x*uLens.x/uLens.y,p.y),r=max(abs(at-vec2(-1.02,-.18))-vec2(.62,.42),0.)/vec2(.95,.60);
  float k=uTone.y*exp(-dot(r,r)*2.2),lum=dot(col,L);col*=mix(1.,.16/(.16+lum),k);
  col=1.-exp(-col*1.25);col=pow(max(col,0.),vec3(1./2.2));
  o=vec4(col+(h1(gl_FragCoord.xy+uTone.w)+h1(gl_FragCoord.xy+uTone.w+71.7)-1.)/255.,1.);
}`;

/** The streets of a tile, drawn as light into their window; the brighter of two counts. uTile: its place in the window, in texels, how large it is, how much the single lamps show. */
export const STREET_V = /* glsl */ `#version 300 es
layout(location=0) in vec4 aLine;layout(location=1) in float aLight;uniform vec4 uTile;out vec2 vAt;out float vLight;
void main(){vec2 a=uTile.xy+aLine.xy*uTile.z,b=uTile.xy+aLine.zw*uTile.z,d=b-a;float l=length(d),w=mix(1.,1.9,aLight),e=float(gl_VertexID&1)*2.-1.,s=float(gl_VertexID>>1);d=l>0.?d/l:vec2(1.,0.);
vAt=vec2(e*(w+.6)/w,s*l);vLight=aLight;gl_Position=vec4((mix(a-d*w*.5,b+d*w*.5,s)+vec2(-d.y,d.x)*e*(w+.6))/1024.-1.,0.,1.);}`;
export const STREET = /* glsl */ `#version 300 es
precision highp float;in vec2 vAt;in float vLight;uniform vec4 uTile;out vec4 o;
void main(){o=vec4(vLight*exp(-vAt.x*vAt.x*2.)*mix(1.,.62+.38*cos(vAt.y*1.5),uTile.w));}`;
