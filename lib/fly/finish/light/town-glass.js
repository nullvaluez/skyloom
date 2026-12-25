import { TOWN_GLASS_ON } from './gate.js';

/**
 * Glass sees the real town (audit/light.md, section 4). CITY's panes mirrored a
 * facade nobody had built, 26 m across the street. Now the mirrored ray goes
 * through the heights of all that stands round the eye (heights.js): it ends on
 * the wall opposite, on a roof three streets away or in the open sky, and asks
 * the sun maps whether there is sun. Beyond two kilometres, and where the
 * heights are not drawn yet, the old facade stands in.
 */
export const townGlsl = (reversed) => /* glsl */ `
uniform highp sampler2DArray flyHeights;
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
// The player's own aircraft: a hull, a wing, a fin. o from its middle, d the ray (true, m). Metres to it, 0: the ray passes by. n: the way its skin faces there.
float flyJetHit(vec3 o,vec3 d,out vec3 n){
  n=vec3(0.,1.,0.);float L=flyF.jet[0].w,b=dot(o,d);if(flyF.jet[2].w<.5||b>0.||b*b<dot(o,o)-.36*L*L)return 0.;
  vec3 R=flyF.jet[1].xyz,U=flyF.jet[2].xyz,B=cross(R,U),p=vec3(dot(o,R),dot(o,U),dot(o,B)),v=vec3(dot(d,R),dot(d,U),dot(d,B)),r=vec3(.05,.055,.5)*L,P=p/r,V=v/r;
  float t=1e4,a=dot(V,V),h=dot(P,V),q=h*h-a*(dot(P,P)-1.);if(q>0.){t=(-h-sqrt(q))/a;vec3 m=normalize((P+V*t)/r);n=R*m.x+U*m.y+B*m.z;}
  float w=-p.y/v.y;vec3 e=p+v*w;float u=abs(e.x)*2./flyF.jet[1].w;if(w>0.&&w<t&&u<1.&&e.z>mix(-.12,.17,u)*L&&e.z<mix(.31,.27,u)*L){t=w;n=v.y>0.?-U:U;}
  w=-p.x/v.x;e=p+v*w;u=e.y/(.2*L);if(w>0.&&w<t&&u>0.&&u<1.&&e.z>mix(.24,.41,u)*L&&e.z<mix(.46,.5,u)*L){t=w;n=v.x>0.?-R:R;}
  return t<1e4?t:0.;
}
/**
 * What a mirror sees of the town. p: its place (view space), n: the way it faces, d: the mirrored ray, aside: along the wall, the way the ray goes (true).
 * x: metres to it, 0: nothing stands there. y: 0 a wall that looks back, 1 one that stands across, 2 a roof or the street, 3 the player's aircraft. z: how much sun is on it. at: the place there (scene).
 */
#define flyTall(q) (up.x+${reversed ? 'textureLod(flyHeights,vec3(vec2((q).x-f.x,f.y-(q).y)*f.z+.5,f.w),0.).r' : '(1.-textureLod(flyHeights,vec3(vec2((q).x-f.x,f.y-(q).y)*f.z+.5,f.w),0.).r)'}*up.y)
// How much of the four texels round p stands higher than y. Half of it is a straight line along a wall that lies across the texels, where each by itself is a stair.
float flyStands(vec2 p,float y,vec4 f,vec2 up){
  vec2 q=(vec2(p.x-f.x,f.y-p.y)*f.z+.5)*vec2(textureSize(flyHeights,0).xy)-.5,g=fract(q);ivec3 i=ivec3(floor(q),f.w);const ivec3 X=ivec3(1,0,0),Y=ivec3(0,1,0);
  vec4 h=vec4(texelFetch(flyHeights,i,0).r,texelFetch(flyHeights,i+X,0).r,texelFetch(flyHeights,i+Y,0).r,texelFetch(flyHeights,i+X+Y,0).r);h=step(y,up.x+${reversed ? 'h' : '(1.-h)'}*up.y);
  return mix(mix(h.x,h.y,g.x),mix(h.z,h.w,g.x),g.y);
}
vec3 flyTownHit(vec3 p,vec3 n,vec3 d,vec3 aside,out vec3 at){
  mat3 V=mat3(viewMatrix);float k=flyF.eye.w;vec3 q=p-viewMatrix[3].xyz,s=vec3(dot(V[0],q),dot(V[1],q)/dot(V[1],V[1]),dot(V[2],q)),w=vec3(d.x*k,d.y,d.z*k);
  vec2 e=s.xz-flyF.eye.xz;s.y+=dot(e,e)*flyF.bend.z;s.xz+=n.xz*1.2*k; // the maps are drawn on a flat earth
  vec4 f=flyF.fieldAt[0],up=flyF.fieldUp[0];if(max(abs(s.x-f.x),abs(s.z-f.y))*f.z>.499-700.*k*f.z){f=flyF.fieldAt[1];up=flyF.fieldUp[1];} // one map for the whole ray
  // On until the ray is under something, then back and forth until one knows where it went in.
  float t=4.,out_=0.,in_=-1.,h=0.;int left=5;at=s;
  for(int i=0,m=int(flyF.sunSize.x)*3;i<m;i++){ // to 600 m; a loop of a known length would be written out
    vec3 o=s+w*t;float a=flyTall(o.xz);
    if(in_<0.?o.y<a:flyStands(o.xz,o.y,f,up.xy)>.5){in_=t;h=max(a,o.y);}else out_=t;
    if(in_<0.)t+=max(6.,.2*t);else if(--left<0)break;else t=.5*(out_+in_);
  }
  vec3 skin,o=s-flyF.jet[0].xyz;float jet=flyJetHit(vec3(o.x/k,o.y,o.z/k),d,skin);
  if(jet>0.&&(in_<0.||jet<out_))return vec3(jet,3.,max(0.,dot(skin,flyF.sunDir.xyz)));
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
    vec3 dir = T * R.x + cNw * R.z; dir.y = R.y;
`, REAL = `    vec3 dir = T * R.x + cNw * R.z, real = vec3(0.), there; dir.y = R.y;
    float known = flyTownKnown(vViewPosition) * smoothstep(.3, .5, cGlass), under, lot, lr, blur = 2.5; vec2 hit; bool turned = false; // not for what is mostly brick
    if (known > .5) {
      real = flyTownHit(-vViewPosition, cNw, dir, T * sign(R.x), there); turned = real.y == 1.;
      vec2 block = floor(there.xz / (31. * flyF.eye.w)); lot = block.x + 57. * block.y; lr = cityHash(block);
      blur = clamp(log2(flyF.flags.y * (length(vViewPosition) / flyF.eye.w + real.x) * float(textureSize(uKitA, 0).x) / 12.8) + 1., 4.7, 7.); // a mirrored window is as far away as the whole way of the light
      hit = vec2(turned ? R.z * real.x : cUv.x * vCityM.z + R.x * real.x, vCityM.x + R.y * real.x); under = step(.05, real.x) * (2. * known - 1.);
    } else {
      hit = vec2(cUv.x * vCityM.z, vCityM.x) + R.xy * 26. / max(R.z, .10); lot = floor(hit.x / 31.); lr = cityHash(vec2(lot, cSeed));
      under = smoothstep(5., -5., hit.y - (4. + cRoofs * mix(.35, 1.35, lr))) * (1. - 2. * known);
    }
`, LIT = `      face *= hit.y < 0. ? vec3(.22) : sun * (.03 + mix(.30, .10, uCinemaLight.z) * across * smoothstep(-6., 6., hit.y - line)) + uCinemaHorizon * .55;
      seen = mix(seen, face * mix(1., .25, uArchitectureNight), under);
`, TRULY = `      if (real.y > 2.5) face = vec3(.34, .37, .40) * (sun * .32 * real.z + flyF.amb[4].rgb * .318);
      else if (known > .5) {
        if (real.y > 1.5) face = hit.y < 5. ? vec3(.10) : mix(vec3(.13, .125, .12), vec3(.42, .40, .37), lr * lr) * (.75 + .5 * cityNoise(there.xz / flyF.eye.w * .13));
        float to = real.y > 1.5 ? max(uCinemaKey.y, 0.) : turned ? max(0., -sign(R.x) * dot(uCinemaKey, T)) : across;
        face *= sun * (.02 + .30 * to * real.z) + (real.y > 1.5 ? flyF.amb[0] : flyF.amb[4]).rgb * .318; // its shade has the light of all shade, blue while the sun is gold
      } else face *= hit.y < 0. ? vec3(.22) : sun * (.03 + .30 * across * smoothstep(-6., 6., hit.y - line)) + uCinemaHorizon * .55;
      // By day a part of the wide glow stays: panes bend, and shade in a mirror would else be a hole in the tower.
      seen = mix(seen, face * mix(known > .5 ? 1.5 : 1., .25, uArchitectureNight), under * (known > .5 ? mix(.65, 1., uArchitectureNight) : 1.));
      if (known > .5) { // the lit windows that follow: a whole town of them now, not one house, and none on its roofs; its streets glow
        if (real.y > 1.5 && hit.y < 5.) seen += under * lamps * vec3(1., .66, .36) * .10;
        under *= real.y > 1.5 ? 0. : .5;
      }
`;
const TILT = 'cSeed) * 2. * cPane.z;', CALM = 'cSeed) * 2. * mix(cPane.z, min(cPane.z, .0022), step(.5, flyTownKnown(vViewPosition)));'; // an eighth of a degree: one shape, broken at the frames
const FINE = 'textureLod(uKitA, vec3(hit / vec2(12.8, 14.4), uFam[0].z), 2.5)', FILTERED = FINE.replace('2.5)', 'blur)');
/** From city/material.js: the text of its surface, with the real town in the glass. */
export function townInGlass(surface) {
  if (!TOWN_GLASS_ON) return surface;
  let out = surface;
  for (const [from, to] of [[TILT, CALM], [FACADE, REAL], [FINE, FILTERED], [LIT, TRULY]]) {
    if (out.split(from).length !== 2) throw new Error('town-glass: city/material.js changed');
    out = out.replace(from, () => to);
  }
  return out;
}
