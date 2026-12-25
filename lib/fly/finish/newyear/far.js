import { AddEquation, BufferAttribute, CustomBlending, GLSL3, InstancedBufferGeometry, Mesh, OneFactor, RawShaderMaterial, Vector4 } from 'three';
import { cloudVeil } from '../image/veil.js';
import { SALT } from './shells.js';
import { NIGHT } from './stars.js';

/**
 * The towns behind the town: from five kilometres to the horizon nobody counts stars. A field of places lies fixed on the land
 * round the eye, dense near by and thin farther out; at each somebody fires now and then, if people live there, and the card
 * works all of that out alone. A few pixels of a burst, and round it the light it throws on streets and smoke.
 */
const NEAR = { side: 250, cell: 95 }, FAR = { side: 330, cell: 245 }, COUNT = NEAR.side ** 2 + FAR.side ** 2; // places a side, metres between them
export const FROM_M = [4300, 5200]; // where it takes over from the shells

const paint = (list) => list.map((c) => `vec3(${c.map((v) => v.toFixed(3)).join(',')})`).join(',');
const COLOURS = [SALT.white, SALT.red, SALT.silver, SALT.green, SALT.red, SALT.white, SALT.lemon, SALT.silver, SALT.green, SALT.blue, SALT.red, SALT.white, SALT.green, SALT.silver, SALT.violet, SALT.brocade]; // gold drowns among the street lamps

const VERTEX = (people) => /* glsl */ `
precision highp float;precision highp int;
${cloudVeil.glsl}
uniform mat4 viewMatrix,projectionMatrix;
uniform vec4 uEye; // the eye, as the picture counts (y: over the land there), units a metre
uniform vec2 uMap;uniform float uTime,uGain,uHaze,uBendK,uBusy,uFloor;uniform vec3 uLook;uniform vec2 uHalf,uBendCenter; // uMap: what the picture's places are short of those on the map
in vec2 aCorner;out vec3 vLight;out vec4 vAt;out float vLean,vHot;
${people}
uint mixed(uint x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;return x^(x>>16);}
vec4 dice(uvec3 q){uint h=mixed(q.x+mixed(q.y+mixed(q.z)));uint g=mixed(h+77u);return vec4(h&0xffffu,h>>16,g&0xffffu,g>>16)/65535.;}
const vec3 SALTS[${COLOURS.length}]=vec3[](${paint(COLOURS)});
void main(){
  gl_Position=vec4(2.,2.,2.,1.);vLight=vec3(0.);vAt=vec4(0.);vLean=1.;vHot=0.;
  int i=gl_InstanceID;bool wide=i>=${NEAR.side ** 2};if(wide)i-=${NEAR.side ** 2};
  int side=wide?${FAR.side}:${NEAR.side};float cell=(wide?${FAR.cell.toFixed(1)}:${NEAR.cell.toFixed(1)})*uEye.w;
  // The place keeps its number on the map while the field moves on under the eye.
  ivec2 mid=ivec2(floor((uEye.xz+uMap)/cell)),own=ivec2(i%side,i/side),n=own-side/2,at0=mid+n;at0=mid-side/2+((own-(mid-side/2))%side+side)%side;
  uvec2 id=uvec2(at0+0x40000000);vec4 a=dice(uvec3(id,wide?9u:5u));
  float every=2.1+2.6*a.x,turn=uTime/every+a.y,slot=floor(turn),t=(turn-slot)*every;vec4 b=dice(uvec3(id,uint(int(slot)+0x10000)+(wide?70000u:0u)));
  vec2 p=(vec2(at0)+b.xy)*cell-uMap;vec2 off=(p-uEye.xz)/uEye.w;float dist=length(off);
  float reach=${((NEAR.side * NEAR.cell) / 2).toFixed(1)},share=wide?smoothstep(.80*reach,.95*reach,dist)*(1.-smoothstep(.85,.98,dist/${((FAR.side * FAR.cell) / 2).toFixed(1)})):smoothstep(${FROM_M.map((v) => v.toFixed(1)).join(',')},dist)*(1.-smoothstep(.80*reach,.95*reach,dist));
  if(share<=0.||a.z>nyPeople(p)*uBusy*share*(wide?2.2:1.))return;
  float size=mix(9.,26.,b.z*b.z*b.z)*(a.w>.96?2.2:1.),live=.9+.03*size,up=smoothstep(0.,.06,t)*(1.-smoothstep(.45*live,live,t));if(up<=0.)return;up*=1.+1.6*exp(-t*9.);
  float high=35.+2.2*size,e=0.;vec2 q=p-uBendCenter;e=dot(q,q)*uBendK;
  vec4 v=viewMatrix*vec4(p.x,uFloor+high-e,p.y,1.),c=projectionMatrix*v;if(c.w<=1.)return;
  float m=length(v.xyz)/uEye.w,px=uLook.x/m,r=.48*size*sqrt(min(1.,.12+t*1.5))*px,halo=wide?max(3.*r,1.6):max(95.*px,3.),lean=clamp(uEye.y/m*1.3+.14,.14,1.);vLean=lean;
  vec2 ext=vec2(halo,max(halo*lean,r*1.2+1.));c.xy+=aCorner*ext/uHalf*c.w;gl_Position=c;
  vec3 light=SALTS[int(b.w*${COLOURS.length - 0.001})];
  // Most are small and faint, a few are not; the break is a white flash, and what follows keeps the colour of its salt.
  float flash=exp(-t*7.),much=.18+1.9*b.x*b.x*b.x*b.x+(a.w>.96?1.2:0.);light=mix(light,vec3(1.5,1.35,1.1),.12+.6*flash);
  vLight=light*uGain*up*much*flyVeil(c,m)*(wide?2.:1.)*exp(-m*uHaze*vec3(.8,1.,1.25));vAt=vec4(aCorner*ext/max(r,.8),max(r,.8),b.z*50.);vHot=flash;
  gl_Position.z=c.z;
}`;
const FRAGMENT = /* glsl */ `
precision highp float;in vec3 vLight;in vec4 vAt;in float vLean,vHot;layout(location=0) out vec4 oColor;
// Stars on a circle, each of them a point as bright as chance made it; r in pixels, R that of the circle.
float ring(float r,float a,float R,float n){float i=a*n/6.2832,d=(fract(i)-.5)*6.2832*R/n,e=r-R*(.82+.3*fract(sin(floor(i)*78.233+vAt.w)*437.58));return exp(-(d*d+e*e)*1.5)*(.25+1.5*fract(sin(floor(i)*12.9898+vAt.w)*917.31));}
void main(){
  float R=vAt.z,r=length(vAt.xy)*R,a=atan(vAt.y,vAt.x)+vAt.w,n=6.+floor(fract(vAt.w)*4.);
  float stars=ring(r,a,R,n+3.)+.8*ring(r,a+.4,R*.6,n-2.),light=stars*.17*smoothstep(1.2,2.4,R)+exp(-r*r*1.35)*mix(.4,.04,smoothstep(1.2,3.,R))*(1.+4.*vHot)+.0022*exp(-2.2*r*r/(R*R)),y=vAt.y*R/vLean,halo=.0026*exp(-.011*(vAt.x*vAt.x*R*R+y*y));
  oColor=vec4(mix(vec3(dot(vLight,vec3(.3,.5,.2))),vLight,.7)*halo+vLight*light,0.);
}`;

/** people: GLSL, \`float nyPeople(vec2 p)\`: how thickly a place of the scene is lived in, 0..1. */
export function farMesh(people, uniforms) {
  const g = new InstancedBufferGeometry(); g.setAttribute('aCorner', new BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = COUNT;
  const own = { ...NIGHT, uEye: { value: new Vector4() }, uMap: { value: { x: 0, y: 0 } }, uBusy: { value: 0 }, uFloor: { value: 0 }, ...uniforms };
  const material = new RawShaderMaterial({ name: 'newyear-far', glslVersion: GLSL3, uniforms: own, vertexShader: VERTEX(people), fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor });
  return Object.assign(new Mesh(g, material), { name: 'newyear-far', frustumCulled: false, renderOrder: 39 });
}
