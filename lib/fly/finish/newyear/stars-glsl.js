import { cloudVeil } from '../image/veil.js';

/**
 * Every star of every shell, computed from the time (shells.js says what the numbers of a row mean). A star is a ribbon
 * along the way it came: what glowed there is left behind, cools, sinks and drifts with the wind. Lengths in metres,
 * the scene counts uK units to a metre of land.
 */
export const ROW_GLSL = /* glsl */ `
uniform highp sampler2D uRows;uniform ivec3 uRange; // first row, rows in all - 1, rows a line
uniform float uTime,uK;
vec4 row(int i){int n=(uRange.x+gl_InstanceID)&uRange.y;return texelFetch(uRows,ivec2((n%uRange.z)*6+i,n/uRange.z),0);}
float h1(float n){return fract(sin(n*12.9898)*43758.5453);}
vec3 h3(float n){return fract(sin(n*vec3(12.9898,78.233,37.719)+vec3(0.,1.7,4.1))*43758.5453);}
`;

export const STARS_VERTEX = /* glsl */ `
precision highp float;precision highp int;
${cloudVeil.glsl}
${ROW_GLSL}
uniform mat4 projectionMatrix,modelViewMatrix,modelMatrix;
uniform vec3 uWind,uLook;uniform float uGain,uHaze,uBendK;uniform vec2 uHalf,uBendCenter; // half of the picture, px; uLook: px a radian, width of a star, least width
#ifdef MIRROR
uniform vec3 uWater; // height of the water, of the eye over it (m), how steep its waves are
#endif
in vec4 aStar; // which star, how far back along its tail, past the end of it, side
out vec3 vLight;out vec4 vAt;
vec4 B,C;float t;
vec3 turned(vec3 d,vec3 q){ // three random turns
  vec3 s=sin(q*6.2832),c=cos(q*6.2832);d.xz=mat2(c.x,s.x,-s.x,c.x)*d.xz;d.xy=mat2(c.y,s.y,-s.y,c.y)*d.xy;d.yz=mat2(c.z,s.z,-s.z,c.z)*d.yz;return d;
}
float far(float v,float s){return log(1.+B.y*v*s)/B.y;} // so far after s seconds: out fast, braked by the air
float fall(float s){float f=4.905*s*s;return f/(1.+f/(sqrt(9.81/B.y)*s+1e-3));}
void main(){
  vec4 A=row(0);t=uTime-A.w;gl_Position=vec4(2.,2.,2.,1.);
  vec4 F=row(5);B=row(1);C=row(2);float shape=C.z,seed=C.w*97.;
  if(t<-F.w||t>B.z*1.5+C.x*2.2+1.)return;
  vec4 D=row(3),E=row(4);float star=aStar.x,back=aStar.y;vec3 q=h3(star+seed),light=D.rgb,P,Q;float wide=1.,glow=1.,glitter=C.y,left=0.;
  if(t<0.&&F.w>0.||shape==6.){ // on its way up, or nothing but that way: a comet
    if(star>0.)return;
    float s=clamp(1.+t/F.w,0.,1.),lag=(shape==6.?C.x:.32)/F.w,b=max(0.,s-back*lag),w=1.-b,w2=1.-max(0.,b-.03);
    vec3 pad=vec3(-F.x,-F.z,-F.y);P=pad*w*w;Q=pad*w2*w2;left=b*F.w;
    float old=(s-b)/max(lag,1e-4);P.y-=old*old*.8;
    if(shape==6.){glow=(1.-old)*(1.-smoothstep(.0,.25,t))*1.5;wide=1.5;light=mix(light,E.rgb,smoothstep(.05,.5,old));glitter*=smoothstep(.04,.2,old);}
    else{glow=.32*(1.-old)*(1.-old);light=vec3(1.,.46,.13);wide=.7;glitter=.7;}
  }else if(shape==5.){ // a fountain: every star is born again and again
    float life=.95+.5*q.x,age=fract(t/life+q.y)*life;if(t<0.||t-age<0.||t-age>B.z)return;
    vec3 d=normalize(vec3((q.x-.5)*.5,1.,(q.z-.5)*.5))*B.x*(.7+.3*q.y);float s=max(0.,age-back*.12),s2=s-.03;
    P=d*s-vec3(0.,4.9*s*s,0.);Q=d*s2-vec3(0.,4.9*s2*s2,0.);P+=uWind*s*s*.4;Q+=uWind*s2*s2*.4;glow=.55*(1.-back)*(1.-age/life);wide=.7;left=s;
  }else if(shape==10.){ // a curtain: sparks that fall from a line, dimmer the longer
    float life=2.4+.9*q.x,age=fract(t/life+q.y)*life;if(t<0.||t-age<0.||t-age>B.z)return;
    float s=max(0.,age-back*.2),s2=s-.03;vec3 d=vec3((q.x-.5)*5.,0.,(q.z-.5)*5.);
    P=d*min(1.,.35+s*.4)-vec3(0.,B.x*s+1.9*s*s,0.);Q=d*min(1.,.35+s2*.4)-vec3(0.,B.x*s2+1.9*s2*s2,0.);P+=uWind*s*.5;Q+=uWind*s2*.5;glow=.8*(1.-back)*(1.-.75*age/life);wide=.8;left=s;
  }else if(shape==7.){ // a banger: one flash at the ground, or a string of them
    float slot=floor(t*24.),on=step(h1(slot+seed),D.w>1.?.5:1.)*step(0.,t)*step(t,B.z);if(star>0.||on<.5)return;
    vec3 j=h3(slot+seed)-.5;P=Q=vec3(j.x,abs(j.y),j.z)*(D.w>1.?3.:.0);Q.y-=.2;wide=1.5;glow=1.7*fract(-t*24.);
  }else{
    float n=D.w;if(star>=n)return;
    float v=B.x*(1.+(q.x-.5)*.14),burn=B.z*(1.+(q.y-.5)*2.*B.w),i=mod(star*37.,n)+.5,rise=1.-2.*i/n,f=i*2.39996+seed;vec3 d=vec3(sqrt(1.-rise*rise)*vec2(cos(f),sin(f)),rise).xzy,d2=vec3(0.);
    float split=9.;
    if(shape==1.)d=vec3(cos(i/n*6.2832),0.,sin(i/n*6.2832));
    if(shape==2.){d=normalize(vec3(cos(f),.35+.9*q.z,sin(f)));}
    else if(shape==3.){float a=q.z*.42;d=vec3(cos(f)*a,1.,sin(f)*a);v*=.55+.45*q.x;}
    else{
      if(shape==4.){float g=floor(star/4.),m=floor(n/4.);rise=1.-2.*(g+.5)/m;f=g*2.39996+seed;d=vec3(sqrt(1.-rise*rise)*vec2(cos(f),sin(f)),rise).xzy;v=B.x;burn=B.z*1.1;split=B.z*.52;
        vec3 u=normalize(cross(d,vec3(.3,.9,.2)));float a=(star-4.*g)*1.5708+g;d2=(u*cos(a)+cross(d,u)*sin(a))*26.;}
      d=turned(d,h3(seed+5.));if(shape!=4.)d=normalize(d+(q-.5)*.13);
    }
    if(t-burn>max(C.x,.035)+(shape==9.?.9:.25))return;
    float head=min(t,burn),b=max(0.,head-back*max(C.x,.035)),b2=b-.02,old=t-b;
    P=d*far(v,b)+d2*far(1.,max(0.,b-split));Q=d*far(v,b2)+d2*far(1.,max(0.,b2-split));
    P.y-=fall(b);Q.y-=fall(b2);P+=uWind*t;Q+=uWind*t;
    float cool=clamp(old/max(C.x,.035),0.,1.);P+=(h3(floor(b*9.)+star)-.5)*old*1.6;P.y-=1.6*old*old/(1.+old); // what it leaves behind sinks and spreads
    if(shape==3.)P.y-=0.;
    light=mix(light,E.rgb,smoothstep(-.04,.04,b/burn-E.w+(q.z-.5)*.12));light=mix(vec3(1.,.93,.8)*1.5,light,smoothstep(.0,.16,b));
    float tail=smoothstep(0.,.02,back)*step(.1,C.x);
    glow=mix(1.-.5*cool,.42*pow(1.-cool,1.7),tail);wide*=mix(1.,.62,tail);
    if(C.x>.1){light=mix(light,vec3(1.,.42,.1)*.55,smoothstep(.0,.22,cool));light=mix(light,vec3(.62,.13,.02)*.4,smoothstep(.45,1.,cool));}
    glitter*=smoothstep(.0,.12,cool);left=b;
    if(t>burn){glow*=exp(-(t-burn)*(C.x>.1?1.6:14.));}else glow*=1.-.55*smoothstep(.72,1.,t/burn);
    if(shape==8.){float on=fract(t*(5.+3.*q.z)+q.y);glow=(on<.22?2.2*(1.-on/.22):0.)*step(t,burn)*smoothstep(.0,.3,t);light=D.rgb;if(back>0.)glow*=.3;}
    if(shape==9.&&t>burn*.8){float slot=floor(t*26.+q.x*9.);vec3 j=h3(slot+star*3.);glow=step(.72,j.x)*2.4*step(t,burn*.8+.9)*(1.-back);light=vec3(1.4,1.05,.6);P+=(h3(slot*1.7+star)-.5)*4.5;Q=P-vec3(0.,.1,0.);}
    if(star==0.&&t<.09){P=Q=vec3(0.);Q.y=-.1;wide=9.;glow=1.6*(1.-t/.09);light=vec3(1.2,1.05,.85);} // the break itself
  }
  vec3 at=vec3(A.x+P.x*uK,A.y+P.y,A.z+P.z*uK),at2=vec3(A.x+Q.x*uK,A.y+Q.y,A.z+Q.z*uK);
#ifdef MIRROR
  float over_=max(at.y-uWater.x,.5);at.y=2.*uWater.x-at.y;at2.y=2.*uWater.x-at2.y;
#endif
  vec2 e=at.xz+modelMatrix[3].xz-uBendCenter;float drop=dot(e,e)*uBendK;at.y-=drop;at2.y-=drop;
  vec4 va=modelViewMatrix*vec4(at,1.),a=projectionMatrix*va,b=projectionMatrix*(modelViewMatrix*vec4(at2,1.));
  if(a.w<=1.||b.w<=1.)return;
  float dist=length(va.xyz)/uK+1.,near=pow(700./dist,.6);
  vec2 dir=(a.xy/a.w-b.xy/b.w)*uHalf;float l=length(dir);dir=l>.02?dir/l:vec2(0.,1.);
  float w=clamp(uLook.y*wide*near,uLook.z,16.),k=min(1.,uLook.y*wide*near/uLook.z);
  // Far away the stars of a shell lie one over the other: together they do not get brighter than a burning thing is.
  float over=max(1.,(shape==5.?2.2:shape==10.?12.:max(1.5,far(B.x,max(t,.05))))*uLook.x/dist);k*=sqrt(min(1.,2.2*over*over/(max(D.w,1.)*w*w)));
#ifdef MIRROR
  // In a moving sea a light is no point: it is drawn out toward the one who looks, the longer the lower he is and the higher it burns.
  float steep=clamp((uWater.y+over_)/dist,0.,1.),tall=uLook.x*2.*uWater.z*over_/(over_+uWater.y)+w,broad=w+.2*tall;
  a.xy+=vec2(aStar.w*broad,aStar.z*tall)/uHalf*a.w;glow*=(.02+.98*pow(1.-steep,5.))*w*w/(broad*tall)*max(1.,D.w/22.)*2.2;
#else
  a.xy+=(dir*aStar.z+vec2(-dir.y,dir.x)*aStar.w)*w/uHalf*a.w;
#endif
  gl_Position=a;
  vLight=light*(glow*uGain*k*k*flyVeil(a,dist))*exp(-dist*uHaze*vec3(.8,1.,1.25));vAt=vec4(aStar.w,aStar.z,left,glitter>0.?glitter+floor(star+seed):0.);
}`;

export const STARS_FRAGMENT = /* glsl */ `
precision highp float;
in vec3 vLight;in vec4 vAt;layout(location=0) out vec4 oColor;
float h1(float n){return fract(sin(n*12.9898)*43758.5453);}
void main(){
  float r=dot(vAt.xy,vAt.xy),g=exp(-3.2*r)-.04;if(g<=0.)discard;
  float many=fract(vAt.w),s=many>0.?h1(floor(vAt.z*70.)+floor(vAt.w)*3.+floor(vAt.x*1.5)*11.):0.; // single sparks along a tail
  oColor=vec4(vLight*(g*(many>0.?mix(1.,pow(s,3.)*4.,many):1.)),0.);
}`;

/** On water: only where the pixel lies on its surface, and there the waves break it into strokes. */
export const MIRROR_FRAGMENT = /* glsl */ `
precision highp float;
in vec3 vLight;in vec4 vAt;layout(location=0) out vec4 oColor;
uniform highp sampler2D uDepth;uniform mat4 uBack;uniform vec3 uWater,uEyeAt;uniform vec2 uBendCenter;uniform float uBendK,uK,uTime;
float h2(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float soft(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y);}
void main(){
  float g=exp(-2.6*dot(vAt.xy,vAt.xy))-.07;if(g<=0.)discard;
  ivec2 p=ivec2(gl_FragCoord.xy);float d=texelFetch(uDepth,p,0).r;if(d<=0.||d>=.97)discard;
  vec4 q=uBack*vec4((vec2(p)+.5)/vec2(textureSize(uDepth,0))*2.-1.,d,1.);vec3 P=q.xyz/q.w;vec2 e=P.xz-uBendCenter;
  if(abs(P.y+dot(e,e)*uBendK-uWater.x)>1.8)discard;
  // Waves lie across the way one looks: long along the crest, short from one to the next; far away their size on the screen stays.
  vec2 to=normalize(P.xz-uEyeAt.xz+1e-3),m=vec2(dot(P.xz,vec2(-to.y,to.x)),dot(P.xz,to))/uK;float far_=max(1.,distance(P.xz,uEyeAt.xz)/uK/900.);
  float n=soft(vec2(m.x*.10,m.y*.26)/far_+vec2(uTime*.35,uTime*.9))*.6+soft(vec2(m.x*.31,m.y*.8)/far_-vec2(uTime*.6,uTime*1.4))*.4;
  oColor=vec4(vLight*(g*smoothstep(.36,.68,n)*1.9),0.);
}`;
