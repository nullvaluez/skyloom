import { Matrix3, Vector2, Vector3, Vector4 } from 'three';
import { getTrueScaleK } from '../../true-scale.js';
import { TwoFromOne, oneTarget } from '../pace/one-target.js';
import { TAG_GLSL } from './chunk.js';
import { bodies, floors, moverClip } from './movers.js';
import { HEAD, Quad } from './quad.js';
import { star } from './star.js';
import { flyView, viewPair } from './view.js';

/**
 * The rebuild (audit/image.md 4.2, 4.3): this frame's samples, a new place in
 * each pixel every frame, are gathered over time into a picture at full size.
 * All positions are relative to the eye, so single precision is enough.
 */
const FRAGMENT = /* glsl */ `
layout(location=1) out vec4 oSide;      // x: how much of the pixel is a moving body; yz: px it went since last frame as the eye travels, packed (native.js unpacks); w: how long there has been a lamp
uniform sampler2D uColor,uTag,uDepth,uPrevDepth,uPrevTag,uHistory,uSide,uCloud,uCloudAt;
uniform vec4 uRes,uPrevRes,uJit;        // render, output px; last render px; jitter now, last
uniform mat3 uM,uV;                     // this frame's view-to-scene, last frame's scene-to-view (linear parts)
uniform float uGrey;                    // scene light that becomes middle grey
uniform vec4 uProj,uPrevProj,uZ,uBend;  // 1/P00 1/P11 P02 P12; P00 P11 P02 P12; C D now, last; eye - bend centre now, last
uniform vec3 uMove,uLayer;              // eye now - eye then; cloud layer: height over the eye, 1 = there is one, 2 = it knows its distance, reactive on
uniform float uMetre;                   // scene units a true metre
uniform vec2 uK;
uniform mat4 uMover[16];                // previous clip from this one, by number
uniform vec4 uCast;uniform vec3 uToSun;   // the player's aircraft from the eye, true metres, and how far its shadow and the way it went reach; towards the light
uniform vec4 uBody[8];uniform float uFloor[8];uniform int uBodies,uStar; // traffic, numbers 8 on: place from the eye, radius squared; ground under it; the number of the one flown beside
uniform float uExposure,uFresh,uLamp,uSwing;    // how early bright light counts for less; no past; how far a lamp outlasts the frames that miss it
uniform vec2 uKeep,uClip,uSlack;             // parked, moving: samples remembered; spread of the neighbours the past may have; slack: player, world, in mid greys
${TAG_GLSL}
#define SELF 99                          // the number of all that moves by itself and says how far it went
#define HASHED 16.                       // from here on: a surface that shows only by its share of the pixel (chunk.js, flyHashed)
#define OUTLINED (id>0&&id<8||id==SELF)
#define RESTS (id==1||id==uStar)            // one's own aircraft and the one beside it stand still on the screen
#define NEARER(a,b) (REVERSED?(a)>(b):(a)<(b))
#define IS_SKY(d) (REVERSED?(d)<=0.:(d)>=1.)

vec3 enc(vec3 c){c=max(c,0.);c/=1.+max(c.r,max(c.g,c.b))*uExposure;return vec3(.25*(c.r+c.b)+.5*c.g,.5*(c.r-c.b),.5*c.g-.25*(c.r+c.b));}
vec3 dec(vec3 y){float t=y.x-y.z;vec3 c=max(vec3(t+y.y,y.x+y.z,t-y.y),0.);return c/max(1.-max(c.r,max(c.g,c.b))*uExposure,1e-4);}
float lz(float x){float q=min(x*x,4.),a=.4*q-1.,b=.25*q-1.;return (1.5625*a*a-.5625)*b*b;} // Lanczos 2, as in FSR2

vec2 lz3(vec2 x){vec2 q=max(abs(x),vec2(1e-4))*3.14159265;return sin(q)/q*sin(q/3.)/(q/3.)*step(abs(x),vec2(3.));}

// The past between its texels, by Lanczos 3: a softer filter, passed through once a frame, leaves nothing finer than three
// pixels. Held inside the four texels round the place, or it would ring. The corners of the 6x6 weigh nothing.
vec3 past(vec2 p,out float seen){
  ivec2 i=ivec2(floor(p-.5)),mx=ivec2(uRes.zw)-1;vec2 f=p-.5-vec2(i),w[5],o[5],a=lz3(f),b=lz3(1.-f);
  vec4 A=texelFetch(uHistory,clamp(i,ivec2(0),mx),0),B=texelFetch(uHistory,clamp(i+ivec2(1,0),ivec2(0),mx),0),
       C=texelFetch(uHistory,clamp(i+ivec2(0,1),ivec2(0),mx),0),D=texelFetch(uHistory,clamp(i+1,ivec2(0),mx),0);
  seen=mix(mix(A.a,B.a,f.x),mix(C.a,D.a,f.x),f.y);
  A.rgb=enc(A.rgb);B.rgb=enc(B.rgb);C.rgb=enc(C.rgb);D.rgb=enc(D.rgb);
  vec3 sum=(A.rgb*a.x+B.rgb*b.x)*a.y+(C.rgb*a.x+D.rgb*b.x)*b.y;float ws=(a.x+b.x)*(a.y+b.y);
  w[0]=lz3(f+2.);w[1]=lz3(f+1.);w[2]=a+b;w[3]=lz3(2.-f);w[4]=lz3(3.-f);
  vec2 c=vec2(i)+.5;o[0]=c-2.;o[1]=c-1.;o[2]=c+b/w[2];o[3]=c+2.;o[4]=c+3.;
  for(int y=0;y<5;y++)for(int x=0;x<5;x++){
    if((x==0||x==4)&&(y==0||y==4)||x==2&&y==2)continue;
    float k=w[x].x*w[y].y;sum+=enc(textureLod(uHistory,vec2(o[x].x,o[y].y)/uRes.zw,0.).rgb)*k;ws+=k;
  }
  return clamp(sum/ws,min(min(A.rgb,B.rgb),min(C.rgb,D.rgb)),max(max(A.rgb,B.rgb),max(C.rgb,D.rgb)));
}

// The share of the body between its texels: a plain mean of four, taken once a frame, would wash the outline out while the body sways.
float heldAt(vec2 h){
  vec2 p=h*uRes.zw-.5,f=fract(p),i=floor(p)+.5,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(1.5*f-2.5),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(.5*f-.5),m=w1+w2,o=i+w2/m;
  #define AT(x,y) textureLod(uSide,vec2(x,y)/uRes.zw,0.).r
  float s=AT(o.x,o.y)*m.x*m.y+AT(i.x-1.,o.y)*w0.x*m.y+AT(i.x+2.,o.y)*w3.x*m.y+AT(o.x,i.y-1.)*m.x*w0.y+AT(o.x,i.y+2.)*m.x*w3.y;
  return clamp(s/(m.x*m.y+(w0.x+w3.x)*m.y+(w0.y+w3.y)*m.x),0.,1.);
}

bool isBody(ivec2 t){float a=texelFetch(uTag,t,0).a;return a>=2.&&a<HASHED||a<0.||REVERSED&&texelFetch(uDepth,t,0).r>=.97;}

// Where the thing under this pixel was last frame: xy in 0..1, z its distance then.
vec3 before(vec2 ndc,float depth,float dist,float far){
  vec3 o=uM*vec3((ndc+uProj.zw)*uProj.xy*dist,-dist);
  if(far<.5){
    vec2 a=o.xz+uBend.xy,b=o.xz+uBend.zw;
    o.y+=uK.x*dot(a,a)-uK.y*dot(b,b);   // this frame's curve of the planet off, last frame's on
    o+=uMove;
  }
  vec3 v=uV*o;
  return vec3((uPrevProj.xy*v.xy/-v.z-uPrevProj.zw)*.5+.5,-v.z);
}

int id;float dist,far,then;vec2 cUv;vec3 was; // of the sample asked for: its body, how far it is, 1 for the sky itself and .25 for a cloud, 1 .. 0 how near it was within its own depth, its place now and last frame
void follow(ivec2 t,float d){
  cUv=(vec2(t)+.5+uJit.xy)/uRes.xy;vec2 ndc=cUv*2.-1.;
  // The cockpit has the nearest slice of depth to itself (mover 2); everybody else carries a number.
  float tag=texelFetch(uTag,t,0).a;id=IS_SKY(d)||tag>=HASHED?0:REVERSED&&d>=.97?2:tag<0.?SELF:clamp(int(tag*.5),0,7);
  dist=uZ.y/(d+uZ.x);far=0.;
  if(id==0&&!IS_SKY(d)&&uBodies>0){
    vec3 at=uM*vec3((ndc+uProj.zw)*uProj.xy*dist,-dist);
    for(int i=0;i<uBodies;i++){vec3 q=at-uBody[i].xyz;if(dot(q,q)<uBody[i].w&&at.y>uFloor[i])id=8+i;}
  }
  if(id>0&&id<16){vec4 p=uMover[id]*vec4(ndc,REVERSED?d:d*2.-1.,1.);was=vec3(p.xy/p.w*.5+.5,p.w*dist);then=p.z/p.w;return;}
  far=IS_SKY(d)?1.:0.;
  // Clouds move against the sky behind them: by their own distance where the pass knows it, else by the height of their layer.
  if(id==0&&uLayer.y>.5&&texture(uCloud,cUv).a<.9){
    vec3 r=uM*vec3((ndc+uProj.zw)*uProj.xy,-1.);bool known=uLayer.y>1.5;
    float c=known?texture(uCloudAt,cUv).y/length(r/vec3(uMetre,1.,uMetre)):clamp(uLayer.x/(abs(r.y)<1e-4?1e-4:r.y),0.,6e4);
    if(c>(known?20.:300.)&&(far>.5||c<dist)){dist=c;far=.25;}
  }
  was=before(ndc,d,dist,far);
  if(id==SELF)was.xy-=flyWayOf(tag)/uRes.zw;
}

void main(){
  vec2 q=vUv*uRes.xy-uJit.xy;ivec2 i0=ivec2(floor(q)),top=ivec2(uRes.xy)-1,own=clamp(i0,ivec2(0),top),di=own;
  vec2 fr=vec2(i0)+.5-q,up=uRes.zw/uRes.xy;
  vec3 cur=vec3(0.),m1=vec3(0.),m2=vec3(0.),lo=vec3(9.),hi=vec3(-9.);
  float wt=0.,gt=0.,d=REVERSED?-1.:2.,d9=d,f9=1.-d,react=0.;ivec2 i9=own;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    ivec2 t=clamp(i0+ivec2(x,y),ivec2(0),top);vec2 o=fr+vec2(x,y);
    vec4 s=texelFetch(uColor,t,0);vec3 c=enc(s.rgb);
    float w=lz(o.x*up.x)*lz(o.y*up.y),g=exp(-.9*dot(o,o));
    cur+=c*w;wt+=w;m1+=c*g;m2+=c*c*g;gt+=g;lo=min(lo,c);hi=max(hi,c);react+=(1.-s.a)*g;
    float z=texelFetch(uDepth,t,0).r;if(NEARER(z,d9)){d9=z;i9=t;}if(NEARER(f9,z))f9=z;if(x*y==0&&NEARER(z,d)){d=z;di=t;}
  }
  // Aircraft and what is behind it are told apart, or each gets a rim of the other: B, G of the body and of the rest; in the end how much of the pixel is body.
  vec4 B=vec4(0.),G=vec4(0.);vec3 G2=vec3(0.);ivec2 ground=own;float shows=0.,all=1e-4;bool brink=f9+uZ.x<.7*(d9+uZ.x)&&isBody(i9);
  if(brink){float zg=REVERSED?2.:-1.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      ivec2 t=clamp(i0+ivec2(x,y),ivec2(0),top);vec2 o=fr+vec2(x,y);float r2=dot(o,o),g=exp(-.9*r2),k=exp(-3.4*r2);vec3 c=enc(texelFetch(uColor,t,0).rgb);all+=k;
      if(isBody(t)){B+=vec4(c,1.)*g;shows+=k;}else{G+=vec4(c,1.)*g;G2+=c*c*g;float q=texelFetch(uDepth,t,0).r;if(NEARER(zg,q)){zg=q;ground=t;}}
    }
    shows/=all;
  }
  m1/=gt;vec3 sd=sqrt(max(m2/gt-m1*m1,0.));react=uLayer.z>.5?clamp(react/gt,0.,1.):0.;
  cur=wt>.05?clamp(cur/wt,lo,hi):m1;

  // Twigs, a fence, a house that fades in: this frame's few samples are chance, so all nine are taken, and what lies behind goes with them.
  bool hash=texelFetch(uTag,i9,0).a>=HASHED;if(hash){d=d9;di=i9;cur=m1;wt=uRes.x*uRes.y/(uRes.z*uRes.w);}
  follow(di,d);
  // Beside a moving body a pixel hangs on to its outline only if it holds some of it; what is all ground goes with the ground.
  bool body=isBody(own)||id>7&&di==own;
  if(!body&&OUTLINED&&texture(uSide,vUv-cUv+was.xy).x<.03)follow(own,texelFetch(uDepth,own,0).r);
  if(brink&&id==0&&G.a>0.){m1=G.rgb/G.a;sd=sqrt(max(G2/G.a-m1*m1,0.));cur=m1;}
  // The cabin says itself how new a pixel is, above 1 in its alpha: a hand that moves, a page that was written again.
  float fresher=id==2?texelFetch(uTag,di,0).a-1.:0.;if(fresher>0.&&fresher<1.)react=max(react,fresher);
  vec2 h=vUv-(cUv-was.xy);
  float n=uFresh>.5||any(greaterThan(abs(h-.5),vec2(.5)))?0.:1.;

  // Something nearer stood there last frame: what the history holds is that, not this. By the share of the four samples round the place.
  if(n>0.&&id!=2){
    vec2 e=h*uPrevRes.xy-uJit.zw-.5;ivec2 p0=ivec2(floor(e)),pt=ivec2(uPrevRes.xy)-1;e-=vec2(p0);float free=0.,front=1e9,edge=id==0||id==SELF?.97*was.z-1.:.985*was.z*min(1.,uZ.y/(d9+uZ.x)/dist)-.3;
    for(int k=0;k<4;k++){ivec2 o=ivec2(k&1,k>>1),w=clamp(p0+o,ivec2(0),pt);float z=uZ.w/(texelFetch(uPrevDepth,w,0).r+uZ.z);
      if(z>=edge||texelFetch(uPrevTag,w,0).a>=HASHED)free+=(o.x==1?e.x:1.-e.x)*(o.y==1?e.y:1.-e.y);else front=min(front,z);}
    // Where the edge of the nearer thing slides on, the picture still holds a line of the two mixed, one a frame, a comb of pencil
    // strokes beside every tower: there all four samples must say so. Where it stands, half of them: a cable is missed by most frames.
    float slid=front<1e8&&(id==0||id==SELF)?smoothstep(.3,1.2,length((before(cUv*2.-1.,d,front,0.).xy-was.xy)*uRes.zw)):0.;
    n=id==1?step(.97,free):smoothstep(.5*slid,.5+.49*slid,free); // the aircraft one sees all day keeps nothing of a cable that crossed it
  }
  // The same inside the cabin, where all four must say so: a hand has gone from here, it is not an edge that trembles.
  if(n>0.&&id==2&&REVERSED){ivec2 p0=ivec2(floor(h*uPrevRes.xy-uJit.zw-.5)),pt=ivec2(uPrevRes.xy)-1;float z=1.;for(int k=0;k<4;k++)z=min(z,texelFetch(uPrevDepth,clamp(p0+ivec2(k&1,k>>1),ivec2(0),pt),0).r);if(z-.97>.03*then*1.05)n=0.;} // then: 0..1 within the cabin's slice
  // Along the outline of a moving body the picture holds a mixture of it and of what is behind. Neither may take that for its own past.
  vec4 side=texture(uSide,h);float held=side.r;
  n*=id==0?1.-smoothstep(.03,.2,held):body?smoothstep(0.,.1,held):1.;

  // The aircraft's own shadow races over ground that stands still: where it came or went the past is wrong at once. It shows as another
  // brightness of the whole place, which the ground's own detail and a painted line are not: those keep their past, or they get teeth.
  if(id==0&&far<.5&&uCast.w>0.){vec3 c=uCast.xyz-uM*vec3((cUv*2.-1.+uProj.zw)*uProj.xy*dist,-dist)/vec3(uMetre,1.,uMetre);float t=dot(c,uToSun);
    if(t>0.&&length(c-t*uToSun)<uCast.w){
      float a=0.;for(int k=0;k<4;k++)a+=.25*enc(textureLod(uHistory,h+(vec2(k&1,k>>1)*3.-1.5)/uRes.zw,0.).rgb).x;
      n*=1.-.9*smoothstep(.08,.25,(abs(a-m1.x)-.4*sd.x)/max(max(a,m1.x),1e-4));}}
  float seen;vec3 hist=past(h*uRes.zw,seen);

  float px=length((vUv-h)*uRes.zw),moving=smoothstep(.05,.5,px);
  // The past must look like its new neighbours, but for a small difference: a line thinner than a sample is missed by most
  // frames. The player's own aircraft, at rest on the screen, holds nothing that could leave a trail: it may keep more, for as long as it likes.
  vec3 tight=sd*mix(uClip.x,uClip.y,moving)+.013*uGrey,dl=hist-m1,a1=abs(dl);
  float still=RESTS?1.-moving:0.,slack=uGrey*max(still*uSlack.x,far>.2?0.:uSlack.y*clamp(m1.x/uGrey,.5,2.6))*(1.-react);vec3 ext=tight+slack*vec3(1.,.5,.5);
  float r=max(max(a1.x/ext.x,a1.y/ext.y),a1.z/ext.z),r0=max(max(a1.x/tight.x,a1.y/tight.y),a1.z/tight.z);
  // A lamp smaller than a sample is missed by most frames too. At night, where a small one has been met time and again, what shone brighter
  // than all neighbours do now fades, it is not cut. Behind a large lamp, or the lamps of a car that drives past, nothing stays.
  float met=n*side.w,shone=step(max(.5*hist.x*n,4.*uGrey),hi.x),known=clamp(met+(shone>.5?mix(.25*(1.-met),-.3,smoothstep(.45,.7,m1.x/hi.x)):-.02),0.,1.);
  float lamp=id==0&&far<.5?uLamp*smoothstep(.05,.15,known)*smoothstep(0.,.33*uGrey,hist.x-hi.x):0.;
  hist=mix(m1+dl/max(r,1.),hist,lamp);
  float beta=clamp(wt,0.,1.),keep=mix(uKeep.x,uKeep.y,moving)*(1.-react),N=n*min(seen*32.,keep)*mix((r>1.?.5+.5/r:1.)*(r0>1.?mix(.8+.2/r0,1.,still):1.),1.,lamp);
  // On aircraft and cabin, which stand still, a hard edge or a line thinner than a pixel would be a row of dots: it is gathered a little wider.
  cur=mix(cur,m1,(RESTS?.6:id==2?.6*(1.-moving):0.)*smoothstep(.04,.16,sd.x));
  // The first frames of a pixel are a little soft rather than jagged.
  cur=mix(m1,cur,smoothstep(0.,(uFresh>.5?3.:6.)*uRes.x*uRes.y/(uRes.z*uRes.w),N+(uFresh>.5?0.:beta)));
  float share=clamp(max(beta,.02)/(N+max(beta,.02)),0.,1.);
  vec3 mixed=mix(hist,cur,share);
  // How much of a pixel is body stands still where the body does. Along its outline the pixel is that much of the body as it is now
  // and the rest of what is behind it now: a mean over time would hold on to the ground that raced past.
  bool rim=OUTLINED&&brink;
  float cover=mix(rim?heldAt(h):held,rim?shows:body?1.:0.,uFresh<.5&&OUTLINED?id==SELF?beta/(4.+beta):beta/(mix(12.,2.5,moving)+beta):share);
  if(rim&&cover>.02&&cover<.98){
    if(B.a>0.&&G.a>0.){float z=texelFetch(uDepth,ground,0).r;
      float races=1.;
      if(id!=SELF){
        // This frame's few samples may all lie on an edge thinner than a pixel: a dark line of teeth. So the body is what the past holds
        // just inside its outline; and where the ground stands still behind it, the mean over time is right as it is.
        vec4 past=vec4(0.);
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 p=clamp(ivec2(h*uRes.zw)+ivec2(x,y),ivec2(0),ivec2(uRes.zw)-1);past+=vec4(enc(texelFetch(uHistory,p,0).rgb),1.)*smoothstep(.9,1.,texelFetch(uSide,p,0).r);}
        if(past.a>0.)B=past;
        vec2 g=(vec2(ground)+.5+uJit.xy)/uRes.xy;
        races=smoothstep(.2,1.5,length((g-before(g*2.-1.,z,uZ.y/(z+uZ.x),IS_SKY(z)?1.:0.).xy-cUv+was.xy)*uRes.zw));
      }
      mixed=mix(mixed,mix(G.rgb/G.a,B.rgb/B.a,clamp(1.4*cover-.2,0.,1.)),.85*races); // gathered over time it is a little wider than the edge
    }
  }
  vec3 outc=dec(mixed);
  if(any(isnan(outc))||any(isinf(outc)))outc=dec(m1);
  oColor=vec4(outc,min(N+beta,32.)/32.);
  // The eye follows the land in a turn: what the swing of the view alone moves is not drawn out, but for a hint toward the rim.
  vec2 e=abs(vUv*2.-1.),swung=cUv-before(cUv*2.-1.,0.,1.,1.).xy,went=(cUv-was.xy-swung*(1.-uSwing*smoothstep(.55,1.,max(e.x,e.y))))*uRes.zw/128.;
  oSide=vec4(cover,sign(went)*sqrt(min(abs(went),1.))*.5+.5,known);
}`;

const u = (value) => ({ value });
export function createResolve(reversed) {
  const uniforms = {
    uColor: u(null), uTag: u(null), uDepth: u(null), uPrevDepth: u(null), uPrevTag: u(null), uHistory: u(null), uSide: u(null), uCloud: u(null), uCloudAt: u(null), uMetre: u(1),
    uRes: u(new Vector4()), uPrevRes: u(new Vector4()), uJit: u(new Vector4()), uM: u(new Matrix3()), uV: u(new Matrix3()),
    uProj: u(new Vector4()), uPrevProj: u(new Vector4()), uZ: u(new Vector4()), uBend: u(new Vector4()), uMove: u(new Vector3()),
    uLayer: u(new Vector3()), uK: u(new Vector2()), uMover: u(moverClip), uBody: u(bodies), uFloor: u(floors), uBodies: u(0), uStar: u(-1), uCast: u(new Vector4()), uToSun: u(new Vector3(0, 1, 0)), uExposure: u(1), uFresh: u(1), uLamp: u(0), uSwing: u(0.25), uGrey: u(0.15), uKeep: u(new Vector2()), uClip: u(new Vector2(1.75, 1)), uSlack: u(new Vector2(0.53, 0.104)),
  };
  // Through one target: a program with two is compiled a second time at its first draw, while the page stands still.
  const quad = new Quad('FlyResolve', '', uniforms, { fragmentShader: oneTarget(HEAD + FRAGMENT), defines: { REVERSED: String(reversed) } }), split = new TwoFromOne('fly-resolve-split');
  return {
    quads: [quad, split.quad], uniforms,
    render(gl, { color, scene, before, history, target, cloud, cloudAt, layerY, fresh, reactive, night, grey, bodyCount, shadow, toSun }) {
      const { now, was } = viewPair, v = flyView, U = uniforms;
      U.uColor.value = color; U.uTag.value = scene.texture; U.uDepth.value = scene.depthTexture; U.uPrevDepth.value = before.depthTexture; U.uPrevTag.value = before.texture; U.uCloud.value = cloud; U.uCloudAt.value = cloudAt; U.uMetre.value = getTrueScaleK();
      [U.uHistory.value, U.uSide.value] = history.textures;
      U.uRes.value.set(v.renderW, v.renderH, v.outW, v.outH); U.uPrevRes.value.set(was.w, was.h, 0, 0);
      U.uJit.value.set(...now.jitter, ...was.jitter);
      U.uM.value.fromArray(now.M); U.uV.value.fromArray(was.V);
      U.uProj.value.set(1 / now.p[0], 1 / now.p[1], now.p[2], now.p[3]); U.uPrevProj.value.set(...was.p);
      U.uZ.value.set(...now.z, ...was.z);
      U.uMove.value.copy(v.eye).sub(v.prevEye);
      U.uBend.value.set(v.eye.x - now.centre[0], v.eye.z - now.centre[1], v.eye.x - was.centre[0], v.eye.z - was.centre[1]);
      U.uK.value.set(now.k, was.k);
      U.uLayer.value.set(layerY ?? 0, cloudAt ? 2 : cloud ? 1 : 0, reactive ? 1 : 0);
      // Counted in samples a pixel, not in frames: two thirds of native gives .44 a frame.
      U.uKeep.value.set(24, Math.max(4, (8 * v.renderW * v.renderH) / (v.outW * v.outH)));
      U.uBodies.value = bodyCount; U.uStar.value = star.hex && star.id ? star.id : -1; U.uCast.value.copy(shadow); U.uToSun.value.set(...toSun);
      // Weighed as by day, a small lamp loses three quarters of its light in motion.
      U.uExposure.value = 0.05 ** night; U.uLamp.value = night * 0.92 ** Math.max(1, 60 * v.dt); U.uGrey.value = grey; U.uFresh.value = fresh ? 1 : 0;
      split.render(gl, target, (packed) => quad.render(gl, packed));
    },
    dispose() { quad.dispose(); split.dispose(); },
  };
}
