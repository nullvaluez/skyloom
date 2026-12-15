// Keep all surfaces in the existing opaque material and its CSM, bend,
// depth and fog passes. Evaluate continuous footprints before any discard.
// Both LODs share the same low-frequency lighting. Retain vertical groups of
// windows and bands several storeys apart after individual panes shrink below
// a pixel. Avoid the room ray and environment lookup on skyline proxies.
const skyline = /* glsl */ `
{
  float day=uCinema*(1.-uArchitectureNight);
  if(day>.001 && isWall>.5){
    float dist=length(vViewPosition)*uCinematicMetres;
    float height=smoothstep(2.,62.,vFacadeMetres.y);
    float skyView=.34+.66*height;
    float reach=smoothstep(440.,1650.,dist)*(1.-smoothstep(4300.,8400.,dist));
    vec2 px=max(abs(districtX)+abs(districtY),vec2(.001))/pitch;
    float group=3.+mod(seed,4.);
    float facing=abs(dot(normalize(vNormal),normalize(vViewPosition)));
    vec3 lit=outgoingLight;
    // Light reflected from the opposite side of a street. Keep the foot
    // of a tower darker than the exposed storeys, even in full shade.
    float shaded=1.-smoothstep(.055,.29,dot(lit,vec3(.2126,.7152,.0722)));
    lit+=vec3(.024,.031,.042)*shaded*skyView;
    if(reach>.001){
      float belt=archCoverage(cell.y/group+.5,.124,px.y/group);
      float strip=archCoverage(cell.x/4.+.5,.14,px.x/4.);
      float floors=archCoverage(cell.y,.59,px.y);
      float stripe=(belt-.124)*(1.-smoothstep(.29,.97,px.y/group));
      float vertical=(strip-.14)*(1.-smoothstep(.3,.93,px.x/4.));
      float pane=(floors-.59)*(1.-smoothstep(.28,.89,px.y));
      float glass=max(isGlass,float(family==3.)*.58);
      float grid=mix(.17,.33,glass)*vertical-.24*stripe-.27*pane;
      lit*=1.+grid*reach;
      vec3 reflected=mix(vec3(.088,.146,.207),vec3(.33,.42,.48),height);
      lit=mix(lit,reflected,reach*skyView*(.038+glass*(.074+.16*(1.-facing))));
    }
    outgoingLight=mix(outgoingLight,lit,day);
  }
}
`;

const facade = urban => /* glsl */ `
{
  float daylight=uCinema*(1.-uArchitectureNight);
  float nearK=1.-smoothstep(${urban?'320.,910.':'550.,1900.'},length(vViewPosition)*uCinematicMetres);
  float k=daylight*nearK${urban?'*uArchitectureDetail':''};
  vec2 metres=max(abs(districtX)+abs(districtY),vec2(.001));
  float variant=fract(seed*.41923);
  vec2 pix=metres/pitch;
  if(isWall>.5)k*=1.-smoothstep(${urban?'.30,.52,max':'.56,.97,min'}(pix.x,pix.y));
  if(isWall>.5 && k>.001){
    float resolveX=1.-smoothstep(.24,${urban?'.50':'.96'},pix.x);
    float resolveY=1.-smoothstep(.21,${urban?'.50':'.94'},pix.y);
    float roomK=resolveX*resolveY;
    float commercial=float(family==3. || family==4. || family==7.);
    float glassWall=${urban?'urbanCurtain':'max(isGlass,commercial*smoothstep(.68,.83,variant))'};
    float paneArea=clamp(paneMask,0.,1.);
    ${urban ? `// The wall and the opaque part of a pier need no room ray.
    vec3 glazing=vec3(0.);
    if(paneArea>.001 && vFacadeMetres.y>=.6){` : ''}
    vec2 grid=floor(cell), q=fract(cell)-.5;
    float group=archHash(vec2(floor(grid.x*.5)+seed,grid.y+seed*.13));
    float floorType=archHash(vec2(grid.y,seed+2.));
    // Model a recessed opening and a room extending behind that opening.
    // The ray hits the floor, ceiling, side wall or rear wall. Spatial
    // gradients above keep partial and unresolved windows at stable means.
    vec3 up=viewMatrix[1].xyz;
    vec3 front=normalize(vNormal);
    vec3 right=cross(up,front);
    right*=inversesqrt(max(.0001,dot(right,right)));
    vec3 eye=normalize(vViewPosition);
    float facing=max(.08,abs(dot(eye,front)));
    vec2 ray=-vec2(dot(eye,right),dot(eye,up))/facing;
    vec2 aperture=max(opening*pitch,vec2(.45));
    vec2 origin=clamp(q*pitch/aperture,vec2(-.5),vec2(.5));
    float depthM=mix(2.55,5.3,commercial);
    vec2 motion=ray*depthM/(pitch*vec2(1.,.93));
    vec2 start=origin*opening;
    vec2 distances=(.5-sign(motion)*start)/max(abs(motion),vec2(.0001));
    float t=min(1.,min(distances.x,distances.y));
    vec2 hit=start+motion*t;
    float back=smoothstep(.935,1.,t);
    float floorHit=smoothstep(.425,.498,-hit.y);
    float sideHit=smoothstep(.40,.498,abs(hit.x));
    float recess=.11+.16*(1.-commercial);
    vec2 reveal=abs(origin+ray*recess/aperture);
    vec2 joint=pix/max(opening,vec2(.15));
    vec2 jamb=smoothstep(.5-joint*.62,.5+joint*.62,reveal);
    float blindLevel=clamp((group-.61)*2.2,.0,.86);
    float blind=smoothstep(.5-blindLevel-joint.y*.55,.5-blindLevel+joint.y*.55,origin.y)*step(.05,blindLevel);
    vec3 roomHue=mix(vec3(.68,.77,.81),vec3(1.,.79,.57),floorType);
    vec3 ambient=clamp(reflectedLight.indirectDiffuse,vec3(.009),vec3(.28));
    vec3 room=roomHue*(.017+.030*group+ambient*.14)*(.60+back*.54+sideHit*.14-floorHit*.31);
    room=mix(room,vec3(.14,.136,.118)*(.64+floorType*.47)+ambient*.32,blind*.86);
    room=mix(room,ambient*.47+outgoingLight*.21,max(jamb.x,jamb.y));
    // Reflect a low-roughness sample of this flight's sky. A shallow
    // horizontal ray is obscured more on lower floors. A small change in
    // coating and inclination is shared by an entire curtain-wall module.
    vec3 mirror=reflect(-eye,front);
    vec3 world=normalize(vec3(dot(viewMatrix[0].xyz,mirror),dot(up,mirror),dot(viewMatrix[2].xyz,mirror)));
    float panel=(group-.5)*.044*roomK;
    float high=smoothstep(2.,52.,vFacadeMetres.y);
    vec3 sky=mix(vec3(.115,.155,.213),vec3(.47,.61,.77),.36+.43*high);
    ${urban ? `// Reuse the Standard material's already filtered environment.
    sky=clamp(reflectedLight.indirectSpecular*7.0+ambient*.32,vec3(.025),vec3(1.2));` : `
    #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
      if(paneArea>.015 && roomK>.025){
        vec3 dir=normalize(world+vec3(panel,.18+panel,0.));
        vec3 env=textureCubeUV(envMap,envMapRotation*dir,.23+.09*variant).rgb*envMapIntensity;
        sky=mix(sky,clamp(env,vec3(.055),vec3(1.25)),.55);
      }
    #endif`}
    float above=smoothstep(-.46,.04,world.y+.18+panel);
    float fresnel=.137+.56*pow(1.-min(facing,1.),4.);
    vec3 tint=mix(vec3(.60,.84,1.),vec3(.98,.841,.64),smoothstep(.65,.95,variant));
    float transmission=(.55+.45*high)*(.45+.55*above);
    vec3 spec=sky*tint*transmission*(fresnel+.12*glassWall+.037*commercial);
    vec3 roomMean=vec3(.038,.046,.053)+ambient*.17;
    ${urban?'':'vec3 '}glazing=mix(roomMean,room,roomK)+spec;
    glazing*=mix(1.,.67+.57*group,roomK);
    ${urban?'}':''}
    // Stone stringcourses and sills, with a wider spacing on tall offices.
    float ledge=archCoverage(cell.y+.52,.085,pix.y)*resolveY;
    float shadow=archCoverage(cell.y+.63,.145,pix.y)*resolveY;
    float pier=archCoverage(cell.x/(3.+floor(variant*3.))+.51,.067,pix.x/3.)*resolveX;
    float frame=archCoverage(cell.x,.047,pix.x)*resolveX;
    float roofward=smoothstep(0.,9.,vFacadeMetres.y);
    vec3 mass=outgoingLight;
    mass*=mix(.76,1.075,roofward)*(1.+.20*pier-.24*shadow);
    mass+=ledge*(.011+.17*mass)*(1.-glassWall*.77);
    // Retain the worker's underlying colour and the filtered photo at a
    // distance. Masonry catches light behind the upper reveal of each bay.
    float steel=.5+.5*commercial;
    float coverage=step(.6,vFacadeMetres.y)*paneArea*(.38+.52*roomK)*(.78+.22*steel);
    mass=mix(mass,glazing,coverage);
    mass+=frame*(.027+.11*mass)*step(.35,opening.x)*resolveY;
    outgoingLight=mix(outgoingLight,mass,k);
  } else if(isWall<.5 && k>.001 && dot(districtX,districtX)+dot(districtY,districtY)>.000001){
    // The cap and roof slopes use a local, footprint-aligned basis supplied
    // by the worker. All material lengths are metres, including sheet seams.
    vec2 p=vFacadeMetres;
    vec2 footprint=metres;
    float vertical=abs(dot(normalize(vNormal),viewMatrix[1].xyz));
    float steep=1.-smoothstep(.73,.97,vertical);
    float zinc=archCoverage(p.x/1.12+.5,.082,footprint.x/1.12)*(1.-smoothstep(.28,1.,footprint.x));
    float course=archCoverage(p.y/.42+.5,.13,footprint.y/.42)*(1.-smoothstep(.11,.45,footprint.y));
    float joint=archCoverage(p.x/4.1,.045,footprint.x/4.1)*(1.-smoothstep(.75,3.,footprint.x));
    float line=archCoverage(p.y/6.4,.02,footprint.y/6.4)*(1.-smoothstep(1.,4.,footprint.y));
    float panel=archHash(floor(p/vec2(4.1,6.4))+vec2(seed));
    float rolled=1.-smoothstep(.8,3.5,max(footprint.x,footprint.y));
    vec3 finish=outgoingLight*mix(vec3(.80,.89,1.055),vec3(1.07,.97,.875),variant);
    // The edge of a zinc roof sees open sky even when it faces away from
    // the key. Preserve the street-facing slope in the shade of the ridge.
    float shade=1.-smoothstep(.045,.23,dot(finish,vec3(.2126,.7152,.0722)));
    finish+=steep*shade*mix(vec3(.038,.052,.075),vec3(.046,.050,.059),variant);
    finish*=1.-steep*(.12+zinc*.33+course*.32)-(1.-steep)*((line+joint)*.29+(.5-panel)*.18*rolled);
    // Recessed skylight banks on selected large industrial decks.
    if((family==5.||family==7.) && variant>.33 && steep<.2){
      float light=archCoverage(p.x/5.4,.23,footprint.x/5.4)*archCoverage(p.y/10.,.62,footprint.y/10.);
      finish=mix(finish,finish*vec3(.23,.37,.51)+vec3(.015,.033,.056),light*.91*rolled);
    }
    outgoingLight=mix(outgoingLight,finish,k);
  }
}
`;

// Both rings use the same facade rhythm. At flying distance the piers and
// service floors still resolve when individual window blinds no longer do.
// Integrate bands over the pixel and retire each axis to its area mean.
const urbanBlocks = /* glsl */ `
{
  float day=uCinema*(1.-uArchitectureNight);
  if(isWall>.5 && day>.001){
    float dist=length(vViewPosition)*uCinematicMetres;
    vec2 px=max((abs(districtX)+abs(districtY))/pitch,vec2(.001));
    float house=float(family==0. || family==6.);
    float office=float(family==3. || family==4. || family==7.);
    float patina=fract(seed*.713);
    float glazing=max(urbanCurtain,.55*office);
    float height=smoothstep(.5,mix(29.,7.,house),vFacadeMetres.y);
    float reach=1.-smoothstep(3600.,6900.,dist);
    float span=2.+mod(seed,4.);
    float spanY=mix(3.,6.+mod(seed,5.),office);
    float pier=urbanBand(cell.x/span+.5,.18,px.x/span);
    float belt=urbanBand(cell.y/spanY+.5,.14,px.y/spanY);
    float sill=urbanBand(cell.y+.50,.26,px.y);
    float bay=urbanBand(cell.x,.62,px.x);
    // Mineral and metal spandrels catch sky light. In deep shade the
    // reflected share comes from above the street canyon, never the ground.
    vec3 mass=outgoingLight;
    float luminance=dot(mass,vec3(.2126,.7152,.0722));
    float saturation=mix(.80,.61,glazing);
    mass=mix(vec3(luminance),mass,saturation);
    float shade=1.-smoothstep(.035,.31,luminance);
    float aperture=mix(opening.x*opening.y,.76,urbanCurtain);
    mass*=mix(.69,1.,height)*(1.-aperture*.31);
    mass+=vec3(.013,.019,.026)*shade*(.32+.68*height);
    float reflection=abs(dot(normalize(vNormal),normalize(vViewPosition)));
    float grazing=1.-min(reflection,1.);
    vec3 sky=mix(vec3(.058,.091,.126),vec3(.20,.30,.39),height);
    mass=mix(mass,sky,glazing*(.075+.32*grazing*grazing)*(.45+.55*height));
    // Avoid a lattice of identical cells. Separate floor slabs, grouped
    // mullions and the wider mechanical register on commercial towers.
    float axis=mix(.24,.83,step(.53,patina));
    float structure=pier*axis*.49-belt*(1.-axis)*.48;
    float windows=sill*mix(.29,.50,glazing)-bay*mix(.21,.12,glazing);
    float wear=(patina-.5)*.14*(1.-urbanCurtain);
    mass*=1.+reach*((structure*(1.-house)+windows)*(.70+.30*height)+wear);
    // Keep isolated specular highlights from erasing the pane divisions.
    mass/=1.+max(vec3(0.),mass-.50)*(.28+.24*glazing);
    outgoingLight=mix(outgoingLight,mass,day*reach);
  }
}
`;

const urbanBand = /* glsl */ `
float urbanBand(float coordinate,float duty,float pixel){
  return (archCoverage(coordinate,duty,pixel)-duty)*(1.-smoothstep(.28,.50,pixel));
}
`;

// Modulate the existing lamp only: no source on a dark floor, roof, or
// blind wall. Suite shades and light temperature are stable across frames.
const urbanRooms = /* glsl */ `
if(uArchitectureNight>.001 && isWall>.5 && uArchitectureDetail>.5){
  float resolved=1.-smoothstep(.14,.48,max(width.x,width.y));
  float room=archHash(floor(cell)+vec2(seed*.59,seed));
  float suite=archHash(vec2(floor(cell.x/3.)+seed,floor(cell.y)));
  float blind=step(.64,room)*smoothstep(.1-width.y,.1+width.y,paneLocal.y);
  float mullion=archCoverage(cell.x,.068,width.x)*step(.56,opening.x);
  float reveal=(1.-.79*blind)*(1.-.82*mullion);
  float lampK=(.28+.94*suite)*reveal;
  vec3 temperature=mix(vec3(1.10,.86,.69),vec3(.88,1.04,1.23),room);
  lamp*=mix(vec3(1.),temperature*lampK,resolved);
}
`;

export function applyDistrictLight(shader,distant=false,urban=false) {
  const hooks=['void main() {','#include <opaque_fragment>'];
  for(const token of hooks) if(shader.fragmentShader.split(token).length!==2)
    throw Error('District lighting expected one '+token);
  if (urban) {
    const lamp='totalEmissiveRadiance += lamp * glow *';
    if (!distant && shader.fragmentShader.split(lamp).length!==2) throw Error('Missing unique urban lamp');
    if (!distant) shader.fragmentShader=shader.fragmentShader.replace(lamp,urbanRooms+lamp);
    const curtain=shader.fragmentShader.includes('float cityCurtain=')?'cityCurtain':'isGlass';
    shader.fragmentShader=shader.fragmentShader.replace(hooks[0],urbanBand+hooks[0])
      .replace(hooks[1],`float urbanCurtain=${curtain};\n`+hooks[1]);
  }
  const close=distant?'':facade(urban);
  shader.fragmentShader=shader.fragmentShader
    .replace(hooks[0],hooks[0]+'\nvec2 districtX=dFdx(vFacadeMetres),districtY=dFdy(vFacadeMetres);')
    .replace(hooks[1],(urban?close+urbanBlocks:skyline+close)+'\n'+hooks[1]);
}
