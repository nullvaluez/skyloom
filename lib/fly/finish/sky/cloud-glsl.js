import { LIFE, TILE_M, TOPS_SIZE, WALL } from './cloud-map.js';

/**
 * The cloud field and its light, shared by the march and the light volume.
 * p is in the air frame: x and z in true metres, y in metres above the base.
 * No derivatives in here: inside a loop they make the D3D compiler unroll it.
 */
const [BIG, SMALL, WISP, SOFT] = ['.586', '.593', '.556', '.47']; // the means of the four channels of noise-volume.js
export const SHADE = { size: 256, layers: 32, spanM: 40000 };
const tile = TILE_M.toFixed(1);

export const CLOUD_FIELD_GLSL = /* glsl */ `
uniform highp sampler2D uSkyMap;
uniform highp sampler2D uSkyTops; // the highest top within 700, 2,500 and 5,500 m, how far the cloud dissolves there
uniform highp sampler3D uSkyNoise;
uniform vec4 uSkyLayer; // tallest cumulus (m), its cover offset (m), the cells' cover offset (m), their height (m, 0 = none)
uniform vec4 uSkyLean;  // lean downwind (m a metre), highest cloud (m), slow rise of the billows (m)
uniform vec4 uSkyCell[3]; // thunderstorms: middle (x, z), radius of the tower (m), its top above the base (m, 0 = none)
uniform vec4 uSkyAir;   // the eye in the air frame (x, z), and in the light volume's own lattice (x, z), metres
uniform highp sampler2D uSkyLand; uniform vec4 uSkyLandAt; // the height of the land (m above the sea); the eye in it (uv), 1 / its width (m), the bases above the sea (m)
uniform float uSkyAlps; // 1 among mountains, 0 where the land is flat and nobody asks
uniform vec2 uSkyScrap; // loose shreds under the bases, for an eye just below them: how many (0 none), how low they hang (m under the bases, below 0)
uniform vec4 uSkyAnvil;   // the way the wind up there blows (x, z), how wide an anvil spreads against its tower's radius, 1 = there are any
const float SIGMA=.055; // extinction per metre
// Of the last sample: metres inside (negative = safe distance to the next cloud), crown (1) or crease (0), the fine and
// the widest cells alone, how much body the whole cloud has (0 a scrap, 1 a tower), how high in it this is (0..1), whether rain falls out of it,
// how near the outline of the whole cloud it stands (1 there, 0 in the middle).
float cInside,cCrown,cFine,cWide,cBody,cHigh,cWet=0.,cRim=0.;
// Set by the march: metres the small ones among the far clouds are taken in (all of them, and the great ones stood there as pillars), how high the base stands here when that is known (else -1), how much of the finest grain is worth its price.
float cThin=0.,cLift=-1.,cGrain=1.,cLife=0.;
vec4 cOver; // of a sample in clear air: over what height (m) nothing stands within 700, 2,500 and 5,500 m, and how far the next storm is
// How far a ray gets before anything can stand in its way, as long as it runs above all tops round it. y: its height, slope: how it climbs, slim: what it loses to its own width.
float skyOver(float y,float slope,float slim){
  vec3 up=y-cOver.xyz,way=vec3(640.,2400.,5300.)-slim;
  vec3 go=mix(vec3(0.),slope<-1e-4?min(way,up/-slope):way,greaterThan(up,vec3(0.)));
  return min(cOver.w,max(go.x,max(go.y,go.z)));
}
// Metres inside a heap; lean: how steep its top is there (cloud-map.js).
float skyDome(float h,float d,float tall,float rim,float lean){
  // Its wall leans back with height: a cloud has shoulders, not the side of a cliff.
  float q=clamp(d/rim,0.,1.),v=h/tall,up=(tall*pow(q,${WALL.bend})-h)*lean;
  float side=v<1.?d-rim*pow(max(v,0.),1.667):-length(vec2((h-tall)*.7,max(0.,rim-d)));
  float n=length(vec2(up,side))+.001;
  if(up>0.&&side>0.)return up*side/n;
  if(up>0.||side>0.)return min(up,side);
  // Round its foot a cloud wears a torn skirt: from its wall out to 380 m the distance is taken too small on purpose, and the
  // noise grows scraps there. Everywhere it would be a sheet of scraps at base height over the whole sky.
  return -mix(n,up*side/n,(1.-smoothstep(-70.,0.,side))*smoothstep(-380.,-80.,d));
}
// Metres inside a thunderstorm: a broad tower with lumps of its own that flares under its lid into an anvil, and lower ones round its foot.
float skyStorm(vec3 p,out float tall,out float sheet){
  float best=-1e5;tall=0.;sheet=0.;
  for(int i=0;i<3;i++){
    vec4 c=uSkyCell[i];if(c.w<=0.)continue;
    vec2 q=p.xz-c.xy,w=uSkyAnvil.xy;float v=clamp(p.y/c.w,0.,1.),wide=uSkyAnvil.z*c.z,own=float(i);
    // Far from its tower and its anvil a quick bound is enough: a little less than the way there.
    float off=length(q),most=max(2.7*c.z-off,min((1.42*wide-off)*.45,(p.y-.76*c.w)*.8))+350.;
    if(most<-600.){best=max(best,most);continue;}
    q=vec2(dot(q,w),dot(q,vec2(-w.y,w.x))); // x downwind
    vec2 t=q-vec2(c.w*.10*v,0.),n=t/max(length(t),1.);
    float lump=.16*(n.x*n.x-n.y*n.y)*sin(v*8.+own*2.+1.)+.24*n.x*n.y*cos(v*6.-own);
    float body=min(c.z*(1.04-.30*v+.55*smoothstep(.66,.97,v)+lump)-length(t),(c.w*1.03-p.y)*.7);
    // Lower heads round its foot, each a dome: how far out it stands (x, z), its width, its height.
    vec3 high=c.w*vec3(.62+.05*own,.40,.48-.06*own),h=clamp(p.y/high,0.,1.),round_=sqrt(1.-h*h),top=(high-p.y)*.6;
    body=max(body,min(.80*c.z*round_.x-length(q-c.z*vec2(-1.20,.62)),top.x));
    body=max(body,min(.60*c.z*round_.y-length(q-c.z*vec2(-1.95,-.30)),top.y));
    body=max(body,min(.58*c.z*round_.z-length(q-c.z*vec2(.25,-1.28)),top.z));
    // The anvil: nearly flat above, its underside climbing outward from the tower to a thin edge.
    vec2 e=(q-vec2(wide*.42,0.))/(wide*vec2(1.,.62));
    float r=length(e),lid=c.w*(.975-.03*r),thick=c.w*.19*pow(max(0.,1.-r),.85);
    lid=min((1.-r)*wide*.45,min(lid-p.y,p.y-lid+thick)*.8);
    float k=max(1400.-abs(body-lid),0.)/1400.,d=max(body,lid)+k*k*350.;
    if(d>best){best=d;tall=c.w;sheet=smoothstep(-200.,700.,lid-body);}
  }
  return best;
}
// The base is not one plane over the whole land: it rises and falls by 170 m within ten kilometres and by 90 m within two, or far bases are one ruled line.
float skyLift(vec2 p){p*=6.2831853/${tile};return 105.+80.*sin(p.x*3.+1.3+sin(p.y*2.))*sin(p.y*5.+.7)+45.*sin(p.x*21.+2.*sin(p.y*13.))*sin(p.y*26.+2.*sin(p.x*17.+1.));}
// How a cloud lives here just now, -1 shrinking to 1 grown (cloud-map.js, LIFE).
float skyLife(vec2 p){p*=6.2831853/${tile};return sin(2.4*(sin(p.x*${LIFE.waves[0].toFixed(1)}+sin(p.y*${LIFE.waves[1].toFixed(1)}))+sin(p.y*${LIFE.waves[2].toFixed(1)}+sin(p.x*${LIFE.waves[3].toFixed(1)})))+uSkyLean.w*${((2 * Math.PI * LIFE.turns) / TILE_M).toFixed(9)});}
// The land under a place, over the bases (m). Clouds hang lower on a slope and gather on a ridge; a summit that stands far over them comes through.
float skyLand(vec2 p){return uSkyAlps>0.?textureLod(uSkyLand,uSkyLandAt.xy+(p-uSkyAir.xy)*uSkyLandAt.z,0.).r-uSkyLandAt.w:-1e4;}
// Metres inside the nearest shred, thirty to a hundred metres of torn cloud under and beside a heap, at most one to a cell: the way to the
// next is never shorter than to the cell's wall. They are the one near thing in the sky, so the thing that shows how fast one goes.
float skyScrap(vec3 p,int level){
  const float CELL=260.;vec2 c=floor(p.xz/CELL),f=p.xz/CELL-c;float wall=-12.-CELL*min(min(f.x,1.-f.x),min(f.y,1.-f.y));
  vec4 r=fract(sin(vec4(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3)),dot(c,vec2(419.2,371.9)),dot(c,vec2(73.7,157.3))))*43758.5453);
  vec2 at=(c+.5+.36*(r.xy-.5))*CELL;float many=uSkyScrap.x*smoothstep(-300.,30.,textureLod(uSkyMap,at/${tile},0.).x+uSkyLayer.y)-r.z;if(many<=0.)return wall;
  float R=mix(14.,44.,r.w*r.w)*smoothstep(0.,.1,many)*(1.-smoothstep(620.,860.,distance(at,uSkyAir.xy)));if(R<3.)return wall;
  vec3 q=vec3(p.x-at.x,p.y-mix(uSkyScrap.y+R,-78.-R,fract(r.w*7.3)),p.z-at.y);vec2 w=normalize(uSkyLean.xy+1e-4);
  float d=R-length(vec3(dot(q.xz,w)*.52,q.y*1.5,dot(q.xz,vec2(-w.y,w.x)))),near=d>0.?d:d*.6;
  if(level>0&&d>-1.2*R){vec4 n=textureLod(uSkyNoise,vec3(p.x,p.y-uSkyLean.w,p.z)*(190./${tile})+r.x,0.);near=min(d,.8*R)+R*(1.9*(n.b-.5)+1.1*(n.r-.62));}
  return max(wall,near);
}
// Density 0..1 of a sample that stands for foot metres. level 1: billows, 2: and cauliflower, 3: and the grain and torn rim close by.
// level 0 asks only how far it is to where a cloud may begin: cInside is then never too long.
float skyDensity(vec3 p,float foot,int level){
  float hang=260.*uSkyAlps;cInside=p.y<-hang?p.y+hang-1.:p.y<0.?-1.:uSkyLean.z-p.y-1.;cOver=vec4(1e9);
  if(uSkyScrap.x>0.&&p.y<-70.-hang&&distance(p.xz,uSkyAir.xy)<900.){
    float s=p.y<uSkyScrap.y?p.y-uSkyScrap.y-6.:skyScrap(p,level);cInside=max(cInside,s);
    if(s>0.&&level>0){cCrown=.55;cFine=cWide=.6;cBody=cWet=0.;cHigh=.15;cRim=1.;return .75*smoothstep(0.,16.,s);}
  }
  if(p.y<=-70.-hang||p.y>=uSkyLean.z)return 0.;
  vec2 at=p.xz-p.y*uSkyLean.xy;float land=skyLand(p.xz);
  // Above the tops of all other clouds there are only storms.
  if(cLift<0.||level>2){cLift=skyLift(at)-hang*smoothstep(-640.,-60.,land);cLife=skyLife(at);}
  float ceiling=uSkyLayer.x*1.12+140.,h=p.y-cLift,y=max(h,0.),d=ceiling-p.y-60.,tall=1.,torn=-1.,flat_=0.,wide=1.,edge=1e3;
  vec4 m=vec4(-1e4,-1e4,0.,0.);
  if(p.y<ceiling){
    m=textureLod(uSkyMap,at/${tile},level<1?0.:clamp(log2(foot/90.),0.,1.5));
    // Heat builds the great ones up; a small cloud stays small.
    edge=m.x+uSkyLayer.y+uSkyAlps*(420.*smoothstep(-950.,-200.,land)*(1.-smoothstep(150.,650.,land))-180.*(1.-smoothstep(-1500.,-900.,land)));tall=min(uSkyLayer.x,2300.)*(m.z+.055*exp(-7.*m.z))+max(uSkyLayer.x-2300.,0.)*m.z*m.z;
    // Only what stands grows: where the air is clear it stays clear.
    edge+=${LIFE.m.toFixed(1)}*cLife*smoothstep(-90.,30.,edge);tall*=1.+${LIFE.high.toFixed(2)}*cLife;
    d=skyDome(y,edge-cThin*(1.-smoothstep(.04,.16,m.z)),tall,${WALL.rim}*tall+${WALL.least.toFixed(1)},m.w);
    if(uSkyLayer.w>0.){
      float t=uSkyLayer.w*(.72+.5*clamp(m.y/700.+.5,0.,1.)),e=m.y+uSkyLayer.z-320.*uSkyAlps*smoothstep(-150.,250.,land),s=skyDome(y,e,t,.8*t+90.,.55),k=max(90.-abs(d-s),0.)/90.;
      if(s>d){tall=t;torn=.25;}
      edge=max(edge,e);d=max(d,s)+k*k*22.5;
    }
  }
  if(uSkyAnvil.w>0.){
    float t,f,s=skyStorm(p,t,f);
    if(s>d){tall=t;torn=.8*f;flat_=f;wide=.46;} // it is ten times the size of the others, and so are its lumps
    edge=max(edge,s);d=max(d,s);cOver.w=-s-180.;
  }
  // The drops form at one height in the middle of a cloud; toward its outline, where dry air mixes in, higher up: no base ends as a slab.
  d=min(d,(h-.09*tall*exp2(-.012*max(edge,0.)))*.9+6.);cRim=exp2(-.007*max(edge,0.));
  cWet=max(smoothstep(.12,.42,m.z)*smoothstep(-20.,260.,m.x+uSkyLayer.y),step(6000.,tall));
  cCrown=cFine=cWide=.6;cBody=smoothstep(140.,900.,tall);cHigh=clamp(h/tall,0.,1.);
  float big=min(520.,.46*tall)*(2.-wide)*(1.-.86*flat_),small=min(84.,.30*tall)*(1.-.6*flat_),least=-1e9;
  if(level!=0&&level<3&&d<-180.){cInside=d;return 0.;} // no billow reaches farther out than that
  if(level<1||(level>2&&d<-60.)){
    // The distance knows how high the cloud at this place is, not what stands beside it. As low as the tops round it, the way is only as long
    // as to the nearest edge, or a ray leaps through the wall of a tower.
    if(p.y<ceiling){
      vec3 t=texelFetch(uSkyTops,ivec2(fract(at/${tile})*${TOPS_SIZE.toFixed(1)}),0).rgb*1.2,high=min(uSkyLayer.x,2300.)*(t+.055*exp(-7.*t))+max(uSkyLayer.x-2300.,0.)*t*t;
      high=max(high,uSkyLayer.w*1.22)+330.;cOver.xyz=high; // so much the billows add at most
      // The beam must be sure; the march, whose steps carry a chance, may be bolder: that is a fifth of its cost.
      if(p.y<high.x)least=min(level<1?-60.:-220.,edge+min(.15*high.x+40.,180.));else if(level<1&&p.y<high.y)least=-560.;
    }else cOver.xyz=vec3(ceiling);
    // Nearer than this the billows are asked: what they say is a longer and truer way than any bound.
    if(level<1||d<-420.){cInside=max(d+180.,least);return 0.;}
  }
  if(torn<0.)torn=textureLod(uSkyTops,at/${tile},0.).a;
  float ramp=mix(mix(.75,.5,cBody),1.,smoothstep(.04*tall,.42*tall,h));
  vec3 q=vec3(p.x,p.y-uSkyLean.w,p.z);
  vec4 n=textureLod(uSkyNoise,q*vec3(1.,.78,1.)*(wide*18./${tile})+vec3(.13,.37,.71),clamp(log2(foot*wide/70.),0.,5.));
  // Where it grows, a cloud ends as sharp as a stone; where it dissolves, downwind, at its foot, here and there on a flank, it frays out into veils.
  float low=max(1.-smoothstep(.06,.45,cHigh),(1.-smoothstep(10.,170.,edge))*(1.-smoothstep(200.,600.,h)));
  torn=smoothstep(.24,.90,torn+.16*(1.-cBody)+.42*low+.95*(n.a-${SOFT}));
  torn=max(torn,uSkyAlps*(1.-smoothstep(40.,300.,p.y-land))); // round the rock hang shreds
  float a=mix(mix(n.r,n.b,torn*.55),${BIG},smoothstep(260.,900.,foot)),b=mix(mix(n.g,n.b,torn*.8),${SMALL},smoothstep(55.,190.,foot));
  cCrown=mix(a*.5+b*.5,.67,.8*torn);cWide=a;
  // Far outside its outline a cloud has no loose balls.
  if(a>${BIG})a=mix(a,${BIG},max(.85*(1.-smoothstep(-150.,-25.,d)),.9*smoothstep(-10.,.05*tall+50.,h-tall)));
  float head=1.5*big*ramp*(a-${BIG}),off=head+1.25*small*mix(.6,1.,ramp)*(b-${SMALL});
  // What stands loose outside the body is a scrap of mist, not a ball.
  torn=max(torn,.9*(1.-smoothstep(-46.,-32.,d+head)));
  // Heads swell as far as they like; the clefts between them end before they cut a cloud in two or wear a hole in it.
  d+=(off>0.?off:off/(1.-off/(.8*max(d,0.)+50.)))+(n.a-${SOFT})*mix(105.*(1.-smoothstep(0.,.25*tall,h)),240.,1.-cBody); // a small one is pulled about as a whole: smooth, it was an airship
  float veil=0.,wisp=0.,web=1.;
  if(level>1&&d>-56.&&foot<130.){
    vec4 e=textureLod(uSkyNoise,q.zxy*(104./${tile})+vec3(.21,.57,.93),clamp(log2(foot/6.5),0.,4.));
    float c=mix(mix(e.r,e.b,torn),${BIG},smoothstep(40.,130.,foot)),f=mix(mix(e.g,e.b,torn*.6),${SMALL},smoothstep(9.,28.,foot));
    // Florets sit on the crowns; the clefts are smooth.
    d+=mix(.5,1.15,smoothstep(.40,.78,cCrown))*(min(70.,.16*tall+8.)*mix(.65,1.,ramp)*(c-${BIG})+min(24.,.05*tall+6.)*(f-${SMALL}));
    cCrown=cCrown*.62+c*.26+f*.12;cFine=c;
    // Where it dissolves it is a web of wisps drawn out along the wind, thick in one place and nearly nothing beside it. The questions toward the light do without.
    if(level>2&&torn>.03){
      float s=textureLod(uSkyNoise,q*vec3(30.,64.,88.)/${tile}+vec3(.77,.31,.05),clamp(log2(foot/5.),0.,4.)).b;
      wisp=sqrt(torn)*110.*(s-${WISP});web=mix(1.,2.5*smoothstep(.36,.80,.7*s+.3*e.b),.85*sqrt(torn));
    }
    if(level>2&&cGrain>0.&&foot<3.6&&d>-34.){
      vec4 g=textureLod(uSkyNoise,q.yzx*(664./${tile})+vec3(.47,.19,.83),clamp(log2(foot/.56),0.,4.));
      float w=cGrain*(1.-smoothstep(1.2,3.6,foot));d+=w*(11.*(g.r-${BIG})+7.*(g.b-${WISP}));cFine+=w*.45*(g.b-${WISP});
      // Where a cloud mixes with dry air its rim is torn: a thin veil outside the wall, in places.
      veil=w*.16*smoothstep(.45,.95,g.b)*smoothstep(-26.,-2.,d)*smoothstep(.42,.62,n.a);
    }
  }
  // Under the base plane nothing hangs far: lumps, not a second floor.
  d-=1.7*max(0.,-h);
  cInside=max(d,least);d+=wisp;
  if(d<=0.)return veil;
  // The first drops are small: a cloud is thin at its base and thickest under its heads.
  return max(veil,smoothstep(0.,max(mix(4.,150.,torn),foot*.7),d)*mix(.24,1.,smoothstep(0.,90.+.26*tall,h))*mix(1.,.16,torn)*web);
}
`;

/** Optical depth from a point toward the key light (x) and straight up (y), read from the light volume. */
export const CLOUD_SHADE_GLSL = /* glsl */ `
uniform highp sampler3D uSkyShade;
uniform vec4 uSkyShadeAt; // the eye in the volume (x, z), its floor above the base (m), 1 / its height
vec2 skyShade(vec3 rel){ // x and z from the eye, y above the base
  float up=(rel.y-uSkyShadeAt.z)*uSkyShadeAt.w;
  if(up>=1.)return vec2(0.);
  vec2 t=textureLod(uSkyShade,vec3(uSkyShadeAt.xy+rel.xz/${SHADE.spanM.toFixed(1)},up),0.).rg;t*=t;t*=30./max(1.-t,.004);
  return mix(t,vec2(0.,5.*(1.-clamp(rel.y/uSkyLean.z,0.,1.))),smoothstep(.44*${SHADE.spanM.toFixed(1)},.495*${SHADE.spanM.toFixed(1)},max(abs(rel.x),abs(rel.z))));
}
`;

/**
 * The light, fitted to a path-traced reference in three light situations
 * (.graphics-review/finish/audit/sky/fit2.mjs). Two rules of taste on top: a low
 * sun burns the edges, and the deepest shade turns from orange to mauve, never brown.
 */
export const CLOUD_LIGHT_GLSL = /* glsl */ `
uniform vec3 uSkyKey,uSkySunBase,uSkySunTop,uSkyDome,uSkyGround,uSkyGlow;
uniform highp sampler2D uSkyCity;
uniform vec4 uSkyCityAt; // the eye in the map of city light (uv), 1 / its width (m), night
uniform vec4 uSkyMurk; // how far the eye is inside a cloud, how dark it is in there (0 day .. 1 night), how low the sun is (1 low .. 0 high), how fine the clouds are drawn (0 in the rain of a dark night, where nobody sees it)
uniform vec4 uSkyMood; // low sun, day, stretch of the farthest clouds, strength of the shadow they cast
uniform vec2 uSkyGloom; // how closed the sky is over the land, how much rains out of a deck
// A lit city shines on the clouds above it, amber over rows of houses, nearly white over towers, and on no others; a few hundred metres up it is gone.
vec3 skyCityLight(vec2 rel,float y){
  float v=textureLod(uSkyCity,uSkyCityAt.xy+rel*uSkyCityAt.z,0.).r;
  return mix(vec3(1.62,.90,.36),vec3(1.24,.96,.70),smoothstep(.15,.6,v))*v*v*.17*uSkyCityAt.w*exp(-max(y,0.)*.0021);
}
float skyHG(float mu,float g){return (1.-g*g)/(12.566371*pow(max(1.+g*g-2.*g*mu,1e-4),1.5));}
vec4 skyHG(float mu,vec4 g){return (1.-g*g)/(12.566371*pow(max(1.+g*g-2.*g*mu,1e-4),vec4(1.5)));}
// What of the light hangs only on the angle to the sun: once a ray, before skyLight is asked along it.
float cFace=1.; // set by the march: 1 = open toward the light, 0 = behind a billow of its own
float cTurn=.4; // and how the wall here is turned: 1 = square to the light, 0 = along it, below that away from it
float cSunny=0.; // how far the cloud as a whole lies in the sun here, whatever its own billows shade
vec4 lPhase;  // the four orders of scattering, each weaker and rounder than the last
vec4 lLook;   // the snow of a lit head, how far a face before a low sun is held down, the share of the thin skin, the burning edge
float lBack=0.; // how far one looks at the cloud against a low sun
float cSoft=0.; // how soft its folds are seen: far off the air and what goes through the cloud fill them, by night no eye tells them apart. Sharp, they are cracks and the cloud a rock
float lWrap,lFull,lEdge; // the bright side of the sky round a cloud before it; 1 / what a wall sends back that stands open and square to the light; how fast light dies on its way through a rim
void skyLook(float mu){
  const vec4 ROUND=vec4(1.,.673,.452929,.304821),LESS=vec4(1.,.49,.2401,.117649);
  lPhase=2.032*LESS*mix(skyHG(mu,-.05*ROUND),skyHG(mu,.653*ROUND),.838);
  // A head in the open sun throws light back like snow: this makes crowns the brightest thing there is, and leaves the flanks their shade.
  // With a low sun behind one the eye stands wide open: lit faces sit lower there, or a tower is one white card.
  lLook=vec4(.29*(1.-smoothstep(-.1,.8,mu)),mix(1.,.55,uSkyMurk.z*(1.-smoothstep(-.5,.3,mu))),.7*(.5-.5*mu)+.12,.10*skyHG(mu,.88));
  lBack=smoothstep(.35,.96,mu)*uSkyMurk.z;lWrap=.5+.5*mu;lWrap*=.8*lWrap;lFull=1./(dot(lPhase,vec4(1.))+lLook.x);
  // Against the light a rim burns, but as a fine thread that comes and goes, not as a line drawn round the cloud.
  lEdge=mix(1.,2.1,smoothstep(-.1,.7,mu));
}
vec3 skyLight(float tau,float above,float y){
  // A crease is seen through more cloud than a crown: it is deeper in the light. In the shade, light comes from everywhere and folds go soft.
  float day=uSkyMood.y,open=mix(smoothstep(mix(.31,.40,day),.76,cCrown),.66,max(cSoft,.5*smoothstep(1.5,9.,tau)));tau+=6.*(1.-open)*(1.-open);
  vec3 sun=mix(uSkySunBase,uSkySunTop,clamp(y/uSkyLean.z,0.,1.));float fire=1.-smoothstep(.08,.36,sun.b/max(sun.r,1e-4)); // a sun that touches the horizon
  // A wall takes the light by the angle at which it meets it. The way through the cloud alone does not tell that: it is nothing for all that lies open.
  // By day more so, and at a lower level: the picture's curve bends all that is as bright as white paint to one white, and a cloud has its shape in its shades.
  float lam=exp2(mix(mix(-2.5,-2.,day),mix(1.12,.9,max(day,.25*fire)),smoothstep(mix(-.40,-.30,day),1.02,cTurn)));
  lam=mix(mix(.85,lam,.4),lam,max(cBody,1.-day)); // light goes through a small cloud: it has no dark side
  float night=uSkyMurk.y*uSkyMurk.y;lam=mix(lam,.66,max(.55*cSoft,.72*night));
  vec4 left=exp(-tau*vec4(1.077,.535,.266,.132));float foot=exp(-max(y,0.)*.005),through=exp(-.029*above); // how close to the base, how much sky comes down through it
  float s=dot(lPhase*mix(vec4(lam),vec4(1.),vec4(0.,.2,.4,.6)*mix(1.,.55,day)),left);
  s=s*mix(.7,1.,cBody)+.035*cBody/(1.+.029*tau); // a small cloud has no depth to send light back from
  s*=mix(mix(.46,.9,uSkyMood.x),1.08,smoothstep(0.,.72,cHigh)); // brilliant heads, and a long way down into the shade of the base; a low sun warms the feet
  s+=1.35*lLook.x*lam*mix(left.x,left.z,.7)*mix(.85,1.,cBody);
  s+=.045*cBody*cSunny*(1.-left.x); // a cleft between lit walls is full of their light
  s*=1.-.55*night*(1.-1.25*lWrap); // by night it is a soft dark mass, and only the edge toward the moon is silver
  float hit=s*lFull,crown=mix(mix(.5,.30,day),mix(1.2,1.42,day),open),skin=max(cInside,0.)+6.;
  s*=lLook.y*mix(1.,.45+.55*skin/(skin+55.),lLook.z)*mix(1.,crown,.8)*mix(1.,.88,day);
  // A low sun goes from gold through rose to mauve on its way in, a high one from white to blue.
  float l=dot(sun,vec3(.2126,.7152,.0722));
  vec3 deep=mix(sun,l*vec3(1.05,1.01,.80),uSkyMood.x*(.62-.16*fire)*smoothstep(.55,1.4,hit)); // white with gold in it where it burns
  deep=mix(deep,l*vec3(1.24,.89,.88),uSkyMood.x*.8*(1.-smoothstep(.06,.40,hit)));
  deep=mix(deep,l*vec3(.92,.92,1.36),uSkyMood.x*.9*smoothstep(3.,16.,tau));
  deep=mix(deep,l*mix(vec3(.80,1.,1.32),vec3(.95,1.,1.07),uSkyGloom.x),day*.85*smoothstep(.4,6.,tau)); // under a closed deck there is no blue in the shade
  vec3 light=deep*s*(1.-.45*lBack*smoothstep(1.,5.,tau))+sun*(lLook.w+.16*lBack)*left.x; // against a low sun the body is dark and its edge burns
  // What goes through a cloud dies slowly, not like a beam: against a high sun its rim burns, and from there it darkens toward its middle. As a beam it ended after a hundred metres, and the rest was one dark slab.
  light+=mix(l*vec3(.93,.98,1.09),deep,.3)*.13*max(0.,1./(1.+.10*tau)-exp(-.30*tau))*mix(.25,1.,1.25*lWrap)*crown*day;
  // The bright horizon under a low sun warms the flanks that face it, and wraps the base of whatever stands before it.
  // In the shade of another cloud the bright side of the sky still models it: what faces that is lighter than what turns away, or the shade is a flat patch.
  // Deep in the shade it is a violet grey: orange made dark would be brown. A base sees the whole bright horizon and stays warmer.
  light+=mix(uSkyGlow,dot(uSkyGlow,vec3(.2126,.7152,.0722))*vec3(.96,.95,1.40),mix(.93,.55,foot)*(1.-.9*lBack)*(1.-smoothstep(.02,.22,hit)))*(left.w+lWrap*foot)*crown*mix(.62,1.18,cFace)*(1.-.8*smoothstep(.0,.5,hit))*(1.-.62*lBack);
  // What comes down through a cloud is white, and more of it where the cloud is thin: a base is never one flat blue.
  // Under a deck that is what one sees: rolls, dark where they are deep, with soft light between them.
  light+=sun*(.05*day+.024*uSkyMood.x)*foot*crown*(uSkyLayer.w>0.?1.5/(1.+.055*above):mix(.75,1.5,cRim*cRim)/(1.+.06*above)); // and from the outline light leaks in under it
  // What the sky sends down is grey after so much cloud, and at night next to nothing of it is left under a thick one.
  float dark=uSkyMurk.y,deepIn=1.-through;
  vec3 dome=mix(uSkyDome,dot(uSkyDome,vec3(.2126,.7152,.0722))*vec3(.94,1.,1.12),.85*max(deepIn,.55)*dark);
  // Under the thickest of a great cloud its base is one long soft dark patch: that gives it weight.
  float heavy=cBody*smoothstep(14.,62.,above)*(1.-smoothstep(80.,460.,max(y,0.)))*(uSkyLayer.w>0.?.18+.3*uSkyGloom.y:.56*(1.-cRim));
  heavy=max(heavy,.62*uSkyGloom.y*foot); // and what rains is dark beneath all over
  return (1.-heavy)*(light+(dome*(mix(.25,.045,dark*deepIn)+.26*through)*mix(.74,1.10,cFace)+uSkyGround*(.16*day+.62*exp(-max(y,0.)*mix(.0013,.000275,day))))*crown);
}
`;
