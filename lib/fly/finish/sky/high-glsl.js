/**
 * The high layers: cirrus ten kilometres up and a mackerel field at four or five. Both are skins, met once by a ray,
 * read from one tile (art/finish/sky/high-clouds.py). They stand in the sun long after the land has lost it, so they
 * have a light of their own: gold, then rose, then crimson from below while the west is already dark.
 */
export const HIGH_TILE_M = 88000;
export const HIGH_CLOUD_GLSL = /* glsl */ `
uniform sampler2D uSkyHighMap;   // fibres of ice, height of the cells, where each stands
uniform vec4 uSkyHigh;           // height of the ice and of the cells above the base (m), cover of each
uniform vec4 uSkyHighAt;         // the eye in the ice's own air and in the cells' (uv)
uniform vec3 uSkySunHigh,uSkySunMid;
// Metres along the ray to a height above the bases, or a negative number.
float skyMeet(vec3 path,float height){
  float c=path.z-height,q=path.y*path.y-4.*path.x*c;if(q<0.)return -1.;
  q=-.5*(path.y+(path.y<0.?-1.:1.)*sqrt(q));float u=q/path.x,v=c/q;
  return u>0.&&v>0.?min(u,v):max(u,v);
}
// Straight overhead a texel of the tile is forty pixels wide, and the clouds, cut out of it with sharp edges, were made of squares:
// a cubic B-spline in four taps, as long as the tile is seen larger than it is.
vec3 skyTile(vec2 uv,float lod){
  if(lod>=0.)return textureLod(uSkyHighMap,uv,lod).rgb;
  vec2 p=uv*1024.-.5,f=fract(p),a=(1.-f)*(1.-f)*(1.-f)/6.,b=(4.+f*f*(3.*f-6.))/6.,d=f*f*f/6.,g=a+b;p+=.5-f;
  vec4 q=vec4(p-1.+b/g,p+1.+d/(1.-g))/1024.;
  return mix(mix(mix(textureLod(uSkyHighMap,q.zw,0.).rgb,textureLod(uSkyHighMap,q.xw,0.).rgb,g.x),mix(textureLod(uSkyHighMap,q.zy,0.).rgb,textureLod(uSkyHighMap,q.xy,0.).rgb,g.x),g.y),textureLod(uSkyHighMap,uv,0.).rgb,smoothstep(-1.,0.,lod));
}
// Crystals of ice bend light by 22 degrees: a ring round sun and moon where their veil lies, red and sharp inside, and beside a low sun
// a false one on either hand: a soft pale patch, a breath of red toward the sun, a white tail away from it. How much brighter the ice is there; none where it is thin.
vec3 skyHalo(vec3 dir,vec3 lamp,float veil){
  float a=degrees(acos(clamp(dot(dir,lamp),-1.,1.)));if(a<20.5||a>40.)return vec3(0.);
  vec3 rim=a-vec3(21.7,22.0,22.25),ring=smoothstep(-.9,.7,rim)*exp(-max(rim,0.)*vec3(.62,.52,.46));
  float level=(dir.y-lamp.y)/.038,dog=smoothstep(20.6,22.9,a)*exp(-max(a-22.6,0.)*.24)*exp(-level*level)*(1.-smoothstep(.25,.62,lamp.y));
  return veil*(.42*ring+1.05*dog*mix(vec3(1.15,.97,.85),vec3(1.),smoothstep(21.2,23.4,a)));
}
// Light (not yet weighted) and transmittance of the ice where the ray meets it.
vec4 skyIce(vec3 dir,float s,float cone){
  vec2 p=uSkyHighAt.xy+dir.xz*s/${HIGH_TILE_M.toFixed(1)};float up=abs(dir.y+s*1.57e-7),lod=log2(s*cone/sqrt(max(up,.05))/${(HIGH_TILE_M / 1024).toFixed(1)});
  vec2 bent=mat2(.96,.28,-.28,.96)*p;
  float fine=textureLod(uSkyHighMap,bent*5.3,max(lod+2.4,0.)).r,far=skyTile(p*.37+.31,lod-1.4).b;
  float field=smoothstep(1.02-1.15*uSkyHigh.z,1.45-.95*uSkyHigh.z,far+.55*skyTile(p*1.7+.6,lod+.8).b);
  // Fibres inside the fibres: the tile is too coarse for what stands overhead.
  float ice=skyTile(p,lod).r*(.34+3.4*fine)+.05*field;
  float tau=2.1*ice*field*(.35+.9*uSkyHigh.z)/max(up,.16)*mix(.55,1.,up);
  vec3 lamp=uCinemaSun.y<-.148?uSkyKey:uCinemaSun; // by night the moon
  float mu=dot(dir,lamp),T=exp(-min(tau,2.6));
  // Ice throws light forward: silk against the sun, thin white opposite it.
  vec3 light=uSkySunHigh*(.115+.62*skyHG(mu,.62)+.10*skyHG(mu,.93))*(1.+skyHalo(dir,lamp,smoothstep(.10,.55,tau))*smoothstep(0.,.05,lamp.y))+uSkyDome*.42;
  return vec4(light,T);
}
vec4 skyMackerel(vec3 dir,float s,float cone){
  vec2 p=uSkyHighAt.zw+dir.xz*s*2.3/${HIGH_TILE_M.toFixed(1)};float up=abs(dir.y+s*1.57e-7),lod=log2(s*2.3*cone/sqrt(max(up,.05))/${(HIGH_TILE_M / 1024).toFixed(1)});
  float place=skyTile(p*.29+.17,lod-1.5).b*.8+skyTile(p*1.3+.7,lod+.4).b*.45,cover=uSkyHigh.w;
  float field=smoothstep(.98-.95*cover,1.30-.75*cover,place);if(field<=.001)return vec4(0.,0.,0.,1.);
  vec2 sun=normalize(uCinemaSun.xz+1e-5)*.0011;
  float top=skyTile(p,lod).g,toward=skyTile(p+sun,lod+.5).g,rag=skyTile(p*4.7+.3,lod+2.2).g;
  top=top*.80+rag*.20;
  // A field of cells; as it closes it becomes one sheet with cells in it, and the sun a pale disc.
  float body=smoothstep(.62-.52*field,1.10-.40*field,top),tau=(4.2*body*body+1.7*smoothstep(.62,1.,cover))*field/max(up,.22),T=exp(-min(tau,6.));
  float mu=dot(dir,uCinemaSun),face=clamp(.62+1.5*(top-toward)*mix(1.6,.7,clamp(uCinemaSun.y*2.,0.,1.)),.18,1.35);
  vec3 light=uSkySunMid*(face*(.20+.5*skyHG(mu,.5))+.30*exp(-1.4*tau)*skyHG(mu,.8))+uSkyDome*mix(.36,.55,top);
  return vec4(light,T);
}
`;
