/**
 * Reading the sun maps (sun.js): how much of the sun's disc a point sees. The
 * maps nest round the eye, so the first one that holds the point is the finest.
 * A few looks toward the sun find what stands in the way and how far off; that
 * distance times the size of the sun is the width of the soft edge, and a few
 * filtered compares over that width are the answer. The surface is compared as
 * the plane it is, so no shadow lets go of the wall it falls from. The noise
 * turns every frame and the rebuild gathers it.
 */
export const MAP_W = 4096, MAP_H = 2048;
/** Texture units: three hands them out from 0 and never comes this far. This one compares, the next reads the same texture. */
export const SUN_UNIT = 29, HEIGHT_UNIT = 31, JET_UNIT = 28, TREE_UNIT = 27; // heights.js, mirror-jet.js, tree-shade.js
/** The height above a tree's foot that is one in the picture of its shade (m). */
export const TREE_SHADE_M = 48;
/** Metres a texel across the light, near to far. */
export const SUN_CELLS = [0.125, 0.25, 0.5, 1.1, 2.4, 5.5, 13, 30];
export const MAPS = SUN_CELLS.length, HERO = MAPS, WING = MAPS + 1, WAS = MAPS + 2, SLOTS = MAPS + 3;
/** What the lookup needs of the frame block (frame-block.js). */
export const SUN_FIELDS = {
  sunAt: SLOTS * 3, // view space to a map: units across and up from its middle, height above its far plane
  sunTile: SLOTS, // 1 / width, 1 / height, depth in units, layer (below 0: not there)
  sunInfo: 1, // half the sun's angle, how much of a shadow there is (0: no maps), share of the new state of the map that is passing over, that map
  sunTop: 1, // height above which nothing throws a shadow (scene y), units along the light a metre of height, the farthest it is looked for
  sunSize: 1, // 8; width and height of a map in texels
  tree: 7, // the shade of far trees (tree-shade.js), new and old: across, up, how a point slides down the light onto its plane; then how much of the new one shows, whether there is one, where it begins (m)
};

/** The same for the maps of heights (heights.js): middle (scene x, z), 1 / width, layer (below 0: not there); then lowest height and depth of each map, and in the third of the first how far glass may look into them. */
export const HEIGHT_FIELDS = { fieldAt: 3, fieldUp: 3, jet: 3, placeAt: 1 }; // jet, for the glass (mirror-jet.js): where the player's aircraft is (scene) and how many metres its picture shows, the picture's right and how much of it is there, its up and the aircraft's heading. placeAt: where the light of places is known: middle (scene x, z), 1 / half width, strength

export const sunGlsl = ({ reversed = true } = {}) => /* glsl */ `
uniform highp sampler2DArrayShadow flySunMap;
uniform highp sampler2DArray flySunDepth;
const mat2 FLY_SUN_TURN=mat2(-.7373688,.6754903,-.6754903,-.7373688); // the golden angle
float flySunLit=1.; // what the last light found, for terms of a material's own
vec3 flySunPlace(int s,vec3 p){vec4 v=vec4(p,1.);return vec3(dot(flyF.sunAt[s*3],v),dot(flyF.sunAt[s*3+1],v),dot(flyF.sunAt[s*3+2],v));}
vec2 flySunCell(int s){return 1./(flyF.sunTile[s].xy*flyF.sunSize.yz);}
float flySunBias(vec2 slope,vec2 cell){return .6*dot(abs(slope),cell)+.25*max(cell.x,cell.y);}
// p in view space; px, py: its steps to the next pixels. How often a loop of this text runs stands in the block (sunSize.x is 8): told
// the number, D3D writes every step of every loop out, and each lit material of the game grows by six hundred instructions.
float flySunSeen(vec3 p,vec3 px,vec3 py){
  // The maps are drawn on a flat earth. Things stand lower the farther they are.
  vec3 up=viewMatrix[1].xyz;float k2=dot(up,up),rise=dot(p,up)/k2;p+=up*(dot(p,p)-rise*rise*k2)*flyF.bend.z;
  float e=fract(52.9829189*fract(dot(flyFragXY,vec2(.06711056,.00583715)))+flyF.time.y*.618034),e2=fract(e*7.3+.37),lit=1.;
  float wide=min((flyF.sunTop.x-flyF.eye.y-rise)*flyF.sunTop.y,flyF.sunTop.z)*flyF.sunInfo.x;vec2 o=vec2(cos(6.2831853*e),sin(6.2831853*e));
  int n=int(flyF.sunSize.x),s=0;
  // The land in the finest map that holds the place (s below 8), then the player's aircraft (8) and the traffic (9). A map of the land knows
  // nothing of what stands beyond its far plane: with a low sun behind the eye a street a mile ahead lies in the frame of the finest map,
  // and the towers between are in the coarser ones only.
  for(int left=n+2;left>0&&s<n+2;left--){ // and never the old state of a map (10): that would throw all it holds onto whatever lies behind it
    bool land=s<n;vec4 t=flyF.sunTile[s];vec3 q=flySunPlace(s,p);float edge=max(abs(q.x)*t.x,abs(q.y)*t.y),far=wide,w=0.,part=1.;
    if(t.w<0.||edge>(land?.49-.05*e2:.5)||land&&(q.z<0.||wide<=0.)){s++;continue;}
    if(land){
      if(s==n-1)part=smoothstep(.44,.36,edge);
      if(s==int(flyF.sunInfo.w)&&e>flyF.sunInfo.z){ // its new state is not all there yet
        vec4 u=flyF.sunTile[${WAS}];vec3 v=flySunPlace(${WAS},p);if(max(abs(v.x)*u.x,abs(v.y)*u.y)<.5&&v.z>0.){s=${WAS};t=u;q=v;}
      }
    }else{
      // Among the aircraft themselves one looks for what is in the way. From the ground below they are all as good as equally far.
      far=.5*t.z*flyF.sunInfo.x;if(q.z<=0.)w=.5*t.z-q.z;
    }
    // The rise of the surface toward the sun a unit across and a unit up the map: it is compared as the plane it is.
    vec3 a=flySunPlace(s,p+px)-q,b=flySunPlace(s,p+py)-q;float d=a.x*b.y-a.y*b.x;
    vec2 slope=vec2(b.y*a.z-a.y*b.z,a.x*b.z-b.x*a.z)/(abs(d)>1e-20?d:1e-20);slope*=min(1.,20./max(max(abs(slope.x),abs(slope.y)),1e-3));
    vec2 cell=flySunCell(s);float big=max(cell.x,cell.y);
    if(w==0.){
      // How far off do the things stand that hide a part of the sun? The looks go out from under a texel to the widest edge anything
      // here could throw. Only what lies inside the sun's own cone counts.
      vec2 sum=vec2(0.);float bias=flySunBias(slope,cell),grow=exp2(log2(max(far/(.5*big),6.))*.125),r=.5*big*exp2(log2(grow)*e2);
      for(int i=0;i<n;i++){
        vec2 c=o*r,uv=(q.xy+c)*t.xy;float h=${reversed ? '' : '1.-'}textureLod(flySunDepth,vec3(uv+.5,t.w),0.).r,over=h*t.z-q.z-dot(slope,c);
        if(h>0.&&over>bias&&over*flyF.sunInfo.x+1.5*big>r&&max(abs(uv.x),abs(uv.y))<.5)sum+=vec2(over,1.);
        o=FLY_SUN_TURN*o;r*=grow;
      }
      w=sum.x/max(sum.y,1.);
    }
    if(w>0.){
      // Six filtered compares over the soft edge that distance gives, in a map whose texels fit it.
      w*=flyF.sunInfo.x;int m=s;
      if(s<n||s==${WAS})for(int i=s==${WAS}?int(flyF.sunInfo.w)+1:s+1;i<n;i++)if(w>6.*max(cell.x,cell.y)){m=i;cell=flySunCell(i);}
      t=flyF.sunTile[m];q=flySunPlace(m,p);q.z+=flySunBias(slope,cell);vec2 r=max(vec2(w),cell);float sum=0.;
      for(int i=0;i<n-2;i++){
        vec2 c=o*r*sqrt((float(i)+e2)/6.);float z=clamp((q.z+dot(slope,c))/t.z,0.,1.);
        sum+=textureGrad(flySunMap,vec4((q.xy+c)*t.xy+.5,t.w,${reversed ? 'z' : '1.-z'}),vec2(0.),vec2(0.));
        o=FLY_SUN_TURN*o;
      }
      lit*=mix(1.,sum/6.,part);
    }
    s=land?n:s+1;
  }
  return lit;
}
#ifdef FLY_UNDER_TREES
uniform highp sampler2DArray flyTreeMap;
vec2 flyTreeAt(int i,vec3 w,float level){
  vec4 a=flyF.tree[i],b=flyF.tree[i+1],c=flyF.tree[i+2];vec2 g=w.xz+c.xy*(w.y-c.z),uv=vec2(dot(g,a.xy)+a.z,dot(g,b.xy)+b.z);float e=max(abs(uv.x-.5),abs(uv.y-.5));
  return e<.5?textureLod(flyTreeMap,vec3(uv,a.w),level).rg*smoothstep(.5,.43,e):vec2(0.);
}
// What the trees between here and the sun leave of it, from where the sun maps hold none on. flyAbove: metres over the ground.
float flyTreeSun(vec3 p){
  vec4 m=flyF.tree[6];float d=length(p),near=smoothstep(m.z,m.w,d/flyF.eye.w);if(m.y<=0.||near<=0.)return 1.;
  vec3 q=p-viewMatrix[3].xyz,up=viewMatrix[1].xyz,w=vec3(dot(viewMatrix[0].xyz,q),dot(up,q)/dot(up,up),dot(viewMatrix[2].xyz,q));
  vec2 far=w.xz-flyF.eye.xy*vec2(1.,0.)-vec2(0.,flyF.eye.z);w.y+=dot(far,far)*flyF.bend.z; // the world sinks with its distance
  // While a new picture passes over the old one each pixel asks one of them by chance: one question in the text, and the rebuild mixes them.
  int i=fract(52.9829189*fract(dot(flyFragXY,vec2(.06711056,.00583715)))+flyF.time.y*.618034)<m.x?0:3;vec2 t=flyTreeAt(i,w,log2(max(d/flyF.eye.w*flyF.flags.y*.55,1e-3)));
  if(t.x<.004)return 1.;float over=t.y/t.x*${TREE_SHADE_M.toFixed(1)};
  return mix(1.,exp(-4.*t.x*smoothstep(flyAbove-2.5,flyAbove+1.,over)),near);
}
#else
#define flyTreeSun(p) 1.
#endif
float flySunShadow(vec3 p,vec3 px,vec3 py){return flyF.sunInfo.y>0.?mix(1.,flySunSeen(p,px,py)*flyTreeSun(p),flyF.sunInfo.y):1.;}
`;

/** Steps of the surface on the screen, taken where the light chunk starts: later the flow may have parted. */
export const SUN_STEPS = 'vec3 flySunStepX = dFdx( geometryPosition ), flySunStepY = dFdy( geometryPosition );';
/** After three has asked its light: the same words for every material, whether its mesh says receiveShadow or not. FLY_SUN_THROUGH: light comes through it from behind. */
export const SUN_CALL = `
#ifdef FLY_SUN_THROUGH
		flySunLit = flySunShadow( geometryPosition, flySunStepX, flySunStepY );
#else
		flySunLit = dot( geometryNormal, directLight.direction ) > 0. ? flySunShadow( geometryPosition, flySunStepX, flySunStepY ) : 0.;
#endif
		directLight.color *= flySunLit;`;
/**
 * For an aircraft, before the lines above. Where the light ends on a round hull it grazes: a texel of the map lies stretched over the
 * metal there, and the flat pieces the hull is made of have turned away while its smooth normal still says lit. Both drew saw teeth a dozen
 * pixels long. So the light goes as the piece itself turns from it (Chiang et al. 2019), and over a curve its last ten degrees fade. A wing,
 * flat as it looks, keeps all of a low sun.
 */
export const SUN_ROUND = /* glsl */ `
float flySunRound(vec3 n,vec3 nx,vec3 ny,vec3 l,vec3 p,vec3 px,vec3 py){
  vec3 f=normalize(cross(px,py));f*=dot(f,p)>0.?-1.:1.;float s=dot(n,l),g=clamp(dot(f,l)/max(s*dot(f,n),1e-3),0.,1.);
  float round_=smoothstep(.15,.6,max(length(nx)/max(length(px),1e-6),length(ny)/max(length(py),1e-6)));
  return g*(1.+g*(1.-g))*mix(1.,smoothstep(0.,.17,s),round_);
}
`;
export const SUN_ROUND_CALL = 'flySunLit *= flySunRound( geometryNormal, dFdx( geometryNormal ), dFdy( geometryNormal ), directLight.direction, geometryPosition, flySunStepX, flySunStepY );\n\t\tdirectLight.color *= flySunLit;';
