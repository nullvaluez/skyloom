/**
 * What stands in the sky over the table: the sun's disc, the moon with its seas and its true phase, the Milky Way
 * where it really is, and in the far north the aurora. Drawn by the composite in open sky only; haze, water and the light in the shade never see them.
 * The stars are points of their own (stars.js). uLivNight and its frame come from ../../night-sky.js.
 */
export const SKY_BODIES_GLSL = /* glsl */ `
uniform vec4 uLivNight;                     // Milky Way, -, how much of the moon is lit, time (s)
uniform vec3 uLivGalPole,uLivGalCenter;
uniform vec3 uSkyMoonTint;                  // the moon's light after its way through the air
uniform vec4 uSkyFrame;                     // z: this frame's share of a step
uniform vec4 uSkyAurora;                    // how strong, time (s), the way to the magnetic pole (x, z)
float skyLump(vec3 p){return textureLod(uSkyNoise,p,0.).b;}
vec3 skyMoon(vec3 ray){
  float at=dot(ray,uCinemaMoon);if(at<.97||uCinemaOptics.w<=0.)return vec3(0.);
  const float R=.00469;float wide=acos(min(at,1.)),edge=max(fwidth(wide),2e-5);
  // In clear air its glow is small: a bright rim, then almost nothing after two degrees; the wide one is in the sky itself (sky-table.js).
  vec3 light=uSkyMoonTint*uLivNight.z*(.030*exp(-max(wide-R,0.)/.0042)+.0065*exp(-wide/.022));
  float disc=1.-smoothstep(R-edge,R+edge,wide);
  if(disc>0.){
    vec3 t=normalize(cross(uCinemaMoon,vec3(1e-4,1.,0.))),b=cross(t,uCinemaMoon);vec2 d=vec2(dot(ray,t),dot(ray,b))/R;
    float r=min(dot(d,d),1.);vec3 n=t*d.x+b*d.y-uCinemaMoon*sqrt(1.-r);
    // The dark seas of the left and upper half, and bright young craters.
    float sea=smoothstep(.40,.62,skyLump(vec3(d*.16+.37,.11))*.65+skyLump(vec3(d*.42+.9,.53))*.35+.14*(1.-smoothstep(-.6,.9,d.x-.5*d.y)));
    float lit=mix(.035,1.,smoothstep(-.05,.07,dot(n,uCinemaSun)));
    light+=uSkyMoonTint*disc*lit*mix(.42,.17,sea)*(.72+.28*sqrt(1.-r));
  }
  return light*uCinemaOptics.w;
}
vec3 skyMilkyWay(vec3 r){
  float b=dot(r,uLivGalPole),toward=max(0.,dot(r,uLivGalCenter)),band=exp(-b*b/.030),core=exp(-b*b/.0036),bulge=pow(toward,5.)*exp(-b*b/.016);
  vec3 g=vec3(dot(r,uLivGalCenter),dot(r,cross(uLivGalPole,uLivGalCenter)),b);
  float clouds=skyLump(g*.55+.2)*.6+skyLump(g*1.7+.4)*.4,lanes=smoothstep(.40,.66,skyLump(g*vec3(.8,.8,2.1)+.7)*.6+skyLump(g*vec3(2.3,2.3,5.)+.3)*.4);
  float glow=(band*.34+core*.40+bulge*.42)*(.5+.85*clouds)*mix(1.,.35,lanes*core*(.6+.4*toward));
  return mix(vec3(.60,.70,.98),vec3(1.,.84,.66),clamp(bulge*1.3+.12,0.,1.))*glow*.9*uLivNight.x*smoothstep(0.,.22,r.y);
}
// Curtains of light along the magnetic oval, from 100 km up: green at their foot, violet where they fade.
vec3 skyAurora(vec3 d){
  if(d.y<.02)return vec3(0.);
  vec3 sum=vec3(0.);vec2 n=uSkyAurora.zw;float t=uSkyAurora.y,shift=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))+uSkyFrame.z);
  for(int i=0;i<18;i++){
    float up=(float(i)+shift)/18.,h=98.+150.*up*up;
    vec2 p=d.xz*(h/(d.y+.045)),q=vec2(dot(p,vec2(-n.y,n.x)),dot(p,n)); // km: along the oval, toward the pole
    float fold=(textureLod(uSkyNoise,vec3(q.x*.00055,t*.0011,.2),2.).b-.5)*430.+(textureLod(uSkyNoise,vec3(q.x*.0023,t*.0035,.6),1.6).b-.5)*110.;
    float rays=.25+1.5*pow(skyLump(vec3(q.x*.021+fold*.002,t*.013,.8)),2.);
    float one=(q.y-190.-fold)/13.,two=(q.y-330.-fold*.7)/20.;
    float veil=(exp(-one*one)+.55*exp(-two*two))*rays*exp(-up*2.6)*smoothstep(0.,.06,up);
    sum+=veil*mix(vec3(.16,1.,.42),vec3(.62,.16,.72),smoothstep(.25,.8,up));
  }
  return sum*uSkyAurora.x*smoothstep(.02,.12,d.y);
}
vec3 skyBodies(vec3 ray){
  float at=dot(ray,uCinemaKey),edge=max(fwidth(at),2e-6);
  vec3 light=uPskySunDisc*smoothstep(.999989-edge,.999989+edge,at)*uCinemaOptics.x;
  if(uCinemaOptics.y>0.&&uLivNight.x>0.)light+=skyMilkyWay(ray)*uCinemaOptics.y;
  if(uSkyAurora.x>0.)light+=skyAurora(ray);
  return light+skyMoon(ray);
}
`;
