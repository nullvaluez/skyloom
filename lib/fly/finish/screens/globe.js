import { Matrix3, NormalBlending, Vector2, Vector3, Vector4 } from 'three';
import { solarPosition } from '../../sun-model.js';
import { Quad } from '../image/quad.js';
import { GlobeTiles, LOW, TOP, toMap } from './globe-tiles.js';

/**
 * The whole Earth, lit by the sun of this minute: one full-screen ray against a sphere, so the limb is exact at any
 * height. Lengths are Earth radii; x toward longitude 90 E, y the north pole, z toward longitude 0.
 */
const RAD = Math.PI / 180;
const TWO_PI = 2 * Math.PI;
export const EARTH_M = 6371000;

export function onSphere(lat, lon, out = new Vector3()) {
  const c = Math.cos(lat * RAD);
  return out.set(c * Math.sin(lon * RAD), Math.sin(lat * RAD), c * Math.cos(lon * RAD));
}
export const latLon = (p) => [Math.asin(Math.min(1, Math.max(-1, p.y / p.length()))) / RAD, Math.atan2(p.x, p.z) / RAD];

/** Where the sun stands overhead now. */
export function sunOver(ms, out) {
  const { decl, H } = solarPosition(0, 0, ms);
  return onSphere(decl / RAD, -H / RAD, out);
}

const FRAGMENT = /* glsl */ `
precision highp sampler2DArray;
uniform vec3 uEye,uSun;uniform mat3 uCam;uniform vec4 uLens;              // tan half fov x and y, off-centre x and y
uniform sampler2D uWorld,uNight,uCloud,uLandShare,uLitShare;uniform sampler2DArray uLand,uLit;
uniform vec4 uLandAt[${TOP - LOW + 1}],uLitAt[5];uniform vec2 uTiles;       // windows: first tile x, y, -, tiles round the world; tiles of a window
uniform vec3 uFrom,uTo;uniform vec4 uRoute;                              // the way: drawn 0..1, angle, on, width in pixels
uniform float uVeil,uAlpha,uTime,uClose,uSeen,uGain;uniform vec4 uTone;uniform vec3 uLook;uniform vec2 uClouds; // uClose: 1 near enough to see the streets of a town; uTone: exposure, and the dark toward the left edge: from, to (0..1), how much; uLook: the point one looks at; uClouds: 1 from far, 0 from near, and how far they have come
const float PI=3.14159265;
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
// One zoom of a stack of windows: its colour, and how far it is there, less toward an edge with something beyond.
vec4 tile(sampler2DArray maps,sampler2D shares,vec4 r,int layer,vec2 uv){
  if(r.w<=0.)return vec4(0.);
  vec2 at=uv*r.w-r.xy;at.x=mod(at.x,r.w);
  if(at.x>uTiles.x||at.y<0.||at.y>uTiles.y)return vec4(0.);
  float share=texelFetch(shares,ivec2(mod(floor(at)+r.xy,uTiles))+ivec2(0,layer*int(uTiles.y)),0).r;
  vec2 a=at,b=uTiles-at;if(r.w<=uTiles.x)a.x=b.x=9.;if(r.y<=0.)a.y=9.;if(r.y+uTiles.y>=r.w)b.y=9.;
  vec2 in_=floor(at)+clamp(fract(at),.5/256.,1.-.5/256.);                 // never into the neighbour's place, which may hold a picture from elsewhere
  return vec4(textureLod(maps,vec3((in_+r.xy)/uTiles,float(layer)),0.).rgb,share*smoothstep(.02,.9,min(min(a.x,b.x),min(a.y,b.y))));
}
// The Earth by day at a zoom, from the finest that is there down to the whole world. Two sources, brought to one brightness.
vec3 landAt(vec2 uv,vec2 gx,vec2 gy,float zoom){
  zoom=min(zoom,${TOP}.);vec4 sum=vec4(0.);float top=ceil(zoom);
  for(int i=0;i<6;i++){
    float z=top-float(i);if(z<${LOW}.||sum.a>.995)break;
    int l=int(z)-${LOW};vec4 t=tile(uLand,uLandShare,uLandAt[l],l,uv);
    float a=t.a*(i==0?smoothstep(0.,1.,zoom-top+1.):1.)*(1.-sum.a);
    sum+=vec4(t.rgb*(z<8.?1.256:1.-.045*(11.-z)),1.)*a;
  }
  return lin(sum.rgb+textureGrad(uWorld,uv,gx,gy).rgb*1.256*uSeen*(1.-sum.a));
}
float litAt(vec2 uv,vec2 gx,vec2 gy,float zoom){
  zoom=min(zoom,8.);vec2 sum=vec2(0.);float top=ceil(zoom);
  for(int i=0;i<5;i++){
    float z=top-float(i);if(z<4.||sum.y>.995)break;
    int l=int(z)-4;vec4 t=tile(uLit,uLitShare,uLitAt[l],l,uv);
    sum+=vec2(t.r,1.)*t.a*(i==0?smoothstep(0.,1.,zoom-top+1.):1.)*(1.-sum.y);
  }
  float l=sum.x+textureGrad(uNight,uv,gx,gy).r*uSeen*(1.-sum.y);
  return pow(max(l-.05,0.)*1.12,2.2);
}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 stars(vec3 d){
  vec3 a=abs(d);vec2 p=a.x>a.y&&a.x>a.z?d.yz/a.x:a.y>a.z?d.xz/a.y:d.xy/a.z;p*=190.;vec2 i=floor(p),f=fract(p)-.5;
  float h=hash(i+floor(a*3.).xy*17.),m=pow(hash(i+3.7),9.);vec2 o=(vec2(hash(i+1.3),hash(i+2.1))-.5)*.7;
  return step(.86,h)*m*smoothstep(.13,.0,length(f-o))*mix(vec3(1.,.86,.7),vec3(.75,.86,1.),hash(i+5.))*1.4;
}
// Streets by night, for a map of square cells: a district has its own direction, and a street that is one from afar is an
// avenue from near. Three spacings at a time, 5 to 32 pixels apart, the finest just coming in: nothing jumps as one falls.
float streets(vec2 uv,vec2 gx,vec2 gy){
  vec2 c=uv*3072.,i=floor(c),f=c-i,who=i;float least=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 n=i+vec2(x,y),d=vec2(x,y)+.15+.7*vec2(hash(n+.31),hash(n+7.7))-f;float l=dot(d,d);if(l<least){least=l;who=n;}}
  float a=hash(who+2.9)*1.5708,ca=cos(a),sa=sin(a);mat2 R=mat2(ca,-sa,sa,ca);
  float px=max(length(gy),length(gx)*.5),scale=-log2(px*16.),o=floor(scale),sum=0.;vec2 p=R*uv;p+=sin(p.yx*vec2(8200.,9700.)+who.x)*3.2e-5; // and no street is quite straight
  vec2 w=max(vec2(length(vec2(ca*gx.x+sa*gx.y,ca*gy.x+sa*gy.y)),length(vec2(-sa*gx.x+ca*gx.y,-sa*gy.x+ca*gy.y))),1e-9);
  for(int j=0;j<3;j++){
    float k=exp2(o+float(j)),share=clamp(1.-(float(j)-scale+o)*.5,0.,1.);vec2 q=p*k,n=floor(q+.5),d=abs(q-n)/(w*k);
    if(j>0)d+=99.*(1.-mod(n,2.)); // the others were drawn a spacing coarser
    vec2 on=vec2(hash(vec2(n.x,floor(q.y*.5))+k*.01),hash(vec2(n.y+.5,floor(q.x*.5))+k*.01));
    vec2 l=exp(-d*d*.8)*(.05+1.35*on*on*on*on);sum+=share*(l.x+l.y);
  }
  return sum*(.4+1.2*hash(who+8.1));
}
// Lamps, one a cell of a few pixels at most. many: how full the cells are, 0..1.
vec3 lamps(vec2 at,vec2 w,float many){
  vec2 i=floor(at),f=fract(at)-.5;float h=hash(i+.7),on=step(h,many);
  vec2 o=(vec2(hash(i+3.1),hash(i+5.3))-.5)*.56;float d=length((f-o)/w);
  float bright=.2+4.5*pow(hash(i+9.2),6.),tint=hash(i+12.4);
  return on*bright*exp(-d*d*.9)*(tint<.66?vec3(1.,.66,.31):tint<.92?vec3(1.,.86,.62):vec3(.80,.90,1.));
}
// Yesterday's clouds: 20 km a dot. Their edges are drawn finer than that by a grain that runs with them, as fine as a pixel can hold.
float soft(vec2 p,float n){p*=n;vec2 i=floor(p),f=p-i,g=f*f*f*(f*(f*6.-15.)+10.);vec4 x=vec4(mod(i.x,n),mod(i.x+1.,n),i.y,i.y+1.);
  return mix(mix(hash(x.xz),hash(x.yz),g.x),mix(hash(x.xw),hash(x.yw),g.x),g.y);}
float sky(vec2 uv,vec2 gx,vec2 gy,float px){
  uv+=(vec2(soft(uv,1024.),soft(uv+.37,1024.))-.5)*.0008;float t=textureGrad(uCloud,uv,gx,gy).r,n=0.,k=1024.,a=1.;
  for(int i=0;i<4;i++){n+=a*(1.-smoothstep(.2,.55,px*k))*(soft(uv+float(i)*.21,k)-.5);k*=2.;a*=.7;}
  return clamp(t+n*.5*smoothstep(.0,.25,t),0.,1.);
}
// The light in the air by the height of the sun: red gold, pale, blue. Straight from gold to blue it would pass through violet.
vec3 evening(float s){return mix(mix(vec3(1.,.42,.16),vec3(.62,.60,.60),smoothstep(-.10,.09,s)),vec3(.26,.52,1.),smoothstep(.05,.30,s));}
void main(){
  vec2 q=(vUv*2.-1.+uLens.zw)*uLens.xy;vec3 d=normalize(uCam*vec3(q,-1.));
  float b=dot(uEye,d),c=dot(uEye,uEye)-1.,h=b*b-c;
  float px=fwidth(q.y);
  // How near the ray passes: the limb is one pixel wide wherever one looks from.
  float near=length(uEye-d*b),limb=clamp((1.-near)/max(px*max(-b,1e-4),1e-7)+.5,0.,1.);
  vec3 col=vec3(0.);
  // Air above the limb: a line in the colour of the hour, blue over it, gone at night. From far it is drawn thicker than it is.
  vec3 top=normalize(uEye-d*min(b,0.));float sunTop=dot(top,uSun),up_=length(uEye)-1.,thick=mix(.0017,.0065,smoothstep(.02,.5,up_));
  float high=b<0.?max(near-1.,0.):up_,airDay=smoothstep(-.20,.22,sunTop),over=exp(-max(b,0.)*7.);
  vec3 airTint=evening(sunTop);
  float glow=exp(-high/thick)*.72*over,upper=exp(-high/(thick*3.6))*.16*over;
  float forward=pow(max(dot(d,uSun),0.),24.);
  vec3 blue=mix(vec3(.30,.44,.78),vec3(.26,.50,1.),smoothstep(-.02,.3,sunTop));
  // By night the air itself glows, a thin band 90 km up, green over amber, as every astronaut has photographed it.
  float band=(high-.0135)*mix(1.,.7,smoothstep(.05,.6,up_));col=vec3(.018,.028,.018)*mix(1.,.3,smoothstep(.03,.35,up_))*exp(-band*band*9e4)*(1.-airDay)*over+vec3(.0030,.0058,.0110)*exp(-high*70.)*(1.-airDay)*over;
  col+=stars(d)*(1.-clamp(glow*3.,0.,1.))+(mix(blue,airTint,smoothstep(0.,1.,glow*1.5))*glow+blue*upper)*airDay*(1.+2.5*forward);
  // The sun itself.
  float disc=dot(d,uSun);col+=vec3(1.,.93,.82)*(smoothstep(.99994,.99997,disc)*30.+pow(max(disc,0.),900.)*.8)*(1.-limb);
  // Outside the branch, for every pixel: at the limb a neighbour that misses the Earth must have a place on it too.
  vec3 p=normalize(uEye+d*(-b-sqrt(max(h,0.)))),n=p;
  float lon=atan(p.x,p.z),s=clamp(p.y,-.99627,.99627);
  vec2 uv=vec2(lon/(2.*PI)+.5,.5-log((1.+s)/(1.-s))/(4.*PI)),gx=dFdx(uv),gy=dFdy(uv);gx.x-=round(gx.x);gy.x-=round(gy.x);
  if(dot(gx,gx)+dot(gy,gy)<=0.){gx=vec2(.002,0.);gy=vec2(0.,.002);}         // on the limb itself some cards have no difference to give
  if(limb>0.&&b<0.){
    float want=-log2(max(length(gx),length(gy))*256.)+.25;               // the zoom whose texels are pixels here
    vec3 land=landAt(uv,gx,gy,want);
    float polar=smoothstep(.978,.9975,abs(p.y)+.004*sin(lon*7.)+.003*sin(lon*17.+1.));land=mix(land,vec3(.70,.78,.86)*(p.y<0.?1.:.55),polar);
    float up=dot(n,uSun),view=max(dot(n,-d),0.),low=1.-smoothstep(.03,.32,up);
    // Water: blue, or, in a photograph of a coast, dark and hardly greener than blue, as no wood is.
    float sea=max(smoothstep(.0,.03,land.b-land.r*1.12),smoothstep(.06,.3,(land.b-.82*land.g)/(land.g+.002))*smoothstep(.12,.05,land.g)*step(land.r,land.g))*(1.-polar),grey=dot(land,vec3(.3,.59,.11));
    land=mix(mix(vec3(grey),land,mix(.90,1.12,uClose)),mix(vec3(.0035,.0140,.042),land*vec3(.45,.60,.80),.42),sea);
    // The sun, red at the edge of the day, and the light of the open sky, blue, which stays a while longer.
    vec3 sunTint=mix(vec3(1.12,.60,.27),vec3(1.,.97,.93),smoothstep(-.01,.26,up));
    float direct=smoothstep(-.015,.06,up)*(.12+.88*up);
    vec3 surface=land*(sunTint*direct+vec3(.52,.72,1.)*.075*smoothstep(-.16,.10,up))*3.1*uGain;
    // Yesterday's clouds, their shadow on the side away from the sun, and a lit and a dark flank.
    float cloud=0.;
    if(uClouds.x*uClouds.y>0.){
      vec3 east=normalize(vec3(p.z,0.,-p.x)),north=cross(p,east);vec2 to=vec2(dot(uSun,east),-dot(uSun,north))/max(up,.12)/(2.*PI*max(length(p.xz),.05));
      float seen=uClouds.y*smoothstep(.02,.14,cos(asin(clamp(p.y,-1.,1.))-asin(uSun.y))); // the satellite saw nothing where the sun did not rise
      float fine=max(length(gx),length(gy)),thick_=sky(uv,gx,gy,fine),flank=sky(uv-to*.0007,gx,gy,fine);float r=(1.-uClouds.x)*.3;
      // As one comes down they part over the place one looks at, along their own edges.
      float gone=.92-.92*smoothstep(0.,.2,uClouds.x)*max(smoothstep(r,r*2.+.05,length(p-uLook)),smoothstep(.8,1.,uClouds.x));
      cloud=smoothstep(.03+gone,.78+gone*.6,thick_)*seen;
      float over_=smoothstep(.03+gone,.78+gone*.6,textureGrad(uCloud,uv+to*.0016,gx,gy).r)*seen;
      surface*=1.-.55*over_*(1.-cloud);sea*=1.-over_;
      vec3 white=(sunTint*direct*(.30+.80*thick_+.9*clamp(thick_-flank,-.3,.3))+vec3(.52,.72,1.)*.10*smoothstep(-.16,.10,up))*1.75*uGain;
      surface=mix(surface,white,cloud);
    }
    vec3 half_=normalize(uSun-d);surface+=sea*(1.-cloud)*mix(sunTint,vec3(1.),.7)*(pow(max(dot(n,half_),0.),110.)*.17+pow(max(dot(n,half_),0.),24.)*.03)*smoothstep(0.,.2,up); // the sun on the sea: a silver sheen, no spot
    // Night: moonlight that shows coast, wood and snow, and the lights people have lit.
    float dark=smoothstep(.03,-.12,up);
    if(dark>0.){
      float lum=litAt(uv,gx,gy,want-.6);
      // From far a pixel holds many towns and the dark between them; from near a town alone, whose middle must not drown.
      float wide_=clamp(log2(length(gy)*3000.)*.5+.5,0.,1.);vec3 lit=mix(vec3(1.,.66,.32),vec3(1.,.72,.40),wide_)*mix(1.15*lum*(.4+.65*lum),4.6*lum,wide_);
      if(uClose>0.){
        vec3 around=landAt(uv,gx,gy,want-2.);
        // The source knows a town, not its streets. The picture by day knows what is water, wood and stone; the streets are laid into it.
        // By day a street is grey and light; water and woods are dark and lean to green, even where the river is brown.
        vec3 mean=.5*(land+around);float mid=dot(mean,vec3(.3,.59,.11)),stands=(grey-dot(around,vec3(.3,.59,.11)))/(mid+.012);
        float green=(mean.g-.5*(mean.r+mean.b))/(mid+.002),paved=smoothstep(.024,.07,mid)*(1.-.95*smoothstep(.26,.55,green))*(1.-smoothstep(.0,.02,mean.b-mean.r))*(.6+.8*smoothstep(-.3,.5,stands));
        float town=pow(clamp(lum*1.25,0.,1.),.75);
        float scale=-log2(max(length(gy),1e-9)*5.),o=floor(scale),part=smoothstep(.15,.85,scale-o);vec2 w=vec2(max(length(gx),1e-9),max(length(gy),1e-9))*exp2(o);
        vec3 points=mix(lamps(uv*exp2(o),w,town*paved),lamps(uv*exp2(o+1.),w*2.,town*paved*.8),part);
        vec3 near_=(mix(vec3(1.,.56,.21),vec3(1.,.72,.40),town*town)*streets(uv,gx,gy)*(.7+1.9*town)*(.55+.9*hash(floor(uv*24576.)))+points*2.2)*town*paved+vec3(1.,.60,.30)*town*town*.007;
        lit=mix(lit,near_,uClose);
      }
      surface+=dark*((mix(vec3(dot(land,vec3(.3,.59,.11))),land,.45)+.010)*vec3(.088,.118,.172)+lit)*(1.-.8*cloud); // by the moon the eye sees shapes, hardly colours
    }
    // The air between, thicker toward the limb: blue, paler under a low sun, gold only where one looks along the ground into it.
    float path=pow(1.-view,3.2),along_=pow(max(dot(normalize(d-n*dot(d,n)),normalize(uSun-n*up)),0.),2.);
    vec3 veil=mix(blue,vec3(.33,.45,.72),.6*low);
    veil=mix(veil,airTint,max(smoothstep(.7,1.,path),.75*low*along_*smoothstep(.12,.7,path)));
    float lit_=smoothstep(-.18,.22,up)*mix(1.,uGain,.4*(1.-path));
    col=mix(col,mix(surface,veil*(.34+.50*path)*lit_*(1.+2.5*forward*path)+dark*vec3(.0036,.0066,.0130),.022+.978*path),limb);
    if(uRoute.z>0.){                                                     // the way from here to there, one amber line on the great circle
      vec3 pole=normalize(cross(uFrom,uTo)),side=normalize(cross(pole,uFrom));float off=abs(dot(p,pole)),along=atan(dot(p,side),dot(p,uFrom));
      float wide=length(vec2(dFdx(dot(p,pole)),dFdy(dot(p,pole))))+1e-9,inside=step(0.,along)*step(along,uRoute.y*uRoute.x);
      float line=clamp(uRoute.w*.5-off/wide+.5,0.,1.)*inside,rim=clamp(uRoute.w*.5+1.6-off/wide,0.,1.)*inside;
      col=mix(col,col*.35,rim*.8*uRoute.z);col=mix(col,vec3(1.,.54,.014),line*uRoute.z);
    }
  }
  col*=uTone.x*mix(1.,smoothstep(uTone.y,uTone.z,vUv.x),uTone.w);
  col=1.-exp(-col*1.25);                                                 // a soft shoulder
  col=mix(col,vec3(.93,.95,.97),uVeil);
  col=pow(max(col,0.),vec3(1./2.2));
  float g=hash(gl_FragCoord.xy+uTime)+hash(gl_FragCoord.xy+uTime+71.7)-1.;
  oColor=vec4((col+g/255.)*uAlpha,uAlpha);
}`;

const OPEN = [1, 0, 1, 0];
/** For a picture with words at its left: bright clouds are no ground for them, and the light falls off toward that side. */
export const besideWords = (w, h) => (w / h > 2.4 ? [0.86, 0.2, 0.5, 0.8] : [0.86, 0, 0.52, 0.8]);

export class Globe {
  constructor(renderer, aspect) {
    this.renderer = renderer;
    this.tiles = new GlobeTiles(renderer, aspect);
    const { tiles } = this;
    this.u = {
      uEye: { value: new Vector3(0, 0, 3) }, uSun: { value: new Vector3(0, 0, 1) }, uCam: { value: new Matrix3() }, uLens: { value: new Vector4(1, 1, 0, 0) },
      uWorld: { value: tiles.world }, uNight: { value: tiles.night }, uCloud: { value: tiles.cloud }, uTiles: { value: tiles.size },
      uLand: { value: tiles.land.maps }, uLandShare: { value: tiles.land.shares }, uLandAt: { value: tiles.land.at },
      uLit: { value: tiles.lit.maps }, uLitShare: { value: tiles.lit.shares }, uLitAt: { value: tiles.lit.at },
      uFrom: { value: new Vector3(0, 0, 1) }, uTo: { value: new Vector3(1, 0, 0) }, uRoute: { value: new Vector4() },
      uVeil: { value: 0 }, uAlpha: { value: 1 }, uTime: { value: 0 }, uSeen: { value: 0 }, uGain: { value: 1 }, uClose: { value: 0 }, uLook: { value: new Vector3(0, 0, 1) }, uClouds: { value: new Vector2() }, uTone: { value: new Vector4(1, 0, 1, 0) },
    };
    this.quad = new Quad('Globe', FRAGMENT, this.u, { transparent: true, premultipliedAlpha: true, blending: NormalBlending });
    this.right = new Vector3();
    this.up = new Vector3();
    this.back = new Vector3();
    this.eye = new Vector3();
    this.clip = new Vector3();
    this.spot = new Vector3();
  }

  /**
   * view: { lat, lon, heightM, tilt, turn, fovDeg, nx, ny } — over which point, how high, how far the look rises from
   * straight down (radians) and toward which bearing, and how far right and up of the middle the point stands (half heights).
   * ahead: { lat, lon, heightM } of the view the pictures are wanted for, when it is not this one.
   */
  aim({ lat, lon, heightM, tilt = 0, turn = 0, fovDeg = 34, nx = 0, ny = 0, ahead = null }, w, h) {
    const { u, right, up, back, eye } = this;
    const at = onSphere(lat, lon, this.at ??= new Vector3());
    const east = right.set(Math.cos(lon * RAD), 0, -Math.sin(lon * RAD));
    const north = up.crossVectors(at, east);
    const st = Math.sin(turn), ct = Math.cos(turn);
    const f = (this.f ??= new Vector3()).copy(north).multiplyScalar(ct).addScaledVector(east, st); // the way the top of the picture points
    const r = (this.r ??= new Vector3()).copy(east).multiplyScalar(ct).addScaledVector(north, -st);
    const height = heightM / EARTH_M;
    // Stand back from the point so that it stays in the middle as the look rises.
    eye.copy(at).multiplyScalar(1 + height * Math.cos(tilt)).addScaledVector(f, -height * Math.sin(tilt));
    back.copy(at).multiplyScalar(Math.cos(tilt)).addScaledVector(f, -Math.sin(tilt)).normalize();
    right.copy(r);
    up.crossVectors(back, right);
    u.uCam.value.set(right.x, up.x, back.x, right.y, up.y, back.y, right.z, up.z, back.z);
    u.uEye.value.copy(eye);
    const t = Math.tan((fovDeg * RAD) / 2);
    this.lens = [(t * w) / h, t, (-nx * h) / w, -ny];
    u.uLens.value.set(...this.lens);
    this.size = [w, h];
    const near = Math.min(1, Math.max(0, Math.log(1.7e6 / Math.max(heightM, 1)) / Math.log(3.2)));
    u.uClose.value = near * near * (3 - 2 * near);
    this.high = heightM;
    this.point = at; // what the eye looks at decides how much light it wants
    this.scale = (2 * t) / (h * this.renderer.getPixelRatio()); // of a pixel, for each unit of distance
    const goal = ahead ?? { lat, lon, heightM };
    this.tiles.look(...toMap(goal.lat, goal.lon), Math.log2(this.texel(goal.lat) / ((goal.heightM / EARTH_M) * this.scale)));
  }

  /** The side of a texel at zoom 0, in radii. */
  texel(lat) { return (TWO_PI * Math.cos(lat * RAD)) / 256; }

  /** How near one may come to a place while a texel of the finest zoom that stands there covers `soft` pixels. */
  reach(lat, soft) { return (EARTH_M * this.texel(lat)) / 2 ** this.tiles.stands / (soft * this.scale); }

  /** A place on the screen in CSS pixels, or null behind the limb. */
  project(lat, lon, out = {}) { return this.projectPoint(onSphere(lat, lon, this.spot), out); }
  /** The same for a point on the sphere. out.face: 1 where one looks straight down on it, 0 at the limb. */
  projectPoint(point, out) {
    const { eye, lens, size } = this;
    const over = point.dot(eye) - 1;
    if (over < 0) return null; // beyond the horizon
    const p = this.clip.copy(point).sub(eye);
    const z = -p.dot(this.back);
    if (z <= 0) return null;
    out.face = over / p.length();
    out.x = ((p.dot(this.right) / z / lens[0] - lens[2]) * 0.5 + 0.5) * size[0];
    out.y = (0.5 - (p.dot(this.up) / z / lens[1] - lens[3]) * 0.5) * size[1];
    return out;
  }

  /** The point of the Earth under a place on the screen, as [lat, lon], or null. */
  under(x, y) {
    const { eye, lens, size } = this;
    const qx = ((x / size[0]) * 2 - 1 + lens[2]) * lens[0], qy = (1 - (y / size[1]) * 2 + lens[3]) * lens[1];
    const d = new Vector3().addScaledVector(this.right, qx).addScaledVector(this.up, qy).sub(this.back).normalize();
    const b = eye.dot(d), h = b * b - eye.lengthSq() + 1;
    return h < 0 || b > 0 ? null : latLon(d.multiplyScalar(-b - Math.sqrt(h)).add(eye));
  }

  route(from, to, drawn, on, width) {
    const { u } = this;
    onSphere(...from, u.uFrom.value);
    onSphere(...to, u.uTo.value);
    u.uRoute.value.set(drawn, u.uFrom.value.angleTo(u.uTo.value), on, width);
  }

  /** tone: [exposure, and the dark toward the left edge: from, to (0..1 of the width), how much]. */
  draw(dt, ms, { alpha = 1, veil = 0, tone = OPEN } = {}) {
    const { u, tiles, renderer } = this;
    tiles.step(dt);
    sunOver(ms, u.uSun.value);
    const el = this.point.dot(u.uSun.value);
    u.uGain.value = 1 + 1.9 * Math.exp(-(((el - 0.03) / 0.16) ** 2));
    this.seen = tiles.shown ? Math.min(1, (this.seen ?? 0) + dt / 0.3) : 0;
    u.uSeen.value = this.seen;
    // From near they would only hide the ground; the sky the game flies in has its own.
    u.uClouds.value.set(Math.min(1, Math.max(0, Math.log(this.high / 2.2e6) / Math.log(3))), 0.96 * tiles.cloudy);
    u.uLook.value.copy(this.point);
    u.uAlpha.value = alpha;
    u.uVeil.value = veil;
    u.uTone.value.set(...tone);
    u.uTime.value = (u.uTime.value + 13.7) % 1000;
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    this.quad.render(renderer, null);
    renderer.autoClear = clear;
  }

  wake() { this.tiles.wake(); }
  dispose() { this.tiles.dispose(); this.quad.dispose(); }
}
