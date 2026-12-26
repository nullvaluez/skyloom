/**
 * One sky and one air, for everybody. The sky is a table over the whole dome,
 * drawn once a frame (sky-table.js) with everything in it that is wide: the
 * physical sky, the hour's light along the horizon, the glow of cities, moon and
 * weather. Sun, stars and clouds are drawn over it. Kept free of runtime imports.
 */
export const SKY_TABLE_SIZE = [384, 192];
const [W, H] = SKY_TABLE_SIZE.map((n) => n.toFixed(1));

/** The table's two ways. Across: half the angle from the sun, so the light round it has the finest texels; it is a ring, closed opposite the sun, where its blurred levels must run on or the sea shows a seam. Up: the root of the height over the drawn horizon. */
export const SKY_TABLE_MAP_GLSL = /* glsl */ `
uniform vec4 uSkyTableAt; // toward the sun (x, z), how deep the horizon lies (sine), -
vec2 skyTableUv(vec3 d){
  float n=length(d.xz);vec2 h=n>1e-5?d.xz/n:uSkyTableAt.xy;
  float turn=sqrt(max(0.,.5-.5*dot(h,uSkyTableAt.xy)))*(h.y*uSkyTableAt.x-h.x*uSkyTableAt.y<0.?-1.:1.),up=d.y+uSkyTableAt.z;
  return vec2(.5+.5*turn,((.5+.5*sign(up)*sqrt(min(abs(up),1.)))*(${H}-1.)+.5)/${H});
}
vec3 skyTableRay(vec2 px){
  vec2 t=2.*vec2(px.x/${W},(px.y-.5)/(${H}-1.))-1.;float c=1.-2.*t.x*t.x,s=2.*t.x*sqrt(max(0.,1.-t.x*t.x)),y=clamp(sign(t.y)*t.y*t.y-uSkyTableAt.z,-1.,1.);
  vec2 q=vec2(uSkyTableAt.x*c-uSkyTableAt.y*s,uSkyTableAt.y*c+uSkyTableAt.x*s)*sqrt(1.-y*y);return vec3(q.x,y,q.y);
}
`;

/** cinemaSky keeps its name: water, glass and the environment map follow by themselves. */
export const SKY_TABLE_GLSL = /* glsl */ `${SKY_TABLE_MAP_GLSL}
uniform sampler2D uSkyTable;
vec3 cinemaSky(vec3 ray){return textureLod(uSkyTable,skyTableUv(ray)*vec2(1.,.5),0.).rgb;} // the upper half holds the sky with its clouds (pano.js)
`;

/**
 * Light through s metres of air toward a thing `high` metres above the ground:
 * what comes in, and what is left of the thing's own. Land, sea, towers, far and
 * near cloud all ask here, so they meet at the horizon. By day the air is the same
 * all the way, as on the clearest winter day: what is dark takes on 6 % of its light
 * at 3 km, 12 at 6, 25 at 12, 45 at 25, and what lies in the sun hardly changes up to
 * ten: near, middle and far are told apart, and nothing stands in fog. Under a low
 * sun it begins later and glows in the colour of the horizon behind it. By day it takes
 * contrast, never colour: white cloud a hundred kilometres off would turn pink.
 */
export const SKY_AIR_GLSL = /* glsl */ `
uniform vec4 uSkyHaze;  // ground air: extinction (1/m), clear metres, the eye above the ground it lies on (m), day
uniform vec4 uSkyThin;  // hue of thin haze, its share
uniform vec4 uSkyFar;   // where the land ends (m), clear metres of the physical air, metres the small ones of the farthest clouds are taken in, what falls (1 rain with a bow, -1 snow)
float skySunlit=1.;     // how much of the air on the way lies in the sun: below broken cloud, shafts of it
// The air's light comes half from the sun itself, more of it toward the sun: only that part goes in the shadow of a cloud.
float skyInShade(vec3 dir){float m=max(0.,.5+.5*dot(dir,uCinemaSun));return (1.-skySunlit)*mix(.22,.82,m*m*m*m)*smoothstep(-.03,.06,uCinemaSun.y);}
float skyHazeSum(float h){return h<1500.?h:1500.+1400.*(1.-exp(-(h-1500.)/1400.));}
void skyAir(vec3 dir,float s,float high,out vec3 S,out vec3 T){
  const vec3 LUM=vec3(.2126,.7152,.0722);
  // The haze before a thing has the colour of the sky behind it: at its own height, or far clouds are cut out in the colour of the horizon.
  vec3 row=cinemaSky(normalize(vec3(dir.x,max(dir.y,.012-uSkyTableAt.z),dir.z)));
  pskyAerial(dir,s*s/(s+uSkyFar.y)*.001,S,T);
  float clear=dot(T,LUM);
  S=S*uPskySunIllum+row*uPskyGrade.z*(1.-clear);
  // By day the air before far land is a little blue away from the sun and warm toward it; all blue, the land would be taken for the sea.
  float ahead=max(dot(dir,uCinemaSun),0.);S=mix(S,dot(S,LUM)*mix(vec3(.97,1.,1.06),vec3(1.10,1.,.84),ahead*ahead),.42*uSkyHaze.w);
  T=mix(T,vec3(clear),.8*uSkyHaze.w);
  // The mean density of the ground air between two heights, in closed form.
  float a=uSkyHaze.z,d=high-a,dense=abs(d)<1.?exp(-max(0.,a-1500.)/1400.):(skyHazeSum(high)-skyHazeSum(a))/d;
  dense+=.7*(abs(d)<1.?exp(-max(a,0.)/380.):380.*(exp(-max(min(a,high),0.)/380.)-exp(-max(max(a,high),0.)/380.))/abs(d));
  float past=max(0.,s-.35*uSkyHaze.y),far=s/(6.*max(uSkyHaze.y,1500.)),tau=uSkyHaze.x*past*past/(past+uSkyHaze.y)*max(dense,0.);
  tau*=1.+.7*(1.-uSkyHaze.w)*far*sqrt(far); // under a low sun the last stretch of land glows and runs into the sky without an edge
  vec3 haze=1.-exp(-tau*vec3(.9,1.,1.12));
  vec3 glow=mix(row,dot(row,LUM)*uSkyThin.rgb,uSkyThin.w*exp(-.9*tau));
  S=mix(S,glow,haze);T*=1.-haze;
  S*=1.-skyInShade(dir);
  float end=smoothstep(.5*uSkyFar.x,.97*uSkyFar.x,s);
  S=mix(S,row,end);T*=1.-end;
}
`;
