import { SECOND_SUN_ASKS, SECOND_SUN_WAY } from '../city/second-sun.js';
import { OWN_GLASS_ON, TOWN_GLASS_ON } from './gate.js';

/**
 * Glass sees the real town (audit/light.md, section 4). CITY's panes mirrored a
 * facade nobody had built, 26 m across the street. Now the mirrored ray goes
 * through the heights of all that stands round the eye (heights.js): it ends on
 * the wall opposite, on a roof three streets away or in the open sky, and asks
 * the sun maps whether there is sun. Beyond two kilometres, and where the
 * heights are not drawn yet, the old facade stands in.
 */
export const townGlsl = (reversed) => /* glsl */ `
uniform highp sampler2DArray flyHeights;uniform sampler2D flyJet;
// One compare in the finest map that knows the place. p in view space.
float flySunOnce(vec3 p){
  if(flyF.sunInfo.y<=0.)return 1.;
  vec3 up=viewMatrix[1].xyz;float k2=dot(up,up),rise=dot(p,up)/k2;p+=up*(dot(p,p)-rise*rise*k2)*flyF.bend.z;
  for(int s=2,n=int(flyF.sunSize.x);s<n;s++){
    vec4 t=flyF.sunTile[s];vec3 q=flySunPlace(s,p);if(t.w<0.||q.z<=0.||max(abs(q.x)*t.x,abs(q.y)*t.y)>.49)continue;
    float z=clamp((q.z+1.5/(t.x*flyF.sunSize.y))/t.z,0.,1.);return mix(1.,textureGrad(flySunMap,vec4(q.xy*t.xy+.5,t.w,${reversed ? 'z' : '1.-z'}),vec2(0.),vec2(0.)),flyF.sunInfo.y);
  }
  return 1.;
}
/** How far the heights are known here, 0 to 1. p in view space. */
float flyTownKnown(vec3 p){return flyF.fieldUp[0].z*(1.-smoothstep(1900.,2600.,length(p)/flyF.eye.w));}
// The player's own aircraft, as the wall beside it sees it (mirror-jet.js). o: from its middle, d: the ray (true, m), way: metres of light before that. a: how much of the ray it takes; t: metres to it.
vec4 flyJetSeen(vec3 o,vec3 d,float way,out float t){
  t=0.;vec3 R=flyF.jet[1].xyz,U=flyF.jet[2].xyz,F=cross(U,R),X=vec3(cos(flyF.jet[2].w),0.,sin(flyF.jet[2].w));
  if(dot(d,X)*dot(F,X)<0.){o-=2.*dot(o,X)*X;d-=2.*dot(d,X)*X;} // a wall on the other side: the other half looks the same
  float a=dot(d,F);t=-dot(o,F)/max(a,.05);vec2 u=vec2(dot(o+d*t,R),dot(o+d*t,U))/flyF.jet[0].w+.5;if(a<.2||t<=0.||max(abs(u.x-.5),abs(u.y-.5))>.5)return vec4(0.);
  vec4 c=textureLod(flyJet,u,log2(max(1.,(way+t)*flyF.flags.y*float(textureSize(flyJet,0).x)/flyF.jet[0].w)));float cover=min(c.a*.5,1.); // the scene's alpha says 2 and more for it
  return vec4(c.rgb/max(cover,1e-3),cover*flyF.jet[1].w);
}
/**
 * What a mirror sees of the town. p: its place (view space), n: the way it faces, d: the mirrored ray, aside: along the wall, the way the ray goes (true).
 * x: metres to it, 0: nothing stands there. y: 0 a wall that looks back, 1 one that stands across, 2 a roof or the street, 3 the player's aircraft. z: how much sun is on it. at: the place there (scene), or the light of the aircraft. roof: how high the house is that it hit.
 */
#define flyTall(q) (up.x+${reversed ? 'textureLod(flyHeights,vec3(vec2((q).x-f.x,f.y-(q).y)*f.z+.5,f.w),0.).r' : '(1.-textureLod(flyHeights,vec3(vec2((q).x-f.x,f.y-(q).y)*f.z+.5,f.w),0.).r)'}*up.y)
// How much of the four texels round p stands higher than y. Half of it is a straight line along a wall that lies across the texels, where each by itself is a stair.
float flyStands(vec2 p,float y,vec4 f,vec2 up){
  vec2 q=(vec2(p.x-f.x,f.y-p.y)*f.z+.5)*vec2(textureSize(flyHeights,0).xy)-.5,g=fract(q);ivec3 i=ivec3(floor(q),f.w);const ivec3 X=ivec3(1,0,0),Y=ivec3(0,1,0);
  vec4 h=vec4(texelFetch(flyHeights,i,0).r,texelFetch(flyHeights,i+X,0).r,texelFetch(flyHeights,i+Y,0).r,texelFetch(flyHeights,i+X+Y,0).r);h=step(y,up.x+${reversed ? 'h' : '(1.-h)'}*up.y);
  return mix(mix(h.x,h.y,g.x),mix(h.z,h.w,g.x),g.y);
}
vec3 flyTownHit(vec3 p,vec3 n,vec3 d,vec3 aside,out vec3 at,out float roof){
  mat3 V=mat3(viewMatrix);float k=flyF.eye.w;vec3 q=p-viewMatrix[3].xyz,s=vec3(dot(V[0],q),dot(V[1],q)/dot(V[1],V[1]),dot(V[2],q)),w=vec3(d.x*k,d.y,d.z*k);
  vec2 e=s.xz-flyF.eye.xz;s.y+=dot(e,e)*flyF.bend.z;s.xz+=n.xz*1.2*k; // the maps are drawn on a flat earth
  vec4 f=flyF.fieldAt[0],up=flyF.fieldUp[0];if(max(abs(s.x-f.x),abs(s.z-f.y))*f.z>.499-700.*k*f.z){f=flyF.fieldAt[1];up=flyF.fieldUp[1];} // one map for the whole ray
  // On until the ray is under something, then back and forth until one knows where it went in.
  // Who flies close along a pane sees every step that went past a corner: there they are half as long.
  float pace=mix(.1,.2,smoothstep(80.,260.,length(p)/k)),t=4.,out_=0.,in_=-1.,h=0.;int left=6;at=s;roof=0.;
  for(int i=0,m=int(flyF.sunSize.x)*8;i<m&&t<640.;i++){ // a loop of a known length would be written out
    vec3 o=s+w*t;float a=flyTall(o.xz);
    if(in_<0.){
      bool under=o.y<a;
      // It climbed over this roof since the last step. Did it come out of the house, or over the edge?
      if(!under&&w.y>0.&&a>s.y+w.y*out_){float c=(a-s.y)/w.y-.3;vec3 q=s+w*c;if(c>out_&&q.y<flyTall(q.xz)){under=true;t=c;}}
      if(!under){out_=t;t+=max(30.*pace,min(pace*t,16.));continue;} // no step longer than a house is deep: a ray that skips one leaves a slit in it
      in_=t;h=roof=max(a,s.y+w.y*t);
    }else if(flyStands(o.xz,o.y,f,up.xy)>.5){in_=t;h=max(a,o.y);}else out_=t;
    if(--left<0)break;
    t=.5*(out_+in_);
  }
  if(flyF.jet[1].w>0.){float to;vec3 o=s-flyF.jet[0].xyz;vec4 own=flyJetSeen(vec3(o.x/k,o.y,o.z/k),d,length(p)/k,to);if(own.a>.04+.92*fract(52.9829189*fract(dot(flyFragXY,vec2(.06711056,.00583715)))+flyF.time.y*.618034)&&(in_<0.||to<out_)){at=own.rgb;return vec3(to,3.,0.);}} // its rim, and its coming and going, by the noise that the rebuild gathers
  if(in_<0.)return vec3(0.);
  at=s+w*out_;
  // Which way the wall looks: across our own, or back at it. Four metres round the place say so for a whole front, one texel would change its mind at every step of the stair.
  float across=0.,facing=0.;
  for(int i=0,m=int(flyF.sunSize.x)/2;i<m;i++){float g=i%2==0?1.:-1.,v=g*flyStands(at.xz+(i<2?aside.xz:n.xz)*(4.*k*g),at.y-.5,f,up.xy);if(i<2)across+=v;else facing+=v;}
  return vec3(max(out_,.1),at.y>=h-1.&&flyTall((at+w*.8).xz)<at.y+1.5?2.:step(abs(facing),abs(across)),flySunOnce(p+V*(w*max(out_-.5,0.))));
}
#undef flyTall
`;

const FACADE = `    vec2 hit = vec2(cUv.x * vCityM.z, vCityM.x) + R.xy * 26. / max(R.z, .10);
    float lot = floor(hit.x / 31.), lr = cityHash(vec2(lot, cSeed));
    float under = smoothstep(5., -5., hit.y - (4. + cRoofs * mix(.35, 1.35, lr)));
`, REAL = `    float under, lot, lr, blur = 2.5; vec2 hit; bool turned = real.y == 1.;
    if (known > .5) {
      vec2 block = floor(there.xz / (31. * flyF.eye.w)); lot = block.x + 57. * block.y; lr = cityHash(block);
      blur = clamp(log2(flyF.flags.y * (length(vViewPosition) / flyF.eye.w + real.x) * float(textureSize(uKitA, 0).x) / 12.8) + .6, 3.2, 7.); // a mirrored window is as far away as the whole way of the light
      hit = vec2(turned ? R.z * real.x : cUv.x * vCityM.z + R.x * real.x, vCityM.x + R.y * real.x); under = step(.05, real.x) * (2. * known - 1.);
    } else {
      hit = vec2(cUv.x * vCityM.z, vCityM.x) + R.xy * 26. / max(R.z, .10); lot = floor(hit.x / 31.); lr = cityHash(vec2(lot, cSeed));
      under = smoothstep(5., -5., hit.y - (4. + cRoofs * mix(.35, 1.35, lr))) * (1. - 2. * known);
    }
`, LIT = `      face *= hit.y < 0. ? vec3(.22) : sun * (.03 + mix(.30, .10, uCinemaLight.z) * across * smoothstep(-6., 6., hit.y - line)) + uCinemaHorizon * .55;
      seen = mix(seen, face * mix(1., .25, uArchitectureNight), under);
`, TRULY = `      if (real.y > 2.5) { seen = mix(seen, there, under); under = 0.; }
      else if (known > .5) {
        if (real.y > 1.5) face = hit.y < 5. ? vec3(.10) : mix(vec3(.13, .125, .12), vec3(.42, .40, .37), lr * lr) * (.75 + .5 * cityNoise(there.xz / flyF.eye.w * .13));
        float to = real.y > 1.5 ? max(uCinemaKey.y, 0.) : turned ? max(0., -sign(R.x) * dot(uCinemaKey, T)) : across;
        face *= sun * (.02 + .30 * to * real.z) + (real.y > 1.5 ? flyF.amb[0] : flyF.amb[4]).rgb * .318; // its shade has the light of all shade, blue while the sun is gold
      } else face *= hit.y < 0. ? vec3(.22) : sun * (.03 + .30 * across * smoothstep(-6., 6., hit.y - line)) + uCinemaHorizon * .55;
      // By day a part of the wide glow stays: panes bend, and shade in a mirror would else be a hole in the tower.
      seen = mix(seen, face * mix(known > .5 ? 1.5 : 1., .25, uArchitectureNight), under * (known > .5 ? mix(.65, 1., uArchitectureNight) * exp(-real.x / mix(3000., 420., uCinemaLight.z * gold)) : 1.)); // toward a low sun the houses behind drown in its glow
      if (known > .5) { // the lit windows that follow: a whole town of them now, not one house, and none on its roofs; its streets glow
        if (real.y > 1.5 && hit.y < 5.) seen += under * lamps * vec3(1., .66, .36) * .10;
        under *= real.y > 1.5 ? 0. : .5;
      }
`;
const TILT = 'cSeed) * 2. * cPane.z;', CALM = 'cSeed) * 2. * mix(cPane.z, min(cPane.z, .0022), step(.5, flyTownKnown(vViewPosition)));'; // an eighth of a degree: one shape, broken at the frames
const FINE = 'textureLod(uKitA, vec3(hit / vec2(12.8, 14.4), uFam[0].z), 2.5)', FILTERED = FINE.replace('2.5)', 'blur)');
// One roof, one house: its stone and its windows are the same all along.
const HOUSES = [['vec2 block = floor(there.xz / (31. * flyF.eye.w)); lot = block.x + 57. * block.y; lr = cityHash(block);', 'lot = floor(roof / 2.7); lr = cityHash(vec2(lot, 3.));'], ['uFam[0].z', 'uFam[known > .5 ? lr < .40 ? 0 : lr < .56 ? 8 : lr < .70 ? 24 : lr < .84 ? 44 : 4 : 0].z']]; // masonry, deco, precast, stone of the eighties, glass (families.js)
// One ray into the town for every pixel of a wall: from a pane to what it mirrors, else from a wall in the shade to the glass that throws the sun back at it.
const TRACE = `  float known = flyTownKnown(vViewPosition), roof = 0.; vec3 real = vec3(0.), there, back = ${SECOND_SUN_WAY};
  bool thrown = known > .5 && ${SECOND_SUN_ASKS}; known *= smoothstep(.3, .5, cGlass); // what is mostly brick is no mirror
  if (known > .5 || thrown) { vec3 ray = thrown ? back : dir; real = flyTownHit(-vViewPosition, cNw, ray, T * sign(dot(ray, T)), there, roof); }
`;
/** From city/material.js: the text of its surface, with the real town in the glass. */
export function townInGlass(surface) {
  if (!TOWN_GLASS_ON) return surface;
  let out = surface;
  for (const [from, to] of [[TILT, CALM], ['/* the town */', TRACE], [FACADE, REAL], [FINE, FILTERED], [LIT, TRULY], ...(OWN_GLASS_ON ? HOUSES : [])]) {
    if (out.split(from).length !== 2) throw new Error('town-glass: city/material.js changed');
    out = out.replace(from, () => to);
  }
  return out;
}
