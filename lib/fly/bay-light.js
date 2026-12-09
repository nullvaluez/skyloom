import { trueScaleOn } from './true-scale.js';

// Per-frame linear illumination for the Enhanced material path. The opening
// under a wing or a projecting facade sees some ground bounce and blue sky.
// Keep the direct key, normal mapping, cast shadows and solar azimuth intact.
const sat=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const sky=[.67,.78,.97], bounce=[.26,.225,.195], lateBounce=[.18,.19,.24];
const lateCloud=[.76,.83,.97];
export function applyBayLight(e) {
  const sy=e.sunDir[1], day=smooth(-.055,.18,sy)*(1-.52*e.overcast)*(1-.6*e.fog);
  if(day===0)return;
  const low=1-smooth(.085,.42,sy);
  // Under a grazing sun the blue dome still illuminates the dark side.
  e.fill+=day*mix(.24,.21,low);
  for(let i=0;i<3;i++){
    e.fillColor[i]=mix(e.fillColor[i],sky[i],day*(.56-.34*low));
    e.groundColor[i]=mix(e.groundColor[i],mix(bounce[i],lateBounce[i],low),day*.86);
  }
  // Cinema art warms the cloud's upper ambient with the key before the sun
  // is also scattered through it. The open sky is a separate illuminant.
  const k=day*low;
  if(k>0){
    const y=.2126*e.cloudUpper[0]+.7152*e.cloudUpper[1]+.0722*e.cloudUpper[2];
    for(let i=0;i<3;i++)e.cloudUpper[i]=mix(e.cloudUpper[i],y*lateCloud[i],.83*k);
  }
}

// Keep bright forward scatter near the key. Within dense cloud the sun has
// scattered several times; the shaded side also sees the cool sky overhead.
// Runs in the volumetric light integral, before compositing with geometry.
export const BAY_SUN_CLOUD = `
    float bayLow=(1.-smoothstep(.075,.38,uCinemaSun.y))*smoothstep(-.065,.026,uCinemaSun.y)*(1.-.7*uCinemaLight.w);
    float bayOpen=exp(-.72*cloudShade);
    float bayWarm=bayOpen*(.13+.87*smoothstep(.63,.99,mu));
    float bayShelter=bayLow*(1.-bayWarm);
    float bayY=dot(color,vec3(.2126,.7152,.0722));
    color=mix(color,bayY*vec3(.81,.87,1.035),bayShelter*.79)*(1.-.25*bayShelter);
`;

// The boundary layer still converges to the physical horizon. It takes the
// colour of the open sky outside the direct solar lobe in the mid distance.
export const BAY_SUN_AIR = `
  float bayLow=(1.-smoothstep(.09,.40,uCinemaSun.y))*smoothstep(-.055,.026,uCinemaSun.y)*(1.-.6*uCinemaLight.w);
  float bayToward=smoothstep(.85,.995,ca)*(1.-smoothstep(.015,.24,down));
  float baySky=bayLow*(1.-.84*bayToward)*(1.-max(rim,graze));
  float bayY=dot(col,vec3(.2126,.7152,.0722));
  col=mix(col,bayY*vec3(.76,.86,1.10),.76*baySky)*(1.-.20*baySky);
`;

// Shape the response of the existing cambered geometry. Camera-independent
// bounce carries paint colour through the belly, and grazing sunlight still
// grazes the actual clear coat. Glazing and vents keep their authored BRDFs.
export function bayPaintShader(shader,holders,bakedSkyAccess=false){
  const slot='#include <lights_fragment_end>', common='#include <common>';
  if(!shader.fragmentShader.includes(slot)||!shader.fragmentShader.includes(common))throw Error('Biscayne paint light anchors changed');
  if(bakedSkyAccess){
    const begin='#include <begin_vertex>';
    if(!shader.vertexShader.includes(common)||!shader.vertexShader.includes(begin))throw Error('Biscayne hull sky-visibility anchors changed');
    shader.vertexShader=shader.vertexShader.replace(common,common+'\nattribute float _bay_access; varying float vBaySkyAccess;')
      .replace(begin,begin+'\nvBaySkyAccess=_bay_access;');
  }
  shader.uniforms.uBayKey=holders.uCinemaKey;
  shader.uniforms.uBayLighting=holders.uCinemaLight;
  shader.fragmentShader=shader.fragmentShader.replace(common,common+'\nuniform vec3 uBayKey; uniform vec4 uBayLighting;'+(bakedSkyAccess?' varying float vBaySkyAccess;':''))
    .replace(slot,slot+`
  float bayDay=uBayLighting.x*(1.-.72*uBayLighting.w);
  vec3 bayN=${trueScaleOn()?'tsTrueNormalByInverseViewMatrix':'transformNormalByInverseViewMatrix'}(normal,viewMatrix);
  float bayFacing=clamp(dot(bayN,uBayKey),0.,1.);
  // Keep room on sunlit paint for the specular highlight and its moving falloff.
  reflectedLight.directDiffuse*=1.-bayDay*(.14+.11*smoothstep(.15,.94,bayFacing));
  float baySide=smoothstep(-.96,.08,bayN.y)*(1.-.7*smoothstep(.10,.75,bayFacing));
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*bayDay*(.012+.051*baySide)*
     mix(vec3(.94,.96,1.),vec3(.73,.88,1.10),uBayLighting.z);
${bakedSkyAccess?`  // Only diffuse sky and broad environment reflections are occluded. The sun
  // still follows the live shadow map during a bank. Multiple bounce gives
  // the tightest cavity some light even when it sees almost no open sky.
  float bayOpenSky=mix(1.,vBaySkyAccess,bayDay);
  reflectedLight.indirectDiffuse*=mix(.25,1.,bayOpenSky);
  reflectedLight.indirectSpecular*=mix(.58,1.,bayOpenSky);`:''}
`);
}

/** Localize solar in-scatter in the physical aerial lookup itself. A distant
 * sunlit roof still has its direct illumination, and the ground at the rim
 * still hands off to the unchanged sky. Covers the cheaper mobile air path. */
export function bayAerialLight(source) {
  const at='      pskyAerial(apDir,length(metricRay)*.001,apS,apT);';
  if(!source.includes(at))return source; // the physical-sky control is off
  const weather='      lit=lit*transmission+haze*(1.-transmission);';
  if(!source.includes(weather)||source.indexOf(at)!==source.lastIndexOf(at))throw Error('Biscayne physical aerial light anchor changed');
  return source.replace(at,at+`
      float baySolar=(1.-smoothstep(.09,.38,uCinemaSun.y))*smoothstep(-.055,.026,uCinemaSun.y)*(1.-.60*uCinemaLight.w);
      float bayMetres=length(metricRay);
      float bayCentre=smoothstep(.957,.999,dot(apDir,uCinemaSun));
      float bayDiffuse=baySolar*(1.-.88*bayCentre)*smoothstep(1000.,4400.,bayMetres)*(1.-smoothstep(uR25WorldFade.x,uR25WorldFade.y,dXZ));
      // The LUT integrates forward aerosol scatter along every view. Keep
      // the concentrated sun path, but give scattered light over the side
      // streets the cooler spectrum of the wider sky.
      float bayScatterY=dot(apS,vec3(.2126,.7152,.0722));
      apS=mix(apS,bayScatterY*vec3(.65,.77,.96),.84*bayDiffuse);
`).replace(weather,`      vec3 bayHaze=mix(haze,dot(haze,vec3(.2126,.7152,.0722))*vec3(.69,.78,.99),.77*bayDiffuse);
      lit=lit*transmission+bayHaze*(1.-transmission);`);
}

